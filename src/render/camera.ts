// The third-person camera's shared definitions (docs/CAMERA.md, docs/THIRD_PERSON.md): the configuration the game's 3D
// rig reads (render/rig3d.ts, CL's law), the view sample every tick of a frame aims with (render/hostframe.ts), the aim
// point under the crosshair, the off-frame cue for the player's own Pokémon and the bearing the objective arrow uses.
// Pure maths (no GL, no DOM, never touches the sim). The fixed north-up views and the tile game's chase rig went at
// X1b-2 (D4, D52).
import { FRAMING } from '../rules/framing';

/** the camera a saved copy of the settings names (ui/settings.ts): third person, the only camera since the cutover (D4) */
export const CAMERA_DEFAULT = 'chase';

/** The rig's configuration. The framing-law inputs come from the single framing source (src/rules/framing.ts FRAMING,
 *  WORLDGEN3D Q7c), unchanged; the rest is the rig's own */
export const CHASE_CONFIG = {
  /** framing from the sprite as it is drawn (render/framing.ts; the outline is measured from the art, assets/measure.ts):
   *  back distance = `boom` × (the body's drawn height / `ref`) ^ `exp`, inside [`min`, `max`]: one law for every sprite.
   *  The drawn height is the outline's top plus what it draws below its anchor (a PMD anchor is the middle of the
   *  footprint; the picture reaches a fifth of its height below it at the median, three quarters for a few). With the top
   *  pinned `reticle.below` under the crosshair line and exp 1, every body's lowest drawn point lands at about the same
   *  height in the frame (0.88 to 0.94 of it): over the HUD's move bar in a 1080p window, at most 2 % of the frame under
   *  it at 720p (scripts/camframe.ts "HUD"). `settle`: smoothing (s) when the squad tags a Pokémon with another outline
   *  (an evolution or any size change counts: the outline changes). `max` 14 (F3, docs/archive/size-extremes-plan.md; was 9):
   *  the law itself sets every partner's distance under it, the largest giant (Eternatus, capture-only) wanting 13.75 m,
   *  so no partner is held short of its framing */
  frame: { ...FRAMING.frame },
  /** the keep-out around the crosshair (degrees, render/framing.ts): the player's own Pokémon lies left of `side` or
   *  below `below`. The outline's top-right corner is put on the keep-out's lower-left corner: `below` is how far the arm
   *  sits over the view axis, `side` sets the shoulder offset. `reach`: the most the fixed combat allowance may move that
   *  corner (attack, shoot, charge and hurt frames that reach past the body's outline; framing.ts reserveCorner) */
  reticle: { ...FRAMING.reticle },
  /** the shoulder offset is at most this share of the back distance (a body too long for it sideways is listed by
   *  scripts/camframe.ts; its side rows fall to the fade) */
  shoulderMax: FRAMING.shoulderMax,
  /** the vertical field of view (deg) before the player's offset (Settings: Field of view), and the reachable range */
  fov: 64,
  fovRange: [40, 85] as [number, number],
  /** the player owns the view direction (Phase 4A / R3, docs/THIRD_PERSON_IMPLEMENTATION.md §16, §19): the view axis (the
   *  crosshair ray) is `neutral` + the player's pitch, inside `up` degrees above and `down` below the horizon. The arm's
   *  elevation follows the pitch (boomElevation: view pitch + `reticle.below`, inside `elevation`); past the elevation
   *  cap it rises with the view (owner decision C, the 40° start approved 2026-11-17); under a deck CHASE_CONFIG.deck
   *  caps it. `tiltMax`: the most the subject tilt may add (chaseTilt, F3): a partner whose neutral crosshair would meet
   *  flat ground past `aim.max` is framed with just enough extra pitch to bring it back to `aim.max`; every other partner
   *  gets none */
  aimPitch: { neutral: FRAMING.neutralPitch, up: 89, down: 89, tiltMax: 10 },
  /** R3 (§19, audit F9): billboards seen from steeper than the stretch can square (acos(1 / 1.6) = 51.3°, the shaders'
   *  stretch cap) lean back by the excess, top away from a lens above them (toward one below), so from overhead a sprite
   *  keeps the height it has at 51.3° instead of flattening into a sliver. Below 51.3° nothing changes. False: upright */
  lean: true,
  /** R3 (decision B): the edge cue for the player's own Pokémon once it has left the frame (looking up).
   *  `fade`: how far past the frame edge (fraction of the half-screen) the cue takes to reach full opacity */
  cue: { fade: 0.15 },
  /** the arm's elevation is kept inside this (deg) below the overhead rise: the orbit range */
  elevation: [...FRAMING.elevation] as [number, number],
  /** grounded steps: the sim moves a supported body up or down a tile edge (0.25 and 0.5 m are the common ones, up to
   *  rules.player.stepHeight) in one tick. While the body is on the ground (the sim's own flag over
   *  the span drawn; a synthetic frame without it: within `ground` m of the support under it at both ends of a rig tick),
   *  the rig's height follows it at no more than `rate` m/s and never more than `max` m behind (a rate-limited stair
   *  smoothing, both ways): a ramp or stairs climbed slower than `rate` is followed exactly, a 0.5 m step is taken up in
   *  0.125 s instead of in one tick. The renderer draws the Pokémon's sprite with the same offset (Rig3D.spriteStep),
   *  so the Pokémon does not move in the frame either, up to `sprite` × the outline's top: the offset puts the drawn
   *  feet under the tile just climbed, and all of a 0.5 m step hid more than half of 12 of the 68 sprites on its first
   *  frame (0.43 m of a body 0.5 to 0.8 m tall). At 0.35 that happens to one (Diglett), 48 sprites still take a 0.5 m
   *  step whole, and the 20 smallest move against the lens on its first frame instead (11 of them by over 0.1 m).
   *  In the air the rig follows the body 1:1 */
  step: { rate: 4, max: 0.6, ground: 0.05, sprite: 0.35 },
  /** P1: the lens, and every point of the arm, stays `clear` m from terrain, bare walls and deck undersides (the near
   *  plane is 0.3 m): over a floor, under a slab, and beside rock or a wall along x and z */
  lens: { clear: FRAMING.lensClear },
  /** under a deck the lens stays `clearance` m under the slab (the framing source's value, as `lens.clear`; the 3D rig
   *  reads its own copy through its probe: render/rigworld.ts) */
  deck: { clearance: FRAMING.deckClearance },
  /** the planar aim point is kept this far from the Pokémon (m) */
  aim: { min: 4, max: 26 },
};
/** where the aim crosshair sits on screen, as a fraction of height from the top (0.5 = the view axis) */
export const RETICLE_Y = 0.5;

