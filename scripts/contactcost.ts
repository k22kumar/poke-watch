// Where Pokémon collision's cost goes as the crowd grows (task PC-P Scope item 1; docs/COLLISION.md "Cost").
//
//   npx tsx scripts/contactcost.ts [sizes=50,100,200,300,500] [--repeat N] [--seconds S] [--save F.json] [--against F.json]
//   (on a commit before task PC-P only: [--collide on|off|both], which sets PC's flag rules.collision.actors, preset C;
//   since PC-P the flag is gone and the tool refuses --collide, so an old command never measures a different scene)
//
// perf-sim's scene (scripts/perf-sim.ts): the crowd of scripts/lib/crowd.ts chasing the bot, on the 3D stack (Rapier
// and the navmesh), hazards on, the runs totodile seed 1, cyndaquil seed 2 and bulbasaur seed 3 to S seconds (240), the
// ticks sampled while the live count sits within ±10 % of the size. The bot is kept alive (F200). Since PC-P collision is
// on by default on the 3D stack and has no switch, so a run measures the defaults ("default"); `--collide` measures a
// commit before PC-P with PC's flag on ("C") or off ("off"). For each size:
// - the tick's p95 and p99 (min of N, as perf-sim's gate reads them) and its mean;
// - the mean ms per tick in the contacts (detection and response, sim/contacts.ts ContactClock), in navigation
//   (NavBridge.clock: steering, fields, the shore search), in the 3D stack's enemy moves (actorMs: the navmesh walk and
//   the Rapier sweeps of knocked bodies) and in Rapier queries;
// - the detection's work per body per tick (ctx.contactStats): moves, queries (a move's first leg, a slide's second),
//   candidates the grid handed back, sweeps (candidates within reach), contacts met, and the responses (blocks, shoves,
//   softs: the queue and overlap exceptions);
// - the crowd's packing, every 60th sampled tick: the bodies within 4 m of the player, a body's neighbours within 3 m,
//   and the pairs whose bodies overlap (closer than the sum of their radii less 1 cm).
// Collision's added time is the "C" (or "default") tick less the "off" tick at the same size, both from this run or the
// "off" rows of an earlier run saved with --save and named by --against (PC-P: the base commit's cost without collision);
// per body it is that over the size.
import { createRun, disposeRun, step } from '../src/sim/run';
import { defaultRules } from '../src/rules/defaults';
import { botInput } from '../src/sim/bot';
import { initPhysicsNode } from '../src/physics/node';
import { PhysicsWorld } from '../src/physics/world';
import { initNavNode } from '../src/nav/node';
import { NavBridge } from '../src/sim/navseam';
import { NavGraph } from '../src/nav/graph';
import { ContactClock, type ContactStats } from '../src/sim/contacts';

import fs from 'node:fs';
import { assertRunning } from './lib/ended';
import { crowd, keepBotAlive } from './lib/crowd';
import type { SimContext } from '../src/sim/types';

await initPhysicsNode(); await initNavNode();
PhysicsWorld.clock = () => performance.now();
NavBridge.clock = () => performance.now(); NavGraph.clock = () => performance.now();
ContactClock.now = () => performance.now();

const arg = (k: string) => (process.argv.includes(k) ? process.argv[process.argv.indexOf(k) + 1] : undefined);
const sizes = (process.argv.slice(2).find((a, i, A) => /^[\d,]+$/.test(a) && A[i - 1] !== '--repeat' && A[i - 1] !== '--seconds') ?? '50,100,200,300,500').split(',').map(Number);
const repeat = Math.max(1, Number(arg('--repeat')) || 1);
const seconds = Number(arg('--seconds')) || 240;
type Mode = 'off' | 'C' | 'default';
const which = arg('--collide');
if (which !== undefined && !('actors' in defaultRules.collision)) throw new Error('--collide works only on a commit before task PC-P: Pokémon collision is now on by default on the 3D stack and has no switch (compare with a base run saved by --save, through --against)');
const modes: Mode[] = which === undefined ? ['default'] : which === 'both' ? ['off', 'C'] : which === 'on' ? ['C'] : ['off'];
const OVERRIDE: Record<Mode, object> = { off: { collision: { actors: false } }, C: { collision: { actors: true, preset: 'real' } }, default: {} };
const save = arg('--save'), against = arg('--against');
const RUNS: [string, number][] = [['totodile', 1], ['cyndaquil', 2], ['bulbasaur', 3]];

