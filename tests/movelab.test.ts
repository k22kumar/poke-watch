// The move lab (task ML; docs/LAB.md): versions A and B start from one state, a version plays the same twice, the game's own tables and moves stay
// as they are, a mistake is named and the last good version stays, the ready tries do what they say, quick code can hold the six moves of the
// prototype, and the page for players holds none of it.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as esbuild from 'esbuild';
import type { PluginBuild } from 'esbuild';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import './setup/physics';
import './setup/nav';
import { assertNoLab, withoutLab } from '../scripts/lib/threebundle.mjs';
import { readTryFile, tryModule } from '../scripts/lib/labfile.mjs';
import { SCENES, labReport, playFight, table, type Fight } from '../scripts/lib/labreport';
import { DEFAULT_KEYS } from '../src/input/bindings';
import { LAB_KEYS } from '../src/ui/camlab';
import { Bench } from '../src/lab/bench';
import { FOE_CHOICES, LAB_FOES, READY_TRIES } from '../src/lab/data';
import { putMove, startFight } from '../src/lab/fight';
import { KIT } from '../src/lab/kit';
import { NUMBERS, compileVersion, readTry, type QuickCast, type Try, type Version, type Which } from '../src/lab/try';
import { RANGE } from '../src/mods';
import { defaultRules } from '../src/rules/defaults';
import { MOVE_BY_KEY, archetypeOverrides } from '../src/rules/moves';
import { traversalOf } from '../src/rules/profiles';
import { SPECIES_BY_ID } from '../src/rules/species';
import { MESH_TARGETS } from '../src/rules/targets';
import { CS } from '../src/sim/cells';
import { replayHash } from '../src/sim/checksum';
import { ARCHETYPES, compileMove } from '../src/sim/moves';
import { createRun, disposeRun, step } from '../src/sim/run';
import { BTN, NO_INPUT, type SimContext } from '../src/sim/types';
import { worldOf } from '../src/sim/worldquery';
import { Eyepiece, aimInput, aimScene, moveTo, place } from './fixtures/aimscene';
import { testMap } from './fixtures/testmaps';

const root = path.resolve(import.meta.dirname, '..');
const scene = (id: string) => SCENES.find((s) => s.id === id)!;
const ready = (id: string) => READY_TRIES.find((t) => t.id === id)!;
const load = async (name: string): Promise<Try> => {
  const { text, error } = await readTryFile(path.join(root, 'tests/fixtures/labtries', name + '.mjs'));
  assert.equal(error, '');
  const { tri, problems } = readTry(await tryModule(text), KIT);
  assert.deepEqual(problems, []);
  return tri!;
};
const good = (t: unknown): Try => { const r = readTry(t, KIT); assert.deepEqual(r.problems, []); return r.tri!; };
const wrong = (t: unknown) => { const r = readTry(t, KIT); assert.equal(r.tri, null); return r.problems.join('\n'); };
/** everything random and everything a replay compares */
const state = (ctx: SimContext) => [replayHash(ctx), ...Object.values(ctx.rng).map((r) => r.state())];

// ---------------------------------------------------------------- A and B are one fight

