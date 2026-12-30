// Where a Pokémon's card is drawn in the air (task JL; ROADMAP D45; the owner, 2026-12-07: "Use the air-feet variant.
// Prioritize accurate alignment between the sprite, physical body, jump trajectory, and landing surface. Ensure that
// takeoff and landing transitions do not introduce noticeable snapping, floating, sinking, or artificial movement").
//
// A PMD sprite's anchor is the middle of its ground footprint: standing, the rows its three-quarter view draws below the
// anchor (the nearer feet) meet the ground in front of it. In the air they hang below the body. One rule for every card,
// with no airborne state: the card rises by the drawn clip's reach below its anchor times the card's vertical drawn
// factor (drawnRise), at most the feet's height over the support under them. On the ground (or the water's surface)
// that is 0, today's anchoring; once the feet are that reach above the support, the lowest drawn row is at the feet, at
// every camera angle. The lift moves as fast as the feet do plus `rate` (FRAMING.airFeet), so it follows a take-off and
// reaches 0 as the feet touch down, and eases only where the support under the feet jumps (over an edge, onto a top).
// The reach is the most of any frame of the clip in its direction row, so an animation never moves the card.
// docs/RENDER3D.md "Pokémon in the air (task JL)".
//
// On a raised top (task TW1-R, D55) those same rows hung down the top's side: on the ground they meet the floor in front
// of the body, and a top ends in front of it. A standing card also rises as far as it must so that its lowest drawn row
// ends at the front edge of the top it stands on, as the camera sees it (edgeLift); on open ground that is 0.
// docs/RENDER3D.md "Feet on the surface (task TW1-R)".
import { FRAMING } from '../rules/framing';
import { cardPoint } from './framing';
import { clamp } from '../core/util';
import { TEXELS_PER_METRE, type AnimState, type Silhouette } from '../assets/art';

/** m: how far the drawn clip reaches below its anchor in this direction row at the drawn scale (the most of any of its
 *  frames; 0 where none reaches below, or the art is not measured) */
export function belowAnchor(sil: Silhouette | undefined, state: AnimState, row: number, scale: number): number {
  const frames = sil?.frames[state]?.[row];
  if (!frames) return 0;
  let b = 0;
  for (const f of frames) if (f && f.b > b) b = f.b;
  return (b * scale) / TEXELS_PER_METRE;
}

/** How tall the card shader draws one metre of a row below the anchor, vertically, for a card whose anchor is (dx, dy,
 *  dz) from the lens: the billboard stretch (1 / cos of the seen elevation, the horizontal distance floored at 0.5 m,
 *  inside [1, 1.6]) times the up axis' height after the lean past `leanFrom` rad (0: no lean). The GLSL / TSL twin is
 *  render/three/billboard.ts cardNodes; render/framing.ts cardPoint is the CPU one. The lift is the reach times this, so
 *  the lowest drawn row lands on the feet at every camera angle */
export function drawnRise(dx: number, dy: number, dz: number, leanFrom: number): number {
  const h = Math.hypot(dx, dz), st = clamp(Math.hypot(dx, dy, dz) / Math.max(h, 0.5), 1, 1.6);
  if (!(leanFrom > 0)) return st;
  const el = Math.atan2(-dy, h), ex = Math.sign(el) * Math.max(0, Math.abs(el) - leanFrom);
  return st * Math.cos(ex);
}

/** The lift that keeps a card's lowest drawn row off the side of the top it stands on (task TW1-R, D55), m. The view
 *  ray through the lowest row (no lift) crosses the feet's level (less `tol`) at a point in front of the anchor: where
 *  the support there is that high, the row is seen against the top (open ground: 0, one support asked). Where it is
 *  lower, the top's front edge is found between the anchor and that point (bisected), and the card rises until the ray
 *  through its lowest row meets the feet's level at the edge, less `overhang`; at most to the feet, and no more than the
 *  feet stand over the support beyond the edge (a small step down needs a small lift). `support(x, z)`: the support
 *  under (x, z) from about the body's feet (render: the world's supportAt). `below`: the clip's reach below its anchor
 *  at the drawn scale (belowAnchor), unstretched. `drawnAbove`: how far the drawn anchor stands above the body's feet
 *  (the stair smoothing's sprite step, render/rig3d.ts: after a step down the sprite is drawn above the body for a
 *  moment); the supports are read in the drawn frame, so level ground lifts nothing whatever the step */
