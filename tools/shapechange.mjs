// The change yard's frames (task SH4; docs/SHAPES.md 3.12): the shape test ground with the shape switch on, the Pokémon
// at the yard looking south over its four objects, a frame before and one after each change (the change asked through
// pokewatch.object, the sim stepped one tick a frame as capture mode does), in Chrome's new headless mode on the real
// GPU. Prints each change's redraw (the view's report: the objects redrawn, the last redraw's ms, world rebuilds) and
// exits 1 on a console error or a change the view did not redraw.
// usage: node tools/shapechange.mjs <build dir>/index.html <out dir> [--backend webgpu|webgl] [--species id] [--headed]
import { chromium } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';

const [file0, out] = process.argv.slice(2);
if (!file0 || !out) { console.log('usage: node tools/shapechange.mjs <build dir>/index.html <out dir> [--backend webgpu|webgl] [--species id] [--headed]'); process.exit(2); }
const opt = (k, d) => { const i = process.argv.indexOf(k); return i >= 0 ? process.argv[i + 1] : d; };
const file = path.resolve(file0), backend = opt('--backend', 'webgpu'), species = opt('--species', 'tynamo'), headed = process.argv.includes('--headed');
fs.mkdirSync(out, { recursive: true });

/** the changes, in turn (the yard's objects, src/rules/maps/shapeground.ts), each with the frame's name */
const CHANGES = [
  ['move-slab', 'yard-slab', { at: [7, 10.5] }],
  ['turn-box', 'yard-box', { yaw: 1.2 }],
  ['state-boulder', 'yard-boulder', { state: 'low' }],
  ['remove-root', 'yard-root', { remove: true }],
  ['shape-slab', 'yard-slab', { shape: { gen: 'slab', params: { w: 80, d: 40, t: 10, y: -1, n: 9, jit: 0.1 }, seed: 52 } }],
  ['restore-root', 'yard-root', { state: '' }],
  ['static-boulder', 'boulder-step', { at: [-4.6, -12] }],
];

const b = await chromium.launch({ headless: !headed, channel: 'chromium', args: ['--allow-file-access-from-files', '--enable-unsafe-webgpu', '--ignore-gpu-blocklist'] });
let failed = 0;
try {
  const p = await b.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
  const logs = [];
  p.on('console', (m) => { if (m.type() === 'error') logs.push(m.text()); });
  p.on('pageerror', (e) => logs.push(String(e)));
  await p.goto(`file://${file}?capture=1&mesh=shapeground&shapes=1&go=1&mode=range&species=${species}&backend=${backend}`);
  await p.waitForFunction(() => window.pokewatch?.ready && !window.pokewatch.loading && window.pokewatch.ctx, null, { timeout: 120000 });
  const view = (at, look, pitch) => p.evaluate(({ at, look, pitch }) => {
    const W = window.pokewatch, c = W.ctx, P = c.player;
    P.x = P.px = at[0]; P.z = P.pz = at[1]; P.y = P.py = c.world.height(at[0], at[1], 40); P.vx = P.vz = P.vy = 0;
    W.renderer.snapCamera(c);
    W.renderer.look(W.renderer.rig.yaw - Math.atan2(look[0] - at[0], look[1] - at[1]), pitch);
  }, { at, look, pitch });
  const advance = async (s) => { await p.evaluate((s) => window.pokewatch.advance(s, { frames: Math.round(s * 60) }), s); await p.waitForTimeout(60); };
  const rep = () => p.evaluate(() => window.pokewatchThree.report().objects);
  await view([4.5, 1], [4.5, 16], 0.3); // (Rig3D.look adds its pitch to the view's)
  await advance(0.5);
  await p.screenshot({ path: `${out}/00-before.png` });
  let n = 1;
  for (const [name, id, change] of CHANGES) {
    if (name === 'static-boulder') { await view([0, -10], [-6, -12], 0); await advance(0.3); await p.screenshot({ path: `${out}/${String(n++).padStart(2, '0')}-before-${name}.png` }); }
    const r0 = await rep();
    const ok = await p.evaluate(({ id, change }) => window.pokewatch.object(id, change), { id, change });
    await advance(0.2);
    const r1 = await rep(), rev = await p.evaluate((id) => window.pokewatch.ctx.objects.byId.get(id).revision, id);
    await p.screenshot({ path: `${out}/${String(n++).padStart(2, '0')}-${name}.png` });
    const redrawn = r1.redraws > r0.redraws || r1.worldRebuilds > r0.worldRebuilds;
    console.log(`${redrawn && ok ? 'ok  ' : 'FAIL'} ${name.padEnd(15)} asked ${ok}, revision ${rev}, redraws ${r0.redraws}->${r1.redraws} (last ${r1.lastMs.toFixed(1)} ms), world rebuilds ${r1.worldRebuilds}, nodes ${r1.nodes}`);
    if (!redrawn || !ok) failed++;
  }
  if (logs.length) { console.log(`console errors:\n  ${logs.join('\n  ')}`); failed++; }
  console.log(failed ? `shapechange: ${failed} failed` : `shapechange: ok (${backend}), frames in ${out}`);
} finally { await b.close(); }
process.exit(failed ? 1 : 0);
