// Builds updates/index.html from updates/entries.json and the public commit list.
//   node scripts/build-updates.js           build the page
//   node scripts/build-updates.js --draft   add the draft notice and keep search engines out
// Reads commits from origin/main, so work that has not been pushed never appears.
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const root = path.join(__dirname, '..');
const dir = path.join(root, 'updates');
const repo = 'https://github.com/Swapp-Technologies-LLC/staticGhost';
const draft = process.argv.includes('--draft');
const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const day = iso => new Date(iso.slice(0, 10) + 'T12:00:00Z')
  .toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric', timeZone: 'UTC' });

const { entries } = JSON.parse(fs.readFileSync(path.join(dir, 'entries.json'), 'utf8'));
const saved = path.join(dir, 'commits.json');
// The saved list is what the page shows. New commits join it once an entry covers them.
let commits = JSON.parse(fs.readFileSync(saved, 'utf8'));
if (fs.existsSync(path.join(root, '.git'))) {
  const newer = execFileSync('git', ['log', `${commits[0].sha}..origin/main`, '--format=%H%x1f%aI%x1f%s'], { cwd: root, encoding: 'utf8' })
    .trim().split('\n').filter(Boolean)
    .map(l => { const [sha, date, subject] = l.split('\x1f'); return { sha, date, subject }; });
  commits = newer.concat(commits);
}
const at = sha => {
  const i = commits.findIndex(c => c.sha.startsWith(sha));
  if (i < 0) throw new Error(`Commit ${sha} is not in the list or on the public main branch.`);
  return i;
};
const newest = at(entries[0].last);
if (newest > 0) console.log(`${newest} newer commit(s) are left out until an entry covers them.`);
const list = commits.slice(newest);
const end = commits.length;
const shown = entries;
fs.writeFileSync(saved, JSON.stringify(list, null, 1) + '\n');

const blocks = shown.map((e, i) => {
  const own = commits.slice(at(e.last), i + 1 < shown.length ? at(shown[i + 1].last) : end);
  const p = e.picture;
  return `<article id="${e.date}"><div class="wrap">
<div class="when"><time datetime="${e.date}">${day(e.date)}</time></div>
<div class="b">
<h2>${esc(e.title)}</h2>
<p class="lead">${esc(e.text)}</p>
<p class="muted">${esc(e.status)}</p>
${p ? `<figure><img src="${esc(p.src)}" width="${p.width}" height="${p.height}" alt="${esc(p.alt)}"><figcaption>${esc(p.caption)}</figcaption></figure>` : ''}
${e.small ? `<h3>Also changed</h3>\n<ul>${e.small.map(s => `<li>${esc(s)}</li>`).join('')}</ul>` : ''}
${e.button ? `<p><a class="btn" href="${esc(e.button.href)}">${esc(e.button.text)}</a></p>` : ''}
<h3>Commits</h3>
<ul class="commits">
${own.map(c => `<li><a href="${repo}/commit/${c.sha}">${esc(c.subject)}</a><span><time datetime="${c.date}">${day(c.date)}</time> <code>${c.sha.slice(0, 7)}</code></span></li>`).join('\n')}
</ul>
</div></div></article>`;
}).join('\n\n');

