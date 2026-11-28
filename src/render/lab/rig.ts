// The camera lab's rig (docs/RENDER3D.md "Camera lab"; ?camlab with ?render=three): the game's own 3D rig
// (render/rig3d.ts Rig3D, CL's law) with switches that each change one thing, for the owner's hands-on A/B comparisons.
// With every switch off it is Rig3D: the same code path, nothing re-implemented (tests/riglab.test.ts holds them equal).
// Experimental: nothing here is a recorded camera rule, and nothing reads it without ?camlab.
import { cameraDistance } from '../../rules/framing';
import { CHASE_CONFIG, chasePivotH, smoothDamp, type ChaseSettings } from '../camera';
import { pivotHeight, shoulderFor, type IdealArm } from '../framing';
import { Rig3D, armOf, type Rig3DFrame } from '../rig3d';

const D2R = Math.PI / 180;

/** A closer framing of the same camera (owner, 2026-11-28: "a more immersive over-the-shoulder view"). Each number is
 *  one control; the field of view, the neutral pitch, the pull-in, the fade and the orbit are the game's */
export interface LabFraming {
  /** the follow distance, as a share of CL-Q8's (camera B's) for the same body */
  dist: number;
  /** the keep-out's side angle the shoulder rule frames with (deg; the game's is CHASE_CONFIG.reticle.side, 7): the
   *  body's drawn outline, its widest reach included, lies this far left of the crosshair */
  side: number;
  /** a screen-framing goal, not a camera height: at level aim the Pokémon's eye line shows this far above the
   *  crosshair's level (deg; camera B: 0). The lens sits under the eye's height by its reach × tan(rise) */
  rise: number;
  /** the shoulder offset's cap, as a share of the follow distance (the game's is CHASE_CONFIG.shoulderMax, 0.6) */
  shoulderMax: number;
  /** room for a wide silhouette: the camera comes no closer than this × the outline's full drawn width (its widest
   *  reach left and right, walk and attack frames included), and never farther than camera B. A body about half as
   *  wide as B's distance (most of them) is not touched at 50 %; a wide one (Dugtrio, Eternatus, Onix) stops closing in
   *  earlier. A body whose attack frames reach far to one side (Magnemite, Charizard) is likewise held where that
   *  frame still clears the crosshair by `side` with the side offset inside `shoulderMax` */
  wide: number;
  /** false: the attack, shoot and hurt frames' width is not reserved (the game's own rule: a frame wider than the body
   *  falls to the dissolve), so the body stands as far inward as its ordinary outline allows. Absent or true: reserved */
  reserve?: boolean;
}

/** The Pokémon inward (owner, 2026-11-28: "it sits too far left. Bring it rightward toward the reticle while keeping
 *  it on the left side"): its centre at a share of the screen's width at level aim, whatever its sprite's width. A
 *  sprite that would then crowd the crosshair is framed lower instead of further left: the lens goes over its head and
 *  its top sits under the crosshair ("try the inward shift first, then lower the Pokémon slightly in the frame if it
 *  crowds the reticle during normal movement or attacks"). Each number is one control; the field of view, the neutral
 *  pitch, the pull-in, the fade, the stair smoothing and the 1:1 follow are the game's */
