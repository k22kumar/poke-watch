// The world's contact vocabulary (moved from sim/spatial.ts, task C2): the contact kinds, contact and query flags, the
// tie-break rank, the first-hit record and the cast scratch that src/physics, the sim's actor queries (sim/spatial.ts)
// and the page share, so world and physics code never import src/sim. (The tile map's column model, its casts and the
// map-only sight tests went at X1b-3 with the tile World: the physics bridge answers every world cast.)

/** contact kinds (bits; the bit order is the tie-break order) */
export const SK = { bounds: 1, wall: 2, deck: 4, terrain: 8, liquid: 16, body: 32, player: 64, enemy: 128 } as const;
export const SK_WORLD = SK.bounds | SK.wall | SK.deck | SK.terrain | SK.liquid;

/** contact flags */
export const CF = { block: 1, pierced: 2, overlap: 4, initial: 8, seal: 16 } as const;
/** query flags */
export const QF = {
  /** world solids that already contain the start point are ignored (a muzzle poking into a wall it is leaving) */
  skipInitialWorld: 1,
  /** include enemies inside their spawn guard (rules.spatial.spawnGuard) */
  spawning: 2,
  /** overlaps only: drop actors with no line of sight (MASK.los ∩ mask) from the query centre to their centre */
  sight: 4,
  /** foliage (colliders whose material does not block shots) is open air (Phase 2C; rules.aim.foliageCover) */
  foliage: 8,
  /** wall props are solid only up to their top (R1b); bare walls stay infinite */
  tops: 16,
} as const;
/** the query flags a world test carries through to an internal cast (segmentClear, an overlap's sight line) */
export const QF_WORLD = QF.foliage | QF.tops;

export const RANK = new Uint8Array(256);
for (let b = 0; b < 8; b++) RANK[1 << b] = b;

/** one contact, for the first-hit queries */
export class RayHit {
  t = Infinity;
  x = 0; y = 0; z = 0;
  nx = 0; ny = 0; nz = 0;
  kind = 0; id = -1; flags = 0;
}

// ---------------------------------------------------------------------------------------------------- scratch
// Every double one internal step hands to the next lives in F: V8 boxes a double written to a module variable or passed
// to a call it does not inline (a heap allocation each time), so the internal helpers take small integers only and read
// and write their numbers here. Slots 0–8 hold the cast; 30–58 belong to sim/spatial.ts's actor queries.
export const F = new Float64Array(64);
// the cast: origin, unit direction, length, world radius and half-height
export const OX = 0, OY = 1, OZ = 2, DX = 3, DY = 4, DZ = 5, MAXT = 6, RAD = 7, HH = 8;
