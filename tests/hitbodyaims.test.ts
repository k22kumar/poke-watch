// The five Pokémon with a hit body of their own (task HB2), in each of the three settings: the crosshair is 'target' exactly when the
// attack hits one that counts. The same table as tests/attacktrace.test.ts, with the real Pokémon in its places, turned and walking
// differently for every aim.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { defaultRules } from '../src/rules/defaults';
import type { HitShape } from '../src/rules/hitbodies';
import { compileMove } from '../src/sim/moves';
import { disposeRun } from '../src/sim/run';
import { AIMS, KINDS, SCENES, Table, look, rayOn, type Foe, type Row } from './fixtures/attacktable';
import { Eyepiece, aimScene, statue, turnRatio } from './fixtures/aimscene';

const SHAPES: HitShape[] = ['today', 'fixed', 'moving'], FIVE = defaultRules.hitBody.trial;
const check = (rows: Row[]) => {
  for (const r of rows) {
    assert.ok(r.ok, `${r.tag}: the crosshair says ${r.state}, the attack hits [${r.hit}]`);
    if (r.kind !== 'barrage') assert.ok(r.same, `${r.tag}: it names [${r.said}], the attack hits [${r.hit}]`);
  }
};
const some = (k: number) => AIMS.filter((_, i) => i % 5 === k % 5), said = new Map<HitShape, string>();

for (const shape of SHAPES) test(`the crosshair is on target exactly when the attack hits one of the five: ${shape}`, () => {
  const T = new Table('charmander', { shape, species: FIVE });
  const rows = KINDS.flatMap((move, m) => SCENES.flatMap((s, n) => T.rows(move, s, some(m + n), [0.5, 1, 2][(m + n) % 3], n % 2 === 1)));
  T.close();
  check(rows);
  const red = rows.filter((r) => r.state === 'target').length;
  assert.ok(red > rows.length / 4 && red < rows.length * 0.95, `${red} of ${rows.length} on target`);
  said.set(shape, rows.map((r) => r.state[0]).join(''));
  assert.equal(new Set(said.values()).size, said.size, 'each setting answers some aims differently');
});

FIVE.forEach((hero, h) => test(`the same for ${hero} as the hero`, () => {
  const T = new Table(hero, { shape: 'moving', species: [...FIVE.slice(h), ...FIVE.slice(0, h)] });
  check(SCENES.flatMap((s, n) => T.rows(KINDS[(h * 5 + n) % KINDS.length], s, some(h + n))));
  T.close();
}));

test('two attackers in any order, and a second run, hit the same of the five', () => {
  const ask = (moves: string[]) => {
    const ctx = aimScene('charmander', moves[0], [], { hitBody: { shape: 'moving' } }), eye = new Eyepiece(ctx), out: Record<string, unknown> = {};
    const foes = FIVE.map((id, k) => statue(ctx, id, [0, 1.6, -1.5, 2.8, -3][k], 0, [5, 7, 8, 10, 6][k], k, k * 0.9));
    for (const m of moves) {
      ctx.player.moves[0] = { key: m, level: 1, cd: 0, spec: compileMove(ctx.rules, m) };
      const A = look(ctx, rayOn(eye, [1.6, 0, 7, 1, 0.35], 0.4, 0.7));
      out[m] = [A.state, [...A.hits].map((e) => foes.indexOf(e)), A.acquired];
    }
    disposeRun(ctx);
    return out;
  };
  const a = ask(KINDS), b = ask([...KINDS].reverse());
  for (const m of KINDS) assert.deepEqual(b[m], a[m], m);
  assert.deepEqual(ask(KINDS), a);
});

test('a sweep of the crosshair past one of the five turns the launch smoothly, as past the cylinder', () => {
  for (const shape of SHAPES) {
    const ctx = aimScene('charmander', 'water_gun', [], { hitBody: { shape }, aim: { sightRange: 38 } } as never), eye = new Eyepiece(ctx);
    for (const [k, id] of FIVE.entries()) {
      ctx.enemies.clear();
      const e = statue(ctx, id, 0, 0, 7, k, k), f: Foe = [0, 0, 7, ctx.enemies.tall[e], ctx.enemies.radius[e]], c = eye.on([0, 0.7 * f[3], 7]);
      for (const [axis, from, to] of [['yaw', -14, 20], ['pitch', -12, 12]] as const) {
        const r = turnRatio(ctx, eye, c, axis, from, to, 0.4);
        assert.ok(r.most <= 3.02, `${shape}, ${id}, ${axis}: ${r.most.toFixed(2)} at ${r.at.toFixed(1)}°`);
      }
    }
    disposeRun(ctx);
  }
});
