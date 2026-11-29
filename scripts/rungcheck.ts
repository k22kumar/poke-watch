// The clear-width rungs against the navmesh agents at every plan offset (task G1a; ROADMAP F77 and D14's method): a wall
// across a kit-built field with one gap of each width, the whole model shifted by 0..9 cm in x against the 0.1 m cells;
// each width group's route through the gap is open or shut. D14 pins the narrow rung's result in tests/rungs.test.ts.
// usage: npx tsx scripts/rungcheck.ts [width…]
import '../tests/setup/nav';
import { defaultRules } from '../src/rules/defaults';
import { neckOpen } from './lib/necks';
// the measurement builds widths the generator refuses (within the keep-away), so its fixture drops the keep-away
const rules = { ...defaultRules, gen: { ...defaultRules.gen, keepAway: 0 } };
const widths = process.argv.slice(2).map(Number);
for (const w of widths.length ? widths : [1.1, 1.2, 1.3, 1.4, 1.5, 1.6, 1.7, 1.8, 1.9, 2.0]) {
  const row = neckOpen(w, rules).map((o, i) => `${(i / 100).toFixed(2)}:${o.map((b) => (b ? 'o' : '.')).join('')}`);
  console.log(`${w.toFixed(2)} m  ${row.join(' ')}   (narrow large xl per offset)`);
}
