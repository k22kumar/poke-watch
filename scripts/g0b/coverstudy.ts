// SPIKE G0b (docs/tasks/G0b.md scope 6, "Cover at in-between heights" and "Low eyes"): from the anatomy table (the
// sim's own bodies and eyes, src/rules/anatomy.ts), for cover tops from 0.45 to 3.70 m in 0.05 m steps:
//   per size class   the share of species fully hidden (top ≥ body + 0.10 m), the share that shows (body > top), the
//                    median share of the body showing, and the share whose eye is over the top (sees and fires over it)
//   unclear cover    the proposed measure: the share of the roster (and of the heroes) whose body top or eye lies within
//                    ±0.10 m of the cover top: a player cannot tell by looking whether they are hidden or can see over
//   low eyes         for the lowest eye (Tynamo) and the lowest per class: how far ahead a plant of each height hides
//                    the ground and a body's feet (the angle under the eye), and what the near-lens fade (I2b: props and
//                    plants between the lens and the Pokémon dissolve) already removes
// usage: npx tsx scripts/g0b/coverstudy.ts [--json <file>]
import { writeFileSync } from 'node:fs';
import { SPECIES } from '../../src/rules/species';
import { PROTOTYPE } from '../../src/rules/heroes';
import { anatomyOf } from '../../src/rules/anatomy';
import { bodyOf } from '../../src/rules/sizing';
import { defaultRules } from '../../src/rules/defaults';

const argv = process.argv.slice(2);
const jsonOut = argv.includes('--json') ? argv[argv.indexOf('--json') + 1] : null;
const heroes = new Set(PROTOTYPE);
const rows = SPECIES.filter((s) => s.scale === undefined).map((s) => {
  const b = bodyOf(s, defaultRules.size), a = anatomyOf(s, defaultRules);
  return { id: s.id, cls: b.sizeClass, h: a.height, eye: a.eye.up, hero: heroes.has(s.id) };
});
const CLASSES = ['tiny', 'small', 'medium', 'large', 'xl'];
const k = 0.1, pct = (n: number, d: number) => (d ? ((100 * n) / d).toFixed(0).padStart(3) : '  -');
const med = (a: number[]) => { const s = [...a].sort((x, y) => x - y); return s.length ? s[Math.floor(s.length / 2)] : 0; };
console.log(`${rows.length} species with sim bodies (${rows.filter((r) => r.hero).length} heroes). Per class: hidden % / shows % / median shown share / eye over %`);
const table: unknown[] = [];
const header = 'top m  ' + CLASSES.map((c) => c.padEnd(22)).join('') + 'unclear: all  heroes';
console.log(header);
for (let t = 0.45; t <= 3.7001; t += 0.05) {
  const top = Number(t.toFixed(2)), cells: string[] = [], rec: Record<string, unknown> = { top };
  for (const c of CLASSES) {
    const R = rows.filter((r) => r.cls === c);
    const hidden = R.filter((r) => top >= r.h + k).length, shows = R.filter((r) => r.h > top).length, over = R.filter((r) => r.eye > top).length;
    const share = med(R.filter((r) => r.h > top).map((r) => (r.h - top) / r.h));
    cells.push(`${pct(hidden, R.length)} ${pct(shows, R.length)} ${share.toFixed(2)} ${pct(over, R.length)}   `);
    rec[c] = { n: R.length, hidden, shows, medianShown: share, eyeOver: over };
  }
  const near = (r: (typeof rows)[number]) => Math.abs(r.h - top) < k || Math.abs(r.eye - top) < k;
  const ua = rows.filter(near).length, uh = rows.filter((r) => r.hero && near(r)).length, nh = rows.filter((r) => r.hero).length;
  rec.unclear = { all: ua / rows.length, heroes: uh / nh };
  table.push(rec);
  console.log(`${top.toFixed(2)}   ${cells.join('')}${pct(ua, rows.length)} %       ${pct(uh, nh)} %`);
}

// low eyes: the lowest eye per class; a plant of height p at distance d ahead hides the ground beyond it out to where
// the sight line from the eye over the plant's top meets the ground (a shadow of length d · p / (eye − p) when eye > p;
// everything behind when p ≥ eye), and hides a body of height b standing behind it at distance s when the line over the
// top passes over the body's top
console.log('\nlow eyes: the lowest eye per class, and how far behind a plant of each height the ground stays hidden (m), plant 2 m ahead');
const low: Record<string, number> = {};
for (const c of CLASSES) low[c] = Math.min(...rows.filter((r) => r.cls === c).map((r) => r.eye));
const tyn = rows.find((r) => r.id === 'tynamo');
console.log(`  lowest eyes: ${CLASSES.map((c) => `${c} ${low[c].toFixed(2)}`).join(', ')}; Tynamo ${tyn?.eye.toFixed(2)} m (height ${tyn?.h.toFixed(2)})`);
const plants = [0.23, 0.3, 0.45, 0.6, 0.9, 1.2];
console.log('  plant m   ' + CLASSES.map((c) => c.padEnd(10)).join(''));
const lowRows: unknown[] = [];
for (const p of plants) {
  const cells = CLASSES.map((c) => { const e = low[c]; return e > p ? (2 * p / (e - p)).toFixed(1).padEnd(10) : 'all'.padEnd(10); });
  console.log(`  ${p.toFixed(2)}      ${cells.join('')}`);
  lowRows.push({ plant: p, shadow: Object.fromEntries(CLASSES.map((c) => [c, low[c] > p ? 2 * p / (low[c] - p) : null])) });
}
if (jsonOut) writeFileSync(jsonOut, JSON.stringify({ species: rows.length, table, lowEyes: low, lowRows }, null, 1));
