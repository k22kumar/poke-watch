// Up only by a step or a slope (task TW1-R, D55; docs/LOCOMOTION.md "Resolvers" rule 3). The owner (2026-12-17):
// "walking into an obstacle should not automatically lift the Pokémon onto it or cause it to ride up a steep or rounded
// side." "If an obstacle is too high or steep to walk over naturally, the Pokémon should need to jump." On the shape
// test ground, with no jump: walking into the yard root ("the log", 0.85 m, a rounded chain) leaves every body on the
// ground, and a big body squeezed between the log's end and the yard box (1.2 m) never ends on the box. Before TW1-R the
// roll measured each rise from the contact on the log's side and chained Pichu onto its top (ROADMAP F71), and a wide
// round bottom touching the log's edge measured from there and rolled Feraligatr onto the box (docs/tasks/TW1-R.md
// "Record"). A step stays a step: the yard slab (0.45 m) is still walked onto.
import './setup/physics';
import './setup/nav';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRun, disposeRun, step } from '../src/sim/run';
import { RANGE } from '../src/mods';
import { NO_INPUT } from '../src/sim/types';

/** a hero put on the ground at (x, z), settled, then the wish held along (wx, wz) for `ticks` ticks with no jump: the
 *  highest feet over the start and the feet at the end */
function walk(sp: string, x: number, z: number, wx: number, wz: number, ticks = 150): { high: number; end: number; ground: number } {
  const ctx = createRun({ mode: RANGE, seed: 1, species: sp, ruleOverrides: { world: { map: 'shapeground', shapes: true } } as never });
  try {
    const P = ctx.player, PW = ctx.world.physics!.worldFor(ctx.world);
    P.x = P.px = x; P.z = P.pz = z; P.y = P.py = PW.supportBelow(x, 5, z, 10) + 0.05; P.vx = P.vy = P.vz = 0; P.kx = P.kz = 0; P.grounded = false;
    for (let k = 0; k < 30; k++) step(ctx, NO_INPUT);
    const ground = P.y;
    let high = P.y;
    for (let k = 0; k < ticks; k++) { step(ctx, { ...NO_INPUT, mx: wx, mz: wz }); high = Math.max(high, P.y); }
    return { high: high - ground, end: P.y - ground, ground };
  } finally { disposeRun(ctx); }
}

test('walking into the log (0.85 m, rounded) with no jump: every body stays on the ground, from its side and its end', () => {
  // the yard root lies along x from 3.7 to 7.3 at z 16.5, 0.9 m across
  for (const sp of ['pichu', 'totodile', 'tauros', 'feraligatr']) {
    for (const [x, z, wx, wz] of [[5.5, 14.9, 0, 1], [5.5, 18.1, 0, -1], [9.5, 16.5, -1, 0], [4.6, 15.0, 0, 1]] as const) {
      const r = walk(sp, x, z, wx, wz);
      assert.equal(r.ground, 0, `${sp} from (${x}, ${z}) starts on the ground`);
      assert.ok(r.high <= 0.5, `${sp} from (${x}, ${z}) walking (${wx}, ${wz}) into the log rose ${r.high.toFixed(3)} m (its top is 0.85 m)`);
    }
  }
});

test('a big body between the log\'s end and the yard box (1.2 m) never ends on the box', () => {
  const r = walk('feraligatr', 4.15, 15.85, -Math.SQRT1_2, Math.SQRT1_2, 180);
  assert.ok(r.high <= 0.1, `Feraligatr rose ${r.high.toFixed(3)} m (the yard box is 1.2 m, the log 0.85 m)`);
});

test('a step stays a step: every class walks onto the yard slab (0.45 m)', () => {
  // the yard slab: 3 × 2.4 m at (7, 13), its top about 0.45 m
  for (const sp of ['pichu', 'totodile', 'croconaw', 'tauros', 'feraligatr']) {
    const r = walk(sp, 7, 10, 0, 1, 60);
    assert.ok(r.high > 0.4, `${sp} walking north onto the slab rose ${r.high.toFixed(3)} m`);
  }
});
