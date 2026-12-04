// The space IR (docs/WORLDGEN3D.md Q1 stage 3, Q5, Q22.1; owner, G1a answer 6, 2026-11-28): what a map is before it is
// geometry. Spaces with a floor and a ceiling, the openings between them, the links that join their heights, the
// gameplay-tier pieces placed in them, the volumes with a rule, and the named stations and markers. The training range
// is written in it by hand (src/rules/maps, an AuthoredMap: Q22.1); G2a's `embed` will write it from a zone graph. From
// here every map takes the same `build` and `emit` (src/world/gen).
//
// Units: every length and height is a whole number of lattice cells (rules.gen.lattice, 0.05 m), so no decision
// accumulates floats (Q6.1, Q6a); metres appear only at `emit`. Plan coordinates are world (x, z), y up, the sim's frame.
// Clear widths and heights are named rungs (rules.gen.widths, heights), never metres, so a rule change moves every map at
// once. Rectangles only in the first kit (answer 6): other outlines are refused by `build` with a typed failure.
//
// The IR's vocabulary (the kinds below) is versioned by WORLD_VERSION (src/world/gen/version.ts): a change that alters an
// accepted map bumps it; an internal refactor that preserves every accepted map keeps it (answer 6).
import type { CapabilityId, LiquidId, Medium, MarkerKind, SpaceId, SpaceRole, SpaceTag, TeamId } from './model';
import type { CueId } from '../rules/stationcues';
import type { MaterialRole } from '../rules/materialroles';
import type { MaterialId } from '../rules/surfaces';
import type { HeightRung, WidthGroup, WidthRung } from '../rules/envelope';
import type { ObjectCategory } from './model';
import type { Part } from './shapes/parts';
import type { GeneratorId } from './shapes/generators';

/** lattice cells (rules.gen.lattice m each): a whole number */
export type Lat = number;

/** an axis-aligned plan rectangle, x0 < x1 and z0 < z1 */
export interface Rect { x0: Lat; z0: Lat; x1: Lat; z1: Lat }

/** a rectangle's edge, by compass: n is −z (the tile maps' north), s +z, e +x, w −x */
export type Edge = 'n' | 's' | 'e' | 'w';

/** the zone-node roles of Q1(a), closed here (model.ts SpaceRole is their string alias) */
export const SPACE_ROLES = ['spawn', 'staging', 'objective', 'combat', 'transit', 'vantage', 'landmark', 'hidden'] as const;
export type IRSpaceRole = (typeof SPACE_ROLES)[number] & SpaceRole;

/** A room's enclosure (Q5 kit v1: room, corridor): walls on the listed edges up to the ceiling, a roof slab over it. A
 *  space with a ceiling and no enclosure is covered by a roof alone (an overhang, a canopy on posts) */
export interface Enclosure {
  walls: Edge[];
  /** wall thickness (cells) */
  thick: Lat;
  wall: MaterialRole;
  roof: MaterialRole;
}

/** A space: a prism over a rectangle (Q5.1), or over a polygon when it is formed (SH3). Flat floors only in the first
 *  kit, or a terrain patch's grid. */
export interface IRSpace {
  id: SpaceId;
  role: IRSpaceRole;
  tags: SpaceTag[];
  rect: Rect;
  /** the floor's height (cells); a liquid space's floor is its bed */
  floor: Lat;
  /** the ceiling (cells) or null for open sky; a liquid space's ceiling is its surface */
  ceiling: Lat | null;
  medium: Medium;
  /** the floor top's role */
  surface: MaterialRole;
  /** the floor's exposed side faces' role (default 'cliff') */
  side?: MaterialRole;
  enclosure?: Enclosure;
  /** the floor follows this terrain patch's grid instead of `floor` (which is then the patch's lowest height) */
  terrain?: string;
  /** a formed space (task SH3; docs/SHAPES.md 6.2, WORLDGEN3D Q5.3 as read by G0b C2): its floor and ceiling are the
   *  surfaces of shape objects, so `build` makes no floor, roof or walls for it and it takes no part in nesting. It may
   *  overlap other formed spaces in plan when their [floor, ceiling] intervals are disjoint, with at least the slab
   *  thickness (rules.gen.slab) of solid between them, measured point by point through the parts (`emit`). It lies inside
   *  a space that is not formed. Physics and navigation never read it; the gates read it per layer */
  formed?: true;
  /** the footprint polygon (cells, (x, z) corners, counter-clockwise or clockwise, no self-crossing) inside `rect`, which
   *  is then its bounds; absent: the rectangle. Formed spaces only in this kit (SH3) */
  poly?: [Lat, Lat][];
}

