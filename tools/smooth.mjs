// SM spike (docs/spikes/SM-smoothness.md): why the tile range felt smoother than the 3D range. Ported from
// spike/sm-smoothness by task SM-D (2026-12-07); since X1a the page with no query is the 3D range (`?tiles=1` the tile
// range), and tools/smoothstart.mjs times a match's start from the title. Times one page from
// outside, the way tools/stutter.mjs does, and adds what stutter cannot see on the 3D page:
//   - the three.js render's own CPU time (window.pokewatchThree.render), beside the tile renderer's (which on the 3D page
//     is the camera rig plus the instance fill, fill3);
//   - the presentation clock: per frame the sim time actually drawn, (ticks done − 1 + alpha) × dt, so the drawn clock's
//     advance can be compared with the frame interval (1.0 = drawn between ticks; a stepped draw gives 0 or 1 tick);
//   - the player's drawn position (renderer.cam3.feet) and the share of moving frames whose previous-tick position
//     equals the current one (interpolation that silently does nothing);
//   - GPU time from the three view's report (timestamp queries, ?perf=1 only).
//
//   node tools/smooth.mjs <html> <label> "<query>" [seconds=12] [turn=1.2] [--uncapped] [--size=w,h] [--warm=4]
//
// --uncapped launches Chromium with vsync and the frame-rate limit off, so rAF runs as fast as the page can draw: the
// frame interval is then the page's own cost (its throughput), the proxy for "can this page hold a 144 Hz display".
// Headless always (Chrome's new headless mode, channel chromium, the real GPU). Prints one JSON line.
import { chromium } from 'playwright';

const args = process.argv.slice(2);
const [file, label, query, secArg, turnArg] = args.filter((a) => !a.startsWith('--'));
const opt = (k) => args.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3);
const uncapped = args.includes('--uncapped');
const [vw, vh] = (opt('size') ?? '1920,1080').split(',').map(Number);
const seconds = Number(secArg ?? 12), turn = Number(turnArg ?? 1.2);
if (!file || !query) { console.error('usage: node tools/smooth.mjs <html> <label> "<query>" [seconds] [turn] [--uncapped]'); process.exit(2); }

const b = await chromium.launch({
  headless: true,
  channel: 'chromium',
  args: ['--allow-file-access-from-files', '--enable-precise-memory-info', '--disable-renderer-backgrounding', '--disable-background-timer-throttling', '--autoplay-policy=no-user-gesture-required', '--enable-unsafe-webgpu',
    ...(uncapped ? ['--disable-gpu-vsync', '--disable-frame-rate-limit'] : [])],
});
const p = await b.newPage({ viewport: { width: vw, height: vh } });
const errors = [];
p.on('pageerror', (e) => errors.push(String(e)));

await p.addInitScript(() => {
  const R = (window.__sm = { on: false, turn: 0, rows: [], longs: [], heapDrops: [], lastHeap: 0, tRen: 0, tThree: 0, alpha: -1 });
  const raf = window.requestAnimationFrame.bind(window);
  let last = 0;
  const wrap = () => {
    const pw = window.pokewatch;
    if (pw?.renderer && !pw.renderer.__sm) {
      const r = pw.renderer, orig = r.render.bind(r);
      r.render = (c, alpha, ...a) => { R.alpha = alpha; const t0 = performance.now(); const v = orig(c, alpha, ...a); R.tRen += performance.now() - t0; return v; };
      r.__sm = true;
    }
    const th = window.pokewatchThree;
    if (th && !th.__sm) {
      const orig = th.render.bind(th);
      th.render = (...a) => { const t0 = performance.now(); const v = orig(...a); R.tThree += performance.now() - t0; return v; };
      th.__sm = true;
    }
  };
  window.requestAnimationFrame = (cb) => raf((now) => {
    const pw = window.pokewatch, c = pw?.ctx;
    if (R.on) wrap();
    const same = now === last;
    if (R.on && pw?.renderer && last && !same) pw.renderer.look(R.turn * Math.min(0.1, (now - last) / 1000), 0);
    const t0 = performance.now(), simT0 = c ? c.time : 0;
    if (!same) { R.tRen = 0; R.tThree = 0; R.alpha = -1; }
    cb(now);
    const js = performance.now() - t0;
    if (!R.on) { last = now; return; }
    if (same && R.rows.length) { const row = R.rows[R.rows.length - 1]; row.js += js; row.ren = R.tRen; row.three = R.tThree; return; }
    if (last && c) {
      const P = c.player, f = pw.renderer.cam3?.feet;
      const ticks = Math.round((c.time - simT0) / c.dt);
      // the sim time drawn: the last tick's start plus alpha of a tick (alpha from the renderer's own argument)
      const drawn = R.alpha >= 0 ? c.time - c.dt + R.alpha * c.dt : NaN;
      R.rows.push({ iv: now - last, js, ren: R.tRen, three: R.tThree, ticks, drawn, alpha: R.alpha,
        fx: f ? f[0] : NaN, fy: f ? f[1] : NaN, fz: f ? f[2] : NaN, ex: pw.renderer.eye[0], ey: pw.renderer.eye[1], ez: pw.renderer.eye[2],
        boom: pw.renderer.rig?.boomUsed ?? NaN, eh: f ? pw.renderer.eye[1] - f[1] : NaN, fov: pw.renderer.rig?.fov ?? NaN, pitch: pw.renderer.rig?.viewPitch ?? NaN, back: f ? Math.hypot(pw.renderer.eye[0] - f[0], pw.renderer.eye[2] - f[2]) : NaN, step: pw.renderer.rig?.spriteStep ?? 0, grounded: P.grounded, still: P.px === P.x && P.pz === P.z, speed: Math.hypot(P.vx, P.vz) });
      const h = performance.memory?.usedJSHeapSize ?? 0;
      if (R.lastHeap - h > 1 << 20) R.heapDrops.push((R.lastHeap - h) / (1 << 20));
      R.lastHeap = h;
    }
    last = now;
  });
  try { new PerformanceObserver((l) => { if (R.on) for (const e of l.getEntries()) R.longs.push(e.duration); }).observe({ type: 'longtask' }); } catch { /* unsupported */ }
});

