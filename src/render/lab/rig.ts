// The camera lab's rig (docs/RENDER3D.md "Camera lab"; ?camlab with ?render=three): the game's own 3D rig
// (render/rig3d.ts Rig3D, CL's law) with switches that each change one thing, for the owner's hands-on A/B comparisons.
// With every switch off it is Rig3D: the same code path, nothing re-implemented (tests/riglab.test.ts holds them equal).
// Experimental: nothing here is a recorded camera rule, and nothing reads it without ?camlab.
import { cameraDistance } from '../../rules/framing';
import { CHASE_CONFIG } from '../camera';
import { shoulderFor, type IdealArm } from '../framing';
import { Rig3D, type Rig3DFrame } from '../rig3d';

const D2R = Math.PI / 180;

/** A closer framing of the same camera (owner, 2026-11-28: "a more immersive over-the-shoulder view"). Each number is
 *  one control; the field of view, the neutral pitch, the pull-in, the fade and the orbit are the game's */
export interface LabFraming {
  /** the follow distance, as a share of CL-Q8's (camera B's) for the same body */
  dist: number;
  /** the keep-out's side angle the shoulder rule frames with (deg; the game's is CHASE_CONFIG.reticle.side, 7): the
   *  body's drawn outline, its widest reach included, lies this far left of the crosshair */
  side: number;
  /** a screen-framing goal, not a camera height: at level aim the Pokémon's eye line shows this far above the
   *  crosshair's level (deg; camera B: 0). The lens sits under the eye's height by its reach × tan(rise) */
  rise: number;
  /** the shoulder offset's cap, as a share of the follow distance (the game's is CHASE_CONFIG.shoulderMax, 0.6) */
  shoulderMax: number;
  /** room for a wide silhouette: the camera comes no closer than this × the outline's full drawn width (its widest
   *  reach left and right, walk and attack frames included), and never farther than camera B. A body about half as
   *  wide as B's distance (most of them) is not touched at 50 %; a wide one (Dugtrio, Eternatus, Onix) stops closing in
   *  earlier. A body whose attack frames reach far to one side (Magnemite, Charizard) is likewise held where that
   *  frame still clears the crosshair by `side` with the side offset inside `shoulderMax` */
  wide: number;
}

export class LabRig extends Rig3D {
  /** Comparison "pitch and lens height". CL's law puts the lens at the eye's height at the neutral pitch (11° down)
   *  and lets the arm swing with the view, so aiming level lowers the lens by D × (sin 14° − sin 3°), 0.66 body
   *  heights. True holds the lens at the eye's height whenever the view is above the neutral pitch. Nothing else
   *  changes: the neutral pitch, the distance, the shoulder, the field of view, the body reference, the arm's
   *  horizontal reach at every pitch, and the rise when looking down are CL's */
  holdLens = false;
  /** a closer framing (LabFraming), or null for the game's distance and shoulder rule. Changing it eases the arm over
   *  the rig's own settle time (CHASE_CONFIG.frame.settle), as a change of body does */
  close: LabFraming | null = null;

  protected override armFor(e: number, e0: number): [number, number, number] {
    const A = super.armFor(e, e0);
    if (this.holdLens && A[1] < 0) A[1] = 0;
    if (this.close) A[1] -= Math.hypot(A[0], A[2]) * Math.tan(this.close.rise * D2R);
    return A;
  }

  protected override law(f: Rig3DFrame): IdealArm {
    const c = this.close;
    if (!c) return super.law(f);
    // the space reserved is the body's widest drawn reach with its attack, shoot and hurt frames in it: one fixed
    // allowance per sprite (owner, 2026-11-18: reserve them, never move the camera with a frame). The game's rule
    // counts a combat frame only where it is also taller than the body, which is right for a lens over the head; with
    // the lens at the eye's height the body stands beside the crosshair, and every frame's right edge matters
    let right = f.outline.right;
    for (const k of f.outline.combat) if (k[0] > right) right = k[0];
    const o = { ...f.outline, right, combat: [] };
    // how close: the camera's share of B's distance, but no closer than a wide silhouette has room for (`wide`), and no
    // closer than lets that widest frame clear the crosshair by `side` with the side offset inside its cap (shoulderFor:
    // offset = right + distance × cos(below) × tan(side), at most shoulderMax × distance). Never farther than B
    const R = { ...CHASE_CONFIG.reticle, side: c.side }, B = cameraDistance(f.height);
    const fit = right / Math.max(1e-3, c.shoulderMax - Math.cos(R.below * D2R) * Math.tan(R.side * D2R));
    const D = Math.min(B, Math.max(B * c.dist, c.wide * (o.right + o.left), fit));
    return shoulderFor(o, D, R, c.shoulderMax);
  }
}