/** Q5.5: an opening (bodies and sight pass), a door (the same, static in v1: Q5c), a window (sight and shots, no
 *  bodies: Q5b) */
export type PortalKind = 'opening' | 'door' | 'window';

/** An opening between spaces a and b, cut in a's wall on `edge` (Q2). Width and height are rungs. */
export interface IRPortal {
  id: string;
  a: SpaceId; b: SpaceId;
  kind: PortalKind;
  edge: Edge;
  /** the opening's centre along the edge (x for n and s edges, z for e and w; cells) */
  at: Lat;
  width: WidthRung;
  height: HeightRung;
}

/** the edge vocabulary of Q1 (and swim, dive, burrow): what joins two heights or two spaces */
export const LINK_KINDS = ['walk', 'ramp', 'stairs', 'bridge', 'tunnel', 'jump', 'drop', 'climb', 'fly', 'burrow', 'swim', 'dive'] as const;
export type LinkKind = (typeof LINK_KINDS)[number];

/** A link between spaces a (low) and b (high). A ramp or stairs is a piece: a sloped solid over `rect` that climbs
 *  toward `rise` from `from` to `to` (cells). The other kinds carry no geometry of their own. */
export interface IRLink {
  id: string;
  kind: LinkKind;
  a: SpaceId; b: SpaceId;
  rect?: Rect;
  rise?: Edge;
  from?: Lat; to?: Lat;
  /** the surface role of the slope */
  surface?: MaterialRole;
  /** a ramp's cheeks (default on): walls along both sides to everything's clear height over the lower floor, so no side
   *  of the slope meets a walkable floor inside the step dead band (Q6.2). Its rectangle's width between them is a
   *  clear-width rung */
  cheeks?: boolean;
  /** every capability a body needs to take it (Q10.3: a size restriction is one) */
  needs?: CapabilityId[];
}

/** a gameplay-tier piece (Q17.1): an archetype's proxy placed on a space's floor */
export interface IRPiece {
  id: string;
  archetype: string;
  space: SpaceId;
  /** the plan centre (cells) */
  at: [Lat, Lat];
  /** quarter turns about +y (0..3): the proxy's plan extents swap on an odd turn (colliders stay axis-aligned) */
  turn: 0 | 1 | 2 | 3;
}

/** A structure block (Q5 kit v1: wall, pillar, cover block): a box on a space's floor to `top` cells above it. */
export interface IRBlock {
  id: string;
  space: SpaceId;
  rect: Rect;
  /** its top above the space's floor (cells) */
  top: Lat;
  /** the top face's role and the sides' */
  surface: MaterialRole;
  side: MaterialRole;
  /** the top is walkable navmesh (a terrace, a jump block whose top a body stands on) */
  walk?: boolean;
  /** an overhead block (a slab over a passage, a kiosk's roof): its bottom above the space's floor (cells); absent, it
   *  stands on the floor */
  bottom?: Lat;
}

/** a volume with a rule (Q21.1, Q12.9, Q8h): liquids are spaces with a liquid medium, not volumes */
export interface IRVolume {
  id: string;
  kind: 'hazard' | 'kill' | 'concealment' | 'barrier';
  rect: Rect;
  y0: Lat; y1: Lat;
  element?: string;
  schedule?: string;
  team?: TeamId;
}

/** A station (Q22.4): one rule the game depends on, at a named marker that tests and targets find it by. */
export interface IRStation {
  /** a stable key (owner, answer 6): the marker's name; hashed (answer 7) */
  id: string;
  /** the rule it exercises (documentation; not hashed) */
  rule: string;
  space: SpaceId;
  /** the plan point (cells); its height is the space's floor */
  at: [Lat, Lat];
  /** the width groups that must reach it from the spawn and return (class A) */
  reach: WidthGroup[];
  /** the width groups that must not reach it (a size-gated station) */
  refuse?: WidthGroup[];
  /** the capabilities its reach needs (a station that needs one the game lacks waits for it) */
  needs?: CapabilityId[];
  /** the task or ability its behaviour waits for (owner, answer 2): the station is built and marked, inactive until then */
  waits?: string;
  /** what a waiting station is presented as waiting for (rules/stationcues.ts; presentation only, never hashed) */
  cue?: CueId;
  /** it stands on this shape object's top at its plan point (SH2), not on its space's floor */
  on?: string;
}

