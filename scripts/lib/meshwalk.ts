// Real walkers on a mesh world (task G1a; scripts/worldcheck.ts): the trainer of every size class driven from the spawn
// to each station its width group must reach, through the real systems (player physics on the character controller,
// the navmesh route), timed; and an enemy of each width group pursuing the player standing at each such station, with
// its footprint's clipping depth into walls or ground measured on every grounded tick (ROADMAP F118's measure, F120's
// limit: 6 cm on the new 3D maps). The tile maps' walkers are scripts/navwalk.ts; this is the same method on a map with
// no tile grid.
import { createRun, disposeRun, step } from '../../src/sim/run';
import { spawnEnemy } from '../../src/sim/enemies';
import { NO_INPUT, type SimContext } from '../../src/sim/types';
import { worldOf } from '../../src/sim/worldquery';
import { RANGE } from '../../src/mods';
import { partnerFootprint, partnerHeight } from '../../src/rules/sizing';
import type { WidthGroup } from '../../src/rules/envelope';
import type { Vec3 } from '../../src/world/model';

/** the trainer of every size class (navwalk's TRAINERS_PHYSICS) and its width group */
export const TRAINERS: [string, string, WidthGroup][] = [['tiny', 'pichu', 'narrow'], ['small', 'totodile', 'narrow'], ['medium', 'croconaw', 'narrow'], ['large', 'tauros', 'large'], ['xl', 'feraligatr', 'xl']];
/** an enemy of each width group (navwalk's WALKERS) */
export const WALKERS: [WidthGroup, string][] = [['narrow', 'slugma'], ['large', 'heracross'], ['xl', 'onix']];
const GI: Record<WidthGroup, number> = { narrow: 0, large: 1, xl: 2 };

/** no spawns, no objectives, no far-enemy relocation (navwalk's `calm`) */
const CALM = { enemy: { despawnDistance: 1e9, holdRelocate: 1e9 }, ...(process.env.MESHWALK_RULES ? JSON.parse(process.env.MESHWALK_RULES) : {}) };

/** a run on the mesh map (the shape switch on, task SH2: a map with shape objects loads only with it, and a map without
 *  them plays the same either way) */
export function meshRun(map: string, species: string): SimContext {
  const ctx = createRun({ mode: RANGE, seed: 1, species, ruleOverrides: { ...CALM, physics: { engine: 'rapier' }, nav: { engine: 'navmesh' }, world: { source: 'mesh', map, shapes: true } } as never });
  const E = ctx.enemies;
  for (let e = 0; e < E.hi; e++) if (E.alive[e]) E.kill(e);
  return ctx;
}

export interface Walk { arrived: boolean; t: number; note: string; deepest: number; clipTicks: number; ticks: number }

/** the navmesh route of group g from a to b as waypoints at most 1 m apart, or null */
function route(ctx: SimContext, g: WidthGroup, a: Vec3, b: Vec3): [number, number][] | null {
  const N = ctx.nav!.navFor(worldOf(ctx)), P = new Float64Array(3);
  const F = N.field(GI[g], 'meshwalk', b[0], b[1], b[2], ctx.rules.nav.goalSnap);
  const p = N.locate(GI[g], a[0], a[1], a[2], ctx.rules.nav.snap, P);
  const pts = F && p >= 0 ? N.graphs[GI[g]].straight(F, p, P[0], P[2]) : [];
  if (!pts.length) return null;
  const out: [number, number][] = [[a[0], a[2]]];
  for (const [x, z] of pts) {
    const [px, pz] = out[out.length - 1], n = Math.ceil(Math.hypot(x - px, z - pz));
    for (let s = 1; s <= n; s++) out.push([px + ((x - px) * s) / n, pz + ((z - pz) * s) / n]);
  }
  return out;
}

