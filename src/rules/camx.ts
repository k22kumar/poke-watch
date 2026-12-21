// The experiment camera (task TW3; D53 item 4, D57 items 2 and 3, D61; docs/CAMERA.md "The experiment camera (TW3)"):
// one flag, off by default (`?camx=1` or the testing panel's switch), and the camera's testing values the owner tunes
// live in play. With the flag off the game draws today's camera exactly: nothing below is read.
//
// Every value here is a starting value (the brief's, from what is generally known of the reference games' cameras, set
// lower and closer as the owner asked), not a decision: the owner sets them in play.
//
// Drawing only: nothing here reaches the sim, collision, sensing, cover or concealment (D61 item 2: "Keep camera
// occlusion, gameplay visibility, physical collision and attack line of sight independent"). The one place the sim
// hears of it is the crosshair ray's `lensPass` (src/sim/types.ts AimRay): the aim follows what the lens passes, so the
// crosshair rests on what the shot meets (TW4 removes that coupling).
//
// Its own module with no imports, so the three.js side file can read the class rule without bundling the rules.

/** What a piece of geometry between the camera and the own Pokémon (or at the lens) makes the camera do, from the
 *  gameplay properties of its collider and never from its material role or its object (D61 item 2):
 *  - `retract`: it stops shots (walls, terrain, solid cover, logs, trunks). The camera moves so that it does not stand at
 *    the lens or between the lens and the own Pokémon; it never fades.
 *  - `conceal`: it stops sight but not shots (foliage, a concealment volume). It fades only as far as the camera with
 *    the flag off fades it, so an enemy it hides with the flag off stays hidden (`CAMX.conceal`).
 *  - `clear`: it stops neither (no collider, a grate, a railing, dressing). It fades where it stands in the way; the camera
 *    keeps its place.
 *  One function, so every collider with the same properties gets the same rule, whether it is static, moved,
 *  destructible or made by a Pokémon */
export type Obstruction = 'retract' | 'conceal' | 'clear';
export function obstructionOf(blocksShots: boolean, blocksSight: boolean): Obstruction {
  return blocksShots ? 'retract' : blocksSight ? 'conceal' : 'clear';
}
/** the class as a number, for a vertex attribute: 0 clear, 1 conceal, 2 retract */
export const OBSTRUCTION_CODE: Record<Obstruction, number> = { clear: 0, conceal: 1, retract: 2 };

/** The experiment camera's testing values (live, not saved; the panel's "Camera" rows). Each of the six dials the owner
 *  named (D53 item 4) has an on/off switch and a strength; off is today's behaviour for that dial */