/** a plain marker (the spawn, a throwable's spot, a target's place, a landmark) on a space's floor */
export interface IRMarker {
  kind: MarkerKind;
  space: SpaceId;
  at: [Lat, Lat];
  /** a stable key where something finds it (a target's place); hashed (answer 7) */
  name?: string;
  /** an item candidate's value (Q10e) */
  value?: number;
  /** it stands on this shape object's top at its plan point (SH2), not on its space's floor */
  on?: string;
}

/** A terrain patch: a height grid of rules.gen.terrainCell metres over `rect` (whole cells), heights in lattice cells,
 *  (nx + 1) × (nz + 1) vertices, row-major with z outer */
export interface IRTerrain {
  id: string;
  rect: Rect;
  heights: Lat[];
  surface: MaterialRole;
}

/** where a shape object's parts come from (docs/SHAPES.md 3.1, 3.5): a generator (src/world/shapes/generators.ts) with
 *  its parameters (lattice cells, radians) and seed, or parts given directly (the test ground) */
export type ShapeSource =
  | { gen: GeneratorId; params: Record<string, number>; seed: number }
  | { parts: Part[] };

/**
 * A shape object (docs/SHAPES.md 3.1; task SH2): one environmental object, a list of parts in its own frame (lattice
 * cells, heights above its space's floor) placed by a pose (a plan origin on the lattice and a yaw, corners by detmath).
 * The part list is the collider, the navmesh's solid, the sight and shot blocker, the camera's obstacle and the drawn
 * shape's base. It generalises IRPiece and IRBlock, which stay as they are.
 */
export interface IRObject {
  /** stable: the object's identity for its whole life (hashed) */
  id: string;
  /** the space whose floor its heights start from */
  space: SpaceId;
  /** an optimisation hint only (SHAPES 5.2) */
  category: ObjectCategory;
  /** its plan origin (cells) */
  at: [Lat, Lat];
  /** radians about +y, from +x toward +z; any value */
  yaw: number;
  shape: ShapeSource;
  /** Q15.4's flags: what it stops (solid: bodies, shots and sight; foliage: bodies and sight; grate: bodies) */
  kind: 'solid' | 'foliage' | 'grate';
  /** the roles of its up-facing faces, its other faces, and its underside where it overhangs (default: side) */
  roles: { top: MaterialRole; side: MaterialRole; under?: MaterialRole };
  /** its up-facing faces within the walk slope are navmesh */
  walk?: boolean;
  /** later steps (Q10f, Q21; SH4): a part list per state; null: gone. Not built in SH2 */
  states?: Record<string, ShapeSource | null>;
  /** presentation; never hashed (G1b answer 3) */
  builder?: string;
}

export interface SpaceIR {
  /** the plan bounds (cells) */
  plan: Rect;
  spaces: IRSpace[];
  portals: IRPortal[];
  links: IRLink[];
  blocks: IRBlock[];
  pieces: IRPiece[];
  /** shape objects (SH2); absent: none */
  objects?: IRObject[];
  volumes: IRVolume[];
  terrain: IRTerrain[];
  stations: IRStation[];
  markers: IRMarker[];
}

/** Q22.1: an authored map (the training range) as space IR with its physical binding (role → MaterialId, hashed through
 *  the colliders' and cells' materials) and its style binding (render data, never hashed) */
export interface AuthoredMap {
  id: string;
  name: string;
  physical: Record<MaterialRole, MaterialId>;
  /** the biome art key the renderer resolves the style from (rules/styles/bindings.ts) */
  style: string;
  /** the liquids registry ids it uses and each one's element (the tile model's liquid rule reads the element: D15) */
  liquids: Record<LiquidId, string>;
  ir: SpaceIR;
}
