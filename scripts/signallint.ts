// The signal lint (task I2c; scripts/lib/signallint.ts): prints every check and exits 1 on a failure.
// npx tsx scripts/signallint.ts [--json] [--query 'sigkey=…&sigunder=…']   (--query: a look-sheet variant)
// npx tsx scripts/signallint.ts --info     adds the fills' contrast and the hero band (both for information only)
// npx tsx scripts/signallint.ts --grounds  the sheet's three grounds across every binding (JSON)
import { signalLookFrom } from '../src/rules/signals';
import { LINT_BINDINGS, bindingGrounds, fillContrast, heroBand, signalLint } from './lib/signallint';

const argv = process.argv.slice(2);
if (argv.includes('--grounds')) {
  // the sheet's grounds: across every binding, the lightest, the darkest and the most saturated, as the screen shows them
  const all = LINT_BINDINGS.map((b) => bindingGrounds(b));
  const pick = (w: 'lightest' | 'darkest' | 'saturated', f: (g: (typeof all)[number]['lightest']) => number, max: boolean) =>
    all.map((x) => x[w]).reduce((a, b) => ((max ? f(b) > f(a) : f(b) < f(a)) ? b : a));
  const hex = (c: number[]) => c.map((v) => Math.round(v * 255).toString(16).padStart(2, '0')).join('');
  const G = { lightest: pick('lightest', (g) => g.L, true), darkest: pick('darkest', (g) => g.L, false), saturated: pick('saturated', (g) => g.C, true) };
  console.log(JSON.stringify(Object.fromEntries(Object.entries(G).map(([k, g]) => [k, { hex: hex(g.rgb), binding: g.binding, role: `${g.role} ${g.face}${g.lit ? '' : ' (shadow)'}`, L: +g.L.toFixed(1), C: +g.C.toFixed(1) }]))));
  process.exit(0);
}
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
