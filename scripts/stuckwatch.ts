// Movement deadlock watch over live runs (docs/SIZING.md "Checking it"): the autoplay bot (src/sim/bot.ts, the playable
// AI) on every habitat recipe and location, against a chasing crowd of 120 (scripts/lib/crowd.ts; the survivor director
// was deleted at pivot step 9).
//   npx tsx scripts/stuckwatch.ts [recipe|location|all] [seeds] [seconds] [firstSeed]
// A stuck episode is 5 s with less than 0.5 m of net movement while the actor is trying to move:
//   player  the bot asks to move (|input| > 0.5); `pinned` when it also walked under 2 m in those 5 s (against geometry
//           or a crowd), else it walked back and forth (the bot kiting between threats). Every player episode is also
//           checked for a way out (escapeOf, with the partner's own footprint): TRAPPED when no heading moves it onto ground
//           it may stand on, or when the ground it can walk to is a pocket under 48 tiles (World.shore's trap size).
//           Anything else is the bot's own steering (it samples a few headings and can miss a one-tile way out:
//           tropical-lagoon seed 3), not a movement failure
//   enemy   a ground enemy with a route to the player (its field reaches it), more than 4 m from the player (crowding at
//           the target is not a deadlock), not frozen, held, falling, in a liquid, a boss, or a role that keeps its
//           distance on purpose (ranged, Hexer, Mender); a wide body with no wide route holds on purpose and is counted
//           apart as `holding`
// Read-only over the sim: it only observes. Prints every episode (seed, where, what is around) and a summary.
//   --physics rapier (I1b): the partner on the character controller (rules.physics.engine 'rapier'); the escape probe's
//   headings move its capsule through the controller too, and since I1c (F73) the room flood's steps as well. Enemies stay on
//   the tile World until I1c
//   --known <file> (I1c, owner 2026-11-27): the both-flags gate, no TRAPPED but at a listed site (map, seed, tile; any
//   partner, any time; tests/fixtures/stuckwatch-known.json); a TRAPPED anywhere else fails (exit 1)
//   mesh:<map> (task SH2): watches an authored 3D map (src/rules/maps: `mesh:shapeground`, the shape test ground;
//   `mesh:range`, the shipped 3D range, X1a) on the mesh world; it needs both flags (--physics rapier --nav navmesh). The
//   shape switch is on only for a map with shape objects (X1a: the range plays on the shipped setting, off). The escape probe reads
//   support and liquids through the world seam there (no tile World), a liquid's surface from the physics world
//   --save <file> writes this run's TRAPPED episodes (JSON); --compare <file> matches them against a saved run by
//   identity and fails (exit 1) on any TRAPPED the saved run does not have. I1b's gate (owner, 2026-11-25): no flag-on
//   TRAPPED the flag-off run with the same nav setting does not also have. An episode's identity: map, seed, partner
//   species, the tick of its 5 s window (episodes are taken on window boundaries) and the tile it is trapped on; its
//   exact position is printed beside it. A compare refuses files from another nav setting

import { createRun, step } from '../src/sim/run';
import { botInput } from '../src/sim/bot';
import { ROLE } from '../src/sim/pools';
import { HABITATS } from '../src/world/habitat';
import { LOCATIONS } from '../src/world/locations';
import { navWide, partnerFootprint, partnerHeight } from '../src/rules/sizing';
import { DIAG_R } from '../src/world/navblocks';
import { stateHash } from '../src/sim/checksum';
import { safeIn } from '../src/sim/hazards';
import { WATER_Y } from '../src/world/tiles';
import type { SimContext } from '../src/sim/types';
import { crowd } from './lib/crowd';
import { initNavNode } from '../src/nav/node';
import { worldOf, type BodyMove } from '../src/sim/worldquery';
import { mapById } from '../src/rules/maps';
import { needsShapes } from '../src/world/gen';

/** a TRAPPED player episode, by identity (map, seed, species, window tick, tile) and where exactly */
export interface TrapRec { map: string; seed: number; species: string; tick: number; tile: [number, number]; x: number; z: number; y: number }
export interface StuckReport { map: string; seed: number; species: string; playerStuck: number; playerPinned: number; playerTrapped: number; enemyStuck: number; holding: number; samples: number; notes: string[]; hash: string; trapped: TrapRec[] }

