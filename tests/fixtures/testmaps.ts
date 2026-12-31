// Test maps (task X1b-1, docs/tasks/X1b-1.md item 4): small authored 3D maps for tests that need a specific shape (a
// cover strip, a wall, a ledge, a slab overhead), built with the G1a kit (src/world/ir.ts: one open field and its
// blocks) and played by createRun on the 3D stack like any authored map. They replace the tile tests' private flat
// tile worlds ("a flat grass plain with one row of raised tiles"): a scene is the same boxes, in metres, round the
// origin, where the partner stands. A test map lives here, never under src/rules/maps/, and has no golden in
// tests/fixtures/worldhashes.json. It is registered by id in the dev maps (src/rules/maps BENCH_MAPS), so
// rules.world.map finds it; nothing else lists those.
import { BENCH_MAPS } from '../../src/rules/maps';
import type { AuthoredMap, IRBlock, IRPiece, Lat } from '../../src/world/ir';

const c = (m: number): Lat => Math.round(m * 20);

/** a box of a scene, in metres: its plan rectangle, its top and (an overhead slab) its bottom above the field (0). The
 *  kit refuses a top or a bottom within 0.1 m of a size class's heights (its build gates): the rungs it is made for are
 *  1.45, 2.00 and 3.70 m. A standing box is terrain to the sim's queries (SK.terrain), an overhead one a deck (SK.deck).
 *  A box with a negative top is a pit: a space whose floor is that far down, its sides the field's cliff */
export interface Box {
  x0: number; z0: number; x1: number; z1: number; top: number; bottom?: number; walk?: boolean;
  /** its faces' material role: 'rock' by default; 'cover' is solid cover, which a ray with no `lensPass` passes on
   *  the lens's side (src/rules/lenspasses.ts). A box of any role stops shots, so it stops the camera's lens */
  role?: 'rock' | 'cover' | 'wall';
}

/** the physical binding of the range (src/rules/maps/range.ts): a body meets the same materials */
const PHYSICAL: AuthoredMap['physical'] = {
  ground: 'grass', path: 'grass', soil: 'grass', rock: 'stone', cliff: 'stone', bed: 'stone',
  floor: 'stone', wall: 'stone', roof: 'stone', trim: 'wood',
  cover: 'stone', foliage: 'leaf', trunk: 'wood', endgrain: 'wood',
  objective: 'stone', hazard: 'stone',
};

/** a placed thing of the kit (src/rules/archetypes.ts: rock, boulder, stump, log, tree, hedge, rail, pillar) with its
 *  plan centre at (x, z) m: its proxy's colliders as on any map (the world's kind SK.wall) */
export interface Piece { archetype: string; x: number; z: number; turn?: 0 | 1 }

/** the box over tiles i0..i1 × j0..j1 of a tile scene whose partner stood at the centre of tile (50, 50), with the partner
 *  at the origin (tile i spans x from i − 50.5 to i − 49.5) */
export const tileBox = (i0: number, i1: number, j0: number, j1: number, top: number, bottom?: number): Box =>
  ({ x0: i0 - 50.5, x1: i1 - 49.5, z0: j0 - 50.5, z1: j1 - 49.5, top, ...(bottom !== undefined ? { bottom } : {}) });

const made = new Map<string, string>();

/** The id of the test map of these boxes on an open field (half-size `half` m, its floor at 0, the spawn at `spawn`,
 *  the origin by default: keep it off the boxes): made and registered once per process. Pass it as rules.world.map */
export function testMap(boxes: Box[], half = 40, spawn: [number, number] = [0, 0], pieces: Piece[] = []): string {
  const key = JSON.stringify([boxes, half, spawn, pieces]);
  const hit = made.get(key);
  if (hit) return hit;
  const id = `test-${made.size + 1}`;
  const pits = boxes.filter((b) => b.top < 0), solids = boxes.filter((b) => b.top >= 0);
  const blocks: IRBlock[] = solids.map((b, i) => ({
    id: `box-${i + 1}`, space: 'field', rect: { x0: c(b.x0), z0: c(b.z0), x1: c(b.x1), z1: c(b.z1) }, top: c(b.top),
    ...(b.bottom !== undefined ? { bottom: c(b.bottom) } : {}), surface: b.role ?? 'rock', side: b.role ?? 'rock', ...(b.walk ? { walk: true } : {}),
  }));
  const map: AuthoredMap = {
    id, name: `Test map ${made.size + 1}`, physical: PHYSICAL, style: 'basin', liquids: {},
    ir: {
      plan: { x0: c(-half), z0: c(-half), x1: c(half), z1: c(half) },
      spaces: [
        { id: 'field', role: 'combat', tags: [], rect: { x0: c(-half), z0: c(-half), x1: c(half), z1: c(half) }, floor: 0, ceiling: null, medium: 'air', surface: 'ground' },
        ...pits.map((b, i) => ({ id: `pit-${i + 1}`, role: 'hidden' as const, tags: [], rect: { x0: c(b.x0), z0: c(b.z0), x1: c(b.x1), z1: c(b.z1) }, floor: c(b.top), ceiling: null, medium: 'air', surface: 'ground' as const, side: 'cliff' as const })),
      ],
      portals: [], links: [], blocks, volumes: [], terrain: [],
      pieces: pieces.map((q, i): IRPiece => ({ id: `piece-${i + 1}`, archetype: q.archetype, space: 'field', at: [c(q.x), c(q.z)], turn: q.turn ?? 0 })),
      stations: [{ id: 'spawn', rule: 'the test starts here', space: 'field', at: [c(spawn[0]), c(spawn[1])], reach: ['narrow', 'large', 'xl'] }],
      markers: [{ kind: 'spawn', space: 'field', at: [c(spawn[0]), c(spawn[1])], name: 'spawn-point' }],
    },
  };
  BENCH_MAPS[id] = map;
  made.set(key, id);
  return id;
}
