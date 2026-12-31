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

/** the title's backdrop turns slowly behind the menus. In a window the player is not using, that turn is drawn at this
 *  rate instead of the display's; the turn's speed is the same (0.15° a frame) */
export const UNFOCUSED_TITLE_FPS = 30;

/** Seconds of the title to draw now, or 0 to wait: every frame while the window has the focus */
export class TitlePacer {
  private due = 0;
  next(dt: number, focused: boolean): number {
    this.due += dt;
    // a frame's rounding: at 60 Hz every second frame, at 120 Hz every fourth
    if (!focused && this.due < 1 / UNFOCUSED_TITLE_FPS - 0.002) return 0;
    const t = this.due;
    this.due = 0;
    return t;
  }
}
