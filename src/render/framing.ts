// Screen-space framing for the third-person view (docs/THIRD_PERSON.md "Composition"). Pure maths: no GL, no DOM, no
// sim. Three things live here so the rig (render/camera.ts), the renderer, the Node diagnostics and the tests all use
// the same numbers:
//
//   the billboard card   where the shaders put a sprite's texels (stretch by 1 / cos of the seen elevation, lean past
//                        the stretch cap), so a sprite's outline can be projected without a GPU
//   the keep-out         the region around the crosshair the player's own Pokémon stays out of: it must lie left of
//                        `side` degrees or below `below` degrees (the crosshair is the view axis)
//   the framing law      the ideal arm (back distance, shoulder offset, pivot height) for a sprite's measured outline:
//                        its top-right corner sits on the keep-out's lower-left corner
import { BODY_CLIPS, REAR_ROWS, TEXELS_PER_METRE, dirIndex, type FrameBounds, type Silhouette } from '../assets/art';

const D2R = Math.PI / 180, R2D = 180 / Math.PI;
const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);

/** the billboard shaders' stretch cap, and the seen elevation (rad) up to which it keeps texels square: past it a card
 *  leans back instead (the card shader, render/three/billboard.ts) */
const STRETCH_MAX = 1.6;
export const LEAN_FROM = Math.acos(1 / STRETCH_MAX);

/** The vertical stretch the billboard shaders give a card whose anchor is (dx, dy, dz) from the lens: 1 / cos of the
 *  elevation it is seen at, with the horizontal distance floored at 0.5 m, inside [1, STRETCH_MAX]. The shader twin is
 *  the card shader's stretch (render/three/billboard.ts) */
function billboardStretch(dx: number, dy: number, dz: number): number {
  return clamp(Math.hypot(dx, dy, dz) / Math.max(Math.hypot(dx, dz), 0.5), 1, STRETCH_MAX);
}

/** what a point is seen through: the lens, the yaw (the view direction is (sin yaw, cos yaw)) and the axis' pitch below
 *  the horizon. A ViewSample, an AimView and the rig itself all fit */
interface ViewLike { readonly eye: readonly number[]; readonly yaw: number; readonly viewPitch: number }

/** A world point as `v` sees it: its angles from the view axis (deg; right +, up +) and its depth along the axis (m).
 *  The depth is floored at 5 cm so a point at the lens still has angles */
export function seen(v: ViewLike, x: number, y: number, z: number): [number, number, number] {
  const sy = Math.sin(v.yaw), cy = Math.cos(v.yaw), sp = Math.sin(v.viewPitch), cp = Math.cos(v.viewPitch);
  const d0 = x - v.eye[0], d1 = y - v.eye[1], d2 = z - v.eye[2];
  // the basis of mat4.viewYawPitch: forward, right from the yaw (no roll), up = back × right
  const depth = d0 * sy * cp - d1 * sp + d2 * cy * cp, rx = d0 * -cy + d2 * sy, uy = d0 * sy * sp + d1 * cp + d2 * cy * sp;
  const q = Math.max(depth, 0.05);
  return [Math.atan2(rx, q) * R2D, Math.atan2(uy, q) * R2D, depth];
}

/** The outline of a drawn sprite frame around its anchor, in metres before the stretch: left and right of the anchor,
 *  above and below it. `dx` / `dy`: the procedural offset the frame is drawn with (OVERLAY), sideways and up */
export interface CardBounds { l: number; r: number; t: number; b: number; dx?: number; dy?: number }

/** The world position of a point of an upright billboard anchored at `a` (the feet): `lx` m to the right of the anchor
 *  along the camera's right, `ly` m above it before the stretch, plus the vertical offset `dy`. Mirrors the card shader:
 *  stretched by billboardStretch, leaning back about the camera's right axis by the excess over LEAN_FROM when `lean` */
