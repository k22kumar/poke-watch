// Balance rules (task BR, D28; docs/BALANCE_RULES.md): the rule file reader, the selectors, the effects and their
// stacking order, the parameter registry, the run side (players and enemies), the reload and determinism, and the
// owner's four example rules as probes (tests/fixtures/balance-probes.txt: test data, never shipped balance).
// Invariants and capability probes only: no test here pins a feel value.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import './setup/physics';
import './setup/nav';
import fs from 'node:fs';
import { activeRules, applyParam, attrsOf, BALANCE_PARAMS, curveAt, EMPTY_RULES, fingerprint, matchRules, type BalanceAttrs, type ParamId, type RuleSet } from '../src/rules/balance';
import { parseRules, problemText } from '../src/rules/balancefile';
import { BalanceFile, summary, whileShown } from '../src/ui/balancelive';
import { render as renderWhy } from '../src/ui/balanceview';
import { lineageOf } from '../src/rules/lineage';
import { defaultRules } from '../src/rules/defaults';
import { SPECIES, SPECIES_BY_ID } from '../src/rules/species';
import { bodyOf } from '../src/rules/sizing';
import { createRun, step } from '../src/sim/run';
import { baseDerived, enemyGuard, memberBases, memberCombat, memberPlayer, PLAYER_PARAMS, setBalance, whyOf } from '../src/sim/balance';
import { spawnEnemy } from '../src/sim/enemies';
import { EffectClock, splitModel } from '../src/ui/splitmodel';
import { stateHash } from '../src/sim/checksum';
import { ROLE } from '../src/sim/pools';
import { NO_INPUT, type InputFrame, type SimContext } from '../src/sim/types';
import { RANGE } from '../src/mods';
import { spawnRaidParty } from '../src/sim/modes/hold';
import { RANGE_TARGETS } from '../src/rules/targets';

/** a rule file with no rule on. Only the first test reads content/balance.txt: the owner tunes it */
const NO_RULES = 'reload: now\n\n# rule: an example\n#   run speed + 5%\n';
const PROBES = fs.readFileSync('tests/fixtures/balance-probes.txt', 'utf8');
const rules = (text: string): RuleSet => {
  const p = parseRules(text);
  assert.deepEqual(p.problems, [], 'the test file reads cleanly');
  return p.set;
};
const player = (id: string): BalanceAttrs => attrsOf(SPECIES_BY_ID[id], { side: 'player' }, defaultRules);
const enemy = (id: string, o: { target?: boolean; raider?: boolean } = {}): BalanceAttrs => attrsOf(SPECIES_BY_ID[id], { side: 'enemy', ...o }, defaultRules);
const value = (set: RuleSet, a: BalanceAttrs, id: ParamId, base: number) => applyParam(matchRules(set, a), id, base, a);

// ------------------------------------------------------------------------------------------------ the file

test('the shipped rule file reads with no problem (a rule may be on: docs/DATA.md section 8)', () => {
  assert.deepEqual(parseRules(fs.readFileSync('content/balance.txt', 'utf8')).problems.map(problemText), []);
});

test('the reader understands every form the how-to shows', () => {
  const set = rules(`
reload: restart
rule: one
  when: species is charmander, tauros and not baby
  run speed = 7
  dash count + 1
  jump speed - 0.5
  acceleration × 1.25
  air control * 2
  dash recharge ÷ 2
  health + 10%
  attack - 10%
  defense × 110%
  gravity at most 28
  glide fall speed at least 1
  brace speed between 0.2 and 0.6
  ledge catch = off
  ledge rise: 0.4
rule: two  # a note after the name
  off
  when: (type is fire or shape is quadruped) and weight under 50 kg and stage >= 2
  run speed × by weight 0: 1.2, 50kg: 1.0
rule: three
  when: size is extra large or family is pikachu or who is target or legendary or fully evolved or slot is 1
  sp. atk -0.1
`);
  assert.equal(set.reload, 'restart');
  assert.equal(set.rules.length, 3);
  const [one, two, three] = set.rules;
  assert.equal(two.on, false);
  assert.deepEqual(one.effects.map((e) => [e.param, e.op, e.value]), [
    ['runSpeed', 'set', 7], ['dashCount', 'add', 1], ['jumpSpeed', 'add', -0.5], ['acceleration', 'mul', 1.25], ['airControl', 'mul', 2],
    ['dashRecharge', 'mul', 0.5], ['health', 'mul', 1.1], ['attack', 'mul', 0.9], ['defense', 'mul', 1.1], ['gravity', 'atMost', 28],
    ['glideFallSpeed', 'atLeast', 1], ['braceSpeed', 'atLeast', 0.2], ['braceSpeed', 'atMost', 0.6], ['ledgeCatch', 'set', 0], ['ledgeRise', 'set', 0.4],
  ]);
  assert.deepEqual(two.effects[0].value, { attr: 'weight', pts: [[0, 1.2], [50, 1.0]] });
  assert.deepEqual(three.effects[0], { param: 'spAtk', op: 'add', value: -0.1, line: 25 });
  // the family is the line's first species, whichever member is named
  assert.ok(JSON.stringify(three.when).includes('"pichu"'));
});

