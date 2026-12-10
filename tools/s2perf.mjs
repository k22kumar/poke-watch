// Frame cost of the three.js scene in Chromium on the real GPU: Chrome's new headless mode (no window)
// by default, --headed for a visible, display-paced window (the method of the recorded S2 / D14 numbers). Ported from spike/s2-three (S2
// decision 6, F42) to the game page: the page boots the range (or a map) with the 3D scene, the tool spawns S2's crowd,
// steps half a second so it is past its spawn dissolve, freezes the sim (?speed=0) unless `live`, turns the camera at
// `orbit` deg/s, and prints one JSON line: the scene's report (frame, CPU render and GPU percentiles, draw calls,
// triangles, the world build) after `seconds` of frames.
// node tools/s2perf.mjs <build dir>/index.html '<query>' [seconds=8] [warm=3] [--shot out.png] [--uncapped] [--headed]
// The query is appended to ?perf=1&go=1&mode=range&species=charmander&. Its own keys: actors=<n> (default
// 240), orbit=<deg/s> (default 20), live=1 (the sim runs and the crowd walks onto the player), walk=<route> (task VS: the
// representative gameplay run, a scripted walk on a route of WALKS below, one loop per `seconds`, the camera looking
// along the walk; it implies live=1 and replaces the orbit). Everything else goes to the page (backend, map, mapseed,
// shadow, ink, bloom, bench3, …: docs/RENDER3D.md "Dev parameters"). The line also carries the machine's load average
// at the start and the end of the run (`load`: the 1-minute figure), since a frame-time tail needs a quiet machine.
import { chromium } from 'playwright';
import { loadavg } from 'node:os';

/** VS: the gameplay walks, as plan points (m) walked in a loop at constant speed. `bench` (the art bench): from the spawn
 *  across the meadow and under the field's trees, west past the terrace to the band's trees, south and east under the
 *  south trees, up the east side by the cliff and the great tree's side, back over the pond's north to the spawn */
const WALKS = {
  bench: [[0, 12], [4, 6], [-12, 8], [-36, 8], [-40, -26], [-4, -30], [26, -20], [45, -4], [46, 30], [30, 34], [0, 30], [0, 12]],
};

const argv = process.argv.slice(2);
const shot = argv.includes('--shot') ? argv[argv.indexOf('--shot') + 1] : null;
const [file, query = '', secs = '8', warm = '3'] = argv.filter((a, i) => !a.startsWith('--') && argv[i - 1] !== '--shot');
const uncapped = argv.includes('--uncapped');
const headed = argv.includes('--headed');
const q = new URLSearchParams(query);
const walkId = q.get('walk'), walk = walkId ? WALKS[walkId] : null;
if (walkId && !walk) { console.log(JSON.stringify({ error: `no walk '${walkId}' (known: ${Object.keys(WALKS).join(', ')})` })); process.exit(1); }
const actors = Number(q.get('actors') ?? 240), orbit = Number(q.get('orbit') ?? 20), live = q.get('live') === '1' || !!walk;
for (const k of ['actors', 'orbit', 'live', 'walk']) q.delete(k);
const load0 = loadavg()[0];
const res = /^(\d+)x(\d+)$/.exec(q.get('res') ?? '');
q.delete('res');
const [w, h] = res ? [Number(res[1]), Number(res[2])] : [1280, 720];
if (!live) q.set('speed', '0');
/** S2's crowd: chase walkers across the size classes (scripts/lib/crowd.ts CROWD_SPECIES) */
const CROWD = ['rattata', 'sandshrew', 'sentret', 'ekans', 'poliwag', 'gengar', 'geodude', 'zubat', 'cetoddle', 'centiskorch'];

