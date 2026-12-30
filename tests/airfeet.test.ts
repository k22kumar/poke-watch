// Where a card is drawn in the air (task JL, render/airfeet.ts; the owner, 2026-12-07: "Use the air-feet variant.
// Prioritize accurate alignment between the sprite, physical body, jump trajectory, and landing surface. Ensure that
// takeoff and landing transitions do not introduce noticeable snapping, floating, sinking, or artificial movement").
// Probes of the rule over a jump's own frames; the rate is FRAMING.airFeet's, not pinned here.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { AirLifts, airLift, belowAnchor, drawnRise, enemyLift, smoothLift } from '../src/render/airfeet';
import { cardPoint, LEAN_FROM } from '../src/render/framing';
import { FRAMING } from '../src/rules/framing';
import { TEXELS_PER_METRE, type Silhouette } from '../src/assets/art';
import { defaultRules } from '../src/rules/defaults';

const DT = 1 / 60, R = defaultRules.player, RATE = FRAMING.airFeet.rate;
/** a held jump's feet, tick by tick, from a floor at 0 until they are back on it */
function arc(): number[] {
  const out = [0];
  let y = 0, vy = R.jumpVelocity;
  do { vy -= R.gravity * DT; y = Math.max(0, y + vy * DT); out.push(y); } while (y > 0);
  return out;
}

test('belowAnchor: the most any frame of the clip reaches below its anchor in that row, scaled; never below 0', () => {
  const fb = (b: number) => ({ l: 1, r: 1, t: 10, b });
  const sil = { frames: { walk: [[fb(3), fb(5), null, fb(-2)], [fb(-4)]] } } as unknown as Silhouette;
  assert.equal(belowAnchor(sil, 'walk', 0, 2), (5 * 2) / TEXELS_PER_METRE);
  assert.equal(belowAnchor(sil, 'walk', 1, 2), 0, 'a row whose frames reach no lower than the anchor lifts nothing');
  assert.equal(belowAnchor(sil, 'idle', 0, 2), 0, 'a clip that is not measured lifts nothing');
  assert.equal(belowAnchor(undefined, 'walk', 0, 2), 0);
});

test('airLift on flat ground: 0 standing; the lowest drawn row reaches the feet once they are that high; back to 0 on the tick the feet land', () => {
  const below = 0.33, feet = arc();
  let lift = 0, prev = NaN;
  for (let k = 0; k < feet.length; k++) {
    lift = airLift(lift, prev, feet[k], 0, below, DT);
    prev = feet[k];
    assert.ok(lift >= 0 && lift <= below + 1e-12, `tick ${k}: the lift ${lift} lies in [0, the reach]`);
    assert.ok(lift <= feet[k] + 1e-12, `tick ${k}: no higher than the feet over the ground (never floats on the ground)`);
    if (feet[k] >= below) assert.ok(Math.abs(lift - below) < 1e-12, `tick ${k}: the lowest row at the feet`);
  }
  assert.equal(feet[feet.length - 1], 0);
  assert.equal(lift, 0, 'landed: no lift left to ease (no sinking after the landing)');
});

test('airLift: no tick moves the drawn bottom by more than the feet move plus the rate (no snap), on flat ground and onto a top', () => {
  const below = 0.57, feet = arc();
  // the support under the feet: the floor until the axis crosses the edge of a top 1.2 m up, at the tick the feet are
  // falling past 1.3 m; then the top
  const cross = feet.findIndex((y, k) => k > 10 && y < 1.3);
  let lift = 0, prev = NaN, prevBottom = NaN;
  for (let k = 0; k < feet.length && !(k > cross && feet[k] <= 1.2); k++) {
    const ground = k >= cross ? 1.2 : 0, y = Math.max(feet[k], ground);
    lift = airLift(lift, prev, y, ground, below, DT);
    const bottom = y - below + lift;
    if (prevBottom === prevBottom) assert.ok(Math.abs(bottom - prevBottom) <= Math.abs(y - prev) * 2 + RATE * DT + 1e-9, `tick ${k}: the bottom moved ${(bottom - prevBottom).toFixed(3)} m`);
    prev = y; prevBottom = bottom;
  }
});

test('airLift: no support under the feet lifts the whole reach; the water surface counts as the ground (a swimmer is not lifted)', () => {
  assert.equal(airLift(0, NaN, 5, -Infinity, 0.4, DT), 0.4);
  assert.equal(airLift(0, NaN, -0.25, -0.25, 0.4, DT), 0, 'feet at the support (a surface the body rests on): no lift');
  assert.ok(Math.abs(airLift(0.4, 1, 0.9, 0.7, 0.4, DT) - 0.2) < 1e-12, 'eases toward the feet over the support, here as fast as the feet moved plus the rate');
});