test('on the range, A and B start from one state: the seed, the places, the targets, the opponents', () => {
  const t = good({ title: 'x', species: 'squirtle', foes: 'both', A: { move: 'water_gun' }, B: { move: 'ember', as: 'beam', times: { dmg: 3 }, windup: 0.5, cast: (_c: unknown, _s: unknown, _i: number, base: () => boolean) => base() } });
  const start = (which: Which) => {
    const bench = new Bench();
    bench.take(t, 'file');
    if (which === 'B') bench.flip();
    const ctx = createRun({ seed: 5, species: 'squirtle', mode: RANGE, targets: MESH_TARGETS.range, ruleOverrides: bench.rules() as never });
    try {
      bench.start(ctx);
      assert.equal(bench.due, false);
      const E = ctx.enemies, foes = LAB_FOES.flatMap((r) => Array(r.count).fill(r.species));
      assert.equal(E.count, MESH_TARGETS.range.targets.length + foes.length);
      return { state: state(ctx), keys: ctx.player.moves.map((m) => m.key), spec: ctx.player.moves[bench.button].spec.archetype, windup: ctx.rules.feel.windup.beam, at: Array.from({ length: E.hi }, (_, e) => [E.species[e], E.x[e], E.y[e], E.z[e], E.hp[e], E.attackCd[e]]) };
    } finally { disposeRun(ctx); }
  };
  const a = start('A'), b = start('B');
  assert.deepEqual(a.state, b.state);
  assert.deepEqual(a.at, b.at);
  assert.deepEqual([a.spec, b.spec], ['bolt', 'beam']);
  assert.deepEqual([a.keys.includes('water_gun'), b.keys.includes('water_gun')], [true, false], 'the version takes the place of the move');
  assert.equal(b.windup, 0.5);
  assert.equal(a.windup, defaultRules.feel.windup.beam);
});

test('a version plays the same fight twice, and the two versions play two fights', async () => {
  for (const t of [ready('scatter'), await load('seeds')]) {
    const play = (which: Which) => playFight(t, which, scene('foes'), 3, 4);
    const a = play('A'), b = play('B');
    assert.deepEqual(play('A'), a, t.title);
    assert.deepEqual(play('B'), b, t.title);
    assert.equal(a.start, b.start);
    assert.notEqual(a.end, b.end);
    assert.ok(a.taken > 0, 'the opponents hit back');
  }
});

// ---------------------------------------------------------------- the game stays as it is

test('the lab with nothing chosen changes nothing in a run', () => {
  const run = (use: boolean) => {
    const bench = new Bench(), ctx = createRun({ seed: 2, species: 'charmander', mode: RANGE, targets: MESH_TARGETS.range, ruleOverrides: bench.rules() as never });
    try {
      if (use) bench.start(ctx);
      for (let k = 0; k < 60; k++) step(ctx, { ...NO_INPUT, mz: 1, btn: BTN.basic | BTN.a });
      return [state(ctx), ctx.rules];
    } finally { disposeRun(ctx); }
  };
  assert.deepEqual(run(true), run(false));
});

test('a version without a change is the game\'s own move, for every move; making one leaves the game\'s tables as they were', () => {
  const rows = structuredClone(MOVE_BY_KEY), kinds = { ...archetypeOverrides };
  for (const key of Object.keys(MOVE_BY_KEY)) assert.deepEqual(compileVersion(defaultRules, { move: key }), compileMove(defaultRules, key), key);
  for (const t of READY_TRIES) for (const v of [t.A, t.B!]) compileVersion(defaultRules, v);
  compileVersion(defaultRules, { move: 'ember', as: 'dash', row: { element: 'frost', power: 200 } });
  assert.throws(() => compileVersion(defaultRules, { move: 'ember', as: 'nothing' }));
  assert.deepEqual(MOVE_BY_KEY, rows);
  assert.deepEqual(archetypeOverrides, kinds);
});

test('every move goes on every button and can be used', () => {
  const ctx = aimScene('caterpie', 'tackle'), P = ctx.player;
  try {
    const BUTTON = [BTN.basic, BTN.a, BTN.b], silent: string[] = [];
    const target = place(ctx, 0, 0, 3);
    Object.keys(MOVE_BY_KEY).forEach((key, n) => {
      const i = n % 3;
      moveTo(ctx, target, 0, 0, 3); // the last move may have pushed it away, and a few kinds wait for a target in reach
      putMove(ctx, i, compileMove(ctx.rules, key));
      assert.equal(P.moves[i].key, key);
      assert.ok(P.moves.slice(0, i).every((m) => m), 'the buttons before it hold a move');
      let used = false;
      for (let k = 0; k < 75 && !used; k++) used = step(ctx, { ...NO_INPUT, btn: BUTTON[i], press: BUTTON[i], aimX: 0, aimZ: 3 }).some((e) => e.t === 'cast') || P.moves[i].cd > 0.35;
      if (!used) silent.push(key);
      P.hp = P.maxHp; P.x = P.z = 0; P.dashT = 0; P.m.paraT = P.paraT = P.rootT = 0;
      ctx.projectiles.clear(); ctx.zones.clear();
    });
    assert.deepEqual(silent, []);
  } finally { disposeRun(ctx); }
});

