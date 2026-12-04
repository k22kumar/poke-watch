// The art bench (task EA2b; docs/tasks/EA2b.md; docs/POOL_BASIN.md M2): a walkable dev map for judging the environment
// art's base (the ground's blend, contact occlusion, colour variation, the light) from the gameplay camera, with a
// Pokémon in frame. It is not the pool basin and not a collision test: its pieces are the range's plain proxies. The
// training range is untouched; this map is reached only by `?mesh=artbench` and is not in `AUTHORED_MAPS`, so the world
// gates and the replay baseline do not see it. Every number is in lattice cells (0.05 m), as the range's.
//
// What it holds, each for one reason the contact sheet reads:
//   the open meadow    the ground's colour variation and the light on a wide, plain surface
//   a worn path        the dirt's blend with the grass, a noise-broken edge (ENV_PATHS.artbench)
//   a pond with banks  the bank soil's blend at the water's edge, the foam-free shore
//   a terrace and wall the foot of a wall: contact occlusion and moss; stairs up it
//   four rocks         contact occlusion at the foot of a free-standing mass
//   trees and stumps   EA2c: the vegetation on gameplay pieces, canopies shading the meadow; plants at every foot
import type { AuthoredMap, IRMarker, IRPiece, IRStation, Lat } from '../../world/ir';

const c = (m: number): Lat => Math.round(m * 20);
const pt = (x: number, z: number): [Lat, Lat] => [c(x), c(z)];

export const BENCH_ID = 'artbench';

/** the physical binding: the same roles as the range's, so a body behaves as it does there */
const PHYSICAL: AuthoredMap['physical'] = {
  ground: 'grass', path: 'grass', soil: 'grass', rock: 'stone', cliff: 'stone', bed: 'stone',
  floor: 'stone', wall: 'stone', roof: 'stone', trim: 'wood',
  cover: 'stone', foliage: 'leaf', trunk: 'wood', endgrain: 'wood',
  objective: 'stone', hazard: 'stone',
};

const ROCKS: IRPiece[] = [[-8, 6], [9, -9], [-12, -2], [22, -4]].map(([x, z], i) => ({ id: `rock-${i + 1}`, archetype: 'rock', space: 'field', at: pt(x, z), turn: 0 }));
/** EA2c: trees and stumps, gameplay pieces on their archetypes' proxies (a tree's trunk is solid to 3.70 m, its canopy
 *  above reach; a stump is a walked step), drawn by the vegetation families (src/rules/envart.ts ENV_PIECE_FAMILY). Placed
 *  clear of the paths, the pond, the terrace, the rocks and the targets, so canopies shade the meadow and pond poses
 *  (docs/ROADMAP.md F162: the concept's foreground shade) */
const TREES: IRPiece[] = [[4, 3], [-12, 12], [14, 4], [34, 26], [-36, 4], [-4, -22], [26, -16]].map(([x, z], i) => ({ id: `tree-${i + 1}`, archetype: 'tree', space: 'field', at: pt(x, z), turn: 0 }));
const STUMPS: IRPiece[] = [[-9, 16], [18, -2]].map(([x, z], i) => ({ id: `stump-${i + 1}`, archetype: 'stump', space: 'field', at: pt(x, z), turn: 0 }));
/** EA2e: two rocks standing in the pond (concept 04's rocks in the pool), so the water has something to foam and ring round */
const POND_ROCKS: IRPiece[] = [[27, 12], [21, 18.5]].map(([x, z], i) => ({ id: `pond-rock-${i + 1}`, archetype: 'rock', space: 'pond', at: pt(x, z), turn: 0 }));
const TARGETS: IRMarker[] = [[0, -6], [8, -2], [-6, -12], [-14, 2]].map(([x, z], i) => ({ kind: 'anchor', space: 'field', at: pt(x, z), name: `target-${i + 1}` }));
const STATIONS: IRStation[] = [
  { id: 'spawn', rule: 'the match starts here', space: 'field', at: pt(0, 12), reach: ['narrow', 'large', 'xl'] },
  { id: 'terrace', rule: 'stairs climb 2.00 m', space: 'terrace', at: pt(-26, -14), reach: ['narrow', 'large', 'xl'] },
];

