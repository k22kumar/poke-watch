// SPIKE G0b (spike/g0b-shapes, never merged; docs/tasks/G0b.md scope 6): the shape yard and the rockfield.
//
// shapeyard  one of each candidate natural shape, built from convex parts (src/world/ir.ts IRShape), for the owner to walk,
//            jump, shoot and look at with a small and a large Pokémon (?mesh=shapeyard), and for the measurements:
//            a leaning rock, a rock cluster with uneven gaps, an arch, a tunnel, a den under a slab, a hollow, a curved
//            pool shore, a slope ladder of tilted faces, cover at in-between heights, and each plant kind
// rockfield  128 × 128 m with about 240 irregular rocks round a clear spawn, three ways: convex hulls (`rockfield`),
//            closed trimeshes (`rockfield-mesh`) and their bounding boxes (`rockfield-box`), for perf-sim at 500
//
// Every point is a whole lattice cell (0.05 m): the hulls are exact (src/world/gen/hull.ts). Jitter comes from an integer
// hash of the rock's index, never Math.random; rotation uses core/detmath and rounds to the lattice.
import type { AuthoredMap, IRMarker, IRShape, IRStation, Lat } from '../../world/ir';
import { datan2, dcos, dsin } from '../../core/detmath';

const c = (m: number): Lat => Math.round(m * 20);
const pt = (x: number, z: number): [Lat, Lat] => [c(x), c(z)];
const rect = (x0: number, z0: number, x1: number, z1: number) => ({ x0: c(x0), z0: c(z0), x1: c(x1), z1: c(z1) });
type P = [Lat, Lat, Lat];

const PHYSICAL: AuthoredMap['physical'] = {
  ground: 'grass', path: 'grass', soil: 'grass', rock: 'stone', cliff: 'stone', bed: 'stone',
  floor: 'stone', wall: 'stone', roof: 'stone', trim: 'wood',
  cover: 'stone', foliage: 'leaf', trunk: 'wood', endgrain: 'wood',
  objective: 'stone', hazard: 'stone',
};

