// Dynamic resolution (task TW2; owner, D54 item 3: "Consider optional dynamic resolution scaling to maintain a
// configurable target frame rate"; docs/RENDER3D.md "The clean picture (TW2)"). No three, no DOM: the scene feeds it the
// frame interval and reads the render scale back.
//
// The signal is the frame interval (requestAnimationFrame to requestAnimationFrame), the one signal both backends give
// without a cost: GPU timestamps run only with ?perf=1 (they cost a resolve a frame), and they miss a CPU-bound frame
// (ROADMAP F304). The interval tells a missed target reliably (a frame that runs over its budget waits for the next
// refresh, so the interval jumps); it cannot tell how much room is left under the target, because vsync holds it at the
// refresh period. So the controller lowers the scale on a miss, in proportion to the miss, and probes upward one small
// step at a time while the target holds; a probe that misses soon after doubles the wait before the next probe (up to 8×),
// so the picture does not pulse between two steps.

export interface DynamicSettings {
  /** the frame rate to hold (frames a second); 0 is off */
  target: number;
  /** the highest scale (the player's render scale) and the lowest (the testing value `PICTURE.dynamic.floor`) */
  ceiling: number; floor: number;
  /** seconds between two changes */
  hold: number;
}

/** frames in the window the controller judges */
const WINDOW = 30;
/** a window misses when its 75th percentile runs this much over the budget; it holds when every frame is within the next */
const MISS = 1.15, HOLDS = 1.05;
/** the upward probe, and the largest single cut (a share of the scale) */
const PROBE = 0.05, CUT_MIN = 0.8;
/** an interval longer than this is a pause, a hidden tab or a load: it is not a frame */
const GAP_MS = 250;

export class DynamicResolution {
  scale = 1;
  private win: number[] = [];
  private since = 0;
  private backoff = 1;
  /** seconds since the last raise (a miss soon after one backs the next raise off) */
  private sinceRaise = Infinity;
  /** feed one frame interval (ms); returns the render scale to draw the next frame at */
  frame(ms: number, s: DynamicSettings): number {
    const top = Math.max(s.floor, s.ceiling);
    if (!(s.target > 0)) { this.scale = top; this.win.length = 0; this.since = 0; this.backoff = 1; return this.scale; }
    this.scale = Math.min(top, Math.max(s.floor, this.scale));
    if (!(ms > 0) || ms > GAP_MS) return this.scale;
    this.since += ms / 1000; this.sinceRaise += ms / 1000;
    this.win.push(ms);
    if (this.win.length > WINDOW) this.win.shift();
    if (this.win.length < WINDOW || this.since < s.hold) return this.scale;
    const budget = 1000 / s.target;
    const sorted = [...this.win].sort((a, b) => a - b), p75 = sorted[Math.floor(0.75 * (sorted.length - 1))];
    if (p75 > budget * MISS && this.scale > s.floor) {
      // the pixel count goes with the square of the scale: cut it by the share the frame runs over
      const cut = Math.max(CUT_MIN, Math.min(0.95, Math.sqrt(budget / p75)));
      this.scale = Math.max(s.floor, this.scale * cut);
      if (this.sinceRaise < 2 * s.hold * this.backoff) this.backoff = Math.min(8, this.backoff * 2);
      this.reset();
    } else if (sorted[sorted.length - 1] <= budget * HOLDS && this.scale < top && this.since >= s.hold * this.backoff) {
      this.scale = Math.min(top, this.scale + PROBE);
      this.sinceRaise = 0;
      this.reset();
    }
    return this.scale;
  }
  private reset() { this.win.length = 0; this.since = 0; }
}