/** One immutable sample of the third-person view (docs/THIRD_PERSON.md, "View-state contract"): everything that places
 *  the crosshair ray, taken together at one instant. The host takes one per frame, after the frame's look input and
 *  before the frame's sim ticks, and every tick of that frame aims with it (render/hostframe.ts). Position, direction,
 *  projection and viewport always belong to the same rig state; nothing in it is a live reference into the rig. */
export interface ViewSample {
  /** lens position (m) */
  readonly eye: readonly [number, number, number];
  /** unit view axis (the screen centre) */
  readonly dir: readonly [number, number, number];
  /** view yaw (rad; the view direction is (sin yaw, cos yaw)) and the axis' pitch below the horizon (rad) */
  readonly yaw: number; readonly viewPitch: number;
  /** the player's own pitch offset (deg) the sample includes */
  readonly userPitch: number;
  /** vertical field of view (rad) */
  readonly fov: number;
  /** viewport (CSS px) and its aspect, and where the crosshair sits (fraction of height from the top) */
  readonly width: number; readonly height: number; readonly aspect: number; readonly reticleY: number;
  /** task TW3: 0 when the experiment camera draws: its lens passes no solid a shot meets, so the aim passes none either
   *  (sim/types.ts AimRay.lensPass). Absent: today's camera */
  readonly lensPass?: 0;
}
/** what chaseAim reads: a ViewSample, or the rig itself (its public fields are its composed view) */
export interface AimView { readonly eye: readonly [number, number, number]; readonly yaw: number; readonly viewPitch: number; readonly fov: number }

export interface ChaseSettings {
  /** the band the player's pitch offset is clamped to (deg, + looks down): lookPitchRange() */
  pitchRange: [number, number];
  /** FOV offset the player chose (deg), -10..+12 */
  fovOffset: number;
}

const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);
/** critically damped easing towards a target (no overshoot, no jump at the start, continuous velocity whatever the frame
 *  rate); returns [value, velocity]. `maxSpeed` caps the speed (units/s). */
export function smoothDamp(cur: number, target: number, vel: number, smoothTime: number, dt: number, maxSpeed = Infinity): [number, number] {
  if (dt <= 0) return [cur, vel];
  const om = 2 / Math.max(1e-3, smoothTime), x = om * dt, e = 1 / (1 + x + 0.48 * x * x + 0.235 * x * x * x);
  const maxCh = maxSpeed * smoothTime;
  const ch = clamp(cur - target, -maxCh, maxCh), t = cur - ch, tmp = (vel + om * ch) * dt;
  let out = t + (ch + tmp) * e, v = (vel - om * tmp) * e;
  // never past the target
  if ((target - cur > 0) === (out > target)) { out = target; v = 0; }
  return [out, v];
}
const CFG = CHASE_CONFIG;

/** the band (deg, + looks down) the player's pitch offset `userPitch` is clamped to: the absolute view limits
 *  (CHASE_CONFIG.aimPitch up / down about the horizon) expressed around the neutral pitch */
export function lookPitchRange(): [number, number] {
  const A = CFG.aimPitch;
  return [-A.up - A.neutral, A.down - A.neutral];
}
/** The arm's elevation (deg, before a deck) for the player's pitch offset `up`: the view pitch + reticle.below, inside
 *  CHASE_CONFIG.elevation, and never below the view pitch (R3, owner decisions C and E). Up to the elevation cap the arm
 *  sits `reticle.below` over the view axis (the composition's vertical term); past it the lens rises with the view
 *  (elevation = view pitch): the crosshair ray then passes the pivot's vertical line at the pivot, so its ground point
 *  stays ahead of the feet and moves toward them as the view goes down, and the lens never swings faster than the look.
 *  `overhead` scales the rise, 0..1 (0: the elevation without it). Continuous in `up`. */
