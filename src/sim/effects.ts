// Projectile and zone systems.
import { partnerHeight, partnerRadius } from '../rules/sizing';
import { channelOf } from '../rules/stats';
import { datan2, dcos, dhypot, dsin } from '../core/detmath';
import { ELEMENTS } from '../rules/elements';
import { AILMENTS, damageEnemy, damagePlayer, hurtable, type DamageSpec } from './combat';
import { enemiesInRadius, hitScratch } from './moves';
import { PK, ZK } from './pools';
import { deflecting } from './player';
import { damageBody, eachBodyIn, moveOnBody, tpl } from './bodies';
import { agentOf, applyAgent } from './cells';
import { slotSpec } from './moves';
import { coatMember } from './coats';
import { agentIndex } from '../rules/reactions';

/** the move spec behind a projectile or zone (slot index), or null for deflected / orphaned ones */
function sourceSpec(ctx: SimContext, slot: number) {
  return slot >= 0 && slot < ctx.player.moves.length ? slotSpec(ctx, slot) : null;
}
/** a player effect touches body b. Phase 8a: effects without a move slot (Tag Actions) still carry their
 *  move's Push and Hold Power (`push`, `hold`), so they move bodies by the same rule as everything else. */
function effectOnBody(ctx: SimContext, b: number, slot: number, dmg: number, element: number, dx: number, dz: number, push = 0, hold = 0) {
  if (ctx.bodies.holdT[b] > 0) return; // your own effects pass a body you are holding
  const s = sourceSpec(ctx, slot);
  if (s) moveOnBody(ctx, b, s, dmg, dx, dz, slot);
  else {
    if ((push || hold) && ctx.bodies.alive[b] && ctx.bodies.hitCd[b] <= ctx.time) {
      ctx.bodies.hitCd[b] = ctx.time + 0.2;
      setSrc(slot === TAG_SLOT ? 'tag' : 'shot', slot === TAG_SLOT ? 'Tag Action' : 'deflected shot');
      forceOnBody(ctx, b, push, hold, dx, dz, slot);
    }
    damageBody(ctx, b, dmg * ctx.rules.damage.playerMult, ELEMENTS[element]);
  }
}
import { aimDir } from './moves';

/** Send a hostile shot back along the player's aim: it joins the player's team and hits enemies. */
function deflectShot(ctx: SimContext, i: number) {
  const Pr = ctx.projectiles, P = ctx.player;
  const [ux, uz] = aimDir(ctx, Pr.x[i] - P.x, Pr.z[i] - P.z, -Pr.vx[i], -Pr.vz[i]);
  {
    setSrc('player', P.species.name);
    const r = rec(ctx, 'deflect', 'ok');
    r.power = guardWeight(ctx); r.weight = Pr.weight[i]; r.tgt = 'shot'; r.tgtName = Pr.src[i] >= 0 ? ctx.speciesIndex[Pr.src[i]].name : 'shot'; r.x = Pr.x[i]; r.z = Pr.z[i];
  }
  launchShot(ctx, i, ux, uz);
  P.guardHit = true;
  P.aimFacing = datan2(ux, uz); P.aimT = 0.2;
  ctx.events.push({ t: 'deflect', x: Pr.x[i], z: Pr.z[i], element: ELEMENTS[Pr.element[i]] });
}
import type { SimContext } from './types';
import { capsOn, forceOnShots, interceptPass, launchShot, tickHeldShot } from './capabilities';
import { rec, setSrc } from './caplog';
import { forceOnBody, TEAM } from './bodies';
import { TAG_SLOT } from './swap';
import { guardWeight } from './player';
import { brambleAt } from './cells';
import { resolve } from './capabilities';
import { Contacts, MASK, SK, SK_WORLD, spatialQuery, sweep } from './spatial';
import { chargeMeets, shotQuery } from './attackcheck';
import { GROUND, worldOf } from './worldquery';
import { RayHit } from '../world/sight';
import { responseFor } from '../rules/collision';

/** I1c (ROADMAP F65): the 3D stack's world stop for an enemy shot and a planar player shot. The segment it flew this
 *  tick against Rapier, in shots mode with every wall's column (no QF.tops) and foliage solid: the tile model's
 *  `wallAt` (walls, trees, rock masses stop it at any height; a deck at its level carries it) */