test('a line the reader cannot read is named in plain words, skips its rule, and never throws', () => {
  const p = parseRules(`
run speed + 1
rule: typo in a species
  when: species is charmandr
  run speed + 1
rule: typo in a value
  run sped + 1
rule: fine
  dash count + 1
rule: empty
`);
  assert.deepEqual(p.set.rules.map((r) => r.name), ['fine', 'empty']);
  assert.deepEqual(p.skipped, ['typo in a species', 'typo in a value']);
  const msg = p.problems.map((q) => q.message).join('\n');
  assert.match(msg, /outside a rule/);
  assert.match(msg, /no Pokémon called "charmandr".*Did you mean "charmander"/);
  assert.match(msg, /"run sped \+ 1" does not start with a value.*Did you mean "run speed"/);
  assert.match(msg, /changes nothing/);
  assert.deepEqual(p.problems.map((q) => q.line), [2, 4, 7, 10]);
  // garbage never throws
  for (const junk of ['rule:\n  when: (((', 'rule: x\n  run speed × by weight', 'rule: x\n when: weight\n', '\u0000\u0001 × ÷ % :', 'rule: x\n  dash count = on']) {
    assert.doesNotThrow(() => parseRules(junk));
  }
});

// ------------------------------------------------------------------------------------------------ selectors

test('lineage from the pinned snapshot: baby, stage, family, fully evolved', () => {
  const at = (id: string) => lineageOf(SPECIES_BY_ID[id].dex)!;
  assert.deepEqual(at('pichu'), { baby: true, stage: 1, family: 'pichu', final: false });
  assert.deepEqual(at('pikachu'), { baby: false, stage: 2, family: 'pichu', final: false });
  assert.deepEqual(at('charizard'), { baby: false, stage: 3, family: 'charmander', final: true });
  assert.equal(at('tauros').final, true);
  // every roster species has a lineage row
  for (const s of SPECIES) if (s.dex) assert.ok(lineageOf(s.dex), s.id);
});

test('each selector picks the Pokémon it names', () => {
  const pick = (when: string, a: BalanceAttrs) => matchRules(rules(`rule: r\n  when: ${when}\n  run speed + 1`), a).length === 1;
  assert.ok(pick('species is tauros', player('tauros')) && !pick('species is tauros', player('charmander')));
  assert.ok(pick('type is fire', player('charmander')) && !pick('type is fire', player('squirtle')));
  assert.ok(pick('stage is 2', player('charmeleon')) && pick('stage >= 2', player('charizard')) && !pick('stage >= 2', player('charmander')));
  assert.ok(pick('family is charizard', player('charmander')));
  assert.equal(pick('shape is quadruped', player('tauros')), SPECIES_BY_ID.tauros.canon?.shape === 'quadruped');
  assert.ok(pick(`size is ${bodyOf(SPECIES_BY_ID.snorlax).sizeClass}`, player('snorlax')));
  assert.ok(pick('weight over 400', player('snorlax')) && !pick('weight over 400', player('pichu')));
  assert.ok(pick('height < 0.5', player('pichu')));
  assert.ok(pick('baby', player('pichu')) && !pick('baby', player('pikachu')));
  assert.ok(pick('fully evolved', player('charizard')) && !pick('fully evolved', player('charmander')));
  // the individual Pokémon
  assert.ok(pick('who is player', player('pichu')) && !pick('who is player', enemy('pichu')));
  assert.ok(pick('who is enemy', enemy('pichu')) && pick('who is wild', enemy('pichu')) && !pick('who is wild', enemy('pichu', { target: true })));
  assert.ok(pick('who is target', enemy('pichu', { target: true })) && pick('who is raider', enemy('pichu', { raider: true })));
  assert.ok(pick('slot is 1', player('pichu')) && !pick('slot is 2', player('pichu')));
  // and, or, not
  assert.ok(pick('type is fire and not baby', player('charmander')) && !pick('type is fire and baby', player('charmander')));
  assert.ok(pick('species is pichu or species is tauros', player('tauros')));
});