const args = ['--allow-file-access-from-files', '--enable-unsafe-webgpu', '--ignore-gpu-blocklist'];
if (uncapped) args.push('--disable-gpu-vsync', '--disable-frame-rate-limit');
const b = await chromium.launch({ headless: !headed, channel: 'chromium', args });
const p = await b.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: 1 });
const logs = [];
p.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') logs.push(`${m.type()}: ${m.text()}`.slice(0, 300)); });
p.on('pageerror', (e) => logs.push('pageerror: ' + String(e).slice(0, 300)));
const t0 = Date.now();
await p.goto(`file://${file}?perf=1&go=1&mode=range&species=charmander&${q}`);
try {
  await p.waitForFunction(() => window.pokewatch?.ready && window.pokewatchThree, null, { timeout: 120000 });
  // the crowd on a golden-angle ring around the player, past its spawn dissolve
  await p.evaluate(([n, crowd]) => { const G = Math.PI * (3 - Math.sqrt(5)); for (let k = 0; k < n; k++) { const a = k * G, r = 6 + 24 * ((k * 0.618034) % 1); window.pokewatch.spawn(crowd[k % crowd.length], Math.cos(a) * r, Math.sin(a) * r); } }, [actors, CROWD]);
  await p.waitForFunction(() => !window.pokewatch.loading, null, { timeout: 60000 });
  await p.evaluate(() => { const c = window.pokewatch.ctx; for (let k = 0; k < 30; k++) { c.player.iframes = 1; window.pokewatch.advance(1 / 60, { frames: 1 }); } });
  // VS: the walk: the player stands on the route's point for the time since the start (one loop per `seconds`), the
  // camera turns toward the walk's direction at most 90°/s, the player keeps its invulnerability
  if (walk) await p.evaluate(([pts, period]) => {
    const seg = pts.slice(1).map((b, i) => { const a = pts[i]; return { a, b, len: Math.hypot(b[0] - a[0], b[1] - a[1]) }; });
    const total = seg.reduce((n, s) => n + s.len, 0), t0 = performance.now();
    let last = t0;
    const at = (d) => { d = ((d % total) + total) % total; for (const s of seg) { if (d <= s.len) { const f = d / s.len; return [s.a[0] + (s.b[0] - s.a[0]) * f, s.a[1] + (s.b[1] - s.a[1]) * f]; } d -= s.len; } return pts[0]; };
    const tick = (t) => {
      const W = window.pokewatch, c = W.ctx, dt = Math.min(0.1, (t - last) / 1000); last = t;
      if (c) {
        const d = ((t - t0) / 1000 / period) * total, [x, z] = at(d), [ax, az] = at(d + 4), P = c.player;
        P.x = P.px = x; P.z = P.pz = z; P.y = P.py = c.world.height(x, z, 40); P.vx = P.vz = P.vy = 0; P.iframes = 1;
        const want = Math.atan2(ax - x, az - z), rig = W.renderer.rig;
        let dy = rig.yaw - want; dy = Math.atan2(Math.sin(dy), Math.cos(dy));
        const lim = (Math.PI / 2) * dt; W.renderer.look(Math.max(-lim, Math.min(lim, dy)), 0);
      }
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }, [walk, Number(secs)]);
  // the orbit: the camera turns every frame; the player keeps its invulnerability on a live run
  else await p.evaluate(([deg, keep]) => { let last = performance.now(); const tick = (t) => { const dt = (t - last) / 1000; last = t; window.pokewatch.renderer.look(deg * Math.PI / 180 * dt, 0); if (keep && window.pokewatch.ctx) window.pokewatch.ctx.player.iframes = 1; requestAnimationFrame(tick); }; requestAnimationFrame(tick); }, [orbit, live]);
} catch (e) { console.log(JSON.stringify({ error: String(e), logs })); await b.close(); process.exit(1); }
await p.waitForTimeout(Number(warm) * 1000);
const r = await p.evaluate((s) => window.pokewatchThree.collect(s), Number(secs));
// I2b: the information gate's time per frame (render/gate.ts, CL-Q7) over the same frames, ms
r.gateMs = await p.evaluate(() => { const g = window.pokewatch.renderer.gate; if (!g) return null; const a = [...g.samples].sort((x, y) => x - y), q = (f) => Math.round(a[Math.min(a.length - 1, Math.floor(f * (a.length - 1)))] * 1000) / 1000; return { p50: q(0.5), p95: q(0.95), p99: q(0.99), tested: g.tested }; });
if (shot) await p.screenshot({ path: shot });
const gpu = await p.evaluate(async () => {
  const a = await navigator.gpu?.requestAdapter?.();
  const info = a?.info ?? {};
  return { webgpu: !!a, vendor: info.vendor, architecture: info.architecture, timestamp: a?.features?.has('timestamp-query') ?? false };
});
console.log(JSON.stringify({ query: q.toString(), res: `${w}x${h}`, actors, orbit: walk ? null : orbit, walk: walkId, live, uncapped, headed, load: [Math.round(load0 * 100) / 100, Math.round(loadavg()[0] * 100) / 100], ...r, gpu, logs: [...new Set(logs)].slice(0, 8), wall: Date.now() - t0 }));
await b.close();
