// The signal lint (task I2c; scripts/lib/signallint.ts): prints every check and exits 1 on a failure.
// npx tsx scripts/signallint.ts [--json] [--query 'sigkey=…&sigunder=…']   (--query: a look-sheet variant)
// npx tsx scripts/signallint.ts --info     adds the fills' contrast and the hero band (both for information only)
import { signalLookFrom } from '../src/rules/signals';
import { fillContrast, heroBand, signalLint } from './lib/signallint';

const argv = process.argv.slice(2);
const q = argv.includes('--query') ? new URLSearchParams(argv[argv.indexOf('--query') + 1]) : new URLSearchParams();
const { look } = signalLookFrom(q);
const r = signalLint(look);
if (argv.includes('--json')) { console.log(JSON.stringify({ ...r, ...(argv.includes('--info') ? { fills: fillContrast(), heroBand: heroBand() } : {}) })); process.exit(r.pass ? 0 : 1); }

console.log(`signal lint: ${r.pass ? 'pass' : 'FAIL'} (keyline ≥ ${r.thresholds.keyline}:1, teams ΔE ≥ ${r.thresholds.teams})`);
console.log(`  traits: ${r.traits.length ? r.traits.map((f) => `${f.check} ${f.subject}: ${f.detail}`).join('\n          ') : 'pass'}`);
console.log(`  no imitation: ${r.imitation.length ? r.imitation.map((f) => `${f.subject}: ${f.detail}`).join('; ') : 'pass'}`);
console.log('  contrast (the better keyline tone against each ground; worst rendering):');
const byGround = new Map<string, typeof r.contrast>();
for (const c of r.contrast) { const k = `${c.binding}|${c.ground}`; byGround.set(k, [...(byGround.get(k) ?? []), c]); }
for (const [k, rows] of byGround) {
  const w = rows.reduce((a, b) => (b.best < a.best ? b : a));
  const [b, g] = k.split('|');
  console.log(`    ${b.padEnd(12)} ${g.padEnd(10)} ${w.role.padEnd(26)} ${String(w.best).padStart(6)}:1 (${w.rendering})${w.pass ? '' : '  FAIL'}`);
}
console.log('  teams (own against hostile, ΔE per rendering):');
for (const t of r.teams) console.log(`    ${t.preset.padEnd(13)} ${Object.entries(t.per).map(([k, v]) => `${k} ${v}`).join('  ')}   min ${t.min}${t.pass ? '' : '  FAIL'}`);
if (argv.includes('--info')) {
  console.log('  for information, the standard fills against the grounds (lowest ratio):');
  for (const f of fillContrast()) console.log(`    ${JSON.stringify(f)}`);
  console.log('  for information, the hero band (the nearest surface to each standard team colour, ΔE):');
  for (const h of heroBand()) console.log(`    ${h.binding.padEnd(12)} own ${String(h.own.dE).padStart(5)} (${h.own.role})   hostile ${String(h.hostile.dE).padStart(5)} (${h.hostile.role})`);
}
process.exit(r.pass ? 0 : 1);