// ------------------------------------------------------------------------------------------------ effects

test('the stacking order is fixed: set, then add, then multiply, then limits, then bounds', () => {
  const a = player('charmander');
  // written in the "wrong" order on purpose: the order in the file does not change the stages
  const set = rules(`rule: a\n  run speed × 2\n  run speed + 1\nrule: b\n  run speed = 3\n  run speed at most 12\nrule: c\n  run speed = 4`);
  assert.equal(value(set, a, 'runSpeed', 6), 10, '(the last set, 4, + 1) × 2 = 10, under the limit of 12');
  const capped = rules(`rule: a\n  run speed = 4\n  run speed + 1\n  run speed × 2\n  run speed at most 9`);
  assert.equal(value(capped, a, 'runSpeed', 6), 9);
  // the registry's bounds, whole counts, switches
  assert.equal(value(rules('rule: a\n  run speed × 100'), a, 'runSpeed', 6), 20);
  assert.equal(value(rules('rule: a\n  dash count × 1.6'), a, 'dashCount', 2), 3);
  assert.equal(value(rules('rule: a\n  ledge catch = off'), a, 'ledgeCatch', 1), 0);
  assert.equal(value(rules('rule: a\n  ledge rise = 2'), a, 'ledgeRise', 0.6), 0.6, 'never above the step');
});

test('a parameter no rule touches keeps its base exactly; a parameter that does not reach a Pokémon changes nothing', () => {
  const a = player('charmander');
  const set = rules('rule: a\n  dash count + 1');
  for (const base of [6.123456789, 0.1 + 0.2, -0]) assert.ok(Object.is(value(set, a, 'runSpeed', base), base));
  assert.equal(value(set, enemy('charmander'), 'dashCount', 2), 2, 'enemies do not dash');
  assert.equal(value(rules('rule: a\n  hit damage × 2'), a, 'hitDamage', 5), 5, 'hit damage is an enemy value');
});

test('a curve is linear between its points and flat outside them', () => {
  const c = { attr: 'weight' as const, pts: [[0, 1.2], [25, 1.1], [50, 1.0]] as [number, number][] };
  const w = (kg: number) => curveAt(c, { ...player('pichu'), weight: kg });
  const near = (x: number, y: number) => assert.ok(Math.abs(x - y) < 1e-12, `${x} vs ${y}`);
  near(w(-5), 1.2); near(w(12.5), 1.15); near(w(25), 1.1); near(w(37.5), 1.05); near(w(500), 1.0);
  assert.ok(Number.isNaN(w(NaN)), 'an unknown weight: the effect is skipped');
});

test('the fingerprint follows what the rules do, not comments, spacing or rules switched off', () => {
  const a = rules('rule: a\n  run speed + 1');
  assert.equal(fingerprint(a), fingerprint(rules('# note\n\nrule:   renamed\n    run speed  +  1   # why\nrule: b\n  off\n  dash count + 1')));
  assert.notEqual(fingerprint(a), fingerprint(rules('rule: a\n  run speed + 2')));
  assert.notEqual(fingerprint(a), fingerprint(EMPTY_RULES));
});