await p.goto('file://' + file + (query.startsWith('?') ? query : '?' + query));
await p.waitForFunction(() => window.pokewatch?.ready && window.pokewatch.ctx && !window.pokewatch.loading, null, { timeout: 180000 });
const env = await p.evaluate(() => {
  const gl = document.createElement('canvas').getContext('webgl2'); const e = gl?.getExtension('WEBGL_debug_renderer_info');
  const cv = [...document.querySelectorAll('canvas')].map((c) => ({ w: c.width, h: c.height, css: `${c.clientWidth}x${c.clientHeight}`, vis: getComputedStyle(c).display !== 'none' && getComputedStyle(c).visibility !== 'hidden' }));
  const th = window.pokewatchThree;
  return { gpu: e ? gl.getParameter(e.UNMASKED_RENDERER_WEBGL) : gl?.getParameter(gl.RENDERER), dpr: devicePixelRatio, canvases: cv, backend: th?.backend ?? null, species: window.pokewatch.ctx.player.species.id, map: window.pokewatch.ctx.world.map.id, pixelScale: window.pokewatch.renderer.pixelScale };
});
await p.waitForTimeout(Number(opt('warm') ?? 4) * 1000);
await p.evaluate((turn) => { window.__sm.on = true; window.__sm.turn = turn; }, turn);
await p.waitForTimeout(seconds * 1000);
// the player's own sprite on screen: its drawn height in CSS px (feet to the top of its idle frame) and its walk clip's
// frame durations (the flipbook's own rate, independent of the display)
const subject = await p.evaluate(() => {
  const pw = window.pokewatch, r = pw.renderer, f = r.cam3.feet, P = pw.ctx.player, s = r.sheets.get(P.species.id);
  const a = r.project(f[0], f[1], f[2]), b = r.project(f[0], f[1] + r.subjectH, f[2]);
  const walk = s?.art.clips.walk, idle = s?.art.clips.idle;
  return { heightPx: a && b ? +Math.abs(a[1] - b[1]).toFixed(0) : null, heightM: +r.subjectH.toFixed(2), screenH: r.height, walkFrames: walk?.durations.length ?? null, walkFps: walk ? +(walk.durations.length / walk.durations.reduce((x, y) => x + y, 0)).toFixed(1) : null, idleFps: idle ? +(idle.durations.length / idle.durations.reduce((x, y) => x + y, 0)).toFixed(1) : null };
});
if (opt('shot')) await p.screenshot({ path: opt('shot') });
const r = await p.evaluate(() => { const R = window.__sm; R.on = false; return { rows: R.rows, longs: R.longs, heapDrops: R.heapDrops, three: window.pokewatchThree?.report?.() ?? null, state: window.pokewatch.ctx?.state }; });
await b.close();

