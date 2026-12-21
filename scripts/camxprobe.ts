// Task TW3's diagnostics for the experiment camera (docs/tasks/TW3.md scope 8; rules/camx.ts): the rig ridden in Node on
// real runs, today's camera against the experiment's, at rest after a settle. Never a gate: the owner judges by play.
//   f316   beside a wall on the right (a 2.0 m wall on a test map, 2 cm and 0.6 m clear of the body), where the own
//          Pokémon's centre stands across the screen (% from the left), walking straight along the wall: today's camera,
//          the experiment's "move in" and its "swap"; open ground for reference (ROADMAP F316)
//   f318   the share of the own body's sample points (CAMX.samples) hidden from the lens by solids, at ten places of the
//          shape test ground (behind and on the log, the worn stair by each wall at its foot and its top, the terrace's
//          edge, open ground, beside the slope's wall, behind the yard box), four bodies: today's camera against the
//          experiment's (ROADMAP F318)
// usage: npx tsx scripts/camxprobe.ts <f316|f318>
import '../tests/setup/physics';
import '../tests/setup/nav';
import { CAMX, type CamX } from '../src/rules/camx';
import { Rig3D } from '../src/render/rig3d';
import { rigWorldFor } from '../src/render/rigworld';
import { classOutline } from '../src/render/framing';
import { anatomyOf } from '../src/rules/anatomy';
import { bodyOf, partnerFootprint } from '../src/rules/sizing';
import { lawFor } from '../src/rules/framing';
import { createRun, disposeRun } from '../src/sim/run';
import { testMap } from '../tests/fixtures/testmaps';
import type { SimContext } from '../src/sim/types';
import type { MeshWorld } from '../src/sim/meshworld';

const what = process.argv[2];
/** the experiment's starting values with the flag on, then `over` */
const exp = (over: (x: CamX) => void = () => {}): CamX => { const x = structuredClone(CAMX) as CamX; x.on = true; over(x); return x; };
/** today's camera: the flag off */
const today = (): CamX => { const x = structuredClone(CAMX) as CamX; x.on = false; return x; };
/** today's camera at rest, measured with the experiment's own body test (its distance and its rules off) */
const todayMeasured = (): CamX => exp((x) => { x.distance = 0.6; x.keep.on = false; x.wall.swap = 0; });

/** ride the rig on `ctx` with the body at (x, z) looking along `yaw`, `ticks` frames walking by `step` m a frame along it */
function ride(ctx: SimContext, x0: number, z0: number, yaw: number, X: CamX, ticks: number, step = 0) {
  const P = ctx.player, M = ctx.world as unknown as MeshWorld, an = anatomyOf(P.species, ctx.rules);
  const rig = new Rig3D();
  rig.x = X;
  const probe = rigWorldFor(ctx, M.model, null, X.on);
  const at = (t: number) => { const x = x0 + Math.sin(yaw) * step * t, z = z0 + Math.cos(yaw) * step * t; return [x, ctx.world.height(x, z, 40), z]; };
  const [sx, sy, sz] = at(0);
  rig.snapTo(sx, sy, sz, yaw);
  const out: { screen: number; hidden: number; keeping: boolean; side: number; used: number; lift: number }[] = [];
  for (let t = 0; t < ticks; t++) {
    const [x, y, z] = at(t);
    rig.update({ dt: 1 / 60, x, y, z, grounded: true, eye: an.eye.up, height: an.height, outline: classOutline(bodyOf(P.species, ctx.rules.size).visualM), law: lawFor(P.species.id), lookYaw: 0, lookPitch: 0, probe, radius: partnerFootprint(P.species, ctx.rules) || an.height / 3 });
    // the body's centre on the screen (16:9): % across from the left
    const s = rig.sample(1600, 900), cx = x - s.eye[0], cy = y + an.height / 2 - s.eye[1], cz = z - s.eye[2];
    const f = s.dir, rx = -Math.cos(s.yaw), rz = Math.sin(s.yaw);
    const ahead = cx * f[0] + cy * f[1] + cz * f[2], across = cx * rx + cz * rz;
    out.push({ screen: 50 + 50 * (across / ahead) / (Math.tan(s.fov / 2) * s.aspect), hidden: rig.ownHidden, keeping: rig.keeping, side: rig.side, used: rig.shoulderUsed, lift: rig.lift });
  }
  return out;
}

