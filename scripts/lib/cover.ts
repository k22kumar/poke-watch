// How much of the crosshair's ring a drawn body covers (task CC): the pictures themselves, seen through the real rig. It does not read
// the body profile the camera decides from (render/clearview.ts), so it can judge it. Used by scripts/camcover.ts and
// tests/clearview.test.ts.
import { spriteOutline, spriteAlpha } from './silhouette';
import { TEXELS_PER_METRE, attackTimes, hitTime, type AnimState, type Clip, type FrameRect } from '../../src/assets/art';
import { overlayReach } from '../../src/assets/measure';
import { RING, type Motion } from '../../src/render/clearview';
import { cardPoint, type Outline } from '../../src/render/framing';
import { Rig3D } from '../../src/render/rig3d';
import { anatomyOf } from '../../src/rules/anatomy';
import type { CameraValues } from '../../src/rules/camera';
import { SPECIES_BY_ID } from '../../src/rules/species';

const D2R = Math.PI / 180;
/** a body as the page draws it: its outline, height and eye (m), its clips and their opacity, and the metres of a texel */
export interface CoverBody { name: string; outline: Outline; height: number; eye: number; clips: Record<AnimState, Clip>; alpha: (x: number, y: number) => number; k: number }
export function pokemonBody(id: string): CoverBody {
  const o = spriteOutline(id)!, an = anatomyOf(SPECIES_BY_ID[id], undefined);
  return { name: id, outline: o.outline, height: an.height, eye: an.eye.up, clips: o.clips, alpha: spriteAlpha(id)!, k: o.scale / TEXELS_PER_METRE };
}
export const CLIP: Record<Motion, AnimState> = { stand: 'idle', move: 'walk', attack: 'attack', shoot: 'shoot', charge: 'charge', hurt: 'hurt' };

/** the camera at rest behind a body on open ground, the view turned `pitch` degrees down from its starting angle */
export function restRig(b: Pick<CoverBody, 'outline' | 'height' | 'eye'>, x: CameraValues, pitch = 0): Rig3D {
  const rig = new Rig3D();
  rig.x = x; rig.snapTo(0, 0, 0, 0); rig.look(0, pitch * D2R);
  rig.update({ dt: 1 / 60, x: 0, y: 0, z: 0, grounded: true, eye: b.eye, height: b.height, outline: b.outline, lookYaw: 0, lookPitch: 0, probe: null, support: 0 });
  return rig;
}

/** the points of the ring's inside that are looked at, in ring radii: none on its middle lines, so neither side counts for more */
const SPOTS: [number, number][] = [];
for (let i = -4.5; i <= 4.5; i++) for (let j = -4.5; j <= 4.5; j++) if (Math.hypot(i, j) <= 5) SPOTS.push([i / 5, j / 5]);
/** the view: where the lens is and how it looks (rad) */
export interface View { eye: readonly number[]; yaw: number; viewPitch: number }
/** The share of the ring that the frame `f` covers, its card lifted `up` m, at the feet (0, 0, 0). `filled`: a gap under a part of the body
 *  counts as body, as the body profile takes it */
export function ringCover(b: CoverBody, f: FrameRect, up: number, v: View, filled = false): number {
  const a = cardPoint(v, [0, 0, 0], 0, 0, up), t = cardPoint(v, [0, 0, 0], 0, 1, up), u = [t[0] - a[0], t[1] - a[1], t[2] - a[2]], tall = Math.hypot(u[0], u[1], u[2]);
  const sy = Math.sin(v.yaw), cy = Math.cos(v.yaw), sp = Math.sin(v.viewPitch), cp = Math.cos(v.viewPitch), R = [-cy, 0, sy], F = [sy * cp, -sp, cy * cp], U = [sy * sp, cp, cy * sp];
  const n = [R[1] * u[2] - R[2] * u[1], R[2] * u[0] - R[0] * u[2], R[0] * u[1] - R[1] * u[0]], dot = (p: readonly number[], q: readonly number[]) => p[0] * q[0] + p[1] * q[1] + p[2] * q[2];
  const r = Math.tan(RING * D2R), to = [a[0] - v.eye[0], a[1] - v.eye[1], a[2] - v.eye[2]];
  let on = 0;
  for (const [i, j] of SPOTS) {
    const d = [0, 1, 2].map((q) => F[q] + R[q] * i * r + U[q] * j * r), s = dot(to, n) / dot(d, n), p = [0, 1, 2].map((q) => d[q] * s - to[q]);
    const x = Math.floor(f.ax + dot(p, R) / b.k), y = Math.floor(f.ay - dot(p, u) / (tall * tall) / b.k);
    if (s <= 0 || x < 0 || y < 0 || x >= f.w || y >= f.h) continue;
    let q = y;
    while (filled && q > 0 && b.alpha(f.x + x, f.y + q) < 128) q--;
    if (b.alpha(f.x + x, f.y + q) >= 128) on++;
  }
  return on / SPOTS.length;
}

/** is the crosshair covered? Over half of its ring is behind the body */
export const COVERED = 0.5 + 1e-9;
/** how long (s) and for what share of its time a motion covers the crosshair, seen from one side. With `wind`, an attack as the
 *  game shows it: that many seconds to its hit, then the rest at the page's speed. `part`: how much of the ring must be behind the body;
 *  `filled`: as in ringCover */
export function covered(b: CoverBody, m: Motion, side: number, v: View, wind?: number, { part = COVERED, filled = false } = {}): { secs: number; of: number; share: number } {
  const c = b.clips[CLIP[m]], row = c.frames[side] ?? c.frames[0], up = overlayReach(c).y, T = attackTimes(c), hit = Math.min(hitTime(c), c.durations.reduce((p, q) => p + q, 0));
  let secs = 0, of = 0, t = 0;
  c.durations.forEach((d, i) => {
    const before = Math.max(0, Math.min(d, hit - t)), shown = wind === undefined ? d : (hit > 0 ? (before / hit) * wind : 0) + (d - before) / T.speed;
    if (ringCover(b, row[Math.min(i, row.length - 1)], up, v, filled) > part) secs += shown;
    of += shown; t += d;
  });
  return { secs, of, share: secs / Math.max(1e-9, of) };
}