// ---------------------------------------------------------------- mistakes

test('a mistake in a try is named in plain words', () => {
  const A = { move: 'ember' };
  assert.match(wrong(undefined), /export default/);
  assert.match(wrong({}), /no version A/);
  assert.match(wrong({ A: { move: 'embr' } }), /Version A: there is no move "embr"\. Did you mean "ember"\?/);
  assert.match(wrong({ A, B: { move: 'ember', set: { dmgg: 2 } } }), /Version B, set: there is no setting "dmgg"\. Did you mean "dmg"\?/);
  assert.match(wrong({ A: { move: 'ember', times: { dmg: 'two' } } }), /times\.dmg must be a number/);
  assert.match(wrong({ A: { move: 'ember', as: 'beem' } }), /attack kind "beem"\. Did you mean "beam"\?/);
  assert.match(wrong({ A: { move: 'ember', row: { element: 'fire' } } }), /no element "fire".*blaze/);
  assert.match(wrong({ A: { move: 'ember', row: { ailment: 'burnn' } } }), /no ailment "burnn"\. Did you mean "burn"\?/);
  assert.match(wrong({ A, species: 'charmandr' }), /Did you mean "charmander"\?/);
  assert.match(wrong({ A, slot: 'middle' }), /left, right, R/);
  assert.match(wrong({ A, foes: 'many' }), /none, shooters, chargers, both/);
  assert.match(wrong({ A, C: A }), /"C"/);
  assert.match(wrong({ A: { move: 'growth', as: 'bolt' } }), /status move has no attack kind/);
  assert.match(wrong({ A: { move: 'ember', cast: 3 } }), /cast must be a function/);
  assert.match(wrong({ A: { move: 'ember', caps: { add: [{ verb: 'lift' }] } } }), /lift/);
  for (const add of [[null], ['push'], [{ verb: 'push' }]]) assert.match(wrong({ A: { move: 'ember', caps: { add } } }), /caps\.add does not know/);
  assert.match(wrong({ A: { move: 'ember', as: 'beam', keep: 'dmg' } }), /keep must be a list/);
  assert.match(wrong({ A: { move: 'ember', caps: { remove: 'push' } } }), /caps\.remove must be a list/);
  assert.match(wrong(() => { throw new Error('no'); }), /function that makes the versions stopped: Error: no/);
  // everything that a try can hold at once
  good({ title: 't', species: 'pikachu', slot: 'R', foes: 'shooters', A, B: { move: 'ember', name: 'n', as: 'cone', keep: ['dmg'], row: { element: 'volt' }, set: { range: 4, single: true }, times: { cd: 2 }, windup: 0, caps: { add: [{ verb: 'push', power: 2 }], remove: ['apply'] } } });
});

test('the two examples of the guide are tries that work', async () => {
  for (const name of ['big-ember', 'recoil']) {
    const t = await load(name);
    assert.ok(playFight(t, 'B', scene('middle'), 1, 2).hits > 0, name);
    assert.deepEqual(playFight(t, 'B', scene('foes'), 1, 3).errors, [], name);
  }
  // Recoil: the use throws the user back, and only in version B
  const t = await load('recoil'), back = (which: Which) => -use(t, which, [[0, 8]]).player.z;
  assert.ok(Math.abs(back('A')) < 0.1 && Math.abs(back('B') - 3) < 0.6, `${back('A')} ${back('B')}`);
});