if (what === 'f316') {
  const SP = ['pichu', 'charmander', 'croconaw', 'tauros', 'feraligatr', 'mewtwo'];
  console.log('the own Pokémon\'s centre across the screen (% from the left) walking north along a 2.0 m wall on its right; at rest, and the largest move in one frame');
  console.log('species      clear   today rest/step     move in rest/step     swap rest/step');
  for (const id of SP) {
    for (const clear of [Infinity, 0.6, 0.02]) {
      const r0 = createRun({ seed: 1, species: id, ruleOverrides: { world: { map: testMap([], 24) } } } as never);
      const foot = partnerFootprint(r0.player.species, r0.rules) || 0.3;
      disposeRun(r0);
      // the wall's face `clear` m right of the body's side (the view looks +z: its right is −x)
      const boxes = Number.isFinite(clear) ? [{ x0: -foot - clear - 0.4, x1: -foot - clear, z0: -10, z1: 14, top: 2 }] : [];
      const cells: string[] = [];
      for (const X of [today(), exp((x) => { x.wall.swap = 0; }), exp((x) => { x.wall.swap = 1; })]) {
        const ctx = createRun({ seed: 1, species: id, ruleOverrides: { world: { map: testMap(boxes, 24, [6, 0]) } } } as never);
        try {
          ctx.enemies.clear();
          const rows = ride(ctx, 0, 0, 0, X, 240, 0.02);
          let most = 0;
          for (let t = 1; t < rows.length; t++) most = Math.max(most, Math.abs(rows[t].screen - rows[t - 1].screen));
          cells.push(`${rows.at(-1)!.screen.toFixed(1).padStart(5)} / ${most.toFixed(1).padStart(4)}`);
        } finally { disposeRun(ctx); }
      }
      console.log(`${id.padEnd(12)} ${(Number.isFinite(clear) ? clear.toFixed(2) + ' m' : 'open  ').padEnd(7)} ${cells.map((c) => c.padEnd(20)).join(' ')}`);
    }
  }
} else if (what === 'trace') {
  // one ride's frames (debugging f316): species, the wall's clearance
  const id = process.argv[3] ?? 'charmander', clear = Number(process.argv[4] ?? 0.6);
  const r0 = createRun({ seed: 1, species: id, ruleOverrides: { world: { map: testMap([], 24) } } } as never);
  const foot = partnerFootprint(r0.player.species, r0.rules) || 0.3;
  disposeRun(r0);
  const ctx = createRun({ seed: 1, species: id, ruleOverrides: { world: { map: testMap([{ x0: -foot - clear - 0.4, x1: -foot - clear, z0: -10, z1: 14, top: 2 }], 24, [6, 0]) } } } as never);
  try { ctx.enemies.clear(); ride(ctx, 0, 0, 0, exp(), 60, 0.02).forEach((r, t) => console.log(t, r.screen.toFixed(2), 'hidden', r.hidden.toFixed(2), 'keep', r.keeping, 'shoulder', r.used.toFixed(2), 'lift', r.lift.toFixed(2))); } finally { disposeRun(ctx); }
} else if (what === 'f318') {
  // [name, x, z, the heading the view looks along (x, z)]
  const PLACES: [string, number, number, number, number][] = [
    ['behind the log', 5.5, 17.6, 0, 1], ['on the log', 5.5, 16.5, 0, 1],
    ['stair foot, wall right', -10.9, 13.15, -1, 0], ['stair foot, wall left', -10.9, 15.25, -1, 0],
    ['stair top, wall right', -14.2, 13.15, -1, 0], ['stair top, wall left', -14.2, 15.25, -1, 0],
    ['terrace edge', -9, 18, -1, 0], ['open ground', 0, 2, 0, 1], ['beside the slope wall', -6.7, 13.25, -1, 0], ['behind the yard box', 2.5, 19, 0, 1],
  ];
  const SP = ['avalugg', 'feraligatr', 'tauros', 'pichu'];
  console.log('the share of the own body hidden from the lens by solids, at rest: today\'s camera / the experiment\'s (move in) / (swap)');
  console.log('place                      ' + SP.map((s) => s.padEnd(20)).join(''));
  const tot = [0, 0, 0], over = [0, 0, 0];
  for (const [name, x, z, hx, hz] of PLACES) {
    const cells: string[] = [];
    for (const id of SP) {
      const vals: number[] = [];
      for (const X of [todayMeasured(), exp((c) => { c.wall.swap = 0; }), exp((c) => { c.wall.swap = 1; })]) {
        const ctx = createRun({ seed: 1, species: id, ruleOverrides: { world: { map: 'shapeground', shapes: true } } } as never);
        try { ctx.enemies.clear(); vals.push(ride(ctx, x, z, Math.atan2(hx, hz), X, 150).at(-1)!.hidden); } finally { disposeRun(ctx); }
      }
      vals.forEach((v, i) => { tot[i] += v; if (v > CAMX.keep.threshold) over[i]++; });
      cells.push(vals.map((v) => `${Math.round(v * 100)}`.padStart(3)).join(' /') + ' %');
    }
    console.log(name.padEnd(27) + cells.map((c) => c.padEnd(20)).join(''));
  }
  const n = PLACES.length * SP.length;
  console.log(`mean hidden: today ${(100 * tot[0] / n).toFixed(1)} %, move in ${(100 * tot[1] / n).toFixed(1)} %, swap ${(100 * tot[2] / n).toFixed(1)} %; over the keep-in-view threshold (${CAMX.keep.threshold}): ${over[0]}, ${over[1]}, ${over[2]} of ${n}`);
} else { console.error('usage: npx tsx scripts/camxprobe.ts <f316|f318>'); process.exit(2); }