/** an integer hash in [0, 1) (mulberry-style mixing in 32-bit integers) */
function h01(a: number, b: number): number {
  let x = Math.imul(a ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(b + 0x632be5ab, 0xc2b2ae35);
  x ^= x >>> 15; x = Math.imul(x, 0x2c1b3c6d); x ^= x >>> 12; x = Math.imul(x, 0x297a2d39); x ^= x >>> 15;
  return (x >>> 0) / 4294967296;
}

/** an irregular rock: rings of points (m), turned `yaw` rad, about (cx, cz), buried 5 cm at its base; `lean` shifts the
 *  top ring along +x (m). w and d are the base's full width and depth, h its top */
function rock(cx: number, cz: number, w: number, d: number, h: number, seed: number, yaw = 0, lean = 0): P[] {
  const out: P[] = [], cs = dcos(yaw), sn = dsin(yaw);
  const put = (x: number, y: number, z: number) => out.push([c(cx + x * cs - z * sn), c(y), c(cz + x * sn + z * cs)]);
  const ring = (n: number, rx: number, rz: number, y: number, shift: number, k: number, jit: number) => {
    for (let i = 0; i < n; i++) {
      const a = ((i + 0.5 * h01(seed, k * 31 + i)) / n) * 2 * Math.PI, r = 1 - jit * h01(seed, k * 97 + i);
      put(shift + rx * r * dcos(a), y * (1 - 0.12 * h01(seed, k * 53 + i)), rz * r * dsin(a));
    }
  };
  ring(7, w / 2, d / 2, -0.05, 0, 1, 0.18);
  ring(6, (w / 2) * 1.02, (d / 2) * 1.02, h * 0.45, lean * 0.45, 2, 0.15);
  ring(5, (w / 2) * 0.62, (d / 2) * 0.62, h, lean, 3, 0.3);
  out.push([c(cx + lean * cs), c(h), c(cz + lean * sn)]);
  return out;
}

/** a box as eight points (m): its plan rectangle and its bottom and top */
const boxPts = (x0: number, z0: number, x1: number, z1: number, y0: number, y1: number): P[] =>
  [[x0, z0], [x1, z0], [x1, z1], [x0, z1]].flatMap(([x, z]) => [[c(x), c(y0), c(z)], [c(x), c(y1), c(z)]] as P[]);

/** a slab ramp: a wedge from height 0 at z0 to `rise` at z1, w wide (m) */
const wedge = (x0: number, x1: number, z0: number, z1: number, rise: number): P[] =>
  [[c(x0), c(-0.05), c(z0)], [c(x1), c(-0.05), c(z0)], [c(x0), c(-0.05), c(z1)], [c(x1), c(-0.05), c(z1)], [c(x0), c(rise), c(z1)], [c(x1), c(rise), c(z1)]];

// ---- the yard's pieces --------------------------------------------------------------------------------------------

const SHAPES: IRShape[] = [];
const add = (id: string, parts: P[][], o: Partial<IRShape> = {}) => SHAPES.push({ id, space: 'field', kind: 'solid', role: 'rock', top: 'rock', parts, ...o });

// 1 a leaning rock (north-west): its top 1.6 m past its base, 2.6 m high; under the lean a shelter
add('leaning-rock', [rock(-22, -20, 1.8, 3.0, 2.6, 11, 0, 1.6)]);

// 2 a rock cluster with uneven gaps (north): five rocks on a line, the narrowest gaps about 0.9, 1.25, 1.45, 1.75, 2.1 m
{
  const spec: [number, number, number, number, number][] = [ // x, width, depth, height, yaw
    [-10.0, 2.2, 1.8, 1.6, 0.3], [-6.7, 1.6, 2.0, 2.2, -0.4], [-3.65, 2.0, 1.6, 1.2, 0.9], [-0.55, 1.8, 2.2, 2.4, 0.2], [3.0, 2.4, 1.8, 1.4, -0.7], [6.9, 2.0, 2.0, 1.9, 0.5],
  ];
  add('cluster', spec.map(([x, w, d, h, yaw], i) => rock(x, -24 + (i % 2 ? 0.4 : -0.3), w, d, h, 21 + i, yaw)));
}

// 3 an arch (north-east): two legs 3.4 m apart and a lintel in three parts; clear about 3.2 m wide and 3.0 m high
add('arch', [
  rock(16.2, -20, 1.6, 1.8, 3.4, 31, 0.1, 0.25),
  rock(21.8, -20, 1.6, 1.8, 3.4, 32, -0.1, -0.25),
  boxPts(15.6, -20.9, 17.8, -19.1, 3.0, 3.9).map(([x, y, z]) => [x, y + (x > c(17) ? c(0.25) : 0), z] as P),
  [[c(17.5), c(3.2), c(-20.9)], [c(20.5), c(3.2), c(-20.9)], [c(17.5), c(3.2), c(-19.1)], [c(20.5), c(3.2), c(-19.1)], [c(17.6), c(4.2), c(-20.8)], [c(20.4), c(4.2), c(-20.8)], [c(17.6), c(4.2), c(-19.2)], [c(20.4), c(4.2), c(-19.2)]],
  boxPts(20.2, -20.9, 22.4, -19.1, 3.0, 3.9).map(([x, y, z]) => [x, y + (x < c(21) ? c(0.25) : 0), z] as P),
]);

// 4 a tunnel (east): six segments along z, each offset 0.3 m in x (a bend), walls and a roof as slabs; inside about
//   2.6 m wide and 2.6 m high
{
  const parts: P[][] = [];
  for (let k = 0; k < 6; k++) {
    const z0 = -6 + 2 * k, z1 = z0 + 2, ox = 22 + 0.3 * k;
    parts.push(boxPts(ox - 2.3, z0, ox - 1.3, z1, -0.05, 2.75).map(([x, y, z]) => [x + (y > c(1) ? c(0.15) : 0), y, z] as P));
    parts.push(boxPts(ox + 1.3, z0, ox + 2.3, z1, -0.05, 2.75).map(([x, y, z]) => [x - (y > c(1) ? c(0.15) : 0), y, z] as P));
    parts.push(boxPts(ox - 2.3, z0, ox + 2.3, z1, 2.6, 3.4).map(([x, y, z]) => [x, y + (Math.abs(x - c(ox)) < c(1) && y > c(3) ? c(0.3) : 0), z] as P));
  }
  add('tunnel', parts);
}

// 5 a den (centre-north): a wide slab resting on two side rocks, a low cave about 1.0 m high and 4 m deep
add('den', [
  rock(-6.4, -11, 1.2, 4.2, 1.05, 51, 0),
  rock(-1.6, -11, 1.2, 4.2, 1.05, 52, 0),
  [[c(-7.2), c(1.0), c(-13.4)], [c(-0.8), c(1.0), c(-13.4)], [c(-7.4), c(1.0), c(-8.6)], [c(-0.6), c(1.0), c(-8.6)], [c(-6.6), c(1.75), c(-13)], [c(-1.4), c(1.6), c(-13)], [c(-6.8), c(1.5), c(-9)], [c(-1.2), c(1.65), c(-9)]],
]);

// 6 a slope ladder of tilted faces (centre-west, x −18 to −5.5): wedges 2.5 m wide rising 1.5 m at 25°, 38°, 45° (the slope dead band) and 55°
{
  const ang = [25, 38, 45, 55];
  ang.forEach((a, i) => {
    const r = (a * Math.PI) / 180, run = (1.5 * dcos(r)) / dsin(r), x0 = -18 + 3.5 * i;
    add(`slope-${a}`, [wedge(x0, x0 + 2.5, 0 - run, 0, 1.5), boxPts(x0, 0, x0 + 2.5, 1.5, -0.05, 1.5)], { walk: true, role: 'cliff', top: 'rock' });
  });
}

// 7 cover at in-between heights (south-east): 2.0 × 0.8 m blocks, 3 m apart
const COVER = [0.7, 0.95, 1.15, 1.35, 1.65, 1.9, 2.4];
COVER.forEach((h, i) => add(`cover-${String(h).replace('.', '')}`, [boxPts(8 + 3 * i, 14, 10 + 3 * i, 14.8, -0.05, h)], { role: 'cover', top: 'cover' }));

// 8 plants (south-west of the spawn): a bush that stops bodies and sight but not shots (foliage), a hedge archetype, a
//   tree; tall grass is a concealment volume (screen: nothing stops, sight stops), at two heights
add('bush', [rock(-12, 14, 1.8, 1.6, 0.9, 81, 0.4)], { kind: 'foliage', role: 'foliage', top: 'foliage' });
add('bush-tall', [rock(-15, 14, 2.2, 2.0, 1.6, 82, -0.3)], { kind: 'foliage', role: 'foliage', top: 'foliage' });

const MARK = (name: string, x: number, z: number): IRMarker => ({ kind: 'anchor', space: 'field', at: pt(x, z), name });

const STATIONS: IRStation[] = [
  { id: 'spawn', rule: 'the match starts here', space: 'field', at: pt(0, 24), reach: ['narrow', 'large', 'xl'] },
];

export const SHAPE_YARD: AuthoredMap = {
  id: 'shapeyard',
  name: 'Shape yard (spike G0b)',
  physical: PHYSICAL,
  style: 'meadow',
  liquids: { water: 'tide' },
  ir: {
    plan: rect(-40, -40, 40, 40),
    spaces: [
      { id: 'field', role: 'combat', tags: ['cover-zone'], rect: rect(-40, -40, 40, 40), floor: 0, ceiling: null, medium: 'air', surface: 'ground' },
      // 9 a hollow (west): a bowl 1.4 m deep in a terrain patch, every slope walkable
      { id: 'hollow', role: 'hidden', tags: [], rect: rect(-38, -8, -22, 8), floor: c(-1.4), ceiling: null, medium: 'air', surface: 'ground', terrain: 'hollow' },
      // 10 a curved pool shore (south-west): a terrain patch under a water level, its shore where the ground meets the level
      { id: 'pool', role: 'transit', tags: [], rect: rect(-36, 14, -20, 30), floor: c(-1.5), ceiling: c(-0.3), medium: 'water', surface: 'bed', side: 'soil', terrain: 'pool' },
    ],
    portals: [], links: [], blocks: [], pieces: [
      { id: 'hedge', archetype: 'hedge', space: 'field', at: pt(-18, 22), turn: 0 },
      { id: 'tree', archetype: 'tree', space: 'field', at: pt(-12, 26), turn: 0 },
    ],
    shapes: SHAPES,
    volumes: [
      { id: 'tall-grass', kind: 'concealment', rect: rect(-8, 16, -4, 19), y0: 0, y1: c(1.45) },
      { id: 'short-grass', kind: 'concealment', rect: rect(-8, 20, -4, 23), y0: 0, y1: c(0.7) },
    ],
    terrain: [
      { id: 'hollow', rect: rect(-38, -8, -22, 8), heights: bowl(16, 16, 1.4, 0), surface: 'ground' },
      { id: 'pool', rect: rect(-36, 14, -20, 30), heights: bowl(16, 16, 1.5, 7), surface: 'bed' },
    ],
    stations: STATIONS,
    markers: [
      { kind: 'spawn', space: 'field', at: pt(0, 24), name: 'spawn-point' },
      MARK('target-1', 0, 18), MARK('target-2', 4, 14), MARK('target-3', -4, 14), MARK('target-4', 8, 10),
      { kind: 'body', space: 'field', at: pt(2.5, 26) },
      MARK('yard-leaning', -21, -16), MARK('yard-cluster', 0, -21), MARK('yard-arch', 19, -16), MARK('yard-tunnel', 22.5, 9),
      MARK('yard-den', -4, -7), MARK('yard-slopes', -12, 4), MARK('yard-cover', 17, 18), MARK('yard-plants', -10, 18),
      MARK('yard-hollow', -30, 10), MARK('yard-pool', -28, 32),
    ],
  },
};

/** a bowl on a terrain patch of nx × nz 1 m cells, `depth` m deep at its centre and 0 on its edge (heights in lattice
 *  cells, its lowest at −depth): a smooth cosine profile, and with `wobble` > 0 a shore line that wanders */
function bowl(nx: number, nz: number, depth: number, wobble: number): number[] {
  const out: number[] = [];
  for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) {
    const u = (2 * i) / nx - 1, v = (2 * j) / nz - 1, a = datan2(v, u);
    const rr = wobble ? 0.78 + 0.12 * dsin(3 * a + 0.7) + 0.06 * dcos(5 * a) : 0.95;
    const r = Math.sqrt(u * u + v * v) / rr;
    const edge = Math.min(i, j, nx - i, nz - j);
    out.push(edge === 0 || r >= 1 ? 0 : -Math.round(c(depth) * 0.5 * (1 + dcos(Math.PI * r))));
  }
  // the patch's lowest point is the space's floor
  const lo = Math.min(...out), want = -c(depth);
  return lo === want ? out : out.map((h) => (h === lo ? want : h));
}

