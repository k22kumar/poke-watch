// The console HUD layout's model (src/ui/hudmodel.ts; task HU, docs/tasks/hud-console.md): what the right console shows
// of a run. Experimental: the layout is behind ?hud=console. These tests hold what the owner asked of it: every move
// keeps its place and name in every state, ready / recovering / unavailable are distinct states, Reflex is one meter
// that Dash and Guard share, the low-health cue has one line, Evolve is offered only when it can happen, and the lab's
// forced readings change what is shown and never the game.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRun, disposeRun } from '../src/sim/run';
import { RANGE } from '../src/mods';
import { LOW_HEALTH, NO_FORCE, consoleModel, type ConsoleKeys } from '../src/ui/hudmodel';
import { HUD_LAB_KEYS, nextReflex } from '../src/ui/hudlab';
import { reticleSize, reticleSvg } from '../src/ui/reticle';
import { LAB_CAMERAS, LAB_FOLLOW_KEY, LAB_TUNE } from '../src/ui/camlab';
import { DEFAULT_KEYS } from '../src/input/bindings';

const K: ConsoleKeys = { basic: 'J', moveA: 'K', moveB: 'R', dash: 'Shift', guard: 'E', touch: 'F' };
/** a range run with every move off cooldown (a run starts with its abilities on a short one) */
const run = (species = 'charmander') => { const ctx = createRun({ seed: 1, species, mode: RANGE } as never); for (const m of ctx.player.moves) { m.cd = 0; m.windup = 0; } return ctx; };