const q = (a, x) => { const s = a.filter((v) => Number.isFinite(v)).sort((m, n) => m - n); return s.length ? +s[Math.min(s.length - 1, Math.floor(x * (s.length - 1) + 0.5))].toFixed(2) : null; };
const pct = (a) => ({ p50: q(a, 0.5), p95: q(a, 0.95), p99: q(a, 0.99), max: q(a, 1) });
const rows = r.rows, iv = rows.map((x) => x.iv);
const mean = iv.reduce((a, v) => a + v, 0) / iv.length;
const sd = Math.sqrt(iv.reduce((a, v) => a + (v - mean) ** 2, 0) / iv.length);
const hist = [0, 0, 0, 0]; for (const x of rows) hist[Math.min(3, Math.max(0, x.ticks))]++;
// the drawn clock's advance per frame against the frame interval (ms per ms): 1.0 is a drawn clock that runs with the
// display; a stepped draw shows as 0 (a repeated frame) and 2+ (a jump)
const adv = [];
for (let i = 1; i < rows.length; i++) if (Number.isFinite(rows[i].drawn) && Number.isFinite(rows[i - 1].drawn)) adv.push(((rows[i].drawn - rows[i - 1].drawn) * 1000) / rows[i].iv);
// moving frames: the player moved over the tick (speed over 1 m/s); "stuck" = its previous-tick position equals now
const moving = rows.filter((x) => x.speed > 1);
// jerk: the second difference of a drawn point over three frames of equal interval with one tick each (m). A body
// moving at a steady velocity has none; a bob (ground-following that steps up and down) or a lens that pops shows here
const jerk = (ka, kb, kc) => {
  const h = [], v = [];
  for (let i = 1; i + 1 < rows.length; i++) {
    const a = rows[i - 1], m = rows[i], c = rows[i + 1];
    if (m.ticks !== 1 || c.ticks !== 1 || Math.abs(m.iv - c.iv) > 1) continue;
    const d = (k) => c[k] - 2 * m[k] + a[k];
    h.push(Math.hypot(d(ka), d(kc))); v.push(Math.abs(d(kb)));
  }
  return { horiz: { p50: q(h, 0.5), p95: q(h, 0.95), p99: q(h, 0.99), over1cm: h.filter((x) => x > 0.01).length }, vert: { p50: q(v, 0.5), p95: q(v, 0.95), p99: q(v, 0.99), over1cm: v.filter((x) => x > 0.01).length, over5mm: v.filter((x) => x > 0.005).length }, n: h.length };
};
let boomPops = 0, groundFlips = 0;
for (let i = 1; i < rows.length; i++) { if (Math.abs(rows[i].boom - rows[i - 1].boom) > 0.05) boomPops++; if (rows[i].grounded !== rows[i - 1].grounded) groundFlips++; }
const lim = Math.max(12, q(iv, 0.5) * 1.8);
const out = {
  label, uncapped, viewport: `${vw}x${vh}`, ...env, seconds, frames: rows.length, fps: +(1000 / mean).toFixed(1), state: r.state,
  frameMs: { ...pct(iv), sd: +sd.toFixed(2) },
  over7: iv.filter((v) => v > 6.94).length, over8: iv.filter((v) => v > 8.33).length, over17: iv.filter((v) => v > 16.7).length, over25: iv.filter((v) => v > 25).length, hitches: iv.filter((v) => v > lim).length,
  jsMs: pct(rows.map((x) => x.js)),
  tileRenderMs: pct(rows.map((x) => x.ren)),
  threeRenderMs: pct(rows.map((x) => x.three)),
  otherJsMs: pct(rows.map((x) => x.js - x.ren - x.three)),
  ticksPerFrame: hist,
  drawnClock: { p05: q(adv, 0.05), p50: q(adv, 0.5), p95: q(adv, 0.95), zero: adv.filter((v) => v < 0.05).length, n: adv.length },
  subject,
  lens: { heightOverFeetM: q(rows.map((x) => x.eh), 0.5), backM: q(rows.map((x) => x.back), 0.5), boomM: q(rows.map((x) => x.boom), 0.5), fovDeg: q(rows.map((x) => x.fov * 57.2958), 0.5), pitchDeg: q(rows.map((x) => x.pitch * 57.2958), 0.5), speedMs: q(rows.map((x) => x.speed), 0.5) },
  feetJerkM: jerk('fx', 'fy', 'fz'), eyeJerkM: jerk('ex', 'ey', 'ez'), boomPops, groundFlips,
  stepNonZero: rows.filter((x) => Math.abs(x.step) > 1e-4).length,
  moving: { n: moving.length, prevEqualsNow: moving.filter((x) => x.still).length },
  gc: { n: r.heapDrops.length, mb: +r.heapDrops.reduce((a, v) => a + v, 0).toFixed(1) },
  longTasks: { n: r.longs.length, max: r.longs.length ? +Math.max(...r.longs).toFixed(0) : 0 },
  three: r.three ? { backend: r.three.backend, res: r.three.res, passes: r.three.passes, gpuMs: r.three.gpuMs, cpuRenderMs: r.three.cpuRenderMs, calls: r.three.calls, triangles: r.three.triangles } : null,
  // each hitch: interval / main-loop JS ms @ seconds into the recording
  hitchAt: (() => { let t = 0; return rows.map((x) => { t += x.iv; return [x.iv, x.js, t]; }); })().filter(([v]) => v > lim).slice(0, 16).map(([v, j, t]) => `${v.toFixed(0)}/${j.toFixed(1)}@${(t / 1000).toFixed(2)}s`),
  errors: errors.slice(0, 3),
};
console.log(JSON.stringify(out));