// ---- the rockfield (perf-sim at 500) --------------------------------------------------------------------------------

function rockfield(as: 'hull' | 'mesh' | 'box' | 'tbox'): AuthoredMap {
  const parts: P[][] = [], yaws: number[] = [];
  for (let gz = -9; gz <= 9; gz++) for (let gx = -9; gx <= 9; gx++) {
    const k = (gz + 9) * 19 + gx + 9;
    const x = gx * 6.5 + (h01(k, 1) - 0.5) * 3, z = gz * 6.5 + (h01(k, 2) - 0.5) * 3;
    if (x * x + z * z < 15 * 15 || h01(k, 3) < 0.33) continue;
    parts.push(rock(x, z, 1.2 + 1.2 * h01(k, 4), 1.2 + 1.2 * h01(k, 5), 1.0 + 1.4 * h01(k, 6), 1000 + k, 2 * Math.PI * h01(k, 7), (h01(k, 8) - 0.5) * 0.6));
    yaws.push(2 * Math.PI * h01(k, 7));
  }
  const id = as === 'hull' ? 'rockfield' : `rockfield-${as}`;
  return {
    id, name: `Rockfield (${as})`, physical: PHYSICAL, style: 'meadow', liquids: {},
    ir: {
      plan: rect(-64, -64, 64, 64),
      spaces: [{ id: 'field', role: 'combat', tags: ['cover-zone'], rect: rect(-64, -64, 64, 64), floor: 0, ceiling: null, medium: 'air', surface: 'ground' }],
      portals: [], links: [], blocks: [], pieces: [], volumes: [], terrain: [],
      shapes: [{ id: 'rocks', space: 'field', kind: 'solid', role: 'rock', top: 'rock', parts, as, yaws }],
      stations: [{ id: 'spawn', rule: 'the match starts here', space: 'field', at: [0, 0], reach: ['narrow', 'large', 'xl'] }],
      markers: [{ kind: 'spawn', space: 'field', at: [0, 0], name: 'spawn-point' }],
    },
  };
}