export function edgeLift(view: { eye: readonly number[]; yaw: number; viewPitch: number }, a: readonly number[], below: number, lean: boolean, support0: (x: number, z: number) => number, E = FRAMING.airFeet.edge, drawnAbove = 0): number {
  if (!(below > 0)) return 0;
  const support = drawnAbove === 0 ? support0 : (x: number, z: number) => support0(x, z) + drawnAbove;
  const eye = view.eye, feet = a[1], level = feet - E.tol;
  const low = cardPoint(view, a, 0, -below, 0, lean);
  if (!(low[1] < level) || !(eye[1] > level)) return 0;
  // where the ray from the eye through the lowest row crosses the feet's level
  const t = (eye[1] - level) / (eye[1] - low[1]), qx = eye[0] + t * (low[0] - eye[0]), qz = eye[2] + t * (low[2] - eye[2]);
  const g = support(qx, qz);
  if (g >= level) return 0;
  // the top's front edge between the anchor and that point: the farthest point found still on the top
  let lo = 0, hi = 1;
  if (!(support(a[0], a[2]) >= level)) hi = 0;
  for (let i = 0; i < E.halvings && hi > 0; i++) {
    const m = (lo + hi) / 2;
    if (support(a[0] + m * (qx - a[0]), a[2] + m * (qz - a[2])) >= level) lo = m; else hi = m;
  }
  const ex = a[0] + lo * (qx - a[0]), ez = a[2] + lo * (qz - a[2]);
  // the height on the card's line (at the lowest row's distance from the eye) that the ray to the edge passes through
  const dLow = Math.hypot(low[0] - eye[0], low[2] - eye[2]), dEdge = Math.hypot(ex - eye[0], ez - eye[2]);
  if (!(dEdge > 1e-6)) return 0;
  const need = eye[1] + (level - eye[1]) * (dLow / dEdge) - low[1] - E.overhang;
  return Math.max(0, Math.min(need, feet - low[1], feet - g));
}

/** One card's lift this frame (m): from `prev` (and the feet `prevFeet` it was drawn at) toward the reach below the
 *  anchor, at most the feet's height over `ground` (-Infinity: nothing under them), or toward `edge` (edgeLift, at most
 *  the reach) where that is more, never below 0, moving at most the feet's own move plus `rate` × `dt` */
export function airLift(prev: number, prevFeet: number, feet: number, ground: number, below: number, dt: number, rate = FRAMING.airFeet.rate, edge = 0): number {
  const want = Math.max(0, Math.min(ground === -Infinity ? Infinity : feet - ground, below), Math.min(edge, below));
  if (!(prevFeet === prevFeet)) return want;
  const lim = Math.abs(feet - prevFeet) + rate * Math.max(dt, 0);
  return want > prev ? Math.min(want, prev + lim) : Math.max(want, prev - lim);
}

/** m: how far the drawn clip reaches above its anchor in this direction row (the most of any of its frames) */
export function aboveAnchor(sil: Silhouette | undefined, state: AnimState, row: number, scale: number): number {
  let t = 0;
  for (const f of sil?.frames[state]?.[row] ?? []) if (f && f.t > t) t = f.t;
  return (t * scale) / TEXELS_PER_METRE;
}

/** m/s: how fast the smooth lift eases down where the support under the feet jumps up (over a top's edge) */
const SETTLE_RATE = 3;
/** falling, the smooth lift's growth eases out over this share of the reach under the anchor */
const EASE_IN = 0.5;
/** The smooth lift (task TW3, rules/camx.ts CAMX.fall): the reach below the anchor times a smoothstep of the feet's height
 *  over the support across `span` m, so near the ground the card moves exactly as the body does, taking off and landing.
 *  While the body falls the lift grows by at most `share` of the way fallen: the picture never goes up over an edge.
 *  `edge`: a standing card's lift at a top's edge (edgeLift). `most`: the lift the crosshair leaves room for */
