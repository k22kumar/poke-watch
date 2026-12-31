// Headless sim cost per tick at a given crowd size: `npx tsx scripts/perf-sim.ts [target=500] [--repeat N] [--gate] [--aim]`
// (PERF_RULES='<json>': rule overrides for every run, I1c).
// `--aim` adds a chase-camera crosshair ray to the bot's input (scripts/lib/aimbot.ts), so the direct shots fly the
// spatial path (sim/aim.ts, 3D swept shots): the integrated cost of Phase 2B under a full crowd.
// The crowd is scripts/lib/crowd.ts (chase walkers kept at the target on the spawn ring; Q21 as amended 2026-11-20:
// not training targets, which skip the flow-field chase the co-op wave will pay for). The player is made unkillable,
// then tick times are sampled while the live count sits within ±10% of the target.
//
// It reports physics' share: the time spent inside Rapier queries per tick (a profiling clock in PhysicsWorld), at the
// tick-time p95 and as its own percentiles. Map builds at entry happen before sampling. I1b: it also times the whole
// resolver per call (the controller move from sim/physseam.ts PhysicsMover, JS and Rapier together): the partner's own
// move each tick, and the summed body shoves (locomotion.ts flushShoves: a move with dy 0). And navigation's share the
// same way (a profiling clock on sim/navseam.ts NavBridge: steering, fields and the shore search), with each map's
// navmesh build time (at entry, before sampling). (The flags --physics and --nav went at X1b-3: every run is on Rapier
// and the navmesh.)
//
// `mesh:<map>` (task X1a) plays an authored 3D map (src/rules/maps: `mesh:range`, the 3D training range, the default) on
// the shipped rules. The gate `perf-sim-mesh-50` judges it at
// REALISTIC_CROWD; `perf-sim-mesh` is its 500-Pokémon benchmark (D49).
// `--repeat N` replays every run N times and keeps, for each tick, the fastest of the N timings. The runs are
// deterministic, so tick i does the same work each time: the minimum strips scheduler and GC noise, which on a
// shared machine can triple the raw p99. Both the raw (first pass) and the min-of-N percentiles are printed;
// the gates (blueprint section 12: p95 <= 2 ms, p99 <= 3 ms) read the min-of-N numbers when N > 1. On the 3D stack the
// bar is judged up to REALISTIC_CROWD Pokémon; a larger crowd there is a benchmark (D49, task PC-P: see the end).
import { createRun, step } from '../src/sim/run';
import { botInput } from '../src/sim/bot';
import { withAim } from './lib/aimbot';