export function cardPoint(v: ViewLike, a: readonly number[], lx: number, ly: number, dy = 0, lean = true): [number, number, number] {
  const sy = Math.sin(v.yaw), cy = Math.cos(v.yaw);
  const d0 = a[0] - v.eye[0], d1 = a[1] - v.eye[1], d2 = a[2] - v.eye[2];
  const h = ly * billboardStretch(d0, d1, d2);
  let ux = 0, uy = 1, uz = 0;
  if (lean) {
    const el = Math.atan2(-d1, Math.hypot(d0, d2)), ex = Math.sign(el) * Math.max(0, Math.abs(el) - LEAN_FROM);
    if (ex !== 0) { ux = sy * Math.sin(ex); uy = Math.cos(ex); uz = cy * Math.sin(ex); }
  }
  return [a[0] - cy * lx + ux * h, a[1] + uy * h + dy, a[2] + sy * lx + uz * h];
}

/** the keep-out around the crosshair (CHASE_CONFIG.reticle, degrees): the Pokémon must lie left of `side` or below `below` */
export interface KeepOut { side: number; below: number }

/** A drawn frame on screen: its bounds in degrees from the view axis (right +, up +), the depth of its anchor along the
 *  axis, and `depth`: how far it reaches into the keep-out (deg; the smaller of how far right of the keep-out's left edge
 *  and how far above its lower edge the worst point of the frame's right edge is). 0 or less: outside */
export interface SubjectBox { left: number; right: number; top: number; bottom: number; dist: number; depth: number }

/** Project the frame `b` of a sprite anchored at `a` through `v` (see cardPoint) and measure it against the keep-out */
export function subjectBox(v: ViewLike, a: readonly number[], b: CardBounds, K: KeepOut, lean = true): SubjectBox {
  const dx = b.dx ?? 0, dy = b.dy ?? 0;
  let left = Infinity, right = -Infinity, top = -Infinity, bottom = Infinity, depth = -Infinity;
  // the right edge, bottom to top: the keep-out is entered where a point is both right of its left edge and above its
  // lower edge (the card is seen in perspective, so its right edge is not a vertical line on screen)
  const N = 6;
  for (let i = 0; i <= N; i++) {
    const ly = -b.b + ((b.t + b.b) * i) / N, p = cardPoint(v, a, b.r + dx, ly, dy, lean), s = seen(v, p[0], p[1], p[2]);
    if (s[0] > right) right = s[0];
    if (s[1] > top) top = s[1];
    if (s[1] < bottom) bottom = s[1];
    const d = Math.min(s[0] + K.side, s[1] + K.below);
    if (d > depth) depth = d;
  }
  for (const ly of [-b.b, b.t]) {
    const p = cardPoint(v, a, -b.l + dx, ly, dy, lean), s = seen(v, p[0], p[1], p[2]);
    if (s[0] < left) left = s[0];
    if (s[1] > top) top = s[1];
    if (s[1] < bottom) bottom = s[1];
  }
  return { left, right, top, bottom, dist: seen(v, a[0], a[1], a[2])[2], depth };
}

/** how far inside the keep-out (deg) a frame may reach before it dissolves: the composition puts the outline's corner
 *  exactly on the keep-out's, so a frame that is the outline sits at 0, give or take the lean of a steeply seen card */
export const KEEP_SLACK = 0.3;
/** The dissolve the player's own Pokémon is drawn with for a frame `depth` degrees inside the keep-out (the documented
 *  fallback, docs/THIRD_PERSON.md "Composition"): none up to KEEP_SLACK, half at once past it, three quarters two
 *  degrees in */
export function fadeFor(depth: number): number {
  return depth <= KEEP_SLACK ? 0 : 0.5 + 0.25 * Math.min(1, (depth - KEEP_SLACK) / 2);
}

// ----------------------------------------------------------------------------------------------------------
// The soft circle round the crosshair (task TW3, CAMX.fade.zone)
// ----------------------------------------------------------------------------------------------------------

