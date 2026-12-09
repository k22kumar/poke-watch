// Where the player's aimed attacks are drawn (D51, task AC; docs/RENDER3D.md "The drawn shot"). Presentation only: it
// reads the sim and its events, never writes them, and runs under Node (tests/crosshairline.test.ts).
//
// Under rules.aim.crosshairLine the sim's shot flies along the crosshair's line from where it passes the eye's plane, which
// is the camera's side offset away from the Pokémon (src/sim/aim.ts, "The crosshair's line"). The drawn shot starts at
// the Pokémon's mouth (the anatomy table's `mouth`, src/rules/anatomy.ts: the feet + its `up`, + its `fwd` along the
// line's heading) and eases onto the sim's path over SHOT_LOOK.blend m of its flight (src/rules/shotlook.ts); past that
// it is where the sim's shot is. A beam is drawn from the mouth the same way, as a few short pieces that join the sim's
// line, then the line to where the sim's beam ended. Near a corner the eased part can cross the wall's edge (the owner
// accepted it, 2026-12-07).
//
// How a drawn shot finds its mouth: each cast event of a line cast (`o.line`) records its launch point and the mouth at
// that tick. The first frame that sees a new player shot whose launch point (ProjectilePool ox, oy, oz) is a recorded
// one takes that mouth and the distance it has already flown: the shot is drawn at the mouth on that frame and eases
// from there. A shot with no recorded launch (any other rule, an enemy's shot) is drawn where the sim has it.
import { anatomyOf } from '../rules/anatomy';
import { SHOT_LOOK } from '../rules/shotlook';
import { PK } from '../sim/pools';
import type { SimContext, SimEvent } from '../sim/types';

type V3 = [number, number, number];
type CastEv = Extract<SimEvent, { t: 'cast' }>;
type BeamEv = Extract<SimEvent, { t: 'beam' }>;

/** the ease from the mouth onto the line: 1 at the start of the blend, 0 at its end and past it (smoothstep) */
export function easeWeight(u: number): number {
  const c = u <= 0 ? 0 : u >= 1 ? 1 : u;
  return 1 - c * c * (3 - 2 * c);
}

/** the player's mouth (the anatomy table's attack origin) at its current feet, `fwd` along the horizontal heading (hx, hz)
 *  (unit, or 0, 0 for none), written to `out` */
export function mouthPoint(ctx: SimContext, hx: number, hz: number, out: V3 = [0, 0, 0]): V3 {
  const P = ctx.player, m = anatomyOf(P.species, ctx.rules).attacks.mouth;
  out[0] = P.x + hx * m.fwd; out[1] = P.y + m.up; out[2] = P.z + hz * m.fwd;
  return out;
}

/** the horizontal heading (unit hx, hz) of the line from `o` toward `t`, or of `facing` when the line is vertical */
export function lineHeading(o: readonly number[], t: readonly number[], facing: number): [number, number] {
  const dx = t[0] - o[0], dz = t[2] - o[2], L = Math.hypot(dx, dz);
  return L > 1e-6 ? [dx / L, dz / L] : [Math.sin(facing), Math.cos(facing)];
}

/** the mouth for an attack along the line from `o` toward `t`: its heading is the line's horizontal heading */
function mouthFor(ctx: SimContext, o: readonly number[], t: readonly number[], out: V3): V3 {
  const [hx, hz] = lineHeading(o, t, ctx.player.facing);
  return mouthPoint(ctx, hx, hz, out);
}

const f = Math.fround;
/** launches remembered for shots not yet drawn (a frame can come several ticks after the cast) */
const LAUNCHES = 16;

export class ShotDraw {
  /** recent line casts: launch point (as the pool stores it, f32) and the mouth at that tick */
  private readonly lo = new Float64Array(LAUNCHES * 3);
  private readonly lm = new Float64Array(LAUNCHES * 3);
  private ln = 0;
  private lnext = 0;
  /** per projectile slot: 1 = drawn eased; its launch point (f32), the flight at first sight, the offset there, the
   *  last flight seen (a slot reused for a new shot flies less) */
  private on = new Uint8Array(0);
  private rec = new Float64Array(0);

  /** the blend distance (m; SHOT_LOOK.blend, a test may set its own) */
  constructor(readonly blend: number = SHOT_LOOK.blend) {}

