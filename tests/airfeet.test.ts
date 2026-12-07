// Where a card is drawn in the air (task JL, render/airfeet.ts; the owner, 2026-12-07: "Use the air-feet variant.
// Prioritize accurate alignment between the sprite, physical body, jump trajectory, and landing surface. Ensure that
// takeoff and landing transitions do not introduce noticeable snapping, floating, sinking, or artificial movement").
// Probes of the rule over a jump's own frames; the rate is FRAMING.airFeet's, not pinned here.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { AirLifts, airLift, belowAnchor } from '../src/render/airfeet';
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
