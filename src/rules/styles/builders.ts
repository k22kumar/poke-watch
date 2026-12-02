// The render-side mesh builders' registry (docs/WORLDGEN3D.md Q14.1 and Q23 "Registries": ids in src/rules, a Record of
// implementations in src/render/world3d/builders.ts; task G1b). Which builder skins which piece, and the kit's visual
// tolerance. Render data, never hashed.
import type { SkinKind } from '../../world/presentation';

export const MESH_BUILDERS = [
  'kit-box', 'kit-ramp', 'kit-stairs', 'facet-rock', 'facet-wood', 'tree', 'hedge', 'rail', 'pillar',
  'tuft', 'backdrop-tree', 'tall-grass', 'station-plate',
] as const;
export type BuilderId = (typeof MESH_BUILDERS)[number];

/** a kit piece's builder by its skin kind (archetype pieces go by ARCHETYPE_BUILDER) */
export const KIT_BUILDER: Record<Exclude<SkinKind, 'archetype'>, BuilderId> = {
  floor: 'kit-box', wall: 'kit-box', roof: 'kit-box', block: 'kit-box', cheek: 'kit-box', ramp: 'kit-ramp', stairs: 'kit-stairs',
};

/** an archetype's builder (src/rules/archetypes.ts) */
export const ARCHETYPE_BUILDER: Record<string, BuilderId> = {
  rock: 'facet-rock', boulder: 'facet-rock', stump: 'facet-wood', log: 'facet-wood', tree: 'tree', hedge: 'hedge', rail: 'rail', pillar: 'pillar',
};

/** a dressing archetype's builder (src/world/gen/dress.ts writes these ids) */
export const DRESSING_BUILDER: Record<string, BuilderId> = { flowers: 'tuft', 'backdrop-tree': 'backdrop-tree' };

/**
 * The kit pieces' visual tolerance (m): how far a kit piece's drawn surface may stand from its collider's (a chamfer on
 * an exposed edge, a stair's tread about the slope it collides as). Kit pieces have no archetype record, so no
 * per-piece tolerance; this is the archetypes' smallest (the rail's 0.05). Decided without asking (G1b, D10).
 */
export const KIT_TOLERANCE = 0.05;

/** stair treads: the drawn rise per step (m), at most twice the kit tolerance so a tread stays within it of the slope */
export const STAIR_RISE = 0.1;

/** the tree's canopy (above everything's clear height, Q15.9; dressing above reach): its bottom over the trunk's top and
 *  its size (m) */
export const CANOPY = { gap: 0.05, width: 2.6, height: 2.2 };

/** station plates (owner's answer 2): low, never cover (under the decoration limit, G1a answer 4) */
export const PLATE = { radius: 1.1, thick: 0.05, glyph: 0.03, stroke: 0.08 };

/** a halo emitter's lamp (Q17.8, Q18.9: baked into the lamp channel): colour (sRGB) and intensity; provisional */
export const HALO = { colour: [1, 0.82, 0.55] as [number, number, number], intensity: 1.2 };

/** tall grass (a concealment volume, Q15.4 `screen`): blades per m² and their width (m) */
export const TALL_GRASS = { density: 7, width: 0.16 };