test('the registry: every player value has a base and a reader; every enemy value is read', () => {
  const ids = BALANCE_PARAMS.map((p) => p.id);
  assert.equal(new Set(ids).size, ids.length);
  assert.equal(new Set(BALANCE_PARAMS.map((p) => p.name)).size, ids.length);
  const playerSide = BALANCE_PARAMS.filter((p) => (p.sides as readonly string[]).includes('player')).map((p) => p.id).sort();
  assert.deepEqual([...PLAYER_PARAMS].sort(), playerSide);
  const bases = memberBases(defaultRules, SPECIES_BY_ID.charmander, baseDerived(defaultRules, SPECIES_BY_ID.charmander));
  for (const id of PLAYER_PARAMS) assert.ok(Number.isFinite(bases[id]), id);
  const enemySide = BALANCE_PARAMS.filter((p) => (p.sides as readonly string[]).includes('enemy')).map((p) => p.id).sort();
  assert.deepEqual(enemySide, ['defense', 'health', 'hitDamage', 'mass', 'resistance', 'runSpeed', 'spDef'], 'sim/balance.ts applyEnemy and enemyGuard read exactly these, and sim/contacts.ts massOf and resistanceOf the two body values (task PC)');
  for (const p of BALANCE_PARAMS) assert.ok(p.min <= p.max, p.id);
});

// ------------------------------------------------------------------------------------------------ the owner's examples

test("the owner's four examples each change what they should and nothing else", () => {
  const probes = rules(PROBES).rules;
  assert.equal(probes.length, 4);
  const only = (i: number): RuleSet => ({ rules: [probes[i]], reload: 'now' });
  const expect: { changes: ParamId[]; who: (a: BalanceAttrs) => boolean; enemiesToo: boolean }[] = [
    { changes: ['runSpeed'], who: (a) => a.weight < 50, enemiesToo: true },
    { changes: ['dashCount'], who: (a) => a.baby, enemiesToo: false },
    { changes: ['dashDistance'], who: (a) => a.shape === 'quadruped' || a.shape === 'wings', enemiesToo: false },
    { changes: ['runSpeed', 'acceleration'], who: (a) => a.species === 'tauros', enemiesToo: true },
  ];
  for (let i = 0; i < 4; i++) {
    const set = only(i), e = expect[i];
    let reached = 0;
    for (const sp of SPECIES) {
      for (const a of [attrsOf(sp, { side: 'player' }, defaultRules), attrsOf(sp, { side: 'enemy' }, defaultRules)]) {
        const bases = memberBases(defaultRules, sp, baseDerived(defaultRules, sp));
        const matched = matchRules(set, a);
        const changed = BALANCE_PARAMS.map((p) => p.id).filter((id) => applyParam(matched, id, bases[id], a) !== bases[id]);
        const should = e.who(a) && (a.side === 'player' || e.enemiesToo);
        // a curve that reaches 1.0 changes nothing at the top of its range: the 50 kg end of example 1
        const enemyReads: string[] = ['runSpeed', 'health', 'hitDamage', 'defense', 'spDef'];
        const want = should ? e.changes.filter((id) => !(i === 0 && a.weight >= 50) && (a.side === 'player' || enemyReads.includes(id))) : [];
        assert.deepEqual(changed, want, `${probes[i].name}: ${sp.id} (${a.side})`);
        if (changed.length) reached++;
      }
    }
    assert.ok(reached > 0, `${probes[i].name} reaches some Pokémon`);
  }
});

// ------------------------------------------------------------------------------------------------ the run

const RANGE_ARENA = {} as never; // the range is the default map (the tile range's override went at X1b-3)
const run = (species: string, balance?: RuleSet, seed = 1) => createRun({ mode: RANGE, seed, species, ruleOverrides: RANGE_ARENA, targets: RANGE_TARGETS, balance });
const steps = (ctx: SimContext, n: number, inp: Partial<InputFrame> = {}) => { for (let i = 0; i < n; i++) step(ctx, { ...NO_INPUT, ...inp }); };
const planar = (ctx: SimContext) => Math.hypot(ctx.player.vx, ctx.player.vz);

test('with no rules the run reads the run rules themselves (no copies, no changed number)', () => {
  const ctx = run('tauros');
  assert.equal(ctx.balance.active, false);
  assert.equal(ctx.player.m.bal, null);
  assert.equal(memberPlayer(ctx, ctx.player.m), ctx.rules.player);
  assert.equal(memberCombat(ctx, ctx.player.m), ctx.rules.combat);
  assert.deepEqual(ctx.balance.log.map((l) => l.tick), [0]);
});

