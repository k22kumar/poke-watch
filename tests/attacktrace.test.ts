// One trace per kind of attack (task HB2; D81; src/sim/attacktrace.ts): the crosshair is 'target' exactly when the attack would hit
// an enemy that counts, where it stands now. Each row aims, asks the check, and fires the real attack at the same enemies standing
// still (tests/fixtures/attacktable.ts). scripts/aimtruth.ts runs the same table finer.
import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import { defaultRules } from '../src/rules/defaults';
import { TRACES } from '../src/sim/attacktrace';
import { compileMove } from '../src/sim/moves';
import { disposeRun } from '../src/sim/run';
import { SK } from '../src/sim/spatial';
import { AIMS, KINDS, SCENES, Table, look, rayOn, type Row } from './fixtures/attacktable';
import { Eyepiece, aimScene, moveTo, place, shoot } from './fixtures/aimscene';

test('every aimed kind has a trace, and the table below fires one move of each', () => {
  for (const k of defaultRules.aim.archetypes) assert.ok(TRACES[k], `${k}: a new kind needs its trace in src/sim/attacktrace.ts`);
  assert.deepEqual(KINDS.map((m) => compileMove(defaultRules, m).archetype).sort(), [...defaultRules.aim.archetypes].sort());
});

const check = (rows: Row[]) => {
  for (const r of rows) {
    assert.ok(r.ok, `${r.tag}: the crosshair says ${r.state}, the attack hits [${r.hit}]`);
    // whom it names is whom it hits; a volley names everyone one of its possible shots could hit
    if (r.kind !== 'barrage') assert.ok(r.same, `${r.tag}: it names [${r.said}], the attack hits [${r.hit}]`);
  }
};
/** every fifth aim from `k` on: each kind, width and scene takes others */
const some = (k: number) => AIMS.filter((_, i) => i % 5 === k % 5);

const T = new Table('charmander');
after(() => T.close());
KINDS.forEach((move, m) => test(`the crosshair is on target exactly when the attack hits: ${move}`, () => {
  const rows = [0.5, 1, 2].flatMap((wide, w) => SCENES.flatMap((s, n) => T.rows(move, s, some(m + w + n), wide, (m + w + n) % 2 === 1)));
  check(rows);
  const red = rows.filter((r) => r.state === 'target'), beside = red.filter((r) => r.beside);
  assert.ok(red.length > 30 && red.length < rows.length - 30, `${move}: ${red.length} of ${rows.length} on target`);
  assert.ok(beside.length > 2, `${move}: ${beside.length} of them with the crosshair beside every enemy`);
  assert.ok(rows.some((r) => r.hidden), 'some with an enemy the Pokémon cannot see');
}));

[['hariyama', 'tackle'], ['corviknight', 'razor_leaf'], ['pichu', 'swift'], ['venusaur', 'bubble'], ['geodude', 'thunder_punch']].forEach(([hero, move], h) =>
  test(`the crosshair is on target exactly when the attack hits: ${hero}`, () => {
    const t = new Table(hero);
    check(SCENES.flatMap((s, n) => t.rows(move, s, some(h + n))));
    t.close();
  }));

test('two attackers in any order, and a second run, give the same answer and the same hits', () => {
  const ask = (moves: string[]) => {
    const ctx = aimScene('charmander', moves[0]), eye = new Eyepiece(ctx), out: Record<string, unknown> = {};
    const foes = [[0, 0, 4], [0.8, 0, 6], [-0.7, 0, 8]].map((f) => place(ctx, f[0], f[1], f[2]));
    for (const m of moves) {
      ctx.player.moves[0] = { key: m, level: 1, cd: 0, spec: compileMove(ctx.rules, m) };
      const A = look(ctx, rayOn(eye, [0.8, 0, 6, 1, 0.35], 0.4, 0.5));
      out[m] = [A.state, [...A.hits].map((e) => foes.indexOf(e)), A.acquired];
    }
    disposeRun(ctx);
    return out;
  };
  const a = ask(KINDS), b = ask([...KINDS].reverse());
  for (const m of KINDS) assert.deepEqual(b[m], a[m], m);
  assert.deepEqual(ask(KINDS), a);
});

test('a hit at the edge is a red crosshair, and no move that needs a target fires for it: that one waits for the enemy under the crosshair', () => {
  const rules = { aim: { needsBy: { water_gun: { target: true } } } } as never;
  const ctx = aimScene('charmander', 'water_gun', [], rules), eye = new Eyepiece(ctx), e = place(ctx, 0, 0, 6), ray = rayOn(eye, [0, 0, 6, 1, 0.35], 1.3, 0.5);
  const A = look(ctx, ray);
  assert.deepEqual([A.state, A.hits, A.acquired], ['target', [e], false]);
  assert.notEqual(A.hitKind, SK.enemy);
  assert.ok(!shoot(ctx, ray, 30).events.some((v) => v.t === 'cast'), 'it waits');
  moveTo(ctx, e, 0, 0, 6);
  const on = rayOn(eye, [0, 0, 6, 1, 0.35], 0, 0.5), B = look(ctx, on);
  assert.deepEqual([B.state, B.acquired, B.hitId], ['target', true, e]);
  disposeRun(ctx);
});