export const CAMX = {
  /** the flag: the experiment camera on (`?camx=1`, or the panel's switch); off draws today's camera */
  on: false,
  /** "Horizontal movement smoothing": the lens's anchor follows the feet across the ground through a critically damped
   *  spring with this time constant (s). Off: 1:1 */
  horizontal: { on: true, time: 0.06 },
  /** "Vertical movement smoothing": the anchor follows the feet up and down on the ground (s). Off: today's step
   *  smoothing (CHASE_CONFIG.step) */
  vertical: { on: true, time: 0.1 },
  /** "Smoothing during jumps, falls and landings": the anchor's height in the air (s), and the catch after landing (s).
   *  Off: 1:1 in the air, as today */
  air: { on: true, air: 0.08, landing: 0.15 },
  /** "Camera displacement and recovery near obstacles": how fast the lens comes in (m/s), how long it holds once there is
   *  room (s), and how long it takes to go back out (s). Off: today's (RIG3D.in, hold, out) */
  obstacle: { on: true, in: 15, hold: 0.25, out: 0.45, instant: false },
  /** the look ahead (task CE): the lens starts coming in where the view's turn and the body's move will cut the arm in
   *  RIG3D.ahead s, a move by velocity. Off: the lens answers only to where the body and the view are (owner, 2026-12-21:
   *  "Camera inertia and velocity-based offsets: Disable them") */
  ahead: true,
  /** the vertical field of view (degrees); 0 is the game's (64°). The player's Settings offset adds to either */
  fov: 0,
  /** the size law: the follow distance as `distance` × the far bound of a body `reference` m tall × (height /
   *  reference) ^ `exponent`, never past the body's own far bound. Exponent 1 is today's law (every body the same share
   *  of the screen); under 1, big bodies fill a little more and small ones a little less (the owner's GW2 reading).
   *  `height`: the height row is for the reference body and grows with the same law, so the camera looks down on every
   *  body at the same angle (off: the same metres over every eye) */
  size: { exponent: 1, reference: 1.21, height: false },
  /** draw the own Pokémon and the camera at the frame's moment: the latest sim tick carried forward by its velocity,
   *  instead of between the last two ticks (which shows them up to one tick, 16.7 ms, late). Off: today's */
  predict: false,
  /** ask the browser for the mouse's raw movement (pointer lock's unadjustedMovement: no operating-system acceleration),
   *  from the next time the game takes the mouse. Off: today's */
  rawMouse: false,
  /** "Positional follow-through during normal movement": the lens trails the body in its direction of travel by at most
   *  `most` m, then settles over about `settle` s. Off: none (today) */
  follow: { on: true, most: 0.25, settle: 0.3 },
  /** "Camera rotation and aiming responsiveness": the view's turn from mouse or stick follows the input through this
   *  time constant (s). 0: instant (today). The view's yaw and pitch are exactly the input whenever this is 0 or off */
  rotation: { on: true, time: 0 },
  /** the follow distance as a share of the far bound (today FRAMING.law.share 0.6; Pichu about 1.1 m, at 0.8 about
   *  1.4 m). Never past the far bound (rules/framing.ts followDistance) */
  distance: 0.8,
  /** the lens's height offset from the eye (m): reaches down to half the eye's height and up to `HEIGHT_MAX` above it
   *  (0.3 m until the owner raised it, 2026-12-21: "Raise the height cap and test a camera position 1.2–1.5 m above eye
   *  level") */
  height: 0,
  /** near a wall on the right (D57 item 3, "Try both live"): 0 moves the lens in smoothly and steadily (today's pull-in,
   *  at the obstacle dial's speed); 1 swaps to the left shoulder */
  wall: {
    swap: 0,
    /** swap when the right shoulder has less than this share of its room and the left has more */
    swapRoom: 0.4,
    /** swap back once the right shoulder has this share of its room again */
    backRoom: 0.8,
    /** the room must hold this long (s) before either swap */
    hold: 0.3,
    /** the swap's move across, from one shoulder to the other (s) */
    transition: 0.35,
  },
  /** the camera keeps the own Pokémon in view (D57 item 2): when geometry that stops shots hides more than `threshold`
   *  of the body's sample points for longer than `hold` s, the lens moves to the nearest point that sees the body (in
   *  along the arm, then up, then toward the middle). It comes back once no more than `threshold − release` is hidden for
   *  `hold` s. `up` m: the most it rises */
  keep: { on: true, threshold: 0.35, hold: 0.1, release: 0.15, up: 1.2 },
  /** concealment (geometry that stops sight but not shots) fades as the camera with the flag off fades it (1), or never
   *  (0: the silhouette shows the own Pokémon instead) */
  conceal: 1,
  /** the own silhouette as the fallback (D61 item 3): it shows once more than `threshold` of the body's sample points
   *  stay hidden after the camera has moved, and goes once no more than `threshold − release` is; it fades in and out at
   *  `speed` a second. Its colour and opacity are the "Own silhouette" rows */
  silhouette: { threshold: 0.05, release: 0.04, speed: 6 },
  /** the sample points on the own body for the keep-in-view test and the silhouette's threshold: [across, up], across as
   *  a fraction of the body's radius along the view's right, up as a fraction of its height, on the body's front toward
   *  the lens (as TW1's card depth puts the picture) */
  samples: [[0, 0.5], [0, 0.9], [0, 0.15], [-0.8, 0.5], [0.8, 0.5], [-0.6, 0.85], [0.6, 0.85], [-0.6, 0.15], [0.6, 0.15]] as readonly (readonly [number, number])[],
};
export type CamX = typeof CAMX;
/** the most the height row lifts the lens over the eye (m) */
export const HEIGHT_MAX = 2;

/** "GW2 tight"'s distance share and lens height (calibrated: docs/tasks/TW3.md "The rigid camera") */
const GW2_DISTANCE = 0.57, GW2_HEIGHT = 1.2;
/** a preset's values: any of CAMX's, nested as CAMX is */
type Deep<T> = { [K in keyof T]?: T[K] extends readonly unknown[] ? T[K] : T[K] extends object ? Deep<T[K]> : T[K] };
/** the starting values, kept to put back before a preset applies (a preset is the starting values plus its own) */
const START: CamX = structuredClone(CAMX);

/** The camera presets (the owner, 2026-12-21, from measurements of Plants vs. Zombies: Garden Warfare 2's camera; the
 *  values as the owner gave them, unchanged). Each applies over the starting values; the flag stays as it is. Testing
 *  values: picked from the panel's "Preset" row or `?campreset=<index>`, never the default */
