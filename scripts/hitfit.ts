// The hit bodies from the pictures (task HB2; the method: scripts/lib/hitfit.ts; docs/PIPELINE.md "The hit bodies"). Run it
// with --write after the art changes (tests/hitbodies.test.ts fails until then), then look at the bodies (tools/hitsheet.ts).
//
//   (nothing)  report the table in force, the corrections of src/rules/hitbodies.ts included
//   --fit      fit again and report that, the still body beside the moving one; nothing is written
//   --write    the same, and write src/content/hitbodies.ts
// The report, a line for each Pokémon and body: its pieces; the overlap ÷ union; outside (mean over the pictures), empty (mean),
// outside on the worst picture and side, and where; the least share of a piece with the picture behind it, and where; how often
// a piece moves farther than its body part; HB's stricter scores, which judge nothing: the largest lump outside, and what a
// 0.4 m shot misses of the worst picture. All in %. `!`: it misses a basic mark.
// usage: npx tsx scripts/hitfit.ts [--fit | --write] [--jobs n]
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import { fileURLToPath } from 'node:url';
import { defaultRules } from '../src/rules/defaults';
import { FIXED, hitBodyRow, type HitBodyRow } from '../src/rules/hitbodies';
import { SPECIES } from '../src/rules/species';
import { GAIN, JOBS, artPrint, basic, bodiesOf, fitJob, pickFit, picturesOf, piecesOf, reportOf, rowOf, type Fit, type Report } from './lib/hitfit';
import { spriteOutline } from './lib/silhouette';

const argv = process.argv.slice(2), flag = (f: string) => argv.includes(f), opt = (f: string) => { const i = argv.indexOf(f); return i >= 0 ? argv[i + 1] : undefined; };
const write = flag('--write'), fit = flag('--fit') || write, part = opt('--part'), jobs = Number(opt('--jobs') ?? Math.max(1, os.cpus().length - 4)), ids = defaultRules.hitBody.trial;

if (part) {
  // one of the parallel processes: every n-th fit, a JSON line each
  const [k, n] = part.split('/').map(Number);
  for (let i = k; i < ids.length * JOBS; i += n) { const id = ids[i % ids.length], job = Math.floor(i / ids.length); console.log(JSON.stringify([id, job, fitJob(id, job)])); }
} else {
  const pc = (v: number) => (100 * v).toFixed(1).padStart(5);
  const line = (id: string, name: string, n: number, r: Report) => console.log(`${id.padEnd(12)} ${name.padEnd(14)} ${n}   ${pc(r.iou)} ${pc(r.missed)} ${pc(r.empty)} ${pc(r.worst)} ${r.at.padEnd(15)} ${pc(r.backed)} ${r.backedAt.padEnd(7)} ${String(r.astray.length).padStart(3)}  | ${pc(r.lump)} ${pc(r.shot)} ${r.ok ? '' : '!'}`);
  console.log('Pokémon      body       pieces  overlap  out empty worst (where)         backed (where) astray | lump shot');
  const rows: Record<string, HitBodyRow> = {};
  if (fit) {
    const found = new Map<string, { still: Fit; moving: Fit }[]>(ids.map((id) => [id, []])), n = Math.min(jobs, ids.length * JOBS);
    await Promise.all(Array.from({ length: n }, (_, k) => new Promise<void>((done, fail) => {
      const c = spawn(process.execPath, ['--import', 'tsx', fileURLToPath(import.meta.url), '--part', `${k}/${n}`], { stdio: ['ignore', 'pipe', 'inherit'] });
      let text = '';
      c.stdout.on('data', (d) => (text += d));
      c.on('error', fail);
      c.on('close', (code) => { if (code) return fail(new Error(`part ${k} ended with ${code}`)); for (const l of text.trim().split('\n')) { const [id, job, f] = JSON.parse(l); found.get(id)![job] = f; } done(); });
    })));
    for (const id of ids) {
      const Ps = picturesOf(id), F = found.get(id)!, still = pickFit(Ps, F.map((f) => f.still)), moving = pickFit(Ps, F.map((f) => f.moving)), a = reportOf(Ps, still.bodies), b = reportOf(Ps, moving.bodies);
      const stay = basic(a) && b.iou - a.iou < GAIN;
      line(id, 'still', piecesOf(still.bodies), a); line(id, 'moving', piecesOf(moving.bodies), b);
      console.log(`${' '.repeat(13)}written: the ${stay ? 'still' : 'moving'} one (the still one ${basic(a) ? 'meets' : 'misses'} the basic marks; moving adds ${(b.iou - a.iou).toFixed(3)} of overlap)`);
      rows[id] = rowOf(Ps, (stay ? still : moving).bodies);
    }
  } else for (const id of ids) {
    const Ps = picturesOf(id), B = bodiesOf(Ps, hitBodyRow(id, 'moving')!), r = reportOf(Ps, B);
    line(id, 'in force', piecesOf(B), r);
    for (const a of r.astray) console.log(`${' '.repeat(13)}piece ${a.piece} moves ${pc(a.way)} from ${a.at}, its body part ${pc(a.part)}`);
    line(id, 'HB, no tilt*', FIXED[id].r.length, reportOf(Ps, bodiesOf(Ps, FIXED[id])));
  }
  if (!fit) console.log('* HB\'s still shape, seen here with the tilt of the art: in the game it has none, so this line flatters or harms it');
  if (write) {
    const places = (L: readonly (readonly number[])[]) => `[\n${L.map((p) => `      [${p.join(', ')}],`).join('\n')}\n    ]`, ticks = (d: number[]) => `[${d.map((v) => Math.round(v * 60)).join(', ')}]`;
    // a picture every 0.625 m walked, whatever the source's frame count
    const PACE = 1.6, times = SPECIES.map((s) => s.id).sort().flatMap((id) => { const o = spriteOutline(id); return o ? [[id, o.clips] as const] : []; });
    const sum = (d: number[]) => d.reduce((a, b) => a + b, 0);
    fs.writeFileSync(new URL('../src/content/hitbodies.ts', import.meta.url), `// GENERATED by scripts/hitfit.ts --write from the pictures in src/content/art.json. Do not edit by hand: a correction goes in
// HIT_FIXES (src/rules/hitbodies.ts), which says what the numbers are and reads both tables.
import type { HitBodyRow } from '../rules/hitbodies';

/** the fingerprint of the art these tables were made from (tests/hitbodies.test.ts) */
export const HIT_ART = '${artPrint()}';
/** how long each standing and walking picture shows (1/60 s), and the seconds of the walking clip that one metre walked takes */
export const CLIP_TIMES: Readonly<Record<string, { rate: number; idle: readonly number[]; walk: readonly number[] }>> = {
${times.map(([id, c]) => `  '${id}': { rate: ${Math.round((sum(c.walk.durations) / c.walk.durations.length) * PACE * 1e6) / 1e6}, idle: ${ticks(c.idle.durations)}, walk: ${ticks(c.walk.durations)} },`).join('\n')}
};
export const HIT_BODIES: Readonly<Record<string, HitBodyRow>> = {
${ids.map((id) => `  '${id}': {\n    r: [${rows[id].r.join(', ')}],\n    idle: ${places(rows[id].idle)},\n    walk: ${places(rows[id].walk)},\n    steady: [${rows[id].steady.join(', ')}],\n  },`).join('\n')}
};
`);
  }
}
