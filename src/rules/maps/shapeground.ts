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
// SH3 builds the east half, over and under (walk 2; docs/tasks/SH3.md):
//   the root arch     a crest 1.6 m wide and 0.6 m thick, its underside 3.70 m clear over the path between two tapered
//                     root legs (every body walks under it, giants included), its top (4.30 m) walkable and reached from
//                     the arch terrace at its east end
//   the tunnel        the brief's hollow: 6 m long, 1.4 m wide inside, 1.45 m clear (Tiny to Medium pass; Large and
//                     Extra Large go round); walls and a 0.6 m roof
//   the bridge        a root bridge 2.0 m over the lower path (its underside 1.40 m clear: the narrow group passes under,
//                     Large and Extra Large go over it or round), each end on its own terrace (2.0 m), and the upper and
//                     lower routes overlap at the same plan points (F204's case)
//   the terraces      the west and east terraces (2.0 m) each reached from the ground by a 25° slope between walls; the
//                     arch terrace (4.30 m) reached from the east terrace by a second slope between walls
//   targets           a dummy on the bridge and one under it at the same plan point
// Its places are formed spaces stacked by interval (src/world/ir.ts IRSpace.formed): under the arch and on its top,
// under the bridge and on it, and in the tunnel.
//
// Where the east half's numbers differ from docs/SHAPES.md section 11 and the brief (decided without asking, SH3; the
// record in docs/SHAPES.md 3.10): the arch is 3.70 m clear, not 3.0 m, and the tunnel 1.45 m, not 1.6 m (the
// point-wise clearance refuses a clearance within the keep-away of a body: 3.0 m is inside Extra Large's 2.21–3.57 m and
// 1.6 m inside Large's); the crest is a slab on root legs and the tunnel walls and a roof, not `chain` profiles (a chain's
// profile is a regular polygon: its underside sweeps every clearance, and a 1.6 m walkable crest from it is 2.8 m thick);
// the arch and the roots take the `rock` roles (the lens passes `trunk` props, so a root drawn as a trunk would let the
// camera through it).
//
// Where the west half's numbers differ from docs/SHAPES.md section 11 (decided without asking, SH2; the record in
// docs/SHAPES.md 3.9): the 0.70 m ledge is 0.80 m and the overhang is 2.0 m clear, not 2.4 m, because the step band and the point-wise
// clearance (emit's backstops over parts) refuse a rise inside (0.50, 0.80) m and a clearance within 0.10 m of a body's
// height; and the slope and the stair have walls beside them, as a ramp has cheeks, for the same band.
//
// Every point is a whole lattice cell (0.05 m: 20 to the metre). The generators' seeds are fixed here.
import type { AuthoredMap, IRObject, IRStation, Lat } from '../../world/ir';
import type { Part } from '../../world/shapes/parts';
import { generate } from '../../world/shapes/generators';
import { pointsForm } from '../../world/shapes/forms';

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
/** an octagon's unit corners (constants: no sine is taken) */
const OCT: [number, number][] = [[1, 0], [0.7071, 0.7071], [0, 1], [-0.7071, 0.7071], [-1, 0], [-0.7071, -0.7071], [0, -1], [0.7071, -0.7071]];
/** a tapered root leg: an octagon of radius r0 one cell under the ground narrowing to r1 at height h (no overhang) */
const leg = (x: number, z: number, r0: number, r1: number, h: number): Part =>
  pointsForm(OCT.flatMap(([u, v]) => [[c(x + r0 * u), -1, c(z + r0 * v)], [c(x + r1 * u), c(h), c(z + r1 * v)]]));
/** the walls beside a slope along z, from z0 to z1: 0.6 m thick outside [xa, xb], 1.0 m over its top `h` */
const slopeWalls = (xa: number, xb: number, z0: number, z1: number, h: number): Part[] =>
  [box(xa - 0.6, z0, xa, z1, -0.05, h + 1.0), box(xb, z0, xb + 0.6, z1, -0.05, h + 1.0)];