export const ROCKFIELD = rockfield('hull');
export const ROCKFIELD_MESH = rockfield('mesh');
export const ROCKFIELD_BOX = rockfield('box');

export const ROCKFIELD_TBOX = rockfield('tbox');

// ---- SPIKE SH0: the stack yard (stacked routes, the exact-mesh fallback, a turned box to stand on) -------------------

/** a closed mesh: an arch's U profile (x, y; counter-clockwise from +z) extruded from z0 to z1 (m) */
function uArch(x0: number, x1: number, leg: number, clear: number, top: number, z0: number, z1: number): { pts: P[]; tris: number[] } {
  const prof: [number, number][] = [[x0, -0.05], [x0 + leg, -0.05], [x0 + leg, clear], [x1 - leg, clear], [x1 - leg, -0.05], [x1, -0.05], [x1, top], [x0, top]];
  const faces = [[0, 1, 2], [0, 2, 7], [2, 3, 6], [2, 6, 7], [3, 4, 5], [3, 5, 6]];
  const pts: P[] = [], tris: number[] = [], n = prof.length;
  for (const [x, y] of prof) pts.push([c(x), c(y), c(z0)]);
  for (const [x, y] of prof) pts.push([c(x), c(y), c(z1)]);
  for (const [a, b, d] of faces) tris.push(n + a, n + b, n + d, a, d, b); // back (+z) as is, front reversed
  for (let i = 0; i < n; i++) { const j = (i + 1) % n; tris.push(i, j, n + j, i, n + j, n + i); }
  return { pts, tris };
}
/** a ramp from height `top` at x = x0 down to 0 at x = x1 (m), z0..z1 */
const rampX = (x0: number, x1: number, z0: number, z1: number, top: number): P[] =>
  [[c(x0), c(-0.05), c(z0)], [c(x0), c(-0.05), c(z1)], [c(x0), c(top), c(z0)], [c(x0), c(top), c(z1)], [c(x1), c(-0.05), c(z0)], [c(x1), c(-0.05), c(z1)]];

