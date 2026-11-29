// The generator's envelope (docs/WORLDGEN3D.md Q6, Q7, Q15b, Q17.5; task G1a): every size, band and clearance the 3D
// generator builds to and checks against, derived from the rules, never set by a map (Q14.3). One function computes it
// (Q7: "one function in src/rules/ computes the envelope and the ladder from rules.size and those inputs"); the
// generator (src/world/gen), its gates and the tests read only this.
//
//   bodies     each size class's footprint diameter and its sim height range with the tilt (Extra Large up to the tallest
//              body the rules allow: a giant at rules.size.xlVisualCap)
//   rungs      the clear-width and clear-height rungs (rules.gen.widths, heights) and the cover ladder (rules.gen.cover),
//              each checked here to keep rules.gen.keepAway from every body dimension (Q6.4)
//   bands      the step band (a rise is walked up to `walk`, a wall from `wall`; nothing between) from the controller's
//              step and refusal, and the slope band (walkable up to `walk` degrees, blocking from `block`) from the
//              navmesh's and the controller's climb limits, by the margins of rules.gen.band (Q6d)
//   tops       a solid's top above the floor it stands on is legal when it is on the lattice, outside the step dead band
//              and keeps the keep-away from every body height (Q15.5): ≤ 0.45, 1.40–1.45, 1.95–2.10, ≥ 3.70 m today
//   dressing   the tallest dressing in reachable space: the lowest supported eye less the keep-away (owner, G1a answer
//              4: about 0.23 m today); taller dressing only outside reachable space grown by the camera keep-out
//   camera     cameraClearance (the framing source, CL-Q8): the camera-clearance ceiling, short side and keep-out
import { defaultRules, type Rules } from './defaults';
import { cameraClearance, tallestBody, type CameraClearance } from './framing';

export interface BodyRange {
  id: string;
  /** footprint diameter (m) */
  diameter: number;
  /** sim height range with the tilt (m) */
  hMin: number; hMax: number;
}

export type WidthRung = keyof Rules['gen']['widths'];
export type HeightRung = keyof Rules['gen']['heights'];
/** the three navigation width groups (Q7): narrow (Tiny, Small, Medium), large, xl */
export type WidthGroup = 'narrow' | 'large' | 'xl';
export const WIDTH_GROUPS: readonly WidthGroup[] = ['narrow', 'large', 'xl'];

export interface Envelope {
  lattice: number;
  keepAway: number;
  /** gameplay-tier proxies' default plan exaggeration (Q23.7) */
  exaggeration: number;
  bodies: BodyRange[];
  /** the classes in each width group */
  groups: Record<WidthGroup, string[]>;
  widths: Rules['gen']['widths'];
  heights: Rules['gen']['heights'];
  cover: number[];
  /** the step band in lattice cells and metres */
  step: { walkCells: number; wallCells: number; walk: number; wall: number };
  /** the slope band (degrees) */
  slope: { walk: number; block: number };
  slab: number;
  grade: Rules['gen']['grade'];
  door: [number, number];
  landing: number;
  /** the terrain grid's cell and the largest chunk side (m) */
  terrainCell: number; chunk: number;
  /** the lowest eye any body the rules allow has (m): the shortest Tiny × the smallest eye fraction */
  lowestEye: number;
  /** the tallest dressing in reachable space (m) */
  dressing: number;
  camera: CameraClearance;
}

/** the smallest eye fraction any shape (or the unknown default) gives */
export function minEyeFraction(rules: Pick<Rules, 'anatomy'> = defaultRules): number {
  let m = rules.anatomy.eyeUnknown.up;
  for (const v of Object.values(rules.anatomy.eye)) if (v.up < m) m = v.up;
  return m;
}

