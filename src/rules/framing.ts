// The single framing source (docs/WORLDGEN3D.md Q7c, CL-Q4, CL-Q5, CL-Q8): every number the chase camera is framed
// with, for both cameras, and the numbers the map generator sizes spaces from. Presentation only: nothing here changes
// physical scale, line of sight, concealment, targeting or combat. Pure data and pure functions (no three, no DOM), so
// src/render, src/world and the Node tools read the same values.
//
//   the old renderer   today's framing law, moved here unchanged: src/render/camera.ts CHASE_CONFIG reads these
//                      fields (back distance from the sprite's drawn height, docs/THIRD_PERSON.md "Composition")
//   the 3D rig (I2b)   the game's camera (CL's law as the owner amended it on 2026-11-28, the camera review's camera
//                      T; docs/CAMERA.md "The game's camera"): the lens at the anatomical eye's height for every
//                      view at or above the neutral pitch, no cap, never above the eye there (CL-Q4, CL-Q5); its
//                      distance `share` of the far bound k × the anatomy table's height inside [min, max], more for
//                      a wide silhouette, never past the far bound (CL-Q8; followDistance)
//   the generator      cameraClearance(rules): the `camera-clearance` ceiling and short side and the tall-dressing
//                      keep-out (Q7, Q17.5), sized for the Extra Large class (Q7)
import { defaultRules, type Rules } from './defaults';
import { maxEyeFraction } from './anatomy';
import { LENS_PASSES } from './lenspasses';
import { dcos, dsin } from '../core/detmath';

export const FRAMING = {
  /** the old renderer's law (render/framing.ts backFor): back distance = `boom` × (drawn body height / `ref`) ^ `exp`,
   *  inside [`min`, `max`]; `settle` s eases an outline change (CHASE_CONFIG.frame documents each) */
  frame: { ref: 1.9, boom: 4.3, exp: 1, min: 1.8, max: 14, settle: 0.45 },
  /** the keep-out around the crosshair (deg) and the combat allowance (CHASE_CONFIG.reticle) */
  reticle: { side: 7, below: 3, reach: 4, rise: 0 },
  /** the shoulder offset is at most this share of the back distance (CHASE_CONFIG.shoulderMax) */
  shoulderMax: 0.6,
  /** the arm's elevation inside the orbit range (deg; CHASE_CONFIG.elevation) */
  elevation: [2, 40] as [number, number],
  /** the view's pitch below the horizon with no input (deg; CHASE_CONFIG.aimPitch.neutral) */
  neutralPitch: 11,
  /** the lens keeps this far from terrain, bare walls and deck undersides (m; CHASE_CONFIG.lens.clear, the near plane) */
  lensClear: 0.3,
  /** under a deck the lens stays this far under the slab (m; CHASE_CONFIG.deck.clearance) */
  deckClearance: 0.45,
  /** the material roles the 3D rig's lens passes through (render/rigworld.ts): props never stop the lens, they dissolve
   *  (owner, 2026-11-18, as the old rig: render/chaseinput.ts) */
  lensPasses: LENS_PASSES,
  /** The 3D rig's distance (CL-Q8, amended by the owner on 2026-11-28: the camera review's camera T).
   *  `k`, `min`, `max`: the far bound, `k` × the anatomy table's height inside [`min`, `max`] m (cameraDistance). No
   *  body's camera is ever farther, and the generator sizes its spaces from `max` (cameraClearance). `max` binds only
   *  above 2.57 m tall (no hero); raising it after G1 is a planned layout change (F99).
   *  `share`: the follow distance, as a share of the far bound for the same body (followDistance).
   *  `wide`: room for a wide silhouette: the camera comes no closer than this × the outline's full drawn width.
   *  `shoulderMax`: the side offset is at most this share of the follow distance (the old renderer's is
   *  FRAMING.shoulderMax) */
  law: { k: 3.5, min: 1.8, max: 9.0, share: 0.6, wide: 0.9, shoulderMax: 0.75 },
  /** One Pokémon's own numbers, where the one rule does not frame it well: species id → the fields of `law` that
   *  differ (lawFor). Empty: the rule frames every body from its own height, eye and drawn outline. A row can never
   *  ask for more room than the maps are sized for: followDistance stops at the far bound */
  lawOf: {} as Record<string, Partial<LawShape>>,
  /** CL-Q4, CL-Q5: the view band, a presentation rule only, used by clampToBand alone (the live law puts the lens at
   *  the eye, lensHeight). `floor` is applied as min(floor, eye), so a lens is never lifted above its eye */
  band: { floor: 0.6, cap: 1.35 },
  /** Task JL (D45; the owner's pick, 2026-12-07: "Use the air-feet variant"): a sprite's anchor is the middle of its
   *  ground footprint and its three-quarter view draws the nearer feet below it, which on the ground meets the floor; in
   *  the air those rows hung below the body. `on`: every card on the 3D view rises by its drawn clip's reach below the
   *  anchor, at most its feet's height over the support under them (render/airfeet.ts), moving as fast as the feet do
   *  plus `rate` m/s (so it eases only where the support under the feet jumps: over an edge, onto a top). The dev
   *  parameter `?airfeet=0` draws today's anchoring. Presentation only: the body, the ring and the shots stay where they
   *  are */
  airFeet: {
    on: true, rate: 8,
    /** Task TW1-R (D55; the owner, 2026-12-17: "The feet should appear to rest on the supporting surface rather than clip
     *  through it or hang down its side when the Pokémon is standing fully on top of it. If the Pokémon is genuinely
     *  standing near an edge, some visual overhang is acceptable"): a standing card rises as far as it must so that its
     *  lowest drawn row ends at the front edge of the top it stands on, as the camera sees it (render/airfeet.ts
     *  edgeLift), never more than its reach below the anchor. `tol` m: ground no more than this below the feet carries the
     *  rows (uneven ground is no edge); `halvings`: the bisections that find the edge; `overhang` m: how far the lowest
     *  row may still reach below the edge's line (0: none; the owner's to tune from the frames) */
    edge: { tol: 0.03, halvings: 8, overhang: 0 },
  },
  /** Task TW1 (D53; the owner, 2026-12-17: "A Pokémon appeared to clip through a wall corner, making the corner look as
   *  though it was splitting the Pokémon in half"): a card is a flat picture through the body's axis, so a corner beside
   *  the body crossed the picture while the body was clear of it. Each card is drawn `pull` × its footprint radius
   *  nearer the camera along every pixel's own line of sight, at most `most` of its distance: the same pixels on the
   *  screen, the depth of the front of the body, so a solid hides the card only where it stands in front of the body.
   *  Presentation only (render/three/billboard.ts) */
  cardDepth: { pull: 1, most: 0.5 },
};
export type Framing = typeof FRAMING;

