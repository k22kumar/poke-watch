// The game's HUD, the split (tasks HC and HC-P; docs/COMBAT_HUD.md sections 0 and 5, "Built"): what it shows of a run
// (ui/splitmodel.ts), where it stands on every screen shape and with every hero's names (ui/splitfit.ts), its data
// (rules/hud.ts) and its lab. Its picture against the approved mockup is tools/hudsplit.mjs, in the browser.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import './setup/physics';
import './setup/nav';
import { RANGE } from '../src/mods';
import { HUD_ROWS, LOW_HEALTH_LIMITS, SPLIT, STATUS_RANKS, STATUS_ROWS, type Split } from '../src/rules/hud';
import { PROTOTYPE, heroKit } from '../src/rules/heroes';
import { MOVE_BY_KEY } from '../src/rules/moves';
import { COAT_NAMES } from '../src/rules/reactions';
import { SPECIES_BY_ID } from '../src/rules/species';
import { createRun, disposeRun, step } from '../src/sim/run';
import { BTN, NO_INPUT, type SimContext } from '../src/sim/types';
import { DEFAULT_KEYS } from '../src/input/bindings';
import { ACTION_ART } from '../src/ui/actionart';
import { LAB_KEYS } from '../src/ui/camlab';
import { Trail } from '../src/ui/hudsplit';
import { BREATH, SHIELD, SHIELD_FIRST, SHIELD_STEP, actionPlaces, actionsLeft, actionsWidth, fitNames, groupScale, healthReach, lighter, mapPlace, nameBottom, nameHeight, priceLine, rowMiddle, staminaMarks, textSize } from '../src/ui/splitfit';
import { REAL, SCENES, SPLIT_LAB_KEYS, STATUS_STEPS, forceOf, nextStep, type SplitLabState } from '../src/ui/splitlab';
import { EffectClock, refusedPress, roomOf, splitModel, type EffectModel, type HudKeys, type SplitForce } from '../src/ui/splitmodel';
import { STATUS_ART, badgeSvg, drain, shieldSvg } from '../src/ui/statusart';

const K: HudKeys = { basic: 'J', moveA: 'K', moveB: 'R', dash: 'Shift', guard: 'E', touch: 'F' };
const run = (species = 'charmander', ruleOverrides: object = {}) => { const ctx = createRun({ seed: 1, species, mode: RANGE, ruleOverrides } as never); for (const m of ctx.player.moves) { m.cd = 0; m.windup = 0; } return ctx; };
const withRun = (f: (ctx: SimContext) => void, species?: string, rules?: object) => { const ctx = run(species, rules); try { f(ctx); } finally { disposeRun(ctx); } };
const show = (ctx: SimContext, F: SplitForce = {}, clock = new EffectClock(), X: Split = SPLIT) => splitModel(ctx, K, clock, F, X);
const copy = (): Split => JSON.parse(JSON.stringify(SPLIT)) as Split;

