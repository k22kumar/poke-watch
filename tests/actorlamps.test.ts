// I2b: the per-instance actor tint for local light (render/world3d/bake.ts ActorLamps; WORLDGEN3D Q18.9 as superseded by
// Q23): an actor near an emitter takes its light, an actor beyond its radius or behind a wall takes none.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { TopField } from '../src/render/world3d/topfield';
import { ActorLamps, type LampEmitter } from '../src/render/world3d/bake';

/** a flat 40 × 40 m field at height 0, with a 3 m wall along x = 5 from z = −20 to 20 */
function field(): TopField {
  const f = new TopField(0.5, -20, -20, 20, 20);
  for (let j = 0; j < f.nz; j++) for (let i = 0; i < f.nx; i++) {
    const x = f.x0 + (i + 0.5) * f.cell;
    (f.top as Float32Array)[j * f.nx + i] = x >= 5 && x < 6 ? 3 : 0;
  }
  return f;
}
const L: LampEmitter = { position: [0, 0.8, 0], colour: [1, 0.5, 0.25], radius: 8, intensity: 1.2 };

test('an actor by an emitter takes its light; beyond its radius or behind a wall, none', () => {
  const A = new ActorLamps(field(), [L]), o = new Float32Array(3);
  A.at(1, 0, o);
  assert.ok(o[0] > 0.3 && o[0] > o[1] && o[1] > o[2], `near ${[...o]}`);
  A.at(0, 9, o);
  assert.equal(o[0] + o[1] + o[2], 0);
  A.at(7, 0, o);
  assert.equal(o[0] + o[1] + o[2], 0, 'behind the wall');
  // it falls off with distance
  const a = new Float32Array(3), b = new Float32Array(3);
  A.at(1, 1, a); A.at(4, 1, b);
  assert.ok(a[0] > b[0] && b[0] > 0);
});

test('no emitters: no tint anywhere', () => {
  const A = new ActorLamps(field(), []), o = new Float32Array(3);
  A.at(0, 0, o);
  assert.equal(o[0] + o[1] + o[2], 0);
  assert.equal(A.lit, 0);
});
