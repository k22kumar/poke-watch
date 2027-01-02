// Player controller: Reflex, Guard and Dash, the player's speed rules, facing and regen. Body motion (gravity 30 m/s² [C],
// flyers holding jump clamp fall speed to 2 m/s [C], the 0.6 m step rule [C]) and the Jump control (R6c: press edges,
// buffer, coyote time, the airborne press) are the shared step in sim/locomotion.ts.

import { datan2, dcos, dhypot, dsin } from '../core/detmath';
import { BTN, type SimContext } from './types';
import { footing } from './cells';
import { weightClass } from '../rules/species';
import { liquidMotion, playerLiquid } from './hazards';
import { navWide, partnerFootprint, partnerHeight } from '../rules/sizing';
import { traversalOf } from '../rules/profiles';
import { LOCO, mediumAt, selectIntegrator, stepBallistic, stepScripted, stepSupported, type LocoBody, type LocoIntent, type LocoResult, type LocoTick } from './locomotion';
import { worldOf } from './worldquery';
import { memberCombat, memberPlayer } from './balance';
import { collidePlayer, ghostContacts, type ContactFilter, type DashState } from './contacts';

// per-tick scratch for the shared locomotion step (no allocation)
const INTENT: LocoIntent = { mx: 0, mz: 0, jump: false, jumpPressed: undefined, my: undefined };
const TICK: LocoTick = { speed: 0, stance: 1, footSpeed: 1, grip: 1, canJump: true, lift: false, airPress: 'none', stepUp: 0, foot: 0, tall: undefined, height: 0, wide: false };
const STEP: LocoResult = { jumped: false };

// ------------------------------------------------------------------------------------------- the body's tick
// One tick of the field Pokémon's body: its numbers, its step, its contacts (sim/contacts.ts). The player's body takes it
// each tick, and the attack check's copy takes it ahead of time to see where a charge would go (sim/attacktrace.ts).

/** the field Pokémon's body, or a copy of it, with its dash */
export interface ChargeBody extends LocoBody, DashState { dashDx: number; dashDz: number }

/** this tick's numbers for the field Pokémon's body at b (its size, speed and footing, what a jump may do), into TICK */
function bodyNumbers(ctx: SimContext, b: LocoBody, rooted: boolean): LocoTick {
  const P = ctx.player, R = memberPlayer(ctx, P.m), C = memberCombat(ctx, P.m), W = worldOf(ctx), t = TICK;
  // a liquid underfoot (hazards on): an exposed Pokémon wades slowly and cannot jump out; a safe swimmer keeps pace
  const liquid = playerLiquid(ctx, b);
  const [swim, canJump] = ctx.rules.hazards.enabled ? liquidMotion(ctx, liquid) : [W.liquidLevel(b.x, b.z) > b.y + 0.3 ? 0.8 : 1, true];
  t.speed = P.derived.speed * (P.buffT > 0 ? 1 + P.buffSpe : 1) * swim * (P.paraT > 0 ? 0.5 : 1) * (P.carrying ? ctx.rules.caps.carry.speed : 1)
    * (rooted ? 0 : 1);
  // climbing out of a liquid
  t.stepUp = liquid ? Math.max(R.stepHeight, ctx.rules.hazards.climbOut) : R.stepHeight;
  t.height = partnerHeight(P.species, ctx.rules); // the controller's capsule on every map (I1b, ROADMAP F72)
  t.tall = undefined; // the tile World's deck headroom (the controller's capsule has the height)
  t.foot = partnerFootprint(P.species, ctx.rules);
  t.wide = navWide(t.foot, ctx.rules);
  t.canJump = canJump;
  const tr = traversalOf(P.species, ctx.rules);
  t.lift = tr.glide !== null; // the glide row (rules/traversal.ts)
  t.airPress = tr.airPress; // what an airborne Jump press means (none for every shipped template)
  t.ledge = P.m.bal?.ledge ?? tr.ledge; // what a caught ledge's edge does in the air (D30: rules.locomotion.ledge unless a ledge row; balance rules may set it)
  t.stance = P.guardT > C.guardWindow ? C.braceSpeed : 1;
  return t;
}
/** the step of body b under integrator `integ` with TICK's numbers and the wish `it` */
function bodyStep(ctx: SimContext, b: ChargeBody, integ: number, it: LocoIntent, dt: number): void {
  const W = worldOf(ctx), R = memberPlayer(ctx, ctx.player.m), t = TICK;
  if (integ === LOCO.scripted) {
    b.dashT -= dt;
    stepScripted(W, b, it, b.dashDx, b.dashDz, R.dashSpeed, t, R, dt, STEP);
  } else if (integ === LOCO.supported) {
    // ice is slippery (low grip), rubble is slow
    [t.footSpeed, t.grip] = footing(ctx, b.x, b.z, ctx.player.species.elements);
    stepSupported(W, b, it, t, R, dt, STEP);
  } else { t.footSpeed = 1; t.grip = 1; stepBallistic(W, b, it, t, R, dt, STEP); }
}

