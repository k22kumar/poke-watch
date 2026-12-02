// The 3D view's signals from sim state (task I2c; rules/signals.ts is the registry, render/three/signals.ts draws them).
// Page side, pure and three-free, so tests can check it headless (tests/signalfill.test.ts): what a frame packs is a
// function of the sim state, the information gate's per-enemy share and the page's own transient marks.
//
// The information gate (render/gate.ts, CL-Q7; owner 2026-12-02, answer 1): a kind whose occlusion rule is "hidden by
// the world" takes its enemy's gate share; at zero nothing is packed, so no renderer can draw it. Attack warnings and
// attacks aimed at the player are never gated. Nothing reveals an enemy because it is near (answer 2): there is no
// proximity ring here.
import { SIGNAL_STRIDE, SIGNALS, SHAPES, PATTERNS, PULSES, ICONS, TEAM_TRAITS, traitsOf, type Pattern, type SignalKind, idOf } from '../rules/signals';
import { COAT_NAMES } from '../rules/reactions';
import { ROLE, PK, ZK } from '../sim/pools';
import { BODY_KINDS, BODY_TEMPLATES } from '../rules/materials';
import { tidePhase } from '../sim/hazards';
import type { SimContext } from '../sim/types';

const SIDE_ID = { own: 0, hostile: 1, neutral: 2 } as const;
const STROKE_ID = { solid: 0, dashed: 1, double: 2 } as const;

/** a growable instance list in render/three/signals.ts's layout */
export class SignalList {
  data = new Float32Array(SIGNAL_STRIDE * 64);
  count = 0;
  /** what was packed this frame, by kind (tests and the report) */
  readonly kinds = new Map<SignalKind, number>();
  begin() { this.count = 0; this.kinds.clear(); }
  push(kind: SignalKind, variant: string | undefined, x: number, y: number, z: number, r: number, o: SignalOpts = {}, patternOverride?: Pattern) {
    const vis = o.vis ?? 1;
    if (vis <= 0) return;
    if ((this.count + 1) * SIGNAL_STRIDE > this.data.length) { const d = new Float32Array(this.data.length * 2); d.set(this.data); this.data = d; }
    const d = SIGNALS[kind], t = traitsOf(kind, variant), tt = TEAM_TRAITS[d.side];
    const pat = patternOverride && kind === 'telegraph' && variant !== 'line' ? patternOverride : t.pattern;
    const shape = kind === 'telegraph' && variant === 'line' ? 'strip' : t.shape;
    const face = o.face ?? (d.face === 'screen' ? 1 : 0);
    this.data.set([
      x, y, z, r,
      idOf(SHAPES, shape), idOf(PATTERNS, pat), o.part === 1 || o.icon === false ? 0 : idOf(ICONS, t.icon), o.prog ?? 0,
      o.rot ?? 0, o.len ?? r, vis, SIDE_ID[d.side],
      tt.edge === 'notched' ? 1 : 0, STROKE_ID[tt.stroke], d.underlay ? 1 : 0, idOf(PULSES, t.pulse),
      o.part ?? 0, o.alt ? 1 : 0, face, o.part === 1 || o.part === 2 ? 1 : t.scale,
    ], this.count * SIGNAL_STRIDE);
    this.count++;
    this.kinds.set(kind, (this.kinds.get(kind) ?? 0) + 1);
  }
}
export interface SignalOpts { /** false: leave the kind's icon off this instance (a repeated tile) */ icon?: false; prog?: number; rot?: number; len?: number; vis?: number; /** 0 the whole mark; 1 a dot; 2 the kind's icon alone (a pip); 3, 4 the whole mark with its icon right or left of
   *  the centre (rings around the own Pokémon) */
  part?: 0 | 1 | 2 | 3 | 4; alt?: boolean; face?: 0 | 1 }

/** a mark with a lifetime that the page starts from an event (a telegraph, a line attack) */
export interface SignalTransient { kind: 'telegraph' | 'own-telegraph'; variant?: 'area' | 'line'; x: number; z: number; r: number; len?: number; rot?: number; life: number; max: number }

/** a mark of a kind takes its gate share when its rule is "hidden by the world"; any other mark is drawn whole */
export const gatedVis = (kind: SignalKind, share: number): number => (SIGNALS[kind].occlusion === 'world' ? share : 1);

export interface SignalInputs {
  /** the gate's drawn share per enemy slot (render/gate.ts InfoGate.vis); null: no gate (every enemy seen) */
  gate: Float32Array | null;
  alpha: number;
  /** the player's drawn feet */
  px: number; py: number; pz: number;
  /** the surface under a point, from the given reference height (World.height) */
  height: (x: number, z: number, ref?: number) => number;
  /** the page's ground aim when the sim's spatial aim is off (renderer.aim) */
  aim: { on: boolean; x: number; z: number };
  transients: readonly SignalTransient[];
  /** the dev pattern override of the sheet's variants (rules/signals.ts signalLookFrom) */
  telegraphPattern?: Pattern;
  /** the view centre (m): tide tiles further than 40 m are not packed */
  cx: number; cz: number;
}