/** EA2e (D43, owner 2026-12-04: "real water, stepped"): a cliff band 5 m high east of the pond with a head pool on top,
 *  whose spill is the waterfall into the pond (concept 04's fall, right of the pool bank pose), and a stream of two
 *  level pools on two ledges north of the pond, stepping down 1.55 m and 0.7 m into it (concept 04 and 10's stepped
 *  stream). Each pool's surface is level with the rock it spills over. These are spaces like any other: the water step
 *  (D31 item 6) replaces level boxes with natural volumes and the look reads whichever it is given */
const WATER_SPACES: AuthoredMap['ir']['spaces'] = [
  { id: 'cliff', role: 'vantage', tags: [], rect: { x0: c(32), z0: c(10), x1: c(44), z1: c(24) }, floor: c(5), ceiling: null, medium: 'air', surface: 'ground' },
  { id: 'head-pool', role: 'transit', tags: [], rect: { x0: c(32.6), z0: c(16), x1: c(38), z1: c(20) }, floor: c(4.2), ceiling: c(5), medium: 'water', surface: 'bed', side: 'soil' },
  { id: 'ledge-1', role: 'vantage', tags: [], rect: { x0: c(25), z0: c(-8), x1: c(32), z1: c(0) }, floor: c(2), ceiling: null, medium: 'air', surface: 'ground' },
  { id: 'stream-1', role: 'transit', tags: [], rect: { x0: c(26.5), z0: c(-6.5), x1: c(30.5), z1: c(-0.4) }, floor: c(1.35), ceiling: c(2), medium: 'water', surface: 'bed', side: 'soil' },
  { id: 'ledge-2', role: 'vantage', tags: [], rect: { x0: c(25), z0: c(0), x1: c(32), z1: c(8) }, floor: c(0.45), ceiling: null, medium: 'air', surface: 'ground' },
  { id: 'stream-2', role: 'transit', tags: [], rect: { x0: c(26.5), z0: c(0), x1: c(30.5), z1: c(7.6) }, floor: c(-0.2), ceiling: c(0.45), medium: 'water', surface: 'bed', side: 'soil' },
];
/** the pond's bed (EA2e): a bowl from 0.2 m under the surface at the bank to 1.4 m in its middle, on 1 m terrain cells
 *  (a real bed: the water's depth colour reads it, as it will read the water step's beds) */
const POND_BED: number[] = (() => {
  const nx = 16, nz = 14, out: number[] = [];
  for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) {
    const u = (2 * i) / nx - 1, v = (2 * j) / nz - 1, r = Math.min(1, Math.sqrt(Math.sqrt(u * u * u * u + v * v * v * v)));
    out.push(c(-0.25 - 0.2 - 1.2 * (1 - r * r)));
  }
  return out;
})();
const WATER_LINKS: AuthoredMap['ir']['links'] = [
  { id: 'cliff-stairs', kind: 'stairs', a: 'field', b: 'cliff', rect: { x0: c(40), z0: c(0), x1: c(42), z1: c(10) }, rise: 's', from: 0, to: c(5), surface: 'rock' },
  { id: 'ledge-1-stairs', kind: 'stairs', a: 'field', b: 'ledge-1', rect: { x0: c(32), z0: c(-8), x1: c(37), z1: c(-5) }, rise: 'w', from: 0, to: c(2), surface: 'rock' },
];

