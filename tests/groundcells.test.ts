// The ground effects on the 3D range (src/sim/cells.ts on the mesh world's ground grid; docs/tasks/X1b-3.md "The
// owner's answers", 2026-12-09: "Keep the ground effects working on the 3D training range ... Verify those interactions
// on the range"). Each test shows that one interaction happens on the range; none pins a feel value (the self-soak,
// stun and freeze are tuned after the owner's playtest).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import './setup/physics';
import './setup/nav';
import { createRun, disposeRun, step } from '../src/sim/run';
import { RANGE } from '../src/mods';
import { CS, applyAgent, brambleAt, footing, rubbleAt } from '../src/sim/cells';
import { spawnEnemy } from '../src/sim/enemies';
import { BTN, NO_INPUT, type SimContext } from '../src/sim/types';
import { AG } from '../src/rules/reactions';

const range = (species: string) => createRun({ mode: RANGE, seed: 1, species });
const cellsOf = (ctx: SimContext) => ctx.world.cells;
const count = (ctx: SimContext, s: number) => { const C = cellsOf(ctx); let n = 0; for (let k = 0; k < C.state.length; k++) if (C.state[k] === s) n++; return n; };
const idle = (ctx: SimContext, secs: number) => { for (let t = 0; t < secs * 60; t++) step(ctx, NO_INPUT); };

test('a Water move leaves wet ground on the range', () => {
  const ctx = range('totodile'), P = ctx.player;
  assert.equal(count(ctx, CS.wet), 0, 'dry at the start');
  const aim = { aimX: P.x + 2.3, aimZ: P.z - 6 }; // off the cell borders (a 0.5 m circle on a border line reaches no cell centre)
  for (let t = 0; t < 3 * 60; t++) step(ctx, { ...NO_INPUT, ...aim, btn: BTN.basic, press: t % 20 === 0 ? BTN.basic : 0 });
  assert.ok(count(ctx, CS.wet) > 0, `wet cells ${count(ctx, CS.wet)}`);
  disposeRun(ctx);
});

test('wet ground soaks the Pokémon standing on it', () => {
  const ctx = range('charmander'), P = ctx.player;
  applyAgent(ctx, 'wet', P.x, P.z, 2);
  assert.equal(cellsOf(ctx).at(P.x, P.z), CS.wet);
  let soaked = false;
  for (let t = 0; t < 3 * 60 && !soaked; t++) { step(ctx, NO_INPUT); soaked = P.m.coat === AG.wet; }
  assert.ok(soaked, 'the wet coat from the ground');
  disposeRun(ctx);
});

test('an Electric Pokémon on wet ground discharges, and the charge stuns a Pokémon on it', () => {
  const ctx = range('charmander'), P = ctx.player;
  const x = P.x, z = P.z - 8;
  applyAgent(ctx, 'wet', x, z, 5);
  const volt = spawnEnemy(ctx, 'pikachu', x, z), other = spawnEnemy(ctx, 'rattata', x + 1, z);
  assert.ok(volt >= 0 && other >= 0);
  const E = ctx.enemies;
  let sparks = 0, stunned = false;
  for (let t = 0; t < 15 * 60 && !(sparks && stunned); t++) {
    applyAgent(ctx, 'wet', x, z, 5); // keep the patch wet under them (they walk about)
    for (const ev of step(ctx, NO_INPUT)) if (ev.t === 'spark') sparks++;
    if (E.alive[other] && E.stun[other] > 0) stunned = true;
  }
  assert.ok(sparks > 0, 'a discharge');
  assert.ok(stunned, 'the charge stuns a Pokémon standing in it');
  disposeRun(ctx);
});

test('cold turns wet ground to ice: a Pokémon on it freezes, and the ice has little grip', () => {
  const ctx = range('charmander'), P = ctx.player;
  const x = P.x + 0.3, z = P.z - 8.3;
  const e = spawnEnemy(ctx, 'rattata', x, z);
  assert.ok(e >= 0);
  const E = ctx.enemies;
  for (let t = 0; t < 30; t++) step(ctx, NO_INPUT); // the enemy grid holds it from the next tick (freezeCreatures asks it)
  const ex = E.x[e], ez = E.z[e];
  applyAgent(ctx, 'wet', ex, ez, 2);
  applyAgent(ctx, 'cold', ex, ez, 2);
  assert.equal(cellsOf(ctx).at(ex, ez), CS.frozen, 'ice');
  assert.ok(E.frozen[e] > 0 && E.stun[e] > 0, 'the Pokémon on it is frozen in place');
  const [speed, grip] = footing(ctx, ex, ez, ['fire']);
  assert.equal(speed, 1);
  assert.ok(grip < 1, `grip on ice ${grip}`);
  disposeRun(ctx);
});

test("Burrow's bramble patch slows an enemy that is not Grass type", () => {
  const ctx = range('charmander'), P = ctx.player;
  const x = P.x, z = P.z - 8;
  assert.ok(brambleAt(ctx, x, z, 2) > 0, 'bramble cells');
  assert.ok(footing(ctx, x, z, ['normal'], true)[0] < 1, 'an enemy is slowed');
  assert.equal(footing(ctx, x, z, ['bloom'], true)[0], 1, 'a Grass type is not');
  assert.equal(footing(ctx, x, z, ['normal'])[0], 1, "the trainer's own Pokémon walks through it");
  disposeRun(ctx);
});

test('rubble slows a Pokémon that is not Rock, Ground or Steel type', () => {
  const ctx = range('charmander'), P = ctx.player;
  const x = P.x, z = P.z - 8;
  rubbleAt(ctx, x, z, 1);
  assert.equal(cellsOf(ctx).at(x, z), CS.rubble);
  assert.ok(footing(ctx, x, z, ['fire'])[0] < 1, 'slowed');
  assert.equal(footing(ctx, x, z, ['stone'])[0], 1, 'a Rock type is not');
  idle(ctx, 0.1);
  disposeRun(ctx);
});
