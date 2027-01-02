// The game's camera as data (the owner's choice of 2026-12-30, ROADMAP D69; docs/CAMERA.md "The game's camera"): every
// number the camera draws with. render/rig3d.ts composes it, the testing panel's "Camera" rows change it live, and a link
// can carry changes (`?cam=<path>:<value>,…`). One set of numbers for every Pokémon: none has its own.
//
// Drawing only: nothing here reaches the sim, collision, sensing, cover or concealment (D61 item 2: "Keep camera
// occlusion, gameplay visibility, physical collision and attack line of sight independent"). The sim gets the crosshair's
// ray and nothing else of the camera (src/sim/types.ts AimRay).
//
// Its own module with no imports, so the three.js side file can read the class rule without bundling the rules.

/** What a piece of geometry between the camera and the own Pokémon (or at the lens) makes the camera do, from the
 *  gameplay properties of its collider and never from its material role or its object (D61 item 2):
 *  - `retract`: it stops shots (walls, terrain, solid cover, logs, trunks). The camera moves so that it does not stand at
 *    the lens or between the lens and the own Pokémon; it never fades.
 *  - `conceal`: it stops sight but not shots (foliage, a concealment volume). It fades by the picture's rule for leaves
 *    (rules/picture.ts), never more, so an enemy it hides stays hidden (`CAMERA.conceal`).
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

/** The camera's values (live in the testing panel, not saved). Distances in metres, angles in degrees, times in seconds.
 *  The measurements behind the numbers: docs/tasks/TW3.md */
