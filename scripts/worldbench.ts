// The generator's physics measurements (task G1a; docs/WORLDGEN3D.md "Numbers that G1 measures", Q3, Q3(d), Q15.2(b),
// Q20; the owner's review of 2026-11-24: controller cost on the generated terrain before the 80,000-triangle cap is
// accepted). Measurements, not gates; the results are recorded in docs/tasks/G1a.md.
//   controller  the game's resolver (PhysicsWorld.moveCharacter, the partner's controller) per body-tick, 6 bodies (a body
//               of every size class and a giant at the cap) walking circles for 1200 ticks with gravity, on: one flat
//               floor box; generated terrain (the kit's terrain patch) of 8,192, 32,768 and 80,000 triangles; the range
//               as generated (boxes and trimeshes: the hybrid of Q3) and the range with every box merged into trimesh
//   queries     a downward support ray and a body sweep per call on the same worlds
//   proxies     Rapier's own costs for one obstacle as a box, a cylinder and a convex hull (rocks, Q15.2b), and a ramp
//               wedge as a trimesh and as a convex hull (Q3d): a ray and a shape cast per call
// usage: npx tsx scripts/worldbench.ts
import '../tests/setup/physics';
import { PhysicsWorld } from '../src/physics/world';
import { rapier, rapierMemoryBytes } from '../src/physics/rapier';
import { defaultRules } from '../src/rules/defaults';
import { generateAuthored } from '../src/world/gen';
import { RANGE3D, RANGE_PHYSICAL } from '../src/rules/maps/range';
import { RayHit } from '../src/world/sight';
import type { AuthoredMap } from '../src/world/ir';
import type { WorldModel, Collider } from '../src/world/model';
import type { CharacterMove } from '../src/physics/controller';

const rules = { ...defaultRules, gen: { ...defaultRules.gen, budgets: { ...defaultRules.gen.budgets, plan: 256, trimeshTris: 1e6, renderTris: 1e7, colliders: 1e5, bytes: 1e9 } } };
const c = (m: number) => Math.round(m * 20);

/** a terrain-only map of n × n metres: rolling ground (at most about 17°), on the kit's terrain patch */
function terrainMap(n: number): AuthoredMap {
  const h: number[] = [];
  for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) {
    const edge = Math.min(i, j, n - i, n - j);
    h.push(edge < 2 ? 0 : Math.round(c(1.2 + Math.sin(i * 0.21) * Math.cos(j * 0.17) + 0.5 * Math.sin((i + j) * 0.09)) * Math.min(1, (edge - 1) / 6)));
  }
  const lo = Math.min(...h);
  const R = { x0: c(-n / 2), z0: c(-n / 2), x1: c(n / 2), z1: c(n / 2) };
  return {
    id: `terrain-${n}`, name: 'terrain', physical: RANGE_PHYSICAL, style: 'meadow', liquids: {},
    ir: {
      plan: R, portals: [], links: [], blocks: [], pieces: [], volumes: [], stations: [],
      spaces: [{ id: 'ground', role: 'combat', tags: [], rect: R, floor: lo, ceiling: null, medium: 'air', surface: 'ground', terrain: 't' }],
      terrain: [{ id: 't', rect: R, heights: h, surface: 'ground' }],
      markers: [{ kind: 'spawn', space: 'ground', at: [0, 0] }],
    },
  };
}

/** a model with every box collider merged into one trimesh per 64 m chunk (Q3's all-merged alternative) */
function merged(M: WorldModel): WorldModel {
  const chunks = new Map<string, { P: number[]; I: number[] }>(), out: Collider[] = [];
  for (const col of M.colliders) {
    if (col.shape !== 'box') { out.push(col); continue; }
    const k = `${Math.floor(col.centre[0] / 64)},${Math.floor(col.centre[2] / 64)}`;
    let ch = chunks.get(k); if (!ch) chunks.set(k, (ch = { P: [], I: [] }));
    const v0 = ch.P.length / 3;
    for (let q = 0; q < 8; q++) ch.P.push(col.centre[0] + (q & 1 ? 1 : -1) * col.half[0], col.centre[1] + (q & 2 ? 1 : -1) * col.half[1], col.centre[2] + (q & 4 ? 1 : -1) * col.half[2]);
    for (const f of [0, 2, 3, 0, 3, 1, 4, 5, 7, 4, 7, 6, 0, 1, 5, 0, 5, 4, 2, 6, 7, 2, 7, 3, 0, 4, 6, 0, 6, 2, 1, 3, 7, 1, 7, 5]) ch.I.push(v0 + f);
  }
  for (const ch of chunks.values()) out.push({ shape: 'trimesh', positions: Float32Array.from(ch.P), indices: Uint32Array.from(ch.I), material: 'stone', role: 'ground', blocksShots: true, blocksSight: true, foliage: false });
  return { ...M, colliders: out, meta: { ...M.meta, source: 'authored:merged' } };
}

