// The 3D generator's core (src/world/gen; docs/WORLDGEN3D.md Q1, Q3, Q6, Q12.1, Q16, Q19; task G1a): `build` and `emit`
// on an authored map. The same map gives the same model byte for byte, with poisoned maths too (Q19.7); the model keeps
// the contract (outward winding, chunks of at most 64 m, welded positions, roles from the union); navInput holds no face
// inside a solid or under a liquid; the backstops refuse what the bands and the rungs forbid, with typed failures.
import test from 'node:test';
import assert from 'node:assert/strict';
import './setup/physics';
import { generateAuthored, GenError, WORLD_VERSION } from '../src/world/gen';
import { gameplayHash } from '../src/world/hash';
import { RANGE_SLICE, RANGE3D } from '../src/rules/maps/range';
import { defaultRules } from '../src/rules/defaults';
import { isMaterialRole } from '../src/rules/materialroles';
import { isAdapterModel } from '../src/world/adapter';
import { MODEL_VERSION, SURFACE_CHUNK, type WorldModel } from '../src/world/model';
import { PhysicsWorld } from '../src/physics/world';
import type { AuthoredMap, SpaceIR } from '../src/world/ir';

const gen = (m: AuthoredMap = RANGE_SLICE) => generateAuthored(m, defaultRules).model;
const c = (m: number) => Math.round(m * 20);
/** the slice with its IR changed */
const variant = (f: (ir: SpaceIR) => void): AuthoredMap => { const m = structuredClone(RANGE_SLICE); f(m.ir); return m; };
const failures = (m: AuthoredMap) => { try { gen(m); return []; } catch (e) { assert.ok(e instanceof GenError, String(e)); return e.failures; } };

test('worldgen: the same map gives the same model, and it survives structuredClone', () => {
  const a = gen(), b = gen();
  assert.deepEqual(a, b);
  assert.deepEqual(structuredClone(a), a);
  assert.equal(a.meta.version, WORLD_VERSION);
  assert.equal(a.meta.source, 'authored:range-slice');
  assert.ok(!isAdapterModel(a), 'a generated model is not the tile adapter\'s');
  assert.ok(MODEL_VERSION >= 3);
});

test('worldgen: poisoned maths (Q19.7): no sin, cos, pow, random, clock, localeCompare or Intl', () => {
  // the full range too: its terrain patch and every kit piece
  const want = gameplayHash(gen()), wantFull = gameplayHash(gen(RANGE3D));
  const M = Math as unknown as Record<string, unknown>, saved: [object, string, unknown][] = [];
  const poison = (o: object, k: string) => { saved.push([o, k, (o as Record<string, unknown>)[k]]); Object.defineProperty(o, k, { value: () => { throw new Error(`poisoned: ${k}`); }, configurable: true, writable: true }); };
  for (const k of ['sin', 'cos', 'pow', 'random', 'exp', 'log', 'atan2', 'tan', 'hypot']) poison(M, k);
  poison(Date, 'now'); poison(performance, 'now'); poison(String.prototype, 'localeCompare');
  const intl = globalThis.Intl;
  Object.defineProperty(globalThis, 'Intl', { get: () => { throw new Error('poisoned: Intl'); }, configurable: true });
  let got = '', gotFull = '';
  try { got = gameplayHash(gen(variant(() => {}))); gotFull = gameplayHash(gen(structuredClone(RANGE3D))); }
  finally {
    for (const [o, k, v] of saved.reverse()) Object.defineProperty(o, k, { value: v, configurable: true, writable: true });
    Object.defineProperty(globalThis, 'Intl', { value: intl, configurable: true, writable: true });
  }
  assert.equal(got, want);
  assert.equal(gotFull, wantFull);
});

/** inside a trimesh collider that is a closed convex solid wound outward (a ramp's wedge): behind every face. A Rapier
 *  trimesh is a surface, so the physics overlap cannot see its inside */
function inWedge(M: WorldModel, x: number, y: number, z: number): boolean {
  return M.colliders.some((col) => {
    if (col.shape !== 'trimesh') return false;
    const p = col.positions, I = col.indices;
    for (let t = 0; t < I.length; t += 3) {
      const a = I[t] * 3, b = I[t + 1] * 3, d = I[t + 2] * 3;
      const ux = p[b] - p[a], uy = p[b + 1] - p[a + 1], uz = p[b + 2] - p[a + 2], vx = p[d] - p[a], vy = p[d + 1] - p[a + 1], vz = p[d + 2] - p[a + 2];
      const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
      if ((x - p[a]) * nx + (y - p[a + 1]) * ny + (z - p[a + 2]) * nz > 1e-7) return false;
    }
    return true;
  });
}

