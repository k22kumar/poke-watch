// The 3D camera rig (task I2b): the game's chase camera (docs/CAMERA.md "The game's camera": CL's law, WORLDGEN3D
// Q15c, CL-Q4 to CL-Q9, as the owner amended it on 2026-11-28 after the camera review, docs/tasks/camera-review.md),
// for the three.js scene (?render=three). Pure maths: no GL, no DOM, never writes the sim, so it runs under Node
// (tests/rig3d.test.ts, scripts/rigstats.ts). The old renderer keeps render/camera.ts ChaseRig.
//
// One rule frames every body, from its own data: the anatomy table's height and eye (src/rules/anatomy.ts), its
// sprite's outline as drawn, and the numbers of the framing source (src/rules/framing.ts FRAMING.law; a Pokémon's own
// row of FRAMING.lawOf, when it has one, arrives as the frame's `law`). Nothing is tuned per Pokémon in code.
//
//   origin  O = the feet + the anatomical eye (src/rules/anatomy.ts), on the body's axis, pulled down under an overhang
//   hand    H = O + right × shoulder: the shoulder rule (render/framing.ts shoulderFor) at the law's distance, on the
//           ordinary outline (idle and walk frames): its right edge stands the keep-out's `side` left of the crosshair,
//           the offset at most law.shoulderMax × D. An attack, shoot or hurt frame that reaches further is not
//           reserved: it dissolves where it comes inside the keep-out (the orbit stays as today, CL-Q7)
//   arm     A = −forward × D cos e + up × D max(0, sin e − sin e0), D = followDistance (CL-Q8 as amended: law.share of
//           the far bound, more for a wide silhouette, never past the far bound), e the arm's elevation for the
//           player's pitch (camera.ts boomElevation: the orbit range and the overhead rise, as today), e0 its
//           elevation at the neutral pitch. For every view at or above the neutral pitch the lens is at the eye's
//           height (CL-Q4 as amended: aiming level does not lower it; no cap); looking down it rises by
//           D (sin e − sin e0), as CL-Q4 states; the floor min(0.60, eye) never lifts it (CL-Q5)
//   lens    H + A × the free share of the arm; the view = the player's yaw and pitch, nothing else
//
// Pull-in (CL-Q9, F96, owned here): the shoulder and the arm come in to what the world leaves free (RigProbe: a lens
// keeps FRAMING.lensClear from terrain, walls, decks, liquids and the map edge; props never stop it, they dissolve,
// owner 2026-11-18), chosen together so the lens stands as far from the eye as the world allows (task CT: the shoulder's
// hand needs only what the eye reaches; only the lens keeps the clearance), and ease back out over RIG3D.out s once
// there has been room for RIG3D.hold s. Coming in
// moves the lens toward the eye, so a camera that has to come all the way in ends at the sight origin: it never shows
// more than the eye sees (Q15c). The body fades by the lens's distance to it (RIG3D.fade*, CL-Q9's starting values).
//
// Grounded steps keep today's render-only stair smoothing (CHASE_CONFIG.step), applied to the composed lens last: every
// probe starts from the feet as the sim has them, and the offset never takes the lens into a solid's clearance or the
// origin under the feet (task CT); the eye and every sim query ride the feet 1:1 (CL-Q3). The lens is locked to the body: no lag, no follow-through (owner, 2026-11-28). Nothing depends on
// enemies, combat, speed or the direction the Pokémon moves in.
import { FRAMING, followDistance, type LawShape } from '../rules/framing';
import { CHASE_CONFIG, RETICLE_Y, boomElevation, lookPitchRange, smoothDamp, type ChaseSettings, type ViewSample } from './camera';
import { shoulderFor, type IdealArm, type Outline } from './framing';

