// The clear crosshair (task CC, ROADMAP D78; docs/CAMERA.md "The clear crosshair"): how far the camera rises so that a
// character which stands or moves does not cover the crosshair, and when the whole Pokémon fades instead. An experiment: both
// switches are off as shipped (rules/camera.ts CAMERA.clear). Pure maths: no GL, no DOM, no sim.
//
// It knows a character only by its body profile: metres and seconds, as seen from the follow camera. Whoever draws the character
// measures the profile (a sprite: render/framing.ts spriteProfile). Nothing here knows how it is drawn, what it is called or
// which attack it uses.
import type { CameraValues } from '../rules/camera';

/** what a character can be seen doing */
export type Motion = 'stand' | 'move' | 'attack' | 'shoot' | 'charge' | 'hurt';
export const MOTIONS: readonly Motion[] = ['stand', 'move', 'attack', 'shoot', 'charge', 'hurt'];
/** the sides a character is seen from, each an eighth of a turn on: 0 it faces the camera, 2 and 6 it stands sideways (strafing), 4 from
 *  behind. A character that attacks turns to the aim, so it is seen from behind */
export const SIDES: readonly number[] = [0, 1, 2, 3, 4, 5, 6, 7];
export const BEHIND = 4;
/** the three views from behind: straight, and an eighth of a turn to each side */
export const FROM_BEHIND: readonly number[] = [3, 4, 5];

/** where the follow camera stands: `back` m behind the body's axis, `up` m over its feet */
export interface FollowView { readonly back: number; readonly up: number }
/** How high the middle of the body reaches over a stretch of time, as seen from the follow camera and read at the body's axis:
 *  `heights`, m over the feet, rising; `under[i]`, the share of the time the middle stays at `heights[i]` or lower */
export interface Reach { readonly heights: readonly number[]; readonly under: readonly number[] }
/** A motion: whether it loops, and its parts in time, each with its length (s) and its reach from every side. A loop has one part;
 *  an attack has two, up to its hit and after it, because the game plays the two at different speeds */
export interface MotionProfile { readonly loops: boolean; readonly parts: readonly { readonly seconds: number; readonly sides: readonly Reach[] }[] }
/** The body profile: what each motion looks like from a follow camera at `from` */
export interface BodyProfile { motion(m: Motion, from: FollowView): MotionProfile }

/** the share of the time the middle of the body reaches the height `y` or over */
export function shareOver(r: Reach, y: number): number {
  let under = 0;
  for (let i = 0; i < r.heights.length && r.heights[i] < y; i++) under = r.under[i];
  return 1 - under;
}
/** the radius (degrees) of the crosshair's plain ring as it is drawn (ui/reticle.ts) at the camera's own field of view */
export const RING = 0.81;
/** how high over the feet the crosshair's line passes the body's axis, for a view `pitch` rad below the horizon */
export const crosshairAt = (v: FollowView, pitch: number): number => v.up - v.back * Math.tan(pitch);

/** the largest share of a motion's time, over the `sides`, that the body covers the crosshair */
export function coverOfMotion(P: BodyProfile, m: Motion, v: FollowView, pitch: number, sides: readonly number[]): number {
  const M = P.motion(m, v), y = crosshairAt(v, pitch), all = M.parts.reduce((s, p) => s + p.seconds, 0);
  return Math.max(...sides.map((s) => M.parts.reduce((c, p) => c + shareOver(p.sides[s], y) * p.seconds, 0) / Math.max(1e-9, all)));
}
/** the share of the time an attack's pose is shown that it covers the crosshair: shown for `wind` s up to its hit, then `rest` s */
export function coverOfAttack(P: BodyProfile, m: Motion, v: FollowView, pitch: number, wind: number, rest: number): number {
  const [a, b = a] = P.motion(m, v).parts, y = crosshairAt(v, pitch);
  return (shareOver(a.sides[BEHIND], y) * wind + shareOver(b.sides[BEHIND], y) * rest) / Math.max(1e-9, wind + rest);
}

const D2R = Math.PI / 180;
type Rows = CameraValues['clear'];
/** the motions the camera rises for: the ones that last */
const LASTING: readonly Motion[] = ['stand', 'move'];
/** the rise is found to this many halvings of `most` (under 0.01 mm) */
const HALVINGS = 16;
/** Switch A, for a lens whose place is `at`. A body covers the crosshair while over half of the ring is behind it. Where standing or moving does that for over `share` of its time, from the counted sides, the lens rises: the least (m,
 *  at most `most`) that leaves the whole ring clear for the rest of the time. Any other body keeps today's lens.
 *  `past`: the motions that still cover the crosshair at the limit */
export function clearRise(P: BodyProfile, at: FollowView, pitch: number, C: Rows): { rise: number; past: readonly Motion[] } {
  const sides = C.every ? SIDES : FROM_BEHIND, most = Math.max(0, C.most);
  const over = (rise: number, under = 0) => LASTING.filter((m) => coverOfMotion(P, m, { back: at.back, up: at.up + rise }, pitch + under, sides) > C.share);
  if (!over(0).length) return { rise: 0, past: [] };
  const clear = (rise: number) => !over(rise, RING * D2R).length;
  if (!clear(most)) return { rise: most, past: over(most) };
  let lo = 0, hi = most;
  for (let i = 0; i < HALVINGS; i++) { const q = (lo + hi) / 2; if (clear(q)) hi = q; else lo = q; }
  return { rise: hi, past: [] };
}

/** Switch B: the whole Pokémon's fade during quick attacks. Decided once, when an attack's pose starts, from what is known then; it
 *  never follows the pose's pictures */
export class AttackFade {
  /** how long the fade still holds (s) */
  left = 0;
  /** An attack's pose starts: it is `shown` for that many seconds, covers the crosshair for the share `cover` of them, and the attack
   *  comes again after `every` s while its button is held. It fades where it covers enough, and comes again before the fade would end */
  start(cover: number, shown: number, every: number, C: Rows): void {
    if (cover > C.pose && every <= shown + C.hold) this.left = Math.max(this.left, shown + C.hold);
  }
  /** one frame on: does the fade hold? */
  step(dt: number, C: Rows): boolean {
    const on = C.attacks && this.left > 0;
    this.left = Math.max(0, this.left - dt);
    return on;
  }
}