test('the file reader gives the line of a mistake in the language, refuses an import, and takes a missing file as none', async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pw-lab-')), file = path.join(dir, 'try.mjs');
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  assert.deepEqual(await readTryFile(file), { text: '', error: '' });
  fs.writeFileSync(file, 'export default {\n  A: { move: "ember" }\n  B: {}\n};');
  assert.match((await readTryFile(file)).error, /^line 3: /);
  fs.writeFileSync(file, 'import fs from "node:fs";\nexport default {};');
  assert.match((await readTryFile(file)).error, /^line 1: a try file cannot import/);
  fs.writeFileSync(file, 'export default () => {\n  return { A: { move: nothing } };\n};');
  const { text, error } = await readTryFile(file);
  assert.equal(error, '');
  assert.match(wrong(await tryModule(text)), /nothing is not defined \(line 2\)/);
});

test('the last good version stays through a mistake, and comes back when quick code stops', () => {
  const bench = new Bench(), one = { title: 'one', A: { move: 'ember' }, B: { move: 'ember', times: { dmg: 2 } } };
  bench.file(undefined);
  assert.deepEqual([bench.idle, bench.due], [true, false]);
  bench.file(one);
  assert.deepEqual([bench.tri!.title, bench.due, bench.trouble], ['one', true, '']);
  bench.flip();
  bench.due = false;
  // a mistake in the language, then one in the values: the try, its version and the fight go on
  for (const [source, error] of [[undefined, 'line 3: no'], [{ A: { move: 'embr' } }, '']] as const) {
    bench.file(source, error);
    assert.deepEqual([bench.tri!.title, bench.which, bench.due], ['one', 'B', false]);
    assert.ok(bench.trouble);
  }
  // quick code that stops in play
  const bad: QuickCast = () => { throw new Error('oh'); };
  bench.file({ title: 'two', A: { move: 'ember', cast: bad } });
  const ctx = aimScene('charmander', 'ember');
  try {
    bench.start(ctx);
    let casts = 0;
    for (let k = 0; k < 90; k++) casts += step(ctx, { ...NO_INPUT, btn: BTN.basic, press: BTN.basic, aimX: 0, aimZ: 5 }).filter((e) => e.t === 'cast').length;
    assert.ok(casts > 1, 'the move goes on without its code');
    assert.match(bench.trouble, /Version A: its quick code stopped\. Error: oh/);
    assert.deepEqual([bench.tri!.title, bench.due, bench.broke], ['one', true, false]);
    // with no earlier try the fight goes on as it is
    const alone = new Bench();
    alone.file({ title: 'two', A: { move: 'ember', cast: bad } });
    alone.start(ctx);
    for (let k = 0; k < 60; k++) step(ctx, { ...NO_INPUT, btn: BTN.basic, press: BTN.basic, aimX: 0, aimZ: 5 });
    assert.deepEqual([alone.tri!.title, alone.due, alone.broke], ['two', false, true]);
  } finally { disposeRun(ctx); }
  // the file is gone
  bench.file(undefined);
  assert.deepEqual([bench.idle, bench.due, bench.trouble], [true, true, '']);
});

