// The shape system's test ground (task SH2; docs/SHAPES.md section 11; D32 G1, G3): a compact map for the owner's walks,
// opened by `?mesh=shapeground&shapes=1` (the shape switch, rules.world.shapes, section 12). Authored as space IR with
// shape objects (src/world/ir.ts IRObject), so it takes the same `build`, `emit` and gates as the range, and a
// generated map can write the same objects. Today's plain look. Modelled on docs/reference/range-concept pictures 01,
// 02, 06 and 07.
//
// About 48 × 40 m, in two halves joined at the spawn. SH2 builds the west half, one level (walk 1):
//   the boulder       a faceted rock 2.2 m high, 3.5 × 3.0 m, its top flat enough to stand on, reached from a low rock
//                     step (0.45 m) with a jump; beside it a second, turned boulder 1.45 m high as cover
//   the overhang      a slab 2.0 m clear (the `large` rung: every body but Extra Large walks under it) over walkable
//                     ground, about 1.6 m past a rock base it rests on: cover from above and from one side
//   the terraces      two terrace levels (1.2 and 2.4 m) over the ground, with irregular edges, joined to the ground by a
//                     25° slope and to each other by a worn stair (turned steps), each between walls, and two ledges
//                     on the ground: 0.45 m (a step) and 0.80 m (a wall to every walker; a jump)
//   the drop          the top terrace ends in a 3.6 m drop into a hollow 1.2 m below the ground, open (no rail); a
//                     ramp leads back up
//   targets           a dummy behind the boulder, a dummy under the overhang, a strafing walker on the terraces
//                     (SHAPEGROUND_TARGETS in src/rules/targets.ts)
// The east half (SH3: the root arch, the hollow, the bridge) is open ground for now.
//
// Where the numbers differ from docs/SHAPES.md section 11 (decided without asking, SH2; the record in docs/SHAPES.md
// 3.9): the 0.70 m ledge is 0.80 m and the overhang is 2.0 m clear, not 2.4 m, because the step band and the point-wise
// clearance (emit's backstops over parts) refuse a rise inside (0.50, 0.80) m and a clearance within 0.10 m of a body's
// height; and the slope and the stair have walls beside them, as a ramp has cheeks, for the same band.
//
// Every point is a whole lattice cell (0.05 m: 20 to the metre). The generators' seeds are fixed here.
import type { AuthoredMap, IRObject, IRStation, Lat } from '../../world/ir';
import type { Part } from '../../world/shapes/parts';
import { generate } from '../../world/shapes/generators';

/** the physical binding (Q16.3): the range's (src/rules/maps/range.ts RANGE_PHYSICAL), written here so the two map files
 *  do not import each other */
const PHYSICAL: AuthoredMap['physical'] = {
  ground: 'grass', path: 'grass', soil: 'grass', rock: 'stone', cliff: 'stone', bed: 'stone',
  floor: 'stone', wall: 'stone', roof: 'stone', trim: 'wood',
  cover: 'stone', foliage: 'leaf', trunk: 'wood', endgrain: 'wood',
  objective: 'stone', hazard: 'stone',
};

/** metres to lattice cells */
const c = (m: number): Lat => Math.round(m * 20);
const pt = (x: number, z: number): [Lat, Lat] => [c(x), c(z)];
const rect = (x0: number, z0: number, x1: number, z1: number) => ({ x0: c(x0), z0: c(z0), x1: c(x1), z1: c(z1) });
/** an axis box part (metres; the object's frame), from `y0` to `y1` */
const box = (x0: number, z0: number, x1: number, z1: number, y0: number, y1: number, yaw?: number): Part =>
  ({ form: 'box', min: [c(x0), c(y0), c(z0)], max: [c(x1), c(y1), c(z1)], ...(yaw ? { yaw } : {}) });
/** a quarter turn (the generators turn their own points and round them to the lattice) */
const QUARTER = Math.PI / 2;

