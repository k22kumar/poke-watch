// The game's camera rig (docs/CAMERA.md "The game's camera"; the owner's choice of 2026-12-30, ROADMAP D69), for the
// three.js scene. Pure maths: no GL, no DOM, never writes the sim, so it runs under Node (tests/rig3d.test.ts,
// scripts/rigstats.ts).
//
// One rule frames every body, from its own data: the anatomy table's height and eye (src/rules/anatomy.ts), its picture
// as seen from behind (render/framing.ts SeenBody) and the camera's values (src/rules/camera.ts CAMERA). Nothing is tuned
// per Pokémon.
//
//   origin  O = the feet + the anatomical eye, on the body's axis, pulled down under an overhang
//   arm     behind the body on its axis, at the distance the body's size asks for (law), never past the far bound the
//           maps are sized for (rules/framing.ts FRAMING.farMax). Its height puts the typical head `frame.side` degrees
//           under the crosshair at the starting angle, less for a body seen from farther away, and orbits that head as the
//           view turns up and down (armFor). `frame.across` moves the lens sideways; it is 0
//           With CAMERA.clear on it stands higher, by one fixed height per body (clear, render/clearview.ts)
//   lens    O + the free share of the arm + the offsets below; the view = the player's yaw and pitch, nothing else
//
// The world cuts the arm (RigProbe): a lens keeps its clearance from everything that stops a shot (rules/camera.ts
// obstructionOf). The arm comes in to what the world leaves free and eases back out over `obstacle.out` s once there has
// been room for `obstacle.hold` s. Coming in moves the lens toward the eye, so a camera that has to come all the way in
// ends at the sight origin: it never shows more than the eye sees (Q15c). The lens moves as one point (LensShare; task CE,
// docs/RENDER3D.md "Enclosed places"), at `obstacle.in` m/s, and hops only where that point is blocked or hidden from the
// eye (RigProbe.sees), to the nearest good point.
//
// Tight spaces (the owner, 2026-12-30: "ease the camera in before it would jump and ease it back out once there's room";
// `tight`): the body's way and the view's turn are looked along `aheadTime` s on, and the lens is in place before a wall, a
// corner or a roof would cut the arm. Under a roof the arm goes down below it (`under`), so the camera keeps its distance.
// The player's view (yaw, pitch, field of view) is never touched by any of it.
//
// Offsets, applied last and cut so they never take the lens into a solid or behind one:
//   steps       the stair smoothing (CHASE_CONFIG.step); every probe starts from the feet as the sim has them, and the
//               offset never takes the lens into a solid's clearance or the origin under the feet (task CT)
//   the air     the card rises by its reach under the feet (render/airfeet.ts) and the lens with it; a fall ends in a
//               landing that slows down (land), and a ledge that will cut the arm is seen coming (compose, `fall.ahead`)
//   in view     where a solid hides the body, the nearest place that sees it (keepInView, D57 item 2)
//   springs     the smoothing dials, off as shipped: the lens is locked to the body
// Every sim query rides the feet 1:1 (CL-Q3). Nothing depends on enemies, combat, speed or the direction the Pokémon
// moves in.
import { smoothLift } from './airfeet';
import { FRAMING, cameraDistance } from '../rules/framing';
import { CHASE_CONFIG, RETICLE_Y, armElevation, lookPitchRange, smoothDamp, type ChaseSettings, type ViewSample } from './camera';
import { clearRise, coverOfAttack, type BodyProfile, type FollowView, type Motion } from './clearview';
import { crownAt, LEAN_FROM, seenSize, type KeepOut, type Outline, type CrosshairZone } from './framing';
import { CAMERA, HEIGHT_MAX, type CameraValues } from '../rules/camera';