export const STACK_YARD: AuthoredMap = {
  id: 'stackyard', name: 'Stack yard', physical: PHYSICAL, style: 'meadow', liquids: {},
  ir: {
    plan: rect(-20, -20, 20, 20),
    spaces: [{ id: 'field', role: 'combat', tags: ['cover-zone'], rect: rect(-20, -20, 20, 20), floor: 0, ceiling: null, medium: 'air', surface: 'ground' }],
    portals: [], links: [], blocks: [], pieces: [], volumes: [], terrain: [],
    shapes: [
      // the arch as one closed non-convex mesh: legs 1.5 m, clear 5 m wide and 2.8 m high, top at 3.6 m, 4 m deep
      { id: 'arch-mesh', space: 'field', kind: 'solid', role: 'rock', top: 'rock', parts: [], mesh: uArch(-10, -2, 1.5, 2.8, 3.6, -2, 2), walk: true },
      { id: 'arch-mesh-ramp', space: 'field', kind: 'solid', role: 'rock', top: 'rock', parts: [rampX(-2, 5, -2, 2, 3.6)], walk: true },
      // the same arch as three convex parts
      { id: 'arch-parts', space: 'field', kind: 'solid', role: 'rock', top: 'rock', walk: true, parts: [
        boxPts(-10, 10, -8.5, 14, -0.05, 3.6), boxPts(-3.5, 10, -2, 14, -0.05, 3.6), boxPts(-8.5, 10, -3.5, 14, 2.8, 3.6),
      ] },
      { id: 'arch-parts-ramp', space: 'field', kind: 'solid', role: 'rock', top: 'rock', parts: [rampX(-2, 5, 10, 14, 3.6)], walk: true },
      // a turned box a body steps onto (0.45 m) and a turned box too tall to step (1.2 m)
      { id: 'tstep', space: 'field', kind: 'solid', role: 'rock', top: 'rock', as: 'tbox', yaws: [0.5], walk: true, parts: [boxPts(9, -1, 11, 1, -0.05, 0.45)] },
      { id: 'astep', space: 'field', kind: 'solid', role: 'rock', top: 'rock', as: 'box', walk: true, parts: [boxPts(9, -6, 11, -4, -0.05, 0.45)] },
      { id: 'twall', space: 'field', kind: 'solid', role: 'rock', top: 'rock', as: 'tbox', yaws: [-0.7], walk: true, parts: [boxPts(9, 8, 12, 10, -0.05, 1.2)] },
    ],
    stations: [{ id: 'spawn', rule: 'the match starts here', space: 'field', at: pt(12, -12), reach: ['narrow', 'large', 'xl'] }],
    markers: [{ kind: 'spawn', space: 'field', at: pt(12, -12), name: 'spawn-point' }],
  },
};

export const SHAPE_MAPS: Record<string, AuthoredMap> = {
  shapeyard: SHAPE_YARD, rockfield: ROCKFIELD, 'rockfield-mesh': ROCKFIELD_MESH, 'rockfield-box': ROCKFIELD_BOX,
  'rockfield-tbox': ROCKFIELD_TBOX, stackyard: STACK_YARD,
};
