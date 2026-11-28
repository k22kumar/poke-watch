// The camera lab's rig (docs/RENDER3D.md "Camera lab"; ?camlab with ?render=three): the game's own 3D rig
// (render/rig3d.ts Rig3D, CL's law) with switches that each change one thing, for the owner's hands-on A/B comparisons.
// With every switch off it is Rig3D: the same code path, nothing re-implemented (tests/riglab.test.ts holds them equal).
// Experimental: nothing here is a recorded camera rule, and nothing reads it without ?camlab.
import { Rig3D } from '../rig3d';

export class LabRig extends Rig3D {
  /** Comparison "pitch and lens height". CL's law puts the lens at the eye's height at the neutral pitch (11° down)
   *  and lets the arm swing with the view, so aiming level lowers the lens by D × (sin 14° − sin 3°), 0.66 body
   *  heights. True holds the lens at the eye's height whenever the view is above the neutral pitch. Nothing else
   *  changes: the neutral pitch, the distance, the shoulder, the field of view, the body reference, the arm's
   *  horizontal reach at every pitch, and the rise when looking down are CL's */
  holdLens = false;

  protected override armFor(e: number, e0: number): [number, number, number] {
    const A = super.armFor(e, e0);
    if (this.holdLens && A[1] < 0) A[1] = 0;
    return A;
  }
}
