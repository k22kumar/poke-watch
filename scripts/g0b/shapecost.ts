// SPIKE G0b (docs/tasks/G0b.md scope 6, "Collision cost"): what each candidate shape kind costs Rapier and the game.
//   one obstacle  Rapier's own cost per call for one rock as: an axis-aligned box, a yawed box, a hull of 8, 16 and 26
//                 points, the 16-point rock as a closed trimesh, and the rock as a compound of three hulls: a ray, a
//                 ball cast and an upright cylinder cast (the game's body sweep), each per call
//   fields        the rockfield (212 irregular rocks on 128 m) as hulls, closed trimeshes and bounding boxes through the
//                 game's PhysicsWorld: the controller per body-tick (6 bodies of every size class walking circles through
//                 the rocks for 1,200 ticks), a support ray and a body sweep per call, the build time and the wasm memory
// Measurements, not gates. usage: npx tsx scripts/g0b/shapecost.ts
import '../../tests/setup/physics';
import { PhysicsWorld } from '../../src/physics/world';
import { rapier, rapierMemoryBytes } from '../../src/physics/rapier';
import { defaultRules } from '../../src/rules/defaults';
import { generateAuthored } from '../../src/world/gen';
import { SHAPE_MAPS } from '../../src/rules/maps/shapeyard';
import { RayHit } from '../../src/world/sight';
import { convexHull } from '../../src/world/gen/hull';
import type { CharacterMove } from '../../src/physics/controller';

const now = () => performance.now();
const R = rapier();
type W = InstanceType<typeof R.World>;

function shapeCost(make: (w: W) => void): { ray: number; ball: number; cyl: number } {
  const w = new R.World({ x: 0, y: 0, z: 0 });
  try {
    make(w); w.step();
    const ray = new R.Ray({ x: 0, y: 0, z: 0 }, { x: 1, y: 0, z: 0 }), ball = new R.Ball(0.4), cyl = new R.Cylinder(0.5, 0.46), n = 50000;
    let t = now();
    for (let k = 0; k < n; k++) { ray.origin = { x: -3, y: 0.2 + (k % 10) * 0.12, z: -0.6 + (k % 7) * 0.2 }; w.castRay(ray, 6, true); }
    const tr = (now() - t) / n;
    t = now();
    for (let k = 0; k < n; k++) w.castShape({ x: -3, y: 0.5 + (k % 10) * 0.1, z: -0.6 + (k % 7) * 0.2 }, { x: 0, y: 0, z: 0, w: 1 }, { x: 1, y: 0, z: 0 }, ball, 0.01, 6, false);
    const tb = (now() - t) / n;
    t = now();
    for (let k = 0; k < n; k++) w.castShape({ x: -3, y: 0.55 + (k % 10) * 0.05, z: -0.6 + (k % 7) * 0.2 }, { x: 0, y: 0, z: 0, w: 1 }, { x: 1, y: 0, z: 0 }, cyl, 0.01, 6, false);
    return { ray: tr * 1000, ball: tb * 1000, cyl: ((now() - t) / n) * 1000 };
  } finally { w.free(); }
}

/** a rock of n points on three rings (m), as the yard's */
function rockPts(n: number): number[] {
  const p: number[] = [], rings = n === 8 ? [[4, 0], [4, 1.45]] : n === 16 ? [[7, 0], [5, 0.7], [4, 1.45]] : [[9, 0], [8, 0.7], [8, 1.2], [1, 1.45]];
  let k = 0;
  for (const [m, y] of rings) for (let i = 0; i < m; i++, k++) {
    const a = ((i + 0.3 * ((k * 7) % 5) / 5) / m) * 2 * Math.PI, s = y > 1 ? 0.6 : 1;
    p.push(Math.cos(a) * 0.8 * s, y, Math.sin(a) * 0.6 * s);
  }
  return p.slice(0, n * 3);
}
const tri = (pts: number[]) => {
  const L = pts.map((v) => Math.round(v * 20)), P: [number, number, number][] = [];
  for (let i = 0; i < L.length; i += 3) P.push([L[i], L[i + 1], L[i + 2]]);
  const H = convexHull(P);
  return { pos: Float32Array.from(H.pts.flat().map((v) => v / 20)), idx: Uint32Array.from(H.tris), n: H.pts.length, t: H.tris.length / 3 };
};

