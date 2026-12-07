// The site gate (task X1a; owner, 2026-12-07, D50): stage the build as .github/workflows/deploy.yml's "Stage site" step
// does, serve it over HTTP under a GitHub Pages-style subpath (http://127.0.0.1:<port>/poke-watch/), and run the merge
// check (tests/browser/range.py, no query: the shipped page's checks) against it. A page that only works from file:// or
// from the site root fails here.
//   node tools/sitecheck.mjs <build dir> <out dir> [--python <path>]
// The Python is the .venv's (tools/README.md "Python checks"); default: <repo>/.venv/bin/python. Exits with range.py's
// code (1 on a failed step), or 1 when staging fails.
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { spawn } from 'node:child_process';

const argv = process.argv.slice(2);
const py = argv.includes('--python') ? argv[argv.indexOf('--python') + 1] : path.resolve('.venv/bin/python');
const [buildDir, outDir] = argv.filter((a, i) => !a.startsWith('--') && argv[i - 1] !== '--python').map((a) => path.resolve(a));
if (!buildDir || !outDir) { console.error('usage: node tools/sitecheck.mjs <build dir> <out dir> [--python <path>]'); process.exit(2); }
const SUB = '/poke-watch/';

// 1. stage: the whole build, and the deploy step's checks (tests/deploy.test.ts holds that step's shape)
const site = path.join(outDir, 'site');
fs.rmSync(site, { recursive: true, force: true });
fs.mkdirSync(outDir, { recursive: true });
fs.cpSync(buildDir, site, { recursive: true });
const has = (dir, re) => fs.existsSync(path.join(site, dir)) && fs.readdirSync(path.join(site, dir)).some((f) => re.test(f));
const html = fs.readFileSync(path.join(site, 'index.html'), 'utf8');
const three = /three\/scene\.[0-9a-f]*\.js/.exec(html)?.[0];
const staged = [
  ['index.html', fs.existsSync(path.join(site, 'index.html'))],
  ['art/manifest.*.json', has('art', /^manifest\..*\.json$/)],
  ['music/*.mp3', has('music', /\.mp3$/)],
  ['physics/*.wasm', has('physics', /\.wasm$/)],
  ['nav/*.wasm', has('nav', /\.wasm$/)],
  ['the three.js side file the page names', !!three && fs.existsSync(path.join(site, three))],
];
let bad = false;
for (const [what, ok] of staged) { console.log(`${ok ? 'ok  ' : 'FAIL'} staged: ${what}`); if (!ok) bad = true; }
if (bad) process.exit(1);

// 2. serve the staged site under the subpath; anything outside it is a 404, as on Pages
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.json': 'application/json', '.wasm': 'application/wasm', '.mp3': 'audio/mpeg', '.png': 'image/png', '.webp': 'image/webp', '.css': 'text/css', '.bin': 'application/octet-stream' };
const served = [], missing = [];
const server = http.createServer((req, res) => {
  const url = decodeURIComponent((req.url ?? '/').split('?')[0]);
  if (!url.startsWith(SUB)) { missing.push(url); res.writeHead(404).end('not under ' + SUB); return; }
  let rel = url.slice(SUB.length) || 'index.html';
  if (rel.endsWith('/')) rel += 'index.html';
  const file = path.join(site, rel);
  if (!file.startsWith(site) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { missing.push(url); res.writeHead(404).end('not found'); return; }
  served.push(url);
  res.writeHead(200, { 'content-type': TYPES[path.extname(file)] ?? 'application/octet-stream' });
  fs.createReadStream(file).pipe(res);
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const base = `http://127.0.0.1:${server.address().port}${SUB}`;
console.log(`serving ${site} at ${base}`);

// 3. the merge check against it, with no query (the shipped page)
const code = await new Promise((r) => {
  const c = spawn(py, ['-I', 'tests/browser/range.py', base, path.join(outDir, 'range')], { stdio: 'inherit' });
  c.on('exit', (k) => r(k ?? 1));
});
server.close();
const outside = [...new Set(missing)];
console.log(`${served.length} requests served under ${SUB}; ${outside.length} not found${outside.length ? ': ' + outside.slice(0, 8).join(', ') : ''}`);
// a request for a file the site does not have (or one outside the subpath) means the page asked for something Pages
// would not serve
const siteOk = code === 0 && outside.length === 0;
console.log(`${siteOk ? 'ok  ' : 'FAIL'} the shipped page plays from the staged site under ${SUB}`);
process.exit(siteOk ? 0 : 1);
