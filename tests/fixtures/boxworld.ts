// Box worlds (task X1b-3): a mesh world (src/sim/meshworld.ts) over hand-made axis boxes and liquids, on Rapier, with no
// run and no navigation. They replace the private tile worlds the movement tests built ("a flat plain at 0 whose tiles
// from x = 0 east are raised by `rise`") with the same shapes as exact boxes, so a step of any height can be measured:
// the G1a kit (tests/fixtures/testmaps.ts) refuses heights within 0.1 m of a size class's. The partner's body moves
// through the world's `mover`, the character controller, as on every map. A box is terrain to the queries unless it
// says otherwise; a box with a bottom above the floor is a slab (a deck). Free a world with `dispose(W)`.
import { defaultRules, type Rules } from '../../src/rules/defaults';
import { BIOMES } from '../../src/rules/stages';
import { PhysicsBridge } from '../../src/sim/physseam';
import { MeshWorld } from '../../src/sim/meshworld';
import type { GenReport } from '../../src/world/gen';
import type { BoxCollider, WorldModel } from '../../src/world/model';

/** a box, in metres: its plan rectangle, its top and, for a slab, its bottom (else it stands on the floor) */
export interface Slab { x0: number; z0: number; x1: number; z1: number; top: number; bottom?: number; kind?: 'terrain' | 'wall' | 'deck' }
/** a liquid: its plan rectangle, its bed (the box's bottom) and its surface */
export interface Pool { x0: number; z0: number; x1: number; z1: number; bed: number; level: number; element?: 'tide' | 'blaze' }

/** the floor every standing box rises from (m; the tile adapter's) */
export const BOX_FLOOR = -1;

export function boxWorld(slabs: Slab[], o: { half?: number; liquids?: Pool[]; rules?: Rules; spawn?: [number, number] } = {}): MeshWorld {
  const half = o.half ?? 56, rules = o.rules ?? defaultRules, [sx, sz] = o.spawn ?? [0, 0];
  let top = 0;
  // every coordinate a float32, as the tile maps' Float32Array heights were (a box's top is the height a body stands at)
  const f = Math.fround;
  const colliders: BoxCollider[] = slabs.map((q) => {
    const s = { x0: f(q.x0), z0: f(q.z0), x1: f(q.x1), z1: f(q.z1), top: f(q.top) }, y0 = q.bottom !== undefined ? f(q.bottom) : BOX_FLOOR;
    top = Math.max(top, s.top);
    return {
      shape: 'box', centre: [(s.x0 + s.x1) / 2, (y0 + s.top) / 2, (s.z0 + s.z1) / 2], half: [(s.x1 - s.x0) / 2, (s.top - y0) / 2, (s.z1 - s.z0) / 2], yaw: 0,
      material: 'stone', blocksShots: true, blocksSight: true, foliage: false, role: q.kind === 'wall' ? 'wall' : 'ground',
    };
  });
  const kinds = slabs.map((s) => s.kind ?? (s.bottom !== undefined ? 'deck' : 'terrain'));
  const model = {
    meta: { id: 'boxworld', name: 'box world', source: 'test:boxworld', seed: 0, version: 0, requestedSeed: 0 },
    bounds: { min: [-half, BOX_FLOOR, -half], max: [half, top + 8, half] },
    colliders,
    volumes: (o.liquids ?? []).map((p) => ({ kind: 'liquid' as const, box: { min: [p.x0, f(p.bed), p.z0], max: [p.x1, f(p.level), p.z1] }, level: f(p.level), element: p.element ?? 'tide', bed: f(p.bed) })),
    navInput: { positions: new Float32Array(0), indices: new Uint32Array(0), links: [], areas: new Uint8Array(0), routes: { nodes: [], edges: [] } },
    surfaces: [], markers: [{ kind: 'spawn', position: [sx, 0, sz], name: 'spawn-point' }],
    spaces: [{ id: 'field', role: 'combat', tags: [], footprint: [[-half, -half], [half, -half], [half, half], [-half, half]], floor: 0, ceiling: null, medium: 'air' }],
    portals: [], features: [], breakables: [], cells: [],
  } as unknown as WorldModel;
  return new MeshWorld(rules, model, { worldKinds: kinds } as unknown as GenReport, BIOMES.meadow, new PhysicsBridge(rules));
}

/** a plain at 0 west of x = 0 and at `east` from x = 0 on (and the other way round with `west`): the tile tests'
 *  "tiles from x = 0 east are raised by `rise`" */
export function stepWorld(east: number, west = 0, o: Parameters<typeof boxWorld>[1] = {}): MeshWorld {
  const h = o.half ?? 56;
  if (east === west) return boxWorld([{ x0: -h, z0: -h, x1: h, z1: h, top: east }], o);
  return boxWorld([{ x0: -h, z0: -h, x1: 0, z1: h, top: west }, { x0: 0, z0: -h, x1: h, z1: h, top: east }], o);
}

/** free a box world's physics (wasm memory never shrinks) */
export function dispose(W: MeshWorld): void { W.physics.dispose(); }