const NAV: [number, number] = [0, 0], OUT: [number, number] = [0, 0];
/** a mesh map loads with the shape switch only when it has shape objects (the shipped range: off; X1a) */
function meshNeedsShapes(id: string): boolean {
  const m = mapById(id);
  if (!m) throw new Error(`mesh:${id}: no authored 3D map by that name`);
  return needsShapes(m);
}

// I3: `--nav navmesh` (anywhere on the command line) watches runs on rules.nav.engine 'navmesh' (src/nav): enemies steer by
// the navmesh, and "has a route" is the navmesh's answer (navDir for a wide body, navDist for a narrow one)
const navAt = process.argv.indexOf('--nav');
const NAV_ENGINE = navAt > 1 ? process.argv.splice(navAt, 2)[1] : 'flow';
if (NAV_ENGINE !== 'flow' && NAV_ENGINE !== 'navmesh') throw new Error(`--nav flow|navmesh, not ${NAV_ENGINE}`);
if (NAV_ENGINE === 'navmesh') await initNavNode();
// PC-P: Pokémon collision is on by default on the 3D stack (both flags); PC's `--collide` went with its flag
if (process.argv.includes('--collide')) throw new Error('--collide was removed (task PC-P): Pokémon collision is on by default with --physics rapier --nav navmesh');
/** I1b: the escape probe's move on physics (the controller writes nothing the sim reads) */
const BM: BodyMove = { x: 0, y: 0, z: 0, dx: 0, dy: 0, dz: 0, r: 0, h: 0, stepUp: 0, supported: true, onGround: false, ceiling: false, stepped: false };
/** World.shore's room: a walkable pocket smaller than this (in tiles) is a trap */
export const TRAP_ROOM = 48;

/** Can the partner get out from where it stands? Both answers move its own footprint with World.moveBody, as the player
 *  system does, so a one-tile exit counts for a Small partner and not for an Extra Large one.
 *    free  of 16 headings, those along which a 0.3 m move goes at least 0.2 m onto ground it may stand on
 *    room  ground it can get to, in tiles: a flood over the world's 0.5 m lattice from where it stands, each step a 0.5 m
 *          move that arrives, walking (faces it cannot step up stop it; it may drop off a ledge) or jumping (a face up to
 *          the real jump apex, rules.player jumpVelocity² / 2 gravity, plus the step: the trainer-jump climb the habitat
 *          profiles use), never into open air or a liquid it is not safe in (hazards.safeIn). A liquid it is safe in is a
 *          way through: a swimmer floats at its surface. It stops at TRAP_ROOM
 *  Reads the world only: moveBody and support write nothing, and the wide field (which a query could rebuild early, and
 *  so change later steering) is never touched. */
