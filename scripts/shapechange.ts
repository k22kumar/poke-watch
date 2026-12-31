// The change benchmark (task SH4; docs/SHAPES.md 5.4, 9.3, 3.12): the sim's tick cost on the shape test ground with a
// crowd while its change yard's objects change on a schedule, against the same run with no change.
//   npx tsx scripts/shapechange.ts [crowd=50] [--every <s>=2] [--repeat N=3] [--gate]
// Each run: seeds 1–3 (Totodile, Cyndaquil, Bulbasaur, the bot playing; scripts/lib/crowd.ts keeps `crowd` walkers on the
// player), 120 s; the changes start at 10 s and cycle through CHANGES, one every `--every` seconds: a move, a turn, a new
// shape, a state, a removal and the way back. Reported, min of `--repeat` per tick: the tick p50/p95/p99/max with
// changes and without; with a profiling clock, a change's own cost (its tick's sim/objects.ts applyChange) and each
// navigation step's (one width group's polygons on one tile and that group's graph read again), and how many ticks a
// change took to be whole in the navmesh (the first pass of each seed; no min). `--gate` fails when the changing run's
// tick p95 or p99 is over the crowd gate's 2 / 3 ms (the brief's numbers, SHAPES 9.1). Beside other programs' work it gives
// no verdict and exits with 75, "disturbed" (task QM7, scripts/lib/machineload.mjs).
import { createRun, disposeRun, step } from '../src/sim/run';
import { botInput } from '../src/sim/bot';
import { crowd, keepBotAlive } from './lib/crowd';
import { initPhysicsNode } from '../src/physics/node';
import { initNavNode } from '../src/nav/node';
import { assertRunning } from './lib/ended';
import { objectChange, objectClock, type ObjectChange } from '../src/sim/objects';
import { SHAPEGROUND_TARGETS } from '../src/rules/targets';
import type { SimContext } from '../src/sim/types';
import { DISTURBED_EXIT, machineState, quietest, reportMachine, startWatch } from './lib/machineload.mjs';

await initPhysicsNode();
await initNavNode();

const arg = (k: string, d: number) => { const i = process.argv.indexOf(k); return i >= 0 ? Number(process.argv[i + 1]) : d; };
const target = Number(process.argv.find((a, i) => i >= 2 && /^\d+$/.test(a) && !['--every', '--repeat'].includes(process.argv[i - 1])) ?? 50);
const every = arg('--every', 2), repeat = Math.max(1, arg('--repeat', 3)), gate = process.argv.includes('--gate');
const SECONDS = 120, START = 10;

/** the schedule: the yard's objects, each change kind, and back */
export const CHANGES: [string, ObjectChange][] = [
  ['yard-boulder', { at: [3.5, 10.5] }],
  ['yard-box', { yaw: 1.2 }],
  ['yard-slab', { shape: { gen: 'slab', params: { w: 80, d: 40, t: 10, y: -1, n: 9, jit: 0.1 }, seed: 52 } }],
  ['yard-boulder', { state: 'low' }],
  ['yard-root', { remove: true }],
  ['yard-root', { state: '' }],
  ['yard-boulder', { at: [3.5, 13.5], state: '' }],
  ['yard-box', { yaw: 0 }],
  ['yard-slab', { shape: { gen: 'slab', params: { w: 60, d: 48, t: 10, y: -1, n: 9, jit: 0.1 }, seed: 52 } }],
];

interface Pass { ticks: Float64Array; change: number[]; steps: number[]; whole: number[]; stats: NonNullable<SimContext['objects']>['stats'] | null }