test('worldgen: render chunks are welded, at most 64 m on a side, of one role, wound outward', () => {
  const M = gen();
  const P = PhysicsWorld.build(M);
  try {
    let faces = 0;
    for (const ch of M.surfaces) {
      assert.ok(ch.material === 'liquid' ? ch.liquid === 'water' : isMaterialRole(ch.role!), 'a role or a liquid');
      const seen = new Set<string>();
      let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
      for (let v = 0; v < ch.positions.length; v += 3) {
        const k = `${ch.positions[v]},${ch.positions[v + 1]},${ch.positions[v + 2]}`;
        assert.ok(!seen.has(k), 'welded'); seen.add(k);
        x0 = Math.min(x0, ch.positions[v]); x1 = Math.max(x1, ch.positions[v]); z0 = Math.min(z0, ch.positions[v + 2]); z1 = Math.max(z1, ch.positions[v + 2]);
      }
      assert.ok(x1 - x0 <= SURFACE_CHUNK + 1e-6 && z1 - z0 <= SURFACE_CHUNK + 1e-6, `chunk ${ch.cx},${ch.cz} is ${x1 - x0} × ${z1 - z0} m`);
      // outward (ROADMAP F104): 1 cm behind each face is solid (or the liquid under its surface)
      const p = ch.positions, I = ch.indices;
      for (let t = 0; t < I.length; t += 3) {
        const a = I[t] * 3, b = I[t + 1] * 3, d = I[t + 2] * 3;
        const ux = p[b] - p[a], uy = p[b + 1] - p[a + 1], uz = p[b + 2] - p[a + 2], vx = p[d] - p[a], vy = p[d + 1] - p[a + 1], vz = p[d + 2] - p[a + 2];
        let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
        const L = Math.sqrt(nx * nx + ny * ny + nz * nz); nx /= L; ny /= L; nz /= L;
        const x = (p[a] + p[b] + p[d]) / 3 - nx * 0.01, y = (p[a + 1] + p[b + 1] + p[d + 1]) / 3 - ny * 0.01, z = (p[a + 2] + p[b + 2] + p[d + 2]) / 3 - nz * 0.01;
        const behind = ch.material === 'liquid' ? P.liquidAt(x, y, z) !== 0 : P.bodyOverlap(x, y - 1e-3, y + 1e-3, z, 1e-3) > 0 || inWedge(M, x, y, z);
        assert.ok(behind, `${ch.role ?? ch.liquid} face at (${x.toFixed(2)}, ${y.toFixed(2)}, ${z.toFixed(2)}) has air behind it`);
        faces++;
      }
    }
    assert.ok(faces > 100);
  } finally { P.dispose(); }
});

// A zero-area render face has no normal: 0/0 is NaN, and x64 V8 makes it -NaN, which Rapier's Cylinder refuses with a
// wasm panic (`unreachable`) where arm64's +NaN passes. The outward test above crashed on the x64 CI runner only.
test('worldgen: render chunks hold no zero-area face (a ramp side whose end meets its base is one triangle)', () => {
  for (const M of [gen(), gen(RANGE3D)]) {
    for (const ch of M.surfaces) {
      const p = ch.positions, I = ch.indices;
      for (let t = 0; t < I.length; t += 3) {
        const a = I[t] * 3, b = I[t + 1] * 3, d = I[t + 2] * 3;
        const ux = p[b] - p[a], uy = p[b + 1] - p[a + 1], uz = p[b + 2] - p[a + 2], vx = p[d] - p[a], vy = p[d + 1] - p[a + 1], vz = p[d + 2] - p[a + 2];
        const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
        assert.ok(nx * nx + ny * ny + nz * nz > 0, `${M.meta.id} ${ch.role ?? ch.liquid} chunk ${ch.cx},${ch.cz} triangle ${t / 3} at (${p[a]}, ${p[a + 1]}, ${p[a + 2]}) has no area`);
      }
    }
  }
});

