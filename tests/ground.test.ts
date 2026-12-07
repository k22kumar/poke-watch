// ROADMAP F153 (task X1a): a page effect with no height of its own stands on the ground, not on the roof over a covered
// space (render/ground.ts effectGround). The tile World keeps answering its ground.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import './setup/physics';
import './setup/nav';
import { effectGround } from '../src/render/ground';
import { SHIPPED_RULES } from '../src/rules/shipped';
import { RANGE } from '../src/mods';
import { createRun, disposeRun } from '../src/sim/run';

test('on the 3D range an effect in a covered room stands on its floor; a terrace, a block and the field keep their tops', () => {
  const ctx = createRun({ seed: 1, species: 'charmander', mode: RANGE, ruleOverrides: SHIPPED_RULES as never });
  try {
    const W = ctx.world, P = ctx.player;
    assert.equal(P.y, 0, 'the player stands on the field');
    // the low and high rooms and the camera room (src/rules/maps/range.ts): a roof over a floor at 0
    for (const [x, z] of [[2, -58], [14, -58], [39.2, -56]]) {
      assert.ok(W.height(x, z) > 2, `(${x}, ${z}): the highest surface is the roof`);
      assert.equal(effectGround(ctx, x, z), 0, `(${x}, ${z}): the effect stands on the floor`);
    }
    // open ground above the feet keeps its top: the terrace (2.00 m), the jump block (1.45 m); the field and the pond's
    // surface as before
    for (const [x, z, top] of [[-26, -13, 2], [25, -12, 1.45], [0, 0, 0], [26, 26, -0.25]]) assert.ok(Math.abs(effectGround(ctx, x, z) - top) < 1e-6, `(${x}, ${z}) at ${top}`);
    // from the terrace, the field below is the ground
    P.y = 2;
    assert.equal(effectGround(ctx, 0, 0), 0);
  } finally { disposeRun(ctx); }
});

test('on the tile World an effect takes the tile ground, as before', () => {
  const ctx = createRun({ seed: 1, species: 'charmander', mode: RANGE, ruleOverrides: { worldgen: { arena: 'range' } } as never });
  for (const [x, z] of [[0, 0], [-26, -12], [10, 20]]) assert.equal(effectGround(ctx, x, z), ctx.world.height(x, z));
});
