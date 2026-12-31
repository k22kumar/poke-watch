// The Run tab's sliders (task DA1; src/ui/runrows.ts; docs/DATA.md section 7): every path is in the defaults, and every
// slider changes a value that the game reads. No test here pins a tuned value.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import './setup/physics';
import './setup/nav';
import fs from 'node:fs';
import { RUN_ROWS, runValue, setRunValue, type RunRow } from '../src/ui/runrows';
import { defaultRules } from '../src/rules/defaults';
import { parseRules } from '../src/rules/balancefile';
import { RANGE } from '../src/mods';
import { createRun, disposeRun, step } from '../src/sim/run';
import { damageEnemy, damagePlayer, type DamageSpec } from '../src/sim/combat';
import { spawnEnemy } from '../src/sim/enemies';
import { memberPlayer } from '../src/sim/balance';
import { NO_INPUT, type SimContext } from '../src/sim/types';

const start = (rules = '') => createRun({ mode: RANGE, seed: 1, species: 'charmander', balance: parseRules(rules).set });
const ticks = (ctx: SimContext, n: number, inp = {}) => { for (let i = 0; i < n; i++) step(ctx, { ...NO_INPUT, ...inp }); };
/** an enemy beside the player that a hit can reach */
const foe = (ctx: SimContext) => { const e = spawnEnemy(ctx, 'rattata', ctx.player.x + 6, ctx.player.z); ctx.enemies.spawnT[e] = 1; ctx.enemies.maxHp[e] = ctx.enemies.hp[e] = 1e6; return e; };
const FIRE = { element: 'blaze', cls: 'special' } as unknown as DamageSpec; // the hero's own type
const hit = (ctx: SimContext) => damageEnemy(ctx, foe(ctx), 10, FIRE);

/** what the game does with each value: the same scene under two slider positions must give two results */
const READS: Record<string, (ctx: SimContext) => unknown> = {
  'hero.topSpeed': (ctx) => { ticks(ctx, 60, { mx: 1 }); return Math.hypot(ctx.player.vx, ctx.player.vz); },
  'player.regenPerSec': (ctx) => { ctx.player.hp = 1; ticks(ctx, 30); return ctx.player.hp; },
  'damage.playerMult': hit,
  'damage.critChance': (ctx) => { const e = foe(ctx); ctx.events.length = 0; for (let i = 0; i < 20; i++) damageEnemy(ctx, e, 10, FIRE); return ctx.events.filter((x) => x.t === 'hit' && x.crit).length; },
  'damage.stab': hit,
  'enemy.steerRate': (ctx) => { const e = foe(ctx); ticks(ctx, 10); return ctx.enemies.x[e]; },
  'enemy.knockDecay': (ctx) => { const e = foe(ctx); ctx.enemies.kx[e] = 8; ticks(ctx, 10); return ctx.enemies.x[e]; },
  'feel.hitstopPlayerHurt': (ctx) => { ctx.events.length = 0; damagePlayer(ctx, 5, ctx.player.x + 1, ctx.player.z); return JSON.stringify(ctx.events.filter((x) => x.t === 'hitstop')); },
};
/** read by the page's own loop, which no headless test runs: the line that reads it */
const PAGE_READS: Record<string, RegExp> = { 'sim.hitstopScale': /scale \*= c\.rules\.sim\.hitstopScale/ };

test('every slider has a number of the defaults behind it, inside its range', () => {
  assert.equal(new Set(RUN_ROWS.map((r) => r.path)).size, RUN_ROWS.length);
  for (const r of RUN_ROWS) {
    const v = runValue(defaultRules, r);
    assert.ok(Number.isFinite(v), `${r.path} is not a number of src/rules/defaults.ts`);
    assert.ok(v >= r.min && v <= r.max, `${r.path}: ${v} is outside the slider`);
  }
});

test('every slider changes what the game does with its value', () => {
  const main = fs.readFileSync('src/main.ts', 'utf8');
  const at = (r: RunRow, v: number) => { const ctx = start(); try { setRunValue(ctx, r, v); assert.equal(runValue(ctx.rules, r), v); return READS[r.path](ctx); } finally { disposeRun(ctx); } };
  for (const r of RUN_ROWS) {
    const before = runValue(defaultRules, r);
    if (PAGE_READS[r.path]) assert.match(main, PAGE_READS[r.path], r.path);
    else {
      assert.ok(READS[r.path], `${r.path}: say here what the game does with it`);
      assert.notDeepEqual(at(r, r.min), at(r, r.max), r.path);
    }
    assert.equal(runValue(defaultRules, r), before, `${r.path}: the defaults stay as they are`);
  }
});

test('top speed, regeneration and critical hits reach the Pokémon at once, under the balance rules, and leave its health and the log alone', () => {
  const row = (p: string) => RUN_ROWS.find((r) => r.path === p)!;
  const ctx = start('rule: r\n  run speed × 2\n  regeneration × 2');
  const P = ctx.player, speed = P.derived.speed;
  P.hp = P.maxHp / 2;
  setRunValue(ctx, row('hero.topSpeed'), ctx.rules.hero.topSpeed + 1);
  assert.ok(Math.abs(P.derived.speed - (speed + 2)) < 1e-9, 'the slider first, then the rule');
  setRunValue(ctx, row('player.regenPerSec'), 3);
  assert.equal(memberPlayer(ctx, P.m).regenPerSec, 6);
  setRunValue(ctx, row('damage.critChance'), 1);
  assert.equal(P.derived.crit, 1);
  assert.equal(P.hp, P.maxHp / 2);
  assert.equal(ctx.balance.log.length, 1);
  disposeRun(ctx);
});