test('a fresh run: Dash, Guard, then the moves in slot order, all ready; full health and stamina', () => withRun((ctx) => {
  const M = show(ctx), P = ctx.player;
  assert.deepEqual(M.actions.map((a) => a.name), ['Dash', 'Guard', ...P.moves.slice(0, 3).map((m) => m.spec.name)]);
  assert.deepEqual(M.actions.map((a) => a.key), ['Shift', 'E', 'LMB', 'RMB', 'R'].slice(0, 2 + Math.min(3, P.moves.length)));
  assert.ok(M.actions.every((a) => a.state === 'ready' && !a.short && a.seconds === 0));
  assert.deepEqual(M.actions.slice(2).map((a) => a.glyph), P.moves.slice(0, 3).map((m) => m.spec.archetype));
  assert.ok(M.actions.slice(2).every((a) => /^#[0-9a-f]{6}$/.test(a.colour)));
  assert.equal(M.hp, M.maxHp); assert.equal(M.low, false);
  assert.equal(M.stamina.max, ctx.rules.combat.reflexCharges * SPLIT.stamina.perCharge);
  assert.equal(M.stamina.value, M.stamina.max);
  assert.equal(M.effects.length, 0); assert.equal(M.shields.length, 0);
}));

test('no move has a price yet: only Dash and Guard draw a price line, each one charge', () => withRun((ctx) => {
  const M = show(ctx);
  for (const a of M.actions) assert.equal(a.price, a.id === 'move' ? 0 : SPLIT.stamina.perCharge, a.name);
  assert.equal(priceLine(SPLIT, M.actions[0].price, M.stamina.unit), SPLIT.actions.small, 'a dash is as wide as its tile');
  assert.equal(priceLine(SPLIT, 0, M.stamina.unit), 0);
}));

test('a cooldown shows its seconds from the limit on; under it only the edge goes round', () => withRun((ctx) => {
  const m = ctx.player.moves[1];
  m.cd = 0.001;
  const whole = 0.001 / (1 - show(ctx).actions[3].gone);
  const read = (X: Split) => { m.cd = whole / 2; return show(ctx, {}, new EffectClock(), X).actions[3]; };
  const X = copy(); X.actions.secondsFrom = whole - 0.01;
  const long = read(X); X.actions.secondsFrom = whole + 0.01;
  const short = read(X);
  assert.equal(long.state, 'cooling'); assert.equal(long.brief, false); assert.equal(long.seconds, Math.ceil(whole / 2 - 1e-6)); assert.ok(Math.abs(long.gone - 0.5) < 1e-6);
  assert.equal(short.state, 'cooling'); assert.equal(short.brief, true); assert.equal(short.seconds, 0);
}));

test('a move keeps its place, name, drawing and key in every state, and the others stay as they are', () => withRun((ctx) => {
  const P = ctx.player, same = (i: number) => { const a = show(ctx).actions[i]; return [a.name, a.art, a.glyph, a.colour, a.key]; }, before = same(3);
  P.moves[1].cd = 2.3;
  const early = show(ctx).actions[3].gone;
  assert.equal(show(ctx).actions[3].state, 'cooling'); assert.deepEqual(same(3), before); assert.equal(show(ctx).actions[2].state, 'ready');
  P.moves[1].cd = 0.4;
  assert.ok(show(ctx).actions[3].gone > early, 'the share gone by grows');
  P.breakT = 1;
  assert.equal(show(ctx).actions[3].state, 'locked'); assert.deepEqual(same(3), before);
}));

test('locked: Ability 1 and 2 while carrying, every action in a Breakthrough or a faint; locked wins over a cooldown', () => withRun((ctx) => {
  const P = ctx.player, moves = () => show(ctx).actions.filter((a) => a.id === 'move').map((a) => a.state);
  P.carrying = true;
  assert.deepEqual(moves(), ['ready', 'locked', 'locked'].slice(0, P.moves.length));
  P.carrying = false; P.breakT = 1;
  assert.ok(show(ctx).actions.every((a) => a.state === 'locked'));
  P.breakT = 0; P.faintT = 1; P.moves[1].cd = 3;
  assert.ok(show(ctx).actions.every((a) => a.state === 'locked'));
}));

test('stamina is one pool that Dash and Guard share: it reads the charges, and a part of one, and both fall short together', () => withRun((ctx) => {
  const P = ctx.player, per = SPLIT.stamina.perCharge, read = (reflex: number) => { P.reflex = reflex; const M = show(ctx); return [M.stamina.value / per, M.stamina.short, M.actions[0].short, M.actions[1].short]; };
  assert.deepEqual(read(ctx.rules.combat.reflexCharges), [ctx.rules.combat.reflexCharges, false, false, false]);
  const [part, ...enough] = read(1.35); assert.ok(Math.abs((part as number) - 1.35) < 1e-9); assert.deepEqual(enough, [false, false, false]);
  const [low, ...short] = read(0.6); assert.ok(Math.abs((low as number) - 0.6) < 1e-9); assert.deepEqual(short, [true, true, true]);
}));

test('Evolve is offered only where the mode lets the player trigger it and the Pokémon can evolve now; the hold fills it', () => {
  const ctx = run('charmander'), last = run('tauros'), hold = createRun({ seed: 1, species: 'charmander' } as never);
  try {
    assert.ok(ctx.rules.evolution.freeTrigger, 'the range lets the player trigger it');
    assert.deepEqual(show(ctx).evolve, { key: 'F', progress: 0 }, 'a Charmander on the range is offered it');
    ctx.player.touchT = ctx.rules.evolution.holdTime / 2;
    assert.ok(Math.abs(show(ctx).evolve!.progress - 0.5) < 1e-9);
    ctx.player.breakT = 1;
    assert.equal(show(ctx).evolve, null, 'not during the Breakthrough itself');
    assert.equal(show(last).evolve, null, 'a Pokémon with no next form is never offered it');
    if (!hold.rules.evolution.freeTrigger) assert.equal(show(hold).evolve, null, 'nor in a mode without the free trigger');
  } finally { disposeRun(ctx); disposeRun(last); disposeRun(hold); }
});

test('"cannot pay" shows beside a cooldown, and never on an action in use or without a price', () => withRun((ctx) => {
  ctx.player.moves[0].cd = 0.1;
  const F: SplitForce = { stamina: { value: 2, max: 12 }, prices: { dash: 4, guard: 4, moves: [3, 1, 0] } };
  const M = show(ctx, F);
  assert.deepEqual(M.actions.slice(0, 4).map((a) => a.short), [true, true, true, false]);
  assert.equal(M.actions[2].state, 'cooling');
  assert.equal(M.stamina.short, true, 'the bar is under one dash');
  assert.equal(show(ctx, { ...F, states: [null, 'use'] }).actions[1].short, false, 'a Guard being held is paid for');
}));

test('knocked out: every action is locked, on the range too, where the next body is on its way (F353)', () => withRun((ctx) => {
  const P = ctx.player;
  P.respawnT = 1;
  assert.ok(show(ctx).actions.every((a) => a.state === 'locked'));
  P.respawnT = 0; P.m.fainted = true;
  assert.ok(show(ctx).actions.every((a) => a.state === 'locked'));
}));

test('a Guard in the sim: Guard is in use, Dash is locked; after the parry window it reads Bracing', () => withRun((ctx) => {
  step(ctx, { ...NO_INPUT, btn: BTN.guard, press: BTN.guard });
  let M = show(ctx);
  assert.equal(M.actions[1].state, 'use'); assert.equal(M.actions[1].name, 'Guard'); assert.equal(M.actions[0].state, 'locked');
  assert.ok(M.stamina.value < M.stamina.max, 'it took its charge');
  for (let i = 0; i < 60; i++) step(ctx, { ...NO_INPUT, btn: BTN.guard, press: 0 });
  M = show(ctx);
  assert.equal(M.actions[1].name, 'Bracing');
}));

test('a refused press: only stamina in the way answers, and a locked or a payable action does not', () => withRun((ctx) => {
  const poor: SplitForce = { stamina: { value: 2, max: 12 }, prices: { dash: 4, guard: 4 } };
  assert.equal(refusedPress(show(ctx, poor), { dash: true, guard: false }), 'dash');
  assert.equal(refusedPress(show(ctx, poor), { dash: false, guard: true }), 'guard');
  assert.equal(refusedPress(show(ctx, poor), { dash: false, guard: false }), null);
  assert.equal(refusedPress(show(ctx), { dash: true, guard: true }), null);
  assert.equal(refusedPress(show(ctx, { ...poor, states: ['locked', 'locked'] }), { dash: true, guard: true }), null);
}));

test('health turns critical at the one low-health line, and never reads 0 while you stand', () => withRun((ctx) => {
  const P = ctx.player;
  // across the line in small steps: always by the numbers shown
  let on = 0, off = 0;
  for (let s = LOW_HEALTH_LIMITS.cue - 0.02; s < LOW_HEALTH_LIMITS.cue + 0.02; s += 0.0005) {
    P.hp = P.maxHp * s;
    const { low, hp, maxHp } = show(ctx);
    assert.equal(low, hp / maxHp <= LOW_HEALTH_LIMITS.cue, `${P.hp} of ${P.maxHp}`);
    if (low) on++; else off++;
  }
  assert.ok(on > 0 && off > 0);
  P.hp = 0.2; assert.equal(show(ctx).hp, 1);
}));

test("today's status effects: in rank order, at most the places of the room, draining from their last top-up", () => withRun((ctx) => {
  const P = ctx.player, clock = new EffectClock();
  P.buffT = 4; P.paraT = 2;
  let M = show(ctx, {}, clock);
  assert.deepEqual(M.effects.map((e) => e.id), ['paralysis', 'boost'], 'minor before what helps you');
  assert.deepEqual(M.effects.map((e) => e.left), [1, 1]);
  P.buffT = 1; P.paraT = 1;
  M = show(ctx, {}, clock);
  assert.ok(Math.abs(M.effects[0].left! - 0.5) < 1e-9); assert.ok(Math.abs(M.effects[1].left! - 0.25) < 1e-9);
  P.paraT = 3;
  assert.equal(show(ctx, {}, clock).effects[0].left, 1, 'topped up: whole again');
  P.paraT = 0; show(ctx, {}, clock); P.paraT = 1;
  assert.equal(show(ctx, {}, clock).effects.find((e) => e.id === 'paralysis')!.left, 1, 'a new one starts whole');
}));

test('a coat is named by the reaction table, and each has its row', () => withRun((ctx) => {
  for (let c = 1; c < COAT_NAMES.length; c++) {
    ctx.player.m.coat = c as never; ctx.player.m.coatT = 3; ctx.player.m.coatDeep = 2 as never;
    const e = show(ctx).effects[0];
    assert.equal(e.name, COAT_NAMES[c]); assert.equal(e.colour, STATUS_ROWS[e.id].colour);
  }
}));

test('a full room keeps the most urgent, and the order they are listed in decides within a rank', () => {
  const e = (id: string): EffectModel => ({ id, name: id, colour: '#fff', stacks: 1, of: 5, left: null, next: false });
  assert.deepEqual(roomOf([e('slow'), e('confusion'), e('burn'), e('stun')], 3).map((x) => x.id), ['stun', 'burn', 'slow']);
});

test('the lab forces what is shown and never writes the game', () => withRun((ctx) => {
  const P = ctx.player, before = JSON.stringify([P.hp, P.reflex, P.m.fainted, P.moves.map((m) => [m.key, m.cd]), P.paraT, P.buffT, ctx.tick]);
  for (const s of SCENES) { const M = show(ctx, s.force); assert.equal(M.hp, s.force.hp!.value); assert.equal(M.stamina.max, 12); assert.deepEqual(M.actions.slice(2).map((a) => a.name), s.force.kit!.slice(0, M.actions.length - 2).map((k) => k.name)); }
  let S: SplitLabState = { ...REAL };
  for (const k of Object.keys(REAL) as (keyof SplitLabState)[]) for (let i = 0; i < 8; i++) { S = nextStep(S, k); show(ctx, forceOf(S, { maxHp: 100, dash: 4, max: 8 })); }
  assert.equal(JSON.stringify([P.hp, P.reflex, P.m.fainted, P.moves.map((m) => [m.key, m.cd]), P.paraT, P.buffT, ctx.tick]), before);
}));

test("the lab's keys cycle back to the real reading and take no key of the game or of the camera lab", () => {
  for (const k of Object.keys(REAL) as (keyof SplitLabState)[]) {
    let S: SplitLabState = { ...REAL }, n = 0;
    do { S = nextStep(S, k); n++; } while (S[k] && n < 20);
    assert.equal(S[k], 0, k); assert.ok(n >= 2, k);
  }
  const taken = new Set([...Object.values(DEFAULT_KEYS).flat(), ...Object.values(LAB_KEYS)] as string[]), keys = Object.values(SPLIT_LAB_KEYS);
  assert.equal(new Set(keys).size, keys.length);
  for (const k of keys) assert.ok(!taken.has(k), k);
});

test('stamina marks and price lines stand at the prices in force, whether or not they divide the bar', () => {
  assert.deepEqual(staminaMarks(12, 4), [4 / 12, 8 / 12]);
  assert.deepEqual(staminaMarks(12, 5).map((v) => +v.toFixed(6)), [0.416667, 0.833333], 'the last part is shorter');
  assert.deepEqual(staminaMarks(12, 12), []); assert.deepEqual(staminaMarks(12, 0), []);
  assert.equal(priceLine(SPLIT, 3, 4), SPLIT.actions.small * 0.75);
  assert.ok(Math.abs(priceLine(SPLIT, 1.7, 5) - SPLIT.actions.small * 0.34) < 1e-9);
  withRun((ctx) => {
    // a Pokémon that cannot dash is measured by its Guard; one with neither has no lines
    const M = show(ctx, { stamina: { value: 12, max: 12 }, prices: { dash: null, guard: 6, moves: [3, 0, 0] } });
    assert.deepEqual(M.actions.slice(0, 2).map((a) => a.id), ['guard', 'move']);
    assert.equal(M.stamina.unit, 6); assert.deepEqual(M.stamina.marks, [0.5]); assert.equal(priceLine(SPLIT, 3, M.stamina.unit), SPLIT.actions.small / 2);
    assert.equal(show(ctx, { prices: { dash: null, guard: null } }).stamina.unit, 0);
  });
});

// ---------------------------------------------------------------- places, screens and names
const FONT = (JSON.parse(fs.readFileSync(new URL('./fixtures/hudfont.json', import.meta.url), 'utf8')) as { advance: Record<string, number> }).advance;
/** a name's width in px: the font's own advances, as the page draws them (size-adjust 109 %, letter-spacing −0.35 px) */
const wide = (s: string, size: number) => [...s].reduce((w, c) => { assert.ok(FONT[c] !== undefined, `the shipped letters lack "${c}" (in "${s}")`); return w + FONT[c] * 1.09 * size - 0.35; }, 0);
const SHAPES: [string, number][] = [['16:9', 1920], ['16:10', 1728], ['4:3', 1440], ['21:9', 2520]];
/** the number's widest reading, "888/888" or "!" with "88/888", in px: 127 in the browser with the shipped letters */
const NUMBER = 128;

test('58 kits on four screen shapes: no names touch, nothing leaves the screen, the text stays 18 px, the middle stays free', () => {
  assert.equal(PROTOTYPE.length, 58);
  let squeezed = 0, cut = 0;
  for (const id of PROTOTYPE) {
    const kit = heroKit(SPECIES_BY_ID[id], { fillE: true }), moves = [kit.primary, kit.q, kit.e].filter((k): k is string => !!k).map((k) => MOVE_BY_KEY[k].name);
    for (const guard of ['Guard', 'Bracing']) for (const [shape, view] of SHAPES) {
      const at = `${id}, ${shape}`, places = actionPlaces(SPLIT, 2, moves.length), reach = healthReach(SPLIT, NUMBER), k = groupScale(SPLIT, view, reach, 2, moves.length), size = textSize(SPLIT, k);
      const fit = fitNames(['Dash', guard, ...moves], places, SPLIT, (s) => wide(s, size)), half = fit.names.map((n) => (wide(n, size) * fit.squeeze) / 2);
      for (let i = 1; i < places.length; i++) assert.ok(places[i] - half[i] - (places[i - 1] + half[i - 1]) >= SPLIT.actions.nameGap - 1e-6, `${at}: "${fit.names[i - 1]}" and "${fit.names[i]}"`);
      assert.ok(fit.squeeze >= SPLIT.actions.nameFloor, `${at}: ${fit.squeeze}`);
      assert.ok(size * k >= SPLIT.layout.text - 1e-9, at);
      // the edges: the last name or tile on the right, the number on the left; the free ground does not shrink
      const left = actionsLeft(SPLIT) , right = left + k * Math.max(actionsWidth(SPLIT, 2, moves.length), places.at(-1)! + half.at(-1)!);
      assert.ok(right <= view / 2, `${at}: the actions end ${(right - view / 2).toFixed(0)} px outside`);
      assert.ok(SPLIT.layout.clear + k * (reach - SPLIT.layout.clear) <= view / 2 - SPLIT.layout.edge + 1e-6, `${at}: health`);
      assert.ok(left + k * (places[0] - half[0]) >= SPLIT.layout.clear, `${at}: the first name stands in the free ground`);
      if (fit.squeeze < 1) squeezed++; if (fit.names.some((n) => /^\w\. /.test(n))) cut++;
    }
  }
  assert.ok(squeezed > 0, 'some row needs the first rule');
  console.log(`names: ${squeezed} rows squeezed, ${cut} with a first word cut, of ${58 * 2 * SHAPES.length}`);
});

test('16:9 and 21:9 keep the full size; a narrower screen shrinks both groups by one scale', () => {
  const k = (view: number) => groupScale(SPLIT, view, healthReach(SPLIT, NUMBER), 2, 3);
  assert.equal(k(1920), 1); assert.equal(k(2520), 1); assert.ok(k(1440) < 1 && k(1440) > 0.7);
});

test("the map's place never meets the health group, the status row or a name over it", () => {
  for (const [shape, view] of SHAPES) {
    const reach = healthReach(SPLIT, NUMBER), k = groupScale(SPLIT, view, reach, 2, 3), M = mapPlace(SPLIT, view, reach, k);
    const left = view / 2 - (SPLIT.layout.clear + k * (reach - SPLIT.layout.clear)), top = SPLIT.layout.bottom + k * (SPLIT.health.height + SPLIT.status.gap + SPLIT.status.badge);
    assert.ok(M.left >= 0 && M.left + M.size <= view / 2 - SPLIT.layout.clear && M.bottom + M.size < 1080, shape);
    assert.ok(M.left + M.size <= left || M.bottom >= top, `${shape}: ${JSON.stringify(M)}`);
  }
});

/** the badge's slider on the panel */
const BADGES = (() => { const r = HUD_ROWS.find((x) => x.label === 'Badge size (px)')!; assert.ok(r.kind === 'number'); return Array.from({ length: r.max - r.min + 1 }, (_, i) => r.min + i); })();
/** a badge's parts as drawn, from its middle: how far up the rings and the lock's chip reach */
const up = (svg: string) => Math.max(...[...svg.matchAll(/<circle r="([\d.]+)"[^>]*stroke-width="([\d.]+)"/g)].map((m) => +m[1] + +m[2] / 2), ...[...svg.matchAll(/<rect x="[-\d.]+" y="(-[\d.]+)"/g)].map((m) => -m[1] + 0.5));

test('the name over a badge follows its size: it clears the badge at every size of the slider, one stack away too, and the map clears the name', () => {
  const X = copy(), e = (o: Partial<EffectModel>): EffectModel => ({ id: 'stun', name: 'Stun', colour: '#ffd84a', stacks: null, of: 5, left: null, next: false, ...o });
  for (const badge of BADGES) {
    X.status.badge = badge;
    const r = badge / 2, near = up(badgeSvg(e({ stacks: 4 }), r)) * (X.signals.nearTo + BREATH), most = Math.max(near, up(badgeSvg(e({ left: 0.5 }), r)), up(badgeSvg(e({}), r)));
    assert.ok(nameBottom(X) - most >= X.status.nameOver - 0.1, `${badge} px: the name at ${nameBottom(X)}, the badge up to ${most}`);
    for (const [shape, view] of SHAPES) {
      const reach = healthReach(X, NUMBER), k = groupScale(X, view, reach, 2, 3), M = mapPlace(X, view, reach, k), name = X.layout.bottom + k * (X.health.height + rowMiddle(X) + nameBottom(X) + nameHeight(textSize(X, k)));
      const beside = M.left + M.size <= view / 2 - (X.layout.clear + k * (reach - X.layout.clear));
      assert.ok(beside || M.bottom >= name, `${badge} px, ${shape}: the map at ${M.bottom}, the name up to ${name}`);
    }
  }
});

test('the status row at the shipped size: no badge or shield touches the next, and the row clears the health bar', () => {
  const S = SPLIT.status, r = S.badge / 2, e = (o: Partial<EffectModel>): EffectModel => ({ id: 'stun', name: 'Stun', colour: '#ffd84a', stacks: null, of: 5, left: null, next: false, ...o });
  const near = up(badgeSvg(e({ stacks: 4 }), r)) * (SPLIT.signals.nearTo + BREATH), arrow = -Number(/<path d="M(-[\d.]+) [-\d.]+v/.exec(badgeSvg(e({ stacks: 2, next: true }), r))![1]) + 0.6;
  assert.ok(near + Math.max(arrow, near) < S.pitch, `one stack away beside the arrow of the next one: ${near} and ${arrow} in ${S.pitch}`);
  const bar = /<rect x="[-\d.]+" y="([\d.]+)" width="([\d.]+)" height="8"/.exec(shieldSvg({ axis: 'movement', left: 1 }, r * SHIELD))!, half = +bar[2] / 2;
  assert.ok(half * 2 < SHIELD_STEP * S.pitch, 'two shields'); assert.ok(half + near < SHIELD_FIRST * S.pitch, 'a shield and the first badge');
  assert.ok(rowMiddle(SPLIT) > Math.max(near, +bar[1] + 8), 'over the health bar');
});

test('long names: the row is squeezed as one, then the longest gives its first word as a letter', () => {
  const w = (s: string) => s.length * 10, places = [0, 100];
  assert.deepEqual(fitNames(['Ember', 'Tackle'], places, SPLIT, w), { names: ['Ember', 'Tackle'], squeeze: 1 });
  const a = fitNames(['Ember Wall', 'Tackle One'], places, SPLIT, w);
  assert.deepEqual(a.names, ['Ember Wall', 'Tackle One']); assert.ok(a.squeeze < 1);
  const b = fitNames(['Thunder Shock', 'Magnet Bomb'], places, SPLIT, w);
  assert.equal(b.names[0], 'T. Shock');
});

// ---------------------------------------------------------------- data
test('the data is plain JSON, every status effect has a rank and a drawing, and every panel row reads and writes its own value', () => {
  assert.deepEqual(JSON.parse(JSON.stringify(SPLIT)), SPLIT);
  assert.deepEqual(JSON.parse(JSON.stringify(STATUS_ROWS)), STATUS_ROWS);
  for (const [id, r] of Object.entries(STATUS_ROWS)) { assert.ok(STATUS_RANKS.includes(r.rank), id); assert.ok(STATUS_ART.includes(r.art), `${id}: ${r.art}`); assert.match(r.colour, /^#[0-9a-f]{6}$/); }
  for (const s of STATUS_STEPS) assert.ok(s.effects.length <= SPLIT.status.places);
  for (const s of SCENES) for (const k of s.force.kit!) assert.ok(ACTION_ART[k.art], k.art);
  assert.equal(new Set(HUD_ROWS.map((r) => r.group + r.label)).size, HUD_ROWS.length);
  const before = JSON.stringify(SPLIT);
  for (const r of HUD_ROWS) {
    if (r.kind === 'colour') { const v = r.get(); r.set('#010203'); assert.equal(r.get(), '#010203'); r.set(''); assert.equal(r.get(), v, `${r.label}: back to the shipped colour`); continue; }
    if (r.kind !== 'number') continue;
    const v = r.get() as number;
    assert.ok(v >= r.min && v <= r.max, `${r.label}: ${v} is outside its slider`);
    r.set(r.max); assert.equal(Number(r.get()), r.max, r.label); r.set(v);
  }
  assert.equal(JSON.stringify(SPLIT), before);
});

test('no signal can flash more than three times a second, at any value of the panel', () => {
  const least = (label: string) => { const r = HUD_ROWS.find((x) => x.label === label); assert.ok(r && r.kind === 'number', label); return r.min; };
  // two pulses of critical health; one flash for a trigger and for enough stamina, which can follow each other
  assert.ok(2 / least('Critical pulses (s)') <= 3); assert.ok(1 / least('Trigger flash (s)') <= 3); assert.ok(1 / least('One away: breathes every (s)') <= 3);
  // one dash after another cannot bring "enough again" back sooner than a charge refills
  withRun((ctx) => assert.ok(1 / ctx.rules.combat.reflexRecharge <= 3));
});

test('the part just lost waits, then shrinks to the new value; a heal and another Pokémon leave nothing', () => {
  const T = new Trail(); T.reset(1);
  assert.equal(T.next(0.6, 0.1, 0.3, 0.3), 1);
  for (let i = 0; i < 2; i++) T.next(0.6, 0.1, 0.3, 0.3);
  const a = T.next(0.6, 0.1, 0.3, 0.3); assert.ok(a < 1 && a > 0.6);
  for (let i = 0; i < 5; i++) T.next(0.6, 0.1, 0.3, 0.3);
  assert.equal(T.shown, 0.6);
  assert.equal(T.next(0.9, 0.1, 0.3, 0.3), 0.9);
  T.reset(0.2); assert.equal(T.shown, 0.2);
});

test('a ring drains with its time, a stack ring has one part a stack, and the type dot moves toward white', () => {
  assert.notEqual(drain(1), drain(0.5));
  const e: EffectModel = { id: 'stun', name: 'Stun', colour: '#ffd84a', stacks: 2, of: 5, left: null, next: false };
  assert.notEqual(badgeSvg(e, 17), badgeSvg({ ...e, stacks: 3 }, 17));
  assert.equal(lighter('#000000', 0.4), '#666666'); assert.equal(lighter('#ee8130', 0), '#ee8130'); assert.equal(lighter('#123456', 1), '#ffffff');
});
