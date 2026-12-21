// Task TW1's frames (docs/tasks/TW1.md item 7): the shape test ground from the gameplay camera, in capture mode (one
// sim step per frame), in Chrome's new headless mode on the real GPU. Three places the owner named (2026-12-17):
//   corner-*  a Pokémon beside a wall corner (the yard box's and the slope wall's), the camera looking past the corner:
//             before task TW1 the corner crossed the card ("splitting the Pokémon in half")
//   log-*     a big Pokémon standing on the yard root ("the log"), the camera across it
//   slide-*   Feraligatr walking off the log's end, a frame every 3 ticks (the roll-off)
// Task TW1-R adds the `feet` set (`--set feet`; docs/tasks/TW1-R.md item 2): Pokémon standing on raised tops and on open
// ground, for "feet on the surface". The validation set and four more body shapes (Eelektross long, Mewtwo tall,
// Avalugg wide, Magnemite floating), each on open ground, the log, the yard box and slab, both ledges, the first
// terrace's edge, the 25° slope and the boulder's top (and the log, the yard box and slab and the 0.80 m ledge again
// held as an enemy and seen from about 3 m: `feet-held-*`), and on the 3D range's rock nearest its spawn; in three
// facing rows (toward the camera, across, away) with the camera across the top, so its near edge is in front of the
// body. `feet-all-*`: Feraligatr and Tauros on the log in all eight rows. Each frame is named feet-<place>-<species>-<row>.
// Run it on two builds (a reference build and this one) into two folders and compare the files by name. Exits 1 on a
// console error.
// usage: node tools/tw1frames.mjs <build dir>/index.html <out dir> [--backend webgpu|webgl] [--only <prefix>] [--set tw1|feet|tw2p] [--place <name>] [--tolerance <m>] [--headed]
// --tolerance sets the picture rule's tolerance (PICTURE.cardRule.tolerance) on each page before its frames (the TW2-P
// follow-up, F326)
import { chromium } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';

