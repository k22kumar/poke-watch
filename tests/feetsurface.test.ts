// Feet on the surface (task TW1-R, D55; render/airfeet.ts edgeLift). The owner (2026-12-17): "The feet should appear
// to rest on the supporting surface rather than clip through it or hang down its side when the Pokémon is standing fully
// on top of it." The pass marks, checked on the geometry the card shader draws (render/framing.ts cardPoint, its CPU
// twin): on open ground nothing changes; on a top, no drawn row lies below the top's front edge as the camera sees it;
// a lift never raises the lowest row past the feet. The tolerance and overhang here are the test's own, not the
// shipped FRAMING values (a probe of the rule, not a pin of its numbers).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { edgeLift } from '../src/render/airfeet';
import { cardPoint } from '../src/render/framing';

const E = { tol: 0.03, halvings: 12, overhang: 0 };
/** the camera at `deg` degrees above the anchor's level, `dist` m from it, south of it (−z), looking north (yaw 0) */
const viewOf = (a: number[], deg: number, dist: number) => {
  const el = (deg * Math.PI) / 180;
  return { eye: [a[0], a[1] + dist * Math.sin(el), a[2] - dist * Math.cos(el)], yaw: 0, viewPitch: el };
};
/** where the ray from the eye through the card's lowest row (lifted by `lift`) crosses the height `level` */
function crossing(v: ReturnType<typeof viewOf>, a: number[], below: number, lift: number, level: number): [number, number] | null {
  const low = cardPoint(v, a, 0, -below, lift, true);
  if (!(low[1] < level)) return null;
  const t = (v.eye[1] - level) / (v.eye[1] - low[1]);
  return [v.eye[0] + t * (low[0] - v.eye[0]), v.eye[2] + t * (low[2] - v.eye[2])];
}

test('edgeLift on open ground: 0 at every camera elevation, distance and reach, one support asked', () => {
  const a = [2, 0, 3];
  for (const deg of [2, 10, 25, 45, 70]) for (const dist of [1.1, 3, 9]) for (const below of [0, 0.21, 0.59]) {
    let asked = 0;
    const lift = edgeLift(viewOf(a, deg, dist), a, below, true, () => { asked++; return 0; }, E);
    assert.equal(lift, 0, `${deg}° from ${dist} m, reach ${below}`);
    assert.ok(asked <= 1, `${deg}° from ${dist} m: ${asked} supports asked`);
  }
});

test('edgeLift on a top: no drawn row below the front edge as the camera sees it; never past the feet; 0 where the top reaches past the rows', () => {
  const a = [0, 1, 0];
  let lifted = 0;
  for (const d of [0.1, 0.22, 0.45, 1, 3]) {
    // a top 1 m up, from z −d (its front edge, toward the camera) to z +d; the ground at 0 elsewhere
    const support = (_x: number, z: number) => (Math.abs(z) <= d ? 1 : 0);
    for (const deg of [5, 12, 25, 40, 60]) for (const dist of [1.1, 2.5, 6]) for (const below of [0.21, 0.35, 0.59]) {
      const v = viewOf(a, deg, dist), lift = edgeLift(v, a, below, true, support, E);
      const low0 = cardPoint(v, a, 0, -below, 0, true);
      assert.ok(lift >= 0 && lift <= a[1] - low0[1] + 1e-9, `d ${d}, ${deg}°, ${dist} m, reach ${below}: the lift ${lift} lies in [0, up to the feet]`);
      const q = crossing(v, a, below, lift, a[1] - E.tol);
      if (q) assert.ok(q[1] >= -d - 0.01, `d ${d}, ${deg}°, ${dist} m, reach ${below}: the lowest row meets the top's level ${(-d - q[1]).toFixed(3)} m in front of its edge`);
      const q0 = crossing(v, a, below, 0, a[1] - E.tol);
      if (!q0 || q0[1] >= -d) assert.equal(lift, 0, `d ${d}, ${deg}°, ${dist} m, reach ${below}: the rows end on the top, no lift`);
      if (lift > 0) lifted++;
    }
  }
  assert.ok(lifted > 0, 'some poses need a lift (the probe ran)');
});

test('edgeLift: a step down under the tolerance is no edge; a small step down needs at most its own height; the overhang lowers the lift', () => {
  const a = [0, 1, 0], v = viewOf(a, 12, 2.5), below = 0.59;
  const step = (drop: number) => (_x: number, z: number) => (z >= -0.1 ? 1 : 1 - drop);
  assert.equal(edgeLift(v, a, below, true, step(0.02), E), 0, 'uneven ground 2 cm lower carries the rows');
  const small = edgeLift(v, a, below, true, step(0.1), E);
  assert.ok(small > 0 && small <= 0.1 + 1e-12, `a 0.1 m step down: lift ${small}`);
  const full = edgeLift(v, a, below, true, step(1), E), less = edgeLift(v, a, below, true, step(1), { ...E, overhang: 0.05 });
  assert.ok(full > 0 && Math.abs(full - less - 0.05) < 1e-9, `the overhang allowed lowers the lift by itself (${full} → ${less})`);
});

test('edgeLift: a body whose axis stands past the edge (perched) lifts its lowest row to the feet\'s level at the edge', () => {
  const a = [0, 1, 0], v = viewOf(a, 20, 3), below = 0.4;
  const support = (_x: number, z: number) => (z >= 0.05 ? 1 : 0); // the top begins 5 cm behind the axis
  const lift = edgeLift(v, a, below, true, support, E);
  const low0 = cardPoint(v, a, 0, -below, 0, true);
  assert.ok(lift > 0 && lift <= a[1] - low0[1] + 1e-9, `lift ${lift}`);
});

test('edgeLift: a card drawn above its feet by the stair smoothing (the sprite step) lifts nothing on level ground', () => {
  const feet = 0, flat = () => feet;
  for (const up of [0.02, 0.05, 0.1, 0.17, 0.3]) for (const below of [0.21, 0.4, 0.59]) for (const deg of [10, 15, 30]) {
    const a = [0, feet + up, 0];
    assert.equal(edgeLift(viewOf(a, deg, 2.5), a, below, true, flat, E, up), 0, `drawn ${up} m above the feet, reach ${below}, ${deg}°`);
  }
});
