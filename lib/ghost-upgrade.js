const DockerGhost = require('./docker-ghost');

/**
 * Moves a project from Ghost 5 to Ghost 6 by upgrading a copy.
 *
 * Ghost 5 cannot open data that Ghost 6 has touched, so the original volume is
 * only ever mounted read-only here, and the original container is stopped but
 * never removed. Everything this class deletes is something it created itself
 * in the same run.
 */

// Ghost asks for the last 5.x before going to 6.
const LAST_GHOST_5_MINOR = 130;
const START_TIMEOUT_MS = 5 * 60 * 1000;
const POLL_MS = 2000;

const COPY_SCRIPT = [
  'need=$(du -sk /from | cut -f1)',
  "free=$(df -Pk /to | awk 'NR==2 {print $4}')",
  // The upgrade itself needs room too, so ask for twice the size.
  'if [ "$free" -lt $((need * 2)) ]; then echo "Not enough disk space for a copy of the blog." >&2; exit 1; fi',
  'cp -a /from/. /to/ || exit 1',
  'if [ "$(find /from | wc -l)" != "$(find /to | wc -l)" ]; then echo "The copy of the blog is incomplete." >&2; exit 1; fi'
].join('\n');

const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

class GhostUpgrade {
  /** The Ghost settings of a container, without what the image itself sets. */
  static ghostSettings(env) {
    return env.filter(entry => /^[a-z]/.test(entry));
  }

  static async inspect(containerName) {
    const [info] = JSON.parse(await DockerGhost.docker(['container', 'inspect', containerName]));
    const env = info.Config.Env || [];
    const valueOf = key => (env.find(entry => entry.startsWith(`${key}=`)) || '').slice(key.length + 1);
    const mount = (info.Mounts || []).find(m => m.Destination === '/var/lib/ghost/content');
    const binding = ((info.HostConfig.PortBindings || {})['2368/tcp'] || [])[0];
    return {
      running: info.State.Running,
      version: valueOf('GHOST_VERSION'),
      settings: GhostUpgrade.ghostSettings(env),
      url: valueOf('url'),
      usesSqlite: valueOf('database__client') === 'sqlite3' && valueOf('database__connection__filename') === DockerGhost.DB_FILE,
      volumeName: mount && mount.Type === 'volume' ? mount.Name : '',
      port: binding ? binding.HostPort : ''
    };
  }

  /** Names not used by any container or volume, also not by an earlier attempt. */
  static async freeNames(containerName, volumeName) {
    for (let n = 1; ; n++) {
      const names = {
        containerName: `${containerName}-v6${n > 1 ? `-${n}` : ''}`,
        volumeName: `${volumeName}_v6${n > 1 ? `_${n}` : ''}`
      };
      const container = await DockerGhost.getContainerStatus(names.containerName);
      if (!container.exists && !(await DockerGhost.volumeExists(names.volumeName))) return names;
    }
  }

  /** Waits until the container answers as the given major version of Ghost. */
  static async waitForGhost({ containerName, port, url, major, timeoutMs = START_TIMEOUT_MS }) {
    const deadline = Date.now() + timeoutMs;
    // A blog with an https address redirects plain requests unless told so.
    const headers = { 'X-Forwarded-Proto': url.startsWith('https:') ? 'https' : 'http' };
    while (Date.now() < deadline) {
      try {
        const res = await fetch(`http://127.0.0.1:${port}/ghost/api/admin/site/`, {
          headers, redirect: 'manual', signal: AbortSignal.timeout(10000)
        });
        if (res.ok) {
          const { site } = await res.json();
          if (parseInt(site.version, 10) === major) return site.version;
        }
      } catch (err) {
        // Not up yet.
      }
      const status = await DockerGhost.getContainerStatus(containerName);
      if (!status.running) throw new Error(`Ghost ${major} stopped while starting on the copy.`);
      await sleep(POLL_MS);
    }
    throw new Error(`Ghost ${major} did not answer within ${Math.round(timeoutMs / 60000)} minutes.`);
  }