export const ART_BENCH: AuthoredMap = {
  id: BENCH_ID,
  name: 'Art Bench',
  physical: PHYSICAL,
  style: 'basin',
  liquids: { water: 'tide' },
  ir: {
    plan: { x0: c(-48), z0: c(-40), x1: c(48), z1: c(40) },
    spaces: [
      { id: 'field', role: 'combat', tags: ['cover-zone'], rect: { x0: c(-48), z0: c(-40), x1: c(48), z1: c(40) }, floor: 0, ceiling: null, medium: 'air', surface: 'ground' },
      { id: 'terrace', role: 'vantage', tags: [], rect: { x0: c(-34), z0: c(-22), x1: c(-18), z1: c(-6) }, floor: c(2), ceiling: null, medium: 'air', surface: 'ground' },
      { id: 'pond', role: 'transit', tags: [], rect: { x0: c(16), z0: c(8), x1: c(32), z1: c(22) }, floor: Math.min(...POND_BED), ceiling: c(-0.25), medium: 'water', surface: 'bed', side: 'soil', terrain: 'pond-bed' },
      // EA2e (D43): the water round's real water, stepped. Every pool is a level liquid space that swims as the pond
      // does; the falls between them are drawn where a pool's edge meets a drop to a lower one (render/world3d/water.ts)
      ...WATER_SPACES,
    ],
    portals: [],
    links: [
      { id: 'terrace-stairs', kind: 'stairs', a: 'field', b: 'terrace', rect: { x0: c(-28), z0: c(-6), x1: c(-26), z1: c(-2) }, rise: 'n', from: 0, to: c(2), surface: 'rock' },
      ...WATER_LINKS,
    ],
    blocks: [],
    pieces: [...ROCKS, ...TREES, ...STUMPS, ...POND_ROCKS],
    volumes: [],
    terrain: [{ id: 'pond-bed', rect: { x0: c(16), z0: c(8), x1: c(32), z1: c(22) }, heights: POND_BED, surface: 'bed' }],
    stations: STATIONS,
    markers: [
      { kind: 'spawn', space: 'field', at: pt(0, 12), name: 'spawn-point' },
      ...TARGETS,
      { kind: 'landmark', space: 'field', at: pt(0, -6), name: 'landmark-target-field' },
    ],
  },
};

/** the fixed poses of the bench: stand at `at`, look toward `look` (metres), the view pitched down by `pitch` degrees, after the concept pictures they stand for
 *  (docs/environment-art/poses.json names the same pictures on the range). Each reads one thing of the base */
export const BENCH_POSES = [
  { id: 'b04-pool-bank', concept: '04-pool-and-waterfall', at: [6, 17], look: [20, 14], pitch: 4, reads: 'the bank soil at the water, the path meeting the grass' },
  { id: 'b04-pool-low', concept: '04-pool-and-waterfall', at: [6, 17], look: [20, 14], pitch: 0, reads: 'the same view at a low lens with a small Pokémon', species: 'tynamo' },
  { id: 'b07-wall-foot', concept: '07-root-arches', at: [-17, 2], look: [-22, -5], pitch: 10, reads: 'the wall foot: contact occlusion, moss, the lit tops of the terrace' },
  { id: 'b09-meadow', concept: '09-central-clearing', at: [-6, 20], look: [8, 2], pitch: 10, reads: 'colour variation over a wide surface, the path across it, the light' },
] as const;

/** Round 2's poses (task EA2b-R; docs/looksheet/2026-12-03-envbase2), beside the four above, fixed before any frame.
 *  `kind`: `close` reads one boundary from near; `holdout` is never looked at while tuning (the sheet's method, docs/
 *  ENVIRONMENT_ART.md 7.3), and its marks are read once, on the final build */
export const BENCH_POSES_R2 = [
  { id: 'c-path-edge', kind: 'close', concept: '09-central-clearing', at: [2, 13.5], look: [6.5, 9.5], pitch: 28, reads: 'the path\'s edge from near: sharp, ragged, its width changing' },
  { id: 'c-wall-foot', kind: 'close', concept: '07-root-arches', at: [-22, -2.5], look: [-25, -6], pitch: 6, reads: 'the wall\'s foot from near: contact, the damp band, moss on the wall\'s base, in the terrace\'s shadow' },
  { id: 'c-bank', kind: 'close', concept: '04-pool-and-waterfall', at: [11, 17.5], look: [16.3, 15], pitch: 12, reads: 'the bank from near: grass, exposed soil, wet soil, water' },
  { id: 'h-path-west', kind: 'holdout', concept: '09-central-clearing', at: [4, -2], look: [-6, 3], pitch: 8, reads: 'held out: the second path, a rock\'s foot and its shadow' },
  { id: 'h-pond-east', kind: 'holdout', concept: '04-pool-and-waterfall', at: [36, 4], look: [24, 14], pitch: 6, reads: 'held out: the pond\'s east and north banks' },
] as const;