const COAT_VARIANT = (c: number) => COAT_NAMES[c]?.toLowerCase() || undefined;

/** every signal of one frame, from the sim state, the gate and the page's transients */
export function fillSignals(ctx: SimContext, I: SignalInputs, out: SignalList) {
  out.begin();
  const W = ctx.world, E = ctx.enemies, P = ctx.player, A = I.alpha;
  const over = !!W.over, pat = I.telegraphPattern;
  const share = (i: number) => (I.gate ? I.gate[i] : 1);
  // the objective (always visible): the Hold pad, pulsing while it is offered, its charge as the inner fill
  { const O = ctx.objective;
    if (O && (O.phase === 'offer' || O.phase === 'active')) out.push('objective', O.phase === 'offer' ? 'offered' : 'active', O.x, I.height(O.x, O.z), O.z, ctx.rules.objectives.hold.radius, { prog: O.charge }); }
  // the tide's warning (always visible): the floor that will flood
  if (W.tide && !W.tideHigh && tidePhase(ctx) === 'warn') {
    const TD = W.tide, r2 = 40 * 40;
    for (let i = 0; i < TD.tiles.length; i++) {
      if (TD.terrain[i] === 3) continue;
      const k = TD.tiles[i], x = (k % W.w) - W.half + 0.5, z = ((k / W.w) | 0) - W.half + 0.5;
      if ((x - I.cx) ** 2 + (z - I.cz) ** 2 > r2) continue;
      out.push('hazard-warning', undefined, x, I.height(x, z), z, 0.6, (Math.floor(x) + Math.floor(z)) % 6 === 0 ? {} : { icon: false });
    }
  }
  // a Raider's tag: hidden with its body (answer 1)
  for (let i = 0; i < E.hi; i++) {
    if (!E.alive[i] || !(E.roles[i] & ROLE.raider)) continue;
    const x = E.px[i] + (E.x[i] - E.px[i]) * A, z = E.pz[i] + (E.z[i] - E.pz[i]) * A;
    out.push('raider', undefined, x, I.height(x, z, over ? E.y[i] - E.hover[i] : undefined), z, E.radius[i] * 1.5, { vis: gatedVis('raider', share(i)) });
  }
  // the own Pokémon: its marker and facing pip, its coat, its guard
  const ref = over ? I.py : undefined, gy = I.height(I.px, I.pz, ref), f = P.facing;
  // the marker's icon is its facing pip (part 2), so nothing is drawn over the Pokémon's own feet
  out.push('own-marker', undefined, I.px, gy, I.pz, 0.72, { icon: false });
  out.push('own-marker', undefined, I.px + Math.sin(f) * 0.86, gy, I.pz + Math.cos(f) * 0.86, 0.15, { part: 2 });
  { const m = P.m; if (m && m.coat) out.push('own-coat', COAT_VARIANT(m.coat), I.px, gy, I.pz, 0.98, { part: 3 }); }
  if (P.guardT >= 0) {
    const win = P.guardT <= ctx.rules.combat.guardWindow;
    out.push('guard', win ? 'deflect' : 'brace', I.px, gy, I.pz, 1.15, { part: 4 });
  }
  // the aim preview (always visible): where the shot stops (blocked) or lands, and three dots along its line
  const Ai = ctx.aim;
  if (I.aim.on && Ai.on) {
    const bl = Ai.blocked, ex = bl ? Ai.bx : Ai.tx, ey = bl ? Ai.by : Ai.ty, ez = bl ? Ai.bz : Ai.tz;
    if (Ai.hitKind || bl) out.push('aim', bl ? 'blocked' : 'clear', ex, ey, ez, 0.45);
    for (const d of [1.2, 1.8, 2.4]) if (d < Ai.dist) out.push('aim', bl ? 'blocked' : 'clear', Ai.ox + Ai.ux * d, Ai.oy + Ai.uy * d, Ai.oz + Ai.uz * d, 0.1, { part: 1 });
  } else if (I.aim.on) {
    const ax = I.aim.x, az = I.aim.z;
    out.push('aim', 'clear', ax, I.height(ax, az, ref), az, 0.55);
    const dx = ax - I.px, dz = az - I.pz, L = Math.hypot(dx, dz);
    if (L > 1.6) for (const d of [1.3, 1.9, 2.5]) { const x = I.px + (dx / L) * d, z = I.pz + (dz / L) * d; out.push('aim', 'clear', x, I.height(x, z, ref), z, 0.1, { part: 1 }); }
  }
  // zones that warn: an own meteor's landing, a hostile slam
  const Z = ctx.zones;
  for (let i = 0; i < Z.hi; i++) {
    if (!Z.alive[i]) continue;
    const k = Z.kind[i];
    if (k === ZK.meteor) out.push('own-telegraph', undefined, Z.x[i], I.height(Z.x[i], Z.z[i]), Z.z[i], Z.radius[i], { prog: 1 - Math.max(0, Z.delay[i]) / Z.maxLife[i] });
    else if (k === ZK.hostileSlam) out.push('telegraph', 'area', Z.x[i], I.height(Z.x[i], Z.z[i]), Z.z[i], Z.radius[i], { prog: 1 - Math.max(0, Z.delay[i]) / 1.15 }, pat);
  }
  // the page's transients (telegraph and line events)
  for (const t of I.transients) {
    const prog = 1 - t.life / t.max;
    out.push(t.kind, t.variant, t.x, I.height(t.x, t.z), t.z, t.r, { prog, rot: t.rot, len: t.len }, pat);
  }
  // incoming (always visible, CL-Q7): hostile shots, and bodies thrown at the player
  const Pr = ctx.projectiles;
  for (let i = 0; i < Pr.hi; i++) if (Pr.alive[i] && Pr.kind[i] === PK.hostile) out.push('incoming', undefined, Pr.x[i], Pr.y[i], Pr.z[i], 0.4);
  const B = ctx.bodies;
  for (let b = 0; b < B.hi; b++) {
    if (!B.alive[b] || B.team[b] !== 2 || Math.hypot(B.vx[b], B.vz[b]) <= 4) continue;
    const T = BODY_TEMPLATES[BODY_KINDS[B.kind[b]]];
    const x = B.px[b] + (B.x[b] - B.px[b]) * A, z = B.pz[b] + (B.z[b] - B.pz[b]) * A;
    out.push('incoming', undefined, x, B.y[b] + T.radius, z, T.radius * 1.3);
  }
}