function pass(species: string, seed: number, changes: boolean): Pass {
  const ctx = createRun({ seed, species, targets: SHAPEGROUND_TARGETS, mods: [crowd(target)], ruleOverrides: { world: { map: 'shapeground', shapes: true } } as never });
  const n = SECONDS * 60, ticks = new Float64Array(n), change: number[] = [], steps: number[] = [], whole: number[] = [];
  let k = 0, asked = -1;
  objectClock.now = () => performance.now();
  for (let t = 0; t < n; t++) {
    assertRunning(ctx, 'shapechange');
    keepBotAlive(ctx);
    if (changes && ctx.time >= START && (t - START * 60) % Math.round(every * 60) === 0) {
      const [id, c] = CHANGES[k++ % CHANGES.length];
      objectChange(ctx, id, c);
      asked = ctx.tick;
    }
    const O = ctx.objects!, c0 = O.ms.change, s0 = O.ms.tiles, n0 = O.stats.tiles;
    const a = performance.now();
    step(ctx, botInput(ctx));
    ticks[t] = performance.now() - a;
    if (O.ms.change > c0) change.push(O.ms.change - c0);
    if (O.stats.tiles > n0) steps.push(O.ms.tiles - s0);
    if (asked >= 0 && O.queue.length === 0) { whole.push(ctx.tick - asked); asked = -1; }
  }
  const stats = ctx.objects ? { ...ctx.objects.stats } : null;
  disposeRun(ctx);
  return { ticks, change, steps, whole, stats };
}

const pct = (a: ArrayLike<number>) => { const s = Array.from(a).sort((x, y) => x - y); return (p: number) => s.length ? s[Math.min(s.length - 1, Math.floor(p * s.length))] : NaN; };
const line = (a: ArrayLike<number>) => { const q = pct(a); return `p50 ${q(0.5).toFixed(3)}  p95 ${q(0.95).toFixed(3)}  p99 ${q(0.99).toFixed(3)}  max ${q(1).toFixed(3)} ms`; };

const out: Record<'on' | 'off', number[]> = { on: [], off: [] };
const change: number[] = [], steps: number[] = [], whole: number[] = [];
/** (a step: one group's polygons on one tile, or one group's graph read again) */
let stats: Pass['stats'] = null;
const before = machineState(), watch = startWatch({ cores: true }); // one lap per pass (QM7)
for (const [species, seed] of [['totodile', 1], ['cyndaquil', 2], ['bulbasaur', 3]] as [string, number][]) {
  for (const mode of ['off', 'on'] as const) {
    let mins: Float64Array | null = null;
    for (let r = 0; r < repeat; r++) {
      const P = pass(species, seed, mode === 'on');
      watch.lap();
      if (!mins) mins = P.ticks; else for (let i = 0; i < mins.length; i++) mins[i] = Math.min(mins[i], P.ticks[i]);
      if (mode === 'on' && r === 0) { change.push(...P.change); steps.push(...P.steps); whole.push(...P.whole); stats = P.stats; }
    }
    // the ticks from the first change on (the crowd built, the changes running)
    out[mode].push(...Array.from(mins!.subarray(START * 60)));
  }
}
console.log(`shape test ground, crowd ${target}, a change every ${every} s from ${START} s, ${SECONDS} s a run, seeds 1-3, min of ${repeat} per tick`);
console.log(`tick, no change:   ${line(out.off)}`);
console.log(`tick, changing:    ${line(out.on)}`);
console.log(`a change's own cost (its tick's apply): ${line(change)} (${change.length} changes)`);
console.log(`a navigation step (one group's tile, or one group's graph read again): ${line(steps)} (${steps.length} steps)`);
console.log(`ticks until a change is whole in the navmesh: ${line(whole).replace(/ ms/g, '')}`);
console.log(`last run's counters: ${JSON.stringify(stats)}`);
const q = pct(out.on), why = reportMachine('shapechange', quietest(watch.laps, repeat), [before, machineState()], `p95 ${q(0.95).toFixed(3)} ms, p99 ${q(0.99).toFixed(3)} ms`);
if (gate && why) process.exitCode = DISTURBED_EXIT;
else if (gate) {
  const bad: string[] = [];
  if (q(0.95) > 2) bad.push(`tick p95 ${q(0.95).toFixed(3)} > 2 ms`);
  if (q(0.99) > 3) bad.push(`tick p99 ${q(0.99).toFixed(3)} > 3 ms`);
  console.log(bad.length ? `GATE FAIL: ${bad.join('; ')}` : 'GATE PASS');
  if (bad.length) process.exit(1);
}