import { assertRunning } from './lib/ended';
import { crowd, keepBotAlive } from './lib/crowd';
import { initPhysicsNode } from '../src/physics/node';
import { PhysicsWorld } from '../src/physics/world';
import { initNavNode } from '../src/nav/node';
import { NavBridge } from '../src/sim/navseam';
import { NavGraph } from '../src/nav/graph';
import { actorStats } from '../src/sim/enemy3d';
import type { SimContext } from '../src/sim/types';
import { PhysicsMover } from '../src/sim/physseam';
import { REALISTIC_CROWD } from './lib/gateprofiles';
import { mapById } from '../src/rules/maps';
import { DISTURBED_EXIT, machineState, quietest, reportMachine, startWatch } from './lib/machineload.mjs';
for (const gone of ['--physics', '--nav']) if (process.argv.includes(gone)) throw new Error(`${gone} was removed (X1b-3: every run is on Rapier and the navmesh)`);
await initPhysicsNode(); PhysicsWorld.clock = () => performance.now();
await initNavNode(); NavBridge.clock = () => performance.now(); NavGraph.clock = () => performance.now();
/** the stack every run is on (printed as before X1b-3, when they were the flags' values) */
const engine = 'rapier', navEngine = 'navmesh';
/** per sampled tick (first pass): the ms spent in navigation; each map's navmesh build (ms) */
const navRaw: number[] = [], navBuilds: string[] = [];
/** I1b: the resolver's time per call (first pass, sampled ticks only), ms: the partner's move and the summed shoves */
const moveMs: number[] = [], shoveMs: number[] = [], resolverRaw: number[] = [];
let sampling = false, tickResolver = 0;
{
  const move = PhysicsMover.prototype.move;
  PhysicsMover.prototype.move = function (this: PhysicsMover, b) {
    const t0 = performance.now();
    move.call(this, b);
    const ms = performance.now() - t0;
    tickResolver += ms;
    if (sampling) (b.dy === 0 ? shoveMs : moveMs).push(ms); // a shove sends no vertical; the partner's move always has gravity's
  };
}
/** per sampled tick (first pass): the ms spent in physics queries */
const physRaw: number[] = [];
/** I1c: the 3D stack's enemy-move ms per sampled tick, and the runs to report drop links of */
const actorRaw: number[] = [], actorRuns: SimContext[] = [];
const target = Number(process.argv.find((a, i) => i >= 2 && /^\d+$/.test(a) && process.argv[i - 1] !== '--repeat') ?? 500);
const repeat = Math.max(1, Number(process.argv[process.argv.indexOf('--repeat') + 1]) || 1);
const aimed = process.argv.includes('--aim');
// PC-P: Pokémon collision is on for every run; PC's `--collide` went with its flag
if (process.argv.includes('--collide')) throw new Error('--collide was removed (task PC-P): Pokémon collision is on for every run');
// PERF_RULES='<json>' (I1c): rule overrides merged into every run, for measuring a variant (e.g. no drop links:
// '{"nav":{"drops":{"max":0}}}')
const PERF_RULES = process.env.PERF_RULES ? JSON.parse(process.env.PERF_RULES) as Record<string, unknown> : {};
function deepMerge(a: Record<string, unknown>, b: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = { ...a };
  for (const [k, v] of Object.entries(b)) out[k] = v && typeof v === 'object' && !Array.isArray(v) && out[k] && typeof out[k] === 'object' ? deepMerge(out[k] as Record<string, unknown>, v as Record<string, unknown>) : v;
  return out;
}
// X1a: mesh:<map>, an authored 3D map on the shipped rules (the defaults since X1b-1); the range without one
const meshMap = process.argv.find((a) => a.startsWith('mesh:'))?.slice(5) ?? 'range';
if (!mapById(meshMap)) throw new Error(`mesh:${meshMap}: no authored 3D map by that name`);
const MESH_RULES: Record<string, unknown> = { world: { map: meshMap } };
const raw: number[] = [], best: number[] = [];
let coated = 0, coatSamples = 0;
/** QM7: what other programs do, one lap per pass (scripts/lib/machineload.mjs) */
const before = machineState(), watch = startWatch({ cores: true });
for (const [species, seed] of [['totodile', 1], ['cyndaquil', 2], ['bulbasaur', 3]] as [string, number][]) {
  let mins: Float64Array | null = null, mask: Uint8Array | null = null;
  for (let r = 0; r < (process.argv.includes('--repeat') ? repeat : 1); r++) {
    const ctx = createRun({ seed, species, mods: [crowd(target)], ruleOverrides: deepMerge(MESH_RULES, PERF_RULES) as never });
    if (r === 0) navBuilds.push(`${species} seed ${seed} ${ctx.nav.buildMs.map((v) => v.toFixed(0)).join('+')} ms`);
    if (r === 0) actorRuns.push(ctx);
    const times: number[] = [], inBand: number[] = [];
    // keep the bot alive so the crowd can build (F200: a shove into a liquid never ends the run)
    while (ctx.time < 240) {
      assertRunning(ctx, 'perf-sim');
      keepBotAlive(ctx);
      const inp = aimed ? withAim(ctx, botInput(ctx)) : botInput(ctx);
      const pw = ctx.physics?.physics, pm0 = pw ? pw.stats.ms : 0, nm0 = ctx.nav ? ctx.nav.ms : 0, am0 = ctx.nav ? ctx.nav.actorMs : 0;
      tickResolver = 0;
      sampling = r === 0 && ctx.enemies.count > target * 0.9 && ctx.enemies.count < target * 1.1;
      const t0 = performance.now();
      step(ctx, inp);
      const dt = performance.now() - t0;
      const pw1 = ctx.physics?.physics, pms = pw1 ? (pw1 === pw ? pw1.stats.ms - pm0 : pw1.stats.ms) : 0;
      const n = ctx.enemies.count;
      const ok = n > target * 0.9 && n < target * 1.1;
      times.push(dt); inBand.push(ok ? 1 : 0);
      if (r === 0 && ok) {
        raw.push(dt); physRaw.push(pms); navRaw.push(ctx.nav ? ctx.nav.ms - nm0 : 0); resolverRaw.push(tickResolver); actorRaw.push(ctx.nav ? ctx.nav.actorMs - am0 : 0);
        if (ctx.tick % 60 === 0) { let c = 0; for (let i = 0; i < ctx.enemies.hi; i++) if (ctx.enemies.alive[i] && ctx.enemies.coat[i]) c++; coated += c; coatSamples++; }
      }
    }
    watch.lap();
    if (!mins) { mins = Float64Array.from(times); mask = Uint8Array.from(inBand); }
    else for (let i = 0; i < Math.min(mins.length, times.length); i++) mins[i] = Math.min(mins[i], times[i]);
  }
  for (let i = 0; i < mins!.length; i++) if (mask![i]) best.push(mins![i]);
}
const pct = (a: number[]) => { const s = [...a].sort((x, y) => x - y); return (p: number) => s[Math.min(s.length - 1, Math.floor(p * s.length))]; };
const line = (a: number[]) => { const q = pct(a); return `p50 ${q(0.5).toFixed(3)} ms  p95 ${q(0.95).toFixed(3)} ms  p99 ${q(0.99).toFixed(3)} ms  max ${q(1).toFixed(3)} ms`; };
console.log(`ticks sampled at ~${target} enemies: ${raw.length}${aimed ? ' (spatial aim: crosshair ray on every input)' : ''}, physics ${engine}, nav ${navEngine}${meshMap ? `, mesh:${meshMap} on the shipped rules` : ''}`);
console.log(line(raw));
const gateOn = repeat > 1 ? best : raw;
if (repeat > 1) console.log(`min of ${repeat}: ${line(best)}`);
if (engine === 'rapier') {
  // physics' share: its time on the ticks at and above the tick-time p95, and its own percentiles
  const order = raw.map((_, i) => i).sort((a, b) => raw[a] - raw[b]), top = order.slice(Math.floor(0.95 * order.length));
  const tickSum = top.reduce((s, i) => s + raw[i], 0), physSum = top.reduce((s, i) => s + physRaw[i], 0);
  const pq = pct(physRaw), mean = physRaw.reduce((a, b) => a + b, 0) / Math.max(1, physRaw.length), tmean = raw.reduce((a, b) => a + b, 0) / Math.max(1, raw.length);
  console.log(`physics (Rapier queries) per tick: mean ${mean.toFixed(3)} ms (${((100 * mean) / tmean).toFixed(1)} % of the mean tick)  p50 ${pq(0.5).toFixed(3)}  p95 ${pq(0.95).toFixed(3)}  p99 ${pq(0.99).toFixed(3)} ms; on the ticks at or above the tick p95: ${((100 * physSum) / tickSum).toFixed(1)} % of their time`);
  // I1b: the resolver per call (JS and Rapier), and per tick against the tick
  const us = (a: number[]) => { const q2 = pct(a), m = a.reduce((x, y) => x + y, 0) / Math.max(1, a.length); return `${a.length} calls, mean ${(m * 1e3).toFixed(1)} µs  p50 ${(q2(0.5) * 1e3).toFixed(1)}  p95 ${(q2(0.95) * 1e3).toFixed(1)}  p99 ${(q2(0.99) * 1e3).toFixed(1)} µs`; };
  const rq = pct(resolverRaw), rmean = resolverRaw.reduce((a, b) => a + b, 0) / Math.max(1, resolverRaw.length), rSum = top.reduce((s, i) => s + resolverRaw[i], 0);
  console.log(`resolver (controller move, JS and Rapier) per partner move: ${us(moveMs)}`);
  console.log(`resolver per summed-shove move: ${us(shoveMs)}`);
  console.log(`resolver per tick: mean ${rmean.toFixed(3)} ms (${((100 * rmean) / tmean).toFixed(1)} % of the mean tick)  p95 ${rq(0.95).toFixed(3)} ms; on the ticks at or above the tick p95: ${((100 * rSum) / tickSum).toFixed(1)} % of their time; the tick less physics: mean ${(tmean - mean).toFixed(3)} ms, p95 ${pct(raw.map((t, i) => t - physRaw[i]))(0.95).toFixed(3)} ms`);
}
if (navEngine === 'navmesh') {
  // navigation's share, as physics' above
  const order = raw.map((_, i) => i).sort((a, b) => raw[a] - raw[b]), top = order.slice(Math.floor(0.95 * order.length));
  const tickSum = top.reduce((s, i) => s + raw[i], 0), navSum = top.reduce((s, i) => s + navRaw[i], 0);
  const nq = pct(navRaw), mean = navRaw.reduce((a, b) => a + b, 0) / Math.max(1, navRaw.length), tmean = raw.reduce((a, b) => a + b, 0) / Math.max(1, raw.length);
  console.log(`navigation (navmesh) per tick: mean ${mean.toFixed(3)} ms (${((100 * mean) / tmean).toFixed(1)} % of the mean tick)  p50 ${nq(0.5).toFixed(3)}  p95 ${nq(0.95).toFixed(3)}  p99 ${nq(0.99).toFixed(3)}  max ${nq(1).toFixed(3)} ms; on the ticks at or above the tick p95: ${((100 * navSum) / tickSum).toFixed(1)} % of their time`);
  console.log(`navmesh builds at map entry: ${navBuilds.join(', ')}`);
}
if (actorRuns.length) {
  // I1c, the 3D stack: the enemy moves (sim/enemy3d.ts: mesh tests, drop links, ground rays, off-mesh sweeps) per tick,
  // and the drop links each map built
  const aq = pct(actorRaw), mean = actorRaw.reduce((a, b) => a + b, 0) / Math.max(1, actorRaw.length), tmean = raw.reduce((a, b) => a + b, 0) / Math.max(1, raw.length);
  console.log(`enemy moves on the 3D stack per tick: mean ${mean.toFixed(3)} ms (${((100 * mean) / tmean).toFixed(1)} % of the mean tick)  p50 ${aq(0.5).toFixed(3)}  p95 ${aq(0.95).toFixed(3)}  p99 ${aq(0.99).toFixed(3)} ms`);
  for (const c of actorRuns) { const S = actorStats(c.nav!); console.log(`  ${c.player.species.id}: drops ${c.nav!.nav ? c.nav!.nav.graphs.map((G) => G.drops.length).join('/') : '-'} links (gen ${c.nav!.nav ? c.nav!.nav.graphs.map((G) => G.dropMs.toFixed(1)).join('+') : '-'} ms; checks ${c.nav!.dropChecks}, refused ${c.nav!.dropRefused}); taken ${S.drops}, landed ${S.landed}, off the mesh ${S.offMesh}, rejoined ${S.rejoined}, put back ${S.putBacks}, link timeouts ${S.timeouts}; rays ${S.rays}, sweeps ${S.sweeps}`); }
}
console.log(`coated enemies on average: ${(coated / Math.max(1, coatSamples)).toFixed(0)}`);
// gates (blueprint section 12): p95 <= 2 ms, p99 <= 3 ms. `--gate` makes a miss fail the run. On the tile stack the bar is
// judged at any crowd (about 500 enemies). On the 3D stack (both flags) the owner's D49 (2026-12-07, task PC-P) holds the
// bar "under realistic gameplay conditions", a crowd of up to REALISTIC_CROWD Pokémon, and keeps the 500-Pokémon run "as
// a scalability benchmark": above REALISTIC_CROWD the line is printed as the benchmark's and never fails the run.
const q = pct(gateOn), p95ok = q(0.95) <= 2, p99ok = q(0.99) <= 3;
const bench = engine === 'rapier' && navEngine === 'navmesh' && target > REALISTIC_CROWD;
// QM7: beside other programs' work the numbers are printed and `--gate` gives no verdict; the benchmark is never judged
const why = reportMachine('perf-sim', quietest(watch.laps, repeat), [before, machineState()], `p95 ${q(0.95).toFixed(3)} ms, p99 ${q(0.99).toFixed(3)} ms`);
const held = !!why && !bench && process.argv.includes('--gate');
if (held) process.exitCode = DISTURBED_EXIT;
else console.log(`${bench ? 'benchmark' : 'gate'} (${repeat > 1 ? 'min of ' + repeat : 'raw'}) p95 <= 2 ms: ${p95ok ? 'PASS' : 'FAIL'}   p99 <= 3 ms: ${p99ok ? 'PASS' : 'FAIL'}${bench ? `   (D49: on the 3D stack the bar holds up to ${REALISTIC_CROWD} Pokémon; this crowd is a benchmark, not judged)` : ''}`);
if (process.argv.includes('--gate') && !held && !bench && !(p95ok && p99ok)) process.exitCode = 1;
