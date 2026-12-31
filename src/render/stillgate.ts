// Which frames the page draws (task QM8, docs/LOAD_AUDIT.md findings 13 and 14; docs/RENDER3D.md "A screen that stands
// still"). The page's loop runs at the display's rate on every screen, because the gamepad is polled and the music
// fades on it. Drawing the 3D scene is what costs, so a screen whose picture cannot change is not drawn again: a pause,
// and a run that has ended once its last effects have played out. It is drawn once more for each thing that does change
// it (`owe`: a resize, a setting, art that arrived, the tab shown again). No DOM and no clock: main.ts feeds it.

/** what the frame loop shows: a run being played, a pause, or a run that has ended */
export type Scene = 'play' | 'pause' | 'end';
/** what a frame does: draw with time passing, draw the same moment again, or draw nothing */
export type FrameKind = 'live' | 'still' | 'skip';

/** seconds the picture goes on after a run ends: the faint, the rings, the numbers and the last effects finish */
export const END_SETTLE = 3;
/** frames drawn for one change: the scene's targets and uploads can take a frame or two (main.ts prepareScene draws as
 *  many before a match) */
export const OWED = 3;

/** frames of play after a screen stood still that play at most `RESUME_STEP` seconds each. A scene that was not drawn for
 *  minutes can be slow to draw once (its textures were put away, the chip slowed down); that wait is not time the player
 *  could use, so it must not come back as a jump in play */
export const RESUME_FRAMES = 4, RESUME_STEP = 1 / 30;

export class StillGate {
  private scene: Scene = 'play';
  private owed = 0;
  private fresh = 0;
  private settle = 0;

  /** something the picture shows has changed: a screen that stands is drawn again */
  owe(frames = OWED) { this.owed = Math.max(this.owed, frames); }

  /** the page was away (the tab was hidden): play goes on as after a pause */
  back() { this.fresh = RESUME_FRAMES; this.owe(); }

  /** the seconds a live frame passes, `dt` after the last one */
  time(dt: number): number {
    if (this.fresh <= 0) return dt;
    this.fresh--;
    return Math.min(dt, RESUME_STEP);
  }

  /** this frame, `dt` seconds after the last one */
  next(scene: Scene, dt: number): FrameKind {
    if (scene !== this.scene) {
      this.scene = scene;
      this.settle = scene === 'end' ? END_SETTLE : 0;
      this.owe(1); // the first frame of a pause: the HUD without the crosshair's marks
    }
    if (scene === 'play') { this.owed = 0; return 'live'; }
    if (this.settle > 0) { this.settle -= dt; return 'live'; }
    this.fresh = RESUME_FRAMES;
    if (this.owed <= 0) return 'skip';
    this.owed--;
    return 'still';
  }
}

/** the title's backdrop turns slowly behind the menus. It is drawn at most this often a second, however fast the display
 *  is, and less often in a window the player is not using. The turn's speed is the same at any rate. Play has no limit */
export const TITLE_FPS = 60, UNFOCUSED_TITLE_FPS = 30;
/** a frame this much early (seconds) still counts as on time, so a 60 Hz display's uneven frames are all drawn */
const SLACK = 0.001;

/** Seconds of the title to draw now, or 0 to wait */
export class TitlePacer {
  private due = 0;
  private since = 0;
  private asked = false;

  /** the picture is gone (a resize clears the canvas): the next frame is drawn whatever the rate */
  ask() { this.asked = true; }

  next(dt: number, focused: boolean): number {
    this.due += dt; this.since += dt;
    const step = 1 / (focused ? TITLE_FPS : UNFOCUSED_TITLE_FPS);
    if (this.since <= 0 || (!this.asked && this.due < step - SLACK)) return 0;
    // what is over counts towards the next one: 144 Hz has no even share of 60 (it draws after 2, 2 and 3 frames). A long
    // frame leaves less than one step over, so it is not made up for with a run of quick ones
    this.due = Math.max(0, this.due - step) % step;
    const t = this.since;
    this.since = 0; this.asked = false;
    return t;
  }
}
