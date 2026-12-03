// The 3D view's per-enemy visibility shares (task VR, D26; the rule is data in rules/visibility.ts, the layers are in
// docs/VISIBILITY.md). Two gates with one shape: `vis` is each enemy slot's share, 0..1, eased toward its last test.
//
// InfoGate, the anti-peek gate (task I2b; WORLDGEN3D CL-Q7 as amended by D26, docs/CAMERA.md "Camera peek"): an enemy
// is seen only while the player's eye sees it, so a lens that rises over cover (looking down, CL-Q4) or sits off the
// shoulder shows nothing the sight origin does not. The query is CL's (sim/aim.ts frameEye once a frame, then
// eyeSeesPoint along VISIBILITY.eye.rays: the top, then the centre), a pure function of the sim state. Under the `eye`
// policy its share hides the body, its blob shadow and the marks.
//
// CameraGate, natural hiding's mark test (D26; owner, VR answer 1): an enemy is seen while any of the sample points on
// its card (VISIBILITY.camera.samples) is clear from the lens. Under the `camera` policy the depth buffer hides the body
// and this share hides only the marks ("hidden by the world" signals, hit feedback, damage numbers).
//
// Rate (CL's proposal, measured there): only enemies in the view are tested, each every `rate`-th frame (staggered by
// slot), and one that comes into view or into play is tested on its first frame. Owner (2026-11-27, D16): a share fades
// out and back in over about `fade` s, so the test's latency (at most rate − 1 frames) and a flicker at a cover's edge
// do not show as a pop. Nothing here touches the sim or the replay hash.
import { frameEye, eyeSeesPoint, FRAME_EYE } from '../sim/aim';
import { worldOf } from '../sim/worldquery';
import { MASK } from '../sim/spatial';
import { QF } from '../world/sight';
import { VISIBILITY, type BodyPolicy } from '../rules/visibility';
import type { SimContext } from '../sim/types';

/** the anti-peek gate's rays, rate and fade (rules/visibility.ts VISIBILITY.eye) */
export const GATE = VISIBILITY.eye;

/** natural hiding's mark test treats foliage as open (a bush or the tall grass does not hide a mark: the leaves show
 *  through) and wall props as solid up to their tops, as the lens sees them */
const CAMERA_FLAGS = QF.foliage | QF.tops;

abstract class ShareGate {
  /** how much of each enemy slot is seen, 0..1 (eased toward its last test) */
  vis = new Float32Array(0);
  /** the last test's answer per slot, and whether the slot was in view and alive at the last update */
  private seen = new Uint8Array(0);
  private live = new Uint8Array(0);
  private frame = 0;
  /** queries made at the last update (a diagnostic) and its time (ms); the last 600 times */
  tested = 0; ms = 0;
  readonly samples: number[] = [];

  constructor(private readonly R: { readonly rate: number; readonly fade: number }) {}

  private size(n: number) {
    if (this.vis.length >= n) return;
    const m = Math.max(n, this.vis.length * 2, 64);
    const v = new Float32Array(m); v.set(this.vis); this.vis = v;
    const s = new Uint8Array(m); s.set(this.seen); this.seen = s;
    const l = new Uint8Array(m); l.set(this.live); this.live = l;
  }

  /** forget every slot (a new run or stage) */
  reset() { this.vis.fill(0); this.seen.fill(0); this.live.fill(0); this.frame = 0; }

  /** this update's tests begin: nothing prepared yet */
  protected abstract begin(lens: ArrayLike<number> | undefined): void;
  /** is live enemy i seen? */
  protected abstract sees(ctx: SimContext, i: number): boolean;

  /** one drawn frame: test the slots due, then ease each slot's share toward its answer over `dt` s.
   *  `inView(i)`: is live enemy i inside the view (with a margin)? `lens`: the camera's position (CameraGate) */
  update(ctx: SimContext, dt: number, inView: (i: number) => boolean, lens?: ArrayLike<number>) {
    const t0 = performance.now();
    const E = ctx.enemies, R = this.R;
    this.size(E.hi);
    const f = this.frame++, k = dt > 0 ? Math.min(1, dt / R.fade) : 0;
    this.begin(lens);
    this.tested = 0;
    for (let i = 0; i < E.hi; i++) {
      if (!E.alive[i]) { this.vis[i] = 0; this.seen[i] = 0; this.live[i] = 0; continue; }
      const view = inView(i);
      if (!view) { this.live[i] = 0; continue; }
      const fresh = !this.live[i];
      if (fresh || (i + f) % R.rate === 0) {
        this.seen[i] = this.sees(ctx, i) ? 1 : 0;
        this.tested++;
        // an enemy that comes into view starts at its answer: nothing to fade from
        if (fresh) this.vis[i] = this.seen[i];
      }
      this.live[i] = 1;
      const want = this.seen[i], v = this.vis[i];
      this.vis[i] = want > v ? Math.min(want, v + k) : Math.max(want, v - k);
    }
    this.ms = performance.now() - t0;
    this.samples.push(this.ms);
    if (this.samples.length > 600) this.samples.splice(0, 300);
  }
}

/** the anti-peek gate: does the player's eye see the enemy? (the `eye` policy) */
export class InfoGate extends ShareGate {
  private eye: typeof FRAME_EYE | null = null;
  constructor() { super(VISIBILITY.eye); }
  protected begin() { this.eye = null; }
  protected sees(ctx: SimContext, i: number): boolean {
    // the eye is found once a frame, and only when a test is due
    const eye = (this.eye ??= frameEye(ctx)), E = ctx.enemies;
    for (const h of VISIBILITY.eye.rays) if (eyeSeesPoint(ctx, eye, E.x[i], E.y[i] + E.tall[i] * h, E.z[i])) return true;
    return false;
  }
}

/** natural hiding's mark test: is any part of the enemy's card clear from the lens? (the `camera` policy) */
export class CameraGate extends ShareGate {
  private lx = 0; private ly = 0; private lz = 0; private has = false;
  constructor() { super(VISIBILITY.camera); }
  protected begin(lens: ArrayLike<number> | undefined) {
    this.has = !!lens;
    if (lens) { this.lx = lens[0]; this.ly = lens[1]; this.lz = lens[2]; }
  }
  protected sees(ctx: SimContext, i: number): boolean {
    if (!this.has) return true;
    const E = ctx.enemies, W = worldOf(ctx);
    const x = E.x[i], y = E.y[i], z = E.z[i], h = E.tall[i], r = E.radius[i];
    // the view's right at the enemy (the card faces the lens): perpendicular to the lens's line to it, on the ground
    const dx = x - this.lx, dz = z - this.lz, L = Math.hypot(dx, dz) || 1, rx = dz / L, rz = -dx / L;
    for (const [a, u] of VISIBILITY.camera.samples)
      if (W.segmentClear(this.lx, this.ly, this.lz, x + rx * a * r, y + h * u, z + rz * a * r, MASK.los, CAMERA_FLAGS)) return true;
    return false;
  }
}

/** the per-enemy shares the 3D view draws by, under a body policy: `marks` hides the marks (and the gate tools read),
 *  `body(i)` is the share the body and its blob shadow are drawn at (always 1 under natural hiding: the depth buffer
 *  hides what the world covers) */
export class Visibility {
  readonly marks: InfoGate | CameraGate;
  constructor(readonly policy: BodyPolicy) { this.marks = policy === 'eye' ? new InfoGate() : new CameraGate(); }
  body(i: number): number { return this.policy === 'eye' ? this.marks.vis[i] : 1; }
}