export function escapeOf(ctx: SimContext): { free: number; room: number; trapped: boolean } {
  const W = ctx.world, P = ctx.player, R = ctx.rules.player, r = partnerFootprint(P.species, ctx.rules), st = R.stepHeight, tall = partnerHeight(P.species, ctx.rules);
  const climb = st + (R.jumpVelocity * R.jumpVelocity) / (2 * R.gravity);
  const contact = ctx.rules.hazards.contact;
  // a mesh map (SH2: `mesh:<map>`) has no tile World: its support and liquids come through the world seam, a liquid's
  // surface from the physics world
  const mesh = ctx.rules.world.source === 'mesh', WQ = mesh ? worldOf(ctx) : W, PW = mesh ? ctx.physics!.worldFor(WQ) : null;
  const standable = (x: number, z: number, feet: number) => {
    const g = mesh ? WQ.supportAt(x, feet, z) : W.support(x, z, feet);
    const y = g === -Infinity ? feet : g, kind = mesh ? WQ.liquidContact(x, y, z, contact) : W.liquidAt(x, z, y, contact);
    if (kind) {
      if (!safeIn(ctx, kind, P.species)) return -Infinity;
      // swimming: a liquid it is safe in carries it at the surface, floor or none
      let top: number;
      if (PW) { PW.liquidAt(x, y - 1e-3, z); top = PW.level; } else { const k = W.tile(x, z); top = W.map.wlevel ? W.map.wlevel[k] : WATER_Y; }
      return g === -Infinity ? top : Math.max(g, top);
    }
    return g;
  };
  // a move of (dx, dz) from (x, z) at `feet` that arrives within `tol` of its target: walking first, then jumping
  // on physics (I1b) the headings, and since I1c (ROADMAP F73) the flood's steps too, move the partner's own capsule
  // through the character controller
  const M = W.mover;
  const arrives = (x: number, z: number, feet: number, dx: number, dz: number, tol: number) => {
    for (const up of [st, climb]) {
      if (M) {
        BM.x = x; BM.y = feet; BM.z = z; BM.dx = dx; BM.dy = 0; BM.dz = dz; BM.r = r; BM.h = tall; BM.stepUp = up; BM.supported = true;
        M.move(BM); OUT[0] = BM.x; OUT[1] = BM.z;
      } else W.moveBody(x, z, dx, dz, feet, up, r, OUT, undefined, tall);
      if (Math.hypot(OUT[0] - (x + dx), OUT[1] - (z + dz)) <= tol) return true;
    }
    return false;
  };
  let free = 0;
  for (let h = 0; h < 16; h++) {
    const a = (h * Math.PI) / 8, dx = Math.sin(a) * 0.3, dz = Math.cos(a) * 0.3;
    // as before, a heading is free when a 0.3 m move goes at least 0.2 m (sliding along a face counts), walking or jumping
    for (const up of [st, climb]) {
      if (M) {
        BM.x = P.x; BM.y = P.y; BM.z = P.z; BM.dx = dx; BM.dy = 0; BM.dz = dz; BM.r = r; BM.h = tall; BM.stepUp = up; BM.supported = true;
        M.move(BM); OUT[0] = BM.x; OUT[1] = BM.z;
      } else W.moveBody(P.x, P.z, dx, dz, P.y, up, r, OUT, undefined, tall);
      if (Math.hypot(OUT[0] - P.x, OUT[1] - P.z) >= 0.2 && standable(OUT[0], OUT[1], up === st ? P.y : P.y + climb) > -Infinity) { free++; break; }
    }
  }
  // the lattice is the world's 0.5 m points (tile centres and corners: the middle of a one-tile and of a two-tile passage,
  // where a footprint with little room to spare fits), seeded with those within 0.75 m the partner reaches from where it is
  const key = (i: number, j: number) => (i + 2048) * 4096 + (j + 2048);
  const cap = TRAP_ROOM * 4, seen = new Map<number, number>(), Q: number[] = [];
  const reach = (x: number, z: number, feet: number, tx: number, tz: number) => {
    if (!arrives(x, z, feet, tx - x, tz - z, 0.05)) return -Infinity;
    // walked or jumped: it stands on whatever is under it there, up to a jump's height above its feet
    return standable(tx, tz, feet + climb);
  };
  const i0 = Math.round(P.x * 2), j0 = Math.round(P.z * 2);
  for (let dj = -2; dj <= 2; dj++) for (let di = -2; di <= 2; di++) {
    const tx = (i0 + di) / 2, tz = (j0 + dj) / 2;
    if (Math.hypot(tx - P.x, tz - P.z) > 0.75) continue;
    const g = reach(P.x, P.z, P.y, tx, tz);
    if (g > -Infinity) { seen.set(key(i0 + di, j0 + dj), g); Q.push(key(i0 + di, j0 + dj)); }
  }
  for (let h = 0; h < Q.length && seen.size < cap; h++) {
    const k = Q[h], i = Math.floor(k / 4096) - 2048, j = (k % 4096) - 2048, feet = seen.get(k)!;
    for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nk = key(i + di, j + dj);
      if (seen.has(nk)) continue;
      const g = reach(i / 2, j / 2, feet, (i + di) / 2, (j + dj) / 2);
      if (g > -Infinity) { seen.set(nk, g); Q.push(nk); }
    }
  }
  const room = Math.min(TRAP_ROOM, seen.size / 4);
  return { free, room, trapped: free === 0 || room < TRAP_ROOM };
}