/** the 3D rig's own numbers (the law's are FRAMING.law; the orbit, step and look band are CHASE_CONFIG's, as today) */
export const RIG3D = {
  /** after a pull-in, the arm eases back out over `out` s once there has been room for `hold` s; coming in, the lens
   *  travels at most `in` m/s along the arm and hops only when its own point is within the clearance of a solid
   *  (today's boomTime: a camera that came in all at once jumped over 1 m in a frame several times a minute) */
  hold: 0.25, out: 0.45, in: 15,
  /** held in or easing out, a lens within the clearance of a solid beside the arm goes on out to the first clear
   *  point: looked for every `outStep` m of arm, in at most `outSteps` tests (the last is the wanted point, which is clear) */
  outStep: 0.05, outSteps: 16,
  /** the shoulders tried when the arm is pulled in, as shares of what the eye reaches along the shoulder, the full one
   *  first (task CT; each try costs one arm probe, and only frames with the arm pulled in try more than one) */
  sideTries: [1, 0.75, 0.5, 0.25, 0] as readonly number[],
  /** the player's own Pokémon fades by the lens's distance to its body: from `fadeFrom` m, 75 % at `fadeMid` m, 95 %
   *  at the near plane (today's renderer thresholds; CL-Q9 names them starting values) */
  fadeFrom: 0.95, fadeMid: 0.45,
  /** the lowest the origin is pulled down to under an overhang (m over the feet) */
  minOrigin: 0.05,
  /** the near plane (m): FRAMING.lensClear, down to `nearFrac` × the eye's height for a low eye but never under
   *  `nearMin` (F96: a 0.30 m near plane under a 0.33 m lens clipped any ground 8 cm higher in front of it) */
  nearFrac: 0.5, nearMin: 0.1,
};

/** what the world leaves free for the lens (render/rigworld.ts builds it from the sim's world seam) */
export interface RigProbe {
  /** how far (m, at most `len`) a lens can go from (ox, oy, oz) along the unit (dx, dy, dz) and still keep the lens
   *  clearance from every solid except props. 0 when it cannot leave */
  free(ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, len: number): number;
  /** how far (m, at most `len`) the eye reaches from (ox, oy, oz) along the unit (dx, dy, dz) before a solid other than
   *  a prop, less a small margin; no lens clearance (the shoulder's hand, task CT). Absent: `free` stands in */
  reach?(ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, len: number): number;
  /** the first solid (props included) straight up from the point, within `len` m: its distance, or `len` */
  up(ox: number, oy: number, oz: number, len: number): number;
  /** would a lens at the point clip a solid (props excepted)? */
  near(x: number, y: number, z: number): boolean;
  /** the view the next near() tests are for: forward, right, up (unit) and the tangents of the half field of view */
  view?(fwd: readonly number[], right: readonly number[], up: readonly number[], tanV: number, tanH: number, near: number): void;
}

export interface Rig3DFrame {
  dt: number;
  /** the feet, interpolated, exactly where the body is drawn this frame */
  x: number; y: number; z: number;
  /** the sim's support flag over the span drawn (Player.pgrounded && grounded): the stair smoothing */
  grounded: boolean;
  /** the anatomy table's eye height over the feet and body height (m, rules/anatomy.ts anatomyOf, posture `stand`) */
  eye: number; height: number;
  /** the sprite's outline as drawn (render/framing.ts Outline): the shoulder rule, and a wide body's distance */
  outline: Outline;
  /** the law's shape for this body (rules/framing.ts lawFor: a Pokémon's own row); absent: FRAMING.law */
  law?: LawShape;
  /** look input this frame (rad; + yaw turns right, + pitch looks down) */
  lookYaw: number; lookPitch: number;
  /** the world; null composes the ideal arm (nothing in the way) */
  probe: RigProbe | null;
}

const D2R = Math.PI / 180;
const CFG = CHASE_CONFIG;
const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

/** the dissolve the player's own Pokémon is drawn with for a lens `gap` m from its body: today's renderer rule,
 *  transcribed (render/renderer.ts drawSprites): none from RIG3D.fadeFrom, rising to 75 %, then to 95 % at the near plane */
export function gapFade(gap: number): number {
  const F = RIG3D.fadeFrom, M = RIG3D.fadeMid;
  return gap >= M ? Math.min(0.75, Math.max(0, (F - gap) / (F - M))) : Math.min(0.95, 0.75 + ((M - gap) / 0.15) * 0.2);
}

/** the arm (lens − hand) for a back distance `D` at elevation `e` (rad), with the neutral elevation `e0`, yaw `yaw` */
export function armOf(D: number, e: number, e0: number, yaw: number): [number, number, number] {
  const c = D * Math.cos(e);
  return [-Math.sin(yaw) * c, D * (Math.sin(e) - Math.sin(e0)), -Math.cos(yaw) * c];
}

