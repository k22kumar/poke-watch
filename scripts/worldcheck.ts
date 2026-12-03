// The 3D generator's gate (task G1a; docs/WORLDGEN3D.md Q12, Q19, Q22.3; the `worldcheck` gate of
// scripts/lib/gateprofiles.ts): for every authored map (src/rules/maps), on the 3D stack (both flags and the mesh world):
//   build     generate it (build, emit and their backstops), timed (the generation-time baseline, Q20.2: a measurement)
//   hash      its gameplayHash against tests/fixtures/worldhashes.json (Q19.6: a moved golden is a stop, never
//             re-recorded here; a map with no golden yet is reported)
//   A, C      gate classes A and C (src/world/gen/gates.ts) through the run's own navmeshes and physics world
//   walkers   the trainer of every size class walks from the spawn to every station its width group must reach (timed:
//             the owner's "measure the actual walk times", G1a answer 1), and an enemy of every width group pursues the
//             player standing there; an enemy's footprint may clip at most 0.06 m into walls or ground (ROADMAP F120)
// Exit 1 on any failure. usage: npx tsx scripts/worldcheck.ts [map…] [--no-walk] [--json <file>]
import '../tests/setup/physics';
import '../tests/setup/nav';
import { readFileSync, writeFileSync } from 'node:fs';
import { AUTHORED_MAPS } from '../src/rules/maps/range';
import { mapById } from '../src/rules/maps';
import { defaultRules } from '../src/rules/defaults';
import { envelope, groupOf } from '../src/rules/envelope';
import { generateAuthored } from '../src/world/gen';
import { classA, classC, type GateResult } from '../src/world/gen/gates';
import { gameplayHash } from '../src/world/hash';
import { navProbe } from '../src/nav/probe';
import { physicsProbe } from '../src/physics/probe';
import { worldOf } from '../src/sim/worldquery';
import { disposeRun } from '../src/sim/run';
import { TRAINERS, WALKERS, driveTrainer, meshRun, pursue } from './lib/meshwalk';
import type { Vec3 } from '../src/world/model';

const argv = process.argv.slice(2);
const flag = (k: string) => { const i = argv.indexOf(k); return i < 0 ? null : argv.splice(i, 2)[1]; };
const jsonOut = flag('--json');
const noWalk = argv.includes('--no-walk');
if (noWalk) argv.splice(argv.indexOf('--no-walk'), 1);
const maps = argv.length ? argv : Object.keys(AUTHORED_MAPS);
const GOLDEN = 'tests/fixtures/worldhashes.json';
const golden: Record<string, { gameplayHash: string; modelVersion: number; worldVersion: number; requirementsHash: string | null }> = (() => {
  try { return JSON.parse(readFileSync(GOLDEN, 'utf8')); } catch { return {}; }
})();

const rules = defaultRules, E = envelope(rules), CLIP = 0.06;
let failed = 0;
const report: Record<string, unknown> = {};
const line = (r: GateResult) => `${r.ok ? (r.waits ? 'WAIT' : 'ok  ') : 'FAIL'} ${r.cls} ${r.gate.padEnd(18)} ${r.where.padEnd(28)} ${r.detail}`;

for (const id of maps) {
  const map = mapById(id);
  if (!map) { console.log(`FAIL no authored map '${id}'`); failed++; continue; }
  console.log(`== ${id}`);
  // build, timed over 5 runs (the median)
  const times: number[] = [];
  let em = generateAuthored(map, rules);
  for (let k = 0; k < 5; k++) { const t0 = performance.now(); em = generateAuthored(map, rules); times.push(performance.now() - t0); }
  times.sort((a, b) => a - b);
  const C = em.report.counts, hash = gameplayHash(em.model), g = golden[id];
  console.log(`build     ${times[2].toFixed(1)} ms median of 5; ${C.colliders} colliders (${C.boxes} boxes, ${C.trimeshes} trimeshes of ${C.trimeshTris} triangles), ${C.navTris} walkable and ${C.renderTris} render triangles, ${C.markers} markers`);
  const hashOk = !g || g.gameplayHash === hash;
  console.log(`${hashOk ? 'ok  ' : 'FAIL'} hash      ${hash}${g ? (hashOk ? ' as recorded' : ` recorded ${g.gameplayHash}: a moved golden is a stop (Q19.6)`) : ' (no golden recorded)'}`);
  if (!hashOk) failed++;

  const results: GateResult[] = [];
  const ctx = meshRun(id, 'pichu');
  try {
    const W = worldOf(ctx), N = ctx.nav!.navFor(W), P = ctx.physics!.worldFor(W);
    results.push(...classA(map, em.model, { ...navProbe(N, rules), ...physicsProbe(P) }, E, rules), ...classC(map, C, rules));
  } finally { disposeRun(ctx); }
  for (const r of results) { console.log(line(r)); if (!r.ok) failed++; }

  const walks: unknown[] = [];
  if (!noWalk) {
    const at = (name: string) => em.model.markers.find((m) => m.kind === 'station' && m.name === name)!.position as Vec3;
    for (const st of map.ir.stations) {
      if (!st.reach.length || st.id === 'spawn') continue;
      const p = at(st.id);
      for (const [cls, species, grp] of TRAINERS) {
        if (!st.reach.includes(grp)) continue;
        const w = driveTrainer(id, species, grp, p);
        const ok = w.arrived && w.clipTicks === 0;
        console.log(`${ok ? 'ok  ' : 'FAIL'} walk      ${`${st.id}/${cls}`.padEnd(28)} trainer ${species}: ${w.arrived ? `arrived in ${w.t.toFixed(1)} s` : `did not arrive (${w.note})`}${w.clipTicks ? `, its capsule overlapped on ${w.clipTicks} ticks` : ''}`);
        walks.push({ station: st.id, walker: species, cls, kind: 'trainer', ...w });
        if (!ok) failed++;
      }
      for (const [grp, species] of WALKERS) {
        if (!st.reach.includes(grp)) continue;
        const w = pursue(id, grp, species, p);
        const ok = w.arrived && w.deepest <= CLIP + 1e-9;
        console.log(`${ok ? 'ok  ' : 'FAIL'} pursue    ${`${st.id}/${grp}`.padEnd(28)} ${species}: ${w.arrived ? `arrived in ${w.t.toFixed(1)} s` : `did not arrive (${w.note})`}; clipped on ${w.clipTicks} of ${w.ticks} grounded ticks, deepest ${w.deepest.toFixed(3)} m (F120: at most ${CLIP} m)`);
        walks.push({ station: st.id, walker: species, group: grp, kind: 'enemy', ...w });
        if (!ok) failed++;
      }
    }
    void groupOf;
  }
  report[id] = { buildMs: times, counts: C, gameplayHash: hash, golden: g ?? null, results, walks };
}

if (jsonOut) writeFileSync(jsonOut, JSON.stringify(report, null, 2));
console.log(failed ? `worldcheck: ${failed} failed` : 'worldcheck: every map passes');
process.exit(failed ? 1 : 0);