const html = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<title>What's new in StaticGhost</title>
${draft ? '<meta name="claude:search" content="Updates page for StaticGhost, a desktop app that runs a Ghost blog locally and exports it as static HTML. Each dated entry says what changed in plain words, then lists the public commits behind it with links to GitHub. Dark page. Also known as a changelog or release notes.">\n' : ''}<meta name="viewport" content="width=device-width, initial-scale=1">
${draft ? '<meta name="robots" content="noindex">' : '<link rel="canonical" href="https://staticghost.swapp.solutions/updates/">'}
<meta name="description" content="What changed in StaticGhost, in plain words, with the commits behind each change.">
<link rel="icon" type="image/png" href="staticghost-icon.png">
<style>
@font-face{font-family:Barlow;font-weight:400;font-display:swap;src:url(fonts/barlow-latin-400-normal.woff2) format("woff2")}
@font-face{font-family:Barlow;font-weight:600;font-display:swap;src:url(fonts/barlow-latin-600-normal.woff2) format("woff2")}
@font-face{font-family:Barlow;font-weight:700;font-display:swap;src:url(fonts/barlow-latin-700-normal.woff2) format("woff2")}
:root{color-scheme:dark;--bg:#0b0f19;--card:#111827;--line:#1f2937;--text:#f3f4f6;--muted:#9ca3af;--accent:#00aced;--link:#55b4d4}
*{box-sizing:border-box}
body{margin:0;background:var(--bg);color:var(--text);font:400 17px/1.6 Barlow,system-ui,-apple-system,"Segoe UI",Roboto,sans-serif}
a{color:var(--link);text-underline-offset:3px}
:focus-visible{outline:2px solid var(--accent);outline-offset:3px;border-radius:4px}
.wrap{max-width:1160px;margin:0 auto;padding:0 28px}
.draft{background:#1c1a10;border-bottom:1px solid #57491a;color:#f5e6b3;font-size:15px}.draft .wrap{padding-top:10px;padding-bottom:10px}
.top{border-bottom:1px solid var(--line)}
.top .wrap{display:flex;align-items:center;justify-content:space-between;gap:20px;min-height:66px}
.top a{display:inline-flex;align-items:center;gap:12px;min-height:44px;color:var(--muted);text-decoration:none}
.top a:hover{color:var(--text)}.top .home{color:var(--text);font-weight:700;font-size:20px}
.top img{width:46px;height:auto}
header.wrap{padding-top:72px;padding-bottom:64px}
h1{font-size:clamp(44px,7vw,76px);line-height:1;letter-spacing:-.02em;font-weight:700;margin:0 0 20px}
header p{font-size:21px;line-height:1.5;max-width:32em;margin:0}
article{border-top:1px solid var(--line);padding:64px 0}
article>.wrap{display:grid;grid-template-columns:200px minmax(0,1fr);gap:48px}
.when{color:var(--muted);padding-top:5px}
h2{font-size:32px;line-height:1.15;font-weight:600;margin:0 0 16px;text-wrap:balance}
h3{font-size:18px;line-height:1.3;font-weight:600;margin:36px 0 10px}
.b p{max-width:40em;margin:0 0 14px}.lead{font-size:19px}.muted{color:var(--muted)}
figure{margin:28px 0 0;max-width:738px}figure img{display:block;width:100%;height:auto;border:1px solid var(--line);border-radius:12px}
figcaption{margin-top:10px;font-size:16px;color:var(--muted)}
.b ul{padding-left:20px;margin:0 0 26px;max-width:42em}.b li{margin:6px 0}
.btn{display:inline-flex;align-items:center;min-height:46px;padding:0 24px;border-radius:999px;background:var(--accent);color:#000;font-weight:600;line-height:1;text-decoration:none}
.btn:hover{background:#33bdf1}
.b .commits{list-style:none;padding:0;margin:0;max-width:none;border-bottom:1px solid var(--line)}
.b .commits li{display:flex;justify-content:space-between;gap:6px 28px;margin:0;padding:13px 0;border-top:1px solid var(--line)}
.commits a{overflow-wrap:anywhere}.commits span{flex:none;color:var(--muted);font-size:15px;white-space:nowrap}
code{font:14px SFMono-Regular,Consolas,"JetBrains Mono",ui-monospace,Menlo,monospace;margin-left:12px}
.all{border-top:1px solid var(--line);padding:40px 0}.all p{margin:0}
footer{border-top:1px solid var(--line);padding:32px 0 52px;color:var(--muted);font-size:15px}footer p{margin:0 0 8px;max-width:60em}
@media(max-width:860px){.wrap{padding-left:20px;padding-right:20px}header.wrap{padding-top:44px;padding-bottom:40px}article{padding:40px 0}article>.wrap{grid-template-columns:minmax(0,1fr);gap:10px}h2{font-size:28px}}
@media(max-width:640px){.b .commits li{flex-direction:column}}
</style>
</head>
<body>
${draft ? '<div class="draft"><div class="wrap"><b>DRAFT, not published.</b> Private preview for Ola. This bar comes out before release.</div></div>\n' : ''}<div class="top"><div class="wrap"><a class="home" href="https://staticghost.swapp.solutions/"><img src="staticghost-icon.png" width="383" height="314" alt="">StaticGhost</a><a href="${repo}">GitHub</a></div></div>
<main>
<header class="wrap">
<h1>What's new</h1>
<p>What changed in StaticGhost, in plain words, with the commits behind each change.</p>
</header>

${blocks}

<div class="all"><div class="wrap"><p>This list starts on ${day(list[list.length - 1].date)} and leaves out a few commits. <a href="${repo}/commits/main">See every commit on GitHub</a>.</p></div></div>
</main>
<footer><div class="wrap"><p>StaticGhost is an independent project by Swapp Technologies LLC and is not affiliated with or endorsed by the Ghost Foundation. Ghost is a trademark of the Ghost Foundation.</p><p>&copy; 2026 Swapp Technologies LLC. All rights reserved.</p></div></footer>
</body>
</html>
`;
fs.writeFileSync(path.join(dir, 'index.html'), html.replace(/\n{3,}/g, '\n\n'));
console.log(`Built ${shown.length} entries with ${list.length} commits, ${list[list.length - 1].date.slice(0, 10)} to ${list[0].date.slice(0, 10)}.`);
