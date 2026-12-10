// A Hold approach on a habitat map walked with the real player physics, as a track the camera follows (scripts/rigstats.ts:
// the 3D rig's bench). Split from scripts/habcam.ts and scripts/lib/cambench.ts when the tile chase rig's benches went
// (task X1b-2). The habitat maps are tile maps: X1b-3 decides this file with them.
import { createRun, step } from '../../src/sim/run';
import { clearance } from '../../src/world/habitat/validate';
import { pathBetween } from '../../src/world/locgen/nav';
import { NO_INPUT, type SimContext } from '../../src/sim/types';
import { RANGE } from '../../src/mods';

/** a calm run on a habitat map (every region is the recipe), as the Hold approach walks use it */
export function habitatRun(recipe: string, seed: number, species: string): SimContext {
  return createRun({ mode: RANGE, seed: 1, species, ruleOverrides: { worldgen: { mode: 'generated', regionSeed: seed, locations: { meadow: recipe, dusk: recipe, badlands: recipe, frost: recipe } } } as never });
}

/** walk the trainer from the spawn to the contest point along the direct or the flank approach with the real player
 *  physics; null when the walk does not get there */
export function walkPath(ctx: SimContext, which: 'direct' | 'flank'): { path: number[]; ticks: { x: number; y: number; z: number; vx: number; vz: number; tile: number; g: boolean }[] } | null {
  const W = ctx.world, m = W.map, n = W.w * W.h, H = W.hab!, cl = clearance(m), N = cl.length;
  const allow = new Uint8Array(N); for (let v = 0; v < N; v++) allow[v] = cl[v] >= 0.75 ? 1 : 0;
  if (W.hazard) for (let k = 0; k < n; k++) if (W.hazard[k]) allow[k] = 0;
  const from = m.spawn[1] * W.w + m.spawn[0], to = Math.floor(H.contest.y) * W.w + Math.floor(H.contest.x);
  const first = pathBetween(m, from, to, allow); if (!first) return null;
  let path = first;
  if (which === 'flank') {
    const a = new Uint8Array(allow);
    for (const v of first) { const k = v % n, x = k % W.w, y = (k / W.w) | 0; if (Math.hypot(x - H.contest.x, y - H.contest.y) <= H.contest.r + 3 || Math.hypot(x - m.spawn[0], y - m.spawn[1]) <= 12) continue; for (let dy = -4; dy <= 4; dy++) for (let dx = -4; dx <= 4; dx++) { const q = (y + dy) * W.w + x + dx; a[q] = 0; if (N > n) a[n + q] = 0; } }
    const p2 = pathBetween(m, from, to, a); if (!p2) return null; path = p2;
  }
  // walk it with the real player physics (a few nodes of look-ahead, never over a ledge: as scripts/habtac.ts)
  const P = ctx.player, ticks: { x: number; y: number; z: number; vx: number; vz: number; tile: number; g: boolean }[] = [];
  let i = 0, lastBest = 0, lastT = 0;
  for (let t = 0; t < 60 * 90 && i < path.length - 2; t++) {
    let near = i, nd = Infinity;
    for (let j = i; j < Math.min(path.length, i + 30); j++) { const k = path[j] % n, x = (k % W.w) - W.half + 0.5, z = ((k / W.w) | 0) - W.half + 0.5, d = Math.hypot(x - P.x, z - P.z); if (d < nd) { nd = d; near = j; } }
    i = near; if (i > lastBest) { lastBest = i; lastT = ctx.time; } else if (ctx.time - lastT > 6) return null;
    let tk = path[Math.min(path.length - 1, i + 1)] % n;
    for (let ahead = 4; ahead >= 1; ahead--) {
      const c = path[Math.min(path.length - 1, i + ahead)] % n, cx = (c % W.w) - W.half + 0.5, cz = ((c / W.w) | 0) - W.half + 0.5;
      let clear = true, feet = P.y; const L0 = Math.hypot(cx - P.x, cz - P.z), steps = Math.ceil(L0 / 0.25);
      for (let s = 1; s <= steps && clear; s++) { const x = P.x + ((cx - P.x) * s) / steps, z = P.z + ((cz - P.z) * s) / steps; for (const [ox, oz] of [[0, 0], [0.45, 0], [-0.45, 0], [0, 0.45], [0, -0.45]]) if (W.blocks(x + ox, z + oz, feet, 0.6) || W.hazardAt(x + ox, z + oz)) { clear = false; break; } if (clear) { feet = Math.max(W.height(x, z, feet), feet - 0.6); if (P.y - W.height(x, z, feet) > 0.6 * (s * 0.25) + 0.5) clear = false; } }
      if (clear) { tk = c; break; }
    }
    const tx = (tk % W.w) - W.half + 0.5, tz = ((tk / W.w) | 0) - W.half + 0.5, dx = tx - P.x, dz = tz - P.z, L = Math.hypot(dx, dz) || 1;
    step(ctx, { ...NO_INPUT, mx: dx / L, mz: dz / L });
    ticks.push({ x: P.x, y: P.y, z: P.z, vx: P.vx, vz: P.vz, tile: W.tile(P.x, P.z), g: P.grounded });
  }
  return i >= path.length - 2 ? { path, ticks } : null;
}

/** one tick of a track: the body's feet, its support flag, the height the renderer feeds the rig (`cy`: the last safe
 *  ground while the body is over a chasm, render/renderer.ts) and whether the run is still in play */
export interface TrackTick { x: number; y: number; z: number; g: boolean; cy: number; live: boolean }
export interface Track { ctx: SimContext; species: string; map: string; mode: 'approach'; pos: TrackTick[]; yaw: number[]; warm: number }
const tickOf = (ctx: SimContext): TrackTick => {
  const P = ctx.player, over = !!ctx.world.hazards && ctx.world.support(P.x, P.z, P.y) === -Infinity;
  return { x: P.x, y: P.y, z: P.z, g: P.grounded, cy: over ? Math.max(P.y, P.safeY) : P.y, live: ctx.state === 'play' };
};

/** a habitat Hold approach walked with the real player physics, the view turning toward the travel direction at up to
 *  3 rad/s (the camera benches' `--yaw ahead`); null when the species cannot walk it */
export function approachTrack(recipe: string, seed: number, route: 'direct' | 'flank', species: string): Track | null {
  const ctx = habitatRun(recipe, seed, species);
  const start = tickOf(ctx);
  const walked = walkPath(ctx, route);
  if (!walked || walked.ticks.length < 180) return null;
  const T = walked.ticks, pos: Track['pos'] = [start, ...T.map((t): TrackTick => ({ x: t.x, y: t.y, z: t.z, g: t.g, cy: t.y, live: true }))], yaw: number[] = [];
  let y = Math.PI;
  for (let i = 0; i < pos.length; i++) {
    const a = pos[Math.max(0, i - 30)], b = pos[Math.min(pos.length - 1, i + 30)], hx = b.x - a.x, hz = b.z - a.z;
    const want = Math.hypot(hx, hz) > 0.5 ? Math.atan2(hx, hz) : y;
    y += Math.max(-3 / 60, Math.min(3 / 60, Math.atan2(Math.sin(want - y), Math.cos(want - y))));
    yaw.push(y);
  }
  return { ctx, species, map: ctx.world.map.id, mode: 'approach', pos, yaw, warm: 60 };
}