/** The law for a body `height` m tall (the anatomy table's) drawn with `outline`: the follow distance (`back`,
 *  rules/framing.ts followDistance, CL-Q8 as amended) and the shoulder rule at that distance on the ordinary outline.
 *  `L`: the law's shape (FRAMING.law, or a Pokémon's own row). One fixed figure per sprite: nothing in it depends on
 *  the pitch or on what the Pokémon is doing */
export function rigLaw(outline: Outline, height: number, L: LawShape = FRAMING.law): IdealArm {
  const o = { ...outline, combat: [] };
  return shoulderFor(o, followDistance(height, o.left, o.right, L), CFG.reticle, L.shoulderMax);
}

/** one share of an arm in use: comes in at once, back out after `hold` s of room over `out` s */
class Share {
  t = 1; private v = 0; private room = 0;
  /** `len`: the arm's full length (m); `blocked(k)`: may the share not stand at k (the arm: its lens would be within
   *  the clearance of a solid; the shoulder: its hand would be past what the eye reaches)? A hop stops at `hop` (at
   *  least `want`): the farthest share that is not blocked, when the caller knows it (task CT) */
  set(want: number, dt: number, snap: boolean, len: number, blocked: ((k: number) => boolean) | null, hop = want) {
    if (snap) { this.t = want; this.v = 0; this.room = 0; return; }
    if (want < this.t) {
      // coming in: at a capped speed along the arm, hopping only where the capped point is itself blocked
      const k = Math.max(want, this.t - (len > 1e-6 ? (RIG3D.in * dt) / len : 1));
      this.t = k > want && blocked && blocked(k) ? Math.max(want, Math.min(k, hop)) : k;
      this.v = 0; this.room = 0;
      return;
    }
    if (dt > 0) {
      this.room += dt;
      if (this.room >= RIG3D.hold) [this.t, this.v] = smoothDamp(this.t, want, this.v, RIG3D.out, dt);
    }
    // Held in, or on the way back out: the ray to `want` is free and `want` itself is clear, but a point short of it
    // can be within the clearance of a solid beside the arm (a rock's corner the lens passes; the body moved, or the
    // view turned, since the share was set). The lens does not rest there: it goes on out to the first clear point
    // (ROADMAP F130)
    if (blocked && this.t < want && blocked(this.t)) {
      const from = this.t, n = Math.min(RIG3D.outSteps, Math.max(1, Math.ceil(((want - from) * len) / RIG3D.outStep)));
      for (let i = 1; i <= n; i++) { this.t = from + ((want - from) * i) / n; if (!blocked(this.t)) break; }
      this.v = 0;
    }
  }
}

export class Rig3D {
  yaw = Math.PI;
  /** the player's own pitch offset about the neutral pitch (deg, + looks down) */
  userPitch = 0;
  fovOffset = 0;
  /** the body's feet as the rig follows them (the stair offset included) */
  px = 0; py = 0; pz = 0;
  /** the lens, a point on the view axis 20 m out, the vertical field of view and the axis' pitch below the horizon */
  eye: [number, number, number] = [0, 0, 0];
  target: [number, number, number] = [0, 0, 0];
  fov = 64 * D2R; viewPitch = FRAMING.neutralPitch * D2R;
  /** the origin O (the eye on the body's axis, after the overhang pull-down) */
  origin: [number, number, number] = [0, 0, 0];
  /** the law's distance and the shoulder for the body framed (eased when the squad tags another body in) */
  backWant = 3.5; shoulderWant = 1; eyeH = 0.9; bodyH = 1; cornerTop = 1;
  /** in use: the back distance and the shoulder (m) */
  boomUsed = 3.5; shoulderUsed = 1;
  /** the near plane for the body framed (RIG3D.nearFrac): the renderer projects with it */
  get near() { return clamp(RIG3D.nearFrac * this.eyeH, RIG3D.nearMin, FRAMING.lensClear); }
  /** the lens's distance to the body (m): the fade reads it */
  lensGap = 3.5;
  /** frames on which the arm or the shoulder was shorter than wanted (a diagnostic, scripts/rigstats.ts) */
  pulled = false;
  private side = new Share(); private back = new Share();
  private stepY = 0; private ly = 0; private lGround = false;
  /** the feet as the sim has them (no stair offset): every probe starts from here (task CT) */
  private fy = 0;
  private probe: RigProbe | null = null;
  private ready = false; private fresh = false; private sizeSet = false;
  private sizeV = [0, 0, 0, 0];