export const CAMERA = {
  /** the follow distance as a share of the far bound (`frame.k`, `frame.min`). The body's size (`frame.tall`) and width
   *  (`frame.wide`) can hold the camera farther back; nothing passes the 9 m the maps are sized for (FRAMING.farMax) */
  distance: 0.3,
  /** the lens's height added to its place over the head (m), from half the eye's height down up to `HEIGHT_MAX` */
  height: 0,
  /** the vertical field of view (degrees); the player's Settings offset adds to it */
  fov: 63,
  /** the size law: the distance grows with (height / `reference`) ^ `exponent` of a body, so 1 shows every body at the same
   *  size and less shows big bodies bigger. `height`: the height row grows with the same law */
  size: { exponent: 1, reference: 0.95, height: false },
  /** draw the own Pokémon and the camera at the frame's moment: the latest sim tick carried forward by its velocity. Off:
   *  between the last two ticks, up to one tick (16.7 ms) late */
  predict: true,
  /** ask the browser for the mouse's raw movement (pointer lock's unadjustedMovement: no operating-system acceleration),
   *  from the next time the game takes the mouse */
  rawMouse: true,
  /** Where the Pokémon stands in the picture. Every length is taken from the body as seen from behind (render/framing.ts
   *  SeenBody), so one set of numbers frames every Pokémon.
   *  `tall`: the camera stands this many of the body's sizes behind it; `shape`: how much of the body's proportions count
   *  in its size (0 the height alone, 0.5 the area); `grow`: for a body n times the reference body's size, n > 1, `tall`
   *  and the gap are divided by n^grow. `side`: the gap (degrees) the standing head keeps under the crosshair. `crown`
   *  over 0: the lens stands over the typical head, the height that share of the middle of the body stays under
   *  (crownAt), and `peak` is the least the gap may be; at 0 it stands over the highest pose, which keeps `peak` degrees
   *  under the crosshair. `level`, for a body seen from farther than the reference body: how nearly the lens keeps the
   *  reference body's height in metres over the head (0: the same angle; 1: the same height). `across`: degrees the
   *  Pokémon is moved left of the middle. `wide`: a body is seen from at least this × its drawn width. `k`, `min`: the
   *  far bound is k × the body's height and never under `min` m */
  frame: { tall: 3.15, shape: 0.25, grow: 0.32, side: 5, peak: 1.5, crown: 0.75, level: 0.7, across: 0, wide: 0.9, k: 8, min: 1.9 },
  /** `neutral`: the view's starting angle below the horizon; `up` and `down`: how far the view may turn above and below
   *  the horizon */
  look: { neutral: 4, up: 72, down: 73 },
  /** The own Pokémon goes see-through as the camera comes close to it: from `from` m, three quarters gone short of `mid`
   *  m, then on toward 95 % (Rig3D.ownFade; the distances are the reference body's and follow the camera's distance).
   *  Near the crosshair the whole picture goes see-through once it reaches above `below` degrees under it: half to three
   *  quarters × `strength` (render/framing.ts fadeFor). The typical head decides (`frame.crown`), never a pose, so a step,
   *  an attack or a flinch does not make it pulse (render/framing.ts fadeCard). Both rules ease in and out over about
   *  `ease` s. `below` also bounds the picture's lift in the air (render/airfeet.ts liftRoom).
   *  `zone` on (the owner turned it down in play, 2026-12-30): near the crosshair only a soft circle of the picture goes
   *  see-through instead: `strength` within `inner` degrees, solid from `outer` degrees out. Where the picture covers the
   *  crosshair the circle widens by half as many degrees as it reaches past it, at most `open` */
  fade: { from: 0.95, mid: 0.45, below: 1.5, strength: 0.8, zone: false, inner: 1, outer: 4, open: 5, ease: 0.15 },
  /** A clear crosshair for every character (task CC, D78; an experiment, both switches off; render/clearview.ts).
   *  `on` (switch A): the lens stands higher, only as far as the body needs so that neither standing nor moving covers the
   *  crosshair for over `share` of its time, and at most `most` m; past that the whole Pokémon stays see-through while
   *  that motion plays. One fixed height per body: a pose, an attack, a start or a stop never changes it. `every`: all
   *  eight sides count, not only the three views from behind.
   *  `attacks` (switch B): the whole Pokémon goes see-through during an attack whose pose covers the crosshair for over
   *  `pose` of the time it is shown, if the attack comes again before the fade would end: it holds `hold` s after the pose.
   *  How see-through, and how softly: `fade.strength` and `fade.ease` */
  clear: { on: false, every: false, share: 0.1, most: 0.5, attacks: false, pose: 0.25, hold: 0.6 },
  /** the lens follows the feet across the ground through a critically damped spring of `time` s; off: 1:1 */
  horizontal: { on: false, time: 0.06 },
  /** the lens follows the feet up and down on the ground through a spring of `time` s (0: 1:1); off: the step smoothing
   *  (CHASE_CONFIG.step) */
  vertical: { on: false, time: 0.1 },
  /** the lens's height in the air (s), and the catch after landing (s); off: 1:1, with `fall` */
  air: { on: false, air: 0.08, landing: 0.15 },
  /** the lens trails the body in its direction of travel by at most `most` m, then settles over about `settle` s */
  follow: { on: false, most: 0.25, settle: 0.3 },
  /** the view's turn follows the mouse or stick through a spring of `time` s; off or 0: the view is exactly the input */
  rotation: { on: false, time: 0 },
  /** Edges, falls and landings (docs/tasks/TW3.md "Edges, falls and landings"). The card's rise in the air follows a
   *  smooth curve over the feet's first `span` m above the ground and never lifts the picture while the body falls (at
   *  most `share` of the way fallen); the lens rises with that same curve. `ease` s: how long before touching down the
   *  lens starts to slow, and how long after it takes to rest, less where the body would sink more than `sag` degrees in
   *  the picture. `ahead` s: how far ahead along the fall the lens looks for what will cut its arm. `level`: a lens pulled
   *  in stays over the head instead of diving to the eye */
  fall: { on: true, span: 1.5, share: 0.5, ease: 0.12, sag: 4, ahead: 0.4, level: true },
  /** at a wall: how fast the lens comes in (m/s), how long it holds once there is room (s), how long it takes to go back
   *  out (s); `instant`: in at once */
  obstacle: { in: 15, hold: 0.25, out: 0.45, instant: false },
  /** Tight spaces (the owner, 2026-12-30: "ease the camera in before it would jump and ease it back out once there's room").
   *  `ahead`: the lens starts coming in where the view's turn (at most `aheadTurn` rad of it) and the body's move will cut
   *  the arm within `aheadTime` s. `under`: below a roof the lens goes down instead of coming in, so it keeps its distance */
  ahead: true, aheadTime: 0.4, aheadTurn: 1.2, under: true,
  /** the space kept clear in front of the lens (m) */
  clearance: 0.3,
  /** the camera keeps the own Pokémon in view (D57 item 2): when geometry that stops shots hides more than `threshold`
   *  of the body's sample points for longer than `hold` s, the lens moves to the nearest point that sees the body (in
   *  along the arm, then up, then toward the middle). It comes back once no more than `threshold − release` is hidden for
   *  `hold` s. `up` m: the most it rises */
  keep: { on: true, threshold: 0.15, hold: 0.1, release: 0.15, up: 1.2 },
  /** leaves and grass (geometry that stops sight but not shots) fade near the lens by the picture's rule (1), or never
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
export type CameraValues = typeof CAMERA;
/** the most the height row lifts the lens (m) */
export const HEIGHT_MAX = 2;

/** the shipped values, for the panel's reset and a shared link's differences */
const SHIPPED: CameraValues = structuredClone(CAMERA);
/** a copy of the shipped camera, with changes (tests and tools; the page's camera is CAMERA) */
export function shippedCamera(over: (x: CameraValues) => void = () => {}): CameraValues { const x = structuredClone(SHIPPED); over(x); return x; }

// Sharing a camera (the owner, 2026-12-22: testers tweak the camera and "report back easily"): the values that differ from
// the shipped camera, as `path:value` pairs joined by commas (`?cam=height:0.5,frame.tall:2.4`). Paths name CAMERA's own
// number and switch leaves; a switch is 1 or 0. The probe's sample points are never shared.
export type CameraValue = [path: string, value: number | boolean];
type Leaves = Record<string, unknown>;
function leaves(x: Leaves, prefix = '', out: CameraValue[] = []): CameraValue[] {
  for (const [k, v] of Object.entries(x)) {
    const path = prefix + k;
    if (Array.isArray(v)) continue;
    if (v && typeof v === 'object') leaves(v as Leaves, path + '.', out);
    else if (typeof v === 'number' || typeof v === 'boolean') out.push([path, v]);
  }
  return out;
}
/** the values of `x` that differ from the shipped camera */
export function cameraDiff(x: CameraValues = CAMERA): CameraValue[] {
  const want = new Map(leaves(SHIPPED as unknown as Leaves));
  return leaves(x as unknown as Leaves).filter(([p, v]) => want.get(p) !== v);
}
/** put the shipped values back */
export function resetCamera(x: CameraValues = CAMERA): void { applyCameraValues(leaves(SHIPPED as unknown as Leaves), x); }
/** the `cam` parameter's text for these values (numbers to 4 decimals, switches 1 or 0) */
export const cameraValuesText = (values: readonly CameraValue[]): string =>
  values.map(([p, v]) => `${p}:${typeof v === 'boolean' ? (v ? 1 : 0) : Number(v.toFixed(4))}`).join(',');
/** read a `cam` parameter. A pair whose path is not a CAMERA number or switch, or whose value is not a finite number, is
 *  dropped, so a pasted link can never set anything else */
export function cameraValuesFrom(text: string): CameraValue[] {
  const known = new Map(leaves(SHIPPED as unknown as Leaves));
  const out: CameraValue[] = [];
  for (const pair of text.split(',')) {
    const m = /^\s*([a-zA-Z.]+)\s*:\s*(-?\d+(?:\.\d+)?)\s*$/.exec(pair);
    if (!m || !known.has(m[1])) continue;
    const n = Number(m[2]), kind = typeof known.get(m[1]);
    if (Number.isFinite(n)) out.push([m[1], kind === 'boolean' ? n >= 0.5 : n]);
  }
  return out;
}
/** set the values on `x`: only a CAMERA number or switch of the same kind */
export function applyCameraValues(values: readonly CameraValue[], x: CameraValues = CAMERA): void {
  next: for (const [path, v] of values) {
    const keys = path.split('.'), last = keys.pop()!;
    let o = x as unknown as Leaves;
    for (const k of keys) {
      if (!Object.hasOwn(o, k) || !o[k] || typeof o[k] !== 'object' || Array.isArray(o[k])) continue next;
      o = o[k] as Leaves;
    }
    if (Object.hasOwn(o, last) && (typeof v === 'number' || typeof v === 'boolean') && typeof o[last] === typeof v && (typeof v !== 'number' || Number.isFinite(v))) o[last] = v;
  }
}
/** the changed values a pasted report, link or query asks for (`cam=` anywhere in the text), and its species. Null: no
 *  camera in it, or one shared as a change to a saved camera the game no longer has (`campreset=` 0 to 8): its values were
 *  differences from that camera, and would mean something else here. (Preset 9 is the shipped camera) */
export function cameraShareFrom(text: string): { values: CameraValue[]; species: string | null } | null {
  const c = /[?&]cam=([^&\s]*)/.exec(text), s = /[?&]species=([a-z0-9-]+)/.exec(text);
  if (!c || /[?&]campreset=(?!9\b)/.test(text)) return null;
  let raw = c[1];
  try { raw = decodeURIComponent(raw); } catch { /* keep the text as it is */ }
  return { values: cameraValuesFrom(raw), species: s?.[1] ?? null };
}
/** the query for a shared camera: its changed values (empty: the shipped camera) */
export function cameraQuery(x: CameraValues = CAMERA): string {
  const diff = cameraValuesText(cameraDiff(x));
  return diff && `cam=${diff}`;
}

type Row = { group: string; label: string; help: string; kind: 'number'; min: number; max: number; step: number; get(): number; set(v: number): void };
const sw = (group: string, label: string, help: string, get: () => boolean, set: (v: boolean) => void): Row =>
  ({ group, label, help, kind: 'number', min: 0, max: 1, step: 1, get: () => (get() ? 1 : 0), set: (v) => set(v >= 0.5) });
const num = (group: string, label: string, help: string, min: number, max: number, step: number, get: () => number, set: (v: number) => void): Row =>
  ({ group, label, help, kind: 'number', min, max, step, get, set });

const C = 'Camera', CL = 'Camera: clear crosshair (on trial)', F = 'Camera: framing', LK = 'Camera: looking about', S = 'Camera: smoothing', FL = 'Camera: edges and landings', NW = 'Camera: walls and close-ups', K = 'Camera: keep your Pokémon in view', SIL = 'Camera: outline behind walls';
/** the testing panel's camera rows (rules/picture.ts TESTING_ROWS takes them, after the picture's rows). Each `help` is
 *  shown under its row in plain words (the owner, 2026-12-21: "add some comments so when i tweak something I can read
 *  what it changes"); docs/CAMERA_GUIDE.md says the same at more length */
export const CAMERA_ROWS: Row[] = [
  sw(CL, 'Keep the crosshair clear', 'On: the camera stands a little higher behind a Pokémon whose body covers the crosshair while it stands or moves, only as far as it needs. The height stays the same whatever the Pokémon does. Most Pokémon do not change. Off: today\'s camera.', () => CAMERA.clear.on, (v) => { CAMERA.clear.on = v; }),
  sw(CL, 'Count every side', 'Works only with the row above on. Off: the camera rises for what covers the crosshair seen from behind. On: for every side, so strafing and backing off stay clear too. Some Pokémon are then seen from higher.', () => CAMERA.clear.every, (v) => { CAMERA.clear.every = v; }),
  sw(CL, 'Fade during quick attacks', 'On: your whole Pokémon goes softly see-through while you repeat a quick attack whose pose covers the crosshair. Slow attacks never do it. Off: it stays solid while it attacks.', () => CAMERA.clear.attacks, (v) => { CAMERA.clear.attacks = v; }),
  num(CL, 'Covered share allowed', 'How much of the time a standing or moving Pokémon may cover the crosshair before the camera rises. Lower: higher cameras. 0.1: a tenth of the time.', 0, 0.5, 0.05, () => CAMERA.clear.share, (v) => { CAMERA.clear.share = v; }),
  num(CL, 'Most it rises (m)', 'The most the camera rises for this. A Pokémon that needs more stays see-through while it stands or moves that way.', 0, 2, 0.05, () => CAMERA.clear.most, (v) => { CAMERA.clear.most = v; }),
  num(CL, 'Attack: covered share that fades', 'How much of an attack\'s pose must cover the crosshair before your Pokémon fades. Lower: more attacks fade.', 0, 1, 0.05, () => CAMERA.clear.pose, (v) => { CAMERA.clear.pose = v; }),
  num(CL, 'Attack: fade holds (s)', 'How long the fade stays after each attack, so it does not come and go between shots. An attack that repeats more slowly than this does not fade at all.', 0, 2, 0.05, () => CAMERA.clear.hold, (v) => { CAMERA.clear.hold = v; }),
  num(C, 'Distance (share of far)', 'Higher moves the camera farther back. Room behind and Room for wide Pokémon can keep the camera back even if you lower this.', 0.3, 1, 0.01, () => CAMERA.distance, (v) => { CAMERA.distance = v; }),
  num(C, 'Height (m)', `Raises or lowers the camera from its automatic height above the head. Higher shows more ground. Lower brings your Pokémon closer to the crosshair. (Up to ${HEIGHT_MAX} m.)`, -1, HEIGHT_MAX, 0.05, () => CAMERA.height, (v) => { CAMERA.height = v; }),
  num(C, 'Field of view (°)', 'How wide the camera sees, top to bottom. Higher: wider view, everything looks smaller and farther. Lower: zoomed in. Your Settings field-of-view slider adds to it.', 40, 85, 1, () => CAMERA.fov, (v) => { CAMERA.fov = v; }),
  num(C, 'Size exponent', 'How the distance changes between small and big Pokémon. 1: every Pokémon looks the same size on screen. Lower: big Pokémon look a bit bigger, small ones a bit smaller (closer to real life).', 0.3, 1, 0.05, () => CAMERA.size.exponent, (v) => { CAMERA.size.exponent = v; }),
  sw(C, 'Height grows with size', 'On: the Height row is for a medium Pokémon and grows for bigger ones, so every Pokémon is seen from the same angle. Off: the same height above every Pokémon\'s eyes.', () => CAMERA.size.height, (v) => { CAMERA.size.height = v; }),
  num(C, 'Size reference (m)', 'The Pokémon size the Distance and Height rows are set for. It matters only when one of the two rows above is changed.', 0.5, 3, 0.01, () => CAMERA.size.reference, (v) => { CAMERA.size.reference = v; }),
  sw(C, 'Draw at the frame\'s moment', 'On: your Pokémon and the camera are drawn exactly where they are right now. Off: drawn a split second behind, which can feel a touch floaty.', () => CAMERA.predict, (v) => { CAMERA.predict = v; }),
  sw(C, 'Raw mouse', 'On: the mouse turns the camera by exactly how far you move it, with no speed-up from your computer\'s mouse settings. Click into the game again after changing it.', () => CAMERA.rawMouse, (v) => { CAMERA.rawMouse = v; }),
  num(F, 'Allow for wide bodies', 'How much width counts as size. 0: every Pokémon is equally tall on screen, so wide ones cover more. 0.5: every Pokémon covers the same area, so wide ones look shorter.', 0, 0.5, 0.05, () => CAMERA.frame.shape, (v) => { CAMERA.frame.shape = v; }),
  num(F, 'Closer to big Pokémon', 'How much closer the camera comes to Pokémon bigger than Charmander, and how much nearer the crosshair their heads stand. 0: every Pokémon looks the same size. Higher: big ones fill more of the screen. Smaller Pokémon do not change.', 0, 0.6, 0.02, () => CAMERA.frame.grow, (v) => { CAMERA.frame.grow = v; }),
  num(F, 'Closest pose (°)', 'The least gap a big Pokémon\'s head keeps under the crosshair. With the row below at 0, no idle or walking pose seen from behind comes nearer than this.', 0, 5, 0.5, () => CAMERA.frame.peak, (v) => { CAMERA.frame.peak = v; }),
  num(F, 'Stand over the typical head', '0: the camera stays above the highest pose, so one raised arm or ear lifts it. Above 0: above the usual height of the middle of the body, seen from behind. Lower: the camera is lower, and more of the head may reach the crosshair.', 0, 1, 0.05, () => CAMERA.frame.crown, (v) => { CAMERA.frame.crown = v; }),
  num(F, 'Lower over big Pokémon', 'With the row above over 0. 0: the camera looks over every head at the same angle, so it is much higher over big ones. 1: as many centimetres over a big head as over Charmander\'s. Smaller Pokémon do not change.', 0, 1, 0.05, () => CAMERA.frame.level, (v) => { CAMERA.frame.level = v; }),
  num(F, 'Room behind', 'How far behind your Pokémon the camera stands, in multiples of its size seen from behind, up to the far limit. Higher gives the feet more room above the move bar.', 1, 4, 0.05, () => CAMERA.frame.tall, (v) => { CAMERA.frame.tall = v; }),
  num(F, 'Gap to the crosshair (°)', 'How far under the crosshair your Pokémon\'s head stands. Higher moves your Pokémon lower on screen.', 0, 20, 0.5, () => CAMERA.frame.side, (v) => { CAMERA.frame.side = v; }),
  num(F, 'Side offset (°)', 'Moves your Pokémon left of the middle by about this many degrees, to uncover targets behind its head. Below 0 moves it right. 0: exactly in the middle.', -15, 15, 0.5, () => CAMERA.frame.across, (v) => { CAMERA.frame.across = v; }),
  num(F, 'See-through near the crosshair (°)', 'Your Pokémon starts to go see-through when it reaches higher than this many degrees below the crosshair. It also limits how far the picture is lifted in the air. Lower: it can stand closer to the crosshair and stay solid.', 0, 10, 0.5, () => CAMERA.fade.below, (v) => { CAMERA.fade.below = v; }),
  sw(F, 'Soft circle', 'On: only the part of your Pokémon right round the crosshair goes see-through, with a soft edge, and the rest stays solid. Off: your whole Pokémon goes see-through, softly, when it reaches the crosshair.', () => CAMERA.fade.zone, (v) => { CAMERA.fade.zone = v; }),
  num(F, 'Soft circle: clear part (°)', 'How far from the crosshair the circle is at its clearest.', 0, 10, 0.5, () => CAMERA.fade.inner, (v) => { CAMERA.fade.inner = v; }),
  num(F, 'Soft circle: solid from (°)', 'How far from the crosshair your Pokémon is solid again. Higher: a wider, softer circle, and more of the head is see-through.', 1, 20, 0.5, () => CAMERA.fade.outer, (v) => { CAMERA.fade.outer = v; }),
  num(F, 'Soft circle: opens by (°)', 'The most the circle widens while your Pokémon covers the crosshair, for example against a wall. 0: it keeps its size.', 0, 20, 0.5, () => CAMERA.fade.open, (v) => { CAMERA.fade.open = v; }),
  num(F, 'See-through: change over (s)', 'How long your Pokémon takes to go see-through and to come back. Lower: quicker. Higher: calmer.', 0, 0.6, 0.05, () => CAMERA.fade.ease, (v) => { CAMERA.fade.ease = v; }),
  num(F, 'Crosshair see-through strength', 'How see-through it goes there. 1: the most. With Soft circle on, 1 is fully clear in the circle\'s middle. 0: never, so your Pokémon can cover what you aim at. It still goes see-through when the camera is right up against it.', 0, 1, 0.05, () => CAMERA.fade.strength, (v) => { CAMERA.fade.strength = v; }),
  num(F, 'Room for wide Pokémon', 'A wide Pokémon is seen from at least this many times its width away, so it fits on screen. Higher: wide Pokémon get more room.', 0, 2, 0.05, () => CAMERA.frame.wide, (v) => { CAMERA.frame.wide = v; }),
  num(F, 'Far limit per metre of height', 'The farthest the camera may go is this many times your Pokémon\'s height (Distance is a share of that). Higher: everything can sit farther back. Never beyond 9 m.', 1, 8, 0.1, () => CAMERA.frame.k, (v) => { CAMERA.frame.k = v; }),
  num(F, 'Far limit, smallest (m)', 'The far limit is never shorter than this, so tiny Pokémon still get some room.', 0.5, 5, 0.1, () => CAMERA.frame.min, (v) => { CAMERA.frame.min = v; }),
  num(LK, 'Starting look angle (°)', 'How far down the camera looks when a match starts; the mouse moves it from there. Changing it now tilts your current view by the same amount. Higher: more ground near you. Lower: more horizon.', -10, 40, 1, () => CAMERA.look.neutral, (v) => { CAMERA.look.neutral = v; }),
  num(LK, 'Look up limit (°)', 'How far above the horizon you can look.', 10, 89, 1, () => CAMERA.look.up, (v) => { CAMERA.look.up = v; }),
  num(LK, 'Look down limit (°)', 'How far below the horizon you can look.', 10, 89, 1, () => CAMERA.look.down, (v) => { CAMERA.look.down = v; }),
  sw(S, 'Horizontal smoothing on', 'On: the camera follows your Pokémon\'s sideways and forward moves with a soft spring (smoother, a little lag). Off: glued to it.', () => CAMERA.horizontal.on, (v) => { CAMERA.horizontal.on = v; }),
  num(S, 'Horizontal smoothing (s)', 'How soft that spring is. Higher: smoother but trails behind more. 0: no softening.', 0, 0.3, 0.01, () => CAMERA.horizontal.time, (v) => { CAMERA.horizontal.time = v; }),
  sw(S, 'Vertical smoothing on', 'On: steps and slopes are followed with the spring below (0 s = glued, no smoothing at all). Off: a gentle smoothing on steps only.', () => CAMERA.vertical.on, (v) => { CAMERA.vertical.on = v; }),
  num(S, 'Vertical smoothing (s)', 'How soft the camera follows up and down on the ground. Higher: smoother on stairs, more lag. 0: glued to your Pokémon.', 0, 0.4, 0.01, () => CAMERA.vertical.time, (v) => { CAMERA.vertical.time = v; }),
  sw(S, 'Jumps, falls, landings on', 'On: jumps and falls are followed with the springs below. Off: only the edges and landings rows apply.', () => CAMERA.air.on, (v) => { CAMERA.air.on = v; }),
  num(S, 'In the air (s)', 'How softly the camera follows a jump or fall. Higher: your Pokémon drifts on screen in the air. 0: glued.', 0, 0.4, 0.01, () => CAMERA.air.air, (v) => { CAMERA.air.air = v; }),
  num(S, 'Landing catch (s)', 'How softly the camera settles after landing. Higher: a soft cushioned landing. 0: an instant stop.', 0, 0.5, 0.01, () => CAMERA.air.landing, (v) => { CAMERA.air.landing = v; }),
  sw(S, 'Follow-through on', 'On: the camera lags a little behind when you run and catches up when you stop (a sense of momentum). Off: no lag.', () => CAMERA.follow.on, (v) => { CAMERA.follow.on = v; }),
  num(S, 'Follow-through most (m)', 'The most the camera may lag behind while you run.', 0, 0.8, 0.05, () => CAMERA.follow.most, (v) => { CAMERA.follow.most = v; }),
  num(S, 'Follow-through settle (s)', 'How long the camera takes to catch up when you stop.', 0.05, 1, 0.05, () => CAMERA.follow.settle, (v) => { CAMERA.follow.settle = v; }),
  sw(S, 'Turn smoothing on', 'On: the view turns with a soft spring after your mouse (smoother, a little delay). Off: the view turns exactly with your mouse.', () => CAMERA.rotation.on, (v) => { CAMERA.rotation.on = v; }),
  num(S, 'Turn smoothing (s)', 'How soft the turn is. 0: instant, exactly with your mouse. Higher: smoother but behind your hand.', 0, 0.2, 0.005, () => CAMERA.rotation.time, (v) => { CAMERA.rotation.time = v; }),
  num(NW, 'Coming in (m/s)', 'How fast the camera slides in when a wall gets between it and your Pokémon. Higher: snappier. Lower: gentler, but a wall may block the view for a moment.', 2, 40, 1, () => CAMERA.obstacle.in, (v) => { CAMERA.obstacle.in = v; }),
  sw(NW, 'Pull in at once', 'On: the camera jumps in front of a wall instantly (never blocked, but can snap). Off: it slides in at the speed above.', () => CAMERA.obstacle.instant, (v) => { CAMERA.obstacle.instant = v; }),
  num(NW, 'Hold (s)', 'After a wall is gone, how long the camera waits before moving back out. Higher: steadier near walls; lower: returns sooner.', 0, 1.5, 0.05, () => CAMERA.obstacle.hold, (v) => { CAMERA.obstacle.hold = v; }),
  num(NW, 'Going out (s)', 'How long the camera takes to move back out to its normal distance.', 0.05, 2, 0.05, () => CAMERA.obstacle.out, (v) => { CAMERA.obstacle.out = v; }),
  sw(FL, 'Smooth falls and landings', 'On: walking off an edge never lifts your Pokémon or the camera, the camera slows down before a landing instead of stopping dead, and a ledge behind you pushes it in smoothly.', () => CAMERA.fall.on, (v) => { CAMERA.fall.on = v; }),
  num(FL, 'Landing: slow down over (s)', 'How long before touching down the camera starts to slow, and how long after it comes to rest. 0: it stops with your Pokémon. Higher: softer.', 0, 0.3, 0.01, () => CAMERA.fall.ease, (v) => { CAMERA.fall.ease = v; }),
  num(FL, 'Landing: most sink (°)', 'How far your Pokémon may sink in the picture while the camera slows, in degrees. Lower: tighter. Higher: softer, mostly for small Pokémon.', 0, 12, 0.5, () => CAMERA.fall.sag, (v) => { CAMERA.fall.sag = v; }),
  num(FL, 'Fall: look ahead (s)', 'How far ahead along a fall the camera checks for a ledge or wall in its way. 0: it moves in only when it is blocked. Higher: moves in earlier and more slowly.', 0, 0.6, 0.05, () => CAMERA.fall.ahead, (v) => { CAMERA.fall.ahead = v; }),
  num(FL, 'Feet line up over (m)', 'In the air your Pokémon is drawn a little higher, so its feet match its body. This is the height over the ground across which that comes in. Lower: feet line up sooner, but it moves faster near the ground.', 0.3, 3, 0.1, () => CAMERA.fall.span, (v) => { CAMERA.fall.span = v; }),
  num(FL, 'Lift while falling', 'How much of the way fallen that lift may use. 0: none while falling. 1: your Pokémon can seem to hang at the edge for a moment.', 0, 1, 0.05, () => CAMERA.fall.share, (v) => { CAMERA.fall.share = v; }),
  sw(FL, 'Stay over the head when pushed in', 'On: a camera pushed in by a wall or ledge stays above your Pokémon\'s head, so the crosshair stays clear. Off: it drops toward the eyes.', () => CAMERA.fall.level, (v) => { CAMERA.fall.level = v; }),
  sw(NW, 'Look ahead', 'On: the camera starts moving in early when you turn or run toward a wall, so it slides instead of snapping. Off: it reacts only to where you are now.', () => CAMERA.ahead, (v) => { CAMERA.ahead = v; }),
  num(NW, 'Look ahead time (s)', 'How far ahead in time the look ahead checks. Higher: moves in earlier and more often.', 0, 0.8, 0.05, () => CAMERA.aheadTime, (v) => { CAMERA.aheadTime = v; }),
  num(NW, 'Look ahead turn (rad)', 'How much of a fast mouse turn the look ahead takes into account.', 0, 2, 0.05, () => CAMERA.aheadTurn, (v) => { CAMERA.aheadTurn = v; }),
  sw(NW, 'Go down under roofs', 'On: in a tunnel or under an arch the camera goes down and stays behind your Pokémon. Off: it comes in close instead.', () => CAMERA.under, (v) => { CAMERA.under = v; }),
  num(NW, 'Space from walls (m)', 'How close the camera may get to a wall or the ground before it moves. Lower: hugs walls closer (you may see into corners). Higher: keeps more space. For a small Pokémon the space never goes above half the height of its eyes, so raising it changes nothing there.', 0.1, 1, 0.05, () => CAMERA.clearance, (v) => { CAMERA.clearance = v; }),
  num(NW, 'See-through starts (m)', 'When the camera gets this close to your Pokémon, your Pokémon starts to go see-through so it does not fill the screen. This is the distance for Charmander; bigger Pokémon start sooner.', 0.2, 3, 0.05, () => CAMERA.fade.from, (v) => { CAMERA.fade.from = v; }),
  num(NW, 'Mostly see-through (m)', 'By about this distance your Pokémon is mostly see-through, and it keeps fading closer in. Keep it below the row above.', 0.1, 2, 0.05, () => CAMERA.fade.mid, (v) => { CAMERA.fade.mid = v; }),
  sw(K, 'Keep in view on', 'On: if a wall or rock hides your Pokémon, the camera moves (in, up or toward the middle) until you can see it. Off: it stays put and the outline shows instead.', () => CAMERA.keep.on, (v) => { CAMERA.keep.on = v; }),
  num(K, 'Hidden share to move', 'How much of your Pokémon must be hidden before the camera moves. Lower: reacts to small blocks too.', 0.05, 1, 0.05, () => CAMERA.keep.threshold, (v) => { CAMERA.keep.threshold = v; }),
  num(K, 'Hold (s)', 'How long your Pokémon must stay hidden before the camera moves, and clear before it returns.', 0, 1, 0.05, () => CAMERA.keep.hold, (v) => { CAMERA.keep.hold = v; }),
  num(K, 'Come-back margin', 'How much less must be hidden before the camera goes back. Higher: steadier, no back-and-forth.', 0, 0.5, 0.05, () => CAMERA.keep.release, (v) => { CAMERA.keep.release = v; }),
  num(K, 'Highest rise (m)', 'How far up the camera may rise to see your Pokémon over something.', 0, 2, 0.1, () => CAMERA.keep.up, (v) => { CAMERA.keep.up = v; }),
  sw(K, 'Leaves and grass fade (1) / never (0)', '1: grass and bushes near the camera go see-through as normal. 0: they stay solid, so enemies hiding in them stay hidden, but you may see leaves when you stand in grass.', () => CAMERA.conceal >= 0.5, (v) => { CAMERA.conceal = v ? 1 : 0; }),
  num(SIL, 'Shows from (hidden share)', 'Your Pokémon\'s coloured outline appears once this much of it is hidden behind something. Higher: shows less often.', 0, 1, 0.01, () => CAMERA.silhouette.threshold, (v) => { CAMERA.silhouette.threshold = v; }),
  num(SIL, 'Goes margin', 'How much less must be hidden before the outline goes away. Higher: no flicker at edges.', 0, 0.5, 0.01, () => CAMERA.silhouette.release, (v) => { CAMERA.silhouette.release = v; }),
  num(SIL, 'Fade speed', 'How fast the outline fades in and out.', 0.5, 30, 0.5, () => CAMERA.silhouette.speed, (v) => { CAMERA.silhouette.speed = v; }),
];