const OBJECTS: IRObject[] = [
  // ---- the boulder, its step and the turned cover boulder (north-west) ----
  {
    id: 'boulder', space: 'field', category: 'static', at: pt(-8, -12), yaw: 0, kind: 'solid', walk: true,
    roles: { top: 'rock', side: 'rock' },
    shape: { gen: 'rock', params: { w: c(3.5), d: c(3.0), h: c(2.2) }, seed: 11 },
  },
  {
    id: 'boulder-step', space: 'field', category: 'static', at: pt(-5.6, -12), yaw: 0, kind: 'solid', walk: true,
    roles: { top: 'rock', side: 'rock' },
    shape: { gen: 'rock', params: { w: c(1.4), d: c(1.2), h: c(0.45) }, seed: 12 },
  },
  {
    // turned by its pose (0.6 rad), so the object's yaw is exercised: its corners come from detmath at emit
    id: 'cover-boulder', space: 'field', category: 'static', at: pt(-14, -6), yaw: 0.6, kind: 'solid', walk: true,
    roles: { top: 'rock', side: 'rock' },
    shape: { gen: 'rock', params: { w: c(2.0), d: c(1.6), h: c(1.45) }, seed: 13 },
  },
  // ---- the overhang (west): a rock base and a slab resting on it, 2.0 m clear on its east side ----
  {
    id: 'overhang', space: 'field', category: 'static', at: [0, 0], yaw: 0, kind: 'solid',
    roles: { top: 'rock', side: 'rock', under: 'rock' },
    shape: {
      parts: [
        ...generate('rock', { w: c(2.4), d: c(3.0), h: c(2.4), x: c(-20), z: 0 }, 21),
        ...generate('slab', { w: c(4.0), d: c(3.4), t: c(0.4), y: c(2.0), x: c(-19.2), z: 0, n: 10, jit: 0.05 }, 22),
      ],
    },
  },
  // ---- the terraces (south-west): two levels stepping up toward the west, the top one over the hollow ----
  {
    id: 'terraces', space: 'field', category: 'terrain', at: [0, 0], yaw: 0, kind: 'solid', walk: true,
    roles: { top: 'ground', side: 'cliff' },
    // the generator steps up along its own +z; a quarter turn points that to world −x
    shape: { gen: 'terrace', params: { w: c(12), d: c(10), levels: 2, rise: c(1.2), jit: 0.15, x: c(-13), z: c(14), yaw: QUARTER }, seed: 31 },
  },
  {
    // the 25° slope from the ground (x −5.4) to the first level (x −8), 3 m wide
    id: 'slope', space: 'field', category: 'terrain', at: [0, 0], yaw: 0, kind: 'solid', walk: true,
    roles: { top: 'path', side: 'cliff' },
    shape: { gen: 'wedge', params: { w: c(3), d: c(2.6), h: c(1.2), x: c(-6.7), z: c(14.5), yaw: QUARTER }, seed: 0 },
  },
  {
    // the slope's walls: the step band refuses a slope side open to the ground (it sweeps every rise up to 1.2 m)
    id: 'slope-walls', space: 'field', category: 'static', at: [0, 0], yaw: 0, kind: 'solid',
    roles: { top: 'cliff', side: 'cliff' },
    shape: { parts: [box(-8, 12.4, -5.4, 13, -0.05, 2.2), box(-8, 16, -5.4, 16.6, -0.05, 2.2)] },
  },
  {
    // the worn stair from the first level (1.2 m) to the second (2.4 m): four steps of 0.30 m, each turned a little, each
    // reaching back into the second level
    id: 'stair', space: 'field', category: 'static', at: [0, 0], yaw: 0, kind: 'solid', walk: true,
    roles: { top: 'path', side: 'rock' },
    shape: { parts: [0, 1, 2, 3].map((k) => box(-14.5, 12.8, -10.5 - 0.45 * k, 15.6, -0.05, 1.2 + 0.3 * (k + 1), [0.03, -0.02, 0.025, -0.03][k])) },
  },
  {
    // the stair's walls (3.3 m: the band's wall over the top step)
    id: 'stair-walls', space: 'field', category: 'static', at: [0, 0], yaw: 0, kind: 'solid',
    roles: { top: 'cliff', side: 'cliff' },
    shape: { parts: [box(-14.5, 12.2, -10.3, 12.8, -0.05, 3.3), box(-14.5, 15.6, -10.3, 16.2, -0.05, 3.3)] },
  },
  // ---- the ledges on the ground, east of the terraces and west of the spawn ----
  {
    id: 'ledge-45', space: 'field', category: 'static', at: pt(-4, 8), yaw: 0, kind: 'solid', walk: true,
    roles: { top: 'rock', side: 'rock' },
    shape: { gen: 'slab', params: { w: c(4), d: c(3), t: c(0.5), y: -1, n: 9, jit: 0.1 }, seed: 41 },
  },
  {
    id: 'ledge-80', space: 'field', category: 'static', at: pt(-4, -3), yaw: 0, kind: 'solid', walk: true,
    roles: { top: 'rock', side: 'rock' },
    shape: { gen: 'slab', params: { w: c(4.4), d: c(4), t: c(0.85), y: -1, n: 9, jit: 0.1 }, seed: 42 },
  },
];