test('worldgen: walkable faces stand on solid ground, never inside a solid and never under a liquid (D10-3)', () => {
  const M = gen(), N = M.navInput, P = PhysicsWorld.build(M);
  try {
    assert.equal(N.areas.length, N.indices.length / 3);
    for (let t = 0; t < N.indices.length; t += 3) {
      const a = N.indices[t] * 3, b = N.indices[t + 1] * 3, d = N.indices[t + 2] * 3, q = N.positions;
      const x = (q[a] + q[b] + q[d]) / 3, y = (q[a + 1] + q[b + 1] + q[d + 1]) / 3, z = (q[a + 2] + q[b + 2] + q[d + 2]) / 3;
      assert.equal(P.bodyOverlap(x, y + 0.05, y + 0.5, z, 0.01), 0, `a walkable face inside a solid at (${x}, ${y}, ${z})`);
      for (const v of M.volumes) if (v.kind === 'liquid') assert.ok(!(x > v.box.min[0] && x < v.box.max[0] && z > v.box.min[2] && z < v.box.max[2] && y < v.level!), 'under a liquid');
    }
  } finally { P.dispose(); }
});

test('worldgen: the backstops refuse a dead-band step, a threshold gap, a steep flight and overlapping spaces', () => {
  assert.deepEqual(failures(RANGE_SLICE), []);
  // a block's (or a raised space's) top in the dead band fails at build; a sunken floor that deep beside the field
  // fails the emit band check
  const lip = failures(variant((ir) => { ir.blocks.push({ id: 'lip', space: 'field', rect: { x0: c(-40), z0: c(30), x1: c(-36), z1: c(34) }, top: c(0.65), surface: 'ground', side: 'cliff', walk: true }); }));
  assert.ok(lip.some((f) => f.stage === 'build' && f.gate === 'top' && /dead band/.test(f.detail)), JSON.stringify(lip));
  const step = failures(variant((ir) => { ir.spaces.push({ id: 'ledge', role: 'vantage', tags: [], rect: { x0: c(-40), z0: c(30), x1: c(-36), z1: c(34) }, floor: c(-0.65), ceiling: null, medium: 'air', surface: 'ground' }); }));
  assert.ok(step.some((f) => f.stage === 'emit' && f.gate === 'band'), JSON.stringify(step));
  const raised = failures(variant((ir) => { ir.spaces.push({ id: 'ledge', role: 'vantage', tags: [], rect: { x0: c(-40), z0: c(30), x1: c(-36), z1: c(34) }, floor: c(0.65), ceiling: null, medium: 'air', surface: 'ground' }); }));
  assert.ok(raised.some((f) => f.stage === 'build' && f.gate === 'top'), JSON.stringify(raised));
  const gap = failures(variant((ir) => { ir.pieces.push({ id: 'r-a', archetype: 'rock', space: 'field', at: [c(-40), c(-30)], turn: 0 }, { id: 'r-b', archetype: 'rock', space: 'field', at: [c(-40 + 2 + 1.3), c(-30)], turn: 0 }); }));
  assert.ok(gap.some((f) => f.gate === 'gap' && /large/.test(f.detail)), JSON.stringify(gap));
  const steep = failures(variant((ir) => { ir.links[0].rect = { x0: c(-28), z0: c(-4), x1: c(-26), z1: c(-2) }; }));
  assert.ok(steep.some((f) => f.gate === 'grade'), JSON.stringify(steep));
  // ROADMAP F74's trap (a step under a deck's corner that cuts a body's lift) cannot be built: over a 0.45 m step under
  // a 2.00 m ceiling the clearance is 1.55 m, inside Large's heights (Q5a's point-wise clearance)
  const f74 = failures(variant((ir) => {
    ir.spaces.push({ id: 'den', role: 'hidden', tags: [], rect: { x0: c(-44), z0: c(-36), x1: c(-38), z1: c(-30) }, floor: 0, ceiling: c(2), medium: 'air', surface: 'floor', enclosure: { walls: ['n', 'e', 'w'], thick: c(0.4), wall: 'wall', roof: 'roof' } });
    ir.spaces.push({ id: 'den-step', role: 'hidden', tags: [], rect: { x0: c(-42), z0: c(-34), x1: c(-40), z1: c(-32) }, floor: c(0.45), ceiling: null, medium: 'air', surface: 'floor' });
  }));
  assert.ok(f74.some((f) => f.gate === 'clearance' && /den-step/.test(f.where) && /large/.test(f.detail)), JSON.stringify(f74));
  const overlap = failures(variant((ir) => { ir.spaces.push({ id: 'shelf', role: 'vantage', tags: [], rect: { x0: c(-20), z0: c(-10), x1: c(-10), z1: c(0) }, floor: c(2), ceiling: null, medium: 'air', surface: 'ground' }); }));
  assert.ok(overlap.some((f) => f.gate === 'overlap'), JSON.stringify(overlap));
});