const COUNTERS = ['moves', 'queries', 'candidates', 'sweeps', 'contacts', 'blocks', 'shoves', 'softs', 'passes', 'bounces', 'shortcuts', 'scanCandidates', 'playerCandidates'] as const;

interface Result {
  n: number; mode: Mode; ticks: number;
  p95: number; p99: number; mean: number; contactMs: number; navMs: number; actorMs: number; physMs: number;
  /** per body per tick */
  per: Record<(typeof COUNTERS)[number], number>;
  near4: number; within3: number; overlapPairs: number; bodies: number;
}

const pct = (a: ArrayLike<number>) => { const s = Array.from(a).sort((x, y) => x - y); return (p: number) => s[Math.min(s.length - 1, Math.floor(p * s.length))]; };

function packing(ctx: SimContext, acc: { near4: number; within3: number; overlap: number; bodies: number; samples: number }) {
  const E = ctx.enemies, P = ctx.player, idx: number[] = [];
  for (let i = 0; i < E.hi; i++) if (E.alive[i]) idx.push(i);
  let near4 = 0, within3 = 0, overlap = 0;
  for (const i of idx) {
    const px = E.x[i] - P.x, pz = E.z[i] - P.z;
    if (px * px + pz * pz < 16) near4++;
    for (const j of idx) {
      if (j <= i) continue;
      const dx = E.x[i] - E.x[j], dz = E.z[i] - E.z[j], d2 = dx * dx + dz * dz;
      if (d2 < 9) within3 += 2;
      const R = E.radius[i] + E.radius[j] - 0.01;
      if (d2 < R * R) overlap++;
    }
  }
  acc.near4 += near4; acc.within3 += within3 / Math.max(1, idx.length); acc.overlap += overlap; acc.bodies += idx.length; acc.samples++;
}

function measure(n: number, mode: Mode): Result {
  const best: number[] = [];
  let ticks = 0, tsum = 0, csum = 0, nsum = 0, asum = 0, psum = 0;
  const cnt: Record<string, number> = Object.fromEntries(COUNTERS.map((k) => [k, 0]));
  let bodyTicks = 0;
  const pk = { near4: 0, within3: 0, overlap: 0, bodies: 0, samples: 0 };
  for (const [species, seed] of RUNS) {
    let mins: Float64Array | null = null, mask: Uint8Array | null = null;
    for (let r = 0; r < repeat; r++) {
      const ctx = createRun({ seed, species, mods: [crowd(n)], ruleOverrides: { physics: { engine: 'rapier' }, nav: { engine: 'navmesh' }, ...OVERRIDE[mode] } as never });
      const times: number[] = [], inBand: number[] = [];
      let sampled = 0;
      while (ctx.time < seconds) {
        assertRunning(ctx, 'contactcost');
        keepBotAlive(ctx);
        const inp = botInput(ctx);
        const pw = ctx.physics?.physics, pm0 = pw ? pw.stats.ms : 0, nm0 = ctx.nav ? ctx.nav.ms : 0, am0 = ctx.nav ? ctx.nav.actorMs : 0, cm0 = ContactClock.ms;
        const s0: ContactStats = { ...ctx.contactStats };
        const t0 = performance.now();
        step(ctx, inp);
        const dt = performance.now() - t0;
        const live = ctx.enemies.count, ok = live > n * 0.9 && live < n * 1.1;
        times.push(dt); inBand.push(ok ? 1 : 0);
        if (r === 0 && ok) {
          ticks++; tsum += dt; csum += ContactClock.ms - cm0; nsum += ctx.nav ? ctx.nav.ms - nm0 : 0; asum += ctx.nav ? ctx.nav.actorMs - am0 : 0;
          const pw1 = ctx.physics?.physics; psum += pw1 ? (pw1 === pw ? pw1.stats.ms - pm0 : pw1.stats.ms) : 0;
          for (const k of COUNTERS) cnt[k] += (ctx.contactStats[k] ?? 0) - (s0[k] ?? 0);
          bodyTicks += live + 1;
          if (sampled++ % 60 === 0) packing(ctx, pk);
        }
      }
      if (!mins) { mins = Float64Array.from(times); mask = Uint8Array.from(inBand); }
      else for (let i = 0; i < Math.min(mins.length, times.length); i++) mins[i] = Math.min(mins[i], times[i]);
      disposeRun(ctx);
    }
    for (let i = 0; i < mins!.length; i++) if (mask![i]) best.push(mins![i]);
  }
  const q = pct(best);
  const per = Object.fromEntries(COUNTERS.map((k) => [k, cnt[k] / Math.max(1, bodyTicks)])) as Result['per'];
  const S = Math.max(1, pk.samples);
  return { n, mode, ticks, p95: q(0.95), p99: q(0.99), mean: tsum / Math.max(1, ticks), contactMs: csum / Math.max(1, ticks), navMs: nsum / Math.max(1, ticks), actorMs: asum / Math.max(1, ticks), physMs: psum / Math.max(1, ticks), per, near4: pk.near4 / S, within3: pk.within3 / S, overlapPairs: pk.overlap / S, bodies: pk.bodies / S };
}