export function freshCharge(): ChargeBody {
  return { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, kx: 0, kz: 0, grounded: true, ctl: { buffer: 0, coyote: 0, airSpent: false }, dashT: 0, dashDx: 0, dashDz: 1, dashMove: '', dashKnock: 0, reflexDash: false };
}
/** the copy of the field Pokémon's body takes one tick of a charge ahead of time: the input of this moment, no new press.
 *  Changes nothing but `b`. Returns the enemy it ran into (−2: none); `accept` leaves enemies out */
export function chargeTick(ctx: SimContext, b: ChargeBody, dt: number, accept: ContactFilter): number {
  const inp = ctx.input, it = GHOST_INTENT, x = b.x, y = b.y, z = b.z, ml = Math.max(1, dhypot(inp.mx, inp.mz));
  it.mx = inp.mx / ml; it.mz = inp.mz / ml; it.jump = inp.jump; it.jumpPressed = inp.jumpPressed === undefined ? undefined : false; it.my = inp.my;
  const integ = selectIntegrator(b.dashT > 0, b.grounded), t = bodyNumbers(ctx, b, ctx.player.rootT > 0);
  bodyStep(ctx, b, integ, it, dt);
  return ghostContacts(ctx, b, x, y, z, integ === LOCO.scripted, t.foot, t.height, t.stepUp, accept);
}
const GHOST_INTENT: LocoIntent = { mx: 0, mz: 0, jump: false, jumpPressed: undefined, my: undefined };

/** release Guard; a tap that caught nothing costs a short lockout */
function endGuard(ctx: SimContext) {
  const P = ctx.player;
  if (P.guardT < 0) return;
  const C = memberCombat(ctx, P.m);
  if (!P.guardHit && P.guardT <= C.guardWindow + 0.05) P.guardLock = C.whiffLock;
  P.guardT = -1;
}

/** the deflect / parry window is open */
export const deflecting = (ctx: SimContext) => ctx.player.guardT >= 0 && ctx.player.guardT <= memberCombat(ctx, ctx.player.m).guardWindow;

/** the Weight the field Pokémon's Guard counts as: its weight class (src/rules/species.ts weightClass). A Guard deflects
 *  a body or shot no heavier, and parries a hit of that Weight or less */
export const guardWeight = (ctx: SimContext) => weightClass(ctx.player.species);