export interface LabInward {
  /** the follow distance, as a share of CL-Q8's (camera B's) for the same body */
  dist: number;
  /** where the Pokémon's centre (its anchor: the middle of its footprint) sits at level aim, as a share of the
   *  screen's width from the left (0.5: under the crosshair). The window's own shape and field of view are used */
  across: number;
  /** a lowered Pokémon's top (its ordinary outline's: idle and walk frames, the game's own corner) sits this far under
   *  the crosshair at level aim (deg, at least the keep-out's `below`): the floor of the arm's elevation about a pivot
   *  on the drawn top. Looking down, the top stays the keep-out's `below` (3°) under the crosshair, as the game's old
   *  rig held it; for any aim above (`under` − 3)° down the lens holds still. An attack frame taller than the body is
   *  not reserved (the game's rule, FRAMING.reticle.rise 0): it falls to the dissolve. null: never lowered (the lens at
   *  camera B's height, whatever the sprite covers) */
  under: number | null;
  /** the guideline for how much of a lowered Pokémon's drawn height may be off the bottom of the screen at level aim
   *  (owner, 2026-11-28: about 10 %, about 15 % for the largest; what the move buttons cover is not counted). The rule
   *  reports the share and whether it is over (InwardUse). With `guard` the camera also backs off until it is met
   *  (never farther than camera B). Real sprites are drawn 1.3 to 2.4 body heights tall, so at 60 % most are over */
  crop: number; cropLarge: number; guard: boolean;
  /** breathing room at the left edge: the ordinary outline's left edge stays this far (deg) inside the frame at level
   *  aim; a body too wide for it is held farther back (never farther than camera B) */
  edge: number;
}

/** what the inward rule did for the body framed (the lab's readout and the measurements read it) */
export interface InwardUse {
  /** the sprite's widest frame comes within the keep-out beside the crosshair, so it is framed under it */
  lowered: boolean;
  /** how far under the crosshair its top sits at level aim (deg); 0 when not lowered */
  under: number;
  /** the share of its ordinary drawn height (top to lowest drawn point) off the bottom of the screen at level aim */
  crop: number;
  /** why the camera is farther than `dist` × B's: '' (it is not), 'edge' (the left edge's room), 'crop' (the guard) */
  held: '' | 'edge' | 'crop';
  /** the crop is over the guideline (with the guard: even at camera B's distance) */
  over: boolean;
}

/** Follow-through (owner, 2026-11-28: "a subtle camera catch-up on big jumps, hard landings, and strong shoves, with a
 *  quick settle and responsive aim"). The game's rig is locked to the body; this lets the lens trail it for a moment
 *  after a sudden change of its velocity, and nothing else */
export interface LabFollow {
  /** the share of a velocity step the lens does not take at once (0: locked) */
  gain: number;
  /** the catch-up's time constant (s): the lens is back in its place, within a few percent, after about twice this */
  settle: number;
  /** a vertical velocity step counts from here (m/s): a jump's take-off is 10.5, a landing from 0.6 m is 6 */
  jumpFrom: number;
  /** a knock velocity step counts from here (m/s): a hit's knockback is 9 */
  shoveFrom: number;
  /** the most the lens may trail: up and down as a share of the eye's height, sideways as a share of the follow distance */
  capUp: number; capSide: number;
}
/** the settle time a catch-up finishes with after the follow-through is switched off */
const LAB_FOLLOW_SETTLE = { settle: 0.15 };

export class LabRig extends Rig3D {
  /** Comparison "pitch and lens height". CL's law puts the lens at the eye's height at the neutral pitch (11° down)
   *  and lets the arm swing with the view, so aiming level lowers the lens by D × (sin 14° − sin 3°), 0.66 body
   *  heights. True holds the lens at the eye's height whenever the view is above the neutral pitch. Nothing else
   *  changes: the neutral pitch, the distance, the shoulder, the field of view, the body reference, the arm's
   *  horizontal reach at every pitch, and the rise when looking down are CL's */
  holdLens = false;
  /** a closer framing (LabFraming), or null for the game's distance and shoulder rule. Changing it eases the arm over
   *  the rig's own settle time (CHASE_CONFIG.frame.settle), as a change of body does */
  close: LabFraming | null = null;
  /** the Pokémon inward (LabInward), or null. It replaces `close` and `holdLens` while set (a body that is not lowered
   *  has camera B's arm). Changing it eases over the rig's settle time */
  inward: LabInward | null = null;
  /** the viewport's width / height, for `inward.across` and `inward.edge` (the lab sets the window's) */
  aspect = 16 / 9;
  /** the body framed is of the largest size class (`inward.cropLarge` applies; the lab sets it) */
  large = false;
  /** what the inward rule did this frame */
  use: InwardUse = { lowered: false, under: 0, crop: 0, held: '', over: false };
  /** the lowered arm in use: its share (0: camera B's arm, 1: the arm about the top), the elevation floor (deg) and the
   *  top the pivot is on (m), each eased so a switch of camera or a nudge does not move the lens at once */
  private low = 0; private floor = 0; private topUse = 1; private lowV = [0, 0, 0]; private snap = true;
  /** Follow-through (LabFollow), or null: the rig is locked to the body, as the game's is. Turning it off mid catch-up
   *  lets the catch-up finish */
  follow: LabFollow | null = null;
  /** what the follow-through reads of the body, set by the host before each update (the sim's own figures): the knock
   *  velocity a hit gives it (m/s, x and z) and its vertical velocity (m/s) */
  motion = { kx: 0, kz: 0, vy: 0 };
  /** the catch-up in progress: how far the lens trails its locked place (m) and that offset's velocity; `seen`: the
   *  motion last frame */
  private lag = [0, 0, 0]; private lagV = [0, 0, 0]; private seen: { kx: number; kz: number; vy: number } | null = null;
  /** how far the lens trails its locked place now (m): 0 when locked */
  get lagNow() { return Math.hypot(this.lag[0], this.lag[1], this.lag[2]); }

