// The match-start harness (task SM-D, docs/tasks/SM-D.md; docs/RENDER3D.md "Preparing the pipelines"): times the start of
// a match on the shipped page the way a player starts one, from outside the game loop.
//   - It records every frame from the title on: the title, the hero pick, Start, the loading line, then play.
//   - The window is the first `seconds` (default 2) from the first gameplay frame (the first frame that draws the match:
//     its art has arrived; a frame's own cost shows as the interval after it, which the window counts). It also records
//     `play` more seconds after that (default 10), where a first-use effect would stall.
//   - The hero's first move hitting a target is the first-use effect: `autoplay=1` plays the hero (the bot fires at the
//     range's dummies). Per frame it records the count of each instance list the page hands the scene (projectiles,
//     glows, decals, ribbons, signals), so a stall can be put beside the first frame that drew a list.
//   - Each run is a fresh browser profile (Chromium's own shader cache is empty). macOS also keeps a compiled-shader cache
//     for the test browser's GPU process outside the profile, and every earlier run of any tool fills it, so a plain
//     run is a warm visit. `--cold` makes every run a first visit (macOS only): before the runs it moves that cache aside,
//     before each run it removes what the last run wrote, and at the end (or on Ctrl+C) it removes the runs' cache and
//     puts the original back. Without it the compile stalls of a first visit do not show (task SM-D). That cache is
//     shared by every Playwright Chrome on the machine: never run --cold while another session runs a browser tool or
//     gate (its run would turn cold, and what it compiles is thrown away at the end).
//   - `--browse` first shows an ordinary web page in the same browser for 2 s (text in several fonts and sizes, borders,
//     rounded corners, shadows, gradients, opacity, a transform, an image, a 2D canvas with text read back), then opens
//     the game. With `--cold` it models a browser that has shown web pages before (Chrome's own raster and compositor
//     shaders compiled) seeing the game for the first time: `--cold` alone also leaves Chrome's own shaders cold, which a
//     browser that has shown any page does not.
//
//   node tools/smoothstart.mjs <html> [--runs=6] [--backend=auto|webgl] [--seconds=2] [--play=10] [--hero=Charmander]
//                              [--query=k=v&...] [--json=<out.jsonl>] [--cold] [--browse] [--uncapped] [--headed]
//
// `--backend=webgl` is the Compatibility mode's backend (Settings → Display → Graphics; ?backend=webgl, D50). Headless
// always unless --headed (Chrome's new headless mode, channel chromium, the real GPU; docs/TESTING.md "Browsers").
// Prints one JSON line per run and a summary; exits 1 when a run fails to start.
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { chromium } from 'playwright';

const args = process.argv.slice(2);
const file = args.find((a) => !a.startsWith('--'));
const opt = (k, d) => args.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d;
if (!file) { console.error('usage: node tools/smoothstart.mjs <html> [--runs=6] [--backend=auto|webgl] [--seconds=2] [--play=10]'); process.exit(2); }
const runs = Number(opt('runs', 6)), backend = opt('backend', 'auto'), windowS = Number(opt('seconds', 2)), playS = Number(opt('play', 10));
const hero = opt('hero', 'Charmander'), extra = opt('query', ''), jsonOut = opt('json', null);
const uncapped = args.includes('--uncapped');
/** a frame over this is a hitch (the brief's acceptance line, ms) */
const LINE = 25;

// --cold: the macOS Metal cache of Playwright's Chrome for Testing GPU helper (the `channel: 'chromium'` browser)
const cold = args.includes('--cold');
let metal = null;
if (cold) {
  if (process.platform !== 'darwin') { console.error('--cold: macOS only'); process.exit(2); }
  const dir = path.join(execFileSync('getconf', ['DARWIN_USER_CACHE_DIR']).toString().trim(), 'com.google.chrome.for.testing.helper');
  const m = { live: path.join(dir, 'com.apple.metal'), aside: path.join(dir, 'com.apple.metal.smoothstart-aside') };
  if (fs.existsSync(m.aside)) {
    console.error(`--cold: ${m.aside} exists (an earlier run did not finish). Put it back first:\n  rm -rf "${m.live}" && mv "${m.aside}" "${m.live}"`);
    process.exit(2);
  }
  if (fs.existsSync(m.live)) fs.renameSync(m.live, m.aside);
  else console.warn(`--cold: no Metal cache at ${m.live}; nothing to move aside`);
  // armed only now: restore() acts on a cache this run moved aside, never on one an earlier run left
  metal = m;
}
/** --cold: remove what the runs wrote, put the original back (once) */
const restore = () => {
  if (!metal) return;
  fs.rmSync(metal.live, { recursive: true, force: true });
  if (fs.existsSync(metal.aside)) fs.renameSync(metal.aside, metal.live);
  metal = null;
};
for (const sig of ['SIGINT', 'SIGTERM']) process.on(sig, () => { restore(); process.exit(130); });
// an uncaught throw restores too (the guard above refuses the next start if it ever does not)
process.on('exit', () => { try { restore(); } catch (e) { console.error(`--cold: restore failed: ${e}`); } });

