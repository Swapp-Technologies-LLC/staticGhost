const { execFile } = require('child_process');

/**
 * Docker lifecycle for per-project Ghost containers and their optional
 * file browser sidecar.
 *
 * Two things here are deliberate and easy to regress:
 *
 * 1. Container lookups use an ANCHORED filter. Docker's `name` filter is a
 *    substring regex, so `name=blog` also matches `blog-filebrowser` and
 *    `blog-archive`. Left unanchored, a project's status line concatenates
 *    every match, and `running` can report true because a *different*
 *    project happens to be up.
 *
 * 2. Published ports bind to 127.0.0.1. A bare `-p 2368:2368` binds
 *    0.0.0.0, which puts Ghost and an unauthenticated file browser on every
 *    interface — and Docker's forwarding rules bypass most host firewalls.
 *    README states ports are loopback-scoped; this is what makes that true.
 */

const { FB_IMAGE } = require('./filebrowser-timer');

const DEFAULT_CONTAINER = 'ghost-local-blog';
const FB_SUFFIX = '-filebrowser';
const FB_PORT_OFFSET = 10000;

const GHOST_5_IMAGE = 'ghost:5-alpine';
const GHOST_6_IMAGE = 'ghost:6-alpine';
const DB_FILE = '/var/lib/ghost/content/data/ghost.db';

// Runs inside the Ghost 6 image, whose Node.js can read SQLite by itself.
const READ_DB_SCRIPT = `
const fs = require('fs');
const file = '/tmp/db/ghost.db';
const result = { version: null };
if (fs.existsSync(file)) {
  const { DatabaseSync } = require('node:sqlite');
  const db = new DatabaseSync(file);
  const has = name => db.prepare("select 1 from sqlite_master where type = 'table' and name = ?").get(name);
  if (has('migrations')) {
    const versions = db.prepare('select distinct currentVersion as v from migrations').all().map(row => row.v);
    versions.sort((a, b) => a.localeCompare(b, 'en', { numeric: true }));
    result.version = versions.pop() || 'unknown';
  }
  const count = (name, where) => (has(name) ? db.prepare('select count(*) as n from ' + name + (where || '')).get().n : 0);
  result.counts = {
    posts: count('posts', " where type = 'post'"),
    pages: count('posts', " where type = 'page'"),
    tags: count('tags'),
    members: count('members')
  };
}
console.log(JSON.stringify(result));
`;

class DockerGhost {
  /** Escape a container name for use inside Docker's Go-regexp name filter. */
  static escapeForFilter(name) {
    return String(name).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  }

  /** Anchored name filter so `blog` cannot match `blog-filebrowser`. */
  static buildNameFilter(containerName) {
    return `name=^${DockerGhost.escapeForFilter(containerName)}$`;
  }

  /** Loopback-scoped port publish argument. */
  static buildPortArg(hostPort, containerPort) {
    return `127.0.0.1:${hostPort}:${containerPort}`;
  }

  static fileBrowserNameFor(containerName) {
    return `${containerName}${FB_SUFFIX}`;
  }

  static fileBrowserPortFor(port) {
    return Number(port) + FB_PORT_OFFSET;
  }

  static checkDockerAvailable() {
    return new Promise((resolve) => {
      execFile('docker', ['--version'], (err, stdout) => {
        if (err) {
          resolve({ installed: false, message: 'Docker CLI not found' });
        } else {
          resolve({ installed: true, version: stdout.trim() });
        }
      });
    });
  }

  /** Status of one exact container. Never merges sibling containers. */
  static getContainerStatus(containerName) {
    return new Promise((resolve) => {
      execFile(
        'docker',
        ['ps', '-a', '--filter', DockerGhost.buildNameFilter(containerName), '--format', '{{.Status}}'],
        (err, stdout) => {
          if (err || !stdout || !stdout.trim()) {
            resolve({ exists: false, running: false, status: 'Not Created', rawStatus: '' });
          } else {
            // Anchored filter should yield one line; take the first defensively.
            const rawStatus = stdout.trim().split('\n')[0].trim();
            const running = rawStatus.startsWith('Up');
            let friendlyStatus = rawStatus;
            if (!running && rawStatus.startsWith('Exited')) {
              friendlyStatus = rawStatus.replace(/^Exited\s*\(\d+\)\s*/i, 'Stopped ');
            }
            resolve({ exists: true, running, status: friendlyStatus, rawStatus });
          }
        }
      );
    });
  }

  static getGhostContainerStatus(containerName = DEFAULT_CONTAINER) {
    return DockerGhost.getContainerStatus(containerName);
  }

  /**
   * Status of the file browser sidecar. Reported separately so the UI can
   * give it its own line instead of splicing it into Ghost's status.
   */
  static async getFileBrowserStatus(containerName = DEFAULT_CONTAINER, port) {
    const fbName = DockerGhost.fileBrowserNameFor(containerName);
    const status = await DockerGhost.getContainerStatus(fbName);
    return {
      ...status,
      containerName: fbName,
      port: port ? DockerGhost.fileBrowserPortFor(port) : null
    };
  }

  /** Runs one docker command. Rejects with docker's own message. */
  static docker(args) {
    return new Promise((resolve, reject) => {
      execFile('docker', args, { maxBuffer: 16 * 1024 * 1024 }, (err, stdout, stderr) => {
        if (err) reject(new Error((stderr && stderr.trim()) || err.message));
        else resolve(stdout.trim());
      });
    });
  }

