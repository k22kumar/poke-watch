// The 3D training range as authored space IR (docs/WORLDGEN3D.md Q22; task G1a; docs/tasks/G1a.md). Every number is in
// lattice cells (rules.gen.lattice, 0.05 m: 20 to the metre). The familiar areas keep today's places (owner, G1a answer
// 1): the spawn at (0, 10), the firing field north of it with the targets, the terrace with its stairs to the west, the
// jump block to the east, the pond to the south-east, the tall grass west of the spawn and the throwables beside it.
//
// The slice (`RANGE_SLICE`) is the owner's first checkpoint (2026-11-28): enough of the range to spawn, walk, jump, swim,
// hit a dummy and throw a loose object through the normal match entry point, before the full station list.
import type { AuthoredMap, IRMarker, IRPiece, IRStation, Lat } from '../../world/ir';
import { SHAPEGROUND } from './shapeground';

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

// ---- the full range (docs/WORLDGEN3D.md Q22.4; owner, G1a answers 1–4) -----------------------------------------
// 128 × 128 m, the ceiling (answer 1). The familiar core keeps the slice's places; the new stations stand round it in
// areas grouped by theme: movement on the west edge, size and clearance and the camera rooms on the north edge, water in
// the pond's tiers and the east channel, hazards and the future abilities' stations on the south edge, off the practice
// route (answer 2). A station whose behaviour waits for a later task names it (`waits`).

const ALL: IRStation['reach'] = ['narrow', 'large', 'xl'];
const PEN = { walls: ['n', 's', 'e', 'w'] as ('n' | 's' | 'e' | 'w')[], thick: c(0.4), wall: 'wall' as const, roof: 'roof' as const };
const rect = (x0: number, z0: number, x1: number, z1: number) => ({ x0: c(x0), z0: c(z0), x1: c(x1), z1: c(z1) });
/** a smooth mound on a terrain patch of nx × nz 1 m cells, `peak` m high, 0 on its edge, heights in lattice cells */
function mound(nx: number, nz: number, peak: number): number[] {
  const out: number[] = [];
  for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) {
    const u = (2 * i) / nx - 1, v = (2 * j) / nz - 1, w = 1 - u * u - v * v;
    out.push(w > 0 ? Math.round(c(peak) * w) : 0);
  }
  return out;
}