const STATIONS: IRStation[] = [
  { id: 'spawn', rule: 'the walk starts here', space: 'field', at: pt(0, 2), reach: ['narrow', 'large', 'xl'] },
  { id: 'boulder-foot', rule: 'the faceted boulder: stand on its top from the 0.45 m step with a jump', space: 'field', at: pt(-8, -9.2), reach: ['narrow', 'large', 'xl'] },
  { id: 'overhang', rule: 'cover under a slab 2.0 m clear: every body but Extra Large walks under it', space: 'field', at: pt(-17.9, 0), reach: ['narrow', 'large'] },
  { id: 'terrace-1', rule: 'the first terrace (1.2 m), up the 25° slope', space: 'field', at: pt(-10, 10), on: 'terraces', reach: ['narrow', 'large', 'xl'] },
  { id: 'terrace-2', rule: 'the second terrace (2.4 m), up the worn stair', space: 'field', at: pt(-15.5, 10), on: 'terraces', reach: ['narrow', 'large', 'xl'] },
  { id: 'drop-edge', rule: 'walking off the top terrace\'s west edge drops 3.6 m into the hollow', space: 'field', at: pt(-17, 18), on: 'terraces', reach: ['narrow', 'large', 'xl'] },
  { id: 'hollow', rule: 'the hollow under the drop; its ramp leads back up', space: 'hollow', at: pt(-20, 16), reach: ['narrow', 'large', 'xl'] },
  { id: 'ledge-45', rule: 'a 0.45 m ledge: a step', space: 'field', at: pt(-4, 8), on: 'ledge-45', reach: ['narrow', 'large', 'xl'] },
  { id: 'ledge-80', rule: 'a 0.80 m ledge: a wall to every walker, a jump', space: 'field', at: pt(-4, -3), on: 'ledge-80', reach: [], needs: ['jump'] },
];

/** the shape system's test ground (SH2's west half) */
export const SHAPEGROUND: AuthoredMap = {
  id: 'shapeground',
  name: 'Shape test ground',
  physical: PHYSICAL,
  style: 'meadow',
  liquids: {},
  ir: {
    plan: rect(-24, -20, 24, 20),
    spaces: [
      { id: 'field', role: 'combat', tags: [], rect: rect(-24, -20, 24, 20), floor: 0, ceiling: null, medium: 'air', surface: 'ground' },
      { id: 'hollow', role: 'transit', tags: [], rect: rect(-24, 8, -18, 20), floor: c(-1.2), ceiling: null, medium: 'air', surface: 'ground', side: 'cliff' },
    ],
    portals: [],
    links: [
      // the way back out of the hollow: 2.00 m between its cheeks (the `any` rung), 6 m of run (grade 0.2)
      { id: 'hollow-ramp', kind: 'ramp', a: 'hollow', b: 'field', rect: rect(-23.6, 8, -21.6, 14), rise: 'n', from: c(-1.2), to: 0, surface: 'path' },
    ],
    blocks: [],
    pieces: [],
    objects: OBJECTS,
    volumes: [],
    terrain: [],
    stations: STATIONS,
    markers: [{ kind: 'spawn', space: 'field', at: pt(0, 2) }],
  },
};