  override snapTo(x: number, y: number, z: number, yaw = this.yaw) { super.snapTo(x, y, z, yaw); this.snap = true; }

  override update(f: Rig3DFrame, opt?: ChaseSettings) { this.trail(Math.min(Math.max(f.dt, 0), 0.25)); super.update(f, opt); this.snap = false; }

  /** Locked to the body unless a catch-up is running. A catch-up starts on a step of the body's velocity that is not
   *  its own walking: a take-off or a landing (its vertical velocity steps by more than `jumpFrom`) or a shove (its
   *  knock velocity steps by more than `shoveFrom`). For that step the lens keeps `gain` of the velocity the body had,
   *  so it trails the body, then closes on it as a critically damped spring over `settle`: no overshoot, no lag while
   *  the body moves steadily, nothing at all for a small hop or a light push. The trail is added to the arm (armFor), so
   *  the rig's own sweep keeps the trailing lens out of the ground and the walls, and the point the rig stands on (the
   *  body's eye, its overhang probe) stays the body's. The view's direction is never touched */
  private trail(dt: number) {
    const F = this.follow, M = this.motion, was = this.seen, o = this.lag, v = this.lagV;
    this.seen = { kx: M.kx, kz: M.kz, vy: M.vy };
    if (this.snap) { o.fill(0); v.fill(0); return; }
    if (F && was && dt > 0) {
      const soft = (d: number, from: number) => Math.sign(d) * Math.max(0, Math.abs(d) - from);
      v[1] -= F.gain * soft(M.vy - was.vy, F.jumpFrom);
      const dx = M.kx - was.kx, dz = M.kz - was.kz, d = Math.hypot(dx, dz), e = Math.max(0, d - F.shoveFrom);
      if (e > 0) { v[0] -= (F.gain * e * dx) / d; v[2] -= (F.gain * e * dz) / d; }
    }
    if (o[0] === 0 && o[1] === 0 && o[2] === 0 && v[0] === 0 && v[1] === 0 && v[2] === 0) return;
    // the spring, exactly (critically damped, ω = 2 / settle), then the caps: up and down a share of the eye's height,
    // sideways a share of the follow distance
    const w = 2 / Math.max(0.02, (F ?? LAB_FOLLOW_SETTLE).settle), k = Math.exp(-w * dt);
    for (let i = 0; i < 3; i++) { const a = v[i] + w * o[i]; o[i] = (o[i] + a * dt) * k; v[i] = (v[i] - w * a * dt) * k; }
    const capY = (F?.capUp ?? 0.3) * this.eyeH, capH = (F?.capSide ?? 0.12) * this.backWant, h = Math.hypot(o[0], o[2]);
    if (Math.abs(o[1]) > capY) { o[1] = Math.sign(o[1]) * capY; v[1] = 0; }
    if (h > capH) { o[0] *= capH / h; o[2] *= capH / h; v[0] = v[2] = 0; }
    if (Math.hypot(o[0], o[1], o[2]) < 1e-4 && Math.hypot(v[0], v[1], v[2]) < 1e-3) { o.fill(0); v.fill(0); }
  }