  /** the stair offset the sprite is drawn with: all of it up to step.sprite × the outline's top (as today) */
  get spriteStep() { const m = Math.min(CFG.step.max, CFG.step.sprite * this.cornerTop); return clamp(this.stepY, -m, m); }
  get stepOffset() { return this.stepY; }

  snapTo(x: number, y: number, z: number, yaw = this.yaw) {
    this.px = x; this.py = y; this.pz = z; this.fy = y; this.yaw = yaw; this.ready = true;
    this.stepY = 0; this.ly = y; this.lGround = false; this.fresh = true; this.sizeSet = false; this.sizeV = [0, 0, 0, 0];
  }

  resetLook() { this.userPitch = 0; }

  /** one drawn frame */
  update(f: Rig3DFrame, opt: ChaseSettings = { pitchRange: lookPitchRange(), fovOffset: this.fovOffset }) {
    if (!this.ready) this.snapTo(f.x, f.y, f.z);
    const dt = clamp(f.dt, 0, 0.25);
    this.yaw = wrap(this.yaw - f.lookYaw);
    this.fovOffset = clamp(opt.fovOffset, -10, 12);
    this.userPitch = clamp(this.userPitch + f.lookPitch / D2R, opt.pitchRange[0], opt.pitchRange[1]);
    // the grounded step (CHASE_CONFIG.step): followed at a capped rate on the ground, 1:1 in the air
    const S = CFG.step;
    if (dt > 0 && !this.fresh) {
      if (f.grounded && this.lGround) this.stepY -= f.y - this.ly;
      const m = S.rate * dt;
      this.stepY = clamp(Math.abs(this.stepY) <= m ? 0 : this.stepY - Math.sign(this.stepY) * m, -S.max, S.max);
    }
    this.ly = f.y; this.lGround = f.grounded;
    // the law for this body, eased over frame.settle when the body changes (a tag, an evolution)
    const sh = this.law(f), D = sh.back, V = this.sizeV, st = CFG.frame.settle;
    if (!this.sizeSet) { this.backWant = D; this.shoulderWant = sh.shoulder; this.eyeH = f.eye; this.bodyH = f.height; this.sizeSet = true; }
    else {
      [this.backWant, V[0]] = smoothDamp(this.backWant, D, V[0], st, dt); [this.shoulderWant, V[1]] = smoothDamp(this.shoulderWant, sh.shoulder, V[1], st, dt);
      [this.eyeH, V[2]] = smoothDamp(this.eyeH, f.eye, V[2], st, dt); [this.bodyH, V[3]] = smoothDamp(this.bodyH, f.height, V[3], st, dt);
    }
    this.cornerTop = sh.top;
    this.px = f.x; this.py = f.y + this.stepY; this.pz = f.z; this.fy = f.y;
    this.probe = f.probe;
    this.fov = clamp(CFG.fov + this.fovOffset, CFG.fovRange[0], CFG.fovRange[1]) * D2R;
    this.compose(dt);
    this.fresh = false;
  }

  /** turn the view between frames (dyaw > 0 turns right, dpitch > 0 looks down; rad); the lens is recomposed at once */
  look(dyaw: number, dpitch: number, range: [number, number] = lookPitchRange()) {
    this.yaw = wrap(this.yaw - dyaw);
    this.userPitch = clamp(this.userPitch + dpitch / D2R, range[0], range[1]);
    if (this.ready) this.compose(0);
  }