/** drive the trainer from the spawn to `to` along its group's route; arrival within 1.2 m in plan and 0.7 m in height */
export function driveTrainer(map: string, species: string, g: WidthGroup, to: Vec3): Walk {
  const ctx = meshRun(map, species);
  try {
    const P = ctx.player, from: Vec3 = [P.x, P.y, P.z], path = route(ctx, g, from, to);
    if (!path) return { arrived: false, t: 0, note: 'no route', deepest: 0, clipTicks: 0, ticks: 0 };
    const len = path.length, budget = len / 2.5 * 2 + 5, t0 = ctx.time, foot = partnerFootprint(P.species, ctx.rules), tall = partnerHeight(P.species, ctx.rules);
    let i = 0, best = 0, last = ctx.time, clipTicks = 0, ticks = 0;
    while (ctx.time - t0 < budget) {
      P.iframes = 1; P.hp = P.maxHp;
      // the nearest waypoint among the next few, then the one after it
      let nd = Infinity;
      for (let j = i; j < Math.min(len, i + 8); j++) { const d = Math.hypot(path[j][0] - P.x, path[j][1] - P.z); if (d < nd) { nd = d; i = j; } }
      if (i < len - 1 && nd < 0.6) i++;
      const [tx, tz] = path[Math.min(len - 1, i + 1)], dx = tx - P.x, dz = tz - P.z, L = Math.hypot(dx, dz) || 1;
      step(ctx, { ...NO_INPUT, mx: dx / L, mz: dz / L });
      ticks++;
      if (!ctx.physics!.bodyClear(ctx.world, P.x, P.y, P.z, foot, tall, 2e-3)) clipTicks++;
      if (i > best) { best = i; last = ctx.time; }
      if (Math.hypot(to[0] - P.x, to[2] - P.z) < 1.2 && Math.abs(P.y - to[1]) < 0.7) return { arrived: true, t: ctx.time - t0, note: '', deepest: 0, clipTicks, ticks };
      if (ctx.time - last > 6) return { arrived: false, t: ctx.time - t0, note: `stuck at ${P.x.toFixed(2)},${P.y.toFixed(2)},${P.z.toFixed(2)} (waypoint ${i}/${len})`, deepest: 0, clipTicks, ticks };
    }
    return { arrived: false, t: budget, note: 'budget', deepest: 0, clipTicks, ticks };
  } finally { disposeRun(ctx); }
}

/** how deep (m) a walker clips: how far its footprint must shrink (5 mm steps, up to 0.5) to clear what stops a body
 *  from a step (+1 cm) over the feet to the head on Rapier (navwalk's measure, World.fits' rule), or how far the ground
 *  under its axis stands over its feet (F120: "extended to the ground under the step"), whichever is deeper; 0 when clear */
function clipDepth(ctx: SimContext, x: number, z: number, y: number, r: number, tall: number): number {
  const P = ctx.nav!.physFor(worldOf(ctx)), st = ctx.rules.player.stepHeight, y0 = y + st + 0.01, y1 = y + Math.max(tall, st + 0.06);
  let d = 0;
  while (d < 0.5 && P.bodyOverlap(x, y0, y1, z, r - 2e-3 - d) > 0) { d += 0.005; if (r - 2e-3 - d < 0.005) { d = 0.5; break; } }
  const g = P.bodySupportBelow(x, y + st, z);
  return Math.max(d, g > y ? g - y : 0);
}

/** an enemy of group g pursues the player standing at `at` from the spawn; clipping measured on grounded ticks */
export function pursue(map: string, g: WidthGroup, species: string, at: Vec3): Walk {
  const ctx = meshRun(map, 'pichu');
  try {
    const P = ctx.player, E = ctx.enemies, [sx, , sz] = [P.x, P.y, P.z];
    const stand = () => { P.x = P.px = at[0]; P.z = P.pz = at[2]; P.y = P.py = at[1]; P.vx = P.vz = P.vy = P.kx = P.kz = 0; P.grounded = true; };
    stand();
    const e = spawnEnemy(ctx, species, sx, sz, 0);
    if (e < 0) return { arrived: false, t: 0, note: 'no spawn', deepest: 0, clipTicks: 0, ticks: 0 };
    E.spawnT[e] = 1;
    const len = route(ctx, g, [sx, E.y[e], sz], at)?.length ?? 200, budget = len / 2.5 * 2 + 5, t0 = ctx.time;
    let deepest = 0, clipTicks = 0, ticks = 0;
    while (ctx.time - t0 < budget) {
      P.iframes = 1; P.hp = P.maxHp; stand();
      step(ctx, NO_INPUT);
      if (!E.alive[e]) return { arrived: false, t: ctx.time - t0, note: 'died', deepest, clipTicks, ticks };
      if (E.mesh[e] !== 1 && E.vy[e] === 0) {
        ticks++;
        const d = clipDepth(ctx, E.x[e], E.z[e], E.y[e], E.foot[e], E.tall[e]);
        if (d > 0) { clipTicks++; if (d > deepest && process.env.MESHWALK_DEBUG) console.log(`clip ${species} ${d.toFixed(3)} at ${E.x[e].toFixed(2)},${E.y[e].toFixed(2)},${E.z[e].toFixed(2)} mesh ${E.mesh[e]}`); deepest = Math.max(deepest, d); }
      }
      if (Math.hypot(E.x[e] - at[0], E.z[e] - at[2]) < 2.5) return { arrived: true, t: ctx.time - t0, note: '', deepest, clipTicks, ticks };
    }
    return { arrived: false, t: budget, note: `ended ${E.x[e].toFixed(1)},${E.z[e].toFixed(1)}`, deepest, clipTicks, ticks };
  } finally { disposeRun(ctx); }
}