/** The trees-and-plants sheet's new poses (task EA2c; docs/looksheet/2026-12-03-plants), fixed before any frame */
export const BENCH_POSES_EA2C = [
  { id: 'c-tree', kind: 'close', concept: '05-central-clearing', at: [9, 12], look: [14, 4], pitch: -6, reads: 'open ground under a crown: its shade, the trunk\'s foot, the plants round it' },
  { id: 'e-edge', kind: 'close', concept: '03-basin-from-above', at: [40, 14], look: [64, 14], pitch: -8, reads: 'beyond the play edge: the tall families and the great tree' },
] as const;

/** The great tree's sheet (task GT, round 2 of the great tree): from the bench's east side, from the play edge in front
 *  of it, and from far across the bench */
export const BENCH_POSES_GT = [
  { id: 'gt-east', kind: 'close', concept: '03-basin-from-above', at: [36, 4], look: [81, 14], pitch: -10, reads: 'from the bench\'s east side: the whole tree, its crown over the band' },
  { id: 'gt-edge', kind: 'close', concept: '02-root-den-and-pool', at: [46, 12], look: [81, 14], pitch: -14, reads: 'at the play edge: the trunk, the roots and the limbs under the crown' },
  { id: 'gt-far', kind: 'close', concept: '03-basin-from-above', at: [6, 10], look: [81, 14], pitch: -4, reads: 'far across the bench: the tree as the landmark over everything' },
] as const;

/** the species whose gameplay cameras the round-2 sheet uses: small, medium and large */
export const BENCH_SPECIES = { small: 'tynamo', medium: 'charmander', large: 'hariyama' } as const;

/** The water round's poses (task EA2e; docs/looksheet/2026-12-04-water), fixed before any of the sheet's frames, after
 *  concept pictures 04 and 09. `kind`: `tune` poses are looked at while tuning; `holdout` poses are not rendered until
 *  the final build (the sheet's method, docs/ENVIRONMENT_ART.md 7.3). `species` is the gameplay camera's Pokémon:
 *  small, medium and large across the set (BENCH_SPECIES) */
export const WATER_POSES = [
  { id: 'w-pool', kind: 'tune', concept: '04-pool-and-waterfall', at: [6, 17], look: [20, 14], pitch: 4, species: 'charmander', reads: 'the pool from the path, the waterfall behind' },
  { id: 'w-fall', kind: 'tune', concept: '04-pool-and-waterfall', at: [13, 21], look: [31, 16], pitch: 7, species: 'charmander', reads: 'the pool and the waterfall, concept 04\'s composition' },
  { id: 'w-bank', kind: 'tune', concept: '04-pool-and-waterfall', at: [14.5, 18], look: [22, 14], pitch: 18, species: 'charmander', reads: 'the bank from near: foam, rings, the bed through shallow water' },
  { id: 'w-stream', kind: 'tune', concept: '09-den-dam-and-waterfall', at: [21, 5], look: [29, 1], pitch: 9, species: 'hariyama', reads: 'the stream\'s two cascades and its flow' },
  { id: 'w-foot', kind: 'tune', concept: '04-pool-and-waterfall', at: [25, 25], look: [32, 17], pitch: 3, species: 'charmander', reads: 'the waterfall\'s foot: the sheet, the splash, the mist' },
  { id: 'w-low', kind: 'tune', concept: '04-pool-and-waterfall', at: [6, 17], look: [20, 14], pitch: 0, species: 'tynamo', reads: 'the pool at a low lens with a small Pokémon' },
  { id: 'h-cliff', kind: 'holdout', concept: '09-den-dam-and-waterfall', at: [40, 22], look: [24, 15], pitch: 14, species: 'hariyama', reads: 'held out: from the cliff top over the head pool\'s lip, down to the pond' },
  { id: 'h-north', kind: 'holdout', concept: '09-den-dam-and-waterfall', at: [35, -11], look: [28, -3], pitch: 8, species: 'charmander', reads: 'held out: the upper stream pool and its cascade from the north-east' },
] as const;