  protected override armFor(e: number, e0: number): [number, number, number] {
    const A = super.armFor(e, e0);
    if ((this.holdLens || this.inward) && A[1] < 0) A[1] = 0;
    if (this.close && !this.inward) A[1] -= Math.hypot(A[0], A[2]) * Math.tan(this.close.rise * D2R);
    if (this.low <= 1e-6) return this.trailed(A);
    // lowered (or easing out of it after a change of camera): the arm turns about a pivot on the sprite's top as drawn
    // (the game's old rig, camera.ts chasePivotH), at the view's elevation but never under the floor, so the top is
    // `below` under the crosshair looking down and `under` under it at level aim
    const e1 = Math.max(e, this.floor * D2R), L = armOf(this.backWant, e1, 0, this.yaw), k = this.low;
    L[1] += chasePivotH(this.topUse, this.backWant, this.shoulderWant, e1 / D2R) - this.eyeH;
    return this.trailed([A[0] + (L[0] - A[0]) * k, A[1] + (L[1] - A[1]) * k, A[2] + (L[2] - A[2]) * k]);
  }

  /** the arm with the follow-through's trail on it (the arm itself when the lens is locked) */
  private trailed(A: [number, number, number]): [number, number, number] {
    const o = this.lag;
    return o[0] === 0 && o[1] === 0 && o[2] === 0 ? A : [A[0] + o[0], A[1] + o[1], A[2] + o[2]];
  }

  protected override law(f: Rig3DFrame): IdealArm {
    const base = super.law(f);
    if (this.inward) return this.inwardLaw(f, this.inward, base);
    this.use = { lowered: false, under: 0, crop: 0, held: '', over: false };
    this.ease(f.dt, 0, this.floor, this.topUse);
    const c = this.close;
    if (!c) return base;
    // the space reserved is the body's widest drawn reach with its attack, shoot and hurt frames in it: one fixed
    // allowance per sprite (owner, 2026-11-18: reserve them, never move the camera with a frame). The game's rule
    // counts a combat frame only where it is also taller than the body, which is right for a lens over the head; with
    // the lens at the eye's height the body stands beside the crosshair, and every frame's right edge matters
    let right = f.outline.right;
    if (c.reserve !== false) for (const k of f.outline.combat) if (k[0] > right) right = k[0];
    const o = { ...f.outline, right, combat: [] };
    // how close: the camera's share of B's distance, but no closer than a wide silhouette has room for (`wide`), and no
    // closer than lets that widest frame clear the crosshair by `side` with the side offset inside its cap (shoulderFor:
    // offset = right + distance × cos(below) × tan(side), at most shoulderMax × distance). Never farther than B
    const R = { ...CHASE_CONFIG.reticle, side: c.side }, B = cameraDistance(f.height);
    const fit = right / Math.max(1e-3, c.shoulderMax - Math.cos(R.below * D2R) * Math.tan(R.side * D2R));
    const D = Math.min(B, Math.max(B * c.dist, c.wide * (o.right + o.left), fit));
    return shoulderFor(o, D, R, c.shoulderMax);
  }

