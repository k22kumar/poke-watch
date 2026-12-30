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
// Task CE (docs/RENDER3D.md "Enclosed places"): the lens moves as one point (LensShare), coming in at RIG3D.in m/s and
// hopping only where that point is blocked or hidden from the eye (RigProbe.sees), to the nearest good point; it looks
// RIG3D.ahead s along the view's turn and the body's move and starts coming in before a corner cuts the arm.
//
// Grounded steps keep today's render-only stair smoothing (CHASE_CONFIG.step), applied to the composed lens last: every
// probe starts from the feet as the sim has them, and the offset never takes the lens into a solid's clearance or the
// origin under the feet (task CT); the eye and every sim query ride the feet 1:1 (CL-Q3). The lens is locked to the body: no lag, no follow-through (owner, 2026-11-28). Nothing depends on
// enemies, combat, speed or the direction the Pokémon moves in.
import { smoothLift } from './airfeet';
import { FRAMING, cameraDistance, followDistance, type Framing, type LawShape } from '../rules/framing';
import { CHASE_CONFIG, RETICLE_Y, boomElevation, lookPitchRange, smoothDamp, type ChaseSettings, type ViewSample } from './camera';
import { crownAt, LEAN_FROM, seenSize, shoulderFor, type IdealArm, type KeepOut, type Outline, type CrosshairZone } from './framing';
import { CAMX, HEIGHT_MAX, type CamX } from '../rules/camx';