const RANGE_STATIONS: IRStation[] = [
  ...SLICE_STATIONS.filter((s) => s.id !== 'pond'),
  // the core's additions
  { id: 'tall-grass', rule: 'tall grass hides a body on screen and in the sim (a concealment volume); Fire burns it', space: 'field', at: pt(-12, 21), reach: ALL, waits: 'I4 (concealment and burning)', cue: 'concealment' },
  { id: 'pond-wade', rule: 'the wade tier: 0.30 m deep', space: 'pond-wade', at: pt(20, 26), reach: [], needs: ['wade'], waits: 'I4 (wading, Q9)', cue: 'wade' },
  { id: 'pond-swim', rule: 'the swim tier: swimming at the surface (the tile model\'s liquid rule until I4: D15)', space: 'pond-swim', at: pt(26, 26), reach: [], needs: ['swim'] },
  { id: 'pond-dive', rule: 'the dive tier: 3.00 m deep', space: 'pond-dive', at: pt(32, 26), reach: [], needs: ['dive'], waits: 'dive (after X1c)', cue: 'dive' },
  // movement (west)
  { id: 'ramp', rule: 'a required-route ramp at most grade 0.5, 5.00 m wide', space: 'ramp-deck', at: pt(-57, -30), reach: ALL },
  { id: 'step', rule: 'a 0.45 m step every Pokémon walks up', space: 'step-45', at: pt(-59, -9), reach: ALL },
  { id: 'wall', rule: 'a 1.40 m wall no Pokémon walks up; a jump clears it', space: 'wall-140', at: pt(-59, 1), reach: [], refuse: ALL, needs: ['jump'] },
  { id: 'hills', rule: 'continuous terrain: every slope walkable (at most 40°)', space: 'hills', at: pt(-56, 24), reach: ALL },
  // size, clearance, cover and the camera (north)
  { id: 'cover-rungs', rule: 'the cover ladder: 1.45, 2.00 and 3.70 m', space: 'field', at: pt(-52.5, -47), reach: ALL },
  { id: 'gap-narrow', rule: 'a 1.20 m gap admits the narrow group (Tiny, Small, Medium) and refuses Large', space: 'pen-narrow', at: pt(-37, -57), reach: ['narrow'], refuse: ['large', 'xl'] },
  { id: 'gap-large', rule: 'a 1.60 m gap admits Large and refuses Extra Large', space: 'pen-large', at: pt(-25, -57), reach: ['narrow', 'large'], refuse: ['xl'] },
  { id: 'gap-any', rule: 'a 2.00 m gap admits every body', space: 'pen-any', at: pt(-13, -57), reach: ALL },
  { id: 'low-ceiling', rule: 'a 2.00 m ceiling admits Large and refuses Extra Large', space: 'low-room', at: pt(2, -58), reach: ['narrow', 'large'], refuse: ['xl'] },
  { id: 'high-ceiling', rule: 'a 3.70 m ceiling admits every body, giants at the cap included', space: 'high-room', at: pt(14, -58), reach: ALL },
  { id: 'narrow-tunnel', rule: 'a 1.20 m tunnel for the narrow group (owner, G1a answer 6; a Tiny/Small-only tunnel is F141)', space: 'tunnel-nook', at: pt(25, -59), reach: ['narrow'], refuse: ['large', 'xl'] },
  { id: 'camera-room', rule: 'a camera-clearance room: short side 10.40 m (at least 10.18), ceiling 3.70 m (at least 3.66)', space: 'camera-room', at: pt(39.2, -56), reach: ALL },
  { id: 'camera-corridor', rule: 'a 5.00 m transit corridor, 3.70 m clear: the camera pulls in', space: 'camera-corridor', at: pt(52.5, -58), reach: ALL },
  // water (east)
  { id: 'underwater-passage', rule: 'a submerged passage with an air pocket', space: 'channel-n', at: pt(54, 5), reach: [], needs: ['dive'], waits: 'dive (after X1c)', cue: 'dive' },
  // hazards and the future abilities (south, off the practice route)
  { id: 'breakables', rule: 'one breakable per strength tier: a stump, a log, a tree', space: 'field', at: pt(-50, 46), reach: ALL, waits: 'I4 (breaking)', cue: 'breaking' },
  { id: 'timed-hazard', rule: 'a timed hazard on a schedule with a warning', space: 'field', at: pt(-33, 54), reach: ALL, waits: 'I4 (timed hazards)', cue: 'hazards' },
  { id: 'lethal-edge', rule: 'a railed edge over a kill volume: the rail stops walkers, shots and sight pass', space: 'field', at: pt(-18, 45), reach: ALL },
  { id: 'feature', rule: 'one stateful feature', space: 'feature-pad', at: pt(-3, 49), reach: ALL, waits: 'stateful features (after X1c)', cue: 'features' },
  { id: 'spawn-barrier', rule: 'a team spawn barrier: the other team is stopped, shots and sight pass', space: 'field', at: pt(9, 58), reach: ALL, waits: 'G2b (the spawn barrier)', cue: 'barrier' },
  { id: 'item', rule: 'an item candidate', space: 'field', at: pt(16, 47), reach: ALL, waits: 'items (after X1c)', cue: 'items' },
  { id: 'sandbox', rule: 'open ground for temporary objects and elemental reactions', space: 'sandbox', at: pt(30, 52), reach: ALL, waits: 'I4 (temporary objects)', cue: 'objects' },
  { id: 'soft-soil', rule: 'soft soil a burrower travels under', space: 'soil', at: pt(46, 48), reach: ALL, waits: 'burrow (after X1c)', cue: 'burrow' },
  { id: 'burrow-exit', rule: 'an underpass only a burrower reaches: its emergence patch and refill node', space: 'burrow-pen', at: pt(56, 48), reach: [], needs: ['burrow'], waits: 'burrow (after X1c)', cue: 'burrow' },
  { id: 'climb', rule: 'a climbable 3.70 m wall to a shelf', space: 'climb-shelf', at: pt(46, 59), reach: [], needs: ['climb'], waits: 'climb (after X1c)', cue: 'climb' },
  { id: 'flight-course', rule: 'a flight course under the flight cap', space: 'field', at: pt(52, 56), reach: ALL, waits: 'flight (after X1c)', cue: 'flight' },
  { id: 'flight-perch', rule: 'a refill perch only a flyer reaches', space: 'flight-perch', at: pt(58, 59), reach: [], needs: ['fly'], waits: 'flight (after X1c)', cue: 'flight' },
  { id: 'cave', rule: 'a small SDF cave, added with the cave builder', space: 'field', at: pt(-60, 58), reach: ALL, waits: 'the cave builder (ROADMAP F102)', cue: 'cave' },
];

