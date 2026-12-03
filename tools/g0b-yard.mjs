// SPIKE G0b: the shape yard in the browser (?mesh=shapeyard), Chromium's new headless mode on the real GPU (SH0: was headed).
// Frames each yard piece from the game camera with a small, a medium and a large Pokémon, and prints the scene report.
// usage: node tools/g0b-yard.mjs <build dir>/index.html <out dir> [--map shapeyard] [--backend webgpu|webgl] [filter]
import { chromium } from 'playwright';
import { mkdirSync, writeFileSync } from 'node:fs';

const argv = process.argv.slice(2);
const opt = (k, d) => (argv.includes(k) ? argv.splice(argv.indexOf(k), 2)[1] : d);
const backend = opt('--backend', 'webgpu'), map = opt('--map', 'shapeyard'), speciesArg = opt('--species', 'tynamo,charmander,hariyama');
const [file, out, filter] = argv;
mkdirSync(out, { recursive: true });

const POSES = [
  { id: 'overview', at: [0, 30], look: [0, 0] },
  { id: 'leaning-rock', at: [-16, -14], look: [-21, -20] },
  { id: 'leaning-under', at: [-19.6, -19.2], look: [-24, -21], ref: 0.5 },
  { id: 'cluster', at: [-2, -16], look: [-2, -24] },
  { id: 'cluster-gap', at: [-5.2, -21], look: [-5.2, -28] },
  { id: 'arch', at: [19, -12], look: [19, -24] },
  { id: 'arch-under', at: [19, -19], look: [19, -30], ref: 1 },
  { id: 'tunnel-mouth', at: [22, 10], look: [23, 0] },
  { id: 'tunnel-inside', at: [22.6, 2], look: [23.2, -6], ref: 1 },
  { id: 'den', at: [-4, -6], look: [-4, -12] },
  { id: 'slopes', at: [-12, -8], look: [-12, 1] },
  { id: 'cover', at: [17, 22], look: [17, 13] },
  { id: 'cover-behind', at: [14.5, 12.5], look: [14.5, 22] },
  { id: 'plants', at: [-10, 22], look: [-12, 14] },
  { id: 'tall-grass', at: [-6, 17.5], look: [-6, 10] },
  { id: 'hollow', at: [-30, 6], look: [-30, -4], ref: 0 },
  { id: 'pool', at: [-28, 34], look: [-28, 22] },
];

const b = await chromium.launch({ headless: true, channel: 'chromium', args: ['--allow-file-access-from-files', '--enable-unsafe-webgpu', '--ignore-gpu-blocklist'] });
const rows = [];

async function open(species) {
  const p = await b.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
  const logs = [];
  p.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') logs.push(m.text()); });
  p.on('pageerror', (e) => logs.push(String(e)));
  await p.goto(`file://${file}?capture=1&mesh=${map}&go=1&mode=range&species=${species}&backend=${backend}&perf=1`);
  await p.waitForFunction(() => window.pokewatch?.ready && !window.pokewatch.loading && window.pokewatch.ctx, null, { timeout: 120000 });
  return { p, logs };
}

async function pose(p, s) {
  await p.evaluate(({ at, look, ref }) => {
    const W = window.pokewatch, c = W.ctx, P = c.player;
    const y = c.world.height(at[0], at[1], ref ?? 40);
    P.x = P.px = at[0]; P.z = P.pz = at[1]; P.y = P.py = y; P.vx = P.vz = P.vy = 0;
    W.renderer.snapCamera(c);
    const want = Math.atan2(look[0] - at[0], look[1] - at[1]);
    W.renderer.look(W.renderer.rig.yaw - want, 0);
  }, s);
  await p.evaluate('window.pokewatch.advance(0.5, { frames: 30 })');
  await p.waitForFunction(() => !window.pokewatch.loading, null, { timeout: 60000 });
  await p.waitForTimeout(80);
}

const report = (p) => p.evaluate(() => {
  const t = window.pokewatchThree.report(), c = window.pokewatch.ctx;
  return { source: c.rules.world.source, map: c.rules.world.map, backend: t.backend, calls: t.calls, triangles: t.triangles, frameMs: t.frameMs, gpuMs: t.gpuMs, world: t.world, boot: t.boot, player: [c.player.x, c.player.y, c.player.z] };
});

for (const sp of speciesArg.split(',')) {
  const { p, logs } = await open(sp);
  for (const s of POSES) {
    if (filter && !s.id.includes(filter)) continue;
    await pose(p, s);
    await p.screenshot({ path: `${out}/${s.id}-${sp}.jpg`, type: 'jpeg', quality: 82 });
    const r = await report(p);
    rows.push({ id: `${s.id}-${sp}`, ...r, logs: logs.splice(0) });
    console.log(`${s.id}-${sp}  y ${r.player[1].toFixed(2)}  gpu ${JSON.stringify(r.gpuMs)}`);
  }
  await p.close();
}
await b.close();
writeFileSync(`${out}/report-${speciesArg.replace(/,/g, '-')}${filter ? '-' + filter : ''}.json`, JSON.stringify(rows, null, 1));