/** the 3D rig's own numbers (the law's are FRAMING.law; the orbit, step and look band are CHASE_CONFIG's, as today) */
export const RIG3D = {
  /** after a pull-in, the arm eases back out over `out` s once there has been room for `hold` s; coming in, the lens
   *  travels at most `in` m/s and hops only when its own point is within the clearance of a solid or hidden from the eye
   *  (today's boomTime: a camera that came in all at once jumped over 1 m in a frame several times a minute; task CE) */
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
  /** task CE: the lens looks this far ahead (s) along the view's turn and the body's move, and starts
   *  coming in (at `in` m/s) where the arm will be cut there, so a turn into a wall or a run past a corner brings it in
   *  smoothly instead of by a hop. 0 turns the look ahead off. The turn and the move are each measured over the last
   *  frames, smoothed with the time constant `aheadSmooth` (s) */
  ahead: 0.08, aheadSmooth: 0.05,
  /** the most the look ahead turns the arm (rad): a flick's whole turn, looked ahead at once, would aim the arm into
   *  whatever stands far round and bring the lens in for a turn that ends before it (task CE) */
  aheadTurn: 0.3,
  /** 1: the look ahead follows the body's move up and down in the air too (a jump, a fall); 0: on the ground only */
  aheadAir: 1,
  /** the look ahead runs only for a turn of at least `aheadMinTurn` rad or a move of at least `aheadMinMove` m over
   *  `ahead` s; a feet speed over `snapSpeed` m/s is a respawn or a snap, not a move, and is not looked ahead along */
  aheadMinTurn: 0.02, aheadMinMove: 0.05, snapSpeed: 40,
  /** an arm whose lens the eye does not see is cut back to the last point it sees, found in this many halvings (task CE) */
  seeSteps: 6,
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
  /** does the eye at (ox, oy, oz) see the point (x, y, z): no solid but props between them (task CE: a lens a solid hides
   *  from the eye stands behind it)? Absent: every point is seen (a probe that models no line of sight) */
  sees?(ox: number, oy: number, oz: number, x: number, y: number, z: number): boolean;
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
  /** the body's footprint radius (m): the experiment camera's sample points on its front (TW3); absent: a third of its
   *  height */
  radius?: number;
  /** the height (m) of what is under the feet; absent: the fitted view does not follow the card's rise in the air */
  support?: number;
  /** the body's fall (CAMX.fall; absent: no landing or fall ahead): its upward speed (m/s), the gravity (m/s²) and the
   *  support under a point (-Infinity: none) */
  fall?: { vy: number; gravity: number; under: (x: number, y: number, z: number) => number };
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
export function rigLaw(outline: Outline, height: number, L: LawShape = FRAMING.law, F: Framing = FRAMING, R: typeof CFG.reticle = CFG.reticle): IdealArm {
  const o = { ...outline, combat: [] };
  return shoulderFor(o, followDistance(height, o.left, o.right, L, F), R, L.shoulderMax);
}

/** the reference body's seen size (m): Charmander's (render/framing.ts seenSize): where the fitted view starts to come
 *  closer to a big body, and what its see-through distances are for */
export const REFERENCE_SIZE = 1.038;
/** CAMX.fall: the keep-in-view rise eases up over about this long (s) instead of moving at the obstacle dial's full speed */
const KEEP_RISE = 0.1;
/** CAMX.fall: the fall ahead reads the arm every SAMPLE s, and for LANDED s after landing */
const SAMPLE = 0.05, LANDED = 0.25;
/** CAMX.fall: the lens holds its place through a cut of the arm of at most this many samples, where it stands clear of every
 *  solid all the way, with this much (m) to spare below it when it decides */
const HELD = 2, HOLD_SPARE = 0.1;
/** CAMX.fall: how fast the lens is raised over the head once the body has landed (m/s) */
const LANDED_RISE = 4;
/** CAMX.fall: how high over the feet (m) a solid ahead is a wall that stops the body: over the tallest step it walks up */
const WALL_AT = 0.7;
/** CAMX.fall: the head stays this far over the picture's lower edge (rad) */
const HEAD_IN = 6 * Math.PI / 180;
/** TW3: the steepest the vertical gap (CAMX.frame.lower) swings the arm (rad): short of straight overhead */
const LOWER_TOP = 85 * D2R;

/** what moved the lens on a compose (Rig3D.moves, a diagnostic: scripts/lib/tightcases.ts names the cause of each
 *  abrupt move by it; task CE). Never read by the rig itself */
export const RIG_MOVE = {
  /** the lens came in at its capped speed */ glide: 1,
  /** the lens hopped: its capped point was blocked or hidden from the eye, so it went to the nearest good point on the
   *  way to the wanted one */ hop: 2,
  /** held in or easing out, the lens was blocked or hidden and went on out to the first good point (F130) */ out: 4,
  /** the look ahead asked for less than the wanted lens (the lens comes in early) */ ahead: 8,
  /** the look ahead's step was blocked here, so the lens held its place */ held: 16,
  /** a compose from look() between frames (dt 0) */ look: 32,
  /** the stair offset was cut to keep the lens out of a solid's clearance */ stepCut: 64,
  /** the origin was pulled down under an overhang */ originDown: 128,
} as const;

/** The lens's place on the arm as two shares (task CE): of the shoulder (`a`) and of the arm (`b`), so the lens is
 *  O + right × shoulder × a + arm × b. The two move together, as one point: coming in, the lens travels straight toward
 *  its target at most RIG3D.in m/s, and hops only where that point is blocked (within the clearance of a solid) or
 *  hidden from the eye, to the nearest good point on the way to the wanted lens; going out, each share eases back out
 *  after RIG3D.hold s of room over RIG3D.out s. (Until CE the shoulder and the arm were two shares, each with its own
 *  test: the shoulder's hand had to be within the eye's reach, so a wall's face beginning beside the body hopped the
 *  shoulder in, and a shoulder on its way in took the jump whenever its arm was shorter than the wanted one's) */
class LensShare {
  a = 1; b = 1; private va = 0; private vb = 0; private roomA = 0; private roomB = 0;
  /** what the last set() did (RIG_MOVE's glide, hop, out and held bits) */
  did = 0;
  /** `ta`, `tb`: the target (the wanted lens, or less where the look ahead asks); `wa`, `wb`: the wanted lens, good by
   *  construction (the last point of every search). `ms`, `ml`: metres of lens per unit of a and of b (the shoulder's
   *  and the arm's lengths); `pt(a, b)` the lens there; `bad(a, b)`: is the lens there blocked or hidden? */
  set(ta: number, tb: number, wa: number, wb: number, dt: number, snap: boolean, ms: number, ml: number,
    pt: (a: number, b: number) => [number, number, number], bad: ((a: number, b: number) => boolean) | null,
    gap: (p: readonly number[]) => number = () => Infinity, OB: { in: number; hold: number; out: number; instant?: boolean } = RIG3D) {
    this.did = 0;
    if (snap) { this.a = wa; this.b = wb; this.va = this.vb = 0; this.roomA = this.roomB = 0; return; }
    const inA = ta < this.a - 1e-9, inB = tb < this.b - 1e-9;
    let na = this.a, nb = this.b;
    if (inA || inB) {
      // coming in: the shares that come in move together, along a straight line of lens, at a capped speed
      const da = inA ? ta - this.a : 0, db = inB ? tb - this.b : 0, m = Math.hypot(da * ms, db * ml);
      const f = m > 1e-9 && !OB.instant ? Math.min(1, (OB.in * dt) / m) : 1;
      na = this.a + da * f; nb = this.b + db * f;
      this.did |= RIG_MOVE.glide;
    }
    // going out: a share with room eases back out after its hold
    if (inA) { this.va = 0; this.roomA = 0; } else if (dt > 0) { this.roomA += dt; if (this.roomA >= OB.hold) [na, this.va] = smoothDamp(this.a, ta, this.va, OB.out, dt); }
    if (inB) { this.vb = 0; this.roomB = 0; } else if (dt > 0) { this.roomB += dt; if (this.roomB >= OB.hold) [nb, this.vb] = smoothDamp(this.b, tb, this.vb, OB.out, dt); }
    if (bad && bad(na, nb)) {
      const aheadOnly = ta !== wa || tb !== wb;
      if (aheadOnly && (na !== this.a || nb !== this.b) && !bad(this.a, this.b)) {
        // the look ahead's step would leave the lens blocked or hidden here, where it stands clear: it holds its place
        na = this.a; nb = this.b; this.did |= RIG_MOVE.held;
      } else {
        // Blocked or hidden: to the nearest good point on the way to the wanted lens. Coming in, that is the hop (only
        // where the lens itself is blocked or hidden). Held in or easing out, it is F130's walk on out: a point short of
        // the wanted one can be within the clearance of a solid beside the arm (a rock's corner the lens passes; the
        // body moved, or the view turned, since the lens was set), and the lens does not rest there
        const fa = na, fb = nb, from = pt(fa, fb);
        const first = (ea: number, eb: number): [number, number, number] => {
          const [x1, y1, z1] = pt(ea, eb), n = Math.min(RIG3D.outSteps, Math.max(1, Math.ceil(Math.hypot(x1 - from[0], y1 - from[1], z1 - from[2]) / RIG3D.outStep)));
          let qa = ea, qb = eb;
          for (let i = 1; i <= n; i++) { qa = fa + ((ea - fa) * i) / n; qb = fb + ((eb - fb) * i) / n; if (!bad(qa, qb)) break; }
          const q = pt(qa, qb);
          return [qa, qb, Math.hypot(q[0] - from[0], q[1] - from[1], q[2] - from[2])];
        };
        let [qa, qb, qd] = first(wa, wb);
        // Coming in, or where the lens's own resting point has gone bad (the view turned or the body moved since it was
        // set), the nearest good point may lie straight in toward the eye rather than on the way to the wanted lens
        // (task CE: where the wanted lens has moved to the other side of the body, the way to it crosses the wall that
        // cut the arm, and the lens went the whole way at once, up to 4.3 m for a giant). The nearer of the two is taken;
        // the lens then goes back out to the wanted one at its own pace. A lens that eased out into a corner walks on out
        // past it (F130)
        // An inward point is taken only where it leaves the lens no nearer the body than the wanted lens does (or than
        // where the body starts to fade, if that is nearer): it never adds a first-person moment
        if ((inA || inB || bad(this.a, this.b)) && qd > RIG3D.outStep) {
          const [ea, eb, ed] = first(0, 0);
          if (ed < qd && !bad(ea, eb) && gap(pt(ea, eb)) >= Math.min(gap(pt(wa, wb)), RIG3D.fadeFrom) - 1e-6) [qa, qb, qd] = [ea, eb, ed];
        }
        na = qa; nb = qb;
        this.va = this.vb = 0;
        this.did = (this.did & ~RIG_MOVE.glide) | (inA || inB ? RIG_MOVE.hop : RIG_MOVE.out);
      }
    }
    this.a = na; this.b = nb;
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
  get near() { return clamp(RIG3D.nearFrac * this.eyeH, RIG3D.nearMin, this.x.on ? this.x.clearance : FRAMING.lensClear); }
  /** TW3: the view's resting angle below the horizon (deg): the experiment's row, or the game's */
  private get neutral() { return this.x.on ? this.x.look.neutral : CFG.aimPitch.neutral; }
  /** TW3: the band the player's pitch is held in (deg about the resting angle): the experiment's limits, or `range` */
  private pitchBand(range: [number, number]): [number, number] { const L = this.x.look; return this.x.on ? [-L.up - L.neutral, L.down - L.neutral] : range; }
  /** the arm's elevation (deg) for a pitch offset `up`: today's (camera.ts boomElevation), or with the experiment its
   *  starting angle (`look.neutral`) in the same rule */
  private elevation(up: number): number {
    if (!this.x.on) return boomElevation(up);
    const gap = this.centred ? this.sideNow : CFG.reticle.below;
    const E = CFG.elevation, p = this.x.look.neutral + up, e = clamp(p + gap, E[0], E[1]);
    return p <= e ? e : p;
  }
  /** the region round the crosshair the own Pokémon goes see-through in (deg), and how much of that it does (0..1):
   *  today's, or the experiment's `fade` rows */
  get keepOut(): KeepOut & { strength: number } {
    const R = CFG.reticle, F = this.x.fade;
    return this.x.on ? { side: R.side, below: F.below, strength: F.strength } : { side: R.side, below: R.below, strength: 1 };
  }
  /** CAMX.fade.zone: the soft circle round the crosshair, widened by `open` degrees; null where the whole picture fades */
  zone(open = 0): CrosshairZone | null {
    const F = this.x.fade;
    return this.x.on && F.zone ? { inner: F.inner + open, outer: Math.max(F.inner, F.outer) + open, clear: F.strength } : null;
  }
  /** the own Pokémon's see-through for a lens `gap` m from it: today's renderer rule, or the experiment's `fade` rows */
  ownFade(gap: number): number {
    if (!this.x.on) return gap >= 0.45 ? Math.min(0.75, Math.max(0, (0.95 - gap) / 0.5)) : Math.min(0.95, 0.75 + (0.45 - gap) / 0.15 * 0.2);
    // today's rule with its two distances as rows (at 0.95 and 0.45 the same numbers); fitted, the two are for the
    // reference body and scale with the distance, so every body starts to fade at the same size on screen
    const k = this.fitted ? this.backWant / (this.x.frame.tall * REFERENCE_SIZE) : 1;
    const F = this.x.fade.from * k, M = Math.min(this.x.fade.mid * k, F - 0.01);
    return gap >= M ? Math.min(0.75, Math.max(0, (F - gap) / (F - M))) : Math.min(0.95, 0.75 + (M - gap) / (0.15 * k) * 0.2);
  }
  /** the lens's distance to the body (m): the fade reads it */
  lensGap = 3.5;
  /** frames on which the arm or the shoulder was shorter than wanted (a diagnostic, scripts/rigstats.ts) */
  pulled = false;
  /** RIG_MOVE bits set by every compose since the caller last cleared it (a diagnostic; task CE) */
  moves = 0;
  /** the last compose's wanted shares and its target (shoulder, arm; a diagnostic; task CE) */
  wanted: [number, number, number, number] = [1, 1, 1, 1];
  private lens = new LensShare();
  /** the view's turn (rad/s of yaw) and the feet's move over the ground (m/s), smoothed (RIG3D.ahead) */
  private yawRate = 0; private vx = 0; private vy = 0; private vz = 0; private turned = 0; private lastX = 0; private lastY = 0; private lastZ = 0;
  private stepY = 0; private ly = 0; private lGround = false;
  /** the feet as the sim has them (no stair offset): every probe starts from here (task CT) */
  private fy = 0;
  private probe: RigProbe | null = null;
  private ready = false; private fresh = false; private sizeSet = false;
  private sizeV = [0, 0, 0, 0, 0, 0, 0];
  private centred = false;
  /** the body framed is measured and the fit is on (CAMX.frame.fit) */
  private fitted = false;
  /** the gap between the head and the crosshair in use (degrees): the row, less for a big body when fitted */
  private sideNow = 0; private sideWant = 0;
  /** fitted: the highest pose, the head the lens stands over (the same, or the typical one with `frame.crown`) and the
   *  reach under the feet (m), and the lens's rise in the air with the feet it was at */
  private topPose = 0; private topWant = 0; private airPeak = 0; private airDrop = 0; private airRise = 0; private airY = NaN; private airLift = 0;
  /** CAMX.fall: how far the lens stands over its place above the feet (m) while it lands, that height and its speed, what
   *  is left of the landing (s), and the arm's share the fall ahead leaves */
  private sag = 0; private sagV = 0; private lensY = 0; private lensV = 0; private landing = 0;
  /** the row that sets the centred view's distance now (the live values show it); null when not centred */
  distanceBy: string | null = null;
  /** Task TW3: the experiment camera's testing values (rules/camx.ts CAMX, by reference; a test may give its own). With
   *  `x.on` false nothing below is read and every number the rig composes is today's */
  x: CamX = CAMX;
  /** TW3: the view's turn as the input asks it (the view follows it through the rotation dial) and the follow's speeds */
  private yawIn = Math.PI; private pitchIn = 0; private yawV = 0; private pitchV = 0;
  /** TW3: the anchors the lens follows (the horizontal spring, the follow-through, the height) and their speeds; the
   *  landing catch's time left */
  private ah = [0, 0]; private ahV = [0, 0]; private af = [0, 0]; private afV = [0, 0]; private ay = 0; private ayV = 0; private landT = 0;
  /** TW3: the lens's offset from its place on the arm this frame (m), before the world's cut (a diagnostic) */
  offset: [number, number, number] = [0, 0, 0];
  /** TW3: the share of the offset the world left (1: all of it; a diagnostic) */
  offsetKept = 1;
  /** TW3: the left shoulder's law (m), the side (+1 right, −1 left, moving between at the swap's speed), the swap */
  shoulderWantL = 1; side = 1; swapped = false; private swapT = 0; private sizeL = false; private vL = 0;
  /** TW3: keeping the own Pokémon in view (D57 item 2): on, its timer, the rise (m) wanted and in use */
  keeping = false; private keepT = 0; private liftWant = 0; lift = 0; private liftV = 0;
  /** TW3: the share of the own body's sample points hidden from the lens by geometry that stops the lens, after the
   *  camera has moved (the silhouette's threshold reads it) */
  ownHidden = 0;
  /** TW3: the own silhouette's strength 0..1 (D61 item 3). 1 with the flag off: today's silhouette */
  silhouette = 1; private silOn = false;
  /** TW3: the body's footprint radius (m), for its sample points */
  private bodyR = 0.3;

  /** the stair offset the sprite is drawn with: all of it up to step.sprite × the outline's top (as today) */
  get spriteStep() {
    // TW3: with the vertical dial on at 0 s (no step smoothing) the Pokémon's picture rides its feet too
    if (this.x.on && this.x.vertical.on && this.x.vertical.time === 0) return 0;
    const m = Math.min(CFG.step.max, CFG.step.sprite * this.cornerTop); return clamp(this.stepY, -m, m);
  }
  get stepOffset() { return this.stepY; }

  snapTo(x: number, y: number, z: number, yaw = this.yaw) {
    this.px = x; this.py = y; this.pz = z; this.fy = y; this.yaw = yaw; this.ready = true;
    this.stepY = 0; this.ly = y; this.lGround = false; this.fresh = true; this.sizeSet = false; this.sizeV.fill(0); this.sizeL = false;
    this.yawRate = this.vx = this.vy = this.vz = this.turned = 0; this.lastX = x; this.lastY = y; this.lastZ = z;
    this.yawIn = yaw; this.pitchIn = this.userPitch; this.yawV = this.pitchV = 0;
    this.syncAnchors(x, y, z); this.side = 1; this.swapped = false; this.swapT = 0;
    this.keeping = false; this.keepT = 0; this.liftWant = this.lift = this.liftV = 0; this.silOn = false; this.silhouette = this.x.on ? 0 : 1;
  }

  resetLook() { this.userPitch = 0; this.pitchIn = 0; this.pitchV = 0; }

  /** TW3: the anchors on the feet, at rest */
  private syncAnchors(x: number, y: number, z: number) {
    this.ah[0] = this.af[0] = x; this.ah[1] = this.af[1] = z; this.ay = y + this.stepY;
    this.ahV[0] = this.ahV[1] = this.afV[0] = this.afV[1] = this.ayV = 0; this.landT = 0;
    this.offset[0] = this.offset[2] = 0; this.offset[1] = this.stepY;
  }

  /** TW3: is the rotation dial smoothing the view's turn? */
  private get turnSmooth() { const X = this.x; return X.on && X.rotation.on && X.rotation.time > 0; }

  /** one drawn frame */
  update(f: Rig3DFrame, opt: ChaseSettings = { pitchRange: lookPitchRange(), fovOffset: this.fovOffset }) {
    if (!this.ready) this.snapTo(f.x, f.y, f.z);
    const dt = clamp(f.dt, 0, 0.25);
    this.fovOffset = clamp(opt.fovOffset, -10, 12);
    if (this.turnSmooth) {
      // TW3, the rotation dial: the input moves the view wanted; the view follows it through a spring (never the other way:
      // the aim reads the view as drawn, so the crosshair aims from the camera the player sees)
      const T = this.x.rotation.time;
      this.yawIn = wrap(this.yawIn - f.lookYaw);
      const band = this.pitchBand(opt.pitchRange);
      this.pitchIn = clamp(this.pitchIn + f.lookPitch / D2R, band[0], band[1]);
      let ny: number;
      [ny, this.yawV] = smoothDamp(this.yaw, this.yaw + wrap(this.yawIn - this.yaw), this.yawV, T, dt);
      this.yaw = wrap(ny);
      [this.userPitch, this.pitchV] = smoothDamp(this.userPitch, this.pitchIn, this.pitchV, T, dt);
      this.userPitch = clamp(this.userPitch, band[0], band[1]);
    } else {
      this.yaw = wrap(this.yaw - f.lookYaw);
      const band = this.pitchBand(opt.pitchRange);
      this.userPitch = clamp(this.userPitch + f.lookPitch / D2R, band[0], band[1]);
      this.yawIn = this.yaw; this.pitchIn = this.userPitch; this.yawV = this.pitchV = 0;
    }
    // the grounded step (CHASE_CONFIG.step): followed at a capped rate on the ground, 1:1 in the air
    const S = CFG.step;
    if (dt > 0 && !this.fresh) {
      if (f.grounded && this.lGround) this.stepY -= f.y - this.ly;
      const m = S.rate * dt;
      this.stepY = clamp(Math.abs(this.stepY) <= m ? 0 : this.stepY - Math.sign(this.stepY) * m, -S.max, S.max);
    }
    const grounded0 = this.lGround;
    this.ly = f.y; this.lGround = f.grounded;
    // TW3: the anchors the experiment camera's lens follows (with the flag off they rest on the feet, so turning it on
    // starts from today's lens)
    if (this.x.on) this.follow(f, dt, grounded0); else { this.syncAnchors(f.x, f.y, f.z); this.side = 1; this.swapped = false; this.keeping = false; this.lift = this.liftWant = 0; this.silhouette = 1; }
    // the view's turn and the feet's move, for the look ahead (RIG3D.ahead), smoothed over aheadSmooth s. The move
    // up and down counts on the ground only (stairs and slopes; a jump's arc is not a path to look ahead along)
    this.turned -= f.lookYaw;
    if (dt > 0 && !this.fresh) {
      const q = 1 - Math.exp(-dt / Math.max(1e-6, RIG3D.aheadSmooth));
      let vx = (f.x - this.lastX) / dt, vz = (f.z - this.lastZ) / dt, vy = RIG3D.aheadAir || (f.grounded && grounded0) ? (f.y - this.lastY) / dt : 0;
      if (Math.hypot(vx, vy, vz) > RIG3D.snapSpeed) vx = vy = vz = 0; // a respawn or a snap, not a move
      this.yawRate += (this.turned / dt - this.yawRate) * q; this.vx += (vx - this.vx) * q; this.vy += (vy - this.vy) * q; this.vz += (vz - this.vz) * q;
    } else if (this.fresh) this.yawRate = this.vx = this.vy = this.vz = 0;
    this.turned = 0; this.lastX = f.x; this.lastY = f.y; this.lastZ = f.z;
    // Switch framing in one frame so the old shoulder cannot carry over into the centred view.
    const centred = this.x.on && this.x.frame.centred;
    if (this.centred !== centred) {
      this.centred = centred;
      this.sizeSet = this.sizeL = false;
      this.sizeV.fill(0);
      this.side = 1; this.swapped = false; this.swapT = 0;
    }
    // the law for this body, eased over frame.settle when the body changes (a tag, an evolution)
    const sh = this.law(f), D = sh.back, V = this.sizeV, st = CFG.frame.settle;
    if (!this.sizeSet) { this.backWant = D; this.shoulderWant = sh.shoulder; this.eyeH = f.eye; this.bodyH = f.height; this.cornerTop = sh.top; this.sideNow = this.sideWant; this.topPose = this.topWant; this.sizeSet = true; }
    else {
      [this.backWant, V[0]] = smoothDamp(this.backWant, D, V[0], st, dt); [this.shoulderWant, V[1]] = smoothDamp(this.shoulderWant, sh.shoulder, V[1], st, dt);
      [this.eyeH, V[2]] = smoothDamp(this.eyeH, f.eye, V[2], st, dt); [this.bodyH, V[3]] = smoothDamp(this.bodyH, f.height, V[3], st, dt);
      if (centred) { [this.cornerTop, V[4]] = smoothDamp(this.cornerTop, sh.top, V[4], st, dt); [this.sideNow, V[5]] = smoothDamp(this.sideNow, this.sideWant, V[5], st, dt); [this.topPose, V[6]] = smoothDamp(this.topPose, this.topWant, V[6], st, dt); }
      else { this.cornerTop = sh.top; this.sideNow = this.sideWant; this.topPose = this.topWant; }
    }
    if (this.x.on && !centred) {
      // TW3: the left shoulder's law (the outline mirrored), for the swap near a wall on the right
      const shL = this.law(f, true).shoulder;
      if (!this.sizeL) { this.shoulderWantL = shL; this.vL = 0; this.sizeL = true; } else [this.shoulderWantL, this.vL] = smoothDamp(this.shoulderWantL, shL, this.vL, st, dt);
    } else this.sizeL = false;
    if (this.x.on) this.bodyR = f.radius ?? f.height / 3;
    // Fitted: in the air the card rises by its reach under the feet (render/airfeet.ts), and the lens rises with it as
    // far as keeps the highest pose `frame.peak` degrees under the crosshair at the starting angle. Going up it never
    // moves faster than the feet do, so it holds level when the body walks off an edge; on the ground it is 0 (eased at
    // the step's speed), so steps are smoothed as they are without it
    this.fell = !this.fresh && f.y < this.airY - 1e-6;
    if (this.fitted && f.support !== undefined) {
      const smooth = this.smoothFalls;
      this.airLift = smooth && !f.grounded ? smoothLift(this.airLift, this.fresh ? NaN : this.airY, f.y, f.support, this.airDrop, dt, { span: this.liftSpan, share: this.x.fall.share }) : 0;
      const reach = smooth ? this.airLift : f.grounded ? 0 : clamp(f.y - f.support, 0, this.airDrop), want = reach > 0 ? this.airNeed(reach) : 0;
      const d = this.fresh ? 0 : Math.abs(f.y - this.airY);
      this.airRise = this.fresh ? want : want > this.airRise ? Math.min(want, this.airRise + d) : Math.max(want, this.airRise - d - S.rate * dt);
      this.airY = f.y; this.offset[1] += this.airRise;
    } else { this.airRise = this.airLift = 0; this.airY = f.y; }
    if (this.fitted && this.x.fall.on && f.fall) { this.land(f, f.fall, dt); this.offset[1] += this.sag; }
    else {
      // the lens's own height and speed, so the switch can be turned on in the middle of a fall
      const place = f.y + this.airRise;
      if (dt > 0) this.lensV = this.fresh ? 0 : (place - this.lensY) / dt;
      this.sag = this.sagV = this.landing = 0; this.lensY = this.placeY = place;
    }
    this.px = f.x; this.py = f.y + this.stepY; this.pz = f.z; this.fy = f.y;
    this.probe = f.probe;
    // the fall ahead (compose): while the body is in the air, and for a moment after it lands
    this.clock += dt;
    this.airT = f.grounded ? this.airT - dt : LANDED;
    this.falling = f.fall && f.support !== undefined && this.airT > 0 ? { vy: f.grounded ? 0 : f.fall.vy, gravity: f.fall.gravity, ground: f.support, radius: f.radius ?? 0 } : null;
    // TW3: the experiment's field of view row (0: the game's)
    this.fov = clamp((this.x.on && this.x.fov > 0 ? this.x.fov : CFG.fov) + this.fovOffset, CFG.fovRange[0], CFG.fovRange[1]) * D2R;
    this.compose(dt);
    this.fresh = false;
  }

  /** turn the view between frames (dyaw > 0 turns right, dpitch > 0 looks down; rad); the lens is recomposed at once */
  look(dyaw: number, dpitch: number, range0: [number, number] = lookPitchRange()) {
    const range = this.pitchBand(range0);
    if (this.turnSmooth) {
      // TW3: the view wanted moves; the drawn view follows it on the next frame
      this.yawIn = wrap(this.yawIn - dyaw);
      this.pitchIn = clamp(this.pitchIn + dpitch / D2R, range[0], range[1]);
      this.turned -= dyaw;
      return;
    }
    this.yaw = wrap(this.yaw - dyaw);
    this.turned -= dyaw;
    this.userPitch = clamp(this.userPitch + dpitch / D2R, range[0], range[1]);
    this.yawIn = this.yaw; this.pitchIn = this.userPitch;
    if (this.ready) this.compose(0);
  }

  private compose(dt: number) {
    const P = this.probe, sy = Math.sin(this.yaw), cy = Math.cos(this.yaw), rx = -cy, rz = sy;
    this.viewPitch = (this.neutral + this.userPitch) * D2R;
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
      if (oy < this.eyeH - 1e-6) this.moves |= RIG_MOVE.originDown;
    }
    if (dt === 0 && !this.fresh) this.moves |= RIG_MOVE.look;
    const ox = this.px, oyw = fy + oy, oz = this.pz;
    // TW3: the hand's side: the right shoulder, or the left after a swap near a wall (moving across at the swap's speed)
    const X = this.x, xon = X.on;
    let s = this.shoulderWant, hsg = 1;
    if (xon && !this.centred) {
      this.swap(P, ox, oyw, oz, rx, rz, dt);
      const sg = Math.sin((this.side * Math.PI) / 2);
      if (sg < 0) { s = -sg * this.shoulderWantL; hsg = -1; } else s = sg * this.shoulderWant;
    }
    // centred, the shoulder is the row's sideways nudge: its sign is the side
    else if (this.centred && s < 0) { s = -s; hsg = -1; }
    const hx = rx * hsg, hz = rz * hsg;
    const e = this.elevation(this.userPitch) * D2R, e0 = this.elevation(0) * D2R;
    const A = this.armFor(e, e0), L = Math.hypot(A[0], A[1], A[2]);
    const ax = L > 1e-6 ? A[0] / L : 0, ay = L > 1e-6 ? A[1] / L : 0, az = L > 1e-6 ? A[2] / L : 0;
    // The lens wanted (task CT): the hand may stand anywhere the eye reaches along the shoulder (a hand beside a rock
    // is not a lens; only the lens keeps the clearance). Of the shoulders from there in to none, the one that leaves the
    // lens farthest from the eye is wanted: with the full shoulder first, so in the open nothing changes
    let sWant = 1, bWant = L;
    if (P && s > 1e-6) [sWant, bWant] = this.bestShoulder(P, ox, oyw, oz, hx, hz, s, ax, ay, az, L);
    else if (P && L > 1e-6) bWant = P.free(ox, oyw, oz, ax, ay, az, L); // no shoulder: the arm from the origin
    const wa = sWant, wb = L > 1e-6 ? clamp(bWant / L, 0, 1) : 1;
    // The look ahead (task CE): where the view's turn and the body's move (up and down only on the ground) will have taken the arm in
    // RIG3D.ahead s, the lens wanted there; the lens comes in toward the less of the two, so a corner the arm turns or
    // runs into is met by a lens already on its way in, at its capped speed, instead of by a hop
    let ta = wa, tb = wb;
    const T = xon ? (X.ahead ? X.aheadTime : 0) : RIG3D.ahead, turnCap = xon ? X.aheadTurn : RIG3D.aheadTurn, dyaw = clamp(this.yawRate * T, -turnCap, turnCap);
    let mx = this.vx * T, my = this.vy * T, mz = this.vz * T;
    // (CAMX.fall: during a fall the fall ahead below answers to the body's move, and this one to the view's turn alone. Both
    // at once would start in for a cut the other holds through, and a lens half way in stands lower, in the ledge)
    const fallAhead = !!P && xon && X.fall.on && this.fitted && !!this.falling && L > 1e-6 && !this.fresh && X.fall.ahead > 0;
    const mL = fallAhead ? 0 : Math.hypot(mx, my, mz);
    if (P && mL > RIG3D.aheadMinMove) {
      // the eye ahead stands where the eye reaches along the move (a dash up stairs would put it inside the steps, where
      // no arm is free, and bring the lens to the eye: CT's first cause in another form)
      // and it must be a place a lens could stand: clear, and seen from the eye (a liquid's bank can let the reach
      // through); else it is cut back by halving, and with none found the move is not looked ahead along
      const ux = mx / mL, uy = my / mL, uz = mz / mL;
      let r = P.reach ? P.reach(ox, oyw, oz, ux, uy, uz, mL) : P.free(ox, oyw, oz, ux, uy, uz, mL);
      const ok = (q: number) => { const x = ox + ux * q, y = oyw + uy * q, z = oz + uz * q; return !P.near(x, y, z) && (!P.sees || P.sees(ox, oyw, oz, x, y, z)); };
      for (let i = 0; i < RIG3D.seeSteps && r > RIG3D.aheadMinMove && !ok(r); i++) r *= 0.5;
      if (!(r > RIG3D.aheadMinMove) || !ok(r)) r = 0;
      mx = ux * r; my = uy * r; mz = uz * r;
    } else mx = my = mz = 0;
    if (P && T > 0 && !this.fresh && (Math.abs(dyaw) > RIG3D.aheadMinTurn || Math.hypot(mx, my, mz) > RIG3D.aheadMinMove)) {
      const yP = wrap(this.yaw + dyaw), rxP = -Math.cos(yP) * hsg, rzP = Math.sin(yP) * hsg, AP = this.armFor(e, e0, yP);
      const LP = Math.hypot(AP[0], AP[1], AP[2]), oxP = ox + mx, oyP = oyw + my, ozP = oz + mz;
      if (LP > 1e-6) {
        const [pa, pb] = s > 1e-6 ? this.bestShoulder(P, oxP, oyP, ozP, rxP, rzP, s, AP[0] / LP, AP[1] / LP, AP[2] / LP, LP) : [1, P.free(oxP, oyP, ozP, AP[0] / LP, AP[1] / LP, AP[2] / LP, LP)];
        ta = Math.min(wa, pa); tb = Math.min(wb, clamp(pb / LP, 0, 1));
        if (ta < wa - 1e-6 || tb < wb - 1e-6) this.moves |= RIG_MOVE.ahead;
      }
    }
    // The lens moves as one point (LensShare): coming in at RIG3D.in m/s straight toward the target, hopping only where
    // that point is blocked or hidden from the eye; a point is good when its near plane is clear and the eye sees it
    // (F188: judged by the lens, not by its hand, so a wall's face beginning beside the body no longer hops the shoulder
    // while the eye still sees the lens; and a lens never glides along behind a solid that cut its arm)
    const pt = (a: number, b: number): [number, number, number] => [ox + hx * s * a + A[0] * b, oyw + A[1] * b, oz + hz * s * a + A[2] * b];
    const bad = P ? (a: number, b: number) => { const q = pt(a, b); return P.near(q[0], q[1], q[2]) || (!!P.sees && !P.sees(ox, oyw, oz, q[0], q[1], q[2])); } : null;
    this.wanted = [wa, wb, ta, tb];
    // the lens's distance to the body: to the nearest point of its axis, feet to top (as lensGap below)
    const gapOf = (q: readonly number[]) => Math.hypot(q[0] - ox, q[1] - clamp(q[1], fy, fy + this.bodyH), q[2] - oz);
    // The look ahead brings the lens in early, never nearer the body than the wanted lens is now or than where the body
    // starts to fade (if that is nearer): a turn that stops short of the wall must not have faded the Pokémon for nothing
    if (ta !== wa || tb !== wb) {
      const floor = Math.min(gapOf(pt(wa, wb)), RIG3D.fadeFrom);
      if (gapOf(pt(ta, tb)) < floor) {
        let lo = 0, hi = 1; // the share of the way from the wanted lens to the target
        for (let i = 0; i < RIG3D.seeSteps; i++) { const q = (lo + hi) / 2; if (gapOf(pt(wa + (ta - wa) * q, wb + (tb - wb) * q)) >= floor) lo = q; else hi = q; }
        ta = wa + (ta - wa) * lo; tb = wb + (tb - wb) * lo;
      }
    }
    // CAMX.fall: the arm where the body will fall to, up to `ahead` s on (and just after landing). The lens comes in
    // along a smooth curve that reaches each point's free arm as the body does, so a ledge left behind compresses the arm
    // instead of cutting it. A short cut (HELD) that the lens can wait out clear of every solid is not answered, neither
    // ahead nor when it comes: the lens holds its place. One the lens would sink into the ledge in is answered, however short
    let wbNow = wb, brief = false, rush = 0, holds = false;
    if (P && fallAhead && this.falling) {
      // the points ahead stand on a fixed grid of time, so an edge is met by the same point from frame to frame
      const T = X.fall.ahead, D = SAMPLE, N = Math.max(2, Math.ceil(T / D)), F = this.falling, B = [wb], C: number[][] = [[ox, oyw, oz]], from = this.clock % D;
      const v = Math.hypot(this.vx, this.vz), R = v > 0.1 ? F.radius / v : 0;
      for (let i = 1, tx = 0, stopped = false; i <= N; i++) {
        const t = i * D - from, feet = Math.max(F.ground, fy + F.vy * t - 0.5 * F.gravity * t * t), y = feet + oy;
        // a wall in the body's way stops it: from there on it only falls
        stopped ||= P.near(ox + this.vx * (t + R), feet + WALL_AT, oz + this.vz * (t + R));
        if (!stopped) tx = t;
        const x = ox + this.vx * tx, z = oz + this.vz * tx;
        C.push([x, y, z]);
        B.push(P.near(x, y, z) ? 1 : clamp(P.free(x, y, z, ax, ay, az, L) / L, 0, 1));
      }
      const at = this.lens.b;
      // would the lens, left where it is on the arm, stand clear of every solid from sample i to sample j?
      // Once it holds, the same cut may last a sample longer and pass HOLD_SPARE lower: the decision does not flip on the way
      const most = this.holding ? HELD + 1 : HELD, spare = this.holding ? 0 : HOLD_SPARE;
      const clear = (i: number, j: number) => { for (let k = i; k <= Math.min(j, N); k++) if (P.near(C[k][0] + A[0] * at, C[k][1] + A[1] * at - spare, C[k][2] + A[2] * at)) return false; return true; };
      const passes = B.findIndex((b) => b >= at - 1e-3);
      brief = passes > 0 && passes <= most + 1 && clear(0, passes);
      if (brief) { wbNow = tb = at; B[0] = 1; }
      for (let i = 1, end = 1; i <= N; i = end + 1) {
        for (end = i; end <= N && B[end] < 1 - 1e-3; end++);
        // the cut from sample i to `end`: one already on, or with no end in sight, is not short
        const lasts = end > N || B[i - 1] < 1 - 1e-3 ? Infinity : end - i;
        if (end === i) continue;
        if (lasts <= most && clear(i - 1, end)) { holds = true; continue; }
        let asks = tb, speed = 0;
        for (let j = i; j < end; j++) {
          const u = Math.min(1, (j * D - from) / T);
          asks = Math.min(asks, B[j] + (1 - B[j]) * u * u * (3 - 2 * u));
          speed = Math.max(speed, ((at - B[j]) * L) / Math.max(j * D - from, dt));
        }
        // a cut seen late is met as fast as the time left asks
        tb = asks; rush = Math.max(rush, speed);
      }
      const floor = Math.min(gapOf(pt(ta, wbNow)), RIG3D.fadeFrom);
      while (tb < wbNow && gapOf(pt(ta, tb)) < floor) tb = Math.min(wbNow, tb + 0.02);
    }
    if (dt > 0) this.holding = holds || brief;
    const badNow = brief && P ? (a: number, b: number) => { const q = pt(a, b); return P.near(q[0], q[1], q[2]); } : bad;
    // TW3 (D57 item 2): the camera keeps the own Pokémon in view; it may ask for less arm or shoulder, or a rise
    // CAMX.fall: not while the body falls. The arm it would take, to see feet a ledge hides for a moment, brings the lens
    // down into that ledge; the fall ahead answers for what hides the eye
    if (xon && P && !holds && !brief && !(fallAhead && this.falling!.vy < 0)) [ta, tb] = this.keepInView(P, pt, badNow, gapOf, wa, wbNow, ta, tb, dt, ox, oyw, fy, oz, rx, rz);
    const OBI = xon && X.obstacle.on ? X.obstacle : RIG3D;
    this.lens.set(ta, tb, wa, wbNow, dt, this.fresh, s, L, pt, badNow, gapOf, rush > OBI.in ? { ...OBI, in: rush } : OBI);
    this.moves |= this.lens.did;
    const ka = this.lens.a, k = this.lens.b, hs = s * ka;
    // the stair offset, as presentation: never into the clearance of a solid. The lens keeps what is clear of it, and
    // the offset (the sprite's too) is cut to that, so the smoothing never shows the inside of the ground
    const [lx, ly, lz] = pt(ka, k);
    // nor does it take the eye under the feet (the lowest origin, RIG3D.minOrigin); nor, moving the eye and the lens
    // together, does it leave a solid between them (task CE: on a slope between walls the line from the offset eye to
    // the offset lens could cut the wall's top)
    this.stepY = Math.max(this.stepY, Math.min(0, Math.min(RIG3D.minOrigin, this.eyeH) - oy));
    const stepBad = (q: number) => P!.near(lx, ly + this.stepY * q, lz) || (!!P!.sees && !P!.sees(ox, oyw + this.stepY * q, oz, lx, ly + this.stepY * q, lz));
    if (P && this.stepY !== 0 && stepBad(1)) {
      let lo = 0, hi = 1;
      for (let i = 0; i < 4; i++) { const q = (lo + hi) / 2; if (stepBad(q)) hi = q; else lo = q; }
      this.stepY *= lo;
      this.moves |= RIG_MOVE.stepCut;
    }
    this.py = fy + this.stepY;
    this.origin = [ox, oyw + this.stepY, oz];
    if (!xon) this.eye = [lx, ly + this.stepY, lz];
    else {
      // TW3: the lens's offset (the anchors' smoothing, the follow-through, the keep-in-view rise), applied last and cut
      // so that it never takes the lens into the clearance of a solid or behind one as the eye sees it ("Apply the
      // world's limits after the smoothing, every frame")
      const OB = X.obstacle.on ? X.obstacle : RIG3D;
      if (dt > 0) {
        if (X.fall.on && this.fitted) [this.lift, this.liftV] = smoothDamp(this.lift, this.liftWant, this.liftV, this.liftWant > this.lift ? KEEP_RISE : Math.max(0.05, OB.out), dt);
        else if (this.liftWant > this.lift) this.lift = 'instant' in OB && OB.instant ? this.liftWant : Math.min(this.liftWant, this.lift + OB.in * dt);
        else [this.lift, this.liftV] = smoothDamp(this.lift, this.liftWant, this.liftV, Math.max(0.05, OB.out), dt);
      }
      // CAMX.fall.level: a lens pulled in rises to where the head stands as far under the crosshair as at the full arm
      const over = X.fall.on && X.fall.level && this.fitted && k < 1 ? Math.max(0, this.overHead(k) - A[1] * k - k * Math.max(0, this.overHead(1) - A[1])) : 0;
      // and the keep-in-view rise stops where the head would leave the picture at the bottom
      const most = X.fall.on && this.fitted ? fy + this.cornerTop + Math.hypot(lx - ox, lz - oz) * Math.tan(Math.min(1.4, this.viewPitch + this.fov / 2 - HEAD_IN)) - ly : Infinity;
      // together they never take the lens up while the body falls: they grow only by what the lens's place sinks. Once it
      // has landed they catch up at LANDED_RISE
      const base = ly + this.offset[1], want = Math.max(Math.min(this.lift, most), over);
      let rise = want;
      if (X.fall.on && this.fitted && !this.fresh && (this.riseHeld || (this.falling && this.falling.vy <= 0))) {
        // a look between frames (dt 0) keeps the rise in use: what it moves is the view's turn, not the body
        const sank = dt > 0 ? this.riseBase - base : 0;
        rise = Math.min(want, Math.max(0, this.riseUsed + (dt > 0 && !this.fell ? Math.max(0, sank) + LANDED_RISE * dt : sank)));
      }
      this.riseHeld = rise < want - 1e-6; this.riseUsed = rise; this.riseBase = base;
      this.rises = [this.airRise, this.sag, Math.min(this.lift, most), over, rise];
      const o = [this.offset[0], this.offset[1] + rise, this.offset[2]];
      let q = 1;
      if (P) {
        // seen from the eye as the sim has it and as drawn (the stair offset on it): both must see the lens
        const oy2 = oyw + this.stepY;
        const offBad = (k: number) => { const x = lx + o[0] * k, y = ly + o[1] * k, z = lz + o[2] * k; return P.near(x, y, z) || (!brief && !!P.sees && (!P.sees(ox, oyw, oz, x, y, z) || !P.sees(ox, oy2, oz, x, y, z))); };
        if ((o[0] || o[1] || o[2]) && offBad(1)) {
          let lo = 0, hi = 1;
          for (let i = 0; i < RIG3D.seeSteps; i++) { const k = (lo + hi) / 2; if (offBad(k)) hi = k; else lo = k; }
          q = lo;
        }
      }
      this.offsetKept = q;
      this.eye = [lx + o[0] * q, ly + o[1] * q, lz + o[2] * q];
    }
    this.boomUsed = this.backWant * k; this.shoulderUsed = hs;
    this.pulled = k < 0.999 || ka < 0.999;
    // the lens's distance to the body: to the nearest point of its axis, feet to top
    const gy = clamp(this.eye[1], this.py, this.py + this.bodyH);
    this.lensGap = Math.hypot(this.eye[0] - ox, this.eye[1] - gy, this.eye[2] - oz);
    this.viewPitch = (this.neutral + this.userPitch) * D2R;
    const vc = Math.cos(this.viewPitch), vs = Math.sin(this.viewPitch);
    this.target = [this.eye[0] + sy * vc * 20, this.eye[1] - vs * 20, this.eye[2] + cy * vc * 20];
    // TW3: what stays hidden from the lens now, and the silhouette's strength (D61 item 3: a fallback for what the camera
    // and the fade leave hidden, in and out smoothly, with hysteresis so it does not flicker)
    if (xon) {
      this.ownHidden = P ? this.hiddenFrom(P, this.eye, ox, fy, oz, rx, rz) : 0;
      const SL = X.silhouette;
      if (this.ownHidden > SL.threshold) this.silOn = true;
      else if (this.ownHidden <= Math.max(0, SL.threshold - SL.release)) this.silOn = false;
      if (dt > 0) { const step = Math.max(0, SL.speed) * dt; this.silhouette = this.silOn ? Math.min(1, this.silhouette + step) : Math.max(0, this.silhouette - step); }
    } else { this.ownHidden = 0; this.silhouette = 1; }
  }

  /** TW3 (D57 item 2: "Camera keeps it in view"): when geometry the lens does not pass hides more than `keep.threshold` of
   *  the own body's sample points from the wanted lens for `keep.hold` s, the lens is sent to the nearest point that sees
   *  the body: in along the arm (no nearer the body than where it starts to fade), then up (at most `keep.up` m), then
   *  toward the middle. It moves there at the obstacle dial's speed, never turns the view, and comes back once no more
   *  than `threshold − release` is hidden for `hold` s. Returns the arm and shoulder shares to come in toward */
  private keepInView(P: RigProbe, pt: (a: number, b: number) => [number, number, number], bad: ((a: number, b: number) => boolean) | null,
    gapOf: (q: readonly number[]) => number, wa: number, wb: number, ta: number, tb: number, dt: number, ox: number, oy: number, fy: number, oz: number, rx: number, rz: number): [number, number] {
    const K = this.x.keep;
    if (!K.on || !P.sees) { this.keeping = false; this.keepT = 0; this.liftWant = 0; return [ta, tb]; }
    const W0 = pt(wa, wb), h = this.hiddenFrom(P, W0, ox, fy, oz, rx, rz);
    const flip = this.keeping ? h <= Math.max(0, K.threshold - K.release) : h > K.threshold;
    if (!flip) this.keepT = 0;
    else if (dt > 0 && (this.keepT += dt) >= K.hold) { this.keeping = !this.keeping; this.keepT = 0; }
    if (!this.keeping) { this.liftWant = 0; return [ta, tb]; }
    const seen = (q: readonly number[], l: number) => {
      const x = q[0], y = q[1] + l, z = q[2];
      if (P.near(x, y, z) || !P.sees!(ox, oy, oz, x, y, z)) return false;
      return this.hiddenFrom(P, [x, y, z], ox, fy, oz, rx, rz) <= K.threshold;
    };
    const d = (q: readonly number[], l: number) => Math.hypot(q[0] - W0[0], q[1] + l - W0[1], q[2] - W0[2]);
    let best: [number, number, number, number] | null = null; // a, b, lift, displacement
    const floor = Math.min(gapOf(W0), RIG3D.fadeFrom);
    for (let i = 1; i <= 8; i++) {
      const b = wb * (1 - i / 8), q = pt(wa, b);
      if (gapOf(q) < floor - 1e-6) break;
      if ((!bad || !bad(wa, b)) && seen(q, 0)) { best = [wa, b, 0, d(q, 0)]; break; }
    }
    for (let i = 1; i <= 6; i++) {
      const l = (Math.max(0, K.up) * i) / 6;
      if (best && l >= best[3]) break;
      if (seen(W0, l)) { best = [wa, wb, l, l]; break; }
    }
    for (let i = 1; i <= 4; i++) {
      const a = wa * (1 - i / 4), q = pt(a, wb), dd = d(q, 0);
      if (best && dd >= best[3]) break;
      if ((!bad || !bad(a, wb)) && seen(q, 0)) { best = [a, wb, 0, dd]; break; }
    }
    if (!best) { this.liftWant = 0; return [ta, tb]; }
    this.liftWant = best[2];
    return [Math.min(ta, best[0]), Math.min(tb, best[1])];
  }

  /** The shoulder share wanted (task CT): of RIG3D.sideTries shares of the share the eye reaches along the shoulder
   *  (RigProbe.reach), the one whose lens, the arm (unit a, length L) pulled in to what is free from its hand, stands farthest
   *  from the origin; the larger share on a tie. A share whose arm is fully free ends the search. With no arm the lens
   *  is the hand, which must then keep the clearance itself (none is the fallback: the lens at the eye, CL's rule) */
  private bestShoulder(P: RigProbe, ox: number, oy: number, oz: number, rx: number, rz: number, s: number, ax: number, ay: number, az: number, L: number): [number, number] {
    const reach = clamp((P.reach ? P.reach(ox, oy, oz, rx, 0, rz, s) : P.free(ox, oy, oz, rx, 0, rz, s)) / s, 0, 1);
    let best = 0, bestB = 0, bestD = -1;
    for (const f of RIG3D.sideTries) {
      const c = reach * f, hx = ox + rx * s * c, hz = oz + rz * s * c;
      let b = L > 1e-6 ? P.free(hx, oy, hz, ax, ay, az, L) : 0;
      // the eye must see the lens too (task CE): the hand is in reach and the arm is free from it, but the straight line
      // from the eye to the lens can cut a corner between them (a wall's end at the foot of stairs between walls). Such
      // an arm is cut back to the last point the eye sees (the hand is seen, so a point near it always is)
      if (P.sees && b > 1e-6 && !P.sees(ox, oy, oz, hx + ax * b, oy + ay * b, hz + az * b)) {
        let lo = 0, hi = b;
        for (let i = 0; i < RIG3D.seeSteps; i++) { const q = (lo + hi) / 2; if (P.sees(ox, oy, oz, hx + ax * q, oy + ay * q, hz + az * q) && !P.near(hx + ax * q, oy + ay * q, hz + az * q)) lo = q; else hi = q; }
        b = lo;
      } else if (b >= L - 1e-6) return [c, b];
      if (b <= 1e-6 && c > 0 && P.near(hx, oy, hz)) continue;
      const dx = hx + ax * b - ox, dy = ay * b, dz = hz + az * b - oz, d = Math.hypot(dx, dy, dz);
      if (d > bestD + 1e-3) { best = c; bestB = b; bestD = d; }
    }
    return [best, bestB];
  }

  /** the arm (lens − hand) for the elevation `e` and the neutral elevation `e0` (rad): armOf, never under the hand's
   *  height, so a view above the neutral pitch does not lower the lens (CL-Q4 as amended) */
  private armFor(e: number, e0: number, yaw = this.yaw): [number, number, number] {
    const A = armOf(this.backWant, e, e0, yaw);
    if (A[1] < 0) A[1] = 0;
    // Centred: orbit the top of the stable idle/walk outline. The card stretches by 1/cos(a) at
    // lens elevation a above the feet. For the arm to point at that stretched top at elevation e,
    // D sin(a - e) = top. Use the card's stretch cap at steep angles. Terrain still cuts this arm
    // from the anatomical eye, and the height row adds the player's trim afterwards.
    if (this.x.on && this.centred) {
      const D = this.backWant, top = this.cornerTop;
      const a = Math.min(LEAN_FROM, e + Math.asin(clamp(top / D, 0, 1)));
      A[1] = D * Math.sin(e) + top / Math.cos(a) - this.eyeH;
    }
    if (this.x.on) {
      // with "Height grows with size" the row is for the reference body and scales with the size law
      const Z = this.x.size, k = Z.height ? Math.pow(this.bodyH / Z.reference, Z.exponent) : 1;
      A[1] += clamp(this.x.height, -this.eyeH / 2, HEIGHT_MAX) * k;
    }
    // Not centred: swing the arm up about the eye by the vertical gap, its length (the height row's trim included)
    // kept, so the eye stands that many degrees lower in the picture at every pitch (short of straight overhead)
    if (this.x.on && !this.centred && this.x.frame.lower > 0) {
      const flat = Math.hypot(A[0], A[2]), t = Math.atan2(A[1], flat);
      const to = Math.max(t, Math.min(LOWER_TOP, t + this.x.frame.lower * D2R)), L = Math.hypot(flat, A[1]);
      if (flat > 1e-6) { const k = (L * Math.cos(to)) / flat; A[0] *= k; A[2] *= k; A[1] = L * Math.sin(to); }
    }
    return A;
  }

  /** what raises the lens (m; a diagnostic, scripts/camfall.ts): in the air, landing, to see the body, to stay over the
   *  head, and what of the last two is used */
  rises: number[] = [0, 0, 0, 0, 0];
  /** CAMX.fall is in use: the switch is on and the view is the fitted one */
  get smoothFalls(): boolean { return this.x.on && this.fitted && this.x.fall.on; }
  /** CAMX.fall: the height over the ground (m) across which the card's rise comes in: the row, or more for a body that
   *  reaches far under its feet, so taking the rise back never adds more than about half the body's own speed */
  get liftSpan(): number { return Math.max(this.x.fall.span, 3 * this.airDrop); }
  /** fitted: how far the lens must rise (m) for the highest pose, its card `reach` m up, to stand `frame.peak` degrees under
   *  the crosshair at the starting angle. The card stretches by 1/cos of the elevation the raised lens sees it at, so
   *  the height is found by iterating */
  private airNeed(reach: number): number {
    const e = this.elevation(0) * D2R, A = this.armFor(e, e), flat = Math.hypot(A[0], A[2]), rest = this.eyeH + A[1];
    const line = flat * Math.tan((this.x.look.neutral + Math.min(this.x.frame.peak, this.sideNow)) * D2R);
    let y = rest;
    for (let i = 0; i < 12; i++) y = line + (this.airPeak + reach) * Math.min(1 / Math.cos(LEAN_FROM), Math.hypot(1, y / flat));
    return Math.max(0, y - rest);
  }

  /** CAMX.fall.level: the lens's height over the eye (m), at `share` of the arm, from which the highest pose stands
   *  `frame.peak` degrees under the crosshair at the view's pitch now: the card as it is drawn from there, its stretch
   *  and its lean (render/framing.ts cardPoint), the height found by halving */
  private overHead(share: number): number {
    const pitch = (this.neutral + this.userPitch) * D2R, flat = Math.max(0.05, this.backWant * share * Math.cos(this.elevation(this.userPitch) * D2R));
    const down = Math.tan(Math.min(1.4, pitch + Math.min(this.x.frame.peak, this.sideNow) * D2R)), H = this.topPose;
    let lo = 0, hi = 8 * H + flat * Math.max(0, down);
    for (let i = 0; i < 18; i++) {
      const y = (lo + hi) / 2, el = Math.atan2(y, flat), h = H * Math.min(1 / Math.cos(LEAN_FROM), 1 / Math.cos(el)), ex = Math.max(0, el - LEAN_FROM);
      if (y < h * Math.cos(ex) + (flat + h * Math.sin(ex)) * down) lo = y; else hi = y;
    }
    return hi - this.eyeH;
  }

  /** CAMX.fall: the lens's landing. From `ease` s before the feet touch down it follows the cubic that meets its resting
   *  height at rest `ease` s after, solved again every frame from where it is and how fast it goes, so a landing that
   *  comes sooner, later or higher bends the path and never breaks it. The lens stands over its place meanwhile (the body
   *  sinks a little in the picture, away from the crosshair), never under it */
  private land(f: Rig3DFrame, F: NonNullable<Rig3DFrame['fall']>, dt: number) {
    const X = this.x.fall, place = f.y + this.airRise, y0 = this.lensY, v0 = this.lensV;
    if (this.fresh || !(dt > 0) || Math.abs(place - y0) > 4) { if (dt > 0 || this.fresh) { this.lensY = place; this.lensV = this.sag = this.sagV = this.landing = 0; } return; }
    let left = 0, ground = f.y; // s until the lens rests, and the feet's height then
    // the sim says "on the ground" one tick after the feet are down: until then the body is at rest and not yet grounded
    const down = f.grounded || (F.vy === 0 && this.landing > 0);
    const last = down && this.landing > 0; // the frame a landing runs out in still takes its last step
    if (!f.grounded && F.vy < 0) {
      const v = -F.vy, hit = (g: number) => (g === -Infinity ? Infinity : (Math.sqrt(v * v + 2 * F.gravity * Math.max(0, f.y - g)) - v) / F.gravity);
      let t = hit(f.support ?? -Infinity);
      // the ground where the body will be then. Higher ground counts only where the body is over it by the time it has
      // fallen to its height: otherwise that is a wall's top, and the body falls along the wall
      if (t < 2 * X.ease) {
        const at = (t: number) => F.under(f.x + this.vx * t, f.y, f.z + this.vz * t), g = at(t), tg = hit(g);
        if (g > -Infinity && (g <= f.support! + 0.02 || at(tg) >= g - 0.02)) { ground = g; t = tg; } else ground = f.support!;
      }
      const T = Math.min(X.ease, (4 * Math.tan(X.sag * D2R) * this.boomUsed) / Math.max(v, 1e-3));
      if (t < T) { left = t + T; this.landing = left; }
    } else if (down) left = this.landing = Math.max(0, this.landing - dt);
    if (left > 0 || last) {
      // the cubic from the last frame's height and speed to rest at `ground`, over what was left then; shorter where a
      // longer one would dip under it
      const H = Math.max(0, y0 - ground), T = Math.min(left + dt, v0 < 0 ? (3 * H) / -v0 : Infinity), s = T > dt ? dt / T : 1;
      const y = ground + H * (1 - 3 * s * s + 2 * s * s * s) + v0 * T * (s - 2 * s * s + s * s * s);
      this.lensV = T > dt ? (H * (6 * s * s - 6 * s)) / T + v0 * (1 - 4 * s + 3 * s * s) : 0;
      this.sag = Math.max(0, y - place); this.sagV = this.lensV - (place - this.placeY) / dt;
    } else {
      this.landing = 0;
      [this.sag, this.sagV] = this.sag > 1e-4 ? smoothDamp(this.sag, 0, this.sagV, 0.05, dt) : [0, 0];
      if (this.sag <= 0) this.sag = this.sagV = 0;
      this.lensV = (place + this.sag - y0) / dt;
    }
    this.lensY = place + this.sag; this.placeY = place;
  }
  private placeY = 0;
  /** CAMX.fall: the lens holds its place on the arm through a short cut of it, now or ahead */
  private holding = false;
  private airT = 0; private clock = 0; private fell = false;
  /** CAMX.fall: the rise over the lens's place in use (m), that place's height, and whether the rise is still catching up */
  private riseUsed = 0; private riseBase = 0; private riseHeld = false;
  private falling: { vy: number; gravity: number; ground: number; radius: number } | null = null;

  /** the law for the body framed (rigLaw) */
  private law(f: Rig3DFrame, mirror = false): Pick<IdealArm, 'back' | 'shoulder' | 'top'> {
    this.distanceBy = null; this.fitted = false; this.sideWant = this.x.frame.side;
    if (!this.x.on) return rigLaw(f.outline, f.height, f.law);
    // TW3: the distance row is the law's share (followDistance never goes past the far bound); the left shoulder frames
    // the outline mirrored, so its left edge stands the keep-out's side right of the crosshair
    // the size law (CAMX.size): `distance` × the far bound of a body `reference` m tall × (height / reference)^exponent,
    // as a share of this body's own far bound, never past it (exponent 1: today's proportional law)
    // the framing rows (CAMX.frame): the far bound's k and min (its top stays FRAMING's 9 m: the maps are sized for it),
    // the crosshair gap and the side and width rules; at their starting values each is today's number
    const X = this.x, FR = X.frame;
    const Fx: Framing = { ...FRAMING, law: { ...FRAMING.law, k: FR.k, min: Math.min(FR.min, FRAMING.law.max) }, reticle: { ...FRAMING.reticle, side: FR.side } };
    const Z = X.size, p = Z.exponent;
    const share = p === 1 ? X.distance : (X.distance * cameraDistance(Z.reference, Fx) * Math.pow(f.height / Z.reference, p)) / cameraDistance(f.height, Fx);
    if (FR.centred) {
      // A zero shoulder cap in followDistance would force every body to its far limit to fit a side gap.
      const o = f.outline, far = cameraDistance(f.height, Fx);
      const B = FR.fit ? o.body : undefined, size = B ? seenSize(B, FR.shape) : o.top + (o.drop ?? 0);
      // fitted, a body bigger than the reference is seen from fewer of its sizes away, with its head nearer the crosshair
      const near = B ? Math.pow(Math.max(1, size / REFERENCE_SIZE), -FR.grow) : 1;
      this.sideWant = FR.side * near;
      const tall = FR.tall * size * near * (p === 1 ? 1 : Math.pow(f.height / Z.reference, p - 1)), wide = FR.wide * (o.left + o.right);
      const want = Math.max(far * share, wide, tall), back = Math.min(far, want);
      this.distanceBy = want >= far ? 'Far limit' : want === tall ? 'Room when centred' : want === wide ? 'Room for wide Pokémon' : 'Distance';
      let top = FR.standing || B ? o.stand ?? o.top : o.top;
      if (B) {
        // the standing head stands the gap under the crosshair; the line moves up (the picture down) by what the highest
        // walking pose would pass `peak` by, both angles as the card's stretch draws them at the starting angle
        this.fitted = true;
        const p = X.look.neutral * D2R, e = p + this.sideWant * D2R, room = back * Math.cos(e) * (Math.tan(e) - Math.tan(p + Math.min(FR.peak, this.sideWant) * D2R));
        top = Math.max(top, B.peak - room * Math.cos(Math.min(LEAN_FROM, e + Math.asin(clamp(B.peak / back, 0, 1)))));
        this.topWant = this.airPeak = B.peak; this.airDrop = B.drop;
        if (FR.crown > 0) {
          // over the typical head: what reaches higher for a moment, or beside the middle, may pass the crosshair, where
          // the soft circle keeps the view clear. The gap comes from the lens's height over the head in metres: the
          // reference body's, growing with the distance to the power 1 − level, never under `peak`
          const D0 = FR.tall * REFERENCE_SIZE, over = D0 * Math.tan(p + FR.side * D2R) * Math.pow(back / D0, 1 - clamp(FR.level, 0, 1));
          this.sideWant = back > D0 ? Math.max(Math.min(FR.peak, FR.side), Math.atan(over / back) / D2R - X.look.neutral) : FR.side;
          top = this.airPeak = crownAt(B, FR.crown);
        }
      }
      return { back, shoulder: back * Math.tan(FR.across * D2R), top };
    }
    const L = { ...(f.law ?? FRAMING.law), share: clamp(share, 0, 1), wide: FR.wide, shoulderMax: FR.shoulderMax };
    const o = mirror ? { ...f.outline, left: f.outline.right, right: f.outline.left } : f.outline;
    return rigLaw(o, f.height, L, Fx, { ...CFG.reticle, side: FR.side });
  }

  /** TW3: the anchors the experiment camera's lens follows (rules/camx.ts): the horizontal spring, the follow-through
   *  (a slower spring held within `follow.most` of the feet) and the height (on the ground, in the air, the landing's
   *  catch). Their offset from the feet is the lens's offset, applied in compose after the arm, cut by the world there.
   *  A dial off follows today's rule: 1:1 across the ground and in the air, today's step smoothing up and down */
  private follow(f: Rig3DFrame, dt: number, grounded0: boolean) {
    const X = this.x;
    if (this.fresh || Math.hypot(f.x - this.ah[0], f.z - this.ah[1]) > 4 || Math.abs(f.y - this.ay) > 4) { this.syncAnchors(f.x, f.y, f.z); return; }
    const feet = [f.x, f.z];
    for (let i = 0; i < 2; i++) {
      if (X.horizontal.on && X.horizontal.time > 0) [this.ah[i], this.ahV[i]] = smoothDamp(this.ah[i], feet[i], this.ahV[i], X.horizontal.time, dt);
      else { this.ah[i] = feet[i]; this.ahV[i] = 0; }
      if (X.follow.on && X.follow.most > 0) [this.af[i], this.afV[i]] = smoothDamp(this.af[i], feet[i], this.afV[i], Math.max(0.01, X.follow.settle), dt);
      else { this.af[i] = feet[i]; this.afV[i] = 0; }
    }
    // the follow-through trails at most `most` m
    const tx = this.af[0] - f.x, tz = this.af[1] - f.z, tl = Math.hypot(tx, tz), most = Math.max(0, X.follow.most);
    if (tl > most) { const k = most / tl; this.af[0] = f.x + tx * k; this.af[1] = f.z + tz * k; this.afV[0] *= k; this.afV[1] *= k; }
    // the height: the landing's catch for a while after touching down, then the ground's spring; in the air the air's
    if (f.grounded && !grounded0) this.landT = 4 * Math.max(0, X.air.landing);
    const air = !f.grounded;
    const T = air ? (X.air.on ? X.air.air : -1) : this.landT > 0 && X.air.on ? X.air.landing : X.vertical.on ? X.vertical.time : -1;
    if (T > 0) [this.ay, this.ayV] = smoothDamp(this.ay, f.y, this.ayV, T, dt);
    else if (T === 0) { this.ay = f.y; this.ayV = 0; }
    else { this.ay = f.y + this.stepY; this.ayV = 0; }
    if (!air) { this.landT -= dt; if (Math.abs(this.ay - f.y) < 0.01) this.landT = 0; }
    this.offset[0] = this.ah[0] - f.x + this.af[0] - f.x; this.offset[1] = this.ay - f.y; this.offset[2] = this.ah[1] - f.z + this.af[1] - f.z;
  }

  /** TW3 (D57 item 3, "Try both live"): near a wall on the right, the swap to the left shoulder. The room each shoulder
   *  has is the share of it the eye reaches (RigProbe.reach); a swap waits for the room to hold `wall.hold` s, and the
   *  side then moves across over `wall.transition` s. With the switch at "move in", the right shoulder comes in as today */
  private swap(P: RigProbe | null, ox: number, oy: number, oz: number, rx: number, rz: number, dt: number) {
    const W = this.x.wall, on = W.swap >= 0.5 && !!P;
    let want = false;
    if (on) {
      const room = (dx: number, dz: number, len: number) => (len > 1e-6 ? clamp((P!.reach ? P!.reach(ox, oy, oz, dx, 0, dz, len) : P!.free(ox, oy, oz, dx, 0, dz, len)) / len, 0, 1) : 1);
      const r = room(rx, rz, this.shoulderWant), l = room(-rx, -rz, this.shoulderWantL);
      want = this.swapped ? !(r >= W.backRoom) : r < W.swapRoom && l > r;
    }
    if (!on) { this.swapped = false; this.swapT = 0; }
    else if (want !== this.swapped) { if (dt > 0 && (this.swapT += dt) >= W.hold) { this.swapped = want; this.swapT = 0; } }
    else this.swapT = 0;
    const goal = this.swapped ? -1 : 1, step = (2 / Math.max(0.01, W.transition)) * dt;
    this.side = goal > this.side ? Math.min(goal, this.side + step) : Math.max(goal, this.side - step);
  }

  /** TW3: the share of the own body's sample points (CAMX.samples, on its front toward the lens, as TW1's card depth puts
   *  the picture) that a solid the lens does not pass hides from the lens at L */
  private hiddenFrom(P: RigProbe, L: readonly number[], ox: number, fy: number, oz: number, rx: number, rz: number): number {
    if (!P.sees) return 0;
    const S = this.x.samples, R = this.bodyR, H = this.bodyH;
    let tx = L[0] - ox, tz = L[2] - oz;
    const tl = Math.hypot(tx, tz);
    if (tl > 1e-6) { tx /= tl; tz /= tl; } else { tx = 0; tz = 0; }
    let n = 0;
    for (const [a, u] of S) {
      const x = ox + rx * R * a + tx * R, y = fy + u * H, z = oz + rz * R * a + tz * R;
      if (!P.sees(L[0], L[1], L[2], x, y, z)) n++;
    }
    return S.length ? n / S.length : 0;
  }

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
      ...(this.x.on ? { lensPass: 0 as const } : {}),
    });
  }
}