test('a run speed rule changes how fast the Pokémon runs, and only its Pokémon', () => {
  const base = run('charmander'), fast = run('charmander', rules('rule: r\n  when: species is charmander\n  run speed × 1.25'));
  steps(base, 90, { mx: 1 }); steps(fast, 90, { mx: 1 });
  assert.ok(Math.abs(planar(fast) / planar(base) - 1.25) < 0.02, `${planar(fast)} vs ${planar(base)}`);
  const other = run('squirtle', rules('rule: r\n  when: species is charmander\n  run speed × 1.25'));
  assert.equal(other.player.derived.speed, run('squirtle').player.derived.speed);
});

test('dash count, dash distance and jump speed reach the body', () => {
  const set = rules('rule: r\n  dash count + 1\n  dash distance × 1.5\n  jump speed × 1.2');
  const b = run('charmander'), r = run('charmander', set);
  assert.equal(r.player.reflex, b.player.reflex + 1, 'starts with the extra charge');
  assert.equal(memberCombat(r, r.player.m).reflexCharges, 3);
  // a dash from standing: displacement while it lasts
  const dash = (ctx: SimContext) => { const x0 = ctx.player.x, z0 = ctx.player.z; step(ctx, { ...NO_INPUT, mx: 1, dash: true }); while (ctx.player.dashT > 0) step(ctx, { ...NO_INPUT, mx: 1 }); return Math.hypot(ctx.player.x - x0, ctx.player.z - z0); };
  const db = dash(b), dr = dash(r);
  assert.ok(Math.abs(dr / db - 1.5) < 0.08, `dash ${dr} vs ${db}`);
  // a jump's peak
  const peak = (ctx: SimContext) => { steps(ctx, 60); const y0 = ctx.player.y; let top = y0; step(ctx, { ...NO_INPUT, jump: true }); for (let i = 0; i < 90; i++) { step(ctx, NO_INPUT); top = Math.max(top, ctx.player.y); } return top - y0; };
  const hb = peak(run('charmander')), hr = peak(run('charmander', set));
  assert.ok(Math.abs(hr / hb - 1.44) < 0.06, `jump ${hr} vs ${hb} (height grows with the square of the speed)`);
});

test('rules reach enemies: training targets, their guard, and wild enemies', () => {
  const set = rules('rule: r\n  when: who is target\n  health × 2\n  defense × 2\nrule: w\n  when: who is wild\n  health × 10');
  const b = run('charmander'), r = run('charmander', set);
  const E0 = b.enemies, E1 = r.enemies;
  let seen = 0;
  for (let i = 0; i < E0.hi; i++) {
    if (!E0.alive[i] || !(E0.roles[i] & ROLE.target)) continue;
    assert.equal(E1.maxHp[i], Math.fround(E0.maxHp[i] * 2), 'the target rule, and not the wild one');
    assert.equal(E1.hp[i], E1.maxHp[i]);
    assert.equal(E1.speed[i], E0.speed[i]);
    assert.equal(enemyGuard(r, i, 'physical'), enemyGuard(b, i, 'physical') * 2, 'defense × 2 at each hit');
    assert.equal(enemyGuard(r, i, 'special'), enemyGuard(b, i, 'special'), 'sp. def untouched');
    seen++;
  }
  assert.ok(seen > 0);
  // a wild enemy (no target or raider role) takes the wild rule only
  const wb = spawnEnemy(b, 'rattata', b.player.x + 6, b.player.z), wr = spawnEnemy(r, 'rattata', r.player.x + 6, r.player.z);
  assert.equal(E1.maxHp[wr], Math.fround(E0.maxHp[wb] * 10));
  assert.equal(enemyGuard(r, wr, 'physical'), enemyGuard(b, wb, 'physical'));
});

test('a member under rules still follows settings changed during the match (the combat mode, the tuning panel)', () => {
  const ctx = run('charmander', rules('rule: r\n  dash count + 1'));
  assert.ok(ctx.player.m.bal, 'a rule matches');
  const K = { basic: 'J', moveA: 'K', moveB: 'R', dash: 'Shift', guard: 'E', touch: 'F' };
  const key = () => splitModel(ctx, K, new EffectClock()).actions.find((a) => a.id === 'move')!.key;
  assert.notEqual(key(), 'AUTO');
  ctx.rules.combat.mode = 'auto';
  assert.equal(memberCombat(ctx, ctx.player.m).mode, 'auto');
  assert.equal(key(), 'AUTO');
  ctx.rules.player.regenPerSec = 3;
  assert.equal(memberPlayer(ctx, ctx.player.m).regenPerSec, 3, 'a value no rule changed reads the run rules live');
  assert.equal(memberCombat(ctx, ctx.player.m).reflexCharges, 3, 'the value the rule changed is the member\'s');
});

