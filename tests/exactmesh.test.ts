// ROADMAP F70 on generated maps (task G1a): the floor height, the height of what the controller meets and the capsule's
// fit test on a generated mesh are its triangles in 64-bit, as a box's are its f64 bounds; a tile adapter's meshes keep
// Rapier's f32 answers (docs/tasks/G1a.md D10-2), so no replay moves.
import test from 'node:test';
import assert from 'node:assert/strict';
import './setup/physics';
import { generateAuthored } from '../src/world/gen';
import { RANGE3D } from '../src/rules/maps/range';
import { defaultRules } from '../src/rules/defaults';
import { PhysicsWorld } from '../src/physics/world';
import { exactMesh, meshHeight, meshClear } from '../src/physics/exactmesh';

const M = generateAuthored(RANGE3D, defaultRules).model;

test('F70: the support on a generated slope is its triangle\'s height in 64-bit', () => {
  const P = PhysicsWorld.build(M);
  try {
    // the west deck's ramp (x −59.5..−54.5, z −26..−18, 0 → 2 m toward −z) and the hills (a 2 m mound)
    for (const [x, z] of [[-57, -22.3], [-56.1, -19.7], [-58.2, -25.1]]) {
      const want = 2 * (-18 - z) / 8;
      const got = P.bodySupportBelow(x, 3, z);
      assert.ok(Math.abs(got - want) < 1e-6, `ramp at (${x}, ${z}): ${got} against ${want}`);
      const tri = M.colliders.find((c) => c.shape === 'trimesh' && meshHeight(exactMesh(c.positions, c.indices), x, z, want, 3) === meshHeight(exactMesh(c.positions, c.indices), x, z, want, 3) && !Number.isNaN(meshHeight(exactMesh(c.positions, c.indices), x, z, want, 3)))!;
      assert.ok(tri, 'a mesh under the point');
      assert.equal(got, meshHeight(exactMesh((tri as { positions: Float32Array }).positions, (tri as { indices: Uint32Array }).indices), x, z, want, 3), 'exactly the triangle\'s f64 height');
    }
    const h = P.bodySupportBelow(-56.3, 5, 24.7);
    assert.ok(h > 1.5 && h < 2.01, `on the mound: ${h}`);
  } finally { P.dispose(); }
});

test('F70: the capsule\'s fit against a generated mesh is decided in 64-bit', () => {
  // the west deck's ramp wedge: the trimesh whose plan covers x −57
  const x = -57, z = -22, r = 0.3, half = 0.2;
  const ramp = M.colliders.find((c) => c.shape === 'trimesh' && c.positions.length === 72 && Array.from(c.positions).some((v, i) => i % 3 === 0 && v < -59));
  assert.ok(ramp && ramp.shape === 'trimesh', 'the ramp\'s wedge');
  if (!ramp || ramp.shape !== 'trimesh') return;
  const E = exactMesh(ramp.positions, ramp.indices), floor = meshHeight(E, x, z, 1, 3);
  assert.ok(Math.abs(floor - 1) < 1e-6, `the slope at z −22 is 1 m up: ${floor}`);
  // the slope rises 0.25 per metre: the core's bottom must stand r·√(1 + 0.25²) over it to keep r from the plane
  const need = r * Math.sqrt(1 + 0.25 * 0.25);
  assert.ok(meshClear(E, x, floor + need + half + 1e-3, z, r, half), 'clear 1 mm off the slope');
  assert.ok(!meshClear(E, x, floor + need + half - 1e-3, z, r, half), 'not clear 1 mm into it');
});

test('F70: a tile adapter\'s world keeps Rapier\'s answers on its meshes', async () => {
  const { fromArenaMap } = await import('../src/world/adapter');
  const { getArena } = await import('../src/world/arenas');
  const P = PhysicsWorld.build(fromArenaMap(getArena('range')));
  try { assert.equal((P as unknown as { exact: unknown[] }).exact.length, 0, 'no exact meshes on an adapter map'); }
  finally { P.dispose(); }
});