const SHOT_HIT = new RayHit();
function shotStopped(ctx: SimContext, x0: number, y0: number, z0: number, x1: number, y1: number, z1: number): boolean {
  const dx = x1 - x0, dy = y1 - y0, dz = z1 - z0, L = Math.sqrt(dx * dx + dy * dy + dz * dz);
  if (!(L > 1e-9)) return false;
  return ctx.physics!.castWorld(worldOf(ctx), x0, y0, z0, dx / L, dy / L, dz / L, L, 0, 0, SK_WORLD & ~SK.liquid, 0, SHOT_HIT);
}

const ds: DamageSpec = { element: 'plain', cls: 'special', ailment: 'knock', chance: 0, knock: 0, kx: 0, kz: 0, drain: 0, source: '' };

function fill(ctx: SimContext, i: number, kx: number, kz: number, fromZone = false) {
  if (fromZone) {
    const Z = ctx.zones;
    ds.element = ELEMENTS[Z.element[i]]; ds.cls = Z.cls[i] ? 'special' : 'physical';
    ds.ailment = AILMENTS[Z.ailment[i]]; ds.chance = Z.chance[i]; ds.knock = Z.knock[i]; ds.drain = 0;
  } else {
    const Pr = ctx.projectiles;
    ds.element = ELEMENTS[Pr.element[i]]; ds.cls = Pr.cls[i] ? 'special' : 'physical';
    ds.ailment = AILMENTS[Pr.ailment[i]]; ds.chance = Pr.chance[i]; ds.knock = Pr.knock[i]; ds.drain = Pr.drain[i];
  }
  ds.kx = kx; ds.kz = kz; ds.source = 'fx';
  // coat depth: the basic attack (slot 0) light; moves A/B, Tag Actions and deflected shots (-1) deep
  // (Phase 8b: unless the move always coats one way, or Catalyst stops the basic attack's light coats)
  const slot = fromZone ? ctx.zones.move[i] : ctx.projectiles.move[i];
  const od = fromZone ? ctx.zones.depth[i] : ctx.projectiles.depth[i];
  ds.depth = od !== 255 ? od : slot === 0 ? 1 : 2;
  ds.push = fromZone ? ctx.zones.pushP[i] : ctx.projectiles.pushP[i];
  ds.extra = fromZone ? ctx.zones.extra[i] : ctx.projectiles.extra[i];
  return ds;
}

/** Task PC-R (the owner's "One hit per Pokémon", 2026-12-03): the player's charge touches enemy `e` (Pokémon
 *  collision). The charge's hit zone checks every 0.08 s, and a 24 m/s dash can reach a body between two checks and shove
 *  it out of reach, so the touch strikes it now unless this charge struck it already. `knock` false drops the hit's own
 *  fixed knockback (variant C, the owner: "Weight push replaces it"). False when it did not strike */
export function dashContactHit(ctx: SimContext, e: number, knock: boolean): boolean {
  const Z = ctx.zones, P = ctx.player, E = ctx.enemies;
  if (E.dashHit[e] === P.dashSerial || !hurtable(ctx, e)) return false;
  for (let i = 0; i < Z.hi; i++) {
    if (!Z.alive[i] || Z.kind[i] !== ZK.dashHit || !Z.attach[i]) continue;
    E.dashHit[e] = P.dashSerial;
    const spec = fill(ctx, i, E.x[e] - P.x, E.z[e] - P.z, true);
    if (!knock) spec.knock = 0;
    damageEnemy(ctx, e, Z.dmg[i], spec);
    return true;
  }
  return false;
}

/** Phase 8b: where a shot ends (it hits, stops or runs out): Kindle puts Heat on the ground there */
function endShot(ctx: SimContext, i: number) {
  const Pr = ctx.projectiles;
  if (Pr.fx[i] === 1 && Pr.kind[i] !== PK.hostile) applyAgent(ctx, 'heat', Pr.x[i], Pr.z[i], Pr.fxR[i]);
  Pr.kill(i);
}

