// The presentation layer beside the WorldModel (task G1b; owner's answer 3, 2026-12-01, docs/tasks/G1b.md "Answers"):
// purely cosmetic data that never reaches gameplayHash or a replay. The model holds everything that affects collision,
// traversal, navigation, sight, combat and the environment; this record holds what the renderer needs to give each
// placed piece its look, the dressing, and each station's presentation state. One interface for authored and generated
// maps: `emit` writes the skins for any map it builds, `dress` the dressing, and the station cues come from the station
// records. Deterministic: the same map and rules give the same record. Its own version, PRESENTATION_VERSION, moves when
// the record's meaning changes, never the model's.
//
// Plain data, no three (src/world never imports render code): src/render builds meshes from it.
import type { MaterialRole } from '../rules/materialroles';
import type { CueId } from '../rules/stationcues';
import type { Dressing } from './gen/dress';
import type { Edge } from './ir';
import type { Vec3 } from './model';

/** bumped when a field's meaning changes (the visual record's own version; the model's MODEL_VERSION is separate) */
export const PRESENTATION_VERSION = 1;

/** what a skin is: a kit piece (Q5), an archetype's proxy box (Q15) or a shape object's part (SH2) */
export type SkinKind = 'floor' | 'wall' | 'roof' | 'block' | 'cheek' | 'ramp' | 'stairs' | 'archetype' | 'part';

/**
 * One placed piece as the renderer skins it. Its box (or a ramp's bounds) is the collider's, so a builder knows the
 * exact gameplay shape its visual must communicate (Q15.7). `faces` names the render-chunk triangles the piece wrote
 * into the model (`model.surfaces`, by index after sorting): the renderer draws the builder's mesh in their place, and
 * the chunks themselves stay the collision-true surface the bakes and the lints read.
 */
export interface Skin {
  /** the piece's stable id ('floor:field:0', 'wall:camera-room:n:0', 'piece:rock-1:0', 'stairs:terrace-stairs') */
  id: string;
  kind: SkinKind;
  /** the space the piece belongs to (a floor's, a wall's or a roof's room, a block's, a proxy's; a ramp's lower) */
  space: string;
  /** archetype pieces: the archetype, the placed piece's id, the proxy box's index and the piece's quarter turn; a shape
   *  object's part: the object's id (`piece`) and the part's index (`part`) */
  archetype?: string;
  piece?: string;
  part?: number;
  turn?: 0 | 1 | 2 | 3;
  /** the box (m): a collider's bounds; a ramp's plan rectangle from its bottom to its high end */
  min: Vec3; max: Vec3;
  /** where its visible sides start (m), and whether it is an overhead slab (its underside shows) */
  base: number;
  under: boolean;
  /** the top face's role and the sides' */
  top: MaterialRole;
  side: MaterialRole;
  /** ramps and stairs: the edge it climbs toward and its heights there and opposite (m) */
  ramp?: { rise: Edge; from: number; to: number };
  /** the render-chunk triangles it wrote: [chunk index in model.surfaces, first triangle, count] */
  faces: [number, number, number][];
  /** a shape object's part (SH2): its closed surface in world metres, wound outward (the collider's own geometry) */
  solid?: { pos: number[]; tris: number[] };
}

/** a station's presentation state (owner's answer 2): inactive until its ability lands, then active */
export type StationState = 'active' | 'inactive';

/** one station as the page presents it */
export interface StationCue {
  /** the station's id (its marker's name) */
  name: string;
  position: Vec3;
  /** the space the station stands in, and whether the station owns it (its surfaces are muted while it waits) */
  space: string;
  ownsSpace: boolean;
  /** a walker reaches it (its record's `reach` names a width group); an unreachable one shows its plate at its edge */
  reachable: boolean;
  state: StationState;
  /** what it waits for (rules/stationcues.ts): the icon and the message; absent on a station that never waited */
  cue?: CueId;
}

export interface Presentation {
  version: number;
  skins: Skin[];
  dressing: Dressing;
  stations: StationCue[];
}