/** The circle the own Pokémon goes see-through in, round the crosshair, as it is drawn this frame: `inner` and `outer`
 *  degrees from the crosshair (as see-through as it gets, and solid) and `clear`, how see-through its middle is (0..1) */
export interface CrosshairZone { inner: number; outer: number; clear: number }
/** How see-through the own Pokémon's picture is `deg` degrees from the crosshair: a function of the place on the screen
 *  alone, with no memory, so nothing in it can switch on or off. The shader twin: render/three/billboard.ts */
export function zoneFade(deg: number, Z: CrosshairZone): number {
  const t = Math.tan(Math.min(89, Math.abs(deg)) * D2R), [a, b] = zoneTangents(Z), u = clamp((t - a) / (b - a), 0, 1);
  return Z.clear * (1 - u * u * (3 - 2 * u));
}
/** the circle's two radii as tangents (what the shaders compare with), the outer one always the larger */
export function zoneTangents(Z: CrosshairZone): [number, number] {
  const a = Math.tan(clamp(Z.inner, 0, 80) * D2R);
  return [a, Math.max(a + 0.002, Math.tan(clamp(Z.outer, 0, 85) * D2R))];
}
/** the rows the own Pokémon's see-through is drawn by (rules/camx.ts CAMX.fade) */
export interface OwnFadeRows { zone: boolean; open: number; ease: number }
/** The own Pokémon's see-through from frame to frame. Without the soft circle: today's rule, the whole picture at once
 *  where the frame reaches into the keep-out (fadeFor), out over a quarter of a second, and the close camera's rule. With
 *  it: the circle's widening and the close camera's rule only, each eased both ways, so a pose, a step or a wall's edge
 *  that comes and goes never switches the picture */
export class OwnFade {
  /** the whole picture's see-through (0 solid), and how far the soft circle has widened (deg) */
  whole = 0; open = 0;
  private keep = 0; private near = 0;
  /** `box`: the frame about to be drawn against the keep-out (null: not measured); `near`: the close camera's
   *  see-through (Rig3D.ownFade); `strength`: how much of the keep-out's applies */
  step(box: SubjectBox | null, near: number, strength: number, F: OwnFadeRows, dt: number): number {
    if (F.zone) {
      const q = F.ease > 0 ? 1 - Math.exp(-dt / F.ease) : 1;
      this.keep = 0;
      this.open += (Math.min(F.open, box ? coverOf(box) / 2 : 0) - this.open) * q;
      this.near += (near - this.near) * q;
      if (near === 0 && this.near < 0.005) this.near = 0;
      return (this.whole = this.near);
    }
    this.open = 0; this.near = near;
    this.keep = Math.max(box ? fadeFor(box.depth) * strength : 0, this.keep - dt / 0.25);
    return (this.whole = Math.max(near, this.keep));
  }
}
/** how far (deg) a drawn frame covers the crosshair: how much it would have to move down, left or right to clear it */
export const coverOf = (b: SubjectBox): number => Math.max(0, Math.min(b.top, b.right, -b.left));

// ----------------------------------------------------------------------------------------------------------
// The framing law
// ----------------------------------------------------------------------------------------------------------

/** A sprite's outline as the rig frames it, in metres before the stretch, procedural offsets included: the ordinary body
 *  (idle + walk, all rows: `top` above the anchor, `right` / `left` of it, `drop` below it) and the combat frames'
 *  outermost (right, top) corners. A PMD sprite's anchor is the middle of its ground footprint, so the picture reaches
 *  below it (`drop`, 0 when absent): the body's drawn height is `top + drop`. `stand`: the top of the idle frames seen from
 *  behind (absent: not measured); `body`: the body as the fitted camera measures it (absent: not measured) */
export interface Outline { top: number; stand?: number; body?: SeenBody; right: number; left: number; drop?: number; combat: readonly (readonly [number, number])[] }