  /** the inward rule for the body framed (LabInward): the distance, the side offset that puts the centre at `across`,
   *  and whether and how far the Pokémon is lowered */
  private inwardLaw(f: Rig3DFrame, c: LabInward, base: IdealArm): IdealArm {
    const K = CHASE_CONFIG.reticle, o = f.outline, B = cameraDistance(f.height);
    // the widest drawn frame, the attack, shoot and hurt frames in it (does the sprite crowd the crosshair "during
    // normal movement or attacks"); the top the pivot goes on is the game's own corner (the ordinary outline's)
    let right = o.right;
    for (const k of o.combat) if (k[0] > right) right = k[0];
    const top = base.top;
    const tanV = Math.tan(this.fov / 2), tanH = tanV * this.aspect;
    // the centre `across` the frame at level aim: this far left of the crosshair's line, per metre of reach
    const place = Math.max(0, 1 - 2 * c.across) * tanH;
    // room at the left edge: (offset + left) / reach stays inside the frame's left edge by `edge` degrees
    const room = Math.tan(Math.max(1, Math.atan(tanH) / D2R - c.edge) * D2R) - place;
    const edgeD = room > 1e-3 ? o.left / room : B;
    let D = Math.min(B, Math.max(B * c.dist, edgeD)), held: InwardUse['held'] = D > B * c.dist + 1e-9 ? 'edge' : '';
    // not lowered where the widest frame stays the keep-out's `side` left of the crosshair at camera B's height
    // (render/framing.ts shoulderFor's own figure for it)
    const level = boomLevel();
    const clear = D * Math.cos(level) * place >= right + D * Math.cos(K.below * D2R) * Math.tan(K.side * D2R) - 1e-9;
    const lowered = c.under !== null && !clear;
    let under = 0, crop = 0, over = false;
    if (lowered) {
      const cap = this.large ? c.cropLarge : c.crop;
      /** the share of the ordinary body's drawn height (its top to its lowest drawn point) off the bottom of the frame
       *  at level aim, with its top `u`° under the crosshair and the lens `d` m back */
      const cropAt = (d: number, u: number) => {
        const r = d * Math.cos(u * D2R), p = pivotHeight(top, d, r * place, u), drop = (o.drop ?? 0) * p.st;
        return Math.max(0, p.h + d * Math.sin(u * D2R) + drop - r * tanV) / Math.max(1e-6, p.h + drop);
      };
      under = Math.max(K.below, c.under!);
      // the guard: the camera backs off until the crop is inside the guideline, never farther than camera B
      if (c.guard && cropAt(D, under) > cap + 1e-9 && D < B) {
        if (cropAt(B, under) > cap) D = B;
        else { let lo = D, hi = B; for (let i = 0; i < 24; i++) { const m = (lo + hi) / 2; if (cropAt(m, under) <= cap) hi = m; else lo = m; } D = hi; }
        held = 'crop';
      }
      crop = cropAt(D, under);
      over = crop > cap + 1e-6;
    }
    this.use = { lowered, under, crop, held, over };
    this.ease(f.dt, lowered ? 1 : 0, lowered ? under : this.floor, top);
    const shoulder = D * Math.cos((lowered ? under : level / D2R) * D2R) * place;
    return { ...base, back: D, shoulder, sideCapped: false };
  }

  /** ease the lowered arm's share, its floor and its top toward what the law wants, over the rig's settle time */
  private ease(dt: number, low: number, floor: number, top: number) {
    if (this.snap) { this.low = low; this.floor = floor; this.topUse = top; this.lowV = [0, 0, 0]; return; }
    const st = CHASE_CONFIG.frame.settle, V = this.lowV, t = Math.min(Math.max(dt, 0), 0.25);
    // a floor or a top that is not in use yet (the share is 0) is taken at once: only the share then moves the lens
    if (this.low <= 1e-6) { this.floor = floor; this.topUse = top; V[1] = V[2] = 0; }
    else { [this.floor, V[1]] = smoothDamp(this.floor, floor, V[1], st, t); [this.topUse, V[2]] = smoothDamp(this.topUse, top, V[2], st, t); }
    [this.low, V[0]] = smoothDamp(this.low, low, V[0], st, t);
    if (low === 0 && this.low < 1e-4) this.low = 0;
  }
}

/** camera B's arm elevation at level aim (rad): the keep-out's `below` inside the orbit range (camera.ts boomElevation) */
function boomLevel(): number {
  const E = CHASE_CONFIG.elevation;
  return Math.min(E[1], Math.max(E[0], CHASE_CONFIG.reticle.below)) * D2R;
}
