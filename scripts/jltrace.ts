// Task JL: one run-up jump on the shape test ground, tick by tick (the feet, grounded, the ledge catch, the roll).
//   npx tsx scripts/jltrace.ts <species> <face x> <face z> <heading x> <heading z> <distance> [rise]
import '../tests/setup/physics';
import '../tests/setup/nav';
import { createRun, disposeRun, step } from '../src/sim/run';
import { RANGE } from '../src/mods';
import { NO_INPUT } from '../src/sim/types';
import { SHAPEGROUND_TARGETS } from '../src/rules/targets';

const [sp, fx, fz, hx, hz, d, rise] = process.argv.slice(2);
const ctx = createRun({ mode: RANGE, seed: 1, species: sp, targets: SHAPEGROUND_TARGETS, ruleOverrides: { physics: { engine: 'rapier' }, nav: { engine: 'navmesh' }, world: { source: 'mesh', map: 'shapeground', shapes: true }, ...(rise ? { locomotion: { ledge: { rise: +rise } } } : {}) } as never });
const P = ctx.player, st = () => ctx.world.physics!.worldFor(ctx.world).characterStats ?? { catches: 0, steps: 0 };
P.x = P.px = +fx - +hx * +d; P.z = P.pz = +fz - +hz * +d; P.y = P.py = 0.05; P.grounded = false;
for (let s = 0; s < 30; s++) step(ctx, NO_INPUT);
for (let s = 0; s < 60; s++) {
  const c0 = st().catches, s0 = st().steps;
  step(ctx, { ...NO_INPUT, mx: +hx, mz: +hz, ...(s === 0 ? { jump: true, jumpPressed: true } : s < 12 ? { jump: true } : {}) });
  console.log(s, P.x.toFixed(3), P.y.toFixed(3), P.z.toFixed(3), 'vy', P.vy.toFixed(2), P.grounded ? 'G' : 'a', st().catches > c0 ? 'CATCH' : '', st().steps > s0 ? 'STEP' : '');
}
disposeRun(ctx);
