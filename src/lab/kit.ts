// The move lab's kit for quick code (task ML; docs/LAB.md "Quick code"): what the function of a try file gets. The helpers come from the prototype
// docs/research/prototypes/moves-as-code.mjs, whose six moves they can hold (tests/fixtures/labtries/). A throwaway bridge: task MK
// gives the game its own signals for these moments.
import { PK, ZK } from '../sim/pools';
import { damageEnemy, healPlayer } from '../sim/combat';
import { fanTurn } from '../sim/attacktrace';
import { applyAgent } from '../sim/cells';
import { spawnEnemy } from '../sim/enemies';
import { compileMove, enemiesInRadius, hitScratch, nearestEnemy } from '../sim/moves';
import { GROUND, worldOf } from '../sim/worldquery';
import type { SimContext } from '../sim/types';

interface Watch { tasks: (() => unknown)[]; fail(e: unknown): void }
const WATCH = /* @__PURE__ */ new WeakMap<SimContext, Watch>();

/** Let quick code follow up in this run: its tasks run once a tick, after every system. `fail` hears of an error; the other tasks go on */
export function watchRun(ctx: SimContext, fail: (e: unknown) => void) {
  const w: Watch = { tasks: [], fail };
  WATCH.set(ctx, w);
  ctx.hooks.onTick.push(() => {
    const now = w.tasks;
    w.tasks = []; // a task may start another one
    for (const fn of now) try { if (!fn()) w.tasks.push(fn); } catch (e) { w.fail(e); }
  });
}

/** call fn once a tick from this tick on, until it returns true */
function follow(ctx: SimContext, fn: () => unknown) { WATCH.get(ctx)?.tasks.push(fn); }

/** The Pokémon moves `metres` along (dx, dz) as a dash that hits nobody. A dash coasts on when its time is over, so this one is stopped by
 *  the distance it went, or by its time when something is in the way */
function hop(ctx: SimContext, dx: number, dz: number, metres: number) {
  const P = ctx.player, x = P.x, z = P.z, until = ctx.time + 2 * metres / ctx.rules.player.dashSpeed;
  P.dashDx = dx; P.dashDz = dz; P.dashT = 1; P.reflexDash = true; P.dashMove = ''; P.kx = P.kz = 0;
  follow(ctx, () => {
    if (Math.hypot(P.x - x, P.z - z) < metres && ctx.time < until) return false;
    P.dashT = 0; P.vx = P.vz = 0;
    return true;
  });
}

/** the enemies that an instant attack struck: the hits its cast added */
function hitsOf(ctx: SimContext, cast: () => unknown): number[] {
  const n = ctx.events.length, out: number[] = [];
  cast();
  for (const ev of ctx.events.slice(n)) if (ev.t === 'hit' && ev.enemy !== undefined) out.push(ev.enemy);
  return out;
}

/** the player's shots that `cast` launched */
function shotsOf(ctx: SimContext, cast: () => unknown): number[] {
  const Pr = ctx.projectiles, before = Pr.alive.slice(0, Pr.hi), shots: number[] = [];
  cast();
  for (let i = 0; i < Pr.hi; i++) if (Pr.alive[i] && !before[i]) shots.push(i);
  return shots;
}

/** when shot i ends: then(i, the enemies it struck). Its fields keep their last values until the pool uses the place again */
function onShotEnd(ctx: SimContext, i: number, then: (i: number, struck: number[]) => void) {
  const Pr = ctx.projectiles, ring = Pr.hitE.length / Pr.cap;
  follow(ctx, () => {
    if (Pr.alive[i]) return false;
    then(i, [...Pr.hitE.subarray(i * ring, (i + 1) * ring)].filter((e) => e >= 0));
    return true;
  });
}

/** fn(k) every `every` seconds, `times` times, while enemy e is the same living one; fn returns true to end it */
function everyOn(ctx: SimContext, e: number, every: number, times: number, fn: (k: number) => unknown) {
  const E = ctx.enemies, gen = E.gen[e];
  let k = 0, next = ctx.time + every;
  follow(ctx, () => {
    if (!E.alive[e] || E.gen[e] !== gen) return true;
    if (ctx.time < next - 1e-6) return false;
    next += every;
    return fn(++k) === true || k >= times;
  });
}

type Shot = Record<string, { [i: number]: number; length: number }>;
/** every field of shot i, the list of who it struck included; spawnCopy makes a new shot of it (-1: no room) */
function readShot(ctx: SimContext, i: number): Shot {
  const Pr = ctx.projectiles, shot: Record<string, unknown> = {};
  for (const [k, a] of Object.entries(Pr)) if (ArrayBuffer.isView(a) && k !== 'alive') { const A = a as Float32Array, w = A.length / Pr.cap; shot[k] = A.slice(i * w, (i + 1) * w); }
  return shot as Shot;
}
function spawnCopy(ctx: SimContext, shot: Shot): number {
  const Pr = ctx.projectiles, i = Pr.spawn();
  if (i >= 0) for (const k of Object.keys(shot)) (Pr as unknown as Record<string, Float32Array>)[k].set(shot[k] as Float32Array, i * shot[k].length);
  return i;
}

export const KIT = {
  follow, hop, hitsOf, shotsOf, onShotEnd, everyOn, readShot, spawnCopy,
  // the game's own functions and codes
  damageEnemy, healPlayer, fanTurn, applyAgent, spawnEnemy, compileMove, nearestEnemy, enemiesInRadius, hitScratch, worldOf, GROUND, PK, ZK,
};
export type Kit = typeof KIT;