function explode(ctx: SimContext, i: number) {
  const Pr = ctx.projectiles;
  const r = Pr.aoe[i];
  const x = Pr.x[i], z = Pr.z[i];
  const n = enemiesInRadius(ctx, x, z, r);
  const E = ctx.enemies;
  for (let k = 0; k < n; k++) {
    const e = hitScratch[k];
    damageEnemy(ctx, e, Pr.dmg[i], fill(ctx, i, E.x[e] - x, E.z[e] - z));
  }
  eachBodyIn(ctx, x, z, r, (b) => effectOnBody(ctx, b, Pr.move[i], Pr.dmg[i], Pr.element[i], ctx.bodies.x[b] - x, ctx.bodies.z[b] - z, Pr.pushP[i], Pr.holdP[i]));
  applyAgent(ctx, agentOf(ELEMENTS[Pr.element[i]]), x, z, r * 0.8);
  ctx.events.push({ t: 'ring', x, z, r, element: ELEMENTS[Pr.element[i]], life: 0.35 });
  // Phase 8b Burrow: a Grass patch where it lands (Create, through the resolver)
  if (Pr.fx[i] === 2) resolve(ctx, { verb: 'create', power: 0, type: ELEMENTS[Pr.element[i]], owner: TEAM.player, x, z, dx: 0, dz: 0, r: Pr.fxR[i], source: { kind: 'move', id: Pr.move[i], name: 'Burrow' }, target: { kind: 'tile', id: -1 }, template: 'bramble' });
  void brambleAt;
}

/** Phase 2B: a spatial shot ended at (x, y, z): it stops there (Kindle's heat is put down at that point) */
function shotEnd(ctx: SimContext, i: number, why: 'world' | 'actor' | 'range', kind: number, x: number, y: number, z: number) {
  const Pr = ctx.projectiles;
  Pr.x[i] = x; Pr.y[i] = y; Pr.z[i] = z;
  ctx.events.push({ t: 'shotEnd', why, kind, x: Pr.x[i], y: Pr.y[i], z: Pr.z[i], element: ELEMENTS[Pr.element[i]] });
  endShot(ctx, i);
}

const LIN = new Contacts(32);
/** every actor in order (pierce is counted below, so repeat contacts with an actor already hit spend none) */
const LINQ = spatialQuery({ mask: MASK.shot, block: SK.enemy | SK.body, pierce: Infinity, selfKind: SK.player, selfId: 0 });

/** s: a homing shot whose target is gone forgets it once it is this old */
const FORGET = 0.1;

/** an aimed shot that steers (Pr.traj 2 and 3), before it moves: a homing one toward the middle of its target, an
 *  out-and-back one home to the partner's middle. False when it came home and ended */
function steer3D(ctx: SimContext, i: number, dt: number): boolean {
  const Pr = ctx.projectiles, E = ctx.enemies, P = ctx.player, H = ctx.rules.archetypes.homing, O = ctx.rules.archetypes.boomerang;
  let tx: number, ty: number, tz: number, sp: number, turn: number;
  if (Pr.traj[i] === 2) {
    const t = Pr.target[i];
    if (t < 0) return true;
    if (!E.alive[t]) { if (Pr.t[i] > FORGET) Pr.target[i] = -1; return true; }
    tx = E.x[t]; ty = E.y[t] + E.tall[t] / 2; tz = E.z[t]; sp = Pr.speed[i] * (1 + Pr.t[i] * H.gain); turn = H.turn;
  } else {
    if (Pr.t[i] < Pr.maxLife[i] * O.out) return true;
    tx = P.x; ty = P.y + partnerHeight(P.species, ctx.rules) / 2; tz = P.z; sp = Pr.speed[i] * O.back; turn = O.turn;
  }
  const dx = tx - Pr.x[i], dy = ty - Pr.y[i], dz = tz - Pr.z[i], L = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1, k = Math.min(1, turn * dt);
  Pr.vx[i] += ((dx / L) * sp - Pr.vx[i]) * k; Pr.vy[i] += ((dy / L) * sp - Pr.vy[i]) * k; Pr.vz[i] += ((dz / L) * sp - Pr.vz[i]) * k;
  if (Pr.traj[i] === 3 && L < O.home && Pr.t[i] > O.after) { Pr.kill(i); return false; }
  return true;
}

