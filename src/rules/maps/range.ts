// The 3D training range as authored space IR (docs/WORLDGEN3D.md Q22; task G1a; docs/tasks/G1a.md). Every number is in
// lattice cells (rules.gen.lattice, 0.05 m: 20 to the metre). The familiar areas keep today's places (owner, G1a answer
// 1): the spawn at (0, 10), the firing field north of it with the targets, the terrace with its stairs to the west, the
// jump block to the east, the pond to the south-east, the tall grass west of the spawn and the throwables beside it.
//
// The slice (`RANGE_SLICE`) is the owner's first checkpoint (2026-11-28): enough of the range to spawn, walk, jump, swim,
// hit a dummy and throw a loose object through the normal match entry point, before the full station list.
import type { AuthoredMap, IRMarker, IRPiece, IRStation, Lat } from '../../world/ir';

/** metres to lattice cells */
const c = (m: number): Lat => Math.round(m * 20);
const pt = (x: number, z: number): [Lat, Lat] => [c(x), c(z)];

/** the physical binding (Q16.3): role → MaterialId, hashed through the colliders and the surface cells */
export const RANGE_PHYSICAL: AuthoredMap['physical'] = {
  ground: 'grass', path: 'grass', soil: 'grass', rock: 'stone', cliff: 'stone', bed: 'stone',
  floor: 'stone', wall: 'stone', roof: 'stone', trim: 'wood',
  cover: 'stone', foliage: 'leaf', trunk: 'wood', endgrain: 'wood',
  objective: 'stone', hazard: 'stone',
};

/** the four cover rocks near the targets (owner, G1a answer 3: 1.45 m), at today's places */
const ROCKS: IRPiece[] = [[-5.5, -3.5], [6.5, -5.5], [-9.5, 3.5], [10.5, 3.5]].map(([x, z], i) => ({ id: `rock-${i + 1}`, archetype: 'rock', space: 'field', at: pt(x, z), turn: 0 }));

/** the target places (RANGE_TARGETS' spawn offsets today: X1a anchors the targets to these names) */
const TARGETS: IRMarker[] = [[0, 2], [6, -2], [-6, 0], [-10, 6]].map(([x, z], i) => ({ kind: 'anchor', space: 'field', at: pt(x, z), name: `target-${i + 1}` }));

/** the three throwables beside the spawn (today's ArenaMap.throwables) */
const THROWABLES: IRMarker[] = [[-2.5, 6.5], [3.5, 6.5], [0.5, 4.5]].map(([x, z]) => ({ kind: 'body', space: 'field', at: pt(x, z) }));

const SLICE_STATIONS: IRStation[] = [
  { id: 'spawn', rule: 'the match starts here', space: 'field', at: pt(0, 10), reach: ['narrow', 'large', 'xl'] },
  { id: 'firing-field', rule: 'targets to hit', space: 'field', at: pt(0, -4), reach: ['narrow', 'large', 'xl'] },
  { id: 'terrace', rule: 'stairs climb 2.00 m; walking off the edge drops back', space: 'terrace', at: pt(-26, -13), reach: ['narrow', 'large', 'xl'] },
  { id: 'jump-block', rule: 'a 1.45 m top a jump reaches (apex 1.84 m), above the step', space: 'jump-block', at: pt(25, -12), reach: [], needs: ['jump'] },
  { id: 'cover-rocks', rule: 'the narrow group hides behind 1.45 m; larger bodies show their tops', space: 'field', at: pt(0, 0), reach: ['narrow', 'large', 'xl'] },
  { id: 'pond', rule: 'swimming at the surface (the tile model\'s liquid rule until I4: D15)', space: 'pond', at: pt(26, 26), reach: [], needs: ['swim'] },
  { id: 'throwables', rule: 'Light bodies any hold move picks up', space: 'field', at: pt(0.5, 6), reach: ['narrow', 'large', 'xl'] },
];

/** the first checkpoint: the familiar range's core on a 96 × 80 m plan */
export const RANGE_SLICE: AuthoredMap = {
  id: 'range-slice',
  name: 'Training Range (slice)',
  physical: RANGE_PHYSICAL,
  style: 'meadow',
  liquids: { water: 'tide' },
  ir: {
    plan: { x0: c(-48), z0: c(-40), x1: c(48), z1: c(40) },
    spaces: [
      { id: 'field', role: 'combat', tags: ['cover-zone'], rect: { x0: c(-48), z0: c(-40), x1: c(48), z1: c(40) }, floor: 0, ceiling: null, medium: 'air', surface: 'ground' },
      { id: 'terrace', role: 'vantage', tags: [], rect: { x0: c(-34), z0: c(-22), x1: c(-18), z1: c(-4) }, floor: c(2), ceiling: null, medium: 'air', surface: 'ground' },
      { id: 'pond', role: 'transit', tags: [], rect: { x0: c(18), z0: c(20), x1: c(34), z1: c(32) }, floor: c(-1.2), ceiling: c(-0.25), medium: 'water', surface: 'bed', side: 'soil' },
      // the jump block (owner, G1a answer 3: 1.45 m, from today's 1.5 m): a space, so its station stands on its top
      { id: 'jump-block', role: 'vantage', tags: [], rect: { x0: c(20), z0: c(-16), x1: c(30), z1: c(-8) }, floor: c(1.45), ceiling: null, medium: 'air', surface: 'ground' },
    ],
    portals: [],
    links: [
      // the stair flight against the terrace's south face: 2.00 m between its cheeks (the `any` rung), 4 m of run
      { id: 'terrace-stairs', kind: 'stairs', a: 'field', b: 'terrace', rect: { x0: c(-28), z0: c(-4), x1: c(-26), z1: c(0) }, rise: 'n', from: 0, to: c(2), surface: 'rock' },
    ],
    blocks: [],
    pieces: ROCKS,
    volumes: [],
    terrain: [],
    stations: SLICE_STATIONS,
    markers: [
      { kind: 'spawn', space: 'field', at: pt(0, 10), name: 'spawn-point' },
      ...TARGETS, ...THROWABLES,
      { kind: 'landmark', space: 'field', at: pt(0, -6), name: 'landmark-target-field' },
    ],
  },
};

/** the authored maps a run can play with rules.world.source 'mesh' (rules.world.map) */
export const AUTHORED_MAPS: Record<string, AuthoredMap> = {
  'range-slice': RANGE_SLICE,
};
