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
  /** task TW3, every other camera number as a testing value (the owner, 2026-12-21: "add all the possible camera
   *  tuning so I can just manually tune myself"). Each starts at the value the game uses today (`FRAMING`,
   *  `CHASE_CONFIG`, `RIG3D`), and only the experiment camera reads it: the shipped constants stay as they are (the maps
   *  are sized from FRAMING.law, so the far bound's top, 9 m, is not a row).
   *  `frame`: where the Pokémon stands in the picture. `side`: the gap (degrees) left of the crosshair, or below
   *  it when centred. Centred framing reserves `tall` times the sprite's idle/walk height behind the body (scaled by the size law).
   *  `shoulderMax`: the most the camera may sit to the side, as a share of its distance; `wide`: a wide
   *  Pokémon is seen from at least this × its drawn width; `k` and `min`: the far bound is k × the body's height, never
   *  under `min` m (and never over 9 m). `lower`: degrees the Pokémon is moved down the picture when not centred, by
   *  swinging the arm up about its eye at the same distance; 0 leaves the arm as it is. Centred only: `across`:
   *  degrees the Pokémon is moved left of the middle (negative: right); `standing`: the head's gap is measured from the
   *  standing pose seen from behind instead of the tallest idle/walk pose. `fit` (centred only): every length is taken
   *  from the body as seen from behind (render/framing.ts SeenBody), so one set of numbers frames every Pokémon:
   *  `tall` counts its seen size, with `shape` of its proportions in it; `grow`: for a body `n` times the reference
   *  body's size, n > 1, `tall` and the gap are divided by n^grow; the gap is the standing head's, and
   *  is widened where a walking pose would come nearer the crosshair than `peak` degrees; the see-through distances
   *  (`fade.from`, `fade.mid`) are for the reference body and follow the camera's distance. `crown` over 0 (fitted only):
   *  the lens stands over the typical head instead of the highest pose: the height that share of the middle of the body
   *  stays under (render/framing.ts crownAt); `peak` is then the least the gap may be. With it, for a body seen from
   *  farther than the reference body: `level`: how nearly the lens keeps the reference body's height in metres over the
   *  head (0: the same angle, so the height grows with the distance; 1: the same height) */
  frame: { centred: false, fit: false, shape: 0.25, grow: 0, peak: 1.5, crown: 0, level: 0, across: 0, standing: false, tall: 2.15, side: 7, lower: 0, shoulderMax: 0.75, wide: 0.9, k: 3.5, min: 1.8 },
  /** looking about: `neutral` the view's starting angle below the horizon (degrees: where the view starts and returns to
   *  after a reset; the mouse moves it from there, and a change shifts the view in use by the same amount); `up` and
   *  `down` how far the view may turn above and below the horizon. (The camera's swing over the Pokémon when looking down
   *  is not a row: it moved the camera's angle by 3° at most, measured in the review of `feat/tw3-tuning`) */
  look: { neutral: 11, up: 89, down: 89 },
  /** how close the camera may come to a wall or the ground (m: the space kept clear in front of the lens) */
  clearance: 0.3,
  /** the own Pokémon goes see-through as the camera comes close to it: from `from` m, rising to three quarters gone
   *  short of `mid` m, then on toward 95 % (the renderer's rule: Rig3D.ownFade). Near the crosshair it goes see-through
   *  once its picture reaches above `below` degrees under it (FRAMING.reticle's 3), times `strength` (Rig3D.keepOut).
   *  `zone`: instead, only the part of its picture round the crosshair goes see-through: `strength` within `inner`
   *  degrees, solid from `outer` degrees out, smooth between them. Where the picture covers the crosshair the circle
   *  widens by half as many degrees as it reaches past it, at most `open`, over about `ease` s. The see-through of a
   *  close camera then follows over `ease` s too, and the outline behind walls stays on with it */
  fade: { from: 0.95, mid: 0.45, below: 3, strength: 1, zone: false, inner: 1, outer: 4, open: 5, ease: 0.15 },
  /** the look ahead's reach (s) and the most it turns the arm ahead (rad), when "Look ahead" is on */
  aheadTime: 0.08, aheadTurn: 0.3,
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
  /** edges, falls and landings (docs/tasks/TW3.md "Edges, falls and landings"; centred with `frame.fit` only). `on`: the
   *  card's rise in the air follows a smooth curve over the feet's first `span` m above the ground, instead of all of it
   *  at once, and never lifts the picture while the body falls (at most `share` of the way fallen); the lens rises with
   *  that same curve. `ease` s: how long before touching down the lens starts to slow, and how long after it takes to rest,
   *  less where the body would sink more than `sag` degrees in the picture. `ahead` s: how far ahead along the fall the
   *  lens looks for what will cut its arm. `level`: a lens pulled in stays over the head instead of diving to the eye */
  fall: { on: false, span: 1.5, share: 0.5, ease: 0.12, sag: 4, ahead: 0.4, level: true },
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
const STICKY_EYE: Deep<CamX> = { ...GW2_TIGHT, distance: 0.7, height: 0, size: { exponent: 0.7, reference: 1.21, height: false } };
const BALANCED: Deep<CamX> = {
  ...STICKY_EYE, distance: 0.55, size: { exponent: 1 }, frame: { k: 3.7, wide: 1.35, side: 9 },
  fov: 72, look: { neutral: 3 }, obstacle: { ...STICKY_EYE.obstacle, instant: false },
};
/** "Fit every Pokémon" (preset 7), the base of preset 8 */
const FIT: Deep<CamX> = {
  ...BALANCED, fov: 63, distance: 0.3, vertical: { on: false }, air: { on: false }, look: { neutral: 4, up: 72, down: 73 },
  size: { exponent: 1, reference: 0.95 }, frame: { centred: true, fit: true, grow: 0.32, tall: 3.15, side: 3.5, wide: 0.9, k: 8, min: 1.9 },
  fade: { below: 1.5 }, keep: { threshold: 0.15 },
};
export const CAMX_PRESETS: readonly { name: string; values: Deep<CamX> }[] = [
  { name: 'Starting values', values: {} },
  { name: 'GW2 tight', values: GW2_TIGHT },
  { name: 'GW2 soft', values: { ...GW2_TIGHT_FIRST, horizontal: { on: true, time: 0.06 }, air: { on: true, air: 0.1, landing: 0.2 }, follow: { on: true, most: 0.15, settle: 0.25 } } },
  { name: 'GW2 tight + swap', values: { ...GW2_TIGHT, wall: { swap: 1 } } },
  // the owner (2026-12-21): "I like the height setting you did originally where the height was like the height of the
  // pokemon ... but I like the stickiness of this new preset": "GW2 tight" with the lens at the Pokémon's own eye, and
  // the distance that keeps a medium Pokémon about 55 % of the screen's height there (0.7: docs/tasks/TW3.md "Every
  // camera number as a row")
  { name: 'Sticky at eye height', values: STICKY_EYE },
  // Keep the rigid eye-level view. Scale the arm with anatomical height and reserve space for wide idle/walk
  // poses. Only the pull-in at obstacles can glide. See scripts/camxframing.ts roster and docs/CAMERA_GUIDE.md.
  { name: 'Balanced at eye height', values: BALANCED },
  // Same response and FOV as 5. Frame the head below the crosshair on the body's axis.
  { name: 'Balanced centred', values: {
    ...BALANCED, frame: { ...BALANCED.frame, centred: true, side: 4, k: 5.2 }, look: { neutral: 12 },
  } },
  // The owner's Charmander camera (2026-12-29), made to suit every Pokémon (docs/tasks/TW3.md "The camera that
  // fits every Pokémon"): 3.15 and 3.5° put Charmander where the owner's settings put it, 0.32 brings Hariyama as close
  // as the owner's do.
  { name: 'Fit every Pokémon', values: FIT },
  // preset 7 with the edges, falls and landings smoothed (docs/tasks/TW3.md "Edges, falls and landings")
  { name: 'Fit, smooth falls', values: { ...FIT, fall: { on: true } } },
  // preset 8 with the lens over the typical head, lower over big bodies, and only a soft circle round the crosshair
  // see-through (docs/tasks/TW3.md "Lower, and a soft circle")
  { name: 'Fit, low and clear', values: {
    ...FIT, fall: { on: true }, frame: { ...FIT.frame, side: 5, crown: 0.75, level: 0.7 }, fade: { ...FIT.fade, zone: true, strength: 0.8 },
  } },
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

// Sharing a camera (the owner, 2026-12-22: testers tweak a preset and "report back easily"). A shared camera is a preset
// index plus the values that differ from it, as `path:value` pairs joined by commas (`?cam=height:0.5,frame.tall:2.4`).
// Paths name CAMX's own number and switch leaves; a switch is 1 or 0. The flag `on` and the probe's sample points are
// never shared.
export type CamxValue = [path: string, value: number | boolean];
type Leaves = Record<string, unknown>;
function leaves(x: Leaves, prefix = '', out: CamxValue[] = []): CamxValue[] {
  for (const [k, v] of Object.entries(x)) {
    const path = prefix + k;
    if (path === 'on' || Array.isArray(v)) continue;
    if (v && typeof v === 'object') leaves(v as Leaves, path + '.', out);
    else if (typeof v === 'number' || typeof v === 'boolean') out.push([path, v]);
  }
  return out;
}
/** the values of `x` that differ from preset `index` */
export function camxDiff(index: number, x: CamX = CAMX): CamxValue[] {
  const base = structuredClone(START);
  applyCamxPreset(index, base);
  const want = new Map(leaves(base as unknown as Leaves));
  return leaves(x as unknown as Leaves).filter(([p, v]) => want.get(p) !== v);
}
/** the `cam` parameter's text for these values (numbers to 4 decimals, switches 1 or 0) */
export const camxValuesText = (values: readonly CamxValue[]): string =>
  values.map(([p, v]) => `${p}:${typeof v === 'boolean' ? (v ? 1 : 0) : Number(v.toFixed(4))}`).join(',');
/** read a `cam` parameter. A pair whose path is not a CAMX number or switch, or whose value is not a finite number, is
 *  dropped, so a pasted link can never set anything else */
export function camxValuesFrom(text: string): CamxValue[] {
  const known = new Map(leaves(START as unknown as Leaves));
  const out: CamxValue[] = [];
  for (const pair of text.split(',')) {
    const m = /^\s*([a-zA-Z.]+)\s*:\s*(-?\d+(?:\.\d+)?)\s*$/.exec(pair);
    if (!m || !known.has(m[1])) continue;
    const n = Number(m[2]), kind = typeof known.get(m[1]);
    if (Number.isFinite(n)) out.push([m[1], kind === 'boolean' ? n >= 0.5 : n]);
  }
  return out;
}
/** set the values on `x`: only a CAMX number or switch of the same kind, never the flag */
export function applyCamxValues(values: readonly CamxValue[], x: CamX = CAMX): void {
  next: for (const [path, v] of values) {
    if (path === 'on') continue;
    const keys = path.split('.'), last = keys.pop()!;
    let o = x as unknown as Leaves;
    for (const k of keys) {
      if (!Object.hasOwn(o, k) || !o[k] || typeof o[k] !== 'object' || Array.isArray(o[k])) continue next;
      o = o[k] as Leaves;
    }
    if (Object.hasOwn(o, last) && (typeof v === 'number' || typeof v === 'boolean') && typeof o[last] === typeof v && (typeof v !== 'number' || Number.isFinite(v))) o[last] = v;
  }
}
/** the preset and the values a pasted report, link or query asks for (`campreset=` and `cam=` anywhere in the text) */
export function camxShareFrom(text: string): { preset: number | null; values: CamxValue[]; species: string | null } | null {
  const p = /[?&]campreset=(\d+)/.exec(text), c = /[?&]cam=([^&\s]*)/.exec(text), s = /[?&]species=([a-z0-9-]+)/.exec(text);
  if (!p && !c) return null;
  const preset = p && Number(p[1]) < CAMX_PRESETS.length ? Number(p[1]) : null;
  let raw = c?.[1] ?? '';
  try { raw = decodeURIComponent(raw); } catch { /* keep the text as it is */ }
  return { preset, values: camxValuesFrom(raw), species: s?.[1] ?? null };
}
/** the query for a shared camera: the flag, the preset and its changed values */
export function camxQuery(index: number, x: CamX = CAMX): string {
  const diff = camxValuesText(camxDiff(index, x));
  return `camx=1&campreset=${index}${diff ? `&cam=${diff}` : ''}`;
}

type Row = { group: string; label: string; help: string; kind: 'number'; min: number; max: number; step: number; get(): number; set(v: number): void; refresh?: boolean };
const sw = (group: string, label: string, help: string, get: () => boolean, set: (v: boolean) => void): Row =>
  ({ group, label, help, kind: 'number', min: 0, max: 1, step: 1, get: () => (get() ? 1 : 0), set: (v) => set(v >= 0.5) });
const num = (group: string, label: string, help: string, min: number, max: number, step: number, get: () => number, set: (v: number) => void): Row =>
  ({ group, label, help, kind: 'number', min, max, step, get, set });

const C = 'Camera', F = 'Camera: framing', LK = 'Camera: looking about', S = 'Camera: smoothing', FL = 'Camera: edges and landings', NW = 'Camera: walls and close-ups', W = 'Camera: wall on your right', K = 'Camera: keep your Pokémon in view', SIL = 'Camera: outline behind walls';
/** the testing panel's camera rows (rules/picture.ts TESTING_ROWS takes them, after the picture's rows). Each `help` is
 *  shown under its row in plain words (the owner, 2026-12-21: "add some comments so when i tweak something I can read
 *  what it changes"); docs/CAMERA_GUIDE.md says the same at more length */
export const CAMX_ROWS: Row[] = [
  sw(C, 'Experiment camera on (1) / off (0)', 'Turns this whole set of camera settings on. 0 is the normal game camera; none of the rows below do anything at 0.', () => CAMX.on, (v) => { CAMX.on = v; }),
  { ...num(C, 'Preset', `Sets every row at once to a saved mix, which you can then tweak: ${CAMX_PRESETS.map((p, i) => `${i} ${p.name}`).join(', ')}.`, 0, CAMX_PRESETS.length - 1, 1, camxPreset, (v) => applyCamxPreset(v)), refresh: true },
  num(C, 'Distance (share of far)', 'Higher moves the camera farther back. Room for wide Pokémon and Room when centred can keep the camera back even if you lower this. The normal camera uses 0.6.', 0.3, 1, 0.01, () => CAMX.distance, (v) => { CAMX.distance = v; }),
  num(C, 'Height (m)', `Raises or lowers the camera from eye level, or from the automatic height above the head when centred. Higher shows more ground. Lower brings your Pokémon closer to the crosshair. (Up to ${HEIGHT_MAX} m.)`, -1, HEIGHT_MAX, 0.05, () => CAMX.height, (v) => { CAMX.height = v; }),
  num(C, 'Field of view (°, 0 = game\'s)', 'How wide the camera sees, top to bottom. Higher: wider view, everything looks smaller and farther. Lower: zoomed in. 0 keeps the game\'s 64°. Your Settings field-of-view slider adds to it.', 0, 90, 1, () => CAMX.fov, (v) => { CAMX.fov = v; }),
  num(C, 'Size exponent', 'How the distance changes between small and big Pokémon. 1: every Pokémon looks the same size on screen. Lower: big Pokémon look a bit bigger, small ones a bit smaller (closer to real life). When centred it changes Room when centred too.', 0.3, 1, 0.05, () => CAMX.size.exponent, (v) => { CAMX.size.exponent = v; }),
  sw(C, 'Height grows with size', 'On: the Height row is for a medium Pokémon and grows for bigger ones, so every Pokémon is seen from the same angle. Off: the same height above every Pokémon\'s eyes.', () => CAMX.size.height, (v) => { CAMX.size.height = v; }),
  num(C, 'Size reference (m)', 'The Pokémon size the Distance and Height rows are set for. 1.21 m is a medium Pokémon. You rarely need to change this.', 0.5, 3, 0.01, () => CAMX.size.reference, (v) => { CAMX.size.reference = v; }),
  sw(C, 'Draw at the frame\'s moment', 'On: your Pokémon and the camera are drawn exactly where they are right now. Off: drawn a split second behind (the normal game), which can feel a touch floaty.', () => CAMX.predict, (v) => { CAMX.predict = v; }),
  sw(C, 'Raw mouse', 'On: the mouse turns the camera by exactly how far you move it, with no speed-up from your computer\'s mouse settings. Click into the game again after changing it.', () => CAMX.rawMouse, (v) => { CAMX.rawMouse = v; }),
  sw(F, 'Centre behind Pokémon', 'On puts the camera directly behind your Pokémon and raises it to see over the head. Most side offset and shoulder swaps have no effect while centred.', () => CAMX.frame.centred, (v) => { CAMX.frame.centred = v; }),
  sw(F, 'Fit every Pokémon', 'On: the camera measures each Pokémon as you see it from behind, so the same numbers suit all of them. Off: it goes by the largest pose from any side. Only when centred.', () => CAMX.frame.fit, (v) => { CAMX.frame.fit = v; }),
  num(F, 'Fit: allow for wide bodies', 'With Fit on, how much width counts as size. 0: every Pokémon is equally tall on screen, so wide ones cover more. 0.5: every Pokémon covers the same area, so wide ones look shorter.', 0, 0.5, 0.05, () => CAMX.frame.shape, (v) => { CAMX.frame.shape = v; }),
  num(F, 'Fit: closer to big Pokémon', 'With Fit on, how much closer the camera comes to Pokémon bigger than Charmander, and how much nearer the crosshair their heads stand. 0: every Pokémon looks the same size. Higher: big ones fill more of the screen. Smaller Pokémon do not change.', 0, 0.6, 0.02, () => CAMX.frame.grow, (v) => { CAMX.frame.grow = v; }),
  num(F, 'Fit: closest walking pose (°)', 'With Fit on, no idle or walking pose seen from behind comes nearer the crosshair than this. A Pokémon with raised wings sits lower to keep it.', 0, 5, 0.5, () => CAMX.frame.peak, (v) => { CAMX.frame.peak = v; }),
  num(F, 'Fit: stand over the typical head', 'With Fit on. 0: the camera stays above the highest pose, so one raised arm or ear lifts it. Above 0: above the usual height of the middle of the body, seen from behind. Lower: the camera is lower, and more of the head may reach the crosshair. Use it with Soft circle on.', 0, 1, 0.05, () => CAMX.frame.crown, (v) => { CAMX.frame.crown = v; }),
  num(F, 'Fit: lower over big Pokémon', 'With the row above over 0. 0: the camera looks over every head at the same angle, so it is much higher over big ones. 1: as many centimetres over a big head as over Charmander\'s. Smaller Pokémon do not change.', 0, 1, 0.05, () => CAMX.frame.level, (v) => { CAMX.frame.level = v; }),
  num(F, 'Room when centred', 'Minimum distance in multiples of the full idle and walking height (with Fit on, of its size seen from behind), up to the far limit. Higher gives the feet more room above the move bar.', 1, 4, 0.05, () => CAMX.frame.tall, (v) => { CAMX.frame.tall = v; }),
  num(F, 'Gap to the crosshair (°)', 'Higher moves your Pokémon farther left, or lower on screen when centred. A gap under See-through near the crosshair can make your Pokémon go see-through when centred.', 0, 20, 0.5, () => CAMX.frame.side, (v) => { CAMX.frame.side = v; }),
  num(F, 'Side offset when centred (°)', 'Moves your Pokémon left of the middle by about this many degrees, to uncover targets behind its head. Below 0 moves it right. 0: exactly in the middle. No effect when not centred.', -15, 15, 0.5, () => CAMX.frame.across, (v) => { CAMX.frame.across = v; }),
  sw(F, 'Line up the standing pose', 'On: the gap is measured from your Pokémon standing still, seen from behind, so standing heads line up between Pokémon. Taller walking poses may then reach closer to the crosshair. Off: measured from its tallest standing or walking pose. Only when centred.', () => CAMX.frame.standing, (v) => { CAMX.frame.standing = v; }),
  num(F, 'See-through near the crosshair (°)', 'Your Pokémon starts to go see-through when it reaches higher than this many degrees below the crosshair. Lower: it can stand closer to the crosshair and stay solid. The normal camera uses 3.', 0, 10, 0.5, () => CAMX.fade.below, (v) => { CAMX.fade.below = v; }),
  sw(F, 'Soft circle', 'On: only the part of your Pokémon right round the crosshair goes see-through, with a soft edge, and the rest stays solid. Off: your whole Pokémon goes see-through at once when it reaches the crosshair.', () => CAMX.fade.zone, (v) => { CAMX.fade.zone = v; }),
  num(F, 'Soft circle: clear part (°)', 'How far from the crosshair the circle is at its clearest.', 0, 10, 0.5, () => CAMX.fade.inner, (v) => { CAMX.fade.inner = v; }),
  num(F, 'Soft circle: solid from (°)', 'How far from the crosshair your Pokémon is solid again. Higher: a wider, softer circle, and more of the head is see-through.', 1, 20, 0.5, () => CAMX.fade.outer, (v) => { CAMX.fade.outer = v; }),
  num(F, 'Soft circle: opens by (°)', 'The most the circle widens while your Pokémon covers the crosshair, for example against a wall. 0: it keeps its size.', 0, 20, 0.5, () => CAMX.fade.open, (v) => { CAMX.fade.open = v; }),
  num(F, 'Soft circle: change over (s)', 'How long it takes to widen or close, and how long your Pokémon takes to go see-through when the camera is right behind it. Lower: quicker. Higher: calmer.', 0, 0.6, 0.05, () => CAMX.fade.ease, (v) => { CAMX.fade.ease = v; }),
  num(F, 'Crosshair see-through strength', 'How see-through it goes there (with Soft circle on, in its middle). 1: the normal camera. 0: never, so your Pokémon can cover what you aim at. It still goes see-through when the camera is right up against it.', 0, 1, 0.05, () => CAMX.fade.strength, (v) => { CAMX.fade.strength = v; }),
  num(F, 'Vertical gap (°)', 'Higher moves your Pokémon lower on screen, by roughly this many degrees: the camera swings up over it and stays as far away. High values can push the feet off the bottom. 0 turns it off. No effect when centred: use Gap to the crosshair there.', 0, 30, 0.5, () => CAMX.frame.lower, (v) => { CAMX.frame.lower = v; }),
  num(F, 'Most side offset', 'The most the camera may slide sideways to keep that gap, as a share of its distance. Lower: the camera first moves farther back to keep the gap (every Pokémon looks smaller), and only when it can go no farther does your Pokémon move toward the middle. The normal camera uses 0.75.', 0, 1.5, 0.05, () => CAMX.frame.shoulderMax, (v) => { CAMX.frame.shoulderMax = v; }),
  num(F, 'Room for wide Pokémon', 'A wide Pokémon is seen from at least this many times its width away, so it fits on screen. Higher: wide Pokémon get more room. The normal camera uses 0.9.', 0, 2, 0.05, () => CAMX.frame.wide, (v) => { CAMX.frame.wide = v; }),
  num(F, 'Far limit per metre of height', 'The farthest the camera may go is this many times your Pokémon\'s height (Distance is a share of that). Higher: everything can sit farther back. Never beyond 9 m. The normal camera uses 3.5.', 1, 8, 0.1, () => CAMX.frame.k, (v) => { CAMX.frame.k = v; }),
  num(F, 'Far limit, smallest (m)', 'The far limit is never shorter than this, so tiny Pokémon still get some room. The normal camera uses 1.8 m.', 0.5, 5, 0.1, () => CAMX.frame.min, (v) => { CAMX.frame.min = v; }),
  num(LK, 'Starting look angle (°)', 'How far down the camera looks when a match starts; the mouse moves it from there. Changing it now tilts your current view by the same amount. Higher: more ground near you. Lower: more horizon. The normal camera uses 11.', -10, 40, 1, () => CAMX.look.neutral, (v) => { CAMX.look.neutral = v; }),
  num(LK, 'Look up limit (°)', 'How far above the horizon you can look. The normal camera allows 89 (straight up).', 10, 89, 1, () => CAMX.look.up, (v) => { CAMX.look.up = v; }),
  num(LK, 'Look down limit (°)', 'How far below the horizon you can look. The normal camera allows 89 (straight down).', 10, 89, 1, () => CAMX.look.down, (v) => { CAMX.look.down = v; }),
  sw(S, 'Horizontal smoothing on', 'On: the camera follows your Pokémon\'s sideways and forward moves with a soft spring (smoother, a little lag). Off: glued to it.', () => CAMX.horizontal.on, (v) => { CAMX.horizontal.on = v; }),
  num(S, 'Horizontal smoothing (s)', 'How soft that spring is. Higher: smoother but trails behind more. 0: no softening.', 0, 0.3, 0.01, () => CAMX.horizontal.time, (v) => { CAMX.horizontal.time = v; }),
  sw(S, 'Vertical smoothing on', 'On: steps and slopes are followed with the spring below (0 s = glued, no smoothing at all). Off: the normal game\'s gentle smoothing on steps.', () => CAMX.vertical.on, (v) => { CAMX.vertical.on = v; }),
  num(S, 'Vertical smoothing (s)', 'How soft the camera follows up and down on the ground. Higher: smoother on stairs, more lag. 0: glued to your Pokémon.', 0, 0.4, 0.01, () => CAMX.vertical.time, (v) => { CAMX.vertical.time = v; }),
  sw(S, 'Jumps, falls, landings on', 'On: jumps and falls are followed with the springs below. Off: the normal game (glued in the air).', () => CAMX.air.on, (v) => { CAMX.air.on = v; }),
  num(S, 'In the air (s)', 'How softly the camera follows a jump or fall. Higher: your Pokémon drifts on screen in the air. 0: glued.', 0, 0.4, 0.01, () => CAMX.air.air, (v) => { CAMX.air.air = v; }),
  num(S, 'Landing catch (s)', 'How softly the camera settles after landing. Higher: a soft cushioned landing. 0: an instant stop.', 0, 0.5, 0.01, () => CAMX.air.landing, (v) => { CAMX.air.landing = v; }),
  sw(S, 'Follow-through on', 'On: the camera lags a little behind when you run and catches up when you stop (a sense of momentum). Off: no lag.', () => CAMX.follow.on, (v) => { CAMX.follow.on = v; }),
  num(S, 'Follow-through most (m)', 'The most the camera may lag behind while you run.', 0, 0.8, 0.05, () => CAMX.follow.most, (v) => { CAMX.follow.most = v; }),
  num(S, 'Follow-through settle (s)', 'How long the camera takes to catch up when you stop.', 0.05, 1, 0.05, () => CAMX.follow.settle, (v) => { CAMX.follow.settle = v; }),
  sw(S, 'Turn smoothing on', 'On: the view turns with a soft spring after your mouse (smoother, a little delay). Off: the view turns exactly with your mouse.', () => CAMX.rotation.on, (v) => { CAMX.rotation.on = v; }),
  num(S, 'Turn smoothing (s)', 'How soft the turn is. 0: instant, exactly with your mouse. Higher: smoother but behind your hand.', 0, 0.2, 0.005, () => CAMX.rotation.time, (v) => { CAMX.rotation.time = v; }),
  sw(NW, 'Obstacle moves on', 'On: use your own numbers below for how the camera moves at walls. Off: the normal game\'s.', () => CAMX.obstacle.on, (v) => { CAMX.obstacle.on = v; }),
  num(NW, 'Coming in (m/s)', 'How fast the camera slides in when a wall gets between it and your Pokémon. Higher: snappier. Lower: gentler, but a wall may block the view for a moment.', 2, 40, 1, () => CAMX.obstacle.in, (v) => { CAMX.obstacle.in = v; }),
  sw(NW, 'Pull in at once', 'On: the camera jumps in front of a wall instantly (never blocked, but can snap). Off: it slides in at the speed above.', () => CAMX.obstacle.instant, (v) => { CAMX.obstacle.instant = v; }),
  num(NW, 'Hold (s)', 'After a wall is gone, how long the camera waits before moving back out. Higher: steadier near walls; lower: returns sooner.', 0, 1.5, 0.05, () => CAMX.obstacle.hold, (v) => { CAMX.obstacle.hold = v; }),
  num(NW, 'Going out (s)', 'How long the camera takes to move back out to its normal distance.', 0.05, 2, 0.05, () => CAMX.obstacle.out, (v) => { CAMX.obstacle.out = v; }),
  sw(FL, 'Smooth falls and landings', 'On: walking off an edge never lifts your Pokémon or the camera, the camera slows down before a landing instead of stopping dead, and a ledge behind you pushes it in smoothly. Only with Centre behind Pokémon and Fit every Pokémon on.', () => CAMX.fall.on, (v) => { CAMX.fall.on = v; }),
  num(FL, 'Landing: slow down over (s)', 'How long before touching down the camera starts to slow, and how long after it comes to rest. 0: it stops with your Pokémon. Higher: softer.', 0, 0.3, 0.01, () => CAMX.fall.ease, (v) => { CAMX.fall.ease = v; }),
  num(FL, 'Landing: most sink (°)', 'How far your Pokémon may sink in the picture while the camera slows, in degrees. Lower: tighter. Higher: softer, mostly for small Pokémon.', 0, 12, 0.5, () => CAMX.fall.sag, (v) => { CAMX.fall.sag = v; }),
  num(FL, 'Fall: look ahead (s)', 'How far ahead along a fall the camera checks for a ledge or wall in its way. 0: it moves in only when it is blocked. Higher: moves in earlier and more slowly.', 0, 0.6, 0.05, () => CAMX.fall.ahead, (v) => { CAMX.fall.ahead = v; }),
  num(FL, 'Feet line up over (m)', 'In the air your Pokémon is drawn a little higher, so its feet match its body. This is the height over the ground across which that comes in. Lower: feet line up sooner, but it moves faster near the ground.', 0.3, 3, 0.1, () => CAMX.fall.span, (v) => { CAMX.fall.span = v; }),
  num(FL, 'Lift while falling', 'How much of the way fallen that lift may use. 0: none while falling. 1: your Pokémon can seem to hang at the edge for a moment.', 0, 1, 0.05, () => CAMX.fall.share, (v) => { CAMX.fall.share = v; }),
  sw(FL, 'Stay over the head when pushed in', 'On: a camera pushed in by a wall or ledge stays above your Pokémon\'s head, so the crosshair stays clear. Off: it drops toward the eyes.', () => CAMX.fall.level, (v) => { CAMX.fall.level = v; }),
  sw(NW, 'Look ahead', 'On: the camera starts moving in early when you turn or run toward a wall, so it slides instead of snapping. Off: it reacts only to where you are now.', () => CAMX.ahead, (v) => { CAMX.ahead = v; }),
  num(NW, 'Look ahead time (s)', 'How far ahead in time the look ahead checks. Higher: moves in earlier and more often.', 0, 0.4, 0.01, () => CAMX.aheadTime, (v) => { CAMX.aheadTime = v; }),
  num(NW, 'Look ahead turn (rad)', 'How much of a fast mouse turn the look ahead takes into account.', 0, 1, 0.05, () => CAMX.aheadTurn, (v) => { CAMX.aheadTurn = v; }),
  num(NW, 'Space from walls (m)', 'How close the camera may get to a wall or the ground before it moves. Lower: hugs walls closer (you may see into corners). Higher: keeps more space. For a small Pokémon the space never goes above half the height of its eyes, so raising it changes nothing there. The normal camera uses 0.3.', 0.1, 1, 0.05, () => CAMX.clearance, (v) => { CAMX.clearance = v; }),
  num(NW, 'See-through starts (m)', 'When the camera gets this close to your Pokémon, your Pokémon starts to go see-through so it does not fill the screen. The normal camera uses 0.95.', 0.2, 3, 0.05, () => CAMX.fade.from, (v) => { CAMX.fade.from = v; }),
  num(NW, 'Mostly see-through (m)', 'By about this distance your Pokémon is mostly see-through, and it keeps fading closer in. Keep it below the row above. The normal camera uses 0.45.', 0.1, 2, 0.05, () => CAMX.fade.mid, (v) => { CAMX.fade.mid = v; }),
  sw(W, 'Swap shoulder (1) / move in (0)', 'With a wall close on your right: 1 moves the camera over to your left shoulder; 0 slides it in closer behind you.', () => CAMX.wall.swap >= 0.5, (v) => { CAMX.wall.swap = v ? 1 : 0; }),
  num(W, 'Room to swap', 'Swap when the right side has less than this share of its usual room. Higher: swaps sooner.', 0, 1, 0.05, () => CAMX.wall.swapRoom, (v) => { CAMX.wall.swapRoom = v; }),
  num(W, 'Room to swap back', 'Swap back once the right side has this share of its room again. Keep it above the row above, or it flickers.', 0, 1, 0.05, () => CAMX.wall.backRoom, (v) => { CAMX.wall.backRoom = v; }),
  num(W, 'Swap hold (s)', 'How long the room must stay before a swap happens. Higher: fewer accidental swaps.', 0, 2, 0.05, () => CAMX.wall.hold, (v) => { CAMX.wall.hold = v; }),
  num(W, 'Swap time (s)', 'How long the camera takes to cross from one shoulder to the other.', 0.05, 1.5, 0.05, () => CAMX.wall.transition, (v) => { CAMX.wall.transition = v; }),
  sw(K, 'Keep in view on', 'On: if a wall or rock hides your Pokémon, the camera moves (in, up or toward the middle) until you can see it. Off: it stays put and the outline shows instead.', () => CAMX.keep.on, (v) => { CAMX.keep.on = v; }),
  num(K, 'Hidden share to move', 'How much of your Pokémon must be hidden before the camera moves. Lower: reacts to small blocks too.', 0.05, 1, 0.05, () => CAMX.keep.threshold, (v) => { CAMX.keep.threshold = v; }),
  num(K, 'Hold (s)', 'How long your Pokémon must stay hidden before the camera moves, and clear before it returns.', 0, 1, 0.05, () => CAMX.keep.hold, (v) => { CAMX.keep.hold = v; }),
  num(K, 'Come-back margin', 'How much less must be hidden before the camera goes back. Higher: steadier, no back-and-forth.', 0, 0.5, 0.05, () => CAMX.keep.release, (v) => { CAMX.keep.release = v; }),
  num(K, 'Highest rise (m)', 'How far up the camera may rise to see your Pokémon over something.', 0, 2, 0.1, () => CAMX.keep.up, (v) => { CAMX.keep.up = v; }),
  sw(K, 'Leaves and grass fade (1) / never (0)', '1: grass and bushes near the camera go see-through as normal. 0: they stay solid, so enemies hiding in them stay hidden, but you may see leaves when you stand in grass.', () => CAMX.conceal >= 0.5, (v) => { CAMX.conceal = v ? 1 : 0; }),
  num(SIL, 'Shows from (hidden share)', 'Your Pokémon\'s coloured outline appears once this much of it is hidden behind something. Higher: shows less often.', 0, 1, 0.01, () => CAMX.silhouette.threshold, (v) => { CAMX.silhouette.threshold = v; }),
  num(SIL, 'Goes margin', 'How much less must be hidden before the outline goes away. Higher: no flicker at edges.', 0, 0.5, 0.01, () => CAMX.silhouette.release, (v) => { CAMX.silhouette.release = v; }),
  num(SIL, 'Fade speed', 'How fast the outline fades in and out.', 0.5, 30, 0.5, () => CAMX.silhouette.speed, (v) => { CAMX.silhouette.speed = v; }),
];