  /** take a cast event: a line cast's launch point and the mouth now */
  cast(ctx: SimContext, e: CastEv): void {
    if (!e.o?.line) return;
    const k = this.lnext, m = mouthFor(ctx, e.o.o, e.o.t, [0, 0, 0]);
    this.lo[k * 3] = f(e.o.o[0]); this.lo[k * 3 + 1] = f(e.o.o[1]); this.lo[k * 3 + 2] = f(e.o.o[2]);
    this.lm[k * 3] = m[0]; this.lm[k * 3 + 1] = m[1]; this.lm[k * 3 + 2] = m[2];
    this.lnext = (k + 1) % LAUNCHES; if (this.ln < LAUNCHES) this.ln++;
  }

  /** once per drawn frame, before at(): match the player's new shots to their launches, forget dead ones */
  frame(ctx: SimContext): void {
    const Pr = ctx.projectiles, n = Pr.hi;
    if (this.on.length < Pr.alive.length) {
      const on = new Uint8Array(Pr.alive.length), rec = new Float64Array(Pr.alive.length * 8);
      on.set(this.on); rec.set(this.rec); this.on = on; this.rec = rec;
    }
    for (let i = 0; i < this.on.length; i++) {
      if (i >= n || !Pr.alive[i] || Pr.traj[i] !== 1 || Pr.kind[i] === PK.hostile) { this.on[i] = 0; continue; }
      const r = i * 8, s = Math.hypot(Pr.x[i] - Pr.ox[i], Pr.y[i] - Pr.oy[i], Pr.z[i] - Pr.oz[i]);
      if (this.on[i] && this.rec[r] === Pr.ox[i] && this.rec[r + 1] === Pr.oy[i] && this.rec[r + 2] === Pr.oz[i] && s >= this.rec[r + 7] - 1e-6) { this.rec[r + 7] = s; continue; }
      // a shot this slot has not drawn yet: its launch, if a line cast recorded it
      this.on[i] = 0;
      for (let k = 0; k < this.ln; k++) {
        if (this.lo[k * 3] !== Pr.ox[i] || this.lo[k * 3 + 1] !== Pr.oy[i] || this.lo[k * 3 + 2] !== Pr.oz[i]) continue;
        this.on[i] = 1;
        this.rec[r] = Pr.ox[i]; this.rec[r + 1] = Pr.oy[i]; this.rec[r + 2] = Pr.oz[i]; this.rec[r + 3] = s;
        this.rec[r + 4] = this.lm[k * 3] - Pr.x[i]; this.rec[r + 5] = this.lm[k * 3 + 1] - Pr.y[i]; this.rec[r + 6] = this.lm[k * 3 + 2] - Pr.z[i];
        this.rec[r + 7] = s;
        break;
      }
    }
  }

  /** where projectile i is drawn, written to `out`: eased from the mouth for a matched line shot, else the sim's point */
  at(ctx: SimContext, i: number, out: V3): V3 {
    const Pr = ctx.projectiles;
    out[0] = Pr.x[i]; out[1] = Pr.y[i]; out[2] = Pr.z[i];
    if (i < this.on.length && this.on[i]) {
      const r = i * 8, w = easeWeight((this.rec[r + 7] - this.rec[r + 3]) / this.blend);
      if (w > 0) { out[0] += this.rec[r + 4] * w; out[1] += this.rec[r + 5] * w; out[2] += this.rec[r + 6] * w; }
    }
    return out;
  }

  /** the points a spatial beam on the crosshair's line is drawn through: the mouth, the eased pieces onto the line, then
   *  the sim's end (a beam shorter than the blend ends at the sim's end) */
  beam(ctx: SimContext, e: BeamEv, pieces: number = SHOT_LOOK.beamPieces): V3[] {
    const o: V3 = [e.x1, e.y1 ?? 0, e.z1], t: V3 = [e.x2, e.y2 ?? o[1], e.z2];
    const dx = t[0] - o[0], dy = t[1] - o[1], dz = t[2] - o[2], len = Math.hypot(dx, dy, dz);
    const m = mouthFor(ctx, o, t, [0, 0, 0]), off: V3 = [m[0] - o[0], m[1] - o[1], m[2] - o[2]];
    if (!(len > 1e-6)) return [m, t];
    const ux = dx / len, uy = dy / len, uz = dz / len, upto = Math.min(this.blend, len), pts: V3[] = [];
    for (let k = 0; k <= pieces; k++) {
      const s = (upto * k) / pieces, w = easeWeight(s / this.blend);
      pts.push([o[0] + ux * s + off[0] * w, o[1] + uy * s + off[1] * w, o[2] + uz * s + off[2] * w]);
    }
    if (len > upto + 1e-6) pts.push(t);
    return pts;
  }
}
