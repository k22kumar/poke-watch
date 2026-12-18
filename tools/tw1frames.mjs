// Task TW1's frames (docs/tasks/TW1.md item 7): the shape test ground from the gameplay camera, in capture mode (one
// sim step per frame), in Chrome's new headless mode on the real GPU. Three places the owner named (2026-12-17):
//   corner-*  a Pokémon beside a wall corner (the yard box's and the slope wall's), the camera looking past the corner:
//             before task TW1 the corner crossed the card ("splitting the Pokémon in half")
//   log-*     a big Pokémon standing on the yard root ("the log"), the camera across it
//   slide-*   Feraligatr walking off the log's end, a frame every 3 ticks (the roll-off)
// Run it on two builds (a reference build and this one) into two folders and compare the files by name. Exits 1 on a
// console error.
// usage: node tools/tw1frames.mjs <build dir>/index.html <out dir> [--backend webgpu|webgl] [--only <prefix>] [--headed]
import { chromium } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';

const [file0, out] = process.argv.slice(2);
if (!file0 || !out) { console.log('usage: node tools/tw1frames.mjs <build dir>/index.html <out dir> [--backend webgpu|webgl] [--only <prefix>] [--headed]'); process.exit(2); }
const opt = (k, d) => { const i = process.argv.indexOf(k); return i >= 0 ? process.argv[i + 1] : d; };
const file = path.resolve(file0), backend = opt('--backend', 'webgpu'), only = opt('--only', ''), headed = process.argv.includes('--headed');
fs.mkdirSync(out, { recursive: true });

/** a still: the species, where it stands, the point the camera looks toward, the view's pitch */
const STILLS = [
  // a body beside a wall, the camera looking along it: the card's flat picture meets the wall's face about one footprint
  // to the side of the axis, so the art past the footprint went behind the wall ("splitting the Pokémon in half"). The
  // slope's south wall (its south face z 12.4, x -8 to -5.4, 2.2 m high) on the body's right, 2 cm clear of it, the
  // camera looking west along the wall (its lens behind the left shoulder stays clear of the wall)
  ['corner-wall-pichu', 'pichu', [-6.4, 12.08], [-14, 12.08], 0, null],
  ['corner-wall-totodile', 'totodile', [-6.4, 11.98], [-14, 11.98], 0, null],
  ['corner-wall-croconaw', 'croconaw', [-6.4, 11.92], [-14, 11.92], 0, null],
  ['corner-wall-tauros', 'tauros', [-6.4, 11.72], [-14, 11.72], 0, null],
  ['corner-wall-feraligatr', 'feraligatr', [-6.4, 11.50], [-14, 11.50], 0, null],
  // the log: standing on its top, the camera across it and along it
  ['log-feraligatr-across', 'feraligatr', [5.5, 16.5], [5.5, 22], 0.2],
  ['log-tauros-across', 'tauros', [5.5, 16.5], [5.5, 22], 0.2],
  ['log-croconaw-across', 'croconaw', [5.5, 16.5], [5.5, 22], 0.2],
  ['log-feraligatr-along', 'feraligatr', [5.0, 16.5], [9, 16.5], 0.2],
];

const b = await chromium.launch({ headless: !headed, channel: 'chromium', args: ['--allow-file-access-from-files', '--enable-unsafe-webgpu', '--ignore-gpu-blocklist'] });
let failed = 0;
try {
  const logs = [];
  const open = async (species) => {
    const p = await b.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
    p.on('console', (m) => { if (m.type() === 'error') logs.push(m.text()); });
    p.on('pageerror', (e) => logs.push(String(e)));
    await p.goto(`file://${file}?capture=1&mesh=shapeground&shapes=1&go=1&mode=range&species=${species}&backend=${backend}`);
    await p.waitForFunction(() => window.pokewatch?.ready && !window.pokewatch.loading && window.pokewatch.ctx, null, { timeout: 120000 });
    return p;
  };
  const view = (p, at, look, pitch) => p.evaluate(({ at, look, pitch }) => {
    const W = window.pokewatch, c = W.ctx, P = c.player;
    P.x = P.px = at[0]; P.z = P.pz = at[1]; P.y = P.py = c.world.height(at[0], at[1], 40); P.vx = P.vz = P.vy = 0; P.kx = P.kz = 0;
    W.renderer.snapCamera(c);
    W.renderer.look(-Math.atan2(look[0] - at[0], look[1] - at[1]), pitch); // a delta: a fresh page looks north (+z), +delta turns west
  }, { at, look, pitch });
  const advance = (p, s) => p.evaluate((s) => window.pokewatch.advance(s, { frames: Math.round(s * 60) }), s);
  const where = (p) => p.evaluate(() => { const P = window.pokewatch.ctx.player; return [P.x, P.y, P.z].map((v) => v.toFixed(3)).join(' '); });
  for (const [name, sp, at, look, pitch, subject] of STILLS) {
    if (only && !name.startsWith(only)) continue;
    const p = await open(sp);
    await view(p, at, look, pitch);
    await advance(p, 1.5); // the lens eases back out after the snap (CL-Q9's hold and ease)
    if (subject) {
      // an enemy of the species held at its place (its art loads first), facing the camera's side
      const [id, x, z] = subject;
      const e = await p.evaluate(({ id, x, z }) => { const W = window.pokewatch, P = W.ctx.player; return W.spawn(id, x - P.x, z - P.z); }, { id, x, z });
      await p.waitForFunction(() => !window.pokewatch.loading, null, { timeout: 60000 });
      for (let k = 0; k < 40; k++) {
        await p.evaluate(({ e, x, z }) => { const E = window.pokewatch.ctx.enemies; E.x[e] = E.px[e] = x; E.z[e] = E.pz[e] = z; E.vx[e] = E.vz[e] = 0; }, { e, x, z });
        await advance(p, 1 / 60);
      }
    }
    await p.waitForTimeout(60);
    await p.screenshot({ path: `${out}/${name}.png` });
    console.log(`${name.padEnd(28)} feet ${await where(p)}`);
    await p.close();
  }
  if (!only || 'slide'.startsWith(only) || only.startsWith('slide')) {
    // Feraligatr on the log facing east along it, walking off its east end (W held)
    const p = await open('feraligatr');
    await view(p, [5.6, 16.5], [9, 16.5], 0.2);
    await advance(p, 0.3);
    await p.keyboard.down('KeyW');
    for (let k = 0; k < 30; k++) {
      await advance(p, 3 / 60);
      await p.waitForTimeout(30);
      await p.screenshot({ path: `${out}/slide-${String(k).padStart(2, '0')}.png` });
      console.log(`slide-${String(k).padStart(2, '0')} feet ${await where(p)}`);
    }
    await p.keyboard.up('KeyW');
    await p.close();
  }
  if (logs.length) { console.log(`console errors:\n  ${logs.join('\n  ')}`); failed++; }
} finally { await b.close(); }
console.log(failed ? 'tw1frames: console errors' : `tw1frames: frames in ${out}`);
process.exit(failed ? 1 : 0);