/** "GW2 tight" as the owner first gave it (2026-12-21); "GW2 soft" keeps it as its base */
const GW2_TIGHT_FIRST: Deep<CamX> = {
  distance: 0.4, height: 0.3,
  horizontal: { on: true, time: 0.03 }, vertical: { on: true, time: 0.05 }, air: { on: true, air: 0.06, landing: 0.15 },
  follow: { on: false }, rotation: { on: true, time: 0 },
  obstacle: { on: true, in: 15, hold: 0.25, out: 0.45 }, wall: { swap: 0 },
};
/** "GW2 tight" as the owner decided it after the measurements (2026-12-21): a rigid shoulder camera. No smoothing on any
 *  axis (the vertical and air dials on at 0 s: 1:1, no step smoothing), no follow-through, no turn smoothing, no look
 *  ahead, the lens pulled in at once; 70° vertical; the size law's exponent 0.7; drawn at the frame's moment; raw mouse.
 *  The distance and height are the calibration of docs/tasks/TW3.md "The rigid camera" (about 55 % of the screen's height
 *  for a medium body, the lens 1.2–1.5 m over the eye) */
const GW2_TIGHT: Deep<CamX> = {
  distance: GW2_DISTANCE, height: GW2_HEIGHT, fov: 70, size: { exponent: 0.7, reference: 1.21, height: true },
  horizontal: { on: false }, vertical: { on: true, time: 0 }, air: { on: true, air: 0, landing: 0 },
  follow: { on: false }, rotation: { on: false, time: 0 }, ahead: false,
  obstacle: { on: true, in: 15, hold: 0.25, out: 0.45, instant: true }, wall: { swap: 0 },
  predict: true, rawMouse: true,
};
export const CAMX_PRESETS: readonly { name: string; values: Deep<CamX> }[] = [
  { name: 'Starting values', values: {} },
  { name: 'GW2 tight', values: GW2_TIGHT },
  { name: 'GW2 soft', values: { ...GW2_TIGHT_FIRST, horizontal: { on: true, time: 0.06 }, air: { on: true, air: 0.1, landing: 0.2 }, follow: { on: true, most: 0.15, settle: 0.25 } } },
  { name: 'GW2 tight + swap', values: { ...GW2_TIGHT, wall: { swap: 1 } } },
];
let preset = 0;
/** the preset applied last (its index in CAMX_PRESETS) */
export const camxPreset = (): number => preset;
/** put the starting values back, then the preset's own (the flag `on` stays as it is); `x`: the values to change */
export function applyCamxPreset(index: number, x: CamX = CAMX): void {
  const i = Math.max(0, Math.min(CAMX_PRESETS.length - 1, Math.round(index)));
  const assign = (to: Record<string, unknown>, from: Record<string, unknown>) => {
    for (const [k, v] of Object.entries(from)) {
      if (k === 'on' && to === (x as unknown)) continue;
      if (v && typeof v === 'object' && !Array.isArray(v)) assign(to[k] as Record<string, unknown>, v as Record<string, unknown>);
      else to[k] = Array.isArray(v) ? v.slice() : v;
    }
  };
  assign(x as never, structuredClone(START) as never);
  assign(x as never, CAMX_PRESETS[i].values as never);
  if (x === CAMX) preset = i;
}
/** the preset a page asks for (`?campreset=<index>`), or null */
export const camxPresetFrom = (params: { get(k: string): string | null }): number | null => {
  const v = params.get('campreset');
  return v !== null && /^\d+$/.test(v) && Number(v) < CAMX_PRESETS.length ? Number(v) : null;
};

/** the flag a page asks for (`?camx=1`); anything else leaves it off */
export const camxFrom = (params: { get(k: string): string | null }): boolean => params.get('camx') === '1';

type Row = { group: string; label: string; help: string; kind: 'number'; min: number; max: number; step: number; get(): number; set(v: number): void; refresh?: boolean };
const sw = (group: string, label: string, help: string, get: () => boolean, set: (v: boolean) => void): Row =>
  ({ group, label, help, kind: 'number', min: 0, max: 1, step: 1, get: () => (get() ? 1 : 0), set: (v) => set(v >= 0.5) });
const num = (group: string, label: string, help: string, min: number, max: number, step: number, get: () => number, set: (v: number) => void): Row =>
  ({ group, label, help, kind: 'number', min, max, step, get, set });

