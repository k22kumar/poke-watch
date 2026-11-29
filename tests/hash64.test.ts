// The 64-bit FNV-1a hash (src/core/hash64.ts) and the map fingerprint over it (src/world/hash.ts; docs/WORLDGEN3D.md
// Q19.4; owner, G1a answer 7): the published test vectors; the precision the bytes keep (a plain number as its f64
// pattern, so a box top one f64 ulp off is another map); what the fingerprint covers and what it leaves out.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Hash64, fnv1a64 } from '../src/core/hash64';
import { gameplayHash } from '../src/world/hash';
import { generateAuthored } from '../src/world/gen';
import { RANGE_SLICE } from '../src/rules/maps/range';
import { defaultRules } from '../src/rules/defaults';
import type { WorldModel } from '../src/world/model';

test('hash64: the FNV-1a 64 test vectors', () => {
  assert.equal(fnv1a64(''), 'cbf29ce484222325');
  assert.equal(fnv1a64('a'), 'af63dc4c8601ec8c');
  assert.equal(fnv1a64('foobar'), '85944171f73967e8');
  assert.equal(fnv1a64('é'), new Hash64().byte(0xc3).byte(0xa9).hex(), 'UTF-8 bytes');
});

test('hash64: numbers keep their precision; −0 is +0; non-finite is refused', () => {
  const f = (x: number) => new Hash64().f64(x).hex();
  assert.notEqual(f(1.45), f(1.4500000000000002), 'one f64 ulp apart');
  assert.notEqual(new Hash64().f64(1.45).hex(), new Hash64().f32(Math.fround(1.45)).hex(), 'f64 and f32 bytes differ');
  assert.equal(f(-0), f(0));
  assert.throws(() => f(Infinity)); assert.throws(() => f(NaN)); assert.throws(() => new Hash64().u32(-1));
});

const slice = () => generateAuthored(RANGE_SLICE, defaultRules).model;
const box = (M: WorldModel) => M.colliders.find((c) => c.shape === 'box' && Math.abs(c.centre[1] + c.half[1] - 1.45) < 1e-9)!;

test('gameplayHash: 16 hex digits, the same for the same map', () => {
  const h = gameplayHash(slice());
  assert.match(h, /^[0-9a-f]{16}$/);
  assert.equal(gameplayHash(slice()), h);
  assert.equal(gameplayHash(structuredClone(slice())), h, 'a cloned model');
});

test('gameplayHash: gameplay moves it, presentation does not (answer 7)', () => {
  const h = gameplayHash(slice());
  const moved = (f: (M: WorldModel) => void) => { const M = slice(); f(M); return gameplayHash(M); };
  // the precision gameplay reads: a box top one f64 ulp higher is another map
  assert.notEqual(moved((M) => { const b = box(M); if (b.shape === 'box') b.centre[1] = b.centre[1] + 2 ** -52 * 2; }), h, 'a box one ulp off');
  assert.notEqual(moved((M) => { M.markers.find((m) => m.name === 'target-1')!.name = 'target-9'; }), h, 'a target key');
  assert.notEqual(moved((M) => { M.bounds.max[0] += 1; }), h, 'the bounds');
  assert.notEqual(moved((M) => { M.colliders[0].material = 'wood'; }), h, 'a physical material');
  assert.notEqual(moved((M) => { M.spaces[0].tags = ['long-lane']; }), h, 'a space tag');
  assert.notEqual(moved((M) => { M.cells[0].floor[0] += 0.05; }), h, 'a surface cell');
  // display labels, render chunks and the seeds are not gameplay
  assert.equal(moved((M) => { M.meta.name = 'Another Name'; M.meta.source = 'elsewhere'; M.meta.seed = 99; M.meta.requestedSeed = 98; }), h, 'meta');
  assert.equal(moved((M) => { M.surfaces = M.surfaces.slice(1); }), h, 'render chunks');
  // spaces are hashed by id, whatever their order
  assert.equal(moved((M) => { M.spaces.reverse(); M.cells.reverse(); }), h, 'id-sorted arrays');
});
