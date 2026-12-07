// The page's boot failures (task X1a, docs/tasks/X1a.md item 2): when an engine does not load, or the browser has no
// WebGL 2, the page shows a plain message and starts nothing, never the tile game. Headless Chromium (SwiftShader; no
// window), the build served over HTTP so a request can be refused.
//   node tools/bootcheck.mjs <build dir>
// Cases: the Rapier wasm refused; the recast wasm refused; the three.js side file refused; WebGL off
// (--disable-webgl). Each prints `ok` or `FAIL` lines; exits 1 on a FAIL.
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { chromium } from 'playwright';

const dir = path.resolve(process.argv[2] ?? '');
if (!fs.existsSync(path.join(dir, 'index.html'))) { console.error('usage: node tools/bootcheck.mjs <build dir>'); process.exit(2); }
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.json': 'application/json', '.wasm': 'application/wasm', '.mp3': 'audio/mpeg', '.png': 'image/png', '.webp': 'image/webp' };
const server = http.createServer((req, res) => {
  const rel = decodeURIComponent((req.url ?? '/').split('?')[0]).replace(/^\/+/, '') || 'index.html';
  const file = path.join(dir, rel);
  if (!file.startsWith(dir) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404).end(); return; }
  res.writeHead(200, { 'content-type': TYPES[path.extname(file)] ?? 'application/octet-stream' });
  fs.createReadStream(file).pipe(res);
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const base = `http://127.0.0.1:${server.address().port}/`;

let fail = false;
const check = (ok, what) => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`); if (!ok) fail = true; };
const GL = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];

/** load the shipped page with `block` refused (a URL glob) and the browser `args`; what the page shows */
async function boot(name, block, args, want) {
  const b = await chromium.launch({ args });
  try {
    const p = await b.newPage({ viewport: { width: 1280, height: 720 } });
    if (block) await p.route(block, (r) => r.abort());
    await p.goto(base);
    const alert = p.locator('[role="alert"]', { hasText: 'cannot start' });
    let shown = true;
    try { await alert.waitFor({ state: 'visible', timeout: 60000 }); } catch { shown = false; }
    const text = shown ? await alert.innerText() : '';
    const state = await p.evaluate(() => ({ pokewatch: !!window.pokewatch, ctx: !!(window.pokewatch && window.pokewatch.ctx), title: !!document.querySelector('.title-actions') && document.querySelector('.title-actions').getClientRects().length > 0 }));
    check(shown && want.test(text), `${name}: the plain message (${JSON.stringify(text.replace(/\s+/g, ' ').slice(0, 140))})`);
    check(!state.ctx && !state.title && !state.pokewatch, `${name}: nothing started (no run, no title, no tile game)`);
  } finally { await b.close(); }
}

// the success path first, so a failure below is the refusal's: the page reaches its title on these flags
{
  const b = await chromium.launch({ args: GL });
  const p = await b.newPage({ viewport: { width: 1280, height: 720 } });
  await p.goto(base);
  let ready = true;
  try { await p.waitForFunction(() => window.pokewatch?.ready, null, { timeout: 120000 }); } catch { ready = false; }
  check(ready, 'nothing refused: the page boots');
  await b.close();
}
await boot('Rapier refused', '**/physics/*.wasm', GL, /physics engine/);
await boot('recast refused', '**/nav/*.wasm', GL, /navigation/);
await boot('three.js refused', '**/three/*.js', GL, /3D renderer/);
await boot('no WebGL', null, ['--disable-webgl', '--disable-3d-apis'], /WebGL 2/);
server.close();
process.exit(fail ? 1 : 0);
