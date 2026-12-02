// The 3D range's readability lints (task G1b; scripts/lib/rangelint.ts): print each with its threshold and its worst rows.
// npx tsx scripts/rangelint.ts [topSide|affordance|camouflage|phantomCover|concealment] [--shape chamfer,irr,strokes] [--json]
import { affordance, camouflage, concealment, phantomCover, rangeLintCtx, topSide } from './lib/rangelint';

const si = process.argv.indexOf('--shape'), sv = si > 0 ? process.argv.splice(si, 2)[1].split(',').map(Number) : null;
const C = rangeLintCtx(sv ? { chamfer: sv[0], irregularity: sv[1], strokeDensity: sv[2] } : undefined), only = process.argv[2] && !process.argv[2].startsWith('--') ? process.argv[2] : null;
const LINTS = { topSide, affordance, camouflage, phantomCover, concealment } as const;
const out: Record<string, unknown> = {};
let ok = true;
for (const [id, f] of Object.entries(LINTS)) {
  if (only && only !== id) continue;
  const t0 = performance.now(), r = f(C) as { pass: boolean; threshold: string; rows?: { pass: boolean }[] } & Record<string, unknown>;
  out[id] = r;
  ok &&= r.pass;
  if (process.argv.includes('--json')) continue;
  console.log(`${r.pass ? 'pass' : 'FAIL'}  ${id.padEnd(13)} ${r.threshold}  (${(performance.now() - t0).toFixed(0)} ms)`);
  const rows = r.rows ?? [];
  const bad = rows.filter((x) => !x.pass);
  for (const x of (bad.length ? bad : rows).slice(0, id === 'camouflage' ? 6 : 12)) console.log('      ' + JSON.stringify(x));
  for (const k of ['notDrawn', 'pairs', 'hiddenDrawn', 'phantom', 'banded', 'dressingCovers', 'examples']) if (k in r) console.log(`      ${k}: ${JSON.stringify(r[k])}`);
}
if (process.argv.includes('--json')) console.log(JSON.stringify(out));
process.exit(ok ? 0 : 1);