export function boomElevation(up: number, overhead = 1): number {
  const E = CFG.elevation, A = CFG.aimPitch, p = A.neutral + up, e = clamp(p + CFG.reticle.below, E[0], E[1]);
  return p <= e ? e : e + (p - e) * overhead;
}

/** The aim point for the camera: where the crosshair ray meets the terrain, at least `min` and at most `max` metres
 *  from the Pokémon. Shots converge on the crosshair like they do in a third-person shooter: the lens sits on a
 *  shoulder, so the point is offset sideways by the lens' own offset (eased in over the first 16 m so a close
 *  target does not swing the shot). With no shoulder the point lies in the vertical plane of the camera yaw. */
export function chaseAim(rig: AimView, px: number, pz: number, aspect: number, ground: (x: number, z: number) => number, min = CFG.aim.min, max = CFG.aim.max): [number, number] {
  void aspect;
  const sy = Math.sin(rig.yaw), cy = Math.cos(rig.yaw);
  // the crosshair ray is above the view axis by (0.5 - RETICLE_Y) of the half-height
  const ty = Math.tan(rig.fov / 2) * (0.5 - RETICLE_Y) * 2;
  const ang = rig.viewPitch - Math.atan(ty); // ray pitch below the horizon
  const dxz = Math.cos(ang), dy = -Math.sin(ang);
  const e = rig.eye;
  // the eye relative to the Pokémon, along the yaw (negative = behind it) and across it (+ = right)
  const back = (e[0] - px) * sy + (e[2] - pz) * cy, lat = (e[0] - px) * -cy + (e[2] - pz) * sy;
  let along = max;
  if (dy < 0) {
    for (let s = 0.5; s < 120; s += 0.5) {
      const x = e[0] + sy * dxz * s, z = e[2] + cy * dxz * s, y = e[1] + dy * s;
      if (y <= ground(x, z)) { along = back + dxz * s; break; }
    }
  }
  along = clamp(along, min, max);
  const side = lat * Math.min(1, along / 16);
  return [px + sy * along - cy * side, pz + cy * along + sy * side];
}

/** where the player's own Pokémon is while the view has left it (R3, owner decision B): the direction from the screen
 *  centre toward it (screen axes: x right, y down, unit length) and an opacity that rises from 0 at the frame edge to 1
 *  `CHASE_CONFIG.cue.fade` of the half-screen past it. Null while any of `pts` (feet, chest, head) is on screen */
export interface OffFrameCue { readonly dx: number; readonly dy: number; readonly alpha: number }
export function offFrameCue(v: ViewSample, pts: readonly (readonly [number, number, number])[]): OffFrameCue | null {
  const sy = Math.sin(v.yaw), cy = Math.cos(v.yaw), sp = Math.sin(v.viewPitch), cp = Math.cos(v.viewPitch);
  // the view basis of mat4.viewYawPitch: forward, right from the yaw (no roll), up = back × right
  const f = [sy * cp, -sp, cy * cp], r = [-cy, 0, sy], u = [sy * sp, cp, cy * sp];
  const tv = Math.tan(v.fov / 2), th = tv * v.aspect;
  let inside = -Infinity, front = false;
  for (const q of pts) {
    const d0 = q[0] - v.eye[0], d1 = q[1] - v.eye[1], d2 = q[2] - v.eye[2];
    const z = d0 * f[0] + d1 * f[1] + d2 * f[2];
    if (z <= 0.3) continue; // at or behind the near plane: not on screen
    front = true;
    const x = (d0 * r[0] + d2 * r[2]) / (z * th), y = (d0 * u[0] + d1 * u[1] + d2 * u[2]) / (z * tv);
    inside = Math.max(inside, Math.min(1 - Math.abs(x), 1 - Math.abs(y)));
  }
  if (inside > 0) return null;
  // the direction toward the middle point, in normalised screen units (independent of its depth, so also behind the lens)
  const q = pts[Math.floor(pts.length / 2)], d0 = q[0] - v.eye[0], d1 = q[1] - v.eye[1], d2 = q[2] - v.eye[2];
  const x = (d0 * r[0] + d2 * r[2]) / th, y = -(d0 * u[0] + d1 * u[1] + d2 * u[2]) / tv, L = Math.hypot(x, y);
  if (L < 1e-9) return null;
  return { dx: x / L, dy: y / L, alpha: front ? clamp(-inside / CFG.cue.fade, 0, 1) : 1 };
}


/** where (x, z) lies as seen from the Pokémon: the angle from straight ahead (+ = to the right, ±π = behind) and the distance (m) */
export function bearingOf(yaw: number, px: number, pz: number, x: number, z: number): [number, number] {
  const dx = x - px, dz = z - pz, sy = Math.sin(yaw), cy = Math.cos(yaw);
  return [Math.atan2(dx * -cy + dz * sy, dx * sy + dz * cy), Math.hypot(dx, dz)];
}
