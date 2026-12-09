// What the tactical Hold evaluation found and fixed (docs/HABITAT_PLAYTEST.md; scripts/habtac.ts, habgeom.ts, habcam.ts):
//   1. the Raid party of a habitat Hold was relocated onto a 30 m ring ahead of the trainer by the 46 m despawn rule, because
//      team B's staging is 33-47 m from the point; it now walks B's approaches from the staging;
//   2. the vent warning was a few steam particles on a third of the vent tiles; it now also puts a hostile ring on every vent
//      tile for the whole warning.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import './setup/physics';
import './setup/nav';
import { createRun, step } from '../src/sim/run';
import { spawnEnemy } from '../src/sim/enemies';
import { ROLE } from '../src/sim/pools';
import { NO_INPUT} from '../src/sim/types';

import { RANGE } from '../src/mods';

test('a Raider far from the trainer on a classic map is still relocated (the pin is for habitat Holds only)', () => {
  const ctx = createRun({ mode: RANGE, seed: 1, species: 'bulbasaur', ruleOverrides: {} as never });
  const E = ctx.enemies, P = ctx.player;
  const i = spawnEnemy(ctx, 'rattata', Math.max(-ctx.world.bound, Math.min(ctx.world.bound, P.x + 56)), P.z, ROLE.raider);
  assert.ok(i >= 0);
  assert.ok(Math.hypot(E.x[i] - P.x, E.z[i] - P.z) > ctx.rules.enemy.despawnDistance, 'precondition: the Raider starts past the despawn distance');
  for (let t = 0; t < 5; t++) step(ctx, NO_INPUT);
  assert.ok(Math.hypot(E.x[i] - P.x, E.z[i] - P.z) < ctx.rules.enemy.despawnDistance, 'without an active habitat Hold the far Raider is brought back near the trainer');
});