console.log('one obstacle: Rapier per call (µs): a ray, a ball cast (r 0.4), a cylinder cast (r 0.46, h 1.0)');
const rock16 = tri(rockPts(16));
const rows: [string, (w: W) => void][] = [
  ['box (axis-aligned)', (w) => w.createCollider(R.ColliderDesc.cuboid(0.8, 0.725, 0.6).setTranslation(0, 0.725, 0))],
  ['box, yawed 30°', (w) => w.createCollider(R.ColliderDesc.cuboid(0.8, 0.725, 0.6).setTranslation(0, 0.725, 0).setRotation({ x: 0, y: Math.sin(Math.PI / 12), z: 0, w: Math.cos(Math.PI / 12) }))],
  ['hull, 8 points', (w) => w.createCollider(R.ColliderDesc.convexHull(tri(rockPts(8)).pos)!)],
  [`hull, 16 points (${rock16.n} kept, ${rock16.t} tris)`, (w) => w.createCollider(R.ColliderDesc.convexHull(rock16.pos)!)],
  ['hull, 26 points', (w) => w.createCollider(R.ColliderDesc.convexHull(tri(rockPts(26)).pos)!)],
  ['the 16-point rock as a closed trimesh', (w) => w.createCollider(R.ColliderDesc.trimesh(rock16.pos, rock16.idx, R.TriMeshFlags.FIX_INTERNAL_EDGES))],
  ['three hulls (a compound rock)', (w) => {
    for (const dx of [-0.6, 0, 0.6]) { const q = tri(rockPts(16).map((v, i) => (i % 3 === 0 ? v * 0.5 + dx : i % 3 === 2 ? v * 0.8 : v))); w.createCollider(R.ColliderDesc.convexHull(q.pos)!); }
  }],
];
for (const [name, make] of rows) {
  const r = shapeCost(make);
  console.log(`  ${name.padEnd(40)} ray ${r.ray.toFixed(3)}   ball ${r.ball.toFixed(3)}   cylinder ${r.cyl.toFixed(3)}`);
}

const BODIES: [string, number, number][] = [['tiny', 0.3, 0.6], ['small', 0.4, 0.9], ['medium', 0.46, 1.2], ['large', 0.66, 1.7], ['xl', 0.88, 2.4], ['giant', 0.88, 3.57]];
function fieldCost(P: PhysicsWorld) {
  const C = defaultRules.physics.controller, dt = 1 / 60, ticks = 1200;
  const bodies = BODIES.map(([, r, h], i) => {
    const a = (i / BODIES.length) * 2 * Math.PI, x = 22 * Math.cos(a), z = 22 * Math.sin(a), y = P.bodySupportBelow(x, 40, z);
    return { io: { x, y, z, dx: 0, dy: 0, dz: 0, r, h, stepUp: 0.6, supported: true, onGround: true, ceiling: false, stepped: false } as CharacterMove, vy: 0, a, cut: 0 };
  });
  let t = 0;
  for (let k = 0; k < 120 + ticks; k++) {
    const t0 = now();
    for (const b of bodies) {
      b.a += 0.006;
      const io = b.io, wx = 4 * Math.cos(b.a + Math.PI / 2) * dt, wz = 4 * Math.sin(b.a + Math.PI / 2) * dt, x0 = io.x, z0 = io.z;
      io.dx = wx; io.dz = wz;
      b.vy = io.onGround ? 0 : b.vy - 30 * dt; io.dy = b.vy * dt; io.supported = io.onGround;
      P.moveCharacter(io, C);
      if (k >= 120 && Math.hypot(io.x - x0 - wx, io.z - z0 - wz) > 1e-4) b.cut++;
    }
    if (k >= 120) t += now() - t0;
  }
  const H = new RayHit(), n = 20000;
  let tr = now();
  for (let k = 0; k < n; k++) P.bodySupportBelow(-40 + (k % 80), 30, -40 + ((k / 80) | 0) % 80);
  tr = (now() - tr) / n;
  let ts = now();
  for (let k = 0; k < n; k++) P.bodySweep(-40 + (k % 80), 1, -40 + ((k / 80) | 0) % 80, 1, 0, 0, 3, 0.46, 0.5, H);
  ts = (now() - ts) / n;
  return { perBodyTick: (t / ticks / bodies.length) * 1000, ray: tr * 1000, sweep: ts * 1000, cut: bodies.reduce((a, b) => a + b.cut, 0) / (ticks * bodies.length) };
}

console.log('the rockfield through PhysicsWorld: controller per body-tick (µs, 6 bodies × 1,200 ticks), a support ray and a body sweep per call (µs)');
for (const id of ['rockfield-box', 'rockfield', 'rockfield-mesh']) {
  const M = generateAuthored(SHAPE_MAPS[id], defaultRules).model;
  const m0 = rapierMemoryBytes(), b0 = now(), P = PhysicsWorld.build(M), buildMs = now() - b0, mem = rapierMemoryBytes() - m0;
  try {
    const r = fieldCost(P);
    console.log(`  ${id.padEnd(16)} ${M.colliders.length} colliders   controller ${r.perBodyTick.toFixed(1).padStart(6)}   ray ${r.ray.toFixed(2)}   sweep ${r.sweep.toFixed(2)}   build ${buildMs.toFixed(1)} ms   wasm +${(mem / 1048576).toFixed(2)} MB   moves cut by contact ${(100 * r.cut).toFixed(1)} %`);
  } finally { P.dispose(); }
}