test('the picker, the opponents and the key for the other version', () => {
  const bench = new Bench();
  assert.equal(bench.flip(), false, 'nothing to switch to');
  bench.pick(1, 'surf');
  assert.deepEqual([bench.idle, bench.due], [false, true]);
  const ctx = aimScene('charmander', 'ember');
  try {
    bench.start(ctx);
    assert.deepEqual(ctx.player.moves.map((m) => m.key), ['ember', 'surf']);
    bench.take({ title: 'x', slot: 'R', A: { move: 'tackle' }, B: { move: 'scratch' } }, 'file');
    bench.start(ctx);
    assert.deepEqual(ctx.player.moves.map((m) => m.key), ['ember', 'surf', 'tackle']);
    bench.pick(0, 'surf');
    assert.ok(bench.tri, 'another button leaves the try on');
    bench.pick(2, 'dig');
    assert.equal(bench.tri, null, 'a move on the try\'s button takes its place');
    for (const choice of FOE_CHOICES) {
      const before = ctx.enemies.count;
      bench.opponents(choice);
      bench.start(ctx);
      assert.equal(ctx.enemies.count - before, LAB_FOES.reduce((n, r) => n + (choice === 'both' || choice === r.id ? r.count : 0), 0), choice);
    }
  } finally { disposeRun(ctx); }
  // the key is no action of the game and no key of the camera lab. The class of the page needs a document, so its constant is read from the source
  const key = /FLIP_KEY = '(\w+)'/.exec(fs.readFileSync(path.join(root, 'src/ui/movelab.ts'), 'utf8'))![1];
  assert.ok(![...Object.values(DEFAULT_KEYS).flat(), ...Object.values(LAB_KEYS)].includes(key as never), key);
});

test('the opponents are what their row says, and they hit back', () => {
  for (const r of LAB_FOES) {
    const sp = SPECIES_BY_ID[r.species];
    assert.equal(sp.behaviour, { shooter: 'ranged', charger: 'charger' }[r.kind], r.species);
    assert.ok(sp.elements.every((e) => e === 'plain') && !traversalOf(sp, defaultRules).hover, `${r.species} is a Normal type that walks on the ground`);
  }
  for (const foes of ['shooters', 'chargers'] as const) {
    const ctx = aimScene('charmander', 'ember');
    try {
      startFight(ctx, { picks: [], tri: null, which: 'A', foes });
      for (let k = 0; k < 60 * 12 && !ctx.stats.damageTaken; k++) step(ctx, NO_INPUT);
      assert.ok(ctx.stats.damageTaken > 0, foes);
    } finally { disposeRun(ctx); }
  }
});

// ---------------------------------------------------------------- the ready tries

type Spots = [number, number][];
/** one use of a version at enemies that stand in front of the player */
function use(t: Try, which: Which, at: Spots, look: (ctx: SimContext, tick: number) => void = () => {}, ticks = 100) {
  const ctx = aimScene(t.species!, 'tackle');
  try {
    const i = startFight(ctx, { picks: [], tri: t, which, foes: 'none' }), es = at.map(([x, z]) => place(ctx, x, 0, z)), hp = es.map((e) => ctx.enemies.hp[e]);
    ctx.player.moves[i].cd = 0;
    const eye = new Eyepiece(ctx), v = eye.on([ctx.enemies.x[es[0]], 0.5, ctx.enemies.z[es[0]]]), ray = eye.ray(v.yaw, v.pitch), bit = [BTN.basic, BTN.a, BTN.b][i];
    for (let k = 0; k < ticks; k++) { step(ctx, aimInput(ray, k ? 0 : bit)); look(ctx, k); }
    return { lost: es.map((e, k) => hp[k] - ctx.enemies.hp[e]), coat: es.map((e) => (ctx.enemies.coat[e] ? ctx.enemies.coatDeep[e] : 0)), player: ctx.player };
  } finally { disposeRun(ctx); }
}
const spec = (id: string, which: Which) => compileVersion(defaultRules, which === 'A' ? ready(id).A : ready(id).B!);
const push = (id: string, which: Which) => spec(id, which).caps!.reduce((n, c) => (c.verb === 'push' ? c.power : n), 0);