/**
 * One tick of an aimed shot (Pr.traj 1 to 3, launched by sim/aim.ts). It moves along its own velocity, x / y / z alike,
 * with no gravity and no tie to the ground; a homing or an out-and-back one steers first (steer3D). The tick's whole path
 * is swept (src/sim/spatial.ts) with the shot's radius against bodies and its room against the world, by the query the
 * crosshair's check uses (attackcheck.ts shotQuery), and the contacts apply in the order the shot reaches them: each enemy
 * or body once (an out-and-back one again after a while), spending a pierce; the first world solid, or the actor that uses
 * up the last pierce, ends it there. A straight shot's flight is its reach from the origin (Pr.rem), clipped exactly on the
 * last tick, so it can never hit past it.
 */
function fly3D(ctx: SimContext, i: number, dt: number) {
  const Pr = ctx.projectiles;
  if (Pr.traj[i] !== 1) {
    if (Pr.life[i] <= 0) { shotEnd(ctx, i, 'range', 0, Pr.x[i], Pr.y[i], Pr.z[i]); return; }
    if (!steer3D(ctx, i, dt)) return;
  }
  const vx = Pr.vx[i], vy = Pr.vy[i], vz = Pr.vz[i], v = Math.sqrt(vx * vx + vy * vy + vz * vz), rem = Pr.rem[i];
  const x0 = Pr.x[i], y0 = Pr.y[i], z0 = Pr.z[i];
  if (!(v > 0) || !(rem > 0)) { shotEnd(ctx, i, 'range', 0, x0, y0, z0); return; }
  const seg = Math.min(v * dt, rem), ux = vx / v, uy = vy / v, uz = vz / v, again = Pr.traj[i] === 3 ? ctx.rules.archetypes.boomerang.again : 999;
  const n = sweep(ctx, x0, y0, z0, ux, uy, uz, seg, shotQuery(ctx, LINQ, Pr.radius[i], Pr.room[i]), LIN);
  const E = ctx.enemies;
  for (let k = 0; k < n; k++) {
    const kind = LIN.kind[k], id = LIN.id[k];
    if (kind & SK_WORLD) { shotEnd(ctx, i, 'world', kind, LIN.x[k], LIN.y[k], LIN.z[k]); return; }
    if (kind === SK.enemy) {
      if (Pr.recentlyHit(i, id, ctx.time)) continue;
      Pr.markHit(i, id, ctx.time + again);
      damageEnemy(ctx, id, Pr.dmg[i], fill(ctx, i, vx || E.x[id] - x0, vz || E.z[id] - z0));
    } else {
      if (ctx.bodies.holdT[id] > 0 || Pr.recentlyHit(i, -2 - id, ctx.time)) continue; // your own effects pass a body you hold
      Pr.markHit(i, -2 - id, ctx.time + 999);
      effectOnBody(ctx, id, Pr.move[i], Pr.dmg[i], Pr.element[i], vx, vz, Pr.pushP[i], Pr.holdP[i]);
    }
    if (Pr.pierce[i] >= 0 && --Pr.pierce[i] < 0) { shotEnd(ctx, i, 'actor', kind, LIN.x[k], LIN.y[k], LIN.z[k]); return; }
  }
  Pr.x[i] = x0 + ux * seg; Pr.y[i] = y0 + uy * seg; Pr.z[i] = z0 + uz * seg;
  Pr.rem[i] = rem - seg;
  if (!(Pr.rem[i] > 1e-6)) shotEnd(ctx, i, 'range', 0, Pr.x[i], Pr.y[i], Pr.z[i]);
}
/** the kind an aimed shot has while it flies its own way (0: planar) */
const FLIES = [-1, PK.straight, PK.homing, PK.boomerang];