export const playerSystem = {
  name: 'player',
  update(ctx: SimContext, dt: number) {
    const P = ctx.player;
    // the field Pokémon's own movement, dash and Reflex numbers (its balance rules, sim/balance.ts; the run's rules when none)
    const R = memberPlayer(ctx, P.m);
    const inp = ctx.input;
    P.px = P.x; P.py = P.y; P.pz = P.z; P.pgrounded = P.grounded;
    // things held last tick; a move's self-root (MoveSpec.selfRoot)
    P.holding = P.holdNext; P.holdNext = 0;
    if (P.rootT > 0) P.rootT -= dt;
    const rooted = P.rootT > 0;

    let mx = inp.mx, mz = inp.mz;
    const ml = dhypot(mx, mz);
    if (ml > 1) { mx /= ml; mz /= ml; }
    P.moving = ml > 0.05;

    // Reflex: two charges shared by Dash and Guard
    const C = memberCombat(ctx, P.m);
    if (P.reflex > C.reflexCharges) P.reflex = C.reflexCharges; // a Breakthrough or a swap to fewer charges
    if (P.reflex < C.reflexCharges) P.reflex = Math.min(C.reflexCharges, P.reflex + dt / C.reflexRecharge);
    if (P.guardLock > 0) P.guardLock -= dt;
    const btn = inp.btn ?? 0;
    const guardDown = (btn & BTN.guard) !== 0;
    const guardPressed = guardDown && !(P.btnPrev & BTN.guard);
    P.btnPrev = btn;

    if (P.guardT >= 0) {
      // holding Guard: deflect window first, then Brace (drains a charge every few seconds)
      P.guardT += dt;
      // Riposte: no Brace, Guard ends when the deflect window closes
      if (!guardDown) endGuard(ctx);
      else if (P.guardT > C.guardWindow) {
        P.braceAcc += dt;
        if (P.braceAcc >= C.braceDrainEvery) {
          P.braceAcc = 0;
          if (P.reflex >= 1) P.reflex -= 1; else endGuard(ctx);
        }
      }
    } else if (guardPressed && P.dashT <= 0 && P.guardLock <= 0 && P.reflex >= 1) {
      P.reflex -= 1;
      P.guardT = 0; P.guardHit = false; P.braceAcc = 0;
      ctx.events.push({ t: 'guard', x: P.x, z: P.z });
    }

    // locomotion (sim/locomotion.ts): the integrator follows from the body's state at the start of the tick; the dash
    // (and dash-shaped moves) is the scripted case. Player-only rules (Dash, Brace, footing, liquids, buffs) become the
    // tick's numbers (bodyNumbers); the body step itself is shared
    const integ = selectIntegrator(P.dashT > 0, P.grounded);
    const it = INTENT, t = bodyNumbers(ctx, P, rooted);
    // R6c: the Jump edge (absent = the legacy held rule) and the vertical intent (read by no integrator before R6d)
    it.mx = mx; it.mz = mz; it.jump = inp.jump; it.jumpPressed = inp.jumpPressed; it.my = inp.my;
    if (integ !== LOCO.scripted && inp.dash && P.guardT < 0 && P.guardLock <= 0 && P.reflex >= 1) {
      // the Reflex dash: the body runs it from the next tick on
      const dx = P.moving ? mx : dsin(P.facing), dz = P.moving ? mz : dcos(P.facing);
      const L = dhypot(dx, dz) || 1;
      const dashTime = R.dashTime;
      P.dashDx = dx / L; P.dashDz = dz / L;
      P.dashT = dashTime; P.reflex -= 1; P.reflexDash = true; P.dashMove = ''; P.dashKnock = 0;
      P.iframes = Math.max(P.iframes, dashTime + 0.08);
      ctx.events.push({ t: 'dash' });
    }
    bodyStep(ctx, P, integ, it, dt);
    if (integ !== LOCO.scripted) { mx = it.mx; mz = it.mz; } // the wish the body was driven by (footing scales it): facing turns toward it
    // Pokémon collision (task PC, PC-P): the body stops at the first Pokémon its move met, and the table decides the rest
    // (sim/contacts.ts)
    collidePlayer(ctx, P.px, P.py, P.pz, integ === LOCO.scripted, t.foot, t.height, t.stepUp);
    if (STEP.jumped) ctx.events.push({ t: 'jump' });
    P.loco.integrator = selectIntegrator(P.dashT > 0, P.grounded);
    P.loco.medium = mediumAt(worldOf(ctx), P, ctx.rules.hazards.contact);

    if (P.aimT > 0) P.aimT -= dt;
    if ((P.moving || P.aimT > 0) && P.dashT <= 0) {
      const target = P.aimT > 0 ? P.aimFacing : datan2(mx, mz);
      let d = target - P.facing;
      while (d > Math.PI) d -= Math.PI * 2;
      while (d < -Math.PI) d += Math.PI * 2;
      P.facing += d * Math.min(1, (P.aimT > 0 ? 22 : 14) * dt);
    }
    P.animT += (P.moving ? dhypot(P.vx, P.vz) : 0.8) * dt;
    if (P.iframes > 0) P.iframes -= dt;
    if (P.hurtFlash > 0) P.hurtFlash -= dt;
    if (!P.m.fainted && P.hp < P.maxHp) P.hp = Math.min(P.maxHp, P.hp + R.regenPerSec * dt);
  },
};