test('the kit: one tile per move in slot order, each with its name, glyph and key; ready when off cooldown; no Signature place', () => {
  const ctx = run();
  try {
    const M = consoleModel(ctx, K), P = ctx.player;
    assert.equal(M.tiles.length, Math.min(3, P.moves.length));
    assert.ok(M.tiles.length >= 2, 'the hero has a primary and an ability');
    M.tiles.forEach((t, i) => {
      assert.equal(t.slot, i); assert.equal(t.name, P.moves[i].spec.name); assert.equal(t.glyph, P.moves[i].spec.archetype);
      assert.equal(t.state, 'ready'); assert.equal(t.seconds, 0); assert.equal(t.progress, 1);
      assert.match(t.color, /^#/);
    });
    assert.deepEqual(M.tiles.map((t) => t.key), ['LMB', 'RMB', 'R'].slice(0, M.tiles.length));
    assert.equal(M.signature, null, 'no kit has a Signature yet: nothing is drawn for it');
  } finally { disposeRun(ctx); }
});

test('a move on cooldown is "recovering": whole seconds left, the share recovered, its name and glyph unchanged', () => {
  const ctx = run();
  try {
    const P = ctx.player, before = consoleModel(ctx, K).tiles[1];
    P.moves[1].cd = 2.3;
    const t = consoleModel(ctx, K).tiles[1];
    assert.equal(t.state, 'recovering'); assert.equal(t.seconds, 3);
    assert.ok(t.progress >= 0 && t.progress < 1, `progress ${t.progress}`);
    assert.equal(t.name, before.name); assert.equal(t.glyph, before.glyph); assert.equal(t.key, before.key);
    P.moves[1].cd = 0.4;
    assert.equal(consoleModel(ctx, K).tiles[1].seconds, 1, 'under a second reads 1, never 0, while it is not ready');
    assert.ok(consoleModel(ctx, K).tiles[1].progress > t.progress, 'and the share recovered grows');
    // the others are untouched
    assert.equal(consoleModel(ctx, K).tiles[0].state, 'ready');
  } finally { disposeRun(ctx); }
});

test('"unavailable" is its own state: Ability 1 and 2 while carrying, every move in a Breakthrough or while knocked out', () => {
  const ctx = run();
  try {
    const P = ctx.player;
    P.carrying = true;
    assert.deepEqual(consoleModel(ctx, K).tiles.map((t) => t.state), ['ready', 'unavailable', 'unavailable'].slice(0, P.moves.length));
    P.carrying = false; P.breakT = 1;
    assert.ok(consoleModel(ctx, K).tiles.every((t) => t.state === 'unavailable'));
    P.breakT = 0; P.faintT = 1;
    assert.ok(consoleModel(ctx, K).tiles.every((t) => t.state === 'unavailable'));
    // unavailable wins over recovering: the tile says it cannot be pressed, not when it could
    P.moves[1].cd = 3;
    assert.equal(consoleModel(ctx, K).tiles[1].state, 'unavailable');
  } finally { disposeRun(ctx); }
});

test('Reflex is one meter: a pip per charge, filled in order, counted, with both keys beside it', () => {
  const ctx = run();
  try {
    const P = ctx.player, n = ctx.rules.combat.reflexCharges;
    P.reflex = n;
    let R = consoleModel(ctx, K).reflex;
    assert.deepEqual(R.pips, Array(n).fill(1)); assert.equal(R.ready, n);
    assert.equal(R.dashKey, 'Shift'); assert.equal(R.guardKey, 'E');
    P.reflex = 1.35;
    R = consoleModel(ctx, K).reflex;
    assert.equal(R.ready, 1); assert.equal(R.pips[0], 1); assert.ok(Math.abs(R.pips[1] - 0.35) < 1e-9, 'the second is 35 % back');
    P.reflex = 0.6;
    R = consoleModel(ctx, K).reflex;
    assert.equal(R.ready, 0); assert.ok(Math.abs(R.pips[0] - 0.6) < 1e-9); assert.equal(R.pips[1], 0);
    P.guardT = 0.1;
    assert.equal(consoleModel(ctx, K).reflex.guarding, true);
  } finally { disposeRun(ctx); }
});

test('health: whole numbers, and "low" from one line (the red bar), on and off', () => {
  const ctx = run();
  try {
    const P = ctx.player;
    let M = consoleModel(ctx, K);
    assert.equal(M.maxHp, Math.round(P.maxHp)); assert.equal(M.hp, Math.ceil(P.hp)); assert.equal(M.low, false);
    P.hp = P.maxHp * (LOW_HEALTH + 0.05);
    assert.equal(consoleModel(ctx, K).low, false);
    P.hp = P.maxHp * (LOW_HEALTH - 0.02);
    M = consoleModel(ctx, K);
    assert.equal(M.low, true); assert.ok(M.hp > 0);
  } finally { disposeRun(ctx); }
});

test('Evolve is offered only where the mode lets the player trigger it and the Pokémon can evolve now; the hold fills it', () => {
  const ctx = run('charmander'), last = run('tauros'), hold = createRun({ seed: 1, species: 'charmander' } as never);
  try {
    const E = consoleModel(ctx, K).evolve;
    assert.ok(ctx.rules.evolution.freeTrigger, 'the range lets the player trigger it');
    assert.ok(E && E.key === 'F' && E.progress === 0, 'a Charmander on the range is offered it');
    ctx.player.touchT = ctx.rules.evolution.holdTime / 2;
    assert.ok(Math.abs(consoleModel(ctx, K).evolve!.progress - 0.5) < 1e-9);
    ctx.player.breakT = 1;
    assert.equal(consoleModel(ctx, K).evolve, null, 'not during the Breakthrough itself');
    assert.equal(consoleModel(last, K).evolve, null, 'a Pokémon with no next form is never offered it');
    if (!hold.rules.evolution.freeTrigger) assert.equal(consoleModel(hold, K).evolve, null, 'nor in a mode without the free trigger');
  } finally { disposeRun(ctx); disposeRun(last); disposeRun(hold); }
});

test('the lab\'s forced readings change what is shown and never the game', () => {
  const ctx = run();
  try {
    const P = ctx.player, hp = P.hp, reflex = P.reflex = ctx.rules.combat.reflexCharges;
    const low = consoleModel(ctx, K, { lowHealth: true, reflex: null });
    assert.equal(low.low, true); assert.ok(low.hp <= low.maxHp * LOW_HEALTH && low.hp > 0);
    const one = consoleModel(ctx, K, { lowHealth: false, reflex: 1 }).reflex;
    assert.equal(one.ready, 1); assert.deepEqual(one.pips, [1, 0].concat(Array(Math.max(0, reflex - 2)).fill(0)));
    const none = consoleModel(ctx, K, { lowHealth: false, reflex: 0 }).reflex;
    assert.equal(none.ready, 0); assert.ok(none.pips.every((p) => p === 0));
    assert.equal(P.hp, hp); assert.equal(P.reflex, reflex);
    // with nothing forced the model is the game's
    assert.deepEqual(consoleModel(ctx, K, NO_FORCE), consoleModel(ctx, K));
    // the Reflex key steps real, one short of full, none, real again
    assert.deepEqual([null, 1, 0].map((c) => nextReflex(c, 2)), [1, 0, null]);
    assert.deepEqual([null, 2, 1, 0].map((c) => nextReflex(c, 3)), [2, 1, 0, null]);
  } finally { disposeRun(ctx); }
});

test('the HUD lab\'s keys are free: no default binding and no camera-lab key uses them', () => {
  const bound = new Set(Object.values(DEFAULT_KEYS).flat());
  const cam = new Set<string>([...LAB_CAMERAS.map((c) => c.key), LAB_FOLLOW_KEY, 'KeyN', 'KeyH', 'BracketLeft', 'BracketRight', 'Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5',
    LAB_TUNE.across.less, LAB_TUNE.across.more, LAB_TUNE.under.less, LAB_TUNE.under.more, LAB_TUNE.dist.less, LAB_TUNE.dist.more, LAB_TUNE.guard, LAB_TUNE.reset]);
  for (const k of Object.values(HUD_LAB_KEYS)) { assert.ok(!bound.has(k), `${k} is a game key`); assert.ok(!cam.has(k), `${k} is a camera-lab key`); }
  assert.equal(new Set(Object.values(HUD_LAB_KEYS)).size, 3);
});

test('the reticle: today\'s shapes are unchanged; the console\'s blocked shot is a change of shape, not only of colour', () => {
  const ticks = reticleSvg('classic', 'clear'), cross = reticleSvg('classic', 'blocked');
  assert.ok(ticks.includes('M-10 0H-5M5 0H10M0-10V-5M0 5V10') && !ticks.includes('M-4-4L4 4'), 'four ticks');
  assert.ok(cross.includes('M-4-4L4 4M4-4L-4 4'), 'blocked adds the cross');
  assert.equal(reticleSvg('classic', 'far'), ticks, 'past the reach it is the clear shape (main.ts dims it)');
  assert.equal(reticleSize('classic'), '28px');
  const ring = reticleSvg('console', 'clear'), open = reticleSvg('console', 'blocked');
  assert.ok(ring.includes('<circle r="15"') && !ring.includes('rotate('), 'a whole ring');
  assert.ok(!open.includes('<circle r="15"') && (open.match(/rotate\(/g) ?? []).length === 8 && open.includes('M -13 13 L 13 -13'), 'blocked: four corners (drawn twice, edge and line) and a bar across');
  assert.equal(reticleSvg('console', 'far'), ring);
  assert.match(reticleSize('console'), /vh/, 'the console\'s scales with the view');
});
