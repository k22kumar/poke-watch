// Task CT (docs/tasks/CT.md; docs/RENDER3D.md "The 3D rig", "Tight places"): the game's camera in the tight places of
// the 3D range. Rides the rig on each scripted track of scripts/lib/tightcases.ts (the terrace stairs between their
// walls, walking and dashing, up and down; jumping onto a rock's edge and walking along it; into the pond and out of it)
// and prints one line per case and body:
//   minDist   the lens's least distance to the origin (the eye on the body's axis); a first-person moment is ~0
//   <0.5      frames with the lens under 0.5 m from the origin
//   fade>0.5  frames with the player's own Pokémon faded over half (render/rig3d.ts gapFade)
//   behind    frames with the lens behind a solid seen from the origin
//   under     frames with the lens under the ground
//   wet       frames with the lens under a liquid's surface
//   maxDrop   the origin's greatest drop under the eye (m)
//   maxJump   the lens's greatest move in one frame (m); jumps>0.5 counts the frames over 0.5 m
//   maxStep   the greatest stair offset in use (m)
// --sweep adds rock-1's 24 approaches (8 headings × 3 jump times); --trace prints every frame of the cases run.
// --enclosed (task CE, docs/tasks/CE.md) runs the enclosed places instead (scripts/lib/tightcases.ts enclosedCases: the
// test ground's tunnel, arch, bridge, crest, overhang and stair, and the range's stairs and rock), each walked, turned,
// flicked, dashed and jumped (CE_VARIANTS), for one body of each size class and a giant (CE_SPECIES), and prints per run
// the largest move of the lens against the same rig with nothing in the way (`rel`: what the world made the camera do),
// the frames over JERK m, and the rig's moves on the worst frame (RIG_MOVE); --json <file> writes every run's summary.
// --set key=value[,key=value…] overrides the rig's own numbers (render/rig3d.ts RIG3D) for the run: a comparison of
// tunables, as task CE's record compares them.
// usage: npx tsx scripts/camtight.ts [case,...] [--species id[,id…]] [--sweep] [--trace] [--enclosed] [--json file] [--set k=v,…]
import { writeFileSync } from 'node:fs';
import { RIG3D } from '../src/render/rig3d';
import { CAMX, applyCamxPreset } from '../src/rules/camx';
import { CE_SPECIES, CE_VARIANTS, JERK, ceVariant, enclosedCases, measure, movesOf, rockSweeps, summarise, tightCases } from './lib/tightcases';

const argv = process.argv.slice(2);
const flag = (k: string) => (argv.includes(k) ? argv.splice(argv.indexOf(k), 2)[1] : null);
const bool = (k: string) => (argv.includes(k) ? (argv.splice(argv.indexOf(k), 1), true) : false);
const spArg = flag('--species');
const sets = flag('--set');
// --camx: task TW3's experiment camera (rules/camx.ts) at its starting values; --camx-set k=v,… sets its values
// (dotted paths: wall.swap=1, horizontal.on=0)
if (bool('--camx')) CAMX.on = true;
// --campreset <index>: a camera preset (rules/camx.ts CAMX_PRESETS), the experiment on
const cpre = flag('--campreset');
if (cpre !== null) { applyCamxPreset(Number(cpre)); CAMX.on = true; }
const csets = flag('--camx-set');
if (csets) for (const kv of csets.split(',')) {
  const [k, v] = kv.split('='), path = k.split('.');
  let o: Record<string, unknown> = CAMX as never;
  for (const p of path.slice(0, -1)) o = o[p] as Record<string, unknown>;
  const last = path[path.length - 1];
  if (typeof o?.[last] !== 'number' && typeof o?.[last] !== 'boolean') throw new Error(`--camx-set: CAMX has no value ${k}`);
  o[last] = typeof o[last] === 'boolean' ? v === '1' || v === 'true' : Number(v);
}
for (const kv of sets ? sets.split(',') : []) {
  const [k, v] = kv.split('=');
  if (!(k in RIG3D) || typeof (RIG3D as Record<string, unknown>)[k] !== 'number') throw new Error(`--set: RIG3D has no number ${k}`);
  (RIG3D as Record<string, unknown>)[k] = Number(v);
}
const trace = bool('--trace'), sweep = bool('--sweep'), enclosed = bool('--enclosed'), json = flag('--json');
const only = argv[0] ? argv[0].split(',') : null;
const species = (spArg ?? (enclosed ? CE_SPECIES.join(',') : 'charmander,tynamo,tauros,hariyama')).split(',');
const pick = (id: string) => !only || only.some((o) => id === o || (o.endsWith('*') && id.startsWith(o.slice(0, -1))));

