// A run on every stage's biome plays (headless). The tile World's arena, flow-field and W0-seam tests went with it at
// X1b-3 (docs/tasks/X1b-3.md "Record").
import { test } from 'node:test';
import assert from 'node:assert/strict';
import './setup/physics';
import './setup/nav';
import { createRun, startStage, step } from '../src/sim/run';
import { botInput } from '../src/sim/bot';
import { crowd } from '../scripts/lib/crowd';

test('every region loads and plays a minute without errors', () => {
  for (let s = 0; s < 4; s++) {
    const ctx = createRun({ seed: 2, species: 'squirtle', mods: [crowd(40)], ruleOverrides: { hero: { health: 4000 } } });
    if (s) startStage(ctx, s);
    let casts = 0;
    while (ctx.stageTime < 60 && ctx.state !== 'over') casts += step(ctx, botInput(ctx)).filter((e) => e.t === 'cast').length;
    assert.ok(ctx.enemies.count > 20 && casts > 40, `region ${s}: spawning and fighting (${ctx.enemies.count} wild, ${casts} casts)`);
    assert.ok(ctx.state !== 'over', `region ${s}: survived`);
  }
});
