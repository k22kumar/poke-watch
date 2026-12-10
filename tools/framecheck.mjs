// The page's frame check (task X1b-2, docs/tasks/X1b-2.md item 9): the page with no query, in capture mode, drawn by two
// builds, frame by frame. Four scenes on the 3D range: the title's backdrop, the hero standing at the spawn, a shot hitting
// the Snorlax dummy (its damage number and particles), and a crowd with its signals. Each build draws them on both
// backends (WebGL 2 and WebGPU, `?backend=`, D50) in Chrome's new headless mode on the real GPU (`channel: 'chromium'`),
// one sim step per animation frame (F282, F283). Every frame of this build must equal the reference build's, pixel for
// pixel. The crosshair is a DOM element that capture mode never shows (src/main.ts frame() returns before
// updateLockHint): compare its markup apart (the task's record).
//   usage: node tools/framecheck.mjs <index.html> <out dir> --ref <other index.html> [--backend webgl|webgpu|both] [--headed]
// Prints "ok" / "FAIL" lines; exits 1 on any differing frame or page error. The frames and a diff image per differing
// frame (differing pixels in magenta) go to the out dir. Pass the same build as both to check the check's determinism.
import { chromium } from 'playwright';
import { mkdirSync, writeFileSync } from 'node:fs';
import { decodePng, encodePng } from '../scripts/lib/png.mjs';

const argv = process.argv.slice(2);
const opt = (k, d) => (argv.includes(k) ? argv.splice(argv.indexOf(k), 2)[1] : d);
const flag = (k) => argv.includes(k) && argv.splice(argv.indexOf(k), 1).length > 0;
const headed = flag('--headed');
const ref = opt('--ref', ''), which = opt('--backend', 'both');
const [file, out] = argv;
if (!file || !out || !ref) { console.error('usage: node tools/framecheck.mjs <index.html> <out dir> --ref <index.html> [--backend webgl|webgpu|both]'); process.exit(2); }
mkdirSync(out, { recursive: true });
const BACKENDS = which === 'both' ? ['webgl', 'webgpu'] : [which];
/** src/sim/types.ts BTN: the primary fire */
const BTN_BASIC = 16;

const b = await chromium.launch({ headless: !headed, channel: 'chromium', args: ['--allow-file-access-from-files', '--enable-unsafe-webgpu', '--ignore-gpu-blocklist'] });
let failed = false;
const line = (ok, text) => { if (!ok) failed = true; console.log(`${ok ? 'ok  ' : 'FAIL'} ${text}`); };

/** `s` seconds, one frame per advance call and then the next animation frame (F282); `fire`: the crosshair held on the
 *  Snorlax dummy with the primary down, as tests/browser/range.py fire_at sends it */
const STEP = async ([s, fire, btn]) => {
  const pw = window.pokewatch, n = Math.round(s * 60);
  for (let k = 0; k < n; k++) {
    let input;
    if (fire) {
      const c = pw.ctx, P = c.player, E = c.enemies; let i = -1;
      for (let j = 0; j < E.hi; j++) if (E.alive[j] && c.speciesIndex[E.species[j]].id === 'snorlax') i = j;
      if (i >= 0) {
        const tx = E.x[i], ty = E.y[i] + E.tall[i] / 2, tz = E.z[i], ox = P.x, oy = P.y + 1.2, oz = P.z;
        let dx = tx - ox, dy = ty - oy, dz = tz - oz; const L = Math.hypot(dx, dy, dz); dx /= L; dy /= L; dz /= L;
        input = { btn, aim: { ox: Math.fround(ox - dx * 4.5), oy: Math.fround(oy - dy * 4.5), oz: Math.fround(oz - dz * 4.5), dx: Math.fround(dx), dy: Math.fround(dy), dz: Math.fround(dz) }, aimX: tx, aimZ: tz, aimDev: 'mouse' };
      }
    }
    pw.advance(s / n, { frames: 1, input });
    await new Promise((r) => requestAnimationFrame(r));
  }
  return pw.ctx ? pw.ctx.time : null;
};
const step = (p, s, fire = false) => p.evaluate(STEP, [s, fire, BTN_BASIC]);