export const projectileSystem = {
  name: 'projectiles',
  update(ctx: SimContext, dt: number) {
    const Pr = ctx.projectiles;
    const E = ctx.enemies;
    const P = ctx.player;
    const W = worldOf(ctx);
    const lightBodies = capsOn(ctx, 'interception');
    // the active partner's hurt cylinder (rules/sizing.ts: its size class, or the old shared 0.55 m × 1.2 m)
    const pr = partnerRadius(P.species, ctx.rules), ph = partnerHeight(P.species, ctx.rules);
    for (let i = 0; i < Pr.hi; i++) {
      if (!Pr.alive[i]) continue;
      // a caught shot waits at the hold point (Phase 8a); it neither ages nor hits until it is released
      if (Pr.heldT[i] > 0) { tickHeldShot(ctx, i, dt); continue; }
      Pr.life[i] -= dt;
      Pr.t[i] += dt;
      const kind = Pr.kind[i];
      // shots leave their element on the ground they cross: Embers light grass, Water Gun wets it…
      if ((ctx.tick + i) % 3 === 0 && kind !== PK.lob && kind !== PK.orbit) applyAgent(ctx, agentOf(ELEMENTS[Pr.element[i]]), Pr.x[i], Pr.z[i], 0.5);

      // an aimed shot flies its own way (anything that made it another kind takes it off that way)
      if (Pr.traj[i]) { if (kind === FLIES[Pr.traj[i]]) { fly3D(ctx, i, dt); continue; } Pr.traj[i] = 0; }

      if (kind === PK.hostile) {
        const hx = Pr.x[i], hy = Pr.y[i], hz = Pr.z[i];
        Pr.x[i] += Pr.vx[i] * dt;
        Pr.z[i] += Pr.vz[i] * dt;
        {
          // I1c: cover on Rapier (F65): the segment flown against the walls, and the ground band
          Pr.y[i] += Pr.vy[i] * dt;
          if (shotStopped(ctx, hx, hy, hz, Pr.x[i], Pr.y[i], Pr.z[i]) || W.surfaceAt(Pr.x[i], Pr.y[i], Pr.z[i]) > Pr.y[i] - 0.15) { Pr.kill(i); continue; }
        }
        // rocks and boulders are cover: enemy shots stop on them
        let blocked = false;
        eachBodyIn(ctx, Pr.x[i], Pr.z[i], Pr.radius[i], (b) => { if (tpl(ctx, b).weight >= 1) blocked = true; });
        if (blocked) { Pr.kill(i); continue; }
        const dx = P.x - Pr.x[i], dz = P.z - Pr.z[i];
        const rr = Pr.radius[i] + pr;
        // a Guard deflect window reaches a little further than the body, so a timed tap meets the shot
        // Phase 8a: Guard deflects only shots no heavier than the guarding Pokémon (shots are Weight 0 or 1)
        const canDeflect = deflecting(ctx) && (!lightBodies || Pr.weight[i] <= guardWeight(ctx));
        const reach = canDeflect ? rr + 0.9 : rr;
        if (dx * dx + dz * dz < reach * reach && Math.abs(P.y + ph * 0.5 - Pr.y[i]) < 1.0 + ph * 0.5) {
          if (canDeflect) { deflectShot(ctx, i); continue; }
          if (dx * dx + dz * dz < rr * rr) {
            const res = damagePlayer(ctx, Pr.dmg[i], Pr.x[i], Pr.z[i], 0.5, lightBodies ? Pr.weight[i] : 0, ELEMENTS[Pr.element[i]], { kind: 'shot', name: Pr.src[i] >= 0 ? ctx.speciesIndex[Pr.src[i]].name : '' }, Pr.src[i] >= 0 ? channelOf(ctx.speciesIndex[Pr.src[i]]) : 'physical');
            // an enemy shot of Fire, Water, Ice or Electric coats the Pokémon it hits (light)
            if (res === 'hit') coatMember(ctx, P.m, agentIndex(ELEMENTS[Pr.element[i]]), 1);
            Pr.kill(i);
            continue;
          }
        }
        if (Pr.life[i] <= 0) Pr.kill(i);
        continue;
      }

      if (kind === PK.homing) {
        const t = Pr.target[i];
        if (t >= 0 && E.alive[t]) {
          const dx = E.x[t] - Pr.x[i], dz = E.z[t] - Pr.z[i], L = dhypot(dx, dz) || 1;
          const H = ctx.rules.archetypes.homing, turn = Math.min(1, H.turn * dt);
          const sp = Pr.speed[i] * (1 + Pr.t[i] * H.gain);
          Pr.vx[i] += ((dx / L) * sp - Pr.vx[i]) * turn;
          Pr.vz[i] += ((dz / L) * sp - Pr.vz[i]) * turn;
        } else if (Pr.t[i] > FORGET) {
          Pr.target[i] = -1;
        }
      } else if (kind === PK.boomerang) {
        const O = ctx.rules.archetypes.boomerang, out = Pr.t[i] < Pr.maxLife[i] * O.out;
        if (!out) {
          const dx = P.x - Pr.x[i], dz = P.z - Pr.z[i], L = dhypot(dx, dz) || 1;
          const sp = Pr.speed[i] * O.back;
          Pr.vx[i] += ((dx / L) * sp - Pr.vx[i]) * Math.min(1, O.turn * dt);
          Pr.vz[i] += ((dz / L) * sp - Pr.vz[i]) * Math.min(1, O.turn * dt);
          if (L < O.home && Pr.t[i] > O.after) { Pr.kill(i); continue; }
        }
      } else if (kind === PK.orbit) {
        const a = Pr.ax[i] + Pr.t[i] * Pr.speed[i]; // phase + rad/s * t
        const R = Pr.aoe[i];
        Pr.x[i] = P.x + dsin(a) * R;
        Pr.z[i] = P.z + dcos(a) * R;
      }

      const sx0 = Pr.x[i], sy0 = Pr.y[i], sz0 = Pr.z[i]; // I1c: where it flew from this tick (F65)
      if (kind !== PK.orbit) {
        Pr.x[i] += Pr.vx[i] * dt;
        Pr.z[i] += Pr.vz[i] * dt;
      }
      const ground = W.surfaceAt(Pr.x[i], GROUND, Pr.z[i]);
      if (kind === PK.lob) {
        const f = 1 - Math.max(0, Pr.life[i]) / Pr.maxLife[i];
        Pr.y[i] = ground + 0.6 + dsin(f * Math.PI) * 4.5;
        if (Pr.life[i] <= 0) { explode(ctx, i); Pr.kill(i); }
        continue;
      }
      if (kind !== PK.orbit) {
        // a shot keeps its height, sinks off a ledge (7 m/s) and stops on a rising cliff face
        const prev = Pr.y[i];
        if (ground + 0.7 > prev + 0.6) { endShot(ctx, i); continue; }
        Pr.y[i] = Math.max(ground + 0.7, prev - 7 * dt);
      } else Pr.y[i] = Math.max(ground + 0.7, P.y + 0.8);


      // collisions
      const n = ctx.grid.query(Pr.x[i], Pr.z[i], Pr.radius[i] + 2.5);
      for (let k = 0; k < n && Pr.alive[i]; k++) {
        const e = ctx.grid.result[k];
        if (!E.alive[e] || E.spawnT[e] < 0.25) continue;
        const dx = E.x[e] - Pr.x[i], dz = E.z[e] - Pr.z[i];
        const rr = Pr.radius[i] + E.radius[e];
        if (dx * dx + dz * dz > rr * rr) continue;
        // a shot passes over a creature on the floor below (or under one on the ledge above)
        if (kind !== PK.orbit && Math.abs(Pr.y[i] - (E.y[e] + E.tall[e] * 0.5)) > 1.1 + E.tall[e] * 0.5) continue;
        if (Pr.recentlyHit(i, e, ctx.time)) continue;
        const cool = kind === PK.boomerang ? ctx.rules.archetypes.boomerang.again : kind === PK.orbit ? 0.45 : 999;
        Pr.markHit(i, e, ctx.time + cool);
        damageEnemy(ctx, e, Pr.dmg[i], fill(ctx, i, Pr.vx[i] || dx, Pr.vz[i] || dz));
        if (Pr.pierce[i] >= 0) {
          Pr.pierce[i]--;
          if (Pr.pierce[i] < 0) {
            endShot(ctx, i);
          }
        }
      }
      // bodies: a shot that reaches a rock hits it (and stops, unless it pierces)
      if (Pr.alive[i] && kind !== PK.orbit) {
        eachBodyIn(ctx, Pr.x[i], Pr.z[i], Pr.radius[i], (b) => {
          if (!Pr.alive[i] || Pr.recentlyHit(i, -2 - b, ctx.time)) return;
          Pr.markHit(i, -2 - b, ctx.time + 999);
          effectOnBody(ctx, b, Pr.move[i], Pr.dmg[i], Pr.element[i], Pr.vx[i], Pr.vz[i], Pr.pushP[i], Pr.holdP[i]);
          if (Pr.pierce[i] >= 0) { Pr.pierce[i]--; if (Pr.pierce[i] < 0) endShot(ctx, i); }
        });
      } else if (Pr.alive[i]) {
        eachBodyIn(ctx, Pr.x[i], Pr.z[i], Pr.radius[i], (b) => {
          if (Pr.recentlyHit(i, -2 - b, ctx.time)) return;
          Pr.markHit(i, -2 - b, ctx.time + 0.45);
          effectOnBody(ctx, b, Pr.move[i], Pr.dmg[i], Pr.element[i], ctx.bodies.x[b] - P.x, ctx.bodies.z[b] - P.z, Pr.pushP[i], Pr.holdP[i]);
        });
      }
      if (Pr.alive[i] && Pr.life[i] <= 0) endShot(ctx, i);
      // out of bounds / hit wall
      if (Pr.alive[i] && kind === PK.straight && ground > Pr.y[i] + 1.5) endShot(ctx, i);
      // trees, rock masses and buildings stop your shots too (cover works both ways; on Rapier, I1c F65)
      else if (Pr.alive[i] && (kind === PK.straight || kind === PK.homing || kind === PK.boomerang) && shotStopped(ctx, sx0, sy0, sz0, Pr.x[i], Pr.y[i], Pr.z[i])) endShot(ctx, i);
    }
    // Phase 8a: shots of opposite teams that overlap after moving: deflect, catch or cancel by Weight
    interceptPass(ctx);
  },
};

