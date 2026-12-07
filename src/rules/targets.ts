// Training targets (T0; docs/hero-shooter-pivot.md §5, Q16, Q17, Q20). A target set is data: each target is a species, a
// kind, where it stands (an anchor on the map plus an offset) and, for a patrol, the loop it walks. The sim side is
// src/sim/targets.ts. Targets are ordinary enemy actors (size-class bodies and hurtboxes, so aim, beams, cover and hit
// tests work unchanged), with canon-curve health (src/rules/stats.ts) and no survivor difficulty curves.
//   dummy   stands still and never touches you
//   patrol  walks its loop (offsets from its anchor) and never touches you
//   strafe  the ranged behaviour (keeps its distance, shoots) at rules.targets.strafeDamage of its damage
// Respawn is a fixed tick count (rules.targets.respawn), no RNG.

type TargetKind = 'dummy' | 'patrol' | 'strafe';
/** where on the map: the player's spawn, a habitat ModeGraph place (the contest, team A's or B's staging), or a named
 *  marker of a generated map (`marker`: WORLDGEN3D Q22.4, targets anchor to markers; task X1a) */
export type AnchorFrom = 'spawn' | 'contest' | 'stageA' | 'stageB' | 'marker';
interface TargetDef {
  species: string;
  kind: TargetKind;
  from: AnchorFrom;
  /** from 'marker': the marker's name (a map without it throws when the run starts) */
  marker?: string;
  /** metres from the anchor */
  dx: number; dz: number;
  /** the height (m) it is put down from: the surface at or under it (task SH3: a dummy under the bridge); absent: the
   *  highest surface there */
  y?: number;
  /** patrol: the loop, metres from the anchor (it walks to each in turn and back to the first) */
  path?: [number, number][];
}
export interface TargetSet { id: string; targets: TargetDef[] }

/** the training range's set: two dummies, a patrol loop and a strafer, around the spawn */
export const RANGE_TARGETS: TargetSet = {
  id: 'range',
  targets: [
    { species: 'geodude', kind: 'dummy', from: 'spawn', dx: 0, dz: -8 },
    { species: 'snorlax', kind: 'dummy', from: 'spawn', dx: 6, dz: -12 },
    { species: 'rattata', kind: 'patrol', from: 'spawn', dx: -6, dz: -10, path: [[-6, -10], [-6, -16], [2, -16], [2, -10]] },
    { species: 'gastly', kind: 'strafe', from: 'spawn', dx: -10, dz: -4 },
  ],
};

/** the shape test ground's set (task SH2; docs/SHAPES.md section 11; src/rules/maps/shapeground.ts, spawn at (0, 2)): a
 *  dummy behind the boulder, a dummy under the overhang, and a strafing walker on the terraces; and (SH3) a dummy on the
 *  root bridge and one under it */
export const SHAPEGROUND_TARGETS: TargetSet = {
  id: 'shapeground',
  targets: [
    { species: 'geodude', kind: 'dummy', from: 'spawn', dx: -8, dz: -16.6 },
    { species: 'geodude', kind: 'dummy', from: 'spawn', dx: -17.9, dz: -2 },
    { species: 'rattata', kind: 'strafe', from: 'spawn', dx: -10.5, dz: 7.5 },
    // SH3's east half: a dummy on the root bridge and one under it, at one plan point (17.5, 8)
    { species: 'geodude', kind: 'dummy', from: 'spawn', dx: 17.5, dz: 6 },
    { species: 'geodude', kind: 'dummy', from: 'spawn', dx: 17.5, dz: 6, y: 0 },
  ],
};

/** the 3D range's set (task X1a; WORLDGEN3D Q22.4): RANGE_TARGETS on the range's named target markers (src/rules/maps/
 *  range.ts, `target-1` to `target-4`, which stand at RANGE_TARGETS' spawn offsets: tests/meshtargets.test.ts), the patrol's
 *  loop relative to its marker. The places survive a new layout (G1d) that moves the markers with their stations */
export const RANGE_MESH_TARGETS: TargetSet = {
  id: 'range-mesh',
  targets: [
    { species: 'geodude', kind: 'dummy', from: 'marker', marker: 'target-1', dx: 0, dz: 0 },
    { species: 'snorlax', kind: 'dummy', from: 'marker', marker: 'target-2', dx: 0, dz: 0 },
    { species: 'rattata', kind: 'patrol', from: 'marker', marker: 'target-3', dx: 0, dz: 0, path: [[0, 0], [0, -6], [8, -6], [8, 0]] },
    { species: 'gastly', kind: 'strafe', from: 'marker', marker: 'target-4', dx: 0, dz: 0 },
  ],
};

/** the target set of an authored 3D map (rules.world.map), when it has its own */
export const MESH_TARGETS: Readonly<Record<string, TargetSet>> = { range: RANGE_MESH_TARGETS, shapeground: SHAPEGROUND_TARGETS };

/** a habitat map's set: on the contest and on team B's staging (the Hold's two ends) */
export const HABITAT_TARGETS: TargetSet = {
  id: 'habitat',
  targets: [
    { species: 'geodude', kind: 'dummy', from: 'contest', dx: 2, dz: 0 },
    { species: 'rattata', kind: 'patrol', from: 'contest', dx: -3, dz: 0, path: [[-3, 0], [-3, 4], [3, 4], [3, 0]] },
    { species: 'gastly', kind: 'strafe', from: 'stageB', dx: 0, dz: 0 },
  ],
};