/** The body as a camera behind it sees it, from the idle and walk frames of the three rear views (m, before the stretch).
 *  `height` and `width`: the medians over those frames, so one raised wing or tail does not set the size; the height runs
 *  from the lowest drawn row, wherever that is, so a floating body counts only what is drawn. `peak`: the highest of them; `drop`: the
 *  farthest any reaches below the anchor (the card rises by up to that in the air: render/airfeet.ts) */
export interface SeenBody { height: number; width: number; peak: number; drop: number;
  /** the quantiles of the height in the middle of the body (assets/art.ts Silhouette.crown), in metres (absent: not measured) */
  crown?: readonly number[] }
/** The typical head (m over the anchor): the height `share` (0..1) of the middle of the body stays under, over its idle and
 *  walk frames seen from behind; the highest pose where the crown is not measured */
export function crownAt(b: SeenBody, share: number): number {
  const C = b.crown;
  if (!C?.length) return b.peak;
  const q = clamp(share, 0, 1) * (C.length - 1), i = Math.min(C.length - 2, Math.floor(q));
  return C[i] + (C[i + 1] - C[i]) * (q - i);
}
const median = (v: number[]) => { v.sort((a, b) => a - b); return (v[(v.length - 1) >> 1] + v[v.length >> 1]) / 2; };
function seenBody(s: Silhouette, k: number): SeenBody | undefined {
  const F: FrameBounds[] = [];
  for (const st of BODY_CLIPS) for (const r of REAR_ROWS) for (const b of s.frames[st]?.[r] ?? s.frames[st]?.[0] ?? []) if (b) F.push(b);
  if (!F.length) return undefined;
  return { height: median(F.map((b) => b.t + b.b)) * k, width: median(F.map((b) => b.l + b.r)) * k, peak: Math.max(...F.map((b) => b.t)) * k + s.bodyOver.y, drop: Math.max(0, ...F.map((b) => b.b)) * k,
    ...(s.crown ? { crown: s.crown.map((t) => t * k + s.bodyOver.y) } : {}) };
}

/** the reference body's width over its height as seen from behind: Charmander's, which is also the measured roster's median */
export const REFERENCE_ASPECT = 0.925;
/** How big a body looks (m): its seen height, times its proportions against the reference body's to the power `shape`.
 *  0: the height alone (wide bodies cover much more of the screen); 0.5: the square root of the area (wide bodies become
 *  short on screen); 0.25 stands halfway between the two in proportion */
export const seenSize = (b: SeenBody, shape: number): number => b.height * Math.pow(b.width / b.height / REFERENCE_ASPECT, shape);

/** A measured silhouette (texels) at the species' drawn scale (SpeciesSizing.scale × any authored scale) as an Outline */
export function outlineOf(s: Silhouette, scale: number): Outline {
  const k = scale / TEXELS_PER_METRE, idle = s.frames.idle, back = idle?.[dirIndex(Math.PI)] ?? idle?.[0];
  const stand = back?.length ? Math.max(...back.map((b) => b?.t ?? 0)) : 0;
  const body = seenBody(s, k);
  return { ...(stand > 0 ? { stand: stand * k + s.bodyOver.y } : {}), ...(body ? { body } : {}), top: s.body.t * k + s.bodyOver.y, right: s.body.r * k + s.bodyOver.x, left: s.body.l * k + s.bodyOver.x, drop: s.body.b * k, combat: s.combat.map((c) => [c.r * k + c.ox, c.t * k + c.oy] as const) };
}

/** The outline assumed for a subject whose art is not measured (a Node run that decodes no atlas, a synthetic frame):
 *  the medians of the measured roster against the size class's visible core (top 1.2 ×, reach 0.7 ×, drop 0.25 ×) */
export function classOutline(visual: number): Outline {
  return { top: 1.2 * visual, right: 0.7 * visual, left: 0.7 * visual, drop: 0.25 * visual, combat: [], stand: 1.08 * visual, body: { height: 1.11 * visual, width: 1.04 * visual, peak: 1.13 * visual, drop: 0.2 * visual } };
}