const f = (v: number, d = 3) => v.toFixed(d);
const out: Result[] = [];
const base: Result[] = against ? JSON.parse(fs.readFileSync(against, 'utf8')) : [];
const added = (on: Result, off: Result) => console.log(`${String(on.n).padStart(3)} added  p95 ${f(on.p95 - off.p95)} ms (${f((1000 * (on.p95 - off.p95)) / on.n, 2)} µs per body)  mean ${f(on.mean - off.mean)} ms (${f((1000 * (on.mean - off.mean)) / on.n, 2)} µs per body); in the contacts ${f(on.contactMs)} ms (${f((1000 * on.contactMs) / on.n, 2)} µs per body); candidates per query ${f(on.per.candidates / Math.max(1e-9, on.per.queries), 1)}, sweeps per query ${f(on.per.sweeps / Math.max(1e-9, on.per.queries), 2)}`);
for (const n of sizes) {
  for (const mode of modes) {
    const t0 = performance.now();
    const R = measure(n, mode);
    out.push(R);
    console.log(`${String(n).padStart(3)} ${mode.padEnd(7)}  ticks ${R.ticks}  p95 ${f(R.p95)}  p99 ${f(R.p99)}  mean ${f(R.mean)} ms | contacts ${f(R.contactMs)}  nav ${f(R.navMs)}  actors ${f(R.actorMs)}  rapier ${f(R.physMs)} ms/tick | per body per tick: moves ${f(R.per.moves, 2)}  queries ${f(R.per.queries, 2)}  candidates ${f(R.per.candidates, 1)}  sweeps ${f(R.per.sweeps, 2)}  contacts ${f(R.per.contacts, 2)}  shoves ${f(R.per.shoves, 4)}  softs ${f(R.per.softs, 3)}  shortcuts ${f(R.per.shortcuts ?? 0, 3)}  scan candidates ${f(R.per.scanCandidates ?? 0, 1)}  player candidates ${f(R.per.playerCandidates ?? 0, 2)} | packing: ${f(R.near4, 1)} within 4 m of the player, ${f(R.within3, 1)} neighbours within 3 m, ${f(R.overlapPairs, 1)} overlapping pairs of ${f(R.bodies, 0)}  (${((performance.now() - t0) / 1000).toFixed(0)} s)`);
  }
  const off = out.find((x) => x.n === n && x.mode === 'off') ?? base.find((x) => x.n === n && x.mode === 'off');
  const on = out.find((x) => x.n === n && x.mode !== 'off');
  if (off && on) added(on, off);
}
if (save) fs.writeFileSync(save, JSON.stringify(out, null, 1) + '\n');