/** a hit on enemy `slot`: whether its feedback (sparks, the number) may be drawn, by the gate's share at the event */
export const hitFeedbackShown = (gate: Float32Array | null, slot: number): boolean => !gate || slot < 0 || gatedVis('damage', gate[slot] ?? 0) >= 0.5;

/** a DOM mark on an enemy (a damage number, an ability callout): the enemy's slot while it lives, and the gate share it
 *  last had. A number keeps the share its enemy had alive: a faint does not hide it, and a slot reused later does not
 *  hand it another enemy's share */
export interface EnemyMark { slot?: number; share?: number }
/** one drawn frame, after the gate's update: follow the share while the enemy lives, then let go of the slot */
export function latchShare(m: EnemyMark, alive: ArrayLike<number | boolean>, vis: ArrayLike<number>) {
  if (m.slot === undefined) return;
  if (alive[m.slot]) m.share = vis[m.slot] ?? 0;
  else m.slot = undefined;
}
/** whether a DOM mark on an enemy is drawn (a mark that never named an enemy always is) */
export const markShown = (m: EnemyMark): boolean => m.share === undefined || gatedVis('damage', m.share) >= 0.5;

/** a reaction at (x, z) with radius r (coats meeting: steam, freeze, shatter, …): shown unless it happens on enemies the
 *  eye does not see. A reaction near the player, or on the ground with no enemy in it, is always shown */
export function reactionShown(ctx: SimContext, gate: ArrayLike<number> | null, x: number, z: number, r: number): boolean {
  if (!gate) return true;
  const P = ctx.player, near = r + 1;
  if ((P.x - x) ** 2 + (P.z - z) ** 2 <= near * near) return true;
  const E = ctx.enemies, reach = r + 0.6;
  let any = false;
  for (let i = 0; i < E.hi; i++) {
    if (!E.alive[i] || (E.x[i] - x) ** 2 + (E.z[i] - z) ** 2 > reach * reach) continue;
    any = true;
    if ((gate[i] ?? 0) >= 0.5) return true;
  }
  return !any;
}

/** the gate share of the enemy that fainted at (x, z): a kill event names no slot, and the freed slot keeps its last
 *  position until it is reused, so the dead slot standing exactly there is the one. No gate (the tile game), or no dead
 *  slot there (already reused): 1, the faint is shown, as every faint was before I2c */
export function faintShare(E: { hi: number; alive: ArrayLike<number | boolean>; x: ArrayLike<number>; z: ArrayLike<number> }, gate: ArrayLike<number> | null, x: number, z: number): number {
  if (!gate) return 1;
  for (let i = 0; i < E.hi; i++) if (!E.alive[i] && E.x[i] === x && E.z[i] === z) return gate[i] ?? 0;
  return 1;
}

/** the damage number's text and size by the registry's variant (non-colour traits: Q23.4(a)) */
export function damageText(amount: number, crit: boolean, eff: number): { text: string; scale: number; variant: 'plain' | 'crit' | 'super' | 'resisted' } {
  const variant = crit ? 'crit' : eff > 1 ? 'super' : eff < 1 ? 'resisted' : 'plain';
  const v = SIGNALS.damage.variants![variant];
  return { text: (v.text ?? '{n}').replace('{n}', String(Math.max(1, Math.round(amount)))), scale: v.scale ?? 1, variant };
}
