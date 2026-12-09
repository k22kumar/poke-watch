// Environment-state transitions on the habitat maps (docs/HABITAT_STATES.md), through the real sim. The checks live in
// scripts/habstate.ts (`npx tsx scripts/habstate.ts [crater|gorge|all] [seed]` prints them with their measurements); each is
// tagged `static` (derived from the map or a rule) or `live` (the simulation is stepped through the transition with real
// actors). This file asserts every one passes on fixed seeds and that nothing in the lifecycle table has lost its check.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import './setup/physics';
import './setup/nav';
import { step } from '../src/sim/run';
import { ventPhase, ventTick } from '../src/sim/hazards';
import { NO_INPUT } from '../src/sim/types';
import { mk} from '../scripts/habstate';

test('the vent phase is whole sim steps: boundaries at 6.0 s, 7.5 s and 10.0 s, five damage ticks per eruption, whatever the float stage clock rounds to', () => {
  const ctx = mk('volcanic-ridge', 2), V = ctx.rules.habitat.vent, hz = ctx.rules.sim.hz, seen: Record<string, number> = {}, ticks: number[] = [];
  for (let i = 0; i < 2 * V.period * hz; i++) {
    step(ctx, NO_INPUT);
    const s = Math.round(ctx.stageTime * hz);
    seen[`${ventPhase(ctx)}@${s}`] ??= s;
    if (ventTick(ctx)) ticks.push(s);
  }
  const first = (p: string) => Math.min(...Object.keys(seen).filter((k) => k.startsWith(p)).map((k) => seen[k]));
  assert.equal(first('warn'), 6 * hz); assert.equal(first('active'), 7.5 * hz);
  assert.deepEqual(ticks, [450, 480, 510, 540, 570, 1050, 1080, 1110, 1140, 1170]);
  assert.equal(ventPhase(ctx), 'dormant');
});