  private compose(dt: number) {
    const P = this.probe, sy = Math.sin(this.yaw), cy = Math.cos(this.yaw), rx = -cy, rz = sy;
    this.viewPitch = (CFG.aimPitch.neutral + this.userPitch) * D2R;
    if (P?.view) {
      // the near-plane test reads the view: a 16:9 frame with margin (the widest the HUD lays out)
      const sp = Math.sin(this.viewPitch), cp = Math.cos(this.viewPitch), tv = Math.tan(this.fov / 2);
      P.view([sy * cp, -sp, cy * cp], [rx, 0, rz], [sy * sp, cp, cy * sp], tv * 1.05, tv * 1.9, this.near);
    }
    // the origin: the eye on the axis, under any overhang (the sight origin's vertical pull-back, CL-Q3, as a lens).
    // Every probe starts from the feet as the sim has them: the stair offset is the lens's presentation, applied last
    // (task CT: an offset of up to step.max below the feet on a fast climb started the overhang probe inside the
    // ground, which pulled the origin down into it and the whole camera in after it)
    const fy = this.fy;
    let oy = this.eyeH;
    if (P) {
      const lift = Math.min(RIG3D.minOrigin, this.eyeH), room = P.up(this.px, fy + lift, this.pz, this.eyeH - lift + FRAMING.lensClear);
      oy = Math.max(lift, Math.min(this.eyeH, lift + room - FRAMING.lensClear));
    }
    const ox = this.px, oyw = fy + oy, oz = this.pz;
    const s = this.shoulderWant;
    const e = boomElevation(this.userPitch) * D2R, e0 = boomElevation(0) * D2R;
    const A = this.armFor(e, e0), L = Math.hypot(A[0], A[1], A[2]);
    const ax = L > 1e-6 ? A[0] / L : 0, ay = L > 1e-6 ? A[1] / L : 0, az = L > 1e-6 ? A[2] / L : 0;
    // The shoulder and the arm, together (task CT). The hand may stand anywhere the eye reaches along the shoulder (a
    // hand beside a rock is not a lens; only the lens keeps the clearance). Of the shoulders from there in to none, the
    // one that leaves the lens farthest from the eye is wanted: with the full shoulder first, so in the open nothing
    // changes. Coming in shoulder first and arm second, the shoulder sprang back out where a wall ended beside it and
    // the arm, now running along the wall, came all the way in (the top and the foot of stairs between walls)
    let sReach = 1, sWant = 1, bWant = L;
    if (P && s > 1e-6) {
      sReach = clamp((P.reach ? P.reach(ox, oyw, oz, rx, 0, rz, s) : P.free(ox, oyw, oz, rx, 0, rz, s)) / s, 0, 1);
      [sWant, bWant] = this.bestShoulder(P, ox, oyw, oz, rx, rz, s, sReach, ax, ay, az, L);
    } else if (P && L > 1e-6) bWant = P.free(ox, oyw, oz, ax, ay, az, L); // no shoulder: the arm from the origin
    this.side.set(sWant, dt, this.fresh, s, P ? (k) => k > sReach + 1e-6 : null, sReach);
    let hs = s * this.side.t, hx = ox + rx * hs, hz = oz + rz * hs;
    let bFree = P && L > 1e-6 ? (this.side.t === sWant ? bWant : P.free(hx, oyw, hz, ax, ay, az, L)) / L : 1;
    // A shoulder still on its way in (at RIG3D.in) whose arm is shorter than the wanted shoulder's would bring the
    // whole arm in, metres, for a hand a few tenths of a metre wide of its place: the shoulder takes the jump instead.
    // With no arm the lens is the hand, which then keeps the clearance as a lens does
    if (P && L > 1e-6 && this.side.t !== sWant && ((this.side.t > sWant && bFree * L < bWant - 1e-3) || (bFree <= 0 && P.near(hx, oyw, hz)))) {
      this.side.set(sWant, 0, true, s, null);
      hs = s * this.side.t; hx = ox + rx * hs; hz = oz + rz * hs;
      bFree = bWant / L;
    }
    this.back.set(clamp(bFree, 0, 1), dt, this.fresh, L, P ? (k) => P.near(hx + A[0] * k, oyw + A[1] * k, hz + A[2] * k) : null);
    const k = this.back.t;
    // the stair offset, as presentation: never into the clearance of a solid. The lens keeps what is clear of it, and
    // the offset (the sprite's too) is cut to that, so the smoothing never shows the inside of the ground
    let lx = hx + A[0] * k, ly = oyw + A[1] * k, lz = hz + A[2] * k;
    // nor does it take the eye under the feet (the lowest origin, RIG3D.minOrigin)
    this.stepY = Math.max(this.stepY, Math.min(0, Math.min(RIG3D.minOrigin, this.eyeH) - oy));
    if (P && this.stepY !== 0 && P.near(lx, ly + this.stepY, lz)) {
      let lo = 0, hi = 1;
      for (let i = 0; i < 4; i++) { const q = (lo + hi) / 2; if (P.near(lx, ly + this.stepY * q, lz)) hi = q; else lo = q; }
      this.stepY *= lo;
    }
    this.py = fy + this.stepY;
    this.origin = [ox, oyw + this.stepY, oz];
    this.eye = [lx, ly + this.stepY, lz];
    this.boomUsed = this.backWant * k; this.shoulderUsed = hs;
    this.pulled = k < 0.999 || this.side.t < 0.999;
    // the lens's distance to the body: to the nearest point of its axis, feet to top
    const gy = clamp(this.eye[1], this.py, this.py + this.bodyH);
    this.lensGap = Math.hypot(this.eye[0] - ox, this.eye[1] - gy, this.eye[2] - oz);
    this.viewPitch = (CFG.aimPitch.neutral + this.userPitch) * D2R;
    const vc = Math.cos(this.viewPitch), vs = Math.sin(this.viewPitch);
    this.target = [this.eye[0] + sy * vc * 20, this.eye[1] - vs * 20, this.eye[2] + cy * vc * 20];
  }