const RANGE_MARKERS: IRMarker[] = [
  ...RANGE_SLICE.ir.markers,
  { kind: 'item', space: 'field', at: pt(16, 49), name: 'item-1', value: 1 },
  { kind: 'anchor', space: 'burrow-pen', at: pt(55, 46), name: 'burrow-emerge' },
  { kind: 'anchor', space: 'burrow-pen', at: pt(58, 50), name: 'burrow-refill' },
];

export const RANGE3D: AuthoredMap = {
  id: 'range',
  name: 'Training Range',
  physical: RANGE_PHYSICAL,
  style: 'meadow',
  liquids: { water: 'tide' },
  ir: {
    plan: rect(-64, -64, 64, 64),
    spaces: [
      { id: 'field', role: 'combat', tags: ['cover-zone'], rect: rect(-64, -64, 64, 64), floor: 0, ceiling: null, medium: 'air', surface: 'ground' },
      // the familiar core
      { id: 'terrace', role: 'vantage', tags: [], rect: rect(-34, -22, -18, -4), floor: c(2), ceiling: null, medium: 'air', surface: 'ground' },
      { id: 'jump-block', role: 'vantage', tags: [], rect: rect(20, -16, 30, -8), floor: c(1.45), ceiling: null, medium: 'air', surface: 'ground' },
      { id: 'pond-wade', role: 'transit', tags: [], rect: rect(18, 20, 22, 32), floor: c(-0.55), ceiling: c(-0.25), medium: 'water', surface: 'bed', side: 'soil' },
      { id: 'pond-swim', role: 'transit', tags: [], rect: rect(22, 20, 30, 32), floor: c(-1.2), ceiling: c(-0.25), medium: 'water', surface: 'bed', side: 'soil' },
      { id: 'pond-dive', role: 'transit', tags: [], rect: rect(30, 20, 34, 32), floor: c(-3.25), ceiling: c(-0.25), medium: 'water', surface: 'bed', side: 'soil' },
      // movement
      { id: 'ramp-deck', role: 'vantage', tags: [], rect: rect(-62, -34, -52, -26), floor: c(2), ceiling: null, medium: 'air', surface: 'floor' },
      { id: 'step-45', role: 'transit', tags: [], rect: rect(-62, -12, -56, -6), floor: c(0.45), ceiling: null, medium: 'air', surface: 'floor' },
      { id: 'wall-140', role: 'vantage', tags: [], rect: rect(-62, -2, -56, 4), floor: c(1.4), ceiling: null, medium: 'air', surface: 'floor' },
      { id: 'hills', role: 'transit', tags: [], rect: rect(-64, 12, -48, 36), floor: 0, ceiling: null, medium: 'air', surface: 'ground', terrain: 'hills' },
      // size and clearance
      { id: 'pen-narrow', role: 'hidden', tags: [], rect: rect(-40, -60, -34, -54), floor: 0, ceiling: null, medium: 'air', surface: 'path', enclosure: PEN },
      { id: 'pen-large', role: 'hidden', tags: [], rect: rect(-28, -60, -22, -54), floor: 0, ceiling: null, medium: 'air', surface: 'path', enclosure: PEN },
      { id: 'pen-any', role: 'hidden', tags: [], rect: rect(-16, -60, -10, -54), floor: 0, ceiling: null, medium: 'air', surface: 'path', enclosure: PEN },
      { id: 'low-room', role: 'hidden', tags: [], rect: rect(-2, -62, 6, -54), floor: 0, ceiling: c(2), medium: 'air', surface: 'floor', enclosure: PEN },
      { id: 'high-room', role: 'combat', tags: [], rect: rect(10, -62, 18, -54), floor: 0, ceiling: c(3.7), medium: 'air', surface: 'floor', enclosure: PEN },
      { id: 'tunnel', role: 'transit', tags: [], rect: rect(24.4, -56, 25.6, -44), floor: 0, ceiling: c(2), medium: 'air', surface: 'path', enclosure: { ...PEN, walls: ['e', 'w'] } },
      { id: 'tunnel-nook', role: 'hidden', tags: [], rect: rect(22, -62, 28, -56), floor: 0, ceiling: null, medium: 'air', surface: 'path', enclosure: PEN },
      { id: 'camera-room', role: 'combat', tags: ['camera-clearance'], rect: rect(34, -62, 44.4, -50), floor: 0, ceiling: c(3.7), medium: 'air', surface: 'floor', enclosure: PEN },
      { id: 'camera-corridor', role: 'transit', tags: [], rect: rect(50, -62, 55, -46), floor: 0, ceiling: c(3.7), medium: 'air', surface: 'floor', enclosure: { ...PEN, walls: ['n', 'e', 'w'] } },
      // water
      { id: 'channel-n', role: 'transit', tags: [], rect: rect(52, 0, 56, 10), floor: c(-3.75), ceiling: c(-0.25), medium: 'water', surface: 'bed', side: 'rock' },
      { id: 'channel-mid', role: 'hidden', tags: [], rect: rect(52, 10, 56, 20), floor: c(-3.75), ceiling: c(-0.25), medium: 'water', surface: 'bed', side: 'rock' },
      { id: 'channel-s', role: 'transit', tags: [], rect: rect(52, 20, 56, 30), floor: c(-3.75), ceiling: c(-0.25), medium: 'water', surface: 'bed', side: 'rock' },
      // hazards and the future abilities
      { id: 'pit', role: 'hidden', tags: [], rect: rect(-22, 48, -14, 56), floor: c(-4), ceiling: null, medium: 'air', surface: 'rock', side: 'cliff' },
      { id: 'feature-pad', role: 'landmark', tags: [], rect: rect(-6, 46, 0, 52), floor: 0, ceiling: null, medium: 'air', surface: 'path' },
      { id: 'sandbox', role: 'combat', tags: [], rect: rect(22, 44, 38, 60), floor: 0, ceiling: null, medium: 'air', surface: 'path' },
      { id: 'soil', role: 'transit', tags: ['soft-soil'], rect: rect(42, 44, 50, 52), floor: 0, ceiling: null, medium: 'air', surface: 'soil' },
      { id: 'burrow-pen', role: 'hidden', tags: ['soft-soil'], rect: rect(52, 44, 60, 52), floor: 0, ceiling: null, medium: 'air', surface: 'soil', enclosure: PEN },
      { id: 'climb-shelf', role: 'vantage', tags: [], rect: rect(42, 56, 50, 62), floor: c(3.7), ceiling: null, medium: 'air', surface: 'rock', side: 'cliff' },
      { id: 'flight-perch', role: 'vantage', tags: [], rect: rect(56, 57, 60, 61), floor: c(3.7), ceiling: null, medium: 'air', surface: 'rock', side: 'cliff' },
    ],
    portals: [
      { id: 'pen-narrow-door', a: 'pen-narrow', b: 'field', kind: 'opening', edge: 's', at: c(-37), width: 'narrow', height: 'all' },
      { id: 'pen-large-door', a: 'pen-large', b: 'field', kind: 'opening', edge: 's', at: c(-25), width: 'large', height: 'all' },
      { id: 'pen-any-door', a: 'pen-any', b: 'field', kind: 'opening', edge: 's', at: c(-13), width: 'any', height: 'all' },
      { id: 'low-room-door', a: 'low-room', b: 'field', kind: 'door', edge: 's', at: c(2), width: 'fight', height: 'large' },
      { id: 'high-room-door', a: 'high-room', b: 'field', kind: 'door', edge: 's', at: c(14), width: 'fight', height: 'all' },
      { id: 'tunnel-nook-door', a: 'tunnel-nook', b: 'tunnel', kind: 'opening', edge: 's', at: c(25), width: 'narrow', height: 'large' },
      { id: 'camera-room-door', a: 'camera-room', b: 'field', kind: 'door', edge: 's', at: c(39.2), width: 'fight', height: 'all' },
    ],
    links: [
      ...RANGE_SLICE.ir.links,
      // the required-route ramp to the west deck: 5.00 m between its cheeks (the `fight` rung), grade 0.25
      { id: 'deck-ramp', kind: 'ramp', a: 'field', b: 'ramp-deck', rect: rect(-59.5, -26, -54.5, -18), rise: 'n', from: 0, to: c(2), surface: 'path' },
    ],
    blocks: [
      // the cover ladder (Q15b), each 3 m wide
      { id: 'cover-145', space: 'field', rect: rect(-60, -51, -57, -50), top: c(1.45), surface: 'cover', side: 'cover' },
      { id: 'cover-200', space: 'field', rect: rect(-54, -51, -51, -50), top: c(2), surface: 'cover', side: 'cover' },
      { id: 'cover-370', space: 'field', rect: rect(-48, -51, -45, -50), top: c(3.7), surface: 'cover', side: 'cover' },
      // the underwater passage: submerged slabs over the channel (underside 1.00 m under the field, 0.75 m under the
      // surface) either side of an air pocket under a kiosk whose roof stands 1.00 m over the field
      { id: 'passage-slab-n', space: 'channel-mid', rect: rect(52, 10, 56, 14), bottom: c(2.75), top: c(3.75), surface: 'ground', side: 'rock', walk: true },
      { id: 'passage-slab-s', space: 'channel-mid', rect: rect(52, 16, 56, 20), bottom: c(2.75), top: c(3.75), surface: 'ground', side: 'rock', walk: true },
      { id: 'kiosk-roof', space: 'channel-mid', rect: rect(51.6, 13.6, 56.4, 16.4), bottom: c(4.75), top: c(5.2), surface: 'roof', side: 'wall' },
      { id: 'kiosk-w', space: 'field', rect: rect(51.6, 13.6, 52, 16.4), top: c(1.45), surface: 'wall', side: 'wall' },
      { id: 'kiosk-e', space: 'field', rect: rect(56, 13.6, 56.4, 16.4), top: c(1.45), surface: 'wall', side: 'wall' },
      { id: 'kiosk-n', space: 'channel-mid', rect: rect(52, 13.6, 56, 14), bottom: c(3.75), top: c(4.75), surface: 'wall', side: 'wall' },
      { id: 'kiosk-s', space: 'channel-mid', rect: rect(52, 16, 56, 16.4), bottom: c(3.75), top: c(4.75), surface: 'wall', side: 'wall' },
    ],
    pieces: [
      ...ROCKS,
      // one breakable per strength tier (Q22a)
      { id: 'breakable-stump', archetype: 'stump', space: 'field', at: pt(-56, 50), turn: 0 },
      { id: 'breakable-log', archetype: 'log', space: 'field', at: pt(-50, 50), turn: 0 },
      { id: 'breakable-tree', archetype: 'tree', space: 'field', at: pt(-44, 50), turn: 0 },
      // the lethal edge's rails (Q21.4: a grate at least 0.80 m high), two to a side round the pit
      ...[-20, -16].flatMap((x, i) => [
        { id: `rail-n${i}`, archetype: 'rail', space: 'field', at: pt(x, 47.9), turn: 0 as const },
        { id: `rail-s${i}`, archetype: 'rail', space: 'field', at: pt(x, 56.1), turn: 0 as const },
      ]),
      ...[50, 54].flatMap((z, i) => [
        { id: `rail-w${i}`, archetype: 'rail', space: 'field', at: pt(-22.1, z), turn: 1 as const },
        { id: `rail-e${i}`, archetype: 'rail', space: 'field', at: pt(-13.9, z), turn: 1 as const },
      ]),
    ],
    volumes: [
      { id: 'tall-grass', kind: 'concealment', rect: rect(-14, 16, -10, 19), y0: 0, y1: c(1.45) },
      { id: 'timed-hazard', kind: 'hazard', rect: rect(-36, 46, -30, 52), y0: 0, y1: c(2), element: 'blaze', schedule: 'range-vent' },
      { id: 'pit-kill', kind: 'kill', rect: rect(-22, 48, -14, 56), y0: c(-4), y1: c(-2) },
      { id: 'spawn-barrier', kind: 'barrier', rect: rect(6, 44, 12, 56), y0: 0, y1: c(3.7), team: 'A' },
    ],
    terrain: [{ id: 'hills', rect: rect(-64, 12, -48, 36), heights: mound(16, 24, 2), surface: 'ground' }],
    stations: RANGE_STATIONS,
    markers: RANGE_MARKERS,
  },
};

/** the authored maps a run can play with rules.world.source 'mesh' (rules.world.map) */
export const AUTHORED_MAPS: Record<string, AuthoredMap> = {
  range: RANGE3D,
  'range-slice': RANGE_SLICE,
  // the shape system's test ground (task SH2; src/rules/maps/shapeground.ts): it loads only with the shape switch
  shapeground: SHAPEGROUND,
};
