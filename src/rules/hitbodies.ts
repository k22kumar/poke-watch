// What an attack meets of a Pokémon (task HB2; D80, D81; docs/SIZING.md "The hit body",
// docs/research/hit-shape-architecture.md). This file holds the data and its two readers; src/sim/hitbody.ts puts a body
// into the world for an attack.
//
// A hit body is one to four pieces. A piece is a ball swept between two points, in the Pokémon's own frame, which turns
// with its facing and stands on its feet. Its radius never changes. Its place follows the pose: the action (standing or
// walking) and the picture of it that is showing. Every length is a share of the Pokémon's drawn core (sizing.ts
// bodyOf().visualM), so a size change carries the body with the picture. A body that does not move has the same place in
// every picture.
//
// Three settings (rules.hitBody.shape), for the Pokémon of the trial (rules.hitBody.trial). Everybody else, and everybody
// on `today`, is met as the upright cylinder of rules.size:
//   today    the upright cylinder
//   fixed    HB's still shape (FIXED below): here for the comparison only (D80)
//   moving   the pieces that follow the pose (src/content/hitbodies.ts, written by scripts/hitfit.ts; HIT_FIXES corrects it)

import { CLIP_TIMES, HIT_BODIES } from '../content/hitbodies';

/** the two actions the simulation knows a picture for; an enemy is always drawn walking */
export type PoseAction = 'idle' | 'walk';
/** the pieces' places in one picture: side, up, forward of the first end, then of the second, piece after piece (side: to
 *  its right; forward: ahead of its middle) */
export type Places = readonly number[];
export interface HitBodyRow {
  /** the radius of each piece; the largest is where a homing shot and a chain fly to */
  r: readonly number[];
  /** the places for each picture of the action */
  idle: readonly Places[]; walk: readonly Places[];
  /** the places with no pose: what an area meets, which has no direction either */
  steady: Places;
}
export type HitShape = 'today' | 'fixed' | 'moving';

/** How a kind of art stands in the world, which decides how an attack meets the body under it. `tilt`: m a part is drawn
 *  higher for each metre it is farther away from the viewer (the art is drawn from above). `sides`: how many views it has.
 *  `stretch`: a card is stretched by 1 / cos of the angle it is seen at, up to this, and leans back beyond
 *  (render/framing.ts), so it is seen at its full height from any angle; 0: it is solid, and stands as it is */
export interface BodyArt { tilt: number; sides: number; stretch: number }
/** the sprites. The pieces of `moving` are fitted to them with this tilt */
export const SPRITE_ART: BodyArt = { tilt: 0.42, sides: 8, stretch: 1.6 };
/** a solid body, as a 3D model will be. HB's still shapes are of this kind: they were fitted without a tilt */
export const SOLID_ART: BodyArt = { tilt: 0, sides: 0, stretch: 0 };

/** a correction by hand, by species id: the whole row, and why. The generated table is never edited */
export const HIT_FIXES: Readonly<Record<string, { why: string; row: HitBodyRow }>> = {};

/** a still shape: one place, for every picture */
const still = (r: readonly number[], steady: Places): HitBodyRow => ({ r, idle: [steady], walk: [steady], steady });
/** HB's still shapes of the trial's five, as they were on its branch (the corrected rows of Azurill and Chandelure
 *  included; a piece that was there twice, left and right, is written out). No more work goes into them (D80) */
export const FIXED: Readonly<Record<string, HitBodyRow>> = {
  azurill: still([0.345, 0.22], [0, 0.567, 0.068, 0, 0.265, 0.059, 0, 0.3, -0.69, 0, 0.5, -0.68]),
  chandelure: still([0.261, 0.1, 0.1, 0.12], [0, 0.504, 0.026, 0, 0.365, -0.011, 0.478, 0.172, -0.05, 0.43, 0.48, -0.05, -0.478, 0.172, -0.05, -0.43, 0.48, -0.05, 0, 0.12, 0, 0, 0.3, 0]),
  charmeleon: still([0.425], [0, 0.345, -0.122, 0, 0.614, 0.071]),
  corviknight: still([0.349, 0.349], [0.135, 0.44, -0.01, 0.025, 0.849, 0.099, -0.135, 0.44, -0.01, -0.025, 0.849, 0.099]),
  eelektrik: still([0.199, 0.214, 0.107, 0.107], [0, 0.644, 0.395, 0, 0.28, -0.033, 0, 0.559, 0.327, 0, 0.662, 0.338, 0, 0.394, -0.29, 0.092, 0.261, 0.147, 0, 0.394, -0.29, -0.092, 0.261, 0.147]),
};

/** the body of species `id` in this setting; null: the upright cylinder */
export function hitBodyRow(id: string, shape: HitShape): HitBodyRow | null {
  return shape === 'fixed' ? FIXED[id] ?? null : shape === 'moving' ? HIT_FIXES[id]?.row ?? HIT_BODIES[id] ?? null : null;
}
/** the kind of art a setting's rows were made for */
export const artOf = (shape: HitShape): BodyArt => (shape === 'moving' ? SPRITE_ART : SOLID_ART);

/** Which picture of an action shows at `clock`: seconds for standing, `animT` (the metres walked) for walking. The
 *  renderer draws this one and the simulation meets its places. −1: no art is known for this species */
export function pictureAt(id: string, action: PoseAction, clock: number): number {
  const C = CLIP_TIMES[id];
  if (!C) return -1;
  const d = C[action], n = d.length;
  if (n < 2) return 0;
  let all = 0;
  for (let k = 0; k < n; k++) all += d[k];
  let t = (action === 'walk' ? clock * C.rate : clock) * 60;
  t = ((t % all) + all) % all;
  for (let k = 0; k < n; k++) { t -= d[k]; if (t < 0) return k; }
  return n - 1;
}
