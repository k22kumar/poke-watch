// A run made after another run on the same map plays as a fresh one (task X1a, docs/tasks/X1a.md item 4). The 3D page
// makes the title's backdrop run, then a match, then another backdrop and another match on the same authored map, in one
// page: nothing a run leaves behind (the generator's model cache in src/world/gen, the navigation and physics clocks, the
// bot's caches) may change what the next run does. This file's first run is the fresh one: node:test runs each file in
// its own process.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import './setup/physics';
import './setup/nav';
import { SHIPPED_RULES } from '../src/rules/shipped';
import { MESH_TARGETS, RANGE_TARGETS } from '../src/rules/targets';
import { RANGE } from '../src/mods';
import { createRun, disposeRun, step } from '../src/sim/run';
import { botInput } from '../src/sim/bot';
import { replayHash } from '../src/sim/checksum';
import type { SimContext } from '../src/sim/types';

const TICKS = 600;
const match = () => createRun({ seed: 3, species: 'charmander', mode: RANGE, targets: MESH_TARGETS.range ?? RANGE_TARGETS, ruleOverrides: SHIPPED_RULES as never });
const backdrop = () => createRun({ seed: 7, species: 'charmander', ruleOverrides: SHIPPED_RULES as never });
function play(ctx: SimContext): string[] {
  const out: string[] = [];
  for (let t = 1; t <= TICKS; t++) { step(ctx, botInput(ctx)); if (t % 120 === 0) out.push((replayHash(ctx) >>> 0).toString(16)); }
  return out;
}

test('a match made after a backdrop and an earlier match on the same map hashes as the fresh one', () => {
  const first = match(), fresh = play(first);
  disposeRun(first);
  assert.notEqual(fresh[0], fresh[fresh.length - 1], 'the match moves');
  // the title's backdrop (never stepped) is alive while the next match is made and played, as on the page before X1a
  const b = backdrop(), second = match(), again = play(second);
  disposeRun(second); disposeRun(b);
  assert.deepEqual(again, fresh, 'the second match');
  // a backdrop made, freed, then a third match
  disposeRun(backdrop());
  const third = match(), later = play(third);
  disposeRun(third);
  assert.deepEqual(later, fresh, 'the third match');
});
