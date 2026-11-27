// The information gate against camera peek (task I2b; WORLDGEN3D CL-Q7, docs/CAMERA.md "Camera peek"): the 3D view
// draws an enemy body only while the player's eye sees it, so a lens that rises over cover (looking down, CL-Q4) or
// sits off the shoulder shows nothing the sight origin does not. The query is CL's (sim/aim.ts frameEye once a frame,
// then eyeSeesEnemy: two thin rays, top and centre), a pure function of the sim state; nothing here touches the sim or
// the replay hash.
//
// Rate (CL's proposal, measured there): only enemies in the view are tested, each every RATE-th frame (staggered by
// slot), and one that comes into view or into play is tested on its first frame. Owner (2026-11-27, D16): a gated enemy
// fades out and back in over about FADE s, so the test's latency (at most RATE − 1 frames) and a flicker at a cover's
// edge do not show as a pop. What else the gate hides (signals "hidden by the world") is I2c's; I2b gates the body and
// its blob shadow.
import { frameEye, eyeSeesEnemy, FRAME_EYE } from '../sim/aim';
import type { SimContext } from '../sim/types';

export const GATE = {
  /** each in-view enemy is re-tested every RATE frames (15 Hz at 60 fps) */
  rate: 4,
  /** the fade out and back in (s; owner, D16) */
  fade: 0.1,
};

export class InfoGate {
  /** how much of each enemy slot is drawn, 0..1 (eased toward its last test) */
  vis = new Float32Array(0);
  /** the last test's answer per slot, and whether the slot was in view and alive at the last update */
  private seen = new Uint8Array(0);
  private live = new Uint8Array(0);
  private frame = 0;
  /** queries made at the last update (a diagnostic; ≤ 2 rays each) and its time (ms); the last 600 times */
  tested = 0; ms = 0;
  readonly samples: number[] = [];

  private size(n: number) {
    if (this.vis.length >= n) return;
    const m = Math.max(n, this.vis.length * 2, 64);
    const v = new Float32Array(m); v.set(this.vis); this.vis = v;
    const s = new Uint8Array(m); s.set(this.seen); this.seen = s;
    const l = new Uint8Array(m); l.set(this.live); this.live = l;
  }

  /** forget every slot (a new run or stage) */
  reset() { this.vis.fill(0); this.seen.fill(0); this.live.fill(0); this.frame = 0; }

  /** one drawn frame: test the slots due, then ease each slot's drawn share toward its answer over `dt` s.
   *  `inView(i)`: is live enemy i inside the view (with a margin)? */
  update(ctx: SimContext, dt: number, inView: (i: number) => boolean) {
    const t0 = performance.now();
    const E = ctx.enemies;
    this.size(E.hi);
    const f = this.frame++, k = dt > 0 ? Math.min(1, dt / GATE.fade) : 0;
    let eye: typeof FRAME_EYE | null = null;
    this.tested = 0;
    for (let i = 0; i < E.hi; i++) {
      if (!E.alive[i]) { this.vis[i] = 0; this.seen[i] = 0; this.live[i] = 0; continue; }
      const view = inView(i);
      if (!view) { this.live[i] = 0; continue; }
      const fresh = !this.live[i];
      if (fresh || (i + f) % GATE.rate === 0) {
        eye ??= frameEye(ctx);
        this.seen[i] = eyeSeesEnemy(ctx, eye, i) ? 1 : 0;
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
