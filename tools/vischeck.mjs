// The 3D view's visibility check (task VR, D26; docs/VISIBILITY.md): on the 3D range (`?mesh=range`), in Chrome's new
// headless mode on the real GPU, as tools/range3d.mjs. The range's Snorlax dummy is slid sideways out from behind the
// 3.70 m rung of the cover ladder while the camera holds still; at each step the frame with Snorlax is compared with the
// frame without it (Snorlax moved far away), inside its card's screen box. The pixels that differ are the Snorlax
// pixels that draw.
//   check   natural hiding (the default policy): at a step where the wall hides part of Snorlax (between 15 % and 85 %
//           of the open frame's pixels), the visible part draws, at full opacity: the 4 × 4 blocks that draw whole are
//           no rarer than in the open (a dissolving body discards one pixel of every 4 × 4 block at any fade). Prints
//           "ok" / "FAIL" lines (the gate runner's okLines judge). With --eye it also prints the same sweep under
//           ?vis=eye, the anti-peek gate, for the record (where Snorlax vanishes).
//   same    --ref <other index.html>: the frames of the sweep under ?vis=eye on this build against the same frames with
//           no parameter on the other build (today's game before VR): every pixel equal.
//   conceal (task TW3) the experiment camera against concealment: Snorlax in and behind the tall grass and behind the cover
//           ladder's rungs, the same lens with the flag off and on; the pixels drawn only with the flag on must be 0.
//           --never sets the experiment's concealment row to 0 (leaves and grass never fade), so the pixels drawn only
//           with the flag off are what today's fade shows through concealment (ROADMAP F328)
// usage: node tools/vischeck.mjs <build dir>/index.html <out dir> [check|same|wall|conceal] [--ref <index.html>] [--eye] [--backend webgpu|webgl] [--query 'k=v&…'] [--headed]
import { chromium } from 'playwright';
import { mkdirSync, writeFileSync } from 'node:fs';
import { decodePng, encodePng } from '../scripts/lib/png.mjs';

const argv = process.argv.slice(2);
const opt = (k, d) => (argv.includes(k) ? argv.splice(argv.indexOf(k), 2)[1] : d);
const flag = (k) => argv.includes(k) && argv.splice(argv.indexOf(k), 1).length > 0;
const headed = flag('--headed'), withEye = flag('--eye'), never = flag('--never');
const backend = opt('--backend', 'webgpu'), ref = opt('--ref', '');
const extra = opt('--query', '');
const [file, out, what = 'check'] = argv;
if (!file || !out) { console.error('usage: node tools/vischeck.mjs <index.html> <out dir> [check|same] [--ref <index.html>] [--eye]'); process.exit(2); }
mkdirSync(out, { recursive: true });

// the pose: the partner 4.5 m south of the cover ladder's 3.70 m rung (x −48..−45, z −51..−50), looking north along x = −46.5;
// Snorlax walks east behind it at z = −54, from behind the rung's middle out into the open
const POSE = { at: [-46.5, -46], look: [-46.5, -60] };
const SNORLAX_Z = -54, STEPS = Array.from({ length: 25 }, (_, k) => -46.5 + k * 0.25);
const AWAY = [60, 60];

const b = await chromium.launch({ headless: !headed, channel: 'chromium', args: ['--allow-file-access-from-files', '--enable-unsafe-webgpu', '--ignore-gpu-blocklist'] });
let failed = false;
const line = (ok, text) => { if (!ok) failed = true; console.log(`${ok ? 'ok  ' : 'FAIL'} ${text}`); };

async function open(page, q) {
  const p = await b.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
  const logs = [];
  p.on('pageerror', (e) => logs.push(String(e)));
  await p.goto(`file://${page}?capture=1&mesh=range&go=1&mode=range&species=charmander&backend=${backend}${q ? '&' + q : ''}${extra ? '&' + extra : ''}`);
  await p.waitForFunction(() => window.pokewatch?.ready && !window.pokewatch.loading && window.pokewatch.ctx, null, { timeout: 120000 });
  // the pose, and the Snorlax dummy (the tallest enemy on the range) found
  const slot = await p.evaluate(({ at, look }) => {
    const W = window.pokewatch, c = W.ctx, P = c.player, E = c.enemies;
    const y = c.world.height(at[0], at[1], 40);
    P.x = P.px = at[0]; P.z = P.pz = at[1]; P.y = P.py = y; P.vx = P.vz = P.vy = 0;
    W.renderer.snapCamera(c);
    W.renderer.look(W.renderer.rig.yaw - Math.atan2(look[0] - at[0], look[1] - at[1]), 0);
    let s = -1;
    for (let i = 0; i < E.hi; i++) if (E.alive[i] && (s < 0 || E.tall[i] > E.tall[s])) s = i;
    return s;
  }, POSE);
  return { p, logs, slot };
}

