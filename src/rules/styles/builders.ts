// The render-side mesh builders' registry (docs/WORLDGEN3D.md Q14.1 and Q23 "Registries": ids in src/rules, a Record of
// implementations in src/render/world3d/builders.ts; task G1b). Which builder skins which piece, and the kit's visual
// tolerance. Render data, never hashed.
import type { SkinKind } from '../../world/presentation';

export const MESH_BUILDERS = [
  'kit-box', 'kit-ramp', 'kit-stairs', 'facet-rock', 'facet-wood', 'tree', 'hedge', 'rail', 'pillar',
  'tuft', 'backdrop-tree', 'tall-grass', 'station-plate',
] as const;
/** The `concept` shape language's builders (task G1c; src/render/world3d/concept.ts and conceptdress.ts): a second
 *  list beside G1b's, because the page draws G1b's until the owner picks from the concept sheet. A builder both
 *  languages use (the ramp, the stair flight, the rail, the tall grass, the station plate) keeps its G1b id. When the
 *  owner picks, the promotion task folds the kept list into MESH_BUILDERS */
export const CONCEPT_BUILDERS = [
  // skins
  'formation', 'stone-kit', 'bark-wood', 'leaf-tree',
  // ground plants and things in reachable space, all under the decoration limit
  'leaf-clump', 'grass-tuft', 'daisies', 'fern', 'pebbles', 'nest', 'stone-ring', 'worn-patch',
  // water
  'shore-foam', 'ripple',
  // the backdrop and the ground beyond the play edge
  'basin-floor', 'cliff', 'forest-tree', 'bamboo', 'berry-tree', 'great-tree', 'waterfall', 'far-peak', 'cloud', 'ruin-pillar', 'ruin-arch',
] as const;
/** The shape system's builders (task SH2): a shape object's part, drawn from its own faces in today's plain look in both
 *  languages. A list of its own because the range has no shape objects: the test ground (?mesh=shapeground) uses it */
export const SHAPE_BUILDERS = ['part-solid'] as const;
/** G1b's ids (the `block` language) and every id */
export type BlockBuilderId = (typeof MESH_BUILDERS)[number];
export type BuilderId = BlockBuilderId | (typeof CONCEPT_BUILDERS)[number] | (typeof SHAPE_BUILDERS)[number];

/** which part's face is drawn where two shape parts' faces lie on each other, facing the same way (task SF): the larger
 *  solid's, or the smaller's */
export type PartJoinWinner = 'larger' | 'smaller';
/**
 * The joins between shape parts (task SF, src/render/world3d/joins.ts; docs/SHAPES.md 3.11): a face piece inside another
 * part, or on its boundary, is not drawn, and where two faces lie on each other facing the same way only the winner's is.
 * `winner`: the larger solid's face (a smaller part reads as set into the larger: the root bridge's path ends at its
 * terrace's edge, the terrace's ground shows over the 0.5 m the deck runs into it); 'smaller' draws the smaller part's
 * over it instead. Recorded, not asked (the brief's "can wait"): the owner sees it in the frames. `eps` (m): how far a
 * point may stand from a plane and still lie on it (the lattice is 5 cm, a cut's rounding is under 1e-12 m); `minArea`
 * (m²): a cut piece smaller than this is not drawn.
 */
export const PART_JOINS: { winner: PartJoinWinner; eps: number; minArea: number } = { winner: 'larger', eps: 1e-5, minArea: 1e-8 };

/** a kit piece's builder by its skin kind (archetype pieces go by ARCHETYPE_BUILDER) */
export const KIT_BUILDER: Record<Exclude<SkinKind, 'archetype'>, BlockBuilderId | (typeof SHAPE_BUILDERS)[number]> = {
  floor: 'kit-box', wall: 'kit-box', roof: 'kit-box', block: 'kit-box', cheek: 'kit-box', ramp: 'kit-ramp', stairs: 'kit-stairs',
  // a shape object's part (SH2): drawn from its own faces in today's plain look
  part: 'part-solid',
};

/** an archetype's builder (src/rules/archetypes.ts) */
export const ARCHETYPE_BUILDER: Record<string, BlockBuilderId> = {
  rock: 'facet-rock', boulder: 'facet-rock', stump: 'facet-wood', log: 'facet-wood', tree: 'tree', hedge: 'hedge', rail: 'rail', pillar: 'pillar',
};

/** a dressing archetype's builder (src/world/gen/dress.ts writes these ids) */
export const DRESSING_BUILDER: Record<string, BlockBuilderId> = { flowers: 'tuft', 'backdrop-tree': 'backdrop-tree' };

/** the `concept` language's mappings (G1c): a kit piece's builder, an archetype's, and a dressing archetype's (`dress`
 *  writes each concept dressing archetype under its builder's own id) */
export const CONCEPT_KIT_BUILDER: Record<Exclude<SkinKind, 'archetype'>, BuilderId> = {
  floor: 'stone-kit', wall: 'stone-kit', roof: 'stone-kit', block: 'stone-kit', cheek: 'stone-kit', ramp: 'kit-ramp', stairs: 'kit-stairs',
  part: 'part-solid',
};
export const CONCEPT_ARCHETYPE_BUILDER: Record<string, BuilderId> = {
  rock: 'formation', boulder: 'formation', stump: 'bark-wood', log: 'bark-wood', tree: 'leaf-tree', hedge: 'hedge', rail: 'rail', pillar: 'pillar',
};
export const CONCEPT_DRESSING: readonly BuilderId[] = CONCEPT_BUILDERS.slice(4);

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
