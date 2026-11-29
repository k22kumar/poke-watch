// Archetypes (docs/WORLDGEN3D.md Q15, Q17, Q23.7; task G1a): one record per kind of placed thing, declaring its gameplay
// proxy and its visual envelope, never a mesh. `emit` builds colliders from the proxy only (Q15.3); G1b builds the
// visuals inside the envelope (the proxy grown and shrunk by `tolerance`, Q15.7).
//
// Proxy: 1–4 boxes in metres about the piece's plan centre, standing on the space's floor. Plan extents are scaled by the
// exaggeration (rules.gen.exaggeration, or the archetype's own) and rounded up to the lattice; heights are not scaled and
// must be legal tops (src/rules/envelope.ts topFault: the cover ladder, a walked step, or ≥ 3.70 m). Colliders stay
// axis-aligned (the physics world builds no yawed box): a piece's quarter turn swaps its plan extents.
//
// Kinds (Q15.4): solid stops bodies, shots and sight; foliage stops bodies and sight; grate stops bodies only. (screen is
// a concealment volume and dressing has no collider: neither is a gameplay-tier archetype here.)
import type { MaterialRole } from './materialroles';

export type ArchetypeKind = 'solid' | 'foliage' | 'grate';

export interface ProxyBox {
  /** offset of the box's plan centre from the piece's (m) */
  dx: number; dz: number;
  /** plan size before exaggeration (m) */
  w: number; d: number;
  /** top above the floor (m): a legal top */
  h: number;
  /** the box's bottom above the floor (m; default 0: it stands on the floor) */
  y?: number;
}

export interface Archetype {
  id: string;
  kind: ArchetypeKind;
  proxy: ProxyBox[];
  /** the top faces' role and the side faces' (the collider takes `side`: the dominant role, Q16.5) */
  top: MaterialRole;
  side: MaterialRole;
  /** the visual envelope's tolerance (m; Q15.7b: at most 0.10) */
  tolerance: number;
  /** this archetype's own exaggeration of plan extents (Q23.7; default rules.gen.exaggeration) */
  exaggeration?: number;
  /** a breakable (Q21.8): its strength tier (one per tier on the range, Q22a); breaking is I4's */
  breakable?: { tier: 1 | 2 | 3 };
}

export const ARCHETYPES: Record<string, Archetype> = {
  /** a cover rock at the narrow group's rung (owner, G1a answer 3: 1.45 m, small and medium bodies hide, larger show
   *  their tops, a jump reaches it) */
  rock: { id: 'rock', kind: 'solid', proxy: [{ dx: 0, dz: 0, w: 1.6, d: 1.2, h: 1.45 }], top: 'rock', side: 'rock', tolerance: 0.1 },
  /** a boulder at the Large rung */
  boulder: { id: 'boulder', kind: 'solid', proxy: [{ dx: 0, dz: 0, w: 2.4, d: 2.0, h: 2.0 }], top: 'rock', side: 'rock', tolerance: 0.1 },
  /** a cut stump, standable (a walked step): its top is endgrain, its sides trunk (F111) */
  stump: { id: 'stump', kind: 'solid', proxy: [{ dx: 0, dz: 0, w: 0.8, d: 0.8, h: 0.45 }], top: 'endgrain', side: 'trunk', tolerance: 0.1, breakable: { tier: 1 } },
  /** a fallen log at the narrow rung, its cut top endgrain (F111) */
  log: { id: 'log', kind: 'solid', proxy: [{ dx: 0, dz: 0, w: 2.8, d: 0.9, h: 1.45 }], top: 'endgrain', side: 'trunk', tolerance: 0.1, breakable: { tier: 2 } },
  /** a tree: its trunk is solid to the clear height of everything (3.70 m), its canopy is dressing above reach (G1b) */
  tree: { id: 'tree', kind: 'solid', proxy: [{ dx: 0, dz: 0, w: 0.8, d: 0.8, h: 3.7 }], top: 'trunk', side: 'trunk', tolerance: 0.1, exaggeration: 1, breakable: { tier: 3 } },
  /** a hedge: stops bodies and sight, shots pass (Q15.4 foliage) */
  hedge: { id: 'hedge', kind: 'foliage', proxy: [{ dx: 0, dz: 0, w: 3.0, d: 0.8, h: 1.45 }], top: 'foliage', side: 'foliage', tolerance: 0.1 },
  /** a railing: stops walkers, shots and sight pass (Q15.4 grate; Q21.4 a lethal edge's rail is at least 0.80 m) */
  rail: { id: 'rail', kind: 'grate', proxy: [{ dx: 0, dz: 0, w: 4.0, d: 0.2, h: 1.45 }], top: 'trim', side: 'trim', tolerance: 0.05, exaggeration: 1 },
  /** a pillar at everything's clear height */
  pillar: { id: 'pillar', kind: 'solid', proxy: [{ dx: 0, dz: 0, w: 1.0, d: 1.0, h: 3.7 }], top: 'wall', side: 'wall', tolerance: 0.1 },
};

export const archetypeOf = (id: string): Archetype => {
  const a = ARCHETYPES[id];
  if (!a) throw new Error(`archetypes: no archetype '${id}'`);
  return a;
};