test('ready tries: each reads without a mistake, and sits on the button that has its move, or on the right button when the Pokémon does not have it', () => {
  assert.deepEqual(READY_TRIES.map((t) => t.id), ['pressure_jet', 'scatter', 'searing', 'ram', 'burrow']);
  for (const t of READY_TRIES) { const { id, says, ...tri } = t; good(tri); assert.ok(id && says && t.B!.name); assert.equal(t.A.move, t.B!.move); }
  for (const t of READY_TRIES) {
    const ctx = createRun({ seed: 1, species: t.species!, mode: RANGE, ruleOverrides: { world: { map: testMap([]) } } as never });
    try {
      const own = ctx.player.moves.map((m) => m.key), at = own.indexOf(t.A.move);
      assert.equal(at >= 0, ['pressure_jet', 'scatter', 'searing'].includes(t.id), `${t.id}: ${own}`);
      for (const which of ['A', 'B'] as const) assert.equal(startFight(ctx, { picks: [], tri: t, which, foes: 'none' }), at >= 0 ? at : 1, t.id);
      assert.deepEqual(ctx.player.moves.map((m) => m.key), own.map((k, i) => (i === (at >= 0 ? at : 1) ? t.A.move : k)), `${t.id}: the other buttons keep their moves`);
    } finally { disposeRun(ctx); }
  }
});

test('Pressure Jet: a beam that reaches everyone in a line to 10 m and pushes harder; the user is rooted while it fires', () => {
  const t = ready('pressure_jet'), line: Spots = [[0, 3], [0, 5], [0, 7], [0, 9]];
  let a = 0, b = 0;
  const B = use(t, 'B', line, (ctx) => { b = Math.max(b, ctx.player.rootT); });
  use(t, 'A', line, (ctx) => { a = Math.max(a, ctx.player.rootT); });
  assert.ok(B.lost.every((v) => v > 0), String(B.lost));
  assert.equal(use(t, 'B', [[0, 14]]).lost[0], 0);
  assert.deepEqual([a, b > 0.2], [0, true]);
  assert.ok(push('pressure_jet', 'B') > push('pressure_jet', 'A'));
});

test('Scatter: three shots, no push, a light coat, half the damage, and each stops at the first enemy', () => {
  const t = ready('scatter'), shots = (which: Which) => { let n = 0; use(t, which, [[0, 9]], (ctx) => { n = Math.max(n, ctx.projectiles.alive.reduce((s, v) => s + v, 0)); }); return n; };
  assert.deepEqual([shots('A'), shots('B')], [1, 3]);
  const A = use(t, 'A', [[0, 4], [0, 7]]), B = use(t, 'B', [[0, 4], [0, 7]]);
  assert.ok(A.lost[1] > 0 && B.lost[0] > 0 && B.lost[1] === 0, `${A.lost} ${B.lost}`);
  assert.ok(Math.abs(B.lost[0] / A.lost[0] - 0.5) < 0.01);
  assert.equal(B.coat[0], 1);
  assert.equal(push('scatter', 'B'), 0);
});

test('Searing: a deep coat as the main attack, through one enemy, 30 % less far', () => {
  const t = ready('searing'), line: Spots = [[0, 3], [0, 5], [0, 7]], A = use(t, 'A', line), B = use(t, 'B', line);
  assert.deepEqual([A.coat[0], B.coat[0]], [1, 2]);
  assert.deepEqual([A, B].map((r) => r.lost.filter((v) => v > 0).length), [3, 2]);
  // a shot flies on a while after its range (sim/attacktrace.ts shotLife)
  const at = (which: Which) => use(t, which, [[0, 23]]).lost[0];
  assert.ok(at('A') > 0 && at('B') === 0, `${at('A')} ${at('B')}`);
});

test('Ram: pushes as hard as a boulder needs, and the dash is shorter', () => {
  const t = ready('ram'), far = (which: Which) => { let z = 0; use(t, which, [[6, 30]], (ctx) => { z = Math.max(z, Math.hypot(ctx.player.x, ctx.player.z)); }, 60); return z; };
  assert.ok(push('ram', 'A') < 3 && push('ram', 'B') === 3);
  assert.ok(far('B') < far('A') && far('B') > 1, `${far('A')} ${far('B')}`);
});

