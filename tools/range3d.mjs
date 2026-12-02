// The 3D training range in the browser (task G1b; docs/RENDER3D.md "The 3D range"): `?mesh=range` (physics, navigation,
// the mesh world and the three.js scene on), headed Chromium on the real GPU, as tools/three-actors.mjs.
//   probe     load, play a second, print the scene's report and any console error, and capture the frame
//   stations  the station set: each core station, the pond, the tall grass and waiting stations, framed from the game
//             camera with each species (Tynamo, the lowest eye; Charmander; Hariyama), plus the plants beyond the near
//             fade from Tynamo's eye
//   shape     the shape sheet's frames: one pose per variant of the shape block (dev parameters chamfer, irr, strokes)
// usage: node tools/range3d.mjs <build dir>/index.html <out dir> <probe|stations|shape> [--backend webgpu|webgl] [--query 'k=v&…'] [filter]
import { chromium } from 'playwright';
import { mkdirSync, writeFileSync } from 'node:fs';

const argv = process.argv.slice(2);
const opt = (k, d) => (argv.includes(k) ? argv.splice(argv.indexOf(k), 2)[1] : d);
const backend = opt('--backend', 'webgpu'), extra = opt('--query', '');
const [file, out, what = 'probe', filter] = argv;
mkdirSync(out, { recursive: true });

/** a pose: stand at (x, z), look toward (tx, tz), the view pitched by `pitch` rad (+ down) */
const STATIONS = [
  { id: 'spawn-north', at: [0, 12], look: [0, -4] },
  { id: 'firing-field', at: [2, 6], look: [0, -6] },
  { id: 'cover-rocks', at: [-3, 3], look: [-6, -4] },
  { id: 'terrace', at: [-22, 4], look: [-27, -6] },
  { id: 'jump-block', at: [18, -4], look: [25, -12] },
  { id: 'pond', at: [16, 16], look: [26, 26] },
  { id: 'tall-grass', at: [-6, 22], look: [-12, 17.5] },
  { id: 'throwables', at: [0.5, 11], look: [0.5, 5] },
  { id: 'ramp-step-wall', at: [-40, 10], look: [-52, 4] },
  { id: 'north-gaps', at: [0, -36], look: [0, -50] },
  { id: 'waiting-south', at: [40, 40], look: [52, 56] },
  { id: 'waiting-flight', at: [46, 46], look: [56, 58] },
];
const SPECIES = ['tynamo', 'charmander', 'hariyama'];
const SHAPES = [
  { id: 'a-flat', q: 'chamfer=0&irr=0&strokes=0' },
  { id: 'b-neutral', q: 'chamfer=0.05&irr=0.5&strokes=0' },
  { id: 'c-bold', q: 'chamfer=0.05&irr=1&strokes=0' },
  { id: 'd-bold-strokes', q: 'chamfer=0.05&irr=1&strokes=1.5' },
];
const SHAPE_POSES = [STATIONS[2], STATIONS[3], STATIONS[11]];

const b = await chromium.launch({ headless: false, args: ['--allow-file-access-from-files', '--enable-unsafe-webgpu', '--ignore-gpu-blocklist'] });
const rows = [];

async function open(species, q) {
  const p = await b.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
  const logs = [];
  p.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') logs.push(m.text()); });
  p.on('pageerror', (e) => logs.push(String(e)));
  await p.goto(`file://${file}?capture=1&mesh=range&go=1&mode=range&species=${species}&backend=${backend}${q ? '&' + q : ''}${extra ? '&' + extra : ''}`);
  await p.waitForFunction(() => window.pokewatch?.ready && !window.pokewatch.loading && window.pokewatch.ctx, null, { timeout: 120000 });
  return { p, logs };
}

async function pose(p, s) {
  await p.evaluate(({ at, look }) => {
    const W = window.pokewatch, c = W.ctx, P = c.player;
    const y = c.world.height(at[0], at[1], 40);
    P.x = P.px = at[0]; P.z = P.pz = at[1]; P.y = P.py = y; P.vx = P.vz = P.vy = 0;
    W.renderer.snapCamera(c);
    const want = Math.atan2(look[0] - at[0], look[1] - at[1]);
    // Rig3D.look turns by −dyaw; its forward is (sin yaw, cos yaw)
    W.renderer.look(W.renderer.rig.yaw - want, 0);
  }, s);
  await p.evaluate('window.pokewatch.advance(0.5, { frames: 30 })');
  await p.waitForFunction(() => !window.pokewatch.loading, null, { timeout: 60000 });
  await p.waitForTimeout(80);
}

const report = (p) => p.evaluate(() => {
  const t = window.pokewatchThree.report(), c = window.pokewatch.ctx;
  return { source: c.rules.world.source, map: c.rules.world.map, physics: c.rules.physics.engine, nav: c.rules.nav.engine, backend: t.backend, calls: t.calls, triangles: t.triangles, frameMs: t.frameMs, gpuMs: t.gpuMs, mesh: t.mesh, world: t.world, boot: t.boot, cue: document.querySelector('#stationcue.show')?.textContent ?? null };
});

if (what === 'probe') {
  const { p, logs } = await open('charmander', 'perf=1');
  await p.evaluate('window.pokewatch.advance(1, { frames: 60 })');
  await p.waitForTimeout(200);
  await p.screenshot({ path: `${out}/probe.png` });
  const r = await report(p);
  console.log(JSON.stringify(r, null, 1));
  if (logs.length) console.log('console:\n  ' + logs.slice(0, 12).join('\n  '));
  rows.push({ id: 'probe', ...r, logs });
  await p.close();
} else if (what === 'stations') {
  for (const sp of SPECIES) {
    const { p, logs } = await open(sp, '');
    for (const s of STATIONS) {
      if (filter && !s.id.includes(filter)) continue;
      await pose(p, s);
      await p.screenshot({ path: `${out}/${s.id}-${sp}.jpg`, type: "jpeg", quality: 82 });
      const r = await report(p);
      rows.push({ id: `${s.id}-${sp}`, cue: r.cue, logs: logs.splice(0) });
      console.log(`${s.id}-${sp}${r.cue ? '  [' + r.cue + ']' : ''}`);
    }
    await p.close();
  }
} else if (what === 'shape') {
  for (const v of SHAPES) {
    const { p, logs } = await open('charmander', v.q);
    for (const s of SHAPE_POSES) {
      await pose(p, s);
      await p.screenshot({ path: `${out}/${v.id}-${s.id}.jpg`, type: "jpeg", quality: 82 });
    }
    const r = await report(p);
    rows.push({ id: v.id, query: v.q, mesh: r.mesh, logs });
    console.log(`${v.id}: ${JSON.stringify(r.mesh?.builders ?? {})}`);
    await p.close();
  }
}
await b.close();
writeFileSync(`${out}/report.json`, JSON.stringify(rows, null, 1));