/** the rig's own fixed numbers (the camera's values are CAMERA's; the orbit and the step are CHASE_CONFIG's) */
export const RIG3D = {
  /** held in or easing out, a lens within the clearance of a solid beside the arm goes on out to the first clear
   *  point: looked for every `outStep` m of arm, in at most `outSteps` tests (the last is the wanted point, which is clear) */
  outStep: 0.05, outSteps: 16,
  /** the sideways offsets tried when the arm is pulled in, as shares of what the eye reaches along it, the full one
   *  first (task CT; each try costs one arm probe, and only frames with the arm pulled in try more than one) */
  sideTries: [1, 0.75, 0.5, 0.25, 0] as readonly number[],
  /** the lowest the origin is pulled down to under an overhang (m over the feet) */
  minOrigin: 0.05,
  /** the look ahead (CAMERA.ahead): the view's turn and the body's move are each measured over the last frames, smoothed
   *  with this time constant (s) */
  aheadSmooth: 0.05,
  /** the look ahead runs only for a turn of at least `aheadMinTurn` rad or a move of at least `aheadMinMove` m over
   *  CAMERA.aheadTime s; a feet speed over `snapSpeed` m/s is a respawn or a snap, not a move, and is not looked ahead along */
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
   *  clearance from every solid that stops shots. 0 when it cannot leave */
  free(ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, len: number): number;
  /** how far (m, at most `len`) the eye reaches from (ox, oy, oz) along the unit (dx, dy, dz) before a solid that
   *  stops shots, less a small margin; no lens clearance (the hand of a sideways offset, task CT). Absent: `free` stands in */
  reach?(ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, len: number): number;
  /** the first solid straight up from the point, within `len` m: its distance, or `len` */
  up(ox: number, oy: number, oz: number, len: number): number;
  /** would a lens at the point clip a solid that stops shots? */
  near(x: number, y: number, z: number): boolean;
  /** does the eye at (ox, oy, oz) see the point (x, y, z): no solid that stops shots between them (task CE: a lens a solid hides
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
  /** the sprite's outline as drawn (render/framing.ts Outline; classOutline until the art is measured) */
  outline: Outline;
  /** the body's footprint radius (m): the sample points on its front; absent: a third of its height */
  radius?: number;
  /** the height (m) of what is under the feet; absent: the lens does not follow the card's rise in the air */
  support?: number;
  /** the body's fall (CAMERA.fall; absent: no landing or fall ahead): its upward speed (m/s), the gravity (m/s²) and the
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

/** the reference body's seen size (m): Charmander's (render/framing.ts seenSize): where the view starts to come
 *  closer to a big body, and what its see-through distances are for */
export const REFERENCE_SIZE = 1.038;
/** CAMERA.fall: the keep-in-view rise eases up over about this long (s) instead of moving at the obstacle dial's full speed */
const KEEP_RISE = 0.1;
/** CAMERA.fall: the fall ahead reads the arm every SAMPLE s, and for LANDED s after landing */
const SAMPLE = 0.05, LANDED = 0.25;
/** CAMERA.fall: the lens holds its place through a cut of the arm of at most this many samples, where it stands clear of every
 *  solid all the way, with this much (m) to spare below it when it decides */
const HELD = 2, HOLD_SPARE = 0.1;
/** CAMERA.fall: how fast the lens is raised over the head once the body has landed (m/s) */
const LANDED_RISE = 4;
/** CAMERA.fall: how high over the feet (m) a solid ahead is a wall that stops the body: over the tallest step it walks up */
const WALL_AT = 0.7;
/** CAMERA.ahead: ground this much lower (m) from one sample to the next is an edge the body falls off, not stairs or a slope
 *  it walks down (STAIR m down for each m on, however fast it goes): its way over the edge is the fall ahead's */
const STEP_OFF = 0.3, STAIR = 0.9;
/** tight: a cut that comes within this many seconds is met even where that brings the lens close enough to fade the body */
const SURE = 0.1;
/** CAMERA.fall: the head stays this far over the picture's lower edge (rad) */
const HEAD_IN = 6 * Math.PI / 180;
/** CAMERA.under: a lowered arm is taken where it leaves at least this much more of it (share) than the camera's own angle */
const LOW_GAIN = 0.05;
/** CAMERA.ahead: the fastest the lens comes in for a cut seen ahead (m/s): under 0.5 m in a frame of 1/60 s */
const RUSH = 20;
/** CAMERA.ahead: on its way in for a cut seen ahead, a lens that meets a corner goes on in past it where that is at most this
 *  far (m), rather than back out round it */
const PAST_IN = 0.42, PAST_STEPS = 6;
/** CAMERA.ahead: the lens is in place this long (s) before the cut */
const LEAD = 0.05;
/** CAMERA.under: the arm goes down along this time constant (s) while nothing cuts it yet */
const LOWER = 0.05;
/** CAMERA.under: the way in is looked along where the look ahead asks for this much less of the arm (share) or more */
const WAY_IN = 0.02;
/** CAMERA.under: the crosshair passes the body at this share of its eye's height or over */
const CROSS_AT = 0.4;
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

/** The lens's place on the arm as two shares (task CE): of the sideways offset (`a`) and of the arm (`b`), so the lens is
 *  O + right × offset × a + arm × b. The two move together, as one point: coming in, the lens travels straight toward
 *  its target at most `obstacle.in` m/s, and hops only where that point is blocked (within the clearance of a solid) or
 *  hidden from the eye, to the nearest good point on the way to the wanted lens; going out, each share eases back out
 *  after `hold` s of room over `out` s */
class LensShare {
  a = 1; b = 1; private va = 0; private vb = 0; private roomA = 0; private roomB = 0;
  /** what the last set() did (RIG_MOVE's glide, hop, out and held bits) */
  did = 0;
  /** `ta`, `tb`: the target (the wanted lens, or less where the look ahead asks); `wa`, `wb`: the wanted lens, good by
   *  construction (the last point of every search). `ms`, `ml`: metres of lens per unit of a and of b (the
   *  offset's and the arm's lengths); `pt(a, b)` the lens there; `bad(a, b)`: is the lens there blocked or hidden? */
  set(ta: number, tb: number, wa: number, wb: number, dt: number, snap: boolean, ms: number, ml: number,
    pt: (a: number, b: number) => [number, number, number], bad: ((a: number, b: number) => boolean) | null,
    gap: (p: readonly number[]) => number, fadeFrom: number, OB: CameraValues['obstacle']) {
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
        // the look ahead's step would leave the lens blocked or hidden here, where it stands clear: a corner that PAST_IN
        // takes it past is passed in one step, before it grows (never nearer the body than where it starts to fade);
        // before a wider one the lens holds its place
        const m = Math.hypot(this.a * ms, this.b * ml), most = Math.min(1, PAST_IN / Math.max(1e-6, m)), floor = Math.min(gap(pt(wa, wb)), fadeFrom);
        let past = 0;
        if (dt > 0) for (let i = 1; i <= PAST_STEPS && !past; i++) { const q = (most * i) / PAST_STEPS; if (!bad(this.a * (1 - q), this.b * (1 - q)) && gap(pt(this.a * (1 - q), this.b * (1 - q))) >= floor) past = q; }
        na = this.a * (1 - past); nb = this.b * (1 - past);
        if (!past) this.did |= RIG_MOVE.held;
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
        const early = aheadOnly && (inA || inB);
        if (early || ((inA || inB || bad(this.a, this.b)) && qd > RIG3D.outStep)) {
          const [ea, eb, ed] = first(0, 0);
          if ((ed < qd || (early && ed <= PAST_IN)) && !bad(ea, eb) && gap(pt(ea, eb)) >= Math.min(gap(pt(wa, wb)), fadeFrom) - 1e-6) [qa, qb, qd] = [ea, eb, ed];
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
  fov = CAMERA.fov * D2R; viewPitch = CAMERA.look.neutral * D2R;
  /** the origin O (the eye on the body's axis, after the overhang pull-down) */
  origin: [number, number, number] = [0, 0, 0];
  /** the law's distance and sideways offset for the body framed (eased when the squad tags another body in) */
  backWant = 3.5; shoulderWant = 1; eyeH = 0.9; bodyH = 1; cornerTop = 1;
  /** in use: the back distance and the sideways offset (m) */
  boomUsed = 3.5; shoulderUsed = 1;
  /** the near plane for the body framed (RIG3D.nearFrac): the renderer projects with it */
  get near() { return clamp(RIG3D.nearFrac * this.eyeH, RIG3D.nearMin, this.x.clearance); }
  /** the arm's elevation (rad) for a pitch offset `up` (deg): the view's, the head's gap under the crosshair on it */
  private elevation(up: number): number { return armElevation(this.x.look.neutral + up, this.sideNow) * D2R; }
  /** the region round the crosshair the own Pokémon goes see-through in with the soft circle off (deg), and how much of
   *  that it does (0..1) */
  get keepOut(): KeepOut & { strength: number } {
    const F = this.x.fade;
    return { side: CFG.reticle.side, below: F.below, strength: F.strength };
  }
  /** the soft circle round the crosshair (CAMERA.fade.zone), widened by `open` degrees; null where the whole picture fades */
  zone(open = 0): CrosshairZone | null {
    const F = this.x.fade;
    return F.zone ? { inner: F.inner + open, outer: Math.max(F.inner, F.outer) + open, clear: F.strength } : null;
  }
  /** the own Pokémon's see-through for a lens `gap` m from it (CAMERA.fade): none from `from` m, rising to three quarters
   *  at `mid` m, then to 95 %. The two are the reference body's and scale with the distance, so every body starts to fade
   *  at the same size on the screen */
  ownFade(gap: number): number {
    const k = this.backWant / (this.x.frame.tall * REFERENCE_SIZE);
    const F = this.x.fade.from * k, M = Math.min(this.x.fade.mid * k, F - 0.01);
    return gap >= M ? Math.min(0.75, Math.max(0, (F - gap) / (F - M))) : Math.min(0.95, 0.75 + (M - gap) / (0.15 * k) * 0.2);
  }
  /** the lens's distance to the body (m): the fade reads it */
  lensGap = 3.5;
  /** frames on which the arm or the sideways offset was shorter than wanted (a diagnostic, scripts/rigstats.ts) */
  pulled = false;
  /** RIG_MOVE bits set by every compose since the caller last cleared it (a diagnostic; task CE) */
  moves = 0;
  /** the last compose's wanted shares and its target (sideways offset, arm; a diagnostic; task CE) */
  wanted: [number, number, number, number] = [1, 1, 1, 1];
  private lens = new LensShare();
  /** the view's turn (rad/s of yaw) and the feet's move (m/s), smoothed (RIG3D.aheadSmooth) */
  private yawRate = 0; private pitchRate = 0; private lastPitch = 0; private vx = 0; private vy = 0; private vz = 0; private turned = 0; private lastX = 0; private lastY = 0; private lastZ = 0;
  private stepY = 0; private ly = 0; private lGround = false;
  /** the feet as the sim has them (no stair offset): every probe starts from here (task CT) */
  private fy = 0;
  private probe: RigProbe | null = null;
  private ready = false; private fresh = false; private sizeSet = false;
  private sizeV = [0, 0, 0, 0, 0, 0, 0, 0];
  /** the gap between the head and the crosshair in use (degrees): the row, less for a body seen from farther away */
  private sideNow = 0; private sideWant = 0;
  /** CAMERA.clear: how far the lens is raised so the body does not cover the crosshair (m; eased when the body changes), the height
   *  wanted, the motions that cover it all the same, the place the lens follows from on open ground at the starting angle, and
   *  what these were worked out for */
  raised = 0; private raiseWant = 0; private past: readonly Motion[] = []; private followAt: FollowView | null = null; private clearKey: unknown[] = [];
  /** the highest pose, the head the lens stands over (the same, or the typical one with `frame.crown`) and the
   *  reach under the feet (m), and the lens's rise in the air with the feet it was at */
  private topPose = 0; private topWant = 0; private airPeak = 0; private airDrop = 0; private airRise = 0; private airY = NaN; private airLift = 0;
  /** CAMERA.fall: how far the lens stands over its place above the feet (m) while it lands, that height and its speed, what
   *  is left of the landing (s), and the arm's share the fall ahead leaves */
  private sag = 0; private sagV = 0; private lensY = 0; private lensV = 0; private landing = 0;
  /** the row that sets the distance now (the live values show it) */
  distanceBy = '';
  /** the camera's values (rules/camera.ts CAMERA, by reference; a test may give its own) */
  x: CameraValues = CAMERA;
  /** the view's turn as the input asks it (the view follows it through the rotation dial) and the follow's speeds */
  private yawIn = Math.PI; private pitchIn = 0; private yawV = 0; private pitchV = 0;
  /** the anchors the lens follows (the horizontal spring, the follow-through, the height) and their speeds; the
   *  landing catch's time left */
  private ah = [0, 0]; private ahV = [0, 0]; private af = [0, 0]; private afV = [0, 0]; private ay = 0; private ayV = 0; private landT = 0;
  /** the lens's offset from its place on the arm this frame (m), before the world's cut (a diagnostic) */
  offset: [number, number, number] = [0, 0, 0];
  /** the share of the offset the world left (1: all of it; a diagnostic) */
  offsetKept = 1; private offsetUsed = 0;
  /** keeping the own Pokémon in view (D57 item 2): on, its timer, the rise (m) wanted and in use */
  keeping = false; private keepT = 0; private liftWant = 0; lift = 0; private liftV = 0;
  /** the share of the own body's sample points hidden from the lens by geometry that stops the lens, after the
   *  camera has moved (the silhouette's threshold reads it) */
  ownHidden = 0;
  /** the own silhouette's strength 0..1 (D61 item 3) */
  silhouette = 0; private silOn = false;
  /** the body's footprint radius (m), for its sample points */
  private bodyR = 0.3;

  /** the stair offset the sprite is drawn with: all of it up to step.sprite × the head's height */
  get spriteStep() {
    // with the vertical dial on at 0 s (no step smoothing) the Pokémon's picture rides its feet too
    if (this.x.vertical.on && this.x.vertical.time === 0) return 0;
    const m = Math.min(CFG.step.max, CFG.step.sprite * this.cornerTop); return clamp(this.stepY, -m, m);
  }
  get stepOffset() { return this.stepY; }

  snapTo(x: number, y: number, z: number, yaw = this.yaw) {
    this.px = x; this.py = y; this.pz = z; this.fy = y; this.yaw = yaw; this.ready = true;
    this.stepY = 0; this.ly = y; this.lGround = false; this.fresh = true; this.sizeSet = false; this.sizeV.fill(0);
    this.yawRate = this.pitchRate = this.vx = this.vy = this.vz = this.turned = 0; this.lastPitch = this.userPitch; this.lastX = x; this.lastY = y; this.lastZ = z;
    this.yawIn = yaw; this.pitchIn = this.userPitch; this.yawV = this.pitchV = 0;
    this.syncAnchors(x, y, z);
    this.low = this.lowV = this.lowRoom = 0;
    this.keeping = false; this.keepT = 0; this.liftWant = this.lift = this.liftV = 0; this.silOn = false; this.silhouette = 0;
  }

  resetLook() { this.userPitch = 0; this.pitchIn = 0; this.pitchV = 0; }

  /** the anchors on the feet, at rest */
  private syncAnchors(x: number, y: number, z: number) {
    this.ah[0] = this.af[0] = x; this.ah[1] = this.af[1] = z; this.ay = y + this.stepY;
    this.ahV[0] = this.ahV[1] = this.afV[0] = this.afV[1] = this.ayV = 0; this.landT = 0;
    this.offset[0] = this.offset[2] = 0; this.offset[1] = this.stepY;
  }

  /** is the rotation dial smoothing the view's turn? */
  private get turnSmooth() { const X = this.x; return X.rotation.on && X.rotation.time > 0; }

  /** one drawn frame */
  update(f: Rig3DFrame, opt: ChaseSettings = { fovOffset: this.fovOffset }) {
    if (!this.ready) this.snapTo(f.x, f.y, f.z);
    const dt = clamp(f.dt, 0, 0.25);
    this.fovOffset = clamp(opt.fovOffset, -10, 12);
    const band = lookPitchRange(this.x.look);
    if (this.turnSmooth) {
      // the rotation dial: the input moves the view wanted; the view follows it through a spring (never the other way:
      // the aim reads the view as drawn, so the crosshair aims from the camera the player sees)
      const T = this.x.rotation.time;
      this.yawIn = wrap(this.yawIn - f.lookYaw);
      this.pitchIn = clamp(this.pitchIn + f.lookPitch / D2R, band[0], band[1]);
      let ny: number;
      [ny, this.yawV] = smoothDamp(this.yaw, this.yaw + wrap(this.yawIn - this.yaw), this.yawV, T, dt);
      this.yaw = wrap(ny);
      [this.userPitch, this.pitchV] = smoothDamp(this.userPitch, this.pitchIn, this.pitchV, T, dt);
      this.userPitch = clamp(this.userPitch, band[0], band[1]);
    } else {
      this.yaw = wrap(this.yaw - f.lookYaw);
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
    this.follow(f, dt, grounded0);
    // the view's turn and the feet's move, for the look ahead and the fall ahead, smoothed over aheadSmooth s
    this.turned -= f.lookYaw;
    if (dt > 0 && !this.fresh) {
      const q = 1 - Math.exp(-dt / Math.max(1e-6, RIG3D.aheadSmooth));
      let vx = (f.x - this.lastX) / dt, vz = (f.z - this.lastZ) / dt, vy = (f.y - this.lastY) / dt;
      if (Math.hypot(vx, vy, vz) > RIG3D.snapSpeed) vx = vy = vz = 0; // a respawn or a snap, not a move
      this.yawRate += (this.turned / dt - this.yawRate) * q; this.pitchRate += ((this.userPitch - this.lastPitch) / dt - this.pitchRate) * q; this.vx += (vx - this.vx) * q; this.vy += (vy - this.vy) * q; this.vz += (vz - this.vz) * q;
    } else if (this.fresh) this.yawRate = this.pitchRate = this.vx = this.vy = this.vz = 0;
    this.turned = 0; this.lastPitch = this.userPitch; this.lastX = f.x; this.lastY = f.y; this.lastZ = f.z;
    // the law for this body, eased over CHASE_CONFIG.settle when the body changes (a tag, an evolution)
    const sh = this.law(f), D = sh.back, V = this.sizeV, st = CFG.settle;
    if (!this.sizeSet) { this.backWant = D; this.shoulderWant = sh.shoulder; this.eyeH = f.eye; this.bodyH = f.height; this.cornerTop = sh.top; this.sideNow = this.sideWant; this.topPose = this.topWant; this.raised = this.raiseWant; this.sizeSet = true; }
    else {
      [this.backWant, V[0]] = smoothDamp(this.backWant, D, V[0], st, dt); [this.shoulderWant, V[1]] = smoothDamp(this.shoulderWant, sh.shoulder, V[1], st, dt);
      [this.eyeH, V[2]] = smoothDamp(this.eyeH, f.eye, V[2], st, dt); [this.bodyH, V[3]] = smoothDamp(this.bodyH, f.height, V[3], st, dt);
      [this.cornerTop, V[4]] = smoothDamp(this.cornerTop, sh.top, V[4], st, dt); [this.sideNow, V[5]] = smoothDamp(this.sideNow, this.sideWant, V[5], st, dt); [this.topPose, V[6]] = smoothDamp(this.topPose, this.topWant, V[6], st, dt);
      [this.raised, V[7]] = smoothDamp(this.raised, this.raiseWant, V[7], st, dt);
      if (this.raiseWant === 0 && this.raised < 1e-4) this.raised = V[7] = 0;
    }
    this.bodyR = f.radius ?? f.height / 3;
    // In the air the card rises by its reach under the feet (render/airfeet.ts), and the lens rises with it as
    // far as keeps the highest pose `frame.peak` degrees under the crosshair at the starting angle. Going up it never
    // moves faster than the feet do, so it holds level when the body walks off an edge; on the ground it is 0 (eased at
    // the step's speed), so steps are smoothed as they are without it
    this.fell = !this.fresh && f.y < this.airY - 1e-6;
    if (f.support !== undefined) {
      const smooth = this.x.fall.on;
      this.airLift = smooth && !f.grounded ? smoothLift(this.airLift, this.fresh ? NaN : this.airY, f.y, f.support, this.airDrop, dt, { span: this.liftSpan, share: this.x.fall.share }) : 0;
      const reach = smooth ? this.airLift : f.grounded ? 0 : clamp(f.y - f.support, 0, this.airDrop), want = reach > 0 ? this.airNeed(reach) : 0;
      const d = this.fresh ? 0 : Math.abs(f.y - this.airY);
      this.airRise = this.fresh ? want : want > this.airRise ? Math.min(want, this.airRise + d) : Math.max(want, this.airRise - d - S.rate * dt);
      this.airY = f.y; this.offset[1] += this.airRise;
    } else { this.airRise = this.airLift = 0; this.airY = f.y; }
    if (this.x.fall.on && f.fall) { this.land(f, f.fall, dt); this.offset[1] += this.sag; }
    else {
      // the lens's own height and speed, so the switch can be turned on in the middle of a fall
      const place = f.y + this.airRise;
      if (dt > 0) this.lensV = this.fresh ? 0 : (place - this.lensY) / dt;
      this.sag = this.sagV = this.landing = 0; this.lensY = this.placeY = place;
    }
    this.px = f.x; this.py = f.y + this.stepY; this.pz = f.z; this.fy = f.y;
    this.groundAt = f.fall?.under ?? null;
    this.probe = f.probe;
    // the fall ahead (compose): while the body is in the air, and for a moment after it lands
    this.clock += dt;
    this.airT = f.grounded ? this.airT - dt : LANDED;
    this.falling = f.fall && f.support !== undefined && this.airT > 0 ? { vy: f.grounded ? 0 : f.fall.vy, gravity: f.fall.gravity, ground: f.support, radius: f.radius ?? 0 } : null;
    this.fov = clamp(this.x.fov + this.fovOffset, CFG.fovRange[0], CFG.fovRange[1]) * D2R;
    this.compose(dt);
    this.fresh = false;
  }

  /** turn the view between frames (dyaw > 0 turns right, dpitch > 0 looks down; rad); the lens is recomposed at once */
  look(dyaw: number, dpitch: number) {
    const range = lookPitchRange(this.x.look);
    if (this.turnSmooth) {
      // the view wanted moves; the drawn view follows it on the next frame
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
    this.viewPitch = (this.x.look.neutral + this.userPitch) * D2R;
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
    // the sideways offset (`frame.across`): its sign is the side the hand is on
    const X = this.x, s = Math.abs(this.shoulderWant), hsg = this.shoulderWant < 0 ? -1 : 1;
    const hx = rx * hsg, hz = rz * hsg;
    const e = this.elevation(this.userPitch);
    // tight spaces: the arm's way down under a roof, and the way in before a corner (tight)
    const [ahead, sure] = this.tight(P, ox, oyw, oz, dt);
    const A = this.armFor(e, this.yaw, this.low), L = Math.hypot(A[0], A[1], A[2]);
    const ax = L > 1e-6 ? A[0] / L : 0, ay = L > 1e-6 ? A[1] / L : 0, az = L > 1e-6 ? A[2] / L : 0;
    // The lens wanted (task CT): with a sideways offset, the hand may stand anywhere the eye reaches along it (a hand beside a
    // rock is not a lens; only the lens keeps the clearance). Of the offsets from there in to none, the one that leaves the
    // lens farthest from the eye is wanted: with the full offset first, so in the open nothing changes
    let sWant = 1, bWant = L;
    if (P && s > 1e-6) [sWant, bWant] = this.bestShoulder(P, ox, oyw, oz, hx, hz, s, ax, ay, az, L);
    else if (P && L > 1e-6) bWant = Math.min(L * this.lowLimit(A, this.low, this.viewPitch), P.free(ox, oyw, oz, ax, ay, az, L)); // no offset: the arm from the origin
    const wa = sWant, wb = L > 1e-6 ? clamp(bWant / L, 0, 1) : 1;
    // the way in the look ahead asks for (tight): a corner the arm turns or runs into is met by a lens already on its way
    let ta = wa, tb = Math.min(wb, ahead);
    if (tb < wb - 1e-6) this.moves |= RIG_MOVE.ahead;
    // (CAMERA.fall: during a fall the fall ahead below answers to the body's move)
    const fallAhead = !!P && X.fall.on && !!this.falling && L > 1e-6 && !this.fresh && X.fall.ahead > 0;
    // The lens moves as one point (LensShare): coming in at `obstacle.in` m/s straight toward the target, hopping only where
    // that point is blocked or hidden from the eye; a point is good when its near plane is clear and the eye sees it
    // (F188: judged by the lens, not by its hand; and a lens never glides along behind a solid that cut its arm)
    const pt = (a: number, b: number): [number, number, number] => [ox + hx * s * a + A[0] * b, oyw + A[1] * b, oz + hz * s * a + A[2] * b];
    const shut = (x: number, y: number, z: number) => P!.near(x, y, z) || (!!P!.sees && !P!.sees(ox, oyw, oz, x, y, z));
    // on the ground, a point is good too where the lens as it is raised (`rise`, below) passes over what blocks the arm there
    const raised = !this.falling && !this.fresh && this.offsetKept === 1 ? this.riseUsed : 0;
    const bad = P ? (a: number, b: number) => { const q = pt(a, b); return shut(q[0], q[1], q[2]) && !(raised > 0.05 && !shut(q[0], q[1] + raised, q[2])); } : null;
    this.wanted = [wa, wb, ta, tb];
    // the lens's distance to the body: to the nearest point of its axis, feet to top (as lensGap below)
    const gapOf = (q: readonly number[]) => Math.hypot(q[0] - ox, q[1] - clamp(q[1], fy, fy + this.bodyH), q[2] - oz);
    // The look ahead brings the lens in early, never nearer the body than the wanted lens is now or than where the body
    // starts to fade (if that is nearer): a turn that stops short of the wall must not have faded the Pokémon for nothing
    if (ta !== wa || tb !== wb) {
      const floor = Math.min(gapOf(pt(wa, wb)), (X.fade.from + X.fade.mid) / 2);
      if (gapOf(pt(ta, tb)) < floor) {
        let lo = 0, hi = 1; // the share of the way from the wanted lens to the target
        for (let i = 0; i < RIG3D.seeSteps; i++) { const q = (lo + hi) / 2; if (gapOf(pt(wa + (ta - wa) * q, wb + (tb - wb) * q)) >= floor) lo = q; else hi = q; }
        ta = wa + (ta - wa) * lo; tb = wb + (tb - wb) * lo;
      }
      // a cut that comes within the next few frames is met all the same
      tb = Math.min(tb, sure);
    }
    // CAMERA.fall: the arm where the body will fall to, up to `ahead` s on (and just after landing). The lens comes in
    // along a smooth curve that reaches each point's free arm as the body does, so a ledge left behind compresses the arm
    // instead of cutting it. A short cut (HELD) that the lens can wait out clear of every solid is not answered, neither
    // ahead nor when it comes: the lens holds its place. One the lens would sink into the ledge in is answered, however short
    let wbNow = wb, brief = false, rush = this.rush, holds = false;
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
      const floor = Math.min(gapOf(pt(ta, wbNow)), X.fade.from);
      while (tb < wbNow && gapOf(pt(ta, tb)) < floor) tb = Math.min(wbNow, tb + 0.02);
    }
    if (dt > 0) this.holding = holds || brief;
    const badNow = brief && P ? (a: number, b: number) => { const q = pt(a, b); return P.near(q[0], q[1], q[2]); } : bad;
    // D57 item 2: the camera keeps the own Pokémon in view; it may ask for less arm or offset, or a rise
    // CAMERA.fall: not while the body falls. The arm it would take, to see feet a ledge hides for a moment, brings the lens
    // down into that ledge; the fall ahead answers for what hides the eye
    if (P && !holds && !brief && !(fallAhead && this.falling!.vy < 0)) [ta, tb] = this.keepInView(P, pt, badNow, gapOf, wa, wbNow, ta, tb, dt, ox, oyw, fy, oz, rx, rz);
    const OB = X.obstacle;
    this.lens.set(ta, tb, wa, wbNow, dt, this.fresh, s, L, pt, badNow, gapOf, X.fade.from, rush > OB.in ? { ...OB, in: rush } : OB);
    this.moves |= this.lens.did;
    const ka = this.lens.a, k = this.lens.b, hs = s * ka;
    // the stair offset, as presentation: never into the clearance of a solid. The lens keeps what is clear of it, and
    // the offset (the sprite's too) is cut to that, so the smoothing never shows the inside of the ground
    let [lx, ly, lz] = pt(ka, k);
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
    // the lens's offset (the anchors' smoothing, the follow-through, the keep-in-view rise), applied last and cut
    // so that it never takes the lens into the clearance of a solid or behind one as the eye sees it ("Apply the
    // world's limits after the smoothing, every frame")
    if (dt > 0) {
      if (X.fall.on) [this.lift, this.liftV] = smoothDamp(this.lift, this.liftWant, this.liftV, this.liftWant > this.lift ? KEEP_RISE : Math.max(0.05, OB.out), dt);
      else if (this.liftWant > this.lift) this.lift = OB.instant ? this.liftWant : Math.min(this.liftWant, this.lift + OB.in * dt);
      else [this.lift, this.liftV] = smoothDamp(this.lift, this.liftWant, this.liftV, Math.max(0.05, OB.out), dt);
    }
    // CAMERA.fall.level: a lens pulled in rises to where the head stands as far under the crosshair as at the full arm
    const over = X.fall.on && X.fall.level && k < 1 ? (1 - this.low) * Math.max(0, this.overHead(k) - A[1] * k - k * Math.max(0, this.overHead(1) - A[1])) : 0;
    // and the keep-in-view rise stops where the head would leave the picture at the bottom
    const most = X.fall.on ? fy + this.cornerTop + Math.hypot(lx - ox, lz - oz) * Math.tan(Math.min(1.4, this.viewPitch + this.fov / 2 - HEAD_IN)) - ly : Infinity;
    // together they never take the lens up while the body falls: they grow only by what the lens's place sinks. Once it
    // has landed they catch up at LANDED_RISE
    const base = ly + this.offset[1], want = Math.max(Math.min(this.lift, most), over);
    let rise = want;
    if (X.fall.on && !this.fresh && (this.riseHeld || (this.falling && this.falling.vy <= 0))) {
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
      // an offset that was cut grows back at the obstacle dial's speed, so it never passes through what cut it
      const size = Math.hypot(o[0], o[1], o[2]), top = this.offsetKept < 1 && !this.fresh && size > 1e-6 ? Math.min(1, (this.offsetUsed + OB.in * dt) / size) : 1;
      q = top;
      if (size > 0 && offBad(top)) {
        let lo = 0, hi = top;
        for (let i = 0; i < RIG3D.seeSteps; i++) { const k = (lo + hi) / 2; if (offBad(k)) hi = k; else lo = k; }
        q = lo;
        // the arm's own point is blocked under a raise that no longer clears it: in along the arm to the first good point
        if (q === 0 && raised > 0.05 && shut(lx, ly, lz)) for (let b = k - 0.02; b > 0; b -= 0.02) {
          const c = pt(ka, b);
          if (!shut(c[0], c[1], c[2])) { this.lens.b = b; [lx, ly, lz] = c; break; }
        }
      }
    }
    this.offsetKept = q; this.offsetUsed = Math.hypot(o[0], o[1], o[2]) * q;
    this.eye = [lx + o[0] * q, ly + o[1] * q, lz + o[2] * q];
    this.boomUsed = this.backWant * k; this.shoulderUsed = hs;
    this.pulled = k < 0.999 || ka < 0.999;
    // the lens's distance to the body: to the nearest point of its axis, feet to top
    const gy = clamp(this.eye[1], this.py, this.py + this.bodyH);
    this.lensGap = Math.hypot(this.eye[0] - ox, this.eye[1] - gy, this.eye[2] - oz);
    this.viewPitch = (this.x.look.neutral + this.userPitch) * D2R;
    const vc = Math.cos(this.viewPitch), vs = Math.sin(this.viewPitch);
    this.target = [this.eye[0] + sy * vc * 20, this.eye[1] - vs * 20, this.eye[2] + cy * vc * 20];
    // what stays hidden from the lens now, and the silhouette's strength (D61 item 3: a fallback for what the camera
    // and the fade leave hidden, in and out smoothly, with hysteresis so it does not flicker)
    this.ownHidden = P ? this.hiddenFrom(P, this.eye, ox, fy, oz, rx, rz) : 0;
    const SL = X.silhouette;
    if (this.ownHidden > SL.threshold) this.silOn = true;
    else if (this.ownHidden <= Math.max(0, SL.threshold - SL.release)) this.silOn = false;
    if (dt > 0) { const step = Math.max(0, SL.speed) * dt; this.silhouette = this.silOn ? Math.min(1, this.silhouette + step) : Math.max(0, this.silhouette - step); }
  }

  /** D57 item 2, "Camera keeps it in view": when geometry the lens does not pass hides more than `keep.threshold` of
   *  the own body's sample points from the wanted lens for `keep.hold` s, the lens is sent to the nearest point that sees
   *  the body: in along the arm (no nearer the body than where it starts to fade), then up (at most `keep.up` m), then
   *  toward the middle. It moves there at the obstacle dial's speed, never turns the view, and comes back once no more
   *  than `threshold − release` is hidden for `hold` s. Returns the arm and offset shares to come in toward */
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
    const floor = Math.min(gapOf(W0), this.x.fade.from);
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

  /** The share of the sideways offset wanted (task CT): of RIG3D.sideTries shares of the share the eye reaches along it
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

  /** The arm (lens − hand) at the elevation `e` (rad): it orbits the head it stands over (`cornerTop`). The card stretches by
   *  1/cos(a) at the elevation `a` the lens sees the feet at; for the arm to point at that stretched head at elevation
   *  `e`, D sin(a − e) = top (the card's stretch cap at steep angles). Terrain still cuts this arm from the anatomical eye.
   *  The height row is added on top (over), and what the clear crosshair needs (`raised`) */
  private armFor(e: number, yaw = this.yaw, low = 0): [number, number, number] {
    const D = this.backWant, c = D * Math.cos(e), y = this.over(D, this.cornerTop, e, this.eyeH, this.bodyH) + this.raised;
    return [-Math.sin(yaw) * c, y - low * Math.max(0, y), -Math.cos(yaw) * c];
  }

  /** the lens's height over the eye (m) at the end of an arm `D` long at the elevation `e`, over a head `top` m up, the height row
   *  included; with "Height grows with size" that row scales with the size law */
  private over(D: number, top: number, e: number, eyeH: number, bodyH: number): number {
    const Z = this.x.size, a = Math.min(LEAN_FROM, e + Math.asin(clamp(top / D, 0, 1)));
    const row = clamp(this.x.height, -eyeH / 2, HEIGHT_MAX) * (Z.height ? Math.pow(bodyH / Z.reference, Z.exponent) : 1);
    return D * Math.sin(e) + top / Math.cos(a) - eyeH + row;
  }

  /** CAMERA.clear for the body framed: how far the lens rises and what still covers the crosshair (render/clearview.ts). Worked out
   *  again only when the body or a camera value it reads has changed: one fixed height per body */
  private clear(f: Rig3DFrame, back: number, top: number) {
    const X = this.x, C = X.clear, P = f.outline.profile;
    if (!P || (!C.on && !C.attacks)) { this.raiseWant = 0; this.past = []; this.followAt = null; this.clearKey = []; return; }
    const key = [P, back, top, this.sideWant, f.eye, f.height, X.look.neutral, X.height, X.size.height, X.size.reference, X.size.exponent, C.on, C.every, C.share, C.most];
    if (key.length === this.clearKey.length && key.every((v, i) => v === this.clearKey[i])) return;
    this.clearKey = key;
    const e = armElevation(X.look.neutral, this.sideWant) * D2R, at = { back: back * Math.cos(e), up: f.eye + this.over(back, top, e, f.eye, f.height) };
    const r = C.on ? clearRise(P, at, X.look.neutral * D2R, C) : { rise: 0, past: [] };
    this.raiseWant = r.rise; this.past = r.past; this.followAt = { back: at.back, up: at.up + r.rise };
  }
  /** CAMERA.clear: does the whole Pokémon stay see-through while it moves (or stands), because the camera may not rise far enough? */
  staysFaded(moving: boolean): boolean { return this.past.includes(moving ? 'move' : 'stand'); }
  /** CAMERA.clear: the share of the time its pose is shown (`wind` s to the hit, `rest` s after it) that an attack covers the crosshair, seen
   *  from where the camera follows this body; 0 for a body that is not measured */
  attackCover(body: BodyProfile | undefined, m: Motion, wind: number, rest: number): number {
    return body && this.followAt ? coverOfAttack(body, m, this.followAt, this.x.look.neutral * D2R, wind, rest) : 0;
  }

  /** the most of a lowered arm (share) from which the crosshair still passes the body at `CROSS_AT` of its eye's height
   *  or over: a view turned down from a low lens looks at the ground behind the body, so such a lens comes nearer */
  private lowLimit(A: readonly number[], low: number, view: number): number {
    if (low <= 0) return 1;
    const drop = Math.hypot(A[0], A[2]) * Math.tan(view) - A[1];
    return drop > 1e-6 ? Math.min(1, (this.eyeH * (1 - CROSS_AT)) / drop) : 1;
  }

  /** the arm for an eye at (x, y, z) and a view along `yaw`, turned `pitch` degrees down: how far down it goes (0: the camera's own angle, 1: level with
   *  the eye) and the share of it that is free. The camera's own angle wherever it is free; under a roof the highest arm that
   *  fits below it, where that keeps the lens farther from the body than coming in would */
  private bestArm(P: RigProbe, x: number, y: number, z: number, pitch: number, yaw: number, steps: number): [number, number] {
    const e = this.elevation(pitch), view = (this.x.look.neutral + pitch) * D2R;
    const at = (low: number): [number, number] => {
      const A = this.armFor(e, yaw, low), L = Math.hypot(A[0], A[1], A[2]);
      return L > 1e-6 ? [clamp(P.free(x, y, z, A[0] / L, A[1] / L, A[2] / L, L) / L, 0, 1), this.lowLimit(A, low, view)] : [1, 1];
    };
    const [b0] = at(0);
    if (b0 > 1 - 1e-3) return [0, 1];
    const [f1, l1] = at(1), b1 = Math.min(f1, l1);
    if (b1 <= b0 + LOW_GAIN) {
      // a wall cuts both alike: with a roof over the body too, the lens passes under its edge only from below it
      const need = Math.max(this.armFor(e, yaw)[1], this.overHead(b0, pitch)), room = need > 1e-3 ? P.up(x, y, z, need + this.near) - this.near : Infinity;
      return room < need ? [clamp(1 - room / need, 0, 1), Math.min(b0, b1)] : [0, b0];
    }
    let lo = 0, hi = 1, b = b1;
    for (let i = 0; i < steps; i++) { const q = (lo + hi) / 2, [f, l] = at(q); if (f >= Math.min(l, f1) - 0.02) { hi = q; b = Math.min(f, l); } else lo = q; }
    return [hi, b];
  }

  /** Tight spaces (the owner, 2026-12-30: "When space gets tight, ease the camera in before it would jump and ease it back
   *  out once there's room"). The body's move and the view's turn are carried `aheadTime` s on; the arm that will be free at
   *  each point on the way is reached along a smooth curve, so a wall, a corner or a roof's edge that would cut the arm in
   *  one frame finds the lens already there. Under a roof the arm goes down below it (`low`), so the camera keeps its distance.
   *  Moves the arm's height in use and returns the share of the arm asked for. The view is never touched */
  private tight(P: RigProbe | null, ox: number, oy: number, oz: number, dt: number): [number, number] {
    const X = this.x, OB = X.obstacle, pitch = this.userPitch, band = lookPitchRange(X.look);
    if (!P || Math.abs(this.shoulderWant) > 1e-6) { this.low = this.lowV = this.lowRoom = 0; return [1, 1]; }
    const [q0] = X.under ? this.bestArm(P, ox, oy, oz, pitch, this.yaw, 5) : [0];
    let low = q0, ask = 1, sure = 1;
    this.rush = 0;
    const at = this.lens.b, due = (b: number, t: number) => { this.rush = Math.max(this.rush, Math.min(RUSH, ((at - b) * this.backWant) / Math.max(t, 1 / 60))); };
    const T = X.ahead && !this.fresh ? X.aheadTime : 0, v = Math.hypot(this.vx, this.vz);
    const turn = clamp(this.yawRate * T, -X.aheadTurn, X.aheadTurn), tilt = clamp(this.pitchRate * T, -X.aheadTurn / D2R, X.aheadTurn / D2R);
    const F = this.falling, under = this.groundAt;
    // (in the air the fall ahead, in compose, answers to the body's move; the view's turn is met here all the same)
    if (T > 0 && (Math.abs(turn) > RIG3D.aheadMinTurn || Math.abs(tilt) * D2R > RIG3D.aheadMinTurn || (!F && v * T > RIG3D.aheadMinMove))) {
      const N = Math.max(2, Math.ceil(T / SAMPLE)), R = v > 0.1 ? this.bodyR / v : 0, up = oy - this.fy;
      let feet = this.fy, tx = 0, stopped = false;
      for (let i = 1; i <= N; i++) {
        const t = (i * T) / N, g = under ? under(ox + this.vx * t, feet + 0.3, oz + this.vz * t) : feet;
        // a wall, or a drop, in the body's way ends what is known of its way
        const next = F ? Math.max(F.ground, this.fy + F.vy * t - 0.5 * F.gravity * t * t) : g - feet < WALL_AT && feet - g < Math.max(STEP_OFF, (STAIR * v * T) / N) ? g : feet, r = t + R;
        for (const h of up > WALL_AT ? [up, WALL_AT] : [up])
          stopped ||= !!P.sees && !P.sees(ox + this.vx * tx, feet + h, oz + this.vz * tx, ox + this.vx * r, next + h, oz + this.vz * r);
        if (!stopped) { tx = t; feet = next; }
        const x = ox + this.vx * tx, z = oz + this.vz * tx, y = feet + up;
        const p = clamp(pitch + (tilt * i) / N, band[0], band[1]), yaw = this.yaw + (turn * i) / N;
        let [q, b] = X.under ? this.bestArm(P, x, y, z, p, yaw, 3) : [0, this.freeShare(P, x, y, z, this.armFor(this.elevation(p), yaw))];
        // a corner that will pass through the lens where it stands now, on an arm that is free beyond it: the lens goes in
        // before the corner comes, not back out round it
        if (b > at) {
          const B = this.armFor(this.elevation(p), yaw, Math.max(q, this.low)), hit = (k: number) => P.near(x + B[0] * k, y + B[1] * k, z + B[2] * k);
          if (hit(at)) for (let k = at - 0.04; k > 0.1; k -= 0.04) if (!hit(k)) { b = k; break; }
        }
        const u = Math.max(0, t - LEAD) / (T - LEAD), c = u * u * (3 - 2 * u), a = b + (1 - b) * c;
        ask = Math.min(ask, a);
        if (t <= SURE + 1e-6) sure = Math.min(sure, a);
        // a cut seen late is met as fast as the time left asks
        due(b, t - LEAD);
        low = Math.max(low, q * (1 - c));
      }
    }
    // the height in use: down at the obstacle dial's speed, up once there has been room, and never through what is over it
    if (this.fresh) { this.low = q0; this.lowV = this.lowRoom = 0; return [ask, sure]; }
    const e = this.elevation(pitch), span = Math.max(0.05, this.armFor(e)[1]);
    const blocked = (l: number, b: number) => {
      const B = this.armFor(e, this.yaw, l), x = ox + B[0] * b, y = oy + B[1] * b, z = oz + B[2] * b;
      return P.near(x, y, z) || (!!P.sees && !P.sees(ox, oy, oz, x, y, z));
    };
    // a lens on its way in under a roof's edge goes down far enough for the whole way
    let quick = q0 > this.low + LOW_GAIN && blocked(this.low, at);
    if (X.under && ask < at - WAY_IN && low < 1) {
      const way = (l: number) => { for (let i = 1; i <= 4; i++) if (blocked(l, at + ((ask - at) * i) / 4)) return false; return true; };
      const l0 = Math.max(low, this.low);
      if (!way(l0)) for (let i = 1; i <= 4; i++) { const l = l0 + ((1 - l0) * i) / 4; if (way(l)) { low = l; quick = true; break; } }
    }
    if (low > this.low + 1e-6) {
      const n = Math.min(low, this.low + Math.min((OB.in * dt) / span, quick ? 1 : (low - this.low) * (1 - Math.exp(-dt / LOWER))));
      this.lowV = 0; this.lowRoom = 0;
      // a lens over a roof goes in first, and then down under it: never down through its edge
      if (dt > 0 && !blocked(this.low, at) && blocked(n, at)) {
        let b = 1;
        for (let i = 1; i <= 4; i++) b = Math.min(b, this.freeShare(P, ox, oy, oz, this.armFor(e, this.yaw, this.low + ((low - this.low) * i) / 4)));
        ask = Math.min(ask, b); sure = Math.min(sure, b); due(b, 0.05);
      } else this.low = n;
    } else if (dt > 0 && this.low > 0) {
      this.lowRoom += dt;
      if (this.lowRoom >= OB.hold) {
        const [n, nv] = smoothDamp(this.low, low, this.lowV, OB.out, dt), l = n < 1e-3 ? 0 : n;
        if (blocked(l, at)) this.lowV = 0;
        else { this.low = l; this.lowV = nv; }
      }
    }
    return [ask, sure];
  }
  private freeShare(P: RigProbe, x: number, y: number, z: number, A: readonly number[]): number {
    const L = Math.hypot(A[0], A[1], A[2]);
    return L > 1e-6 ? clamp(P.free(x, y, z, A[0] / L, A[1] / L, A[2] / L, L) / L, 0, 1) : 1;
  }
  /** how far down under a roof the arm is now (0..1), its speed, and how long it has had room to rise */
  low = 0; private lowV = 0; private lowRoom = 0;
  /** the speed (m/s) the look ahead asks the lens to come in at, where that is over the obstacle dial's */
  private rush = 0;
  /** the support under a point, from the last frame that told it */
  private groundAt: ((x: number, y: number, z: number) => number) | null = null;

  /** what raises the lens (m; a diagnostic, scripts/camfall.ts): in the air, landing, to see the body, to stay over the
   *  head, and what of the last two is used */
  rises: number[] = [0, 0, 0, 0, 0];
  /** CAMERA.fall: the height over the ground (m) across which the card's rise comes in: the row, or more for a body that
   *  reaches far under its feet, so taking the rise back never adds more than about half the body's own speed */
  get liftSpan(): number { return Math.max(this.x.fall.span, 3 * this.airDrop); }
  /** how far the lens must rise (m) for the highest pose, its card `reach` m up, to stand `frame.peak` degrees under
   *  the crosshair at the starting angle. What the clear crosshair raised it by stays on top: the body moves in the air too. The card stretches by 1/cos of the elevation the raised lens sees it at, so
   *  the height is found by iterating */
  private airNeed(reach: number): number {
    const A = this.armFor(this.elevation(0)), flat = Math.hypot(A[0], A[2]), rest = this.eyeH + A[1] - this.raised;
    const line = flat * Math.tan((this.x.look.neutral + Math.min(this.x.frame.peak, this.sideNow)) * D2R);
    let y = rest;
    for (let i = 0; i < 12; i++) y = line + (this.airPeak + reach) * Math.min(1 / Math.cos(LEAN_FROM), Math.hypot(1, y / flat));
    return Math.max(0, y - rest);
  }

  /** CAMERA.fall.level: the lens's height over the eye (m), at `share` of the arm, from which the highest pose stands
   *  `frame.peak` degrees under the crosshair at the view's pitch now: the card as it is drawn from there, its stretch
   *  and its lean (render/framing.ts cardPoint), the height found by halving */
  private overHead(share: number, user = this.userPitch): number {
    const pitch = (this.x.look.neutral + user) * D2R, flat = Math.max(0.05, this.backWant * share * Math.cos(this.elevation(user)));
    const down = Math.tan(Math.min(1.4, pitch + Math.min(this.x.frame.peak, this.sideNow) * D2R)), H = this.topPose;
    let lo = 0, hi = 8 * H + flat * Math.max(0, down);
    for (let i = 0; i < 18; i++) {
      const y = (lo + hi) / 2, el = Math.atan2(y, flat), h = H * Math.min(1 / Math.cos(LEAN_FROM), 1 / Math.cos(el)), ex = Math.max(0, el - LEAN_FROM);
      if (y < h * Math.cos(ex) + (flat + h * Math.sin(ex)) * down) lo = y; else hi = y;
    }
    return hi - this.eyeH;
  }

  /** CAMERA.fall: the lens's landing. From `ease` s before the feet touch down it follows the cubic that meets its resting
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
  /** CAMERA.fall: the lens holds its place on the arm through a short cut of it, now or ahead */
  private holding = false;
  private airT = 0; private clock = 0; private fell = false;
  /** CAMERA.fall: the rise over the lens's place in use (m), that place's height, and whether the rise is still catching up */
  private riseUsed = 0; private riseBase = 0; private riseHeld = false;
  private falling: { vy: number; gravity: number; ground: number; radius: number } | null = null;

  /** The law for the body framed: how far behind it the lens stands (`back`), the sideways offset (`shoulder`; 0 as shipped) and the head
   *  the arm orbits (`top`), all in metres, from the body's height and its picture as seen from behind. One fixed figure
   *  per body: nothing in it depends on the pitch or on what the Pokémon is doing */
  private law(f: Rig3DFrame): { back: number; shoulder: number; top: number } {
    const X = this.x, FR = X.frame, Z = X.size, p = Z.exponent, o = f.outline, B = o.body, far = cameraDistance(f.height, X);
    // the size law: `distance` × the far bound of a body `reference` m tall × (height / reference)^exponent, as a share of
    // this body's own far bound
    const share = p === 1 ? X.distance : (X.distance * cameraDistance(Z.reference, X) * Math.pow(f.height / Z.reference, p)) / far;
    // a body bigger than the reference is seen from fewer of its sizes away, with its head nearer the crosshair
    const size = seenSize(B, FR.shape), near = Math.pow(Math.max(1, size / REFERENCE_SIZE), -FR.grow);
    this.sideWant = FR.side * near;
    const tall = FR.tall * size * near * (p === 1 ? 1 : Math.pow(f.height / Z.reference, p - 1)), wide = FR.wide * (o.left + o.right);
    const want = Math.max(far * share, wide, tall), back = Math.min(far, want);
    this.distanceBy = want >= far ? 'Far limit' : want === tall ? 'Room behind' : want === wide ? 'Room for wide Pokémon' : 'Distance';
    const q = X.look.neutral * D2R;
    let top: number;
    this.topWant = this.airPeak = B.peak; this.airDrop = B.drop;
    if (FR.crown > 0) {
      // over the typical head: what reaches higher for a moment, or beside the middle, may pass the crosshair, and
      // the picture stays solid there (framing.ts fadeCard). The gap comes from the lens's height over the head in metres: the
      // reference body's, growing with the distance to the power 1 − level, never under `peak`
      const D0 = FR.tall * REFERENCE_SIZE, over = D0 * Math.tan(q + FR.side * D2R) * Math.pow(back / D0, 1 - clamp(FR.level, 0, 1));
      this.sideWant = back > D0 ? Math.max(Math.min(FR.peak, FR.side), Math.atan(over / back) / D2R - X.look.neutral) : FR.side;
      top = this.airPeak = crownAt(B, FR.crown);
    } else {
      // the standing head stands the gap under the crosshair; the line moves up (the picture down) by what the highest
      // walking pose would pass `peak` by, both angles as the card's stretch draws them at the starting angle
      const e = q + this.sideWant * D2R, room = back * Math.cos(e) * (Math.tan(e) - Math.tan(q + Math.min(FR.peak, this.sideWant) * D2R));
      top = Math.max(o.stand ?? o.top, B.peak - room * Math.cos(Math.min(LEAN_FROM, e + Math.asin(clamp(B.peak / back, 0, 1)))));
    }
    this.clear(f, back, top);
    return { back, shoulder: back * Math.tan(FR.across * D2R), top };
  }

  /** The anchors the lens follows (the smoothing dials): the horizontal spring, the follow-through
   *  (a slower spring held within `follow.most` of the feet) and the height (on the ground, in the air, the landing's
   *  catch). Their offset from the feet is the lens's offset, applied in compose after the arm, cut by the world there.
   *  A dial off: 1:1 across the ground and in the air, the step smoothing (CHASE_CONFIG.step) up and down */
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

  /** the share of the own body's sample points (CAMERA.samples, on its front toward the lens, as TW1's card depth puts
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
    });
  }
}
