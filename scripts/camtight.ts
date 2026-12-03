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
// usage: npx tsx scripts/camtight.ts [case,...] [--species id[,id…]] [--sweep] [--trace]
import { measure, rockSweeps, summarise, tightCases } from './lib/tightcases';

const argv = process.argv.slice(2);
const flag = (k: string) => (argv.includes(k) ? argv.splice(argv.indexOf(k), 2)[1] : null);
const bool = (k: string) => (argv.includes(k) ? (argv.splice(argv.indexOf(k), 1), true) : false);
const spArg = flag('--species');
const trace = bool('--trace'), sweep = bool('--sweep');
const only = argv[0] ? argv[0].split(',') : null;
const species = (spArg ?? 'charmander,tynamo,tauros,hariyama').split(',');

const f2 = (v: number) => v.toFixed(2).padStart(6), n6 = (v: number) => String(v).padStart(6);
console.log(`${'case'.padEnd(17)} ${'species'.padEnd(10)}  ticks minDist   <0.5 fade>0.5 behind  under    wet maxDrop maxJump jumps>0.5 maxStep`);
const cases = [...tightCases(), ...(sweep ? rockSweeps() : [])];
const tot = { runs: 0, faded: 0, behind: 0, under: 0, jumpRuns: 0, maxJump: 0 };
for (const c of cases) {
  if (only && !only.some((o) => c.id === o || (o.endsWith('*') && c.id.startsWith(o.slice(0, -1))))) continue;
  for (const sp of species) {
    const rows = measure(c, sp), s = summarise(rows);
    tot.runs++; tot.faded += s.faded; tot.behind += s.behind; tot.under += s.under; if (s.maxJump > 0.5) tot.jumpRuns++; tot.maxJump = Math.max(tot.maxJump, s.maxJump);
    console.log(`${c.id.padEnd(17)} ${sp.padEnd(10)} ${n6(rows.length)} ${f2(s.minDist)} ${n6(s.near)}   ${n6(s.faded)} ${n6(s.behind)} ${n6(s.under)} ${n6(s.wet)}  ${f2(s.maxDrop)}  ${f2(s.maxJump)}    ${n6(s.jumps)}  ${f2(s.maxStep)}`);
    if (trace) for (const r of rows) console.log(`  t${String(r.t).padStart(4)} p(${f2(r.x)},${f2(r.y)},${f2(r.z)}) ${r.grounded ? 'G' : 'a'} dist${f2(r.dist)} arm${f2(r.arm)} side${f2(r.side)} drop${f2(r.drop)} step${f2(r.step)} gap${f2(r.gap)} fade${f2(r.fade)} ${r.behind ? 'BEHIND ' : ''}${r.under ? 'UNDER ' : ''}${r.wet ? 'WET ' : ''}jump${f2(r.jump)}`);
  }
}
console.log(`all: ${tot.runs} runs, frames faded over half ${tot.faded}, behind ${tot.behind}, under ${tot.under}; runs with a move over 0.5 m ${tot.jumpRuns}, the largest ${tot.maxJump.toFixed(2)} m`);