/** one frame's bounds (texels) at a drawn scale, as a CardBounds */
export function cardOf(b: FrameBounds, scale: number, dx = 0, dy = 0): CardBounds {
  const k = scale / TEXELS_PER_METRE;
  return { l: b.l * k, r: b.r * k, t: b.t * k, b: b.b * k, dx, dy };
}

/** CHASE_CONFIG.reticle: the keep-out, and the most the fixed combat allowance may move the corner: `reach` degrees
 *  sideways, `rise` degrees upward (0: the allowance only ever moves the Pokémon further left, never lower) */
interface Reticle extends KeepOut { reach: number; rise: number }

/** The corner the composition pins to the keep-out: the body's (right, top), moved by the fixed combat allowance. The
 *  allowance is the smallest shift (the larger of its sideways and upward angles at `back` m, the upward one through the
 *  stretch `st`) after which no combat corner lies both further right and higher, with the sideways part capped at
 *  `reach` degrees and the upward part at `rise`. `need`: that shift before the caps (deg); `capped`: some combat frame
 *  still reaches past the corner */
export function reserveCorner(o: Outline, back: number, st: number, R: Reticle): { right: number; top: number; need: number; capped: boolean } {
  const off = o.combat.filter((c) => c[0] > o.right + 1e-9 && c[1] > o.top + 1e-9);
  if (!off.length) return { right: o.right, top: o.top, need: 0, capped: false };
  const limX = back * Math.tan(R.reach * D2R), limY = (back * Math.tan(R.rise * D2R)) / st;
  let best = Infinity, bR = o.right, bT = o.top;
  for (const r of [o.right, ...off.map((c) => c[0])]) {
    let t = o.top;
    for (const c of off) if (c[0] > r + 1e-9 && c[1] > t) t = c[1];
    if (t > o.top + limY + 1e-9 && R.rise <= 0) continue; // sideways only: the corner never rises
    const cost = Math.max(Math.atan((r - o.right) / back), Math.atan(((t - o.top) * st) / back)) * R2D;
    if (cost < best - 1e-12) { best = cost; bR = r; bT = t; }
  }
  const right = Math.min(bR, o.right + limX), top = Math.min(bT, o.top + limY);
  return { right, top, need: best, capped: off.some((c) => c[0] > right + 1e-9 && c[1] > top + 1e-9) };
}

/** the stretch the corner's allowance is costed with (the arm at the neutral pitch stretches a card by about this): a
 *  constant, so the corner is one fixed figure per sprite and never follows the pitch */
const CORNER_STRETCH = 1.13;

/** An arm: its back distance, the shoulder offset, the corner pinned to the keep-out (reserveCorner) and whether a body
 *  is too long for the shoulder (`sideCapped`). (X1b-2: the tile rig's law, idealArm, backFor and pivotHeight, went with
 *  that rig) */
export interface IdealArm { back: number; shoulder: number; right: number; top: number; need: number; capped: boolean; sideCapped: boolean }

/** The shoulder rule for an arm of `back` m: the corner (reserveCorner) and the shoulder offset that puts it `side`
 *  degrees left of the crosshair, at most `shoulderMax` × `back`. The 3D rig (render/rig3d.ts) takes its back distance
 *  from CL's law and its shoulder from here, today's rule (CL-Q7) */
export function shoulderFor(o: Outline, back: number, R: Reticle, shoulderMax: number): IdealArm {
  const c = reserveCorner(o, back, CORNER_STRETCH, R);
  const want = c.right + back * Math.cos(R.below * D2R) * Math.tan(R.side * D2R);
  return { back, shoulder: Math.min(want, shoulderMax * back), right: c.right, top: c.top, need: c.need, capped: c.capped, sideCapped: want > shoulderMax * back + 1e-9 };
}
