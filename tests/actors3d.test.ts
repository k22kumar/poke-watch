// I1c, the 3D stack (docs/OVERHAUL_3D.md "Actors (I1c)"; owner's Q1–Q5 of 2026-11-27): with both flags on, ground
// enemies walk their width group's navmesh, take drop links and fall under the sim's gravity, and stand at Rapier's
// height; the seam's heights, placement and probes answer from the navmesh and Rapier; enemy and planar shots stop on
// Rapier (F65); a broken breakable leaves no collider (WORLDGEN3D Q21.9). With one flag alone nothing of it is on.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import './setup/physics';
import './setup/nav';
import { createRun, disposeRun, step } from '../src/sim/run';
import { worldOf, GROUND } from '../src/sim/worldquery';
import { NO_INPUT} from '../src/sim/types';
import { NONE } from '../src/nav/graph';
import { PK } from '../src/sim/pools';
import { RANGE } from '../src/mods';
import { shootHostile } from '../src/sim/enemies';
import type { MeshWorld } from '../src/sim/meshworld';

/** X1b-1: a run on the 3D range (the defaults); River Gorge's tile map and the single-flag runs went with the tile game */
const run = () => createRun({ mode: RANGE, seed: 1, species: 'totodile' });

test('F75 on the 3D stack: a height on the range\'s stair ramps is Rapier\'s resting height on the ramp', () => {
  // X1b-1: the 3D range's terrace stairs (src/rules/maps/range.ts terrace-stairs: x -28 to -26, rising north from z 0 to
  // z -4, 0 to 2 m), sampled along the flight, in place of the tile range's stair tiles
  const ctx = run();
  try {
    step(ctx, NO_INPUT);
    const W = worldOf(ctx), P = ctx.nav!.physFor(W);
    let ramps = 0;
    for (const x of [-27.6, -27, -26.4]) for (let z = -0.25; z > -4; z -= 0.5) {
      const h = W.surfaceAt(x, GROUND, z), s = P.bodySupportBelow(x, h + 0.6, z, 1.3);
      assert.equal(h, s, `stairs at ${x}, ${z}`);
      assert.ok(h > 0 && h < 2, `on the flight (${h.toFixed(3)} m at ${x}, ${z})`);
      ramps++;
    }
    assert.ok(ramps > 0, 'the range has stair ramps');
  } finally { disposeRun(ctx); }
});

test('the seam on the 3D stack: placement on the navmesh, probes on Rapier', () => {
  const ctx = run();
  try {
    step(ctx, NO_INPUT);
    const W = worldOf(ctx), B = ctx.nav!;
    // X1b-1: the 3D range's walls (its rooms' and pens' wall boxes, at least 3.70 m tall), in place of River Gorge's tile walls
    const model = (ctx.world as unknown as MeshWorld).model;
    let walls = 0;
    for (const c of model.colliders) {
      if (c.shape !== 'box' || c.role !== 'wall' || c.half[1] * 2 < 3.6 || Math.min(c.half[0], c.half[2]) < 0.15 || walls >= 50) continue;
      const [x, cy, z] = c.centre, base = cy - c.half[1];
      assert.equal(W.walkableAt(x, GROUND, z), false, `wall at ${x}, ${z} is not walkable`);
      assert.equal(W.solidFor(x, Math.max(0, base) + 0.2, z, 0.6), true, `wall at ${x}, ${z} is solid`);
      walls++;
    }
    assert.ok(walls > 0, 'the range has walls');
    // place: a point of the body's own group's navmesh, clear of the physics world
    const pt = new Float64Array(3);
    for (const [r, wide] of [[0.4, false], [0.66, true], [0.88, true]] as const) {
      for (let q = 0; q < 20; q++) {
        const x = -40 + q * 4, z = 10 - q * 2.5, [px, pz] = W.place(x, GROUND, z, r, wide, true, 1.2);
        const g = B.groupOf(r, wide);
        assert.notEqual(B.nav!.locate(g, px, W.surfaceAt(px, GROUND, pz), pz, 0, pt), NONE, `r ${r}: placed on its group's mesh`);
      }
    }
    assert.ok(B.placements > 0);
  } finally { disposeRun(ctx); }
});

test('F65: an enemy shot stops on Rapier at a wall', () => {
  // X1b-1: the 3D range's 1.40 m wall block (the wall station: its east face at x -56), a shot flown west at it from open
  // ground, 0.9 m up; the tile World's half of the comparison went with the tile game
  const ctx = run();
  try {
    step(ctx, NO_INPUT);
    const W = worldOf(ctx), Pr = ctx.projectiles, wx = -56, z = 1;
    ctx.player.x = wx + 1.5 + 8; ctx.player.z = z; // well behind the shot, so it is aimed west and level
    shootHostile(ctx, wx + 1.5, z, -1, 0, 10, 1, 'blaze');
    let i = -1;
    for (let s = 0; s < Pr.hi; s++) if (Pr.alive[s] && Pr.kind[s] === PK.hostile) i = s;
    assert.ok(i >= 0);
    Pr.vy[i] = 0; Pr.y[i] = W.surfaceAt(wx + 1.5, GROUND, z) + 0.9;
    let minX = Infinity;
    for (let t = 0; t < 30 && Pr.alive[i]; t++) { step(ctx, NO_INPUT); if (Pr.alive[i]) minX = Math.min(minX, Pr.x[i]); }
    assert.equal(Pr.alive[i] ? 1 : 0, 0, 'the shot ended');
    assert.ok(minX > wx - 0.2, `never inside the wall (${minX} against ${wx})`);
  } finally { disposeRun(ctx); }
});