/** place Snorlax (and every other enemy far away), step a quarter second, and return the frame and Snorlax's screen box */
async function frame(p, slot, x, z) {
  const box = await p.evaluate(({ slot, x, z, away }) => {
    const W = window.pokewatch, c = W.ctx, E = c.enemies;
    for (let i = 0; i < E.hi; i++) {
      if (!E.alive[i]) continue;
      const [ex, ez] = i === slot ? [x, z] : [away[0] + i * 3, away[1]];
      E.x[i] = E.px[i] = ex; E.z[i] = E.pz[i] = ez; E.vx[i] = E.vz[i] = 0;
      E.y[i] = E.py[i] = c.world.height(ex, ez);
    }
    return null;
  }, { slot, x, z, away: AWAY });
  void box;
  await p.evaluate('window.pokewatch.advance(0.25, { frames: 15 })');
  // the box from where Snorlax stands after the step (the card: its radius × 1.6 to each side, its height × 1.3 up)
  const r = await p.evaluate(({ slot }) => {
    const W = window.pokewatch, c = W.ctx, E = c.enemies, R = W.renderer, M = R.VP, eye = R.eye;
    const x = E.x[slot], y = E.y[slot], z = E.z[slot], h = E.tall[slot] * 1.3, w = E.radius[slot] * 1.6;
    const dx = x - eye[0], dz = z - eye[2], L = Math.hypot(dx, dz) || 1, rx = dz / L, rz = -dx / L;
    let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
    for (const [a, u] of [[-1, 0], [1, 0], [-1, 1], [1, 1]]) {
      const px = x + rx * a * w, py = y + u * h, pz = z + rz * a * w;
      const cw = M[3] * px + M[7] * py + M[11] * pz + M[15];
      const sx = ((M[0] * px + M[4] * py + M[8] * pz + M[12]) / cw * 0.5 + 0.5) * innerWidth;
      const sy = (1 - ((M[1] * px + M[5] * py + M[9] * pz + M[13]) / cw * 0.5 + 0.5)) * innerHeight;
      x0 = Math.min(x0, sx); x1 = Math.max(x1, sx); y0 = Math.min(y0, sy); y1 = Math.max(y1, sy);
    }
    return { x0: Math.max(0, Math.floor(x0)), y0: Math.max(0, Math.floor(y0)), x1: Math.min(innerWidth, Math.ceil(x1)), y1: Math.min(innerHeight, Math.ceil(y1)), seen: R.gate ? R.gate.vis[slot] : 1, at: [x, y, z] };
  }, { slot });
  return { img: decodePng(await p.screenshot()), box: r };
}

/** the Snorlax pixels: where the frame with it differs from the frame without it, inside the box */
function mask(withS, without, box) {
  const W = withS.width, m = new Uint8Array(W * withS.height);
  let n = 0;
  for (let y = box.y0; y < box.y1; y++) for (let x = box.x0; x < box.x1; x++) {
    const o = (y * W + x) * 4, a = withS.data, c = without.data;
    if (Math.abs(a[o] - c[o]) + Math.abs(a[o + 1] - c[o + 1]) + Math.abs(a[o + 2] - c[o + 2]) > 6) { m[y * W + x] = 1; n++; }
  }
  // 4 × 4 blocks (screen-aligned, as the dissolve's ordered dither) with at least one Snorlax pixel, and those whole
  let any = 0, whole = 0;
  for (let y = box.y0 & ~3; y < box.y1; y += 4) for (let x = box.x0 & ~3; x < box.x1; x += 4) {
    let k = 0;
    for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) k += m[(y + j) * W + x + i] ?? 0;
    if (k) any++;
    if (k === 16) whole++;
  }
  return { n, m, whole: any ? whole / any : 0 };
}