const BODIES: [string, number, number][] = [['tiny', 0.3, 0.6], ['small', 0.4, 0.9], ['medium', 0.46, 1.2], ['large', 0.66, 1.7], ['xl', 0.88, 2.4], ['giant', 0.88, 3.57]];
const now = () => performance.now();

function controllerCost(M: WorldModel): { perBodyTick: number; queries: { ray: number; sweep: number } } {
  const P = PhysicsWorld.build(M), C = rules.physics.controller, dt = 1 / 60, ticks = 1200;
  try {
    const bodies = BODIES.map(([, r, h], i) => {
      const a = (i / BODIES.length) * 2 * Math.PI, x = 6 * Math.cos(a), z = 6 * Math.sin(a), y = P.bodySupportBelow(x, 40, z);
      return { io: { x, y, z, dx: 0, dy: 0, dz: 0, r, h, stepUp: 0.6, supported: true, onGround: true, ceiling: false, stepped: false } as CharacterMove, vy: 0, a };
    });
    // warm up, then time
    let t = 0;
    for (let k = 0; k < 120 + ticks; k++) {
      const t0 = now();
      for (const b of bodies) {
        b.a += 0.02;
        const io = b.io;
        io.dx = 4 * Math.cos(b.a + Math.PI / 2) * dt; io.dz = 4 * Math.sin(b.a + Math.PI / 2) * dt;
        b.vy = io.onGround ? 0 : b.vy - 30 * dt; io.dy = b.vy * dt; io.supported = io.onGround;
        P.moveCharacter(io, C);
      }
      if (k >= 120) t += now() - t0;
    }
    const H = new RayHit(), n = 20000;
    let tr = now();
    for (let k = 0; k < n; k++) P.bodySupportBelow(-30 + (k % 60), 30, -30 + ((k / 60) | 0) % 60);
    tr = (now() - tr) / n;
    let ts = now();
    for (let k = 0; k < n; k++) P.bodySweep(-30 + (k % 60), 1, -30 + ((k / 60) | 0) % 60, 1, 0, 0, 2, 0.46, 0.5, H);
    ts = (now() - ts) / n;
    return { perBodyTick: (t / ticks / bodies.length) * 1000, queries: { ray: tr * 1000, sweep: ts * 1000 } };
  } finally { P.dispose(); }
}

console.log('controller per body-tick (µs), 6 bodies × 1200 ticks; a support ray and a body sweep per call (µs)');
const flat = generateAuthored({ ...terrainMap(64), id: 'flat', ir: { ...terrainMap(64).ir, terrain: [], spaces: [{ id: 'ground', role: 'combat', tags: [], rect: { x0: c(-64), z0: c(-64), x1: c(64), z1: c(64) }, floor: 0, ceiling: null, medium: 'air', surface: 'ground' }], plan: { x0: c(-64), z0: c(-64), x1: c(64), z1: c(64) } } }, rules).model;
const rows: [string, WorldModel][] = [['one floor box', flat]];
for (const n of [64, 128, 200]) {
  const M = generateAuthored(terrainMap(n), rules).model;
  rows.push([`terrain ${n} × ${n} m`, M]);
  // the same terrain with Rapier's own f32 answers (no 64-bit meshes: an adapter-labelled model), F70's share
  if (n === 128) rows.push([`  same, f32 (no F70)`, { ...M, meta: { ...M.meta, source: 'arena:bench' } }]);
}
const range = generateAuthored(RANGE3D, defaultRules).model;
rows.push(['the range (hybrid)', range], ['the range, boxes merged', merged(range)]);
for (const [name, M] of rows) {
  const tris = M.colliders.reduce((a, col) => a + (col.shape === 'trimesh' ? col.indices.length / 3 : 0), 0);
  const m0 = rapierMemoryBytes(), b0 = now(), Pb = PhysicsWorld.build(M), buildMs = now() - b0, mem = rapierMemoryBytes() - m0; Pb.dispose();
  const r = controllerCost(M);
  console.log(`${name.padEnd(26)} ${String(M.colliders.length).padStart(5)} colliders ${String(tris).padStart(7)} trimesh triangles   controller ${r.perBodyTick.toFixed(1).padStart(6)}   ray ${r.queries.ray.toFixed(2)}   sweep ${r.queries.sweep.toFixed(2)}   build ${buildMs.toFixed(1)} ms   wasm +${(mem / 1048576).toFixed(1)} MB`);
}