const C = 'Camera', S = 'Camera: smoothing dials', W = 'Camera: near a wall', K = 'Camera: keep your Pokémon in view', SIL = 'Camera: silhouette';
/** the testing panel's camera rows (rules/picture.ts TESTING_ROWS takes them, after the picture's rows) */
export const CAMX_ROWS: Row[] = [
  sw(C, 'Experiment camera on (1) / off (0)', 'the experiment camera (TW3); off is today\'s camera', () => CAMX.on, (v) => { CAMX.on = v; }),
  { ...num(C, 'Preset', `the camera's values at once: ${CAMX_PRESETS.map((p, i) => `${i} ${p.name}`).join(', ')}`, 0, CAMX_PRESETS.length - 1, 1, camxPreset, (v) => applyCamxPreset(v)), refresh: true },
  num(C, 'Distance (share of far)', 'how far behind your Pokémon the camera follows, as a share of the farthest it may go (today 0.6)', 0.3, 1, 0.05, () => CAMX.distance, (v) => { CAMX.distance = v; }),
  num(C, 'Height (m)', `the camera's height over your Pokémon's eye (down to half the eye's height, up to ${HEIGHT_MAX} m)`, -1, HEIGHT_MAX, 0.05, () => CAMX.height, (v) => { CAMX.height = v; }),
  num(C, 'Field of view (°, 0 = game\'s)', 'the camera\'s vertical field of view; 0 keeps the game\'s 64° (your Settings offset adds to either)', 0, 90, 1, () => CAMX.fov, (v) => { CAMX.fov = v; }),
  num(C, 'Size exponent', 'how the distance grows with size: 1 keeps every Pokémon the same size on screen; under 1 big ones fill a little more', 0.3, 1, 0.05, () => CAMX.size.exponent, (v) => { CAMX.size.exponent = v; }),
  sw(C, 'Height grows with size', 'the height row is for a medium Pokémon and grows with size as the distance does (same view angle for every Pokémon)', () => CAMX.size.height, (v) => { CAMX.size.height = v; }),
  num(C, 'Size reference (m)', 'the height the distance share is set for (1.21 m: a medium Pokémon)', 0.5, 3, 0.01, () => CAMX.size.reference, (v) => { CAMX.size.reference = v; }),
  sw(C, 'Draw at the frame\'s moment', 'your Pokémon and the camera drawn where they are now, not up to one tick behind', () => CAMX.predict, (v) => { CAMX.predict = v; }),
  sw(C, 'Raw mouse', 'no operating-system mouse acceleration (from the next time the game takes the mouse)', () => CAMX.rawMouse, (v) => { CAMX.rawMouse = v; }),
  sw(S, 'Horizontal smoothing on', 'the camera follows your Pokémon across the ground through a soft spring', () => CAMX.horizontal.on, (v) => { CAMX.horizontal.on = v; }),
  num(S, 'Horizontal smoothing (s)', 'the spring\'s time: more is softer, and trails more', 0, 0.3, 0.01, () => CAMX.horizontal.time, (v) => { CAMX.horizontal.time = v; }),
  sw(S, 'Vertical smoothing on', 'the camera follows steps and slopes up and down softly (off: today\'s step smoothing)', () => CAMX.vertical.on, (v) => { CAMX.vertical.on = v; }),
  num(S, 'Vertical smoothing (s)', 'the spring\'s time on the ground', 0, 0.4, 0.01, () => CAMX.vertical.time, (v) => { CAMX.vertical.time = v; }),
  sw(S, 'Jumps, falls, landings on', 'the camera follows jumps and falls softly and catches the landing (off: 1:1 in the air)', () => CAMX.air.on, (v) => { CAMX.air.on = v; }),
  num(S, 'In the air (s)', 'the spring\'s time in the air', 0, 0.4, 0.01, () => CAMX.air.air, (v) => { CAMX.air.air = v; }),
  num(S, 'Landing catch (s)', 'the spring\'s time just after landing', 0, 0.5, 0.01, () => CAMX.air.landing, (v) => { CAMX.air.landing = v; }),
  sw(S, 'Obstacle moves on', 'your own values for how the camera comes in at walls and goes back out (off: today\'s)', () => CAMX.obstacle.on, (v) => { CAMX.obstacle.on = v; }),
  num(S, 'Coming in (m/s)', 'how fast the camera moves in when something is in the way', 2, 40, 1, () => CAMX.obstacle.in, (v) => { CAMX.obstacle.in = v; }),
  num(S, 'Hold (s)', 'how long there must be room before the camera goes back out', 0, 1.5, 0.05, () => CAMX.obstacle.hold, (v) => { CAMX.obstacle.hold = v; }),
  num(S, 'Going out (s)', 'how long the camera takes to go back out', 0.05, 2, 0.05, () => CAMX.obstacle.out, (v) => { CAMX.obstacle.out = v; }),
  sw(S, 'Pull in at once', 'when something is in the way the camera moves in at once, not at the speed above', () => CAMX.obstacle.instant, (v) => { CAMX.obstacle.instant = v; }),
  sw(S, 'Look ahead', 'the camera starts coming in where your turn or move is about to cut it (a move by velocity)', () => CAMX.ahead, (v) => { CAMX.ahead = v; }),
  sw(S, 'Follow-through on', 'the camera trails your Pokémon a little as it moves, then settles', () => CAMX.follow.on, (v) => { CAMX.follow.on = v; }),
  num(S, 'Follow-through most (m)', 'the farthest the camera trails behind', 0, 0.8, 0.05, () => CAMX.follow.most, (v) => { CAMX.follow.most = v; }),
  num(S, 'Follow-through settle (s)', 'how long it takes to settle', 0.05, 1, 0.05, () => CAMX.follow.settle, (v) => { CAMX.follow.settle = v; }),
  sw(S, 'Turn smoothing on', 'the view\'s turn follows the mouse or stick through a spring (0 s: instant)', () => CAMX.rotation.on, (v) => { CAMX.rotation.on = v; }),
  num(S, 'Turn smoothing (s)', '0 is instant: the view turns exactly with your input', 0, 0.2, 0.005, () => CAMX.rotation.time, (v) => { CAMX.rotation.time = v; }),
  sw(W, 'Swap shoulder (1) / move in (0)', 'near a wall on the right: swap to the left shoulder (1), or move in smoothly (0)', () => CAMX.wall.swap >= 0.5, (v) => { CAMX.wall.swap = v ? 1 : 0; }),
  num(W, 'Room to swap', 'swap when the right side has less than this share of its room', 0, 1, 0.05, () => CAMX.wall.swapRoom, (v) => { CAMX.wall.swapRoom = v; }),
  num(W, 'Room to swap back', 'swap back once the right side has this share of its room', 0, 1, 0.05, () => CAMX.wall.backRoom, (v) => { CAMX.wall.backRoom = v; }),
  num(W, 'Swap hold (s)', 'how long the room must hold before a swap', 0, 2, 0.05, () => CAMX.wall.hold, (v) => { CAMX.wall.hold = v; }),
  num(W, 'Swap time (s)', 'how long the move from one shoulder to the other takes', 0.05, 1.5, 0.05, () => CAMX.wall.transition, (v) => { CAMX.wall.transition = v; }),
  sw(K, 'Keep in view on', 'the camera moves so a wall or solid cover does not hide your Pokémon', () => CAMX.keep.on, (v) => { CAMX.keep.on = v; }),
  num(K, 'Hidden share to move', 'how much of your Pokémon must be hidden before the camera moves', 0.05, 1, 0.05, () => CAMX.keep.threshold, (v) => { CAMX.keep.threshold = v; }),
  num(K, 'Hold (s)', 'how long it must be hidden before the camera moves, and clear before it comes back', 0, 1, 0.05, () => CAMX.keep.hold, (v) => { CAMX.keep.hold = v; }),
  num(K, 'Come-back margin', 'how much less must be hidden before the camera comes back (stops it going back and forth)', 0, 0.5, 0.05, () => CAMX.keep.release, (v) => { CAMX.keep.release = v; }),
  num(K, 'Highest rise (m)', 'how far the camera may rise to see your Pokémon', 0, 2, 0.1, () => CAMX.keep.up, (v) => { CAMX.keep.up = v; }),
  sw(K, 'Leaves and grass fade (1) / never (0)', 'cover that hides but does not stop shots: fades as today (1), or never fades (0)', () => CAMX.conceal >= 0.5, (v) => { CAMX.conceal = v ? 1 : 0; }),
  num(SIL, 'Shows from (hidden share)', 'the silhouette shows once this much of your Pokémon stays hidden', 0, 1, 0.01, () => CAMX.silhouette.threshold, (v) => { CAMX.silhouette.threshold = v; }),
  num(SIL, 'Goes margin', 'how much less must be hidden before it goes (stops flicker)', 0, 0.5, 0.01, () => CAMX.silhouette.release, (v) => { CAMX.silhouette.release = v; }),
  num(SIL, 'Fade speed', 'how fast it fades in and out (per second)', 0.5, 30, 0.5, () => CAMX.silhouette.speed, (v) => { CAMX.silhouette.speed = v; }),
];