export function envelope(rules: Rules = defaultRules): Envelope {
  const G = rules.gen, S = rules.size, L = G.lattice, k = G.keepAway;
  const last = S.classes.length - 1;
  const bodies: BodyRange[] = S.classes.map((c, i) => ({
    id: c.id, diameter: 2 * c.body, hMin: c.height * (1 - S.tilt), hMax: i === last ? tallestBody(rules) : c.height * (1 + S.tilt),
  }));
  const groups: Record<WidthGroup, string[]> = { narrow: [], large: [], xl: [] };
  for (const b of bodies) groups[b.diameter + k <= G.widths.narrow ? 'narrow' : b.diameter + k <= G.widths.large ? 'large' : 'xl'].push(b.id);
  const stepCells = Math.round(rules.player.stepHeight / L);
  const walkCells = stepCells - G.band.walkCells, wallCells = Math.ceil(G.stepRefuse / L) + G.band.wallCells;
  const C = rules.physics.controller, nav = rules.nav.walkableSlopeAngle;
  const slope = {
    walk: Math.floor(Math.min(nav, C.maxSlopeDeg) - G.band.slopeBelow),
    block: Math.ceil(Math.max(nav, C.maxSlopeDeg, C.minSlideDeg) + G.band.slopeAbove),
  };
  const lowestEye = S.classes[0].height * (1 - S.tilt) * minEyeFraction(rules);
  return {
    lattice: L, keepAway: k, exaggeration: G.exaggeration, bodies, groups,
    widths: G.widths, heights: G.heights, cover: G.cover,
    step: { walkCells, wallCells, walk: walkCells * L, wall: wallCells * L },
    slope, slab: G.slab, grade: G.grade, door: G.door, landing: G.landing, terrainCell: G.terrainCell, chunk: G.chunk,
    lowestEye, dressing: lowestEye - k,
    camera: cameraClearance(rules),
  };
}

/** is x (m) a whole number of lattice cells (to 1e-9)? */
export function onLattice(E: Envelope, x: number): boolean {
  const n = x / E.lattice;
  return Math.abs(n - Math.round(n)) < 1e-9;
}

/** is a clear width within the keep-away of some body's footprint diameter? (Q6.4: a threshold fault) */
export function widthFault(E: Envelope, w: number): string | null {
  for (const b of E.bodies) if (Math.abs(w - b.diameter) < E.keepAway - 1e-9) return `${w} m is within ${E.keepAway} m of ${b.id}'s ${b.diameter} m footprint`;
  return null;
}

/** is a clear height within the keep-away of some body's height range? */
export function heightFault(E: Envelope, h: number): string | null {
  for (const b of E.bodies) if (h > b.hMin - E.keepAway + 1e-9 && h < b.hMax + E.keepAway - 1e-9) return `${h} m is within ${E.keepAway} m of ${b.id}'s ${b.hMin.toFixed(3)}–${b.hMax.toFixed(3)} m`;
  return null;
}

/** is a rise between two walkable surfaces inside the step dead band? */
export function riseFault(E: Envelope, rise: number): string | null {
  const r = Math.abs(rise);
  return r > E.step.walk + 1e-9 && r < E.step.wall - 1e-9 ? `a rise of ${r.toFixed(3)} m is inside the step dead band (${E.step.walk}, ${E.step.wall}) m` : null;
}

/** is a solid's top `h` m above the floor it stands on legal (Q15.5, Q6.2)? null when it is, else why not */
export function topFault(E: Envelope, h: number): string | null {
  if (!onLattice(E, h)) return `${h} m is off the ${E.lattice} m lattice`;
  return riseFault(E, h) ?? heightFault(E, h);
}

/** the bodies a clear width admits (with the keep-away) */
export function admitsWidth(E: Envelope, w: number): string[] {
  return E.bodies.filter((b) => b.diameter + E.keepAway <= w + 1e-9).map((b) => b.id);
}

/** the bodies a clear height admits (their tallest with the keep-away) */
export function admitsHeight(E: Envelope, h: number): string[] {
  return E.bodies.filter((b) => b.hMax + E.keepAway <= h + 1e-9).map((b) => b.id);
}

/** the width group of a size class */
export function groupOf(E: Envelope, cls: string): WidthGroup {
  return (Object.keys(E.groups) as WidthGroup[]).find((g) => E.groups[g].includes(cls))!;
}

/** the rung faults of the rules themselves (every rung keeps the keep-away; each width and height rung admits what it
 *  says): empty for shipped rules (tests/envelope.test.ts) */
export function rungFaults(E: Envelope): string[] {
  const out: string[] = [];
  for (const [id, w] of Object.entries(E.widths)) { const f = widthFault(E, w); if (f) out.push(`width ${id}: ${f}`); if (!onLattice(E, w)) out.push(`width ${id} off the lattice`); }
  for (const [id, h] of Object.entries(E.heights)) { const f = heightFault(E, h); if (f) out.push(`height ${id}: ${f}`); if (!onLattice(E, h)) out.push(`height ${id} off the lattice`); }
  for (const h of E.cover) { const f = topFault(E, h); if (f) out.push(`cover ${h}: ${f}`); }
  return out;
}