const [file0, out] = process.argv.slice(2);
if (!file0 || !out) { console.log('usage: node tools/tw1frames.mjs <build dir>/index.html <out dir> [--backend webgpu|webgl] [--only <prefix>] [--headed]'); process.exit(2); }
const opt = (k, d) => { const i = process.argv.indexOf(k); return i >= 0 ? process.argv[i + 1] : d; };
const file = path.resolve(file0), backend = opt('--backend', 'webgpu'), only = opt('--only', ''), headed = process.argv.includes('--headed'), set = opt('--set', 'tw1'), place0 = opt('--place', ''), tol = opt('--tolerance', '');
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
  const open = async (species, map = 'shapeground') => {
    const p = await b.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
    p.on('console', (m) => { if (m.type() === 'error') logs.push(m.text()); });
    p.on('pageerror', (e) => logs.push(String(e)));
    await p.goto(`file://${file}?capture=1&mesh=${map}${map === 'shapeground' ? '&shapes=1' : ''}&go=1&mode=range&species=${species}&backend=${backend}`);
    await p.waitForFunction(() => window.pokewatch?.ready && !window.pokewatch.loading && window.pokewatch.ctx, null, { timeout: 120000 });
    if (tol !== '') await p.evaluate((t) => { window.pokewatch.picture.cardRule.tolerance = t; }, Number(tol));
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
  if (set === 'tw2p') {
    // Task TW2-P (docs/tasks/TW2-P.md; the research's "Visual tests", docs/research/sprite-body-mismatch.md Step 5): a
    // Pokémon held as an enemy where a wall, cover or a roof meets its picture, seen by the player from about `D` m with
    // the player's own card hidden (its camera stands behind it). Each frame is named tw2p-<place>-<species>-<angle>.
    //   wall-*   beside the slope's south wall (face z 12.4), 2 cm clear, the camera east of it at 60, 75 and 90 degrees
    //            from the wall's normal (90: looking along the wall)
    //   cover-*  behind the 0.4 m wall at x -21.4 (west of it, hugging its far face), the camera east at 30 and 45 degrees
    //   roof-*   inside the tunnel (1.45 m clear), the camera outside its east mouth
    //   sweep-*  beside the slope's wall, the camera 10 m away every 15 degrees round it (the extremes)
    const hold = (p, row) => p.evaluate((row) => { const W = window.pokewatch; return W.advance(1 / 60, { frames: 1 }); }, row);
    // a training target (ROLE.target): pinned, it keeps the facing given, but it stands on the top surface; under a roof an
    // ordinary enemy (role 0), held in place each step, stays on the floor
    const page = async (sp, role = 4096) => {
      const p = await open('pichu');
      await p.evaluate(() => { window.pokewatch.renderer.debugHide.player = true; });
      const e = await p.evaluate(({ id, role }) => window.pokewatch.spawn(id, 0, 6, role), { id: sp, role });
      await p.waitForFunction(() => !window.pokewatch.loading, null, { timeout: 60000 });
      return { p, e };
    };
    /** the enemy at (x, z) (z less its footprint and 2 cm when `clear` is a face's z: the body south of it), facing `row` relative to
     *  the camera; the player `D` m away along the bearing `deg` (0 = +x, 90 = −z), looking at it */
    const pose = async ({ p, e }, name, x, z, D, deg, row = 0, clearZ = null, clearX = null, steps = 40, ref = 3) => {
      for (let k = 0; k < steps; k++) {
        await p.evaluate(({ e, x, z, D, deg, row, clearZ, clearX, k, ref }) => {
          // the body's clearance: its footprint, or its body radius for a body with none (a hovering one, as sim/enemy3d.ts
          // bodyR): a footprint of 0 put a hovering body inside the wall (TW2-P follow-up, F326)
          const W = window.pokewatch, c = W.ctx, E = c.enemies, P = c.player, f = E.foot[e] > 0 ? E.foot[e] : E.radius[e];
          const ex = clearX === null ? x : clearX - f - 0.02, ez = clearZ === null ? z : clearZ - f - 0.02;
          const a = (deg * Math.PI) / 180, px = ex + Math.cos(a) * D, pz = ez - Math.sin(a) * D;
          E.x[e] = E.px[e] = ex; E.z[e] = E.pz[e] = ez; if (ref !== null) E.y[e] = E.py[e] = c.world.height(ex, ez, ref); E.vx[e] = E.vz[e] = 0;
          if (k === 0) {
            P.x = P.px = px; P.z = P.pz = pz; P.y = P.py = c.world.height(px, pz, 40); P.vx = P.vz = P.vy = 0; P.kx = P.kz = 0;
            W.renderer.resetView(c); W.renderer.snapCamera(c);
            W.renderer.look(Math.PI - Math.atan2(ex - px, ez - pz), 0.05);
          }
          E.facing[e] = W.renderer.yaw - Math.PI + (row * Math.PI) / 4;
        }, { e, x, z, D, deg, row, clearZ, clearX, k, ref });
        await hold(p, row);
      }
      // an enemy within 20 m of the player turns to face it each step: set the row after the last step, then draw one
      // frame with no step (advance runs round(seconds × 60) steps: none here)
      await p.evaluate(({ e, row }) => { const W = window.pokewatch; W.ctx.enemies.facing[e] = W.renderer.yaw - Math.PI + (row * Math.PI) / 4; W.advance(0.001, { frames: 1 }); }, { e, row });
      await p.waitForTimeout(60);
      await p.screenshot({ path: `${out}/${name}.png` });
      console.log(name);
    };
    const SPECIES = only ? [only] : ['pichu', 'croconaw', 'tauros', 'feraligatr', 'avalugg', 'quilava', 'togetic'];
    for (const sp of SPECIES) {
      const h = await page(sp);
      if (!place0 || place0 === 'wall') for (const deg of [60, 75, 90]) for (const D of [10, 4]) await pose(h, `tw2p-wall-${sp}-${deg}-${D}m`, -6.4, 0, D, 90 - deg, 2, 12.4);
      if (!place0 || place0 === 'cover') for (const deg of [30, 45]) await pose(h, `tw2p-cover-${sp}-${deg}`, 0, 11, 10, deg, 2, null, -21.6);
      if ((!place0 || place0 === 'roof') && (sp === 'pichu' || sp === 'croconaw')) {
        // inside the tunnel (x 5 to 11, z -16.7 to -15.3, its roof's underside 1.45 m up), the camera east of its mouth
        const r = await page(sp, 0);
        await r.p.evaluate((e) => { const W = window.pokewatch, E = W.ctx.enemies; E.x[e] = E.px[e] = 8; E.z[e] = E.pz[e] = -16; E.y[e] = E.py[e] = 0.05; }, r.e);
        for (const D of [4, 6]) await pose(r, `tw2p-roof-${sp}-${D}m`, 8, -16, D, 0, 2, null, null, 40, null);
        await r.p.close();
      }
      if ((!place0 || place0 === 'sweep') && ['feraligatr', 'avalugg', 'quilava', 'togetic'].includes(sp)) for (let deg = 0; deg < 360; deg += 15) await pose(h, `tw2p-sweep-${sp}-${String(deg).padStart(3, '0')}`, -6.4, 0, 10, deg, 2, 12.4, null, 20);
      await h.p.close();
    }
    if (logs.length) { console.log(`console errors:\n  ${logs.join('\n  ')}`); failed++; }
    await b.close();
    console.log(failed ? 'tw1frames: console errors' : `tw1frames: frames in ${out}`);
    process.exit(failed ? 1 : 0);
  }
  if (set === 'feet') {
    // the places: where the body stands, the point the camera looks toward (across the top, so its near edge is in
    // front of the body), the view's pitch
    const PLACES = [
      ['open', [0, 2], [10, 2], 0.2],
      ['log', [5.5, 16.5], [5.5, 22], 0.2],
      ['yardbox', [2.5, 17.5], [2.5, 22], 0.2],
      ['yardslab', [7, 13], [7, 20], 0.2],
      ['ledge45', [-4, 8], [-4, 14], 0.2],
      ['ledge80', [-4, -3], [-4, 3], 0.2],
      ['terrace', [-9, 18], [-14, 18], 0.2],
      ['slope', [-6.7, 14.5], [-12, 14.5], 0.2],
      ['boulder', [-8, -12], [-8, -5], 0.2],
      // the camera lower (the owner's screenshots of 2026-12-17 look across the tops from about their height)
    ];
    // the same Pokémon held on a top as an enemy, seen by the player about 3 m away on open ground with the camera behind it (the player's own
    // card hidden): lower than the player's own close view, as the owner's screenshots of 2026-12-17 look across the tops (and an enemy's card never
    // fades near the lens). The top, and where the player stands
    const HELD = [
      ['log', [5.5, 16.5], [8.5, 18.8]],
      ['yardbox', [1.6, 17.5], [1.6, 15.0]],
      ['yardslab', [7, 13], [10.5, 13]],
      ['ledge45', [-4, 8], [-4, 4.5]],
      ['ledge80', [-4, -3], [-4, -6.5]],
      ['boulder', [-8, -12], [-8, -8.5]],
    ];
    const SPECIES = ['pichu', 'totodile', 'croconaw', 'tauros', 'feraligatr', 'eelektross', 'mewtwo', 'avalugg', 'magnemite'];
    // rows relative to the camera: 0 toward it, 2 across, 4 away (render/renderer.ts dirIndex of facing − (yaw − π))
    const ROWS = [0, 2, 4];
    const pose = (p, at, look, pitch, row) => p.evaluate(({ at, look, pitch, row }) => {
      const W = window.pokewatch, c = W.ctx, P = c.player;
      P.x = P.px = at[0]; P.z = P.pz = at[1]; P.y = P.py = c.world.height(at[0], at[1], 40); P.vx = P.vz = P.vy = 0; P.kx = P.kz = 0;
      W.renderer.resetView(c); // look() is a delta: a reused page starts each pose from the reset view, which looks south (−z)
      W.renderer.snapCamera(c);
      W.renderer.look(Math.PI - Math.atan2(look[0] - at[0], look[1] - at[1]), pitch);
      P.facing = W.renderer.yaw - Math.PI + (row * Math.PI) / 4;
    }, { at, look, pitch, row });
    const hold = (p, row) => p.evaluate((row) => { const W = window.pokewatch; W.ctx.player.facing = W.renderer.yaw - Math.PI + (row * Math.PI) / 4; return W.advance(1 / 60, { frames: 1 }); }, row);
    const shot = async (p, name, at, look, pitch, row) => {
      await pose(p, at, look, pitch, row);
      for (let k = 0; k < 60; k++) await hold(p, row); // the lens eases back out after the snap
      await p.waitForTimeout(60);
      await p.screenshot({ path: `${out}/${name}.png` });
      console.log(`${name.padEnd(36)} feet ${await where(p)}`);
    };
    for (const sp of SPECIES) {
      if (only && !sp.startsWith(only)) continue;
      const p = await open(sp);
      for (const [place, at, look, pitch] of PLACES) if (!place0 || place === place0) for (const row of ROWS) await shot(p, `feet-${place}-${sp}-${row}`, at, look, pitch, row);
      if ((sp === 'feraligatr' || sp === 'tauros') && (!place0 || place0 === 'all')) for (let row = 0; row < 8; row++) await shot(p, `feet-all-log-${sp}-${row}`, [5.5, 16.5], [5.5, 22], 0.2, row);
      await p.close();
      for (const [place, top, at] of HELD) {
        if (place0 && place0 !== `held-${place}`) continue;
        const h = await open(sp);
        await pose(h, at, top, 0.1, 0);
        await h.evaluate(() => { window.pokewatch.renderer.debugHide.player = true; }); // the player's own card out of the way
        for (let k = 0; k < 60; k++) await hold(h, 0);
        const e = await h.evaluate(({ id, x, z }) => { const W = window.pokewatch, P = W.ctx.player; return W.spawn(id, x - P.x, z - P.z); }, { id: sp, x: top[0], z: top[1] });
        await h.waitForFunction(() => !window.pokewatch.loading, null, { timeout: 60000 });
        for (const row of ROWS) {
          for (let k = 0; k < 40; k++) {
            await h.evaluate(({ e, x, z, row }) => {
              const W = window.pokewatch, E = W.ctx.enemies;
              E.x[e] = E.px[e] = x; E.z[e] = E.pz[e] = z; E.vx[e] = E.vz[e] = 0; E.facing[e] = W.renderer.yaw - Math.PI + (row * Math.PI) / 4;
            }, { e, x: top[0], z: top[1], row });
            await hold(h, 0);
          }
          await h.waitForTimeout(60);
          await h.screenshot({ path: `${out}/feet-held-${place}-${sp}-${row}.png` });
          console.log(`feet-held-${place}-${sp}-${row}`);
        }
        await h.close();
      }
      // the 3D range: the rock nearest its spawn (an axis box of the `rock` or `cover` role, 0.3 to 1.6 m high), the
      // camera from 6 m south
      if (place0 && place0 !== 'rangerock') continue;
      const q = await open(sp, 'range');
      const rock = await q.evaluate(() => {
        const M = window.pokewatch.ctx.world.model;
        let best = null;
        for (const c of M.colliders) {
          if (c.shape !== 'box' || (c.role !== 'rock' && c.role !== 'cover')) continue;
          const top = c.centre[1] + c.half[1], d = Math.hypot(c.centre[0], c.centre[2]);
          if (top > 0.3 && top < 1.6 && (!best || d < best.d)) best = { x: c.centre[0], z: c.centre[2], top, d };
        }
        return best;
      });
      if (rock) for (const row of ROWS) await shot(q, `feet-rangerock-${sp}-${row}`, [rock.x, rock.z], [rock.x, rock.z + 6], 0.2, row);
      await q.close();
    }
    if (logs.length) { console.log(`console errors:\n  ${logs.join('\n  ')}`); failed++; }
    await b.close();
    console.log(failed ? 'tw1frames: console errors' : `tw1frames: frames in ${out}`);
    process.exit(failed ? 1 : 0);
  }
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
