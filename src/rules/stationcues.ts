// Station presentation states (task G1b; owner's answer 2, 2026-12-01, docs/tasks/G1b.md "Answers"): one reusable
// system, not a station-specific one. A station that waits for an ability (its record's `cue`, beside the free-text
// `waits`; owner, G1a answer 2) is presented inactive: a low ground plate with the ability's icon, its own surfaces in a
// muted tone, and a short message when a player comes near. Availability is never told by colour alone (the icon, the
// plate's hatched rim and the message carry it). When an ability lands, its task adds its cue to CUES_LIVE (or removes
// the station's `cue` and `waits`), and every station waiting for it turns active with no other change.
//
// Presentation only: nothing here reaches the model or gameplayHash.

/** the abilities and systems a station can wait for; each is also its plate's icon (render/world3d/glyphs.ts) */
export const CUE_IDS = ['wade', 'dive', 'concealment', 'breaking', 'hazards', 'features', 'barrier', 'items', 'objects', 'burrow', 'climb', 'flight', 'cave'] as const;
export type CueId = (typeof CUE_IDS)[number];

export interface CueDef {
  /** what the player is told is missing (one short sentence, game terms) */
  reason: string;
}

export const STATION_CUES: Record<CueId, CueDef> = {
  wade: { reason: 'Wading is not in the game yet.' },
  dive: { reason: 'Diving is not in the game yet.' },
  concealment: { reason: 'Hiding in tall grass and burning it are not in the game yet.' },
  breaking: { reason: 'Breaking things is not in the game yet.' },
  hazards: { reason: 'Timed hazards are not in the game yet.' },
  features: { reason: 'Changing scenery is not in the game yet.' },
  barrier: { reason: 'Team spawn barriers come with team matches.' },
  items: { reason: 'Items are not in the game yet.' },
  objects: { reason: 'Elemental reactions are not in the game yet.' },
  burrow: { reason: 'Burrowing is not in the game yet.' },
  climb: { reason: 'Climbing is not in the game yet.' },
  flight: { reason: 'Flying is not in the game yet.' },
  cave: { reason: 'The cave is not built yet.' },
};

/** the cues whose ability has landed: a station waiting only for one of these is presented active. Empty today */
export const CUES_LIVE: ReadonlySet<CueId> = new Set<CueId>();

/** a station's presentation state from its cue */
export const stationStateOf = (cue: CueId | undefined, live: ReadonlySet<CueId> = CUES_LIVE): 'active' | 'inactive' =>
  cue !== undefined && !live.has(cue) ? 'inactive' : 'active';

/** the station names a player reads (by station id); an unlisted station shows its id with dashes as spaces */
export const STATION_LABELS: Record<string, string> = {
  'tall-grass': 'Tall grass', 'pond-wade': 'Wading pool', 'pond-dive': 'Diving pool', 'underwater-passage': 'Underwater passage',
  breakables: 'Breakables', 'timed-hazard': 'Timed hazard', feature: 'Changing scenery', 'spawn-barrier': 'Spawn barrier',
  item: 'Item spot', sandbox: 'Reaction sandbox', 'soft-soil': 'Soft soil', 'burrow-exit': 'Burrow exit', climb: 'Climbing wall',
  'flight-course': 'Flight course', 'flight-perch': 'Flight perch', cave: 'Cave',
};
export const stationLabel = (id: string): string => STATION_LABELS[id] ?? id.replace(/-/g, ' ').replace(/^./, (c) => c.toUpperCase());

/** how near (m, in plan) a player must come before the inactive message shows */
export const CUE_MESSAGE_RADIUS = 4;