/** the part of the 3D rig's law that shapes the framing inside the far bound (FRAMING.law; FRAMING.lawOf per Pokémon) */
export interface LawShape { share: number; wide: number; shoulderMax: number }

/** the law's shape for a Pokémon: FRAMING.law, with that species' own row of FRAMING.lawOf over it when it has one */
export function lawFor(species?: string, F: Framing = FRAMING): LawShape {
  const own = species === undefined ? undefined : F.lawOf[species];
  return own ? { share: F.law.share, wide: F.law.wide, shoulderMax: F.law.shoulderMax, ...own } : F.law;
}

/** CL-Q8: the far bound of the 3D rig's back distance for a body `height` m tall (the anatomy table's height). The
 *  rig follows at followDistance, never past this; the generator's spaces are sized for it */
export function cameraDistance(height: number, F: Framing = FRAMING): number {
  const d = F.law.k * height;
  return d < F.law.min ? F.law.min : d > F.law.max ? F.law.max : d;
}

/** The 3D rig's follow distance (CL-Q8 as amended, owner 2026-11-28) for a body `height` m tall whose ordinary drawn
 *  outline (idle and walk frames) reaches `left` and `right` m from its centre: `share` of the far bound; farther for a
 *  wide silhouette (no closer than `wide` × its full width, and no closer than lets its right edge stand the
 *  keep-out's `side` left of the crosshair with the side offset inside `shoulderMax`); never past the far bound */
export function followDistance(height: number, left: number, right: number, L: LawShape = FRAMING.law, F: Framing = FRAMING): number {
  const far = cameraDistance(height, F), R = F.reticle, D2R = Math.PI / 180, side = R.side * D2R;
  const fit = right / Math.max(1e-3, L.shoulderMax - (dcos(R.below * D2R) * dsin(side)) / dcos(side));
  return Math.min(far, Math.max(far * L.share, L.wide * (left + right), fit));
}

/** CL-Q4, CL-Q5: the lens height over the feet for an eye `eye` m up, at the neutral pitch and for every view above
 *  it (owner, 2026-11-28: aiming level does not lower the lens): the eye itself (no cap, and the floor min(0.60, eye)
 *  never lifts it). Looking down, the rig orbits up from here (I2b) */
export function lensHeight(eye: number): number {
  return eye;
}

/** The view band as a clamp (CL-Q5): the floor as min(floor, eye), then the cap. The live law does not apply it
 *  (lensHeight); it is kept as a presentation rule with its own test */
export function clampToBand(eye: number, F: Framing = FRAMING): number {
  const lo = Math.min(F.band.floor, eye);
  return eye < lo ? lo : eye > F.band.cap ? F.band.cap : eye;
}

/** the tallest sim height the size rules can give a partner: a continuous Extra Large body at rules.size.xlVisualCap */
export function tallestBody(rules: Pick<Rules, 'size'> = defaultRules): number {
  const xl = rules.size.classes[rules.size.classes.length - 1];
  return rules.size.xlVisualCap * (xl.height / xl.visual);
}

export interface CameraClearance {
  /** the tallest eye the rules allow (the tallest body × the largest eye fraction), m */
  eye: number;
  /** `camera-clearance` spaces: the ceiling (the tallest eye + the deck clearance) */
  ceiling: number;
  /** `camera-clearance` spaces: the shorter side (D max + the Extra Large footprint radius + the lens clearance) */
  shortSide: number;
  /** taller dressing lies outside reachable space grown by this (D max + the lens clearance; Q17.5) */
  keepOut: number;
}

/** CL-Q8: what the generator sizes spaces from, for the Extra Large class (Q7), from the rules alone (no roster, no art).
 *  Default rules: eye 3.21 m, ceiling 3.66 m, short side 10.18 m, keep-out 9.30 m. Authored boss bodies
 *  (SpeciesDef.scale; Sudowoodo's eye 3.72 m) are outside it: no mode uses a boss role (ROADMAP F99) */
export function cameraClearance(rules: Pick<Rules, 'size' | 'anatomy'> = defaultRules, F: Framing = FRAMING): CameraClearance {
  const eye = tallestBody(rules) * maxEyeFraction(rules);
  const xl = rules.size.classes[rules.size.classes.length - 1];
  return { eye, ceiling: eye + F.deckClearance, shortSide: F.law.max + xl.body + F.lensClear, keepOut: F.law.max + F.lensClear };
}