  static async move(options, onProgress = () => {}) {
    const { containerName } = options;
    let old;
    let created = null;
    let stoppedOld = false;

    try {
      const status = await DockerGhost.getContainerStatus(containerName);
      if (!status.exists) throw new Error(`Container '${containerName}' was not found. Start this project once, then move it.`);
      old = await GhostUpgrade.inspect(containerName);
      if (parseInt(old.version, 10) !== 5) throw new Error(`This project runs Ghost ${old.version || '(unknown version)'}, not Ghost 5.`);
      if (!old.volumeName || !old.usesSqlite || !old.port) {
        throw new Error('This container was not set up by StaticGhost, so it cannot be moved automatically.');
      }

      onProgress('Downloading Ghost 6 (the first time can take a few minutes)...');
      await DockerGhost.docker(['pull', '-q', DockerGhost.GHOST_6_IMAGE]);
      const needsLast5 = Number(old.version.split('.')[1]) < LAST_GHOST_5_MINOR;
      if (needsLast5) await DockerGhost.docker(['pull', '-q', DockerGhost.GHOST_5_IMAGE]);

      onProgress('Stopping the blog so nothing changes during the copy...');
      stoppedOld = true;
      const fileBrowser = DockerGhost.fileBrowserNameFor(containerName);
      if ((await DockerGhost.getContainerStatus(fileBrowser)).running) await DockerGhost.docker(['stop', fileBrowser]);
      await DockerGhost.docker(['stop', '-t', '60', containerName]);
      const before = await DockerGhost.readVolume(old.volumeName);
      if (!before.version || parseInt(before.version, 10) !== 5) {
        throw new Error(`The blog's data is from Ghost ${before.version || '(none found)'}, not Ghost 5.`);
      }

      onProgress('Copying the blog...');
      const names = await GhostUpgrade.freeNames(containerName, old.volumeName);
      await DockerGhost.docker(['volume', 'create', names.volumeName]);
      created = { volumeName: names.volumeName };
      await DockerGhost.docker([
        'run', '--rm', '--network', 'none', '--entrypoint', 'sh',
        '-v', `${old.volumeName}:/from:ro`,
        '-v', `${names.volumeName}:/to`,
        DockerGhost.GHOST_6_IMAGE, '-c', COPY_SCRIPT
      ]);

      const startOnCopy = async (image, major) => {
        created.containerName = names.containerName;
        await DockerGhost.docker(DockerGhost.buildRunArgs({
          ...names, port: old.port, image, env: old.settings
        }));
        return GhostUpgrade.waitForGhost({ ...names, port: old.port, url: old.url, major });
      };

      if (needsLast5) {
        onProgress(`Bringing the copy from Ghost ${old.version} to the last Ghost 5...`);
        await startOnCopy(DockerGhost.GHOST_5_IMAGE, 5);
        await DockerGhost.docker(['stop', '-t', '60', names.containerName]);
        await DockerGhost.docker(['rm', names.containerName]);
      }

      onProgress('Upgrading the copy to Ghost 6...');
      const version = await startOnCopy(DockerGhost.GHOST_6_IMAGE, 6);

      onProgress('Checking that everything came through...');
      const after = await DockerGhost.readVolume(names.volumeName);
      const lost = Object.keys(before.counts).filter(key => before.counts[key] !== after.counts[key]);
      if (lost.length > 0) {
        throw new Error(`The copy does not match: ${lost.map(key => `${before.counts[key]} ${key} before, ${after.counts[key]} after`).join('; ')}.`);
      }

      return {
        success: true,
        ...names,
        port: Number(old.port),
        previous: { containerName, volumeName: old.volumeName },
        message: `Moved to Ghost ${version} with ${after.counts.posts} post(s) and ${after.counts.pages} page(s). `
          + `Your Ghost 5 blog is kept, stopped, as container '${containerName}' with volume '${old.volumeName}'. `
          + 'To go back, stop this one, put that container name and volume in the fields above, and press Start.'
      };
    } catch (err) {
      const restored = await GhostUpgrade.undo(created, stoppedOld && old.running ? containerName : null);
      return { success: false, error: `The move to Ghost 6 did not finish: ${err.message} ${restored}` };
    }
  }

  /** Removes what this run created and starts the old blog again. */
  static async undo(created, restartContainer) {
    const problems = [];
    const attempt = args => DockerGhost.docker(args).catch(err => problems.push(err.message));
    if (created && created.containerName && (await DockerGhost.getContainerStatus(created.containerName)).exists) {
      await attempt(['rm', '-f', created.containerName]);
    }
    if (created) await attempt(['volume', 'rm', created.volumeName]);
    if (restartContainer) await attempt(['start', restartContainer]);
    if (problems.length > 0) return `Your blog was not changed, but cleaning up had a problem: ${problems.join(' ')}`;
    return `Your blog was not changed${restartContainer ? ' and is running again' : ''}.`;
  }
}

module.exports = GhostUpgrade;