  /** The shoulder share wanted (task CT): of RIG3D.sideTries shares of `reach` (the share the eye reaches along the
   *  shoulder), the one whose lens, the arm (unit a, length L) pulled in to what is free from its hand, stands farthest
   *  from the origin; the larger share on a tie. A share whose arm is fully free ends the search. With no arm the lens
   *  is the hand, which must then keep the clearance itself (none is the fallback: the lens at the eye, CL's rule) */
  private bestShoulder(P: RigProbe, ox: number, oy: number, oz: number, rx: number, rz: number, s: number, reach: number, ax: number, ay: number, az: number, L: number): [number, number] {
    let best = 0, bestB = 0, bestD = -1;
    for (const f of RIG3D.sideTries) {
      const c = reach * f, hx = ox + rx * s * c, hz = oz + rz * s * c;
      const b = L > 1e-6 ? P.free(hx, oy, hz, ax, ay, az, L) : 0;
      if (b >= L - 1e-6) return [c, b];
      if (b <= 1e-6 && c > 0 && P.near(hx, oy, hz)) continue;
      const dx = hx + ax * b - ox, dy = ay * b, dz = hz + az * b - oz, d = Math.hypot(dx, dy, dz);
      if (d > bestD + 1e-3) { best = c; bestB = b; bestD = d; }
    }
    return [best, bestB];
  }

  /** the arm (lens − hand) for the elevation `e` and the neutral elevation `e0` (rad): armOf, never under the hand's
   *  height, so a view above the neutral pitch does not lower the lens (CL-Q4 as amended) */
  private armFor(e: number, e0: number): [number, number, number] {
    const A = armOf(this.backWant, e, e0, this.yaw);
    if (A[1] < 0) A[1] = 0;
    return A;
  }

  /** the law for the body framed (rigLaw) */
  private law(f: Rig3DFrame): IdealArm { return rigLaw(f.outline, f.height, f.law); }

  /** the view direction along the yaw (x, z) */
  forward(): [number, number] { return [Math.sin(this.yaw), Math.cos(this.yaw)]; }

  /** an immutable copy of the composed view, for a viewport of width × height (render/camera.ts ViewSample) */
  sample(width: number, height: number): ViewSample {
    const vc = Math.cos(this.viewPitch);
    return Object.freeze({
      eye: Object.freeze([this.eye[0], this.eye[1], this.eye[2]] as [number, number, number]),
      dir: Object.freeze([Math.sin(this.yaw) * vc, -Math.sin(this.viewPitch), Math.cos(this.yaw) * vc] as [number, number, number]),
      yaw: this.yaw, viewPitch: this.viewPitch, userPitch: this.userPitch, fov: this.fov,
      width, height, aspect: width / Math.max(1, height), reticleY: RETICLE_Y,
    });
  }
}
