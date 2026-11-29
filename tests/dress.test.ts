// The dressing interface (src/world/gen/dress.ts; docs/WORLDGEN3D.md Q17.4, Q17.5, Q17.7, Q19.7; owner, G1a answer 4):
// plain data beside the model, on its own stream, never in gameplayHash; every instance keeps its keep-outs.
import test from 'node:test';
import assert from 'node:assert/strict';
import { generateAuthored } from '../src/world/gen';
import { dress, dressingFaults } from '../src/world/gen/dress';
import { gameplayHash } from '../src/world/hash';
import { RANGE3D } from '../src/rules/maps/range';
import { defaultRules } from '../src/rules/defaults';
import { envelope } from '../src/rules/envelope';

const E = envelope(defaultRules);

test('dress: deterministic, legal, and outside gameplayHash (Q17.7, Q19.7 stream isolation)', () => {
  const M = generateAuthored(RANGE3D, defaultRules).model, h = gameplayHash(M);
  const a = dress(M, RANGE3D, E), b = dress(M, RANGE3D, E);
  assert.deepEqual(a, b);
  assert.ok(a.instances.length > 100 && a.backdrop.length === 48);
  assert.deepEqual(dressingFaults(a, M, E), []);
  // extra draws on the dress stream move the dressing, never the map
  const c = dress(M, RANGE3D, E, 0, 7);
  assert.notDeepEqual(c.instances, a.instances);
  assert.equal(gameplayHash(M), h);
  assert.equal(gameplayHash(generateAuthored(RANGE3D, defaultRules).model), h);
});

test('dress: the keep-outs refuse tall dressing in reach and anything on a station', () => {
  const M = generateAuthored(RANGE3D, defaultRules).model;
  assert.ok(E.dressing > 0.23 && E.dressing < 0.24, `the limit: ${E.dressing}`);
  const tall = { instances: [{ archetype: 'reeds', position: [10, 0, -30] as [number, number, number], yaw: 0, height: 0.3 }], backdrop: [], emitters: [] };
  assert.match(dressingFaults(tall, M, E)[0], /0.30 m tall/);
  const st = M.markers.find((m) => m.name === 'firing-field')!.position;
  const onStation = { instances: [{ archetype: 'flowers', position: [st[0], st[1], st[2]] as [number, number, number], yaw: 0, height: 0.1 }], backdrop: [], emitters: [] };
  assert.match(dressingFaults(onStation, M, E)[0], /keep-out/);
  const nearEdge = { instances: [], backdrop: [{ archetype: 'backdrop-tree', position: [M.bounds.max[0] + 5, 0, 0] as [number, number, number], yaw: 0, height: 9 }], emitters: [] };
  assert.equal(dressingFaults(nearEdge, M, E).length, 1, 'a backdrop tree 5 m past the edge is inside the 9.30 m keep-out');
});