export function watch(map: string, seed: number, seconds: number, species = 'totodile', extra: object = {}): StuckReport {
  const nav = NAV_ENGINE === 'navmesh' ? { nav: { ...(extra as { nav?: object }).nav, engine: 'navmesh' } } : {};
  const where = map.startsWith('mesh:') ? { world: { source: 'mesh', map: map.slice(5), shapes: meshNeedsShapes(map.slice(5)) } } : { worldgen: { mode: 'generated', regionSeed: seed, locations: { meadow: map, dusk: map, badlands: map, frost: map } } };
  const ctx: SimContext = createRun({ seed, species, mods: [crowd(120)], ruleOverrides: { ...where, ...extra, ...nav } as never });
  const W = ctx.world, P = ctx.player, E = ctx.enemies, R: StuckReport = { map, seed, species, playerStuck: 0, playerPinned: 0, playerTrapped: 0, enemyStuck: 0, holding: 0, samples: 0, notes: [], hash: '', trapped: [] };
  const WIN = 300; // ticks (5 s)
  let pAnchor: [number, number, number] | null = null, pTrying = 0, pPath = 0, pLx = P.x, pLz = P.z;
  const eAnchor = new Map<string, [number, number, number]>();
  const lastX = new Float64Array(E.x.length), lastZ = new Float64Array(E.x.length);
  while (ctx.time < seconds && ctx.state !== 'over' && ctx.state !== 'dead') {
    const inp = botInput(ctx);
    step(ctx, inp);
    // player
    if (Math.hypot(inp.mx, inp.mz) > 0.5 && P.faintT < 0) pTrying++;
    pPath += Math.hypot(P.x - pLx, P.z - pLz); pLx = P.x; pLz = P.z;
    if (ctx.tick % WIN === 0) {
      if (pAnchor && pTrying > WIN * 0.8 && Math.hypot(P.x - pAnchor[0], P.z - pAnchor[1]) < 0.5) { R.playerStuck++;
        let crowd = 0; for (let e = 0; e < E.hi; e++) if (E.alive[e] && Math.hypot(E.x[e] - P.x, E.z[e] - P.z) < 2.5) crowd++;
        const pinned = pPath < 2, out = escapeOf(ctx); if (pinned) R.playerPinned++; if (out.trapped) { R.playerTrapped++; R.trapped.push({ map, seed, species, tick: ctx.tick, tile: [Math.floor(P.x), Math.floor(P.z)], x: P.x, z: P.z, y: P.y }); }
        R.notes.push(`player ${out.trapped ? 'TRAPPED ' : ''}${pinned ? 'pinned' : 'oscillating'} (${out.free}/16 headings free, ${out.room >= TRAP_ROOM ? TRAP_ROOM + '+' : out.room} tiles reachable) at ${P.x.toFixed(1)},${P.z.toFixed(1)} y ${P.y.toFixed(1)} t ${ctx.time.toFixed(0)}, walked ${pPath.toFixed(1)} m, ${crowd} enemies within 2.5 m, ${P.holding ? 'holding' : ''}`); }
      // STUCK_PROBE_ALL=1 runs the escape probe every window: a run with it must hash the same as one without
      else if (process.env.STUCK_PROBE_ALL) escapeOf(ctx);
      pAnchor = [P.x, P.z, ctx.tick]; pTrying = 0; pPath = 0;
    }
    // enemies, sampled once a second
    // a body moved more than 3 m in one tick was relocated (rules.enemy.despawnDistance or holdRelocate): a new start, not
    // movement. Without this a walker relocated back to near the same ring point read as stuck (river-gorge seed 1)
    for (let e = 0; e < E.hi; e++) {
      if (Math.hypot(E.x[e] - lastX[e], E.z[e] - lastZ[e]) > 3) eAnchor.delete(e + ':' + E.gen[e]);
      lastX[e] = E.x[e]; lastZ[e] = E.z[e];
    }
    if (ctx.tick % 60) continue;
    for (let e = 0; e < E.hi; e++) {
      if (!E.alive[e]) continue;
      const key = e + ':' + E.gen[e], roles = E.roles[e];
      const skip = E.hover[e] > 0 || roles & (ROLE.ranged | ROLE.healer) || E.heldT[e] > 0 || E.fallV[e] > 0 || E.hzKind[e]
        || E.sleep[e] > 0 || E.stun[e] > 0 || E.root[e] > 0 || Math.hypot(E.x[e] - P.x, E.z[e] - P.z) < 4;
      if (skip) { eAnchor.delete(key); continue; }
      const wide = E.foot[e] > 0 && navWide(E.foot[e], ctx.rules);
      const route = ctx.nav
        ? (wide ? worldOf(ctx).navDir('player', E.x[e], E.y[e], E.z[e], NAV, true, E.foot[e] < DIAG_R, E.tall[e]) : worldOf(ctx).navDist('player', E.x[e], E.y[e], E.z[e]) < Infinity ? 1 : -1)
        : wide ? W.wideDir(E.x[e], E.z[e], NAV, E.y[e], E.foot[e] < DIAG_R, E.tall[e]) : W.flowDist(E.x[e], E.z[e], E.y[e]) < Infinity ? 1 : -1;
      if (route < 0) {
        if (wide) {
          R.holding++;
          if (process.env.STUCK_HOLD && R.holding % 50 === 1) R.notes.push(`hold ${ctx.speciesIndex[E.species[e]].id} at ${E.x[e].toFixed(1)},${E.z[e].toFixed(1)} y ${E.y[e].toFixed(1)}; player ${P.x.toFixed(1)},${P.z.toFixed(1)} y ${P.y.toFixed(1)} ${W.liquidAt(P.x, P.z, P.y, 0.3) ? 'in liquid' : ''} ${P.grounded ? '' : 'airborne'} player on wide ground ${W.fitsHeavy(P.x, P.z, P.y)}, ordinary route ${W.flowDist(E.x[e], E.z[e], E.y[e])}`);
        }
        eAnchor.delete(key); continue;
      }
      R.samples++;
      const a = eAnchor.get(key);
      if (!a) { eAnchor.set(key, [E.x[e], E.z[e], ctx.tick]); continue; }
      if (ctx.tick - a[2] < WIN) continue;
      if (Math.hypot(E.x[e] - a[0], E.z[e] - a[1]) < 0.5) {
        R.enemyStuck++;
        if (R.notes.length < 12) R.notes.push(`enemy ${ctx.speciesIndex[E.species[e]].id} foot ${E.foot[e].toFixed(2)} roles ${roles} stuck at ${E.x[e].toFixed(1)},${E.z[e].toFixed(1)} y ${E.y[e].toFixed(1)} (player ${Math.hypot(E.x[e] - P.x, E.z[e] - P.z).toFixed(1)} m) t ${ctx.time.toFixed(0)}`);
      }
      eAnchor.set(key, [E.x[e], E.z[e], ctx.tick]);
    }
  }
  R.hash = stateHash(ctx).toString(16); // the sim state at the end (the probe must not move it)
  return R;
}

