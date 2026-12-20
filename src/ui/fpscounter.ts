// The players' frame-rate counter (task FPS; owner, 2026-12-20: "if possible can you make permeant option for players to
// turn on fps count so i can see as i gameplay? (keep on by default)"; answers "FPS only", "Top-right corner"). Pure: no
// DOM, no clock of its own. main.ts frame() pushes the interval between two drawn frames (requestAnimationFrame to
// requestAnimationFrame); the meter answers a new whole number about twice a second, and ui.ts shows it. The ?perf=1
// developer graph (ui/perfhud.ts, ui/perfstats.ts) is separate and unchanged.

/** frames per second over a list of frame intervals (ms): the frame count over the time they cover, rounded to a whole
 *  number. 0 for an empty list or no time */
export function fpsOf(intervalsMs: readonly number[]): number {
  let sum = 0;
  for (const ms of intervalsMs) sum += ms;
  return sum > 0 ? Math.round((intervalsMs.length * 1000) / sum) : 0;
}

/** the counter's text for a frame rate */
export const fpsText = (fps: number) => `${fps} fps`;

export class FpsMeter {
  private readonly win: number[] = [];
  private sum = 0;

  /** @param windowMs the averaging window: a number is answered once the intervals pushed since the last answer cover
   *  this much time (task FPS, D10: 500 ms, so the number is steady and changes at most about twice a second)
   *  @param gapMs an interval longer than this is not a drawn frame of play but a pause of the page (a hidden tab, a
   *  sleeping laptop): it is dropped and the window starts again, so the number never reads 0 after a tab switch */
  constructor(readonly windowMs = 500, readonly gapMs = 1000) {}

  /** one drawn frame's interval (ms). Returns the new frame rate when the window is full, else null */
  push(intervalMs: number): number | null {
    if (!(intervalMs > 0)) return null;
    if (intervalMs > this.gapMs) { this.reset(); return null; }
    this.win.push(intervalMs);
    this.sum += intervalMs;
    if (this.sum < this.windowMs) return null;
    const fps = fpsOf(this.win);
    this.reset();
    return fps;
  }

  reset() { this.win.length = 0; this.sum = 0; }
}
