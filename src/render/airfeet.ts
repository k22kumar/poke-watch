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
import { FRAMING } from '../rules/framing';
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

/** One card's lift this frame (m): from `prev` (and the feet `prevFeet` it was drawn at) toward the reach below the
 *  anchor, at most the feet's height over `ground` (-Infinity: nothing under them), never below 0, moving at most the
 *  feet's own move plus `rate` × `dt` */
export function airLift(prev: number, prevFeet: number, feet: number, ground: number, below: number, dt: number, rate = FRAMING.airFeet.rate): number {
  const want = Math.max(0, Math.min(ground === -Infinity ? Infinity : feet - ground, below));
  if (!(prevFeet === prevFeet)) return want;
  const lim = Math.abs(feet - prevFeet) + rate * Math.max(dt, 0);
  return want > prev ? Math.min(want, prev + lim) : Math.max(want, prev - lim);
}

/** The lifts of a pool's slots (the enemies), with the feet each was drawn at; a slot whose `born` is true starts over */
export class AirLifts {
  private lift = new Float32Array(0);
  private feet = new Float64Array(0);
  /** this frame's lift of slot i */
  step(i: number, born: boolean, feet: number, ground: number, below: number, dt: number): number {
    if (i >= this.lift.length) {
      const n = Math.max(i + 1, this.lift.length * 2, 64), l = new Float32Array(n), f = new Float64Array(n).fill(NaN);
      l.set(this.lift); f.set(this.feet);
      this.lift = l; this.feet = f;
    }
    const l = airLift(this.lift[i], born ? NaN : this.feet[i], feet, ground, below, dt);
    this.lift[i] = l; this.feet[i] = feet;
    return l;
  }
  /** slot i's lift as last drawn (0 when never drawn) */
  last(i: number): number { return i < this.lift.length ? this.lift[i] : 0; }
}

/** An enemy card's lift (the same rule as the player's): a body that falls or rises (`vy` ≠ 0), hovers, or still has a
 *  lift to ease asks the support under its feet and steps its slot; a walker on the ground asks nothing, draws today's
 *  anchoring (0) and its slot starts over from its feet. `born`: the slot was just (re)used. `support` and `reach` (the
 *  reach below the anchor times drawnRise) are read only when needed */
export function enemyLift(L: AirLifts, i: number, vy: number, hover: number, born: boolean, feet: number, support: () => number, reach: () => number, dt: number): number {
  if (vy !== 0 || hover > 0 || L.last(i) > 0) return L.step(i, born, feet, support(), reach(), dt);
  L.step(i, true, feet, feet, 0, dt);
  return 0;
}