/** a slope 2.8 m wide (a wedge) from `y0` at its south end z1 up to `y1` at its north end z0, centred on x */
const northSlope = (x: number, z0: number, z1: number, y0: number, y1: number): Part[] =>
  generate('wedge', { w: c(2.8), d: c(z1 - z0), h: c(y1), base: c(y0) - 1, x: c(x), z: c((z0 + z1) / 2), yaw: Math.PI }, 0);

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
  // ---- SH3's east half: the root arch (north-east), its terrace, the tunnel (north), the bridge and its terraces (south-east)
  {
    // the root arch: two tapered legs and a crest over them; the crest's top (4.30 m) is walkable, its underside 3.70 m
    // clear; the east leg stands against the arch terrace's face, and the crest runs onto the terrace
    id: 'arch', space: 'field', category: 'static', at: [0, 0], yaw: 0, kind: 'solid', walk: true,
    roles: { top: 'rock', side: 'rock', under: 'rock' },
    shape: { parts: [leg(10, -10, 0.75, 0.65, 3.7), leg(16.25, -10, 0.75, 0.65, 3.7), box(9.25, -10.8, 17.5, -9.2, 3.7, 4.3)] },
  },
  {
    id: 'arch-terrace', space: 'field', category: 'terrain', at: [0, 0], yaw: 0, kind: 'solid', walk: true,
    roles: { top: 'ground', side: 'cliff' },
    shape: { parts: [box(17, -12.5, 23, -7, -0.05, 4.3)] },
  },
  {
    // the east terrace (2.0 m, the bridge's east end), reaching north to the arch terrace's face
    id: 'east-terrace', space: 'field', category: 'terrain', at: [0, 0], yaw: 0, kind: 'solid', walk: true,
    roles: { top: 'ground', side: 'cliff' },
    shape: { parts: [box(19, -7, 23, 13, -0.05, 2.0)] },
  },
  {
    // the slope from the east terrace (2.0 m) up to the arch terrace (4.30 m): 5 m of run (24.7°)
    id: 'arch-slope', space: 'field', category: 'terrain', at: [0, 0], yaw: 0, kind: 'solid', walk: true,
    roles: { top: 'path', side: 'cliff' },
    shape: { parts: northSlope(21, -7, -2, 2.0, 4.3) },
  },
  {
    id: 'arch-slope-walls', space: 'field', category: 'static', at: [0, 0], yaw: 0, kind: 'solid',
    roles: { top: 'cliff', side: 'cliff' },
    shape: { parts: slopeWalls(19.6, 22.4, -7, -2, 4.3) },
  },
  {
    id: 'west-terrace', space: 'field', category: 'terrain', at: [0, 0], yaw: 0, kind: 'solid', walk: true,
    roles: { top: 'ground', side: 'cliff' },
    // z from 6.5: from 3 (or 6), the navmesh joins a 7 m strip of the terrace and the slope into one polygon across the
    // tile seam at z 5.6, whose vertices' average lies inside the slope's wedge (tests/shapeground.test.ts; ROADMAP F235)
    shape: { parts: [box(12, 6.5, 16, 13, -0.05, 2.0)] },
  },
  {
    // the slopes from the ground up to the west and the east terraces: 4.4 m of run each (24.4°)
    id: 'terrace-slopes', space: 'field', category: 'terrain', at: [0, 0], yaw: 0, kind: 'solid', walk: true,
    roles: { top: 'path', side: 'cliff' },
    shape: { parts: [...northSlope(14, 13, 17.4, 0, 2.0), ...northSlope(21, 13, 17.4, 0, 2.0)] },
  },
  {
    id: 'terrace-slope-walls', space: 'field', category: 'static', at: [0, 0], yaw: 0, kind: 'solid',
    roles: { top: 'cliff', side: 'cliff' },
    shape: { parts: [...slopeWalls(12.6, 15.4, 13, 17.4, 2.0), ...slopeWalls(19.6, 22.4, 13, 17.4, 2.0)] },
  },
  {
    // the root bridge: 2.0 m wide, its top 2.0 m over the lower path (flush with both terraces), 0.6 m thick
    id: 'bridge', space: 'field', category: 'static', at: [0, 0], yaw: 0, kind: 'solid', walk: true,
    roles: { top: 'path', side: 'rock', under: 'rock' },
    shape: { parts: [box(15.5, 7, 19.5, 9, 1.4, 2.0)] },
  },
  {
    // the tunnel: two walls and a roof; inside 1.4 m wide and 1.45 m clear, 6 m long along x
    id: 'tunnel', space: 'field', category: 'static', at: [0, 0], yaw: 0, kind: 'solid',
    roles: { top: 'rock', side: 'rock', under: 'rock' },
    shape: { parts: [box(5, -17.3, 11, -16.7, -0.05, 1.45), box(5, -15.3, 11, -14.7, -0.05, 1.45), box(5, -17.3, 11, -14.7, 1.45, 2.05)] },
  },
  // ---- SH4's change yard (south of the spawn): four interactive objects that move, turn, change shape or state and go
  // away at run time (docs/SHAPES.md 5, 11). Each one's pose is its own origin, so a turn turns it in place ----
  {
    // a boulder with a second state: low, a 0.45 m rock you step onto
    id: 'yard-boulder', space: 'field', category: 'interactive', at: pt(3.5, 13.5), yaw: 0, kind: 'solid', walk: true,
    roles: { top: 'rock', side: 'rock' },
    shape: { gen: 'rock', params: { w: c(2.4), d: c(2.0), h: c(1.4) }, seed: 51 },
    states: { low: { gen: 'rock', params: { w: c(2.4), d: c(2.0), h: c(0.45) }, seed: 51 } },
  },
  {
    // a slab 0.45 m high: a step to stand on, which carries what stands on it when it moves
    id: 'yard-slab', space: 'field', category: 'interactive', at: pt(7, 13), yaw: 0, kind: 'solid', walk: true,
    roles: { top: 'rock', side: 'rock' },
    shape: { gen: 'slab', params: { w: c(3), d: c(2.4), t: c(0.5), y: -1, n: 9, jit: 0.1 }, seed: 52 },
  },
  {
    // a root segment lying on the ground (a chain of convex parts), 0.9 m high: a wall to walkers, a jump
    id: 'yard-root', space: 'field', category: 'interactive', at: pt(5.5, 16.5), yaw: 0, kind: 'solid',
    roles: { top: 'rock', side: 'rock' },
    shape: { gen: 'chain', params: { x0: c(-1.8), z0: 0, x1: c(1.8), z1: 0, r: c(0.45), segs: 3, sides: 6 }, seed: 53 },
  },
  {
    // a box, an axis box as the map starts (no floor cut under an interactive object: the inside rule keeps it off the
    // navmesh); a turn makes it a turned box, Rapier's cuboid with a rotation (SHAPES 3.3)
    id: 'yard-box', space: 'field', category: 'interactive', at: pt(2.5, 17.5), yaw: 0, kind: 'solid', walk: true,
    roles: { top: 'rock', side: 'rock' },
    shape: { gen: 'box', params: { w: c(2.4), d: c(0.8), h: c(1.2) }, seed: 0 },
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
  // SH3's east half
  { id: 'arch-under', rule: 'under the root arch, 3.70 m clear: every body walks under it', space: 'arch-under', at: pt(13, -10), reach: ['narrow', 'large', 'xl'] },
  { id: 'arch-crest', rule: 'on the root arch\'s crest (4.30 m, 1.6 m wide), from the arch terrace', space: 'arch-top', at: pt(13, -10), on: 'arch', reach: ['narrow', 'large'] },
  { id: 'arch-terrace', rule: 'the arch terrace (4.30 m), up the slope from the east terrace', space: 'field', at: pt(20, -10), on: 'arch-terrace', reach: ['narrow', 'large', 'xl'] },
  { id: 'tunnel', rule: 'inside the tunnel, 1.4 m wide and 1.45 m clear: Tiny to Medium; Large and Extra Large go round', space: 'tunnel', at: pt(8, -16), reach: ['narrow'] },
  // (no `refuse` on the tunnel: class A's refusal routes to the goal snapped up to rules.nav.goalSnap, 4 m, which a Large
  // polygon 2 m outside the tunnel's wall meets; the judges and tests/shapeground.test.ts check the refusal instead)
  { id: 'west-terrace', rule: 'the west terrace (2.0 m), the bridge\'s west end', space: 'field', at: pt(13.5, 10), on: 'west-terrace', reach: ['narrow', 'large', 'xl'] },
  { id: 'east-terrace', rule: 'the east terrace (2.0 m), the bridge\'s east end', space: 'field', at: pt(21, 5), on: 'east-terrace', reach: ['narrow', 'large', 'xl'] },
  { id: 'bridge-top', rule: 'on the root bridge, 2.0 m over the lower path', space: 'bridge-top', at: pt(17.5, 8), on: 'bridge', reach: ['narrow', 'large'] },
  { id: 'bridge-under', rule: 'under the root bridge, 1.40 m clear: the narrow group passes under it', space: 'bridge-under', at: pt(17.5, 8), reach: ['narrow'] },
  // SH4's change yard
  { id: 'yard', rule: 'the change yard: four objects that move, turn, change shape or state and go away at run time', space: 'field', at: pt(5, 10), reach: ['narrow', 'large', 'xl'] },
  { id: 'yard-slab', rule: 'on the yard\'s 0.45 m slab: a step, and it carries you when it moves', space: 'field', at: pt(7, 13), on: 'yard-slab', reach: ['narrow', 'large', 'xl'] },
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
      // SH3's formed spaces, stacked by interval: their floors and ceilings are the shapes' surfaces
      {
        id: 'arch-under', role: 'transit', tags: [], rect: rect(10.8, -10.8, 15.5, -9.2), floor: 0, ceiling: c(3.7), medium: 'air', surface: 'ground', formed: true,
        // the path under the crest between the legs, its corners cut by the legs' octagons
        poly: [pt(10.8, -10.4), pt(11.2, -10.8), pt(15.1, -10.8), pt(15.5, -10.4), pt(15.5, -9.6), pt(15.1, -9.2), pt(11.2, -9.2), pt(10.8, -9.6)],
      },
      { id: 'arch-top', role: 'transit', tags: [], rect: rect(9.25, -10.8, 17, -9.2), floor: c(4.3), ceiling: null, medium: 'air', surface: 'rock', formed: true },
      { id: 'tunnel', role: 'transit', tags: [], rect: rect(5, -16.7, 11, -15.3), floor: 0, ceiling: c(1.45), medium: 'air', surface: 'ground', formed: true },
      { id: 'bridge-under', role: 'transit', tags: [], rect: rect(16, 7, 19, 9), floor: 0, ceiling: c(1.4), medium: 'air', surface: 'ground', formed: true },
      { id: 'bridge-top', role: 'transit', tags: [], rect: rect(16, 7, 19, 9), floor: c(2.0), ceiling: null, medium: 'air', surface: 'path', formed: true },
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