test("the Hold's raiders take their multipliers first, then the rules", () => {
  const set = rules('rule: r\n  when: who is raider\n  run speed × 2\n  health + 50');
  const b = run('bulbasaur'), r = run('bulbasaur', set);
  const ib = spawnRaidParty(b), ir = spawnRaidParty(r);
  assert.deepEqual(ir, ib, 'the same party on the same stream');
  let raiders = 0;
  for (const i of ib) {
    if (b.enemies.roles[i] & ROLE.raider) {
      raiders++;
      assert.equal(r.enemies.speed[i], Math.fround(b.enemies.speed[i] * 2));
      assert.equal(r.enemies.maxHp[i], Math.fround(b.enemies.maxHp[i] + 50));
    } else assert.equal(r.enemies.speed[i], b.enemies.speed[i], 'the tank is no raider');
  }
  assert.ok(raiders > 0);
});

test('a reload reaches the running match at once, is recorded with its tick, and an empty file restores every base', () => {
  const ctx = run('charmander');
  steps(ctx, 30, { mx: 1 });
  const speed0 = ctx.player.derived.speed, hpShare = ctx.player.hp / ctx.player.maxHp;
  const E = ctx.enemies, before = Array.from({ length: E.hi }, (_, i) => [E.speed[i], E.maxHp[i], E.dmg[i]]);
  const set = rules('rule: r\n  run speed = 8\n  health × 2\n  hit damage × 3\n  dash count + 2');
  setBalance(ctx, set);
  assert.equal(ctx.player.derived.speed, 8);
  assert.ok(Math.abs(ctx.player.hp / ctx.player.maxHp - hpShare) < 1e-9, 'health keeps its share');
  assert.equal(ctx.player.reflex <= memberCombat(ctx, ctx.player.m).reflexCharges, true);
  assert.deepEqual(ctx.balance.log.map((l) => [l.tick, l.fp]), [[0, fingerprint(EMPTY_RULES)], [30, fingerprint(set)]]);
  for (let i = 0; i < E.hi; i++) if (E.alive[i]) assert.equal(E.maxHp[i], Math.fround(before[i][1] * 2));
  steps(ctx, 30, { mx: 1 });
  assert.ok(Math.abs(planar(ctx) - 8) < 0.5, `runs at about 8 m/s (${planar(ctx)})`);
  setBalance(ctx, EMPTY_RULES);
  assert.equal(ctx.player.derived.speed, speed0);
  assert.equal(ctx.player.m.bal, null);
  for (let i = 0; i < E.hi; i++) if (E.alive[i]) assert.deepEqual([E.speed[i], E.maxHp[i], E.dmg[i]], before[i]);
});

test('a rule set is an input: the same rules and seed give the same run, other rules a different one', () => {
  const set = rules(PROBES);
  const go = (balance?: RuleSet, species = 'tauros') => { const c = run(species, balance, 3); for (let t = 0; t < 240; t++) step(c, { ...NO_INPUT, mx: Math.sin(t / 30), mz: 1, dash: t % 70 === 0, jump: t % 50 === 0 }); return stateHash(c); };
  assert.equal(go(set), go(set));
  assert.notEqual(go(set), go());
});

test('the "why" view names each matched rule and every value against its base', () => {
  const ctx = run('tauros', rules(PROBES));
  const v = whyOf(ctx);
  // the weight rule has no condition: it matches every Pokémon (its curve is 1.0 at Tauros' 88 kg, so it changes nothing)
  const quad = SPECIES_BY_ID.tauros.canon?.shape === 'quadruped';
  assert.deepEqual(v.rules, ['Lighter Pokémon receive progressively larger movement speed bonuses', ...(quad ? ['Pokémon with certain body shapes receive dash distance bonuses'] : []), 'Specific species receive individual movement modifiers']);
  const accel = v.rows.find((r) => r.id === 'acceleration')!;
  assert.equal(accel.value, accel.base * 1.25);
  assert.deepEqual(accel.applied.map((a) => a.rule), ['Specific species receive individual movement modifiers']);
  assert.equal(v.rows.length, PLAYER_PARAMS.length);
});