if (process.argv[1]?.endsWith('stuckwatch.ts')) {
  // --physics rapier (I1b): Rapier loads once before the first run
  const pf = process.argv.indexOf('--physics'), argv = process.argv.slice();
  const physics = pf >= 0 && argv[pf + 1] === 'rapier';
  if (pf >= 0) argv.splice(pf, 2);
  if (physics) await (await import('../src/physics/node')).initPhysicsNode();
  // --save / --compare (the identity gate)
  const opt = (name: string) => { const i = argv.indexOf(name); if (i < 0) return null; const v = argv[i + 1]; argv.splice(i, 2); return v; };
  const savePath = opt('--save'), comparePath = opt('--compare'), knownPath = opt('--known');
  const which = argv[2] ?? 'all', N = Number(argv[3] ?? 3), secs = Number(argv[4] ?? 120), first = Number(argv[5] ?? 1);
  const extra = { ...(process.env.STUCK_RULES ? JSON.parse(process.env.STUCK_RULES) : {}), ...(physics ? { physics: { engine: 'rapier' } } : {}) };
  const maps = which === 'all' ? [...Object.keys(HABITATS), ...Object.keys(LOCATIONS)] : which === 'habitat' ? Object.keys(HABITATS) : which === 'location' ? Object.keys(LOCATIONS) : [which];
  let ps = 0, pp = 0, pt = 0, es = 0, hold = 0, samples = 0;
  const traps: TrapRec[] = [];
  for (const map of maps) for (let s = first; s < first + N; s++) for (const species of ['totodile', 'feraligatr']) {
    const r = watch(map, s, secs, species, extra);
    ps += r.playerStuck; pp += r.playerPinned; pt += r.playerTrapped; es += r.enemyStuck; hold += r.holding; samples += r.samples;
    console.log(`${map} seed ${s} ${species.padEnd(10)} player stuck ${r.playerStuck} (pinned ${r.playerPinned}, trapped ${r.playerTrapped}), enemy stuck ${r.enemyStuck} (of ${r.samples} enemy-seconds with a route), wide holding ${r.holding}${process.env.STUCK_PROBE_ALL || process.env.STUCK_HASH ? ', end state ' + r.hash : ''}`);
    for (const n of r.notes) console.log('   ', n);
    traps.push(...r.trapped);
  }
  console.log(`\nplayer stuck episodes ${ps} (pinned ${pp}: walked under 2 m in the 5 s; the rest walked back and forth; TRAPPED ${pt}: no way out, a movement failure); enemy stuck episodes ${es} over ${samples} enemy-seconds with a route; wide holding samples ${hold}`);
  const setting = { physics: physics ? 'rapier' : 'tiles', nav: NAV_ENGINE, maps: which, seeds: N, seconds: secs, first };
  if (savePath) { (await import('node:fs')).writeFileSync(savePath, JSON.stringify({ setting, trapped: traps }, null, 1) + '\n'); console.log(`saved ${traps.length} TRAPPED episodes to ${savePath}`); }
  if (comparePath) {
    const base = JSON.parse((await import('node:fs')).readFileSync(comparePath, 'utf8')) as { setting: typeof setting; trapped: TrapRec[] };
    const S = base.setting;
    if (S.nav !== setting.nav || S.maps !== setting.maps || S.seeds !== setting.seeds || S.seconds !== setting.seconds || S.first !== setting.first) throw new Error(`--compare: ${comparePath} is from ${JSON.stringify(S)}, this run is ${JSON.stringify(setting)} (same nav setting and runs needed)`);
    const id = (t: TrapRec) => `${t.map} seed ${t.seed} ${t.species} tick ${t.tick} tile ${t.tile[0]},${t.tile[1]}`;
    const have = new Map(base.trapped.map((t) => [id(t), t])), here = new Set(traps.map(id));
    let fresh = 0;
    console.log(`\nTRAPPED by identity, this run (physics ${setting.physics}, nav ${setting.nav}) against ${comparePath} (physics ${S.physics}, nav ${S.nav}):`);
    for (const t of traps) {
      const b = have.get(id(t));
      if (b) console.log(`  MATCH ${id(t)}: here ${t.x.toFixed(3)},${t.z.toFixed(3)} y ${t.y.toFixed(2)}, there ${b.x.toFixed(3)},${b.z.toFixed(3)} y ${b.y.toFixed(2)}`);
      else { fresh++; console.log(`  NEW   ${id(t)}: ${t.x.toFixed(3)},${t.z.toFixed(3)} y ${t.y.toFixed(2)}`); }
    }
    for (const t of base.trapped) if (!here.has(id(t))) console.log(`  GONE  ${id(t)}: there ${t.x.toFixed(3)},${t.z.toFixed(3)} y ${t.y.toFixed(2)}`);
    console.log(`identity gate: ${traps.length - fresh} matched, ${fresh} new, ${base.trapped.filter((t) => !here.has(id(t))).length} gone: ${fresh === 0 ? 'PASS' : 'FAIL'}`);
    if (fresh) process.exitCode = 1;
  }
  if (knownPath) {
    // I1c (owner, 2026-11-27): the both-flags gate "no TRAPPED" with a known-site list (tests/fixtures/stuckwatch-known.json):
    // a TRAPPED episode on a listed map, seed and tile is KNOWN (any partner, any time: the crowd moves when it happens);
    // any other is NEW and fails
    const K = JSON.parse((await import('node:fs')).readFileSync(knownPath, 'utf8')) as { setting: { physics: string; nav: string }; known: { map: string; seed: number; tile: [number, number]; why: string }[] };
    if (K.setting.physics !== setting.physics || K.setting.nav !== setting.nav) throw new Error(`--known: ${knownPath} is for physics ${K.setting.physics}, nav ${K.setting.nav}; this run is physics ${setting.physics}, nav ${setting.nav}`);
    const site = (t: TrapRec) => K.known.find((k) => k.map === t.map && k.seed === t.seed && k.tile[0] === t.tile[0] && k.tile[1] === t.tile[1]);
    let fresh = 0;
    console.log(`\nTRAPPED against the known sites of ${knownPath}:`);
    for (const t of traps) {
      const k = site(t);
      if (k) console.log(`  KNOWN ${t.map} seed ${t.seed} ${t.species} tick ${t.tick} tile ${t.tile[0]},${t.tile[1]} (${k.why})`);
      else { fresh++; console.log(`  NEW   ${t.map} seed ${t.seed} ${t.species} tick ${t.tick} tile ${t.tile[0]},${t.tile[1]} at ${t.x.toFixed(2)},${t.z.toFixed(2)} y ${t.y.toFixed(2)}`); }
    }
    console.log(`known-site gate: ${traps.length - fresh} known, ${fresh} new: ${fresh === 0 ? 'PASS' : 'FAIL'}`);
    if (fresh) process.exitCode = 1;
  }
}
