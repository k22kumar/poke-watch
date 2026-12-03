// The fit measure on the test ground's objects (task SH2; docs/tasks/SH2.md scope 10; docs/SHAPES.md section 4): per object
// and per gameplay function, the worst signed distance between the drawn shape and the colliders, the object's tolerance
// and whether it holds. A report: no pass mark is pinned (the map checker's later step makes it a gate, SHAPES 4.4).
// Today's plain look draws each part's own faces (the part builder, src/render/world3d/builders.ts), so the drawn shape
// is the parts themselves (`{ offset: 0 }`); the measure reads more once the art (EA2d) draws its own meshes.
// The bodies come from the envelope (src/rules/envelope.ts), as SHAPES 3.8 item 7 says:
//   standHeight  the smallest class's lowest height; radius its footprint radius; reach the tallest class's highest height
//   coverRoom    the keep-away less the lowest class's eye-to-top margin (its height less its eye)
//   heights      every class's lowest and highest height, and its eye at each; walkNy the walk slope's cosine
// usage: npx tsx scripts/shapefit.ts [--json <file>]
import { writeFileSync } from 'node:fs';
import { defaultRules } from '../src/rules/defaults';
import { envelope, minEyeFraction } from '../src/rules/envelope';
import { SHAPEGROUND } from '../src/rules/maps/shapeground';
import { partsOf } from '../src/world/gen/build';
import { FIT_FUNCTIONS, fitMeasure, type FitBodies } from '../src/world/shapes/fit';
import { partBounds } from '../src/world/shapes/parts';
import { dcos } from '../src/core/detmath';

const argv = process.argv.slice(2), jsonOut = argv.includes('--json') ? argv[argv.indexOf('--json') + 1] : null;
const rules = defaultRules, E = envelope(rules), eye = minEyeFraction(rules);
const lo = E.bodies[0], hi = E.bodies[E.bodies.length - 1];
const bodies: FitBodies = {
  standHeight: lo.hMin, radius: lo.diameter / 2, reach: hi.hMax,
  coverRoom: Math.max(0, E.keepAway - lo.hMin * (1 - eye)),
  heights: [...new Set(E.bodies.flatMap((b) => [b.hMin, b.hMax, b.hMin * eye, b.hMax * eye]))].sort((a, b) => a - b),
  walkNy: dcos((E.slope.walk * Math.PI) / 180),
};
const rows: unknown[] = [];
console.log(`bodies: ${JSON.stringify({ ...bodies, heights: bodies.heights.map((h) => +h.toFixed(3)) })}`);
console.log(`${'object'.padEnd(16)} ${FIT_FUNCTIONS.map((f) => f.padEnd(22)).join(' ')}`);
for (const o of SHAPEGROUND.ir.objects ?? []) {
  const parts = partsOf(o), r = fitMeasure(parts, { offset: 0 }, bodies, rules.shapes, E.lattice);
  const size = Math.max(...parts.map((p) => { const [a, b] = partBounds(p); return Math.max(b[0] - a[0], b[1] - a[1], b[2] - a[2]) * E.lattice; }));
  console.log(`${o.id.padEnd(16)} ${FIT_FUNCTIONS.map((f) => `${r[f].worst.toFixed(3)}/${r[f].tolerance.toFixed(3)} ${r[f].pass ? 'ok' : 'OVER'} (${r[f].d.length})`.padEnd(22)).join(' ')}`);
  rows.push({ object: o.id, size, ...Object.fromEntries(FIT_FUNCTIONS.map((f) => [f, { worst: r[f].worst, tolerance: r[f].tolerance, pass: r[f].pass, samples: r[f].d.length }])) });
}
console.log('(worst / tolerance, m; seePast as a share; samples in brackets)');
if (jsonOut) writeFileSync(jsonOut, JSON.stringify({ bodies, rows }, null, 1) + '\n');