export const zoneSystem = {
  name: 'zones',
  update(ctx: SimContext, dt: number) {
    const Z = ctx.zones;
    const E = ctx.enemies;
    const P = ctx.player;
    const W = worldOf(ctx);
    // Pokémon collision (task PC-R): a charge strikes each Pokémon once; the dash response (the running move's own entry
    // first, as the touch reads it in sim/contacts.ts) says whether its hit keeps its own knockback
    const hitKnock = responseFor(ctx.rules.collision, 'dash', P.reflexDash ? undefined : P.dashMove).hitKnock;
    for (let i = 0; i < Z.hi; i++) {
      if (!Z.alive[i]) continue;
      if (Z.attach[i]) { Z.x[i] = P.x; Z.z[i] = P.z; }
      const kind = Z.kind[i];

      if (Z.delay[i] > 0) {
        Z.delay[i] -= dt;
        if (Z.delay[i] > 0) continue;
        // detonate
        if (kind === ZK.meteor) {
          const n = enemiesInRadius(ctx, Z.x[i], Z.z[i], Z.radius[i]);
          for (let k = 0; k < n; k++) {
            const e = hitScratch[k];
            damageEnemy(ctx, e, Z.dmg[i], fill(ctx, i, E.x[e] - Z.x[i], E.z[e] - Z.z[i], true));
          }
          eachBodyIn(ctx, Z.x[i], Z.z[i], Z.radius[i], (b) => effectOnBody(ctx, b, Z.move[i], Z.dmg[i], Z.element[i], ctx.bodies.x[b] - Z.x[i], ctx.bodies.z[b] - Z.z[i], Z.pushP[i], Z.holdP[i]));
          applyAgent(ctx, agentOf(ELEMENTS[Z.element[i]]), Z.x[i], Z.z[i], Z.radius[i] * 0.8);
          ctx.events.push({ t: 'ring', x: Z.x[i], z: Z.z[i], r: Z.radius[i], element: ELEMENTS[Z.element[i]], life: 0.5 });
          ctx.events.push({ t: 'shake', amount: 0.2, x: Z.x[i], z: Z.z[i] });
          Z.kill(i);
          continue;
        }
        if (kind === ZK.hostileSlam) {
          const dx = P.x - Z.x[i], dz = P.z - Z.z[i];
          if (dx * dx + dz * dz < Z.radius[i] * Z.radius[i] && P.y - W.surfaceAt(P.x, GROUND, P.z) < 1.2) damagePlayer(ctx, Z.dmg[i], Z.x[i], Z.z[i], 1.6, 3, ELEMENTS[Z.element[i]], { kind: 'zone', name: Z.src[i] >= 0 ? ctx.speciesIndex[Z.src[i]].name : '' }, Z.src[i] >= 0 ? channelOf(ctx.speciesIndex[Z.src[i]]) : 'physical');
          ctx.events.push({ t: 'ring', x: Z.x[i], z: Z.z[i], r: Z.radius[i], element: ELEMENTS[Z.element[i]], life: 0.5 });
          ctx.events.push({ t: 'shake', amount: 0.5, x: Z.x[i], z: Z.z[i] });
          Z.kill(i);
          continue;
        }
      }

      Z.life[i] -= dt;
      if (Z.life[i] <= 0) { Z.kill(i); continue; }
      Z.tickT[i] -= dt;
      const doTick = Z.tickT[i] <= 0;
      if (doTick) Z.tickT[i] = Z.tick[i];

      if (kind === ZK.heal) continue;
      if (kind === ZK.steam) {
        // steam: enemies inside lose their target and stop shooting (bosses see through it)
        const ns = enemiesInRadius(ctx, Z.x[i], Z.z[i], Z.radius[i]);
        for (let k = 0; k < ns; k++) { const e = hitScratch[k]; if (!(E.roles[e] & 4)) E.blind[e] = Math.max(E.blind[e], 0.3); }
        continue;
      }
      const n = enemiesInRadius(ctx, Z.x[i], Z.z[i], Z.radius[i]);
      for (let k = 0; k < n; k++) {
        const e = hitScratch[k];
        if (Z.pull[i] > 0) {
          const dx = Z.x[i] - E.x[e], dz = Z.z[i] - E.z[e], L = dhypot(dx, dz) || 1;
          const pull = (E.roles[e] & 4) ? 0 : Z.pull[i];
          E.x[e] += (dx / L) * pull * dt;
          E.z[e] += (dz / L) * pull * dt;
        }
        if (kind === ZK.root) E.root[e] = Math.max(E.root[e], 0.3);
        if (!doTick) continue;
        if (kind === ZK.dashHit) {
          // Pokémon collision (task PC-R): one hit per Pokémon per charge, and the hit's own knockback per the response
          if (E.dashHit[e] === P.dashSerial || !hurtable(ctx, e) || !chargeMeets(ctx, P.x, P.z, Z.radius[i], SK.enemy, e)) continue;
          E.dashHit[e] = P.dashSerial;
          const spec = fill(ctx, i, E.x[e] - P.x, E.z[e] - P.z, true);
          if (!hitKnock) spec.knock = 0;
          damageEnemy(ctx, e, Z.dmg[i], spec);
        } else {
          damageEnemy(ctx, e, Z.dmg[i], fill(ctx, i, E.x[e] - Z.x[i], E.z[e] - Z.z[i], true));
        }
      }
      if (doTick && kind !== ZK.hostileSlam) {
        const fromP = kind === ZK.dashHit;
        eachBodyIn(ctx, Z.x[i], Z.z[i], Z.radius[i], (b) => (!fromP || chargeMeets(ctx, P.x, P.z, Z.radius[i], SK.body, b)) && effectOnBody(ctx, b, Z.move[i], Z.dmg[i], Z.element[i], ctx.bodies.x[b] - (fromP ? P.x : Z.x[i]), ctx.bodies.z[b] - (fromP ? P.z : Z.z[i]), Z.pushP[i], Z.holdP[i]));
        // Phase 8a: a pushing or holding zone (a dash, a whirlpool, a Fire Spin) meets enemy shots inside it
        if (Z.pushP[i] || Z.holdP[i]) {
          const zx = Z.x[i], zz = Z.z[i], zr = Z.radius[i];
          forceOnShots(ctx, Z.pushP[i], Z.holdP[i], ELEMENTS[Z.element[i]], TEAM.player, 'zone', Z.move[i],
            (x, z, r) => (x - zx) ** 2 + (z - zz) ** 2 <= (zr + r) ** 2,
            (x, z) => (fromP ? [x - P.x, z - P.z] : [x - zx, z - zz]));
        }
        applyAgent(ctx, agentOf(ELEMENTS[Z.element[i]]), Z.x[i], Z.z[i], Z.radius[i] * 0.7);
      }
    }
  },
};