function save(img, m, name) {
  if (m) writeFileSync(`${out}/${name}-frame.png`, encodePng(img.width, img.height, img.data));
  const d = Uint8Array.from(img.data);
  if (m) for (let i = 0; i < m.length; i++) if (m[i]) { d[i * 4] = 255; d[i * 4 + 1] = 0; d[i * 4 + 2] = 255; }
  writeFileSync(`${out}/${name}.png`, encodePng(img.width, img.height, d));
}

/** the sweep on one page: per step, the Snorlax pixel count, the whole-block share and the marks' share */
async function sweep(q, tag) {
  const { p, logs, slot } = await open(file, q);
  const empty = (await frame(p, slot, AWAY[0] - 9, AWAY[1])).img;
  const rows = [];
  for (const x of STEPS) {
    const f = await frame(p, slot, x, SNORLAX_Z);
    const k = mask(f.img, empty, f.box);
    rows.push({ x, n: k.n, whole: k.whole, seen: f.box.seen, img: f.img, m: k.m, box: f.box });
  }
  await p.close();
  const open_ = rows.reduce((a, r) => (r.n > a.n ? r : a), rows[0]);
  console.log(`${tag}: Snorlax pixels per step (x: pixels, whole-block share, marks' share)`);
  console.log('  ' + rows.map((r) => `${r.x.toFixed(2)}: ${r.n} ${r.whole.toFixed(2)} ${r.seen.toFixed(2)}`).join('\n  '));
  if (logs.length) console.log('  page errors: ' + logs.slice(0, 4).join(' | '));
  return { rows, open: open_, logs };
}

