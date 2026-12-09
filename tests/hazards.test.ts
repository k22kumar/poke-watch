// Liquid exposure and exposed falls (docs/HAZARDS.md), on the 3D range: the pond keeps the tile model's liquid rule
// until I4 (D15), and a walk off an edge lands on the floor below. The live cases of scripts/hazplay.ts ran on the tile
// habitat maps; with the hazplay gate they are I4's named skips (tests/x1bskips.test.ts, X1b-1). Plus the rules that need
// no map.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import './setup/physics';
import './setup/nav';
import { dominant, LIQUID, safeIn } from '../src/sim/hazards';
import { createRun, step } from '../src/sim/run';
import { NO_INPUT } from '../src/sim/types';
import { RANGE } from '../src/mods';
import { GROUND, worldOf } from '../src/sim/worldquery';
import type { SimContext } from '../src/sim/types';

/** a run on the 3D range with no respawn (a knockout ends it: these tests measure the hazard's knockout) */
const range = (species: string) => {
  const ctx = createRun({ mode: RANGE, seed: 1, species, ruleOverrides: { hero: { respawn: 0 } } as never });
  for (let i = 0; i < 10; i++) step(ctx, NO_INPUT);
  return ctx;
};
/** put the partner on the floor at (x, z), still */
function put(ctx: SimContext, x: number, z: number) {
  const P = ctx.player;
  P.x = P.px = x; P.z = P.pz = z; P.y = P.py = worldOf(ctx).surfaceAt(x, GROUND, z); P.vx = P.vz = P.vy = 0;
}
type Hz = { t: number; phase: string; lethal?: number };
/** walk east (mx 1) for `walk` ticks, then -1 for `back` ticks, then stand, `n` ticks in all; the player's hazard events */
function wade(ctx: SimContext, n: number, walk: number, back = 0): { hz: Hz[]; faint: number } {
  const hz: Hz[] = [];
  let faint = -1;
  for (let t = 0; t < n && ctx.state === 'play'; t++) {
    const mx = t < walk ? 1 : t < walk + back ? -1 : 0;
    for (const e of step(ctx, { ...NO_INPUT, mx })) {
      if (e.t === 'hazard' && e.who === 'player') hz.push({ t, phase: e.phase, lethal: (e as { lethal?: number }).lethal });
      if (e.t === 'faint' && faint < 0) faint = t;
    }
  }
  return { hz, faint };
}

test('the 3D range\'s pond (D15): a non-swimmer who walks in is exposed and knocked out at the water\'s lethal time', () => {
  const ctx = range('rattata'), L = ctx.rules.hazards.water.lethal;
  put(ctx, 16, 26); // the pond's west bank, walking east into it
  const { hz, faint } = wade(ctx, 60 * 8, 90);
  const enter = hz.find((h) => h.phase === 'enter');
  assert.ok(enter, 'the water is entered');
  assert.equal(enter.lethal, L);
  assert.ok(faint > 0, 'knocked out in the water');
  assert.ok(Math.abs((faint - enter.t) / 60 - L) < 0.05, `out ${((faint - enter.t) / 60).toFixed(2)} s after entry (lethal ${L} s)`);
});

test('the 3D range\'s pond: a swimmer is safe; a non-swimmer who wades back out ends the exposure and keeps the damage', () => {
  const swim = range('totodile'), hp = swim.player.hp;
  put(swim, 16, 26);
  const s = wade(swim, 60 * 6, 90);
  assert.ok(s.hz.some((h) => h.phase === 'safe') && !s.hz.some((h) => h.phase === 'enter'), 'Totodile swims');
  assert.equal(swim.player.hzSafe, 1);
  assert.equal(swim.player.hp, hp, 'and loses nothing');
  const out = range('rattata'), hp0 = out.player.hp;
  put(out, 16, 26);
  const w = wade(out, 60 * 6, 45, 90);
  assert.ok(w.hz.some((h) => h.phase === 'enter') && w.hz.some((h) => h.phase === 'exit'), `in and out (${w.hz.map((h) => h.phase).join(', ')})`);
  assert.equal(w.faint, -1);
  assert.equal(out.player.hzKind, 0, 'dry ground ends it');
  assert.ok(out.player.hp < hp0, 'the damage taken stays');
});

test('the 3D range: a walk off the terrace\'s edge is a fall onto the ground below, not a hazard', () => {
  const ctx = range('rattata'), W = worldOf(ctx), P = ctx.player, hp = P.hp;
  // the terrace station is 2 m up; walk east off it (the edge the range's replay tracks drop from)
  const T = (ctx.world as unknown as { model: { markers: { kind: string; name: string; position: number[] }[] } }).model.markers.find((m) => m.kind === 'station' && m.name === 'terrace')!;
  put(ctx, T.position[0], T.position[2]);
  const top = P.y;
  assert.ok(top > 1.5, `on the terrace (${top.toFixed(2)} m)`);
  let low = top, hz = 0;
  for (let t = 0; t < 60 * 4; t++) { for (const e of step(ctx, { ...NO_INPUT, mx: 1 })) if (e.t === 'hazard') hz++; low = Math.min(low, P.y); }
  assert.ok(P.grounded && Math.abs(P.y - W.surfaceAt(P.x, GROUND, P.z)) < 0.05 && P.y < top - 1.5, `landed on the floor below (${P.y.toFixed(2)} m)`);
  assert.equal(hz, 0, 'no hazard');
  assert.equal(P.hp, hp, 'a landing costs nothing');
});

test('water safety: the Water type in either slot of a dual type, or Surf in the move set; lava: the explicit flag only', () => {
  const ctx = createRun({ seed: 1, species: 'rattata' });
  assert.ok(safeIn(ctx, LIQUID.water, { id: 'x', elements: ['tide'] }));
  assert.ok(safeIn(ctx, LIQUID.water, { id: 'x', elements: ['stone', 'tide'] }), 'dual type, Water second');
  assert.ok(!safeIn(ctx, LIQUID.water, { id: 'x', elements: ['plain'] }));
  assert.ok(safeIn(ctx, LIQUID.water, { id: 'x', elements: ['blaze'] }, [{ key: 'ember' }, { key: 'surf' }]), 'Surf anywhere in the move set, cooldown or not');
  assert.ok(!safeIn(ctx, LIQUID.lava, { id: 'charmander', elements: ['blaze'] }), 'no Fire-type rule by default');
  assert.ok(!safeIn(ctx, LIQUID.lava, { id: 'totodile', elements: ['tide'] }, [{ key: 'surf' }]), 'Surf does nothing for lava');
  const c2 = createRun({ seed: 1, species: 'rattata', ruleOverrides: { hazards: { lava: { safeSpecies: ['slugma'] } } } as never });
  assert.ok(safeIn(c2, LIQUID.lava, { id: 'slugma', elements: ['blaze'] }));
});

test('overlapping liquids: the shorter lethal time decides, whichever came first', () => {
  const ctx = createRun({ seed: 1, species: 'rattata' });
  assert.equal(dominant(ctx, LIQUID.water, LIQUID.lava), LIQUID.lava);
  assert.equal(dominant(ctx, LIQUID.lava, LIQUID.water), LIQUID.lava);
  assert.equal(dominant(ctx, 0, LIQUID.water), LIQUID.water);
  assert.equal(dominant(ctx, LIQUID.water, LIQUID.water), LIQUID.water);
});
