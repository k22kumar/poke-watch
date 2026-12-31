// The single framing source (docs/WORLDGEN3D.md Q7c, CL-Q8): the limits the camera keeps in the world, and the numbers
// the map generator sizes spaces from. Presentation only: nothing here changes physical scale, line of sight,
// concealment, targeting or combat. Pure data and pure functions (no three, no DOM), so src/render, src/world and the
// Node tools read the same values.
//
//   the camera         rules/camera.ts CAMERA holds the game's camera; the limits below hold it: its far bound
//                      (cameraDistance) never passes `farMax`
//   the generator      cameraClearance(rules): the `camera-clearance` ceiling and short side and the tall-dressing
//                      keep-out (Q7, Q17.5), sized for the Extra Large class (Q7)
import { defaultRules, type Rules } from './defaults';
import { maxEyeFraction } from './anatomy';
import { CAMERA } from './camera';

export const FRAMING = {
  /** the most the camera may be behind any body (m; CL-Q8). The generator sizes its spaces from it (cameraClearance), so
   *  raising it is a planned layout change (F99) */
  farMax: 9.0,
  /** the lens keeps this far from terrain, bare walls and deck undersides (m; CHASE_CONFIG.lens.clear, the near plane) */
  lensClear: 0.3,
  /** under a deck the lens stays this far under the slab (m; CHASE_CONFIG.deck.clearance) */
  deckClearance: 0.45,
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

/** The far bound of the camera's distance for a body `height` m tall (the anatomy table's height): `frame.k` × the height,
 *  at least `frame.min`, never past FRAMING.farMax, which the generator's spaces are sized for (CL-Q8) */
export function cameraDistance(height: number, X: Pick<typeof CAMERA, 'frame'> = CAMERA): number {
  return Math.min(FRAMING.farMax, Math.max(X.frame.min, X.frame.k * height));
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
  return { eye, ceiling: eye + F.deckClearance, shortSide: F.farMax + xl.body + F.lensClear, keepOut: F.farMax + F.lensClear };
}