test('AirLifts: a slot keeps its own lift; a slot born again starts over', () => {
  const L = new AirLifts();
  assert.equal(L.step(3, true, 2, 0, 0.3, DT), 0.3);
  assert.ok(L.step(3, false, 2, 1.95, 0.3, DT) < 0.3, 'eases from its own last lift');
  assert.equal(L.step(3, true, 0, 0, 0.3, DT), 0, 'born again: starts from its own height');
  assert.equal(L.last(70), 0, 'a slot never drawn has no lift');
});

test('drawnRise: with the lift at the reach times it, the lowest drawn row is on the feet at every camera elevation (the card shader\'s CPU twin, render/framing.ts cardPoint)', () => {
  const a = [3, 1.75, -2], reach = 0.59;
  for (const deg of [0, 5, 11, 25, 40, 55, 70, 85]) for (const dist of [1.5, 4, 9]) for (const lean of [true, false]) {
    const el = (deg * Math.PI) / 180, eye = [a[0] - dist * Math.cos(el) * 0.6, a[1] + dist * Math.sin(el), a[2] - dist * Math.cos(el) * 0.8];
    const lift = reach * drawnRise(a[0] - eye[0], a[1] - eye[1], a[2] - eye[2], lean ? LEAN_FROM : 0);
    const low = cardPoint({ eye, yaw: 0.3, viewPitch: el }, a, 0, -reach, lift, lean);
    assert.ok(Math.abs(low[1] - a[1]) < 1e-9, `${deg}° from ${dist} m, lean ${lean}: the lowest row ${(low[1] - a[1]).toFixed(4)} m from the feet`);
  }
  assert.ok(drawnRise(0, -3, 0.1, LEAN_FROM) < drawnRise(0, -3, 0.1, 0), 'looking steeply down, the lean shortens the drawn rows');
});

test('enemyLift: a hovering or falling enemy gets the lift, a walker on the ground none (its support not even asked), a reused slot starts over', () => {
  const L = new AirLifts(), dt = DT;
  let asked = 0;
  const support = (g: number) => () => { asked++; return g; };
  assert.equal(enemyLift(L, 0, 0, 1.2, true, 1.2, support(0), () => 0.3, dt), 0.3, 'hovering 1.2 m over the ground: the lowest row at its hover height');
  assert.equal(enemyLift(L, 1, -4, 0, true, 0.1, support(0), () => 0.3, dt), 0.1, 'falling, 0.1 m over the ground: lifted by its height over it');
  asked = 0;
  assert.equal(enemyLift(L, 2, 0, 0, false, 0, support(0), () => 0.3, dt), 0, 'a walker on the ground: today\'s anchoring');
  assert.equal(asked, 0, 'a walker on the ground asks no support');
  assert.equal(enemyLift(L, 0, 0, 0, true, 0, support(0), () => 0.3, dt), 0, 'slot 0 reused by a walker: no lift carried over');
});

test('smoothLift (task TW3): never over the reach or the room left, 0 on the ground, and off an edge the drawn bottom never goes up', () => {
  const F = { span: 1.5, share: 0.5 }, below = 0.57, feet = arc();
  let lift = 0, prev = NaN;
  for (const y of feet) { lift = smoothLift(lift, prev, y, 0, below, DT, F); prev = y; assert.ok(lift >= 0 && lift <= below + 1e-12 && lift <= y + 1e-12); }
  assert.equal(lift, 0, 'landed: no lift left to ease');
  for (const dt of [1 / 30, 1 / 60, 1 / 120]) {
    // off a 1.45 m edge: the support drops away at once under feet that have barely fallen
    let y = 1.45, v = 0, l = 0, p = y, bottom = y;
    while (y > 0) {
      v += R.gravity * dt; y = Math.max(0, y - v * dt);
      l = smoothLift(l, p, y, 0, below, dt, F); p = y;
      assert.ok(y + l <= bottom + 1e-9, `the drawn bottom went from ${bottom} to ${y + l}`);
      bottom = y + l;
    }
  }
  assert.ok(smoothLift(0, NaN, 5, 0, below, DT, F, 0, 0.1) <= 0.1, 'the room under the crosshair holds it');
});