async function open(page, backend, query) {
  const p = await b.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
  const errors = [];
  p.on('pageerror', (e) => errors.push(String(e)));
  p.on('console', (m) => { if (m.type() === 'error' && !m.text().includes('GPU stall')) errors.push(m.text()); });
  await p.goto(`file://${page}?capture=1&backend=${backend}${query ? '&' + query : ''}`);
  await p.waitForFunction(() => window.pokewatch?.ready && !window.pokewatch.loading, null, { timeout: 120000 });
  return { p, errors };
}
const settle = (p) => p.waitForFunction(() => !window.pokewatch.loading, null, { timeout: 60000 });
const shot = async (p) => decodePng(await p.screenshot({ animations: 'disabled' }));

/** one build's four frames on one backend */
async function frames(page, backend) {
  const F = {};
  // 1. the title: its backdrop run, the camera turning round the Pokémon at the range's landmark marker
  // (the title screen covers the scene: the backdrop frame is the same moment with the DOM UI hidden)
  { const { p, errors } = await open(page, backend, '');
    await step(p, 0.5);
    F.title = await shot(p);
    await p.evaluate(() => { document.getElementById('ui').style.visibility = 'hidden'; });
    F.backdrop = await shot(p);
    F.titleErrors = errors; await p.close(); }
  // 2–4. a match: Charmander on the range
  const { p, errors } = await open(page, backend, 'go=1&mode=range&species=charmander');
  // the HUD's intro and the map's plaque leave on the wall clock (src/ui/ui.ts: 4 s and 3.4 s after the match starts),
  // not on sim time: let them go first, so every frame shows the settled HUD
  await p.waitForTimeout(4500);
  await step(p, 1);
  F.spawn = await shot(p);
  // 3. the primary held on the Snorlax dummy: the shots, the hit, its number and particles
  await step(p, 0.7, true);
  F.shot = await shot(p);
  // 4. a crowd: eight Rattata ahead of the hero (the camera looks north, −z at the start), their signals
  await p.evaluate(() => { for (let k = 0; k < 8; k++) window.pokewatch.spawn('rattata', -5 + (k % 4) * 3.2, -7 - Math.floor(k / 4) * 3); });
  await settle(p);
  await step(p, 1.5, true);
  F.crowd = await shot(p);
  F.errors = errors; await p.close();
  return F;
}

const SCENES = ['title', 'backdrop', 'spawn', 'shot', 'crowd'];
let same = 0, all = 0;
for (const backend of BACKENDS) {
  const A = await frames(file, backend), R = await frames(ref, backend);
  for (const s of SCENES) {
    const a = A[s], r = R[s];
    writeFileSync(`${out}/${backend}-${s}-this.png`, encodePng(a.width, a.height, a.data));
    writeFileSync(`${out}/${backend}-${s}-ref.png`, encodePng(r.width, r.height, r.data));
    let d = 0;
    const m = Uint8Array.from(a.data);
    if (a.width !== r.width || a.height !== r.height) d = -1;
    else for (let i = 0; i < a.data.length; i += 4) {
      if (a.data[i] !== r.data[i] || a.data[i + 1] !== r.data[i + 1] || a.data[i + 2] !== r.data[i + 2] || a.data[i + 3] !== r.data[i + 3]) { d++; m[i] = 255; m[i + 1] = 0; m[i + 2] = 255; }
    }
    if (d) writeFileSync(`${out}/${backend}-${s}-diff.png`, encodePng(a.width, a.height, m));
    all++; if (!d) same++;
    line(d === 0, `${backend} ${s}: ${d === 0 ? 'pixel-identical' : d < 0 ? 'the frame sizes differ' : `${d} pixels differ (${out}/${backend}-${s}-diff.png)`}`);
  }
  for (const [tag, F] of [['this', A], ['ref', R]]) {
    const errs = [...F.titleErrors, ...F.errors];
    line(errs.length === 0, `${backend} ${tag}: no page error${errs.length ? ': ' + errs.slice(0, 3).join(' | ') : ''}`);
  }
}
console.log(`${same} of ${all} frames identical`);
await b.close();
process.exit(failed ? 1 : 0);