test('Burrow: leaves a patch where it lands, with a weaker and narrower blast', () => {
  const t = ready('burrow'), patches = (which: Which) => { let n = 0; const r = use(t, which, [[0, 6]], (ctx) => { n = worldOf(ctx).cells.state.reduce((s: number, v: number) => s + Number(v === CS.bramble), 0); }); return { n, lost: r.lost[0] }; };
  const A = patches('A'), B = patches('B');
  assert.ok(A.n === 0 && B.n > 0, `${A.n} ${B.n}`);
  assert.ok(A.lost > B.lost && B.lost > 0);
});

// ---------------------------------------------------------------- quick code: the prototype's six moves

const at8 = { ...scene('middle') }, hit = (f: Fight) => f.hits > 0 && !f.errors.length;
test('quick code holds the six moves of the prototype', async () => {
  const turns = await load('turns'), cutters = await load('cutters'), seeds = await load('seeds');
  // U-turn: in, and out again. Web Turn: the target is slow too
  for (const which of ['A', 'B'] as const) {
    let near = 99, chill = 0;
    const r = use(turns, which, [[0, 5]], (ctx) => { near = Math.min(near, 5 - ctx.player.z); chill = Math.max(chill, ctx.enemies.chill[0]); }, 150);
    assert.ok(r.lost[0] > 0 && near < 2 && 5 - r.player.z > near + 3, `${which}: ${near} ${5 - r.player.z}`);
    assert.equal(chill > 0, which === 'B');
  }
  // Fury Cutter: a later hit in a row takes more than the first. Healing Cutter: the fourth heals
  const cut = (which: Which) => {
    const hits: number[] = []; let healed = 0;
    const ctx = aimScene('joltik', 'tackle');
    try {
      const i = startFight(ctx, { picks: [], tri: cutters, which, foes: 'none' }), e = place(ctx, 0, 0, 1.2), E = ctx.enemies, P = ctx.player;
      P.hp = P.maxHp / 2;
      const eye = new Eyepiece(ctx), v = eye.on([0, 0.5, 1.2]), ray = eye.ray(v.yaw, v.pitch);
      let hp = E.hp[e], own = P.hp;
      for (let k = 0; k < 900 && hits.length < 5; k++) {
        E.x[e] = 0; E.z[e] = 1.2;
        step(ctx, aimInput(ray, [BTN.basic, BTN.a, BTN.b][i]));
        if (E.hp[e] < hp) hits.push(hp - E.hp[e]);
        healed = Math.max(healed, P.hp - own);
        hp = E.hp[e]; own = P.hp;
      }
      return { hits, healed: healed / P.maxHp };
    } finally { disposeRun(ctx); }
  };
  const fury = cut('A'), healing = cut('B');
  assert.ok(fury.hits[2] > fury.hits[0] * 1.5, String(fury.hits));
  assert.ok(healing.healed > 0.08 && fury.healed < 0.02, `${fury.healed} ${healing.healed}`);
  // Leech Seed: one hit, then health every second for 6 s. Split Shot: one shot, then three
  const drops: number[] = [];
  let last = 0;
  use(seeds, 'A', [[0, 6]], (ctx, k) => { const hp = ctx.enemies.hp[0]; if (k && hp < last - 1e-6) drops.push(k); last = hp; }, 480);
  assert.equal(drops.length, 7, String(drops));
  assert.ok(drops.slice(2).every((k, i) => Math.abs(k - drops[i + 1] - 60) <= 1), String(drops));
  let most = 0;
  const split = use(seeds, 'B', [[0, 6], [0, 9]], (ctx) => { const Pr = ctx.projectiles; let n = 0; for (let i = 0; i < Pr.hi; i++) if (Pr.alive[i]) n++; most = Math.max(most, n); });
  assert.equal(most, 3);
  assert.ok(split.lost[1] > 0 && split.lost[1] < split.lost[0]);
});