const browse = args.includes('--browse');
/** --browse: an ordinary page (no WebGL, no WebGPU) */
const BROWSE_HTML = `<!doctype html><html><body style="margin:0;font:16px system-ui;background:linear-gradient(#fafbff,#e8ecf6)">
<header style="padding:14px 24px;background:#1d2b53;color:#fff;font:600 22px Georgia,serif;box-shadow:0 2px 8px rgba(0,0,0,.3)">A page</header>
<main style="display:grid;grid-template-columns:repeat(3,1fr);gap:16px;padding:24px">${Array.from({ length: 12 }, (_, i) => `<article style="border:1px solid #ccd;border-radius:10px;padding:14px;background:rgba(255,255,255,.85);box-shadow:0 1px 4px rgba(0,0,0,.15);opacity:${0.7 + (i % 3) * 0.1};transform:rotate(${(i % 5) - 2}deg)"><h3 style="margin:0 0 6px;font:700 ${14 + i}px ui-monospace,Menlo,monospace;color:hsl(${i * 30},60%,35%)">Card ${i}</h3><p style="margin:0;font:italic 13px Times,serif;text-shadow:0 1px 1px #fff">Some text, <b>bold</b>, <a href="#">a link</a>, and <span style="background:linear-gradient(90deg,#fd5,#f6a);border-radius:4px;padding:0 4px">a chip</span>.</p></article>`).join('')}</main>
<canvas id="c" width="320" height="120" style="margin:24px;border-radius:8px"></canvas><img style="width:64px;image-rendering:pixelated" src="data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAYAAABytg0kAAAAFklEQVQIW2P8z8DwnwEIGBkYGBgYGAAp9wP9JG0GdwAAAABJRU5ErkJggg==">
<script>const g=document.getElementById('c').getContext('2d');g.fillStyle='#234';g.fillRect(0,0,320,120);g.font='bold 20px sans-serif';g.fillStyle='#fe8';g.fillText('Canvas text',20,40);g.strokeStyle='#8cf';g.lineWidth=3;g.beginPath();g.arc(240,60,40,0,6.3);g.stroke();document.getElementById('c').toDataURL();</script></body></html>`;

const page = 'file://' + file + '?' + ['autoplay=1', backend !== 'auto' ? `backend=${backend}` : '', extra].filter(Boolean).join('&');