// ------------------------------------------------------------------------------------------------ the browser side, headless

test('the on-screen note names a problem even when it skipped no rule; only a rule\'s problem says the rule is skipped', () => {
  const bad = parseRules('reload: soon\nrule: a\n  run speed + 5%');
  assert.equal(bad.set.reload, 'now', 'a bad reload line falls back to now');
  assert.match(summary(bad), /^1 rule on, Balance rules, line 1: "reload" is "now" or "restart", not "soon"\. The game uses "now"\.$/);
  const outside = parseRules('dash count + 1\nrule: a\n  run speed + 5%');
  assert.match(summary(outside), /line 1: this line is outside a rule/);
  assert.doesNotMatch(problemText(outside.problems[0]), /skipped/);
  const typo = parseRules('rule: t\n  when: species is charmandr\n  run speed + 1');
  assert.match(problemText(typo.problems[0]), /The rule is skipped\.$/);
  assert.equal(summary(parseRules(NO_RULES)), '0 rules on');
});

test('the "why" view (?balance=why) lists the matched rule, a changed value against its base, and the file\'s problems', () => {
  const p = parseRules(`${PROBES}\nrule: typo\n  when: species is charmandr\n  run speed + 1`);
  const ctx = run('tauros', p.set);
  const text = renderWhy(whyOf(ctx), p);
  assert.match(text, /^Balance rules for Tauros {2}\(rule set [0-9a-f]{8}\)/);
  assert.match(text, /Rules that match: .*Specific species receive individual movement modifiers/);
  assert.match(text, /\n\* acceleration +20 +base +16 1\/s +<- Specific species receive individual movement modifiers \(mul 1\.25\)/);
  assert.match(text, /\n {2}gravity +30 +base +30 m\/s²\n/);
  assert.match(text, /! Balance rules, line \d+ \(rule "typo"\): there is no Pokémon called "charmandr"/);
});

test('live reload: a poll with a changed file updates the rules and fires onChange once; an unchanged file fires nothing', async () => {
  const saved = globalThis.fetch;
  let served = NO_RULES;
  globalThis.fetch = (async () => new Response(served)) as typeof fetch;
  try {
    const f = new BalanceFile();
    let fired = 0;
    f.onChange = () => { fired++; };
    f.text = NO_RULES; // what the page bundled
    await f.poll();
    assert.equal(fired, 0, 'unchanged');
    served = NO_RULES + '\nrule: r\n  run speed + 5%\n';
    await f.poll();
    assert.equal(fired, 1);
    assert.equal(activeRules(f.parsed.set).length, 1);
    await f.poll();
    assert.equal(fired, 1, 'the same text again fires nothing');
  } finally {
    globalThis.fetch = saved;
  }
});

test('the live reload asks while the page is shown, never while it is hidden, and at once when it is back (QM3)', (t) => {
  t.mock.timers.enable({ apis: ['setInterval'] });
  const page = Object.assign(new EventTarget(), { visibilityState: 'visible' as DocumentVisibilityState });
  const show = (state: DocumentVisibilityState) => { page.visibilityState = state; page.dispatchEvent(new Event('visibilitychange')); };
  let polls = 0;
  const since = () => { const n = polls; polls = 0; return n; };
  whileShown(() => { polls++; }, 1000, page as unknown as Document);
  t.mock.timers.tick(60_000);
  assert.equal(since(), 60, 'shown: once a second, so a saved rule is there within a second');
  show('hidden');
  t.mock.timers.tick(600_000);
  assert.equal(since(), 0, 'hidden for ten minutes: nothing');
  show('visible');
  assert.equal(since(), 1, 'back: at once');
  t.mock.timers.tick(60_000);
  assert.equal(since(), 60, 'and once a second again, one timer');
  // a tab opened in the background starts when it is first shown
  const back = Object.assign(new EventTarget(), { visibilityState: 'hidden' as DocumentVisibilityState });
  whileShown(() => { polls++; }, 1000, back as unknown as Document);
  show('hidden');
  t.mock.timers.tick(5_000);
  assert.equal(since(), 0);
  back.visibilityState = 'visible'; back.dispatchEvent(new Event('visibilitychange'));
  t.mock.timers.tick(5_000);
  assert.equal(since(), 6);
});
