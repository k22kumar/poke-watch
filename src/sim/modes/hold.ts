// Hold: the control-point objective as a mode of its own (docs/hero-shooter-pivot.md Q14). Stand within
// rules.objectives.hold.radius of the point for hold.time seconds to take it; Raiders standing on it drain the charge.
// On a map with a `contest` marker the point is there, and the Raid party leaves the `staging` marker named 'stageB' (team
// B's staging); without them, the fallbacks below (X1b-3: the tile habitat maps' contest floor and staging went with the
// tile World; G2b authors the markers on River Gorge and rebuilds the Raiders' approach routing). Hold is the 3v3's
// objective later.
//
// src/sim/objectives.ts still schedules and finishes objectives (Hunt and Transport are survivor-only and go with the
// loop); it calls these for everything Hold-specific. The HOLD Mode (src/mods) opens one at the start of a map.
import { balanceEnemy } from '../balance';
import { clamp } from '../../core/util';
import { dcos, dsin } from '../../core/detmath';
import { ringPoint, spawnEnemy } from '../enemies';
import { allowedAt } from '../placement';
import { ROLE } from '../pools';
import type { Objective, SimContext } from '../types';
import { worldOf, type WorldQuery } from '../worldquery';
import type { Marker } from '../../world/model';

/** the map's Hold contest point (its first `contest` marker), or null */
export const contestMarker = (W: WorldQuery): Marker | null => W.mesh.model.markers.find((m) => m.kind === 'contest') ?? null;
/** the map's team B staging (its `staging` marker named 'stageB'), or null */
export const stageBMarker = (W: WorldQuery): Marker | null => W.mesh.model.markers.find((m) => m.kind === 'staging' && m.name === 'stageB') ?? null;

/** where the point is: the map's contest marker, else `site()` (an open spot near the player) */
export function holdPoint(ctx: SimContext, site: () => [number, number]): [number, number] {
  const C = contestMarker(worldOf(ctx));
  return C ? [C.position[0], C.position[2]] : site();
}

/** how long the point is offered before it lapses: a map with a contest marker adds 30 s (the walk from staging A) */
export function holdOfferTime(ctx: SimContext): number {
  return contestMarker(worldOf(ctx)) ? ctx.rules.objectives.offerTime + 30 : ctx.rules.objectives.offerTime;
}

/** The Raid party (docs/hero-shooter-pivot.md Q14, Q20): four Raiders and a tank. The species are frozen from the
 *  survivor spawn pools' resolution for the first region (meadow), the table every Hold match was played on. A
 *  member's species is drawn from its list on rng.spawn. */
export const RAID_PARTY: readonly { count: number; roles: number; species: readonly string[] }[] = [
  { count: 4, roles: ROLE.raider, species: ['rattata', 'sandshrew', 'poliwag', 'mareep', 'sentret', 'pikachu', 'pichu', 'furret', 'doduo'] },
  { count: 1, roles: 0, species: ['turtwig', 'snorlax', 'heracross'] }, // a plain tank: its Bulwark shield went with the role (Q20)
];

/** the Raid party comes for the point: from the map's team B staging marker, else a point on the spawn ring */
export function spawnRaidParty(ctx: SimContext): number[] {
  const W = worldOf(ctx), S = stageBMarker(W), [rMin, rMax] = ctx.rules.enemy.spawnRadius;
  const [cx, cz] = S ? [S.position[0], S.position[2]] : ringPoint(ctx, rMin, rMax);
  const R = ctx.rules.roles, b = W.bound;
  const out: number[] = [];
  for (const m of RAID_PARTY) for (let c = 0; c < m.count; c++) {
    const id = ctx.rng.spawn.pick(m.species);
    const a = ctx.rng.spawn.range(0, Math.PI * 2), r = ctx.rng.spawn.range(0, 1.8);
    const x = clamp(cx + dsin(a) * r, -b, b), z = clamp(cz + dcos(a) * r, -b, b);
    // compatibility: a member that may not stand here is left out (the party still comes)
    if (!allowedAt(ctx, id, x, z)) { ctx.events.push({ t: 'spawnSkipped', species: id, reason: 'restricted habitat', x, z }); continue; }
    const i = spawnEnemy(ctx, id, x, z, m.roles);
    if (i < 0) continue;
    // a Raider's multipliers go on the spawn's base values (before any balance rule), which the rules then apply over
    if (m.roles & ROLE.raider) { const E = ctx.enemies; E.speed[i] = E.bSpeed[i] * R.raiderSpeed; E.hp[i] = E.bHp[i] * R.raiderHp; E.maxHp[i] = E.bHp[i] * R.raiderHp; balanceEnemy(ctx, i); }
    out.push(i);
  }
  return out;
}

/** one tick of a Hold: activation on arrival, charge while the player stands on it, the Raiders' drain.
 *  Returns 'activate' when the player has just arrived, 'taken' when the charge is full, else null. */
export function holdTick(ctx: SimContext, O: Objective, dt: number, dP: number): 'activate' | 'taken' | null {
  const R = ctx.rules.objectives, E = ctx.enemies, P = ctx.player;
  if (O.phase === 'offer') return dP < R.hold.radius ? 'activate' : null;
  if (O.phase !== 'active') return null;
  if (dP < R.hold.radius && P.faintT < 0) O.charge += dt / R.hold.time;
  // Raiders standing on the pad drain it
  const n = ctx.grid.query(O.x, O.z, 2);
  for (let k = 0; k < n; k++) { const e = ctx.grid.result[k]; if (E.alive[e] && E.roles[e] & ROLE.raider) O.charge -= R.hold.drain * dt; }
  O.charge = clamp(O.charge, 0, 1);
  return O.charge >= 1 ? 'taken' : null;
}