test('quick code: `false` makes the move ready again, a change of `s` stays in that use', () => {
  const seen: number[] = [];
  let uses = 0;
  const t = good({ title: 'x', species: 'charmander', A: { move: 'ember', cast: ((_c, s, _i, base) => { seen.push(s.dmg); s.dmg = 999; uses++; return uses > 3 ? base() : false; }) satisfies QuickCast } });
  const f = playFight(t, 'A', at8, 1, 2);
  assert.ok(hit(f) && new Set(seen).size === 1, String(seen));
  assert.ok(f.damage > 100);
});

test('the numbers of a version are kept in what the game can take', () => {
  const of = (v: Partial<Version>) => compileVersion(defaultRules, { move: 'ember', ...v });
  assert.equal(of({ set: { count: 5000 } }).count, 60);
  assert.equal(of({ set: { count: 2.4 } }).count, 2);
  assert.ok(of({ times: { radius: 0 } }).radius > 0 && of({ set: { cd: -2 } }).cd === 0);
  for (const k of Object.keys(NUMBERS)) assert.ok(Number.isFinite((of({ set: { [k]: 1 } }) as unknown as Record<string, number>)[k]), k);
  assert.ok(Object.values(ARCHETYPES).every((k) => typeof k.cast === 'function'));
});

// ---------------------------------------------------------------- the report

test('the report plays both versions in each scene and prints one line for each', () => {
  const t = ready('scatter'), lines = labReport(t, { seconds: 2, seeds: [1, 2], scenes: [scene('near'), scene('three')] });
  assert.deepEqual(lines.map((l) => `${l.scene.id} ${l.which} ${l.fights.length}`), ['near A 2', 'near B 2', 'three A 2', 'three B 2']);
  const hits = (i: number) => lines[i].fights.reduce((n, f) => n + f.hits / f.uses, 0);
  assert.ok(hits(3) > hits(2) * 2, 'three shots at three targets');
  const text = table(t, lines);
  assert.equal(text.split('\n').length, 5);
  assert.match(text, /A Water Gun/);
  assert.match(text, /B Scatter/);
});

// ---------------------------------------------------------------- the page for players

test('the page for players holds no lab, no quick code and no try file; the dev page does', async () => {
  const page = (lab: boolean) => esbuild.build({
    entryPoints: [path.join(root, 'src/main.ts')], absWorkingDir: root, bundle: true, write: false, metafile: true, format: 'iife', target: 'es2022', outdir: 'out', logLevel: 'silent', loader: { '.mp3': 'empty' },
    define: { __LAB__: String(lab), __ART__: '{}', __THREE_URL__: '""', __BALANCE__: '""', __BALANCE_LIVE__: 'false' },
    plugins: [{ name: 'no-wasm', setup(b: PluginBuild) { b.onResolve({ filter: /\.wasm/ }, (a) => ({ path: a.path, external: true })); } }, ...(lab ? [] : [withoutLab])],
  });
  const [shipped, dev] = await Promise.all([page(false), page(true)]), text = (r: typeof shipped) => r.outputFiles!.find((f) => f.path.endsWith('.js'))!.text;
  assertNoLab(shipped.metafile!, text(shipped));
  assert.ok(!/Pressure Jet|lab\/try|quick code/.test(text(shipped)));
  assert.throws(() => assertNoLab(dev.metafile!, text(dev)), /src\/lab\/bench\.ts.*address of the try file/);
  // the real build uses both, and only the dev server turns the lab on
  const build = fs.readFileSync(path.join(root, 'scripts/build.mjs'), 'utf8');
  assert.match(build, /__LAB__: 'false'/); assert.match(build, /plugins: \[[^\]]*withoutLab\]/); assert.match(build, /^assertNoLab\(/m);
  assert.match(fs.readFileSync(path.join(root, '.gitignore'), 'utf8'), /^\/lab\/$/m);
});