if (what === 'check') {
  const C = await sweep('', 'camera (default)');
  const O = C.open;
  save(O.img, O.m, 'camera-open');
  line(O.n > 2000 && O.whole > 0.5, `camera: the open Snorlax draws (${O.n} pixels, ${(O.whole * 100).toFixed(0)} % of its blocks whole)`);
  // the steps on the way out from behind the wall (before the open step: further east the screen's edge and the HUD
  // take their own share)
  const out_ = C.rows.filter((r) => r.x < O.x);
  const part = out_.filter((r) => r.n >= O.n * 0.15 && r.n <= O.n * 0.85);
  line(part.length > 0, `camera: ${part.length} steps where the wall hides part of Snorlax (15–85 % of the open pixels)`);
  const mid = part.reduce((a, r) => (Math.abs(r.n / O.n - 0.5) < Math.abs(a.n / O.n - 0.5) ? r : a), part[0] ?? O);
  if (part.length) {
    save(mid.img, mid.m, 'camera-part');
    const worst = part.reduce((a, r) => Math.min(a, r.whole / O.whole), Infinity);
    line(worst >= 0.6, `camera: the visible part draws at full opacity at every partly hidden step (whole blocks at least ${(worst * 100).toFixed(0)} % of the open share; a dissolve leaves none)`);
    line(part.every((r) => r.seen >= 1), `camera: its marks show at every partly hidden step (share ${Math.min(...part.map((r) => r.seen)).toFixed(2)})`);
    console.log(`  the frame at x ${mid.x.toFixed(2)} (${(mid.n / O.n * 100).toFixed(0)} % visible): ${out}/camera-part.png`);
  }
  // owner, VR answer 1: the marks show while any part shows (a sliver of 5 % of the open pixels or more)
  const sliver = out_.filter((r) => r.n >= O.n * 0.05);
  line(sliver.every((r) => r.seen >= 1), `camera: the marks show at every step where 5 % or more of Snorlax draws (${sliver.length} steps; lowest share ${Math.min(...sliver.map((r) => r.seen)).toFixed(2)})`);
  const none = out_.filter((r) => r.n === 0);
  console.log(`  steps where nothing draws: ${none.length}, the marks shown at ${none.filter((r) => r.seen > 0).length} of them (the samples reach past the drawn sprite)`);
  // fully behind the rung's middle: nothing draws, and the marks hide
  const hid = C.rows[0];
  line(hid.n < O.n * 0.05 && hid.seen === 0, `camera: behind the middle of the wall nothing draws (${hid.n} pixels) and the marks hide (share ${hid.seen.toFixed(2)})`);
  line(C.logs.length === 0, `camera: no page error`);
  if (withEye) {
    const E = await sweep('vis=eye', 'eye (?vis=eye)');
    const at = E.rows.find((r) => r.x === mid.x);
    if (at) { save(at.img, at.m, 'eye-part'); console.log(`  eye at x ${mid.x.toFixed(2)}: ${at.n} pixels (${(at.n / E.open.n * 100).toFixed(0)} % of its open), share ${at.seen.toFixed(2)}: ${out}/eye-part.png`); }
  }
} else if (what === 'same') {
  if (!ref) { console.error('same needs --ref <index.html>'); process.exit(2); }
  const pages = [await open(file, 'vis=eye'), await open(ref, '')];
  let diff = 0, frames = 0;
  for (const x of [STEPS[0], STEPS[6], STEPS[12], STEPS[24]]) {
    const [a, c] = [await frame(pages[0].p, pages[0].slot, x, SNORLAX_Z), await frame(pages[1].p, pages[1].slot, x, SNORLAX_Z)];
    let d = 0;
    for (let i = 0; i < a.img.data.length; i++) if (a.img.data[i] !== c.img.data[i]) d++;
    frames++; if (d) { diff++; save(a.img, null, `same-${x}-this`); save(c.img, null, `same-${x}-ref`); }
    line(d === 0, `eye: the frame at x ${x.toFixed(2)} equals the reference build's (${d} bytes differ)`);
  }
  console.log(`${frames - diff} of ${frames} frames identical`);
} else if (what === 'wall') {
  // Snorlax standing against the rung's east face (its body touching it), seen from three sides: does its camera-facing
  // card cut into the wall? Frames for the record (docs/VISIBILITY.md), no assertion
  const { p, slot } = await open(file, '');
  const r = await p.evaluate((s) => window.pokewatch.ctx.enemies.radius[s], slot);
  const x = -45 + r + 0.02, z = -50.5;
  const views = [{ id: 'front', at: [x + 1, -43] }, { id: 'side', at: [x + 7, -48.5] }, { id: 'grazing', at: [x + 4, -43] }];
  for (const v of views) {
    await p.evaluate(({ at, look }) => {
      const W = window.pokewatch, c = W.ctx, P = c.player;
      P.x = P.px = at[0]; P.z = P.pz = at[1]; P.y = P.py = c.world.height(at[0], at[1], 40); P.vx = P.vz = P.vy = 0;
      W.renderer.snapCamera(c);
      W.renderer.look(W.renderer.rig.yaw - Math.atan2(look[0] - at[0], look[1] - at[1]), 0);
    }, { at: v.at, look: [x, z] });
    const f = await frame(p, slot, x, z);
    save(f.img, null, `wall-${v.id}`);
    console.log(`wall-${v.id}: Snorlax (radius ${r.toFixed(2)} m) at ${x.toFixed(2)}, ${z}, seen from ${v.at.map((n) => n.toFixed(1))}: ${out}/wall-${v.id}.png`);
  }
  await p.close();
} else if (what === 'conceal') {
  // Task TW3 (D61 item 2; ROADMAP F328): the experiment camera (?camx=1, rules/camx.ts) must not show an enemy that
  // concealment hides with the flag off. Snorlax stands at each of a set of places in and behind the range's tall grass
  // (its concealment volume, x −14..−10, z 16..19) and behind the cover ladder's rungs (solid cover), seen from the same
  // lens with the flag off and on (the experiment's distance set to today's share, so the two lenses agree); the pixels
  // it draws with the flag on and not with it off are counted. 0 at every place is the gate
  const cases = [
    { id: 'grass-behind', at: [-12, 14.6], look: [-12, 24], spots: [-13.2, -12.6, -12, -11.4, -10.8].flatMap((x) => [16.6, 17.6, 18.6].map((z) => [x, z])) },
    { id: 'grass-inside', at: [-12, 17.2], look: [-12, 24], spots: [-13.2, -12.6, -11.4, -10.8].flatMap((x) => [15.8, 16.4, 18.4].map((z) => [x, z])) },
    { id: 'rungs', at: POSE.at, look: POSE.look, spots: [-48, -47, -46.5, -46, -45].map((x) => [x, SNORLAX_Z]) },
  ];
  // one fresh page per mode, each running the same steps, so both frames of a place are drawn at the same sim time
  const shots = { off: [], on: [] }, eyes = { off: [], on: [] };
  for (const mode of ['off', 'on']) {
    const { p, slot } = await open(file, mode === 'on' ? 'camx=1' : '');
    // no drifting petals: the experiment's materials, built once its flag is on, take draws from the capture's seeded
    // random stream, so the two pages' petals fall in other places (ROADMAP F324); let those in the air expire
    await p.evaluate(() => { const b = window.pokewatch.ctx.world.biome; try { b.particles = null; } catch { /* frozen */ } });
    await p.evaluate('window.pokewatch.advance(6, { frames: 360 })');
    for (const C of cases) {
      await p.evaluate(({ at, look, never }) => {
        const W = window.pokewatch, c = W.ctx, P = c.player;
        W.renderer.rig.x.distance = 0.6;
        if (never) W.renderer.rig.x.conceal = 0;
        P.x = P.px = at[0]; P.z = P.pz = at[1]; P.y = P.py = c.world.height(at[0], at[1], 40); P.vx = P.vz = P.vy = 0;
        W.renderer.snapCamera(c);
        W.renderer.look(W.renderer.rig.yaw - Math.atan2(look[0] - at[0], look[1] - at[1]), 0);
      }, { at: C.at, look: C.look, never });
      const empty = (await frame(p, slot, AWAY[0] - 9, AWAY[1])).img;
      // the flag-on page must run the experiment: its flag on and the world drawn with its fade materials (a check that
      // passes with the experiment off proves nothing)
      const run = await p.evaluate(() => ({ on: window.pokewatch.renderer.rig.x.on, camx: window.pokewatchThree.report().camx }));
      if (C === cases[0]) line(mode === 'on' ? run.on === true && run.camx?.on === true && run.camx.meshes > 0 : run.on === false && !run.camx?.on,
        `conceal: the ${mode} page ${mode === 'on' ? 'runs' : 'does not run'} the experiment (flag ${run.on}, fade ${run.camx?.on}, ${run.camx?.meshes ?? 0} meshes on its materials)`);
      eyes[mode].push(await p.evaluate(() => [...window.pokewatch.renderer.eye]));
      const list = [];
      for (const [x, z] of C.spots) { const f = await frame(p, slot, x, z); list.push({ k: mask(f.img, empty, f.box), img: f.img, x, z }); }
      shots[mode].push(list);
    }
    await p.close();
  }
  let total = 0, worst = 0, bad = 0;
  cases.forEach((C, ci) => {
    const a = eyes.off[ci], c = eyes.on[ci], lensMove = Math.hypot(c[0] - a[0], c[1] - a[1], c[2] - a[2]);
    const rows = shots.on[ci].map((r, i) => {
      const o = shots.off[ci][i].k.m, m = r.k.m;
      let extra = 0;
      const e = new Uint8Array(m.length);
      let less = 0;
      for (let j = 0; j < m.length; j++) { if (m[j] && !o[j]) { extra++; e[j] = 1; } else if (o[j] && !m[j]) less++; }
      return { ...r, off: shots.off[ci][i].k.n, on: r.k.n, extra, less, e };
    });
    const n = rows.reduce((q, r) => q + r.extra, 0);
    console.log(`  ${C.id}: pixels drawn only with the flag off (what the flag-off fade shows that the experiment hides): ${rows.reduce((q, r) => q + r.less, 0)}`);
    total += n; worst = Math.max(worst, ...rows.map((r) => r.extra));
    const w = rows.reduce((q, r) => (r.extra > q.extra ? r : q), rows[0]);
    if (w.extra) save(w.img, w.e, `conceal-${C.id}-extra`);
    if (lensMove > 0.01) bad++;
    console.log(`${C.id}: the lens moved ${lensMove.toFixed(3)} m between the flag off and on; Snorlax pixels (off / on / on only) per place:`);
    console.log('  ' + rows.map((r) => `${r.x.toFixed(1)},${r.z.toFixed(1)}: ${r.off} / ${r.on} / ${r.extra}`).join('\n  '));
  });
  line(bad === 0, `conceal: the two lenses agree at every case (${bad} cases differ by over 1 cm)`);
  line(total === 0, `conceal: with the flag on no enemy pixel shows that the flag-off camera hides (${total} pixels in all; the worst place ${worst})`);
} else { console.error(`unknown mode ${what}`); process.exit(2); }
await b.close();
process.exit(failed ? 1 : 0);