// proxies: Rapier's own costs per call
const R = rapier();
function shapeCost(make: (W: InstanceType<typeof R.World>) => void): { ray: number; cast: number } {
  const W = new R.World({ x: 0, y: 0, z: 0 });
  try {
    make(W); W.step();
    const ray = new R.Ray({ x: 0, y: 0, z: 0 }, { x: 1, y: 0, z: 0 }), ball = new R.Ball(0.4), n = 50000;
    let t = now();
    for (let k = 0; k < n; k++) { ray.origin = { x: -3, y: 0.2 + (k % 10) * 0.12, z: -0.6 + (k % 7) * 0.2 }; W.castRay(ray, 6, true); }
    const tr = (now() - t) / n;
    t = now();
    for (let k = 0; k < n; k++) W.castShape({ x: -3, y: 0.5 + (k % 10) * 0.1, z: -0.6 + (k % 7) * 0.2 }, { x: 0, y: 0, z: 0, w: 1 }, { x: 1, y: 0, z: 0 }, ball, 0.01, 6, false);
    return { ray: tr * 1000, cast: ((now() - t) / n) * 1000 };
  } finally { W.free(); }
}
const hull = (pts: number[]) => Float32Array.from(pts);
const rockPts: number[] = []; for (let k = 0; k < 16; k++) { const a = (k / 8) * Math.PI; rockPts.push(Math.cos(a) * 0.8, k < 8 ? 0 : 1.45, Math.sin(a) * 0.6); }
const wedge = [-1, 0, -2, 1, 0, -2, -1, 0, 2, 1, 0, 2, -1, 2, -2, 1, 2, -2];
const wedgeIdx = [0, 2, 3, 0, 3, 1, 0, 1, 5, 0, 5, 4, 2, 4, 5, 2, 5, 3, 0, 4, 2, 1, 3, 5];
console.log('proxies (µs per call: a ray, a ball cast)');
for (const [name, make] of [
  ['rock as a box', (W: InstanceType<typeof R.World>) => W.createCollider(R.ColliderDesc.cuboid(0.8, 0.725, 0.6).setTranslation(0, 0.725, 0))],
  ['rock as a cylinder', (W: InstanceType<typeof R.World>) => W.createCollider(R.ColliderDesc.cylinder(0.725, 0.7).setTranslation(0, 0.725, 0))],
  ['rock as a hull (16 points)', (W: InstanceType<typeof R.World>) => W.createCollider(R.ColliderDesc.convexHull(hull(rockPts))!)],
  ['ramp as a trimesh', (W: InstanceType<typeof R.World>) => W.createCollider(R.ColliderDesc.trimesh(Float32Array.from(wedge), Uint32Array.from(wedgeIdx)))],
  ['ramp as a hull', (W: InstanceType<typeof R.World>) => W.createCollider(R.ColliderDesc.convexHull(Float32Array.from(wedge))!)],
] as [string, (W: InstanceType<typeof R.World>) => void][]) {
  const r = shapeCost(make);
  console.log(`${name.padEnd(28)} ray ${r.ray.toFixed(3)}   cast ${r.cast.toFixed(3)}`);
}