if (enclosed) {
  const f2 = (v: number) => v.toFixed(2).padStart(6), n6 = (v: number) => String(v).padStart(6);
  console.log(`${'case'.padEnd(24)} ${'species'.padEnd(10)}  ticks maxRel  jerks    at  maxJump minDist fade>0.5 behind solid  worst frame's moves (look | update)`);
  const out: unknown[] = [];
  const tot = { runs: 0, jerkRuns: 0, jerks: 0, maxRel: 0, behind: 0, solid: 0, faded: 0, skipped: 0 };
  for (const base of enclosedCases()) for (const v of CE_VARIANTS) {
    const c = ceVariant(base, v);
    if (!pick(c.id)) continue;
    for (const sp of species) {
      let rows;
      try { rows = measure(c, sp); } catch (e) { tot.skipped++; console.log(`${c.id.padEnd(24)} ${sp.padEnd(10)}  cannot reach the start (${(e as Error).message.slice(0, 60)})`); continue; }
      const s = summarise(rows), w = rows[s.relAt];
      tot.runs++; tot.jerks += s.jerks; if (s.jerks) tot.jerkRuns++; tot.maxRel = Math.max(tot.maxRel, s.maxRel); tot.behind += s.behind; tot.solid += s.behindSolid; tot.faded += s.faded;
      out.push({ case: c.id, species: sp, ticks: rows.length, ...s, worst: { t: w.t, moves: movesOf(w.moves), lookMoves: movesOf(w.lookMoves), rel: w.rel, jump: w.jump, body: w.body, dist: w.dist } });
      console.log(`${c.id.padEnd(24)} ${sp.padEnd(10)} ${n6(rows.length)} ${f2(s.maxRel)} ${n6(s.jerks)} ${n6(s.relAt)}  ${f2(s.maxJump)}  ${f2(s.minDist)}   ${n6(s.faded)} ${n6(s.behind)} ${n6(s.behindSolid)}  ${movesOf(w.lookMoves)} | ${movesOf(w.moves)}`);
      if (trace) for (const r of rows) if (r.rel > JERK / 4) console.log(`  t${String(r.t).padStart(4)} p(${f2(r.x)},${f2(r.y)},${f2(r.z)}) ${r.grounded ? 'G' : 'a'} dist${f2(r.dist)} arm${f2(r.arm)} side${f2(r.side)} rel${f2(r.rel)} jump${f2(r.jump)} body${f2(r.body)} ${r.behindSolid ? 'BEHIND ' : ''}${movesOf(r.lookMoves)} | ${movesOf(r.moves)}`);
    }
  }
  console.log(`all: ${tot.runs} runs (${tot.skipped} could not reach their start); runs with a move over ${JERK} m against the unblocked camera ${tot.jerkRuns}, frames ${tot.jerks}, the largest ${tot.maxRel.toFixed(2)} m; frames behind a solid ${tot.solid} (behind a prop too: ${tot.behind}), faded over half ${tot.faded}`);
  if (json) writeFileSync(json, JSON.stringify(out, null, 1));
  process.exit(0);
}

const f2 = (v: number) => v.toFixed(2).padStart(6), n6 = (v: number) => String(v).padStart(6);
console.log(`${'case'.padEnd(17)} ${'species'.padEnd(10)}  ticks minDist   <0.5 fade>0.5 behind  under    wet maxDrop maxJump jumps>0.5 maxStep`);
const cases = [...tightCases(), ...(sweep ? rockSweeps() : [])];
const tot = { runs: 0, faded: 0, behind: 0, under: 0, jumpRuns: 0, maxJump: 0 };
for (const c of cases) {
  if (!pick(c.id)) continue;
  for (const sp of species) {
    const rows = measure(c, sp), s = summarise(rows);
    tot.runs++; tot.faded += s.faded; tot.behind += s.behind; tot.under += s.under; if (s.maxJump > 0.5) tot.jumpRuns++; tot.maxJump = Math.max(tot.maxJump, s.maxJump);
    console.log(`${c.id.padEnd(17)} ${sp.padEnd(10)} ${n6(rows.length)} ${f2(s.minDist)} ${n6(s.near)}   ${n6(s.faded)} ${n6(s.behind)} ${n6(s.under)} ${n6(s.wet)}  ${f2(s.maxDrop)}  ${f2(s.maxJump)}    ${n6(s.jumps)}  ${f2(s.maxStep)}`);
    if (trace) for (const r of rows) console.log(`  t${String(r.t).padStart(4)} p(${f2(r.x)},${f2(r.y)},${f2(r.z)}) ${r.grounded ? 'G' : 'a'} dist${f2(r.dist)} arm${f2(r.arm)} side${f2(r.side)} drop${f2(r.drop)} step${f2(r.step)} gap${f2(r.gap)} fade${f2(r.fade)} ${r.behind ? 'BEHIND ' : ''}${r.under ? 'UNDER ' : ''}${r.wet ? 'WET ' : ''}jump${f2(r.jump)}`);
  }
}
console.log(`all: ${tot.runs} runs, frames faded over half ${tot.faded}, behind ${tot.behind}, under ${tot.under}; runs with a move over 0.5 m ${tot.jumpRuns}, the largest ${tot.maxJump.toFixed(2)} m`);