  static async volumeExists(volumeName) {
    const names = await DockerGhost.docker([
      'volume', 'ls', '-q', '--filter', DockerGhost.buildNameFilter(volumeName)
    ]);
    return names !== '';
  }

  /** `docker run` arguments for a Ghost container on a SQLite volume. */
  static buildRunArgs({ containerName, port, volumeName, image, env = [] }) {
    return [
      'run', '-d',
      '--name', containerName,
      '-p', DockerGhost.buildPortArg(port, 2368),
      '-v', `${volumeName}:/var/lib/ghost/content`,
      ...env.flatMap(entry => ['-e', entry]),
      image
    ];
  }

  static defaultEnv(siteUrl) {
    return [
      `url=${siteUrl}`,
      'database__client=sqlite3',
      `database__connection__filename=${DB_FILE}`,
      'mail__transport=stub',
      'mail__from=noreply@localhost',
      'security__staffDeviceVerification=false'
    ];
  }

  /**
   * What is stored in a Ghost volume, read from a copy of its database so the
   * volume itself is never written to. `version` is the newest Ghost that has
   * opened the data, or null when the volume holds no blog yet.
   */
  static async readVolume(volumeName) {
    const out = await DockerGhost.docker([
      'run', '--rm', '--network', 'none', '--entrypoint', 'sh',
      '-v', `${volumeName}:/from:ro`,
      GHOST_6_IMAGE,
      '-c', 'mkdir /tmp/db && if [ -f /from/data/ghost.db ]; then cp /from/data/ghost.db* /tmp/db/ || exit 1; fi; node --no-warnings -e "$0"',
      READ_DB_SCRIPT
    ]);
    return JSON.parse(out);
  }

  /**
   * Starts a project's Ghost. An existing container is started as it is. When
   * only the volume is left, the image follows the data: Ghost 6 would upgrade
   * Ghost 5 data on sight, and Ghost 5 cannot open it afterwards.
   */
  static async startGhostContainer(options = {}) {
    const containerName = options.containerName || DEFAULT_CONTAINER;
    const port = String(options.port || 2368);
    const volumeName = options.volumeName || `${containerName}_data`;
    const siteUrl = options.siteUrl ? options.siteUrl.replace(/\/$/, '') : `http://localhost:${port}`;

    try {
      const status = await DockerGhost.getContainerStatus(containerName);
      if (status.exists) {
        const containerId = await DockerGhost.docker(['start', containerName]);
        return { success: true, message: `Container '${containerName}' started on port ${port}`, containerId };
      }

      let image = GHOST_6_IMAGE;
      let note = '';
      if (await DockerGhost.volumeExists(volumeName)) {
        const { version } = await DockerGhost.readVolume(volumeName);
        const major = version ? parseInt(version, 10) : 6;
        if (major === 5) {
          image = GHOST_5_IMAGE;
          note = '. Its posts were made with Ghost 5, so it runs Ghost 5. Use "Move to Ghost 6" to upgrade a copy';
        } else if (major !== 6) {
          return { success: false, error: `Volume '${volumeName}' was last used by Ghost ${version}, which StaticGhost cannot open safely. Nothing was changed.` };
        }
      }

      const containerId = await DockerGhost.docker(DockerGhost.buildRunArgs({
        containerName, port, volumeName, image, env: DockerGhost.defaultEnv(siteUrl)
      }));
      return { success: true, message: `Container '${containerName}' created with persistent volume '${volumeName}' on port ${port}${note}`, containerId };
    } catch (err) {
      return { success: false, error: err.message };
    }
  }

  static stopGhostContainer(containerName = DEFAULT_CONTAINER) {
    const fbContainerName = DockerGhost.fileBrowserNameFor(containerName);
    return new Promise((resolve) => {
      execFile('docker', ['stop', containerName], (err) => {
        execFile('docker', ['stop', fbContainerName], () => {
          if (err) resolve({ success: false, error: err.message });
          else resolve({ success: true, message: `Container '${containerName}' and file browser stopped` });
        });
      });
    });
  }

  static startFileBrowser(options = {}) {
    const containerName = options.containerName || DEFAULT_CONTAINER;
    const fbContainerName = DockerGhost.fileBrowserNameFor(containerName);
    const port = Number(options.port || 2368);
    const fbPort = String(DockerGhost.fileBrowserPortFor(port));
    const volumeName = options.volumeName || `${containerName}_data`;

    return new Promise((resolve) => {
      const args = [
        'run', '-d',
        '--name', fbContainerName,
        '-p', DockerGhost.buildPortArg(fbPort, 80),
        '-v', `${volumeName}:/srv`,
        FB_IMAGE,
        '--noauth'
      ];

      execFile('docker', args, (err) => {
        if (err) {
          execFile('docker', ['start', fbContainerName], (startErr) => {
            if (startErr) {
              resolve({ success: false, error: startErr.message });
            } else {
              resolve({ success: true, message: `File browser started on port ${fbPort}`, port: Number(fbPort) });
            }
          });
        } else {
          resolve({ success: true, message: `File browser created on port ${fbPort}`, port: Number(fbPort) });
        }
      });
    });
  }
}

DockerGhost.GHOST_5_IMAGE = GHOST_5_IMAGE;
DockerGhost.GHOST_6_IMAGE = GHOST_6_IMAGE;
DockerGhost.DB_FILE = DB_FILE;

module.exports = DockerGhost;