export function smoothLift(prev: number, prevFeet: number, feet: number, ground: number, below: number, dt: number, F: { span: number; share: number }, edge = 0, most = Infinity): number {
  const c = ground === -Infinity ? Infinity : Math.max(0, feet - ground), u = Math.min(1, c / Math.max(F.span, 1e-3));
  const want = Math.max(0, Math.min(Math.max(below * u * u * (3 - 2 * u), Math.min(edge, below)), most));
  if (!(prevFeet === prevFeet)) return want;
  const d = feet - prevFeet, move = Math.abs(d), t = Math.max(dt, 0);
  // falling, it nears its curve ever more slowly, so where the curve turns down the lift has already stopped growing
  if (want > prev) return Math.min(want, prev + (c > 0.02 ? (d < 0 ? F.share * move * Math.min(1, (want - prev) / Math.max(EASE_IN * below, 1e-3)) : move) : move + FRAMING.airFeet.rate * t));
  return Math.max(want, prev - move - SETTLE_RATE * t);
}

/** the lift (m) that leaves the top of a card `above` m over its anchor `deg` degrees under the crosshair, for an anchor at `a` */
export function liftRoom(view: { eye: readonly number[]; viewPitch: number }, a: readonly number[], above: number, rise: number, deg: number): number {
  const flat = Math.hypot(a[0] - view.eye[0], a[2] - view.eye[2]), pitch = view.viewPitch + (deg * Math.PI) / 180;
  return pitch >= Math.PI / 2 - 0.1 ? 0 : view.eye[1] - flat * Math.tan(pitch) - a[1] - above * rise;
}

/** The lifts of a pool's slots (the enemies), with the feet each was drawn at; a slot whose `born` is true starts over */
export class AirLifts {
  private lift = new Float32Array(0);
  private feet = new Float64Array(0);
  /** this frame's lift of slot i */
  step(i: number, born: boolean, feet: number, ground: number, below: number, dt: number, edge = 0): number {
    if (i >= this.lift.length) {
      const n = Math.max(i + 1, this.lift.length * 2, 64), l = new Float32Array(n), f = new Float64Array(n).fill(NaN);
      l.set(this.lift); f.set(this.feet);
      this.lift = l; this.feet = f;
    }
    const l = airLift(this.lift[i], born ? NaN : this.feet[i], feet, ground, below, dt, FRAMING.airFeet.rate, edge);
    this.lift[i] = l; this.feet[i] = feet;
    return l;
  }
  /** slot i's lift as last drawn (0 when never drawn) */
  last(i: number): number { return i < this.lift.length ? this.lift[i] : 0; }
}

/** An enemy card's lift (the same rule as the player's): a body that falls or rises (`vy` ≠ 0), hovers, or still has a
 *  lift to ease asks the support under its feet and steps its slot; a walker on the ground asks `edge` (edgeLift: one
 *  support on open ground) and, where a top's edge needs a lift, steps its slot toward it; else it draws today's
 *  anchoring (0) and its slot starts over from its feet. `born`: the slot was just (re)used. `support`, `reach` (the
 *  reach below the anchor times drawnRise) and `edge` are read only when needed */
export function enemyLift(L: AirLifts, i: number, vy: number, hover: number, born: boolean, feet: number, support: () => number, reach: () => number, dt: number, edge: () => number = () => 0): number {
  if (vy !== 0 || hover > 0 || L.last(i) > 0) return L.step(i, born, feet, support(), reach(), dt, hover > 0 ? 0 : edge());
  const e = edge();
  if (e > 0) return L.step(i, born, feet, feet, reach(), dt, e);
  L.step(i, true, feet, feet, 0, dt);
  return 0;
}