async function once(run) {
  const b = await chromium.launch({
    headless: !args.includes('--headed'),
    channel: 'chromium',
    args: ['--allow-file-access-from-files', '--disable-renderer-backgrounding', '--disable-background-timer-throttling', '--autoplay-policy=no-user-gesture-required', '--enable-unsafe-webgpu',
      ...(uncapped ? ['--disable-gpu-vsync', '--disable-frame-rate-limit'] : [])],
  });
  const p = await b.newPage({ viewport: { width: 1920, height: 1080 } });
  const errors = [];
  p.on('pageerror', (e) => errors.push(String(e)));
  p.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await p.addInitScript(() => {
    const R = (window.__ss = { on: false, rows: [], longs: [], clicks: [], tThree: 0 });
    const raf = window.requestAnimationFrame.bind(window);
    let last = 0;
    const wrapThree = () => {
      const th = window.pokewatchThree;
      if (th && !th.__ss) { const o = th.render.bind(th); th.render = (...a) => { const t0 = performance.now(); const v = o(...a); R.tThree += performance.now() - t0; return v; }; th.__ss = true; }
    };
    const phase = (pw) => {
      if (!pw?.ctx) return document.querySelector('.select-actions') && getComputedStyle(document.querySelector('.select-actions')).display !== 'none' ? 'pick' : 'title';
      return pw.loading ? 'loading' : 'play';
    };
    const count = (l) => (l ? l.count : 0);
    window.requestAnimationFrame = (cb) => raf((now) => {
      const pw = window.pokewatch;
      wrapThree();
      R.tThree = 0;
      const t0 = performance.now(), g0 = pw?.ctx ? pw.ctx.time : -1;
      cb(now);
      const js = performance.now() - t0;
      if (R.on && now !== last) {
        const c = pw?.ctx, f = pw?.renderer?.frame3;
        let sprites = 0;
        if (f) for (const l of f.sprites.values()) sprites += l.count;
        // the scene's pipelines and objects (three's pipeline cache): a frame that adds pipelines compiled them
        const th = window.pokewatchThree, P = th?.renderer?._pipelines;
        R.rows.push({ t: now, end: performance.now(), iv: last ? now - last : 0, js, pipes: P ? P.caches.size : 0, objs: th?.scene ? th.scene.children.length : 0, three: R.tThree, phase: phase(pw), stepped: !!c && c.time > g0 && g0 >= 0, gt: c ? c.time : -1,
          fx: count(f?.fx), glows: count(f?.glows), decals: count(f?.decals), decalsTop: count(f?.decalsTop), ribbons: count(f?.ribbons), signals: count(f?.signals), sprites, xray: f?.xray ? 1 : 0 });
      }
      if (now !== last) last = now;
    });
    try { new PerformanceObserver((l) => { if (R.on) for (const e of l.getEntries()) R.longs.push([e.startTime, e.duration]); }).observe({ type: 'longtask' }); } catch { /* unsupported */ }
    document.addEventListener('click', (e) => { const t = e.target?.closest?.('button,.mon,.mode'); if (R.on && t) R.clicks.push([performance.now(), (t.textContent || t.getAttribute('aria-label') || '').trim().slice(0, 24)]); }, true);
  });
  if (browse) { await p.setContent(BROWSE_HTML); await p.waitForTimeout(2000); }
  await p.goto(page);
  await p.waitForFunction(() => window.pokewatch?.ready && document.querySelector('.title-actions'), null, { timeout: 180000 });
  const env = await p.evaluate(() => ({ backend: window.pokewatchThree?.backend ?? null, boot: window.pokewatchThree?.report?.().boot ?? null }));
  // recording starts on the title, before Start is pressed (D50)
  await p.evaluate(() => { window.__ss.on = true; });
  await p.waitForTimeout(1000);
  await p.locator('.mode', { hasText: 'Training range' }).first().click();
  await p.locator('.title-actions button', { hasText: 'Play' }).first().click();
  await p.waitForTimeout(500);
  await p.locator(`.mon.hero[aria-label^="${hero},"]`).first().click();
  await p.waitForTimeout(1000);
  await p.locator('.select-actions button', { hasText: 'Start' }).first().click();
  // the first gameplay frame, then the window and the play time after it
  await p.waitForFunction(() => window.__ss.rows.some((r) => r.phase === 'play'), null, { timeout: 120000 });
  await p.waitForTimeout((windowS + playS) * 1000 + 200);
  const r = await p.evaluate(() => { const R = window.__ss; R.on = false; const c = window.pokewatch.ctx; let hit = 0; if (c) for (let i = 0; i < c.enemies.hi; i++) if (c.enemies.alive[i] && c.enemies.hp[i] < c.enemies.maxHp[i]) hit++; return { rows: R.rows, longs: R.longs, clicks: R.clicks, state: c?.state ?? null, species: c?.player.species.id ?? null, targetsHurt: hit, three: window.pokewatchThree?.report?.() ?? null }; });
  await b.close();

  const rows = r.rows;
  // the first gameplay frame: the first frame that draws the match (its art has arrived). It need not step the sim: the
  // frame that draws the match first may take no tick, and its cost shows as the interval after it
  const i0 = rows.findIndex((x) => x.phase === 'play');
  const start = r.clicks.filter(([, w]) => /^Start/.test(w)).at(-1)?.[0] ?? NaN;
  const t0 = rows[i0].t;
  const win = rows.filter((x, i) => i > i0 && x.t - t0 <= windowS * 1000);
  const play = rows.filter((x) => x.t - t0 > windowS * 1000 && x.t - t0 <= (windowS + playS) * 1000);
  const before = rows.filter((x, i) => i < i0 && x.iv > 0);
  const at = (x) => +((x.t - t0) / 1000).toFixed(3);
  const hitches = (L) => L.filter((x) => x.iv > LINE).map((x) => ({ ms: +x.iv.toFixed(1), at: at(x), phase: x.phase, prevJs: null }));
  // attach the main-loop JS of the frame before each hitch (the frame whose work the interval follows)
  const withPrev = (H) => H.map((h) => { const k = rows.findIndex((x) => at(x) === h.at); return { ...h, prevJs: k > 0 ? +rows[k - 1].js.toFixed(1) : null, prevThree: k > 0 ? +rows[k - 1].three.toFixed(1) : null, prevNewPipes: k > 1 ? rows[k - 1].pipes - rows[k - 2].pipes : null, prevNewObjs: k > 1 ? rows[k - 1].objs - rows[k - 2].objs : null }; });
  // the first frame each instance list drew something (s from the first gameplay frame)
  const firsts = {};
  for (const k of ['fx', 'glows', 'decals', 'decalsTop', 'ribbons', 'signals', 'sprites', 'xray']) { const x = rows.find((y, i) => i >= i0 && y[k] > 0); firsts[k] = x ? at(x) : null; }
  const max = (L) => (L.length ? +Math.max(...L.map((x) => x.iv)).toFixed(1) : 0);
  return {
    run, cold, browse, backend: env.backend, page: page.replace(/^.*\?/, '?'), state: r.state, species: r.species, targetsHurt: r.targetsHurt,
    startToFirstFrameMs: +(rows[i0].end - start).toFixed(0),
    pipelines: { atFirstFrame: rows[i0].pipes, after: rows.at(-1).pipes, newInWindowAndPlay: rows.filter((x, i) => i > i0 && i > 0 && x.pipes > rows[i - 1].pipes).map((x) => [at(x), x.pipes - rows[rows.indexOf(x) - 1].pipes]).slice(0, 12) },
    window: { seconds: windowS, frames: win.length, maxMs: max(win), over25: win.filter((x) => x.iv > LINE).length, hitches: withPrev(hitches(win)) },
    play: { seconds: playS, frames: play.length, maxMs: max(play), over25: play.filter((x) => x.iv > LINE).length, hitches: withPrev(hitches(play)) },
    beforeStart: { frames: before.length, maxMs: max(before), hitches: withPrev(hitches(before)).slice(0, 8) },
    longTasks: r.longs.map(([s, d]) => ({ at: +((s - t0) / 1000).toFixed(3), ms: Math.round(d) })),
    firstDrawn: firsts,
    sceneBoot: env.boot, scenePrepare: r.three?.prepare ?? null,
    errors: errors.slice(0, 4),
  };
}

const out = [];
for (let i = 1; i <= runs; i++) {
  let o;
  if (metal) fs.rmSync(metal.live, { recursive: true, force: true });
  try { o = await once(i); } catch (e) { o = { run: i, failed: String(e).slice(0, 300) }; }
  out.push(o);
  console.log(JSON.stringify(o));
  if (jsonOut) fs.appendFileSync(jsonOut, JSON.stringify(o) + '\n');
}
restore();
const ok = out.filter((o) => !o.failed);
const sum = {
  summary: true, backend: ok[0]?.backend ?? backend, cold, browse, runs: out.length, failed: out.length - ok.length,
  windowMaxMs: ok.map((o) => o.window.maxMs), windowOver25: ok.map((o) => o.window.over25),
  playMaxMs: ok.map((o) => o.play.maxMs), playOver25: ok.map((o) => o.play.over25),
  startToFirstFrameMs: ok.map((o) => o.startToFirstFrameMs),
  pass: ok.length === out.length && ok.every((o) => o.window.over25 === 0 && o.play.over25 === 0),
};
console.log(JSON.stringify(sum));
if (jsonOut) fs.appendFileSync(jsonOut, JSON.stringify(sum) + '\n');
process.exit(ok.length === out.length ? 0 : 1);
