// Diagnostic (task HB2): does the crosshair say what the attack does? Every aimed kind against every scene and aim of
// tests/fixtures/attacktable.ts, at one shot width. The enemies are plain stand-ins, or with a hit-body setting the real Pokémon of
// the trial (rules.hitBody.trial). tests/attacktrace.test.ts and tests/hitbodyaims.test.ts run a part of each.
//   npx tsx scripts/aimtruth.ts [hero] [all | move,move,...] [shot width, 1] [today | fixed | moving]
// The whole table at the trial's Pokémon is nine runs: the widths 0.5, 1 and 2 in each of the three settings.
import '../tests/setup/physics';
import '../tests/setup/nav';
import { defaultRules } from '../src/rules/defaults';
import type { HitShape } from '../src/rules/hitbodies';
import { AIMS, KINDS, SCENES, Table } from '../tests/fixtures/attacktable';

const [hero = 'charmander', moves = 'all', wide = '1', shape] = process.argv.slice(2);
if (shape && !['today', 'fixed', 'moving'].includes(shape)) throw new Error(`no such setting: ${shape} (today, fixed or moving)`);
const T = new Table(hero, shape ? { shape: shape as HitShape, species: defaultRules.hitBody.trial } : undefined);
let wrong = 0, aims = 0;
for (const m of moves === 'all' ? KINDS : moves.split(',')) {
  const rows = SCENES.flatMap((s) => T.rows(m, s, AIMS, Number(wide))), bad = rows.filter((r) => !r.ok), red = rows.filter((r) => r.state === 'target');
  const states = rows.reduce<Record<string, number>>((a, r) => { a[r.state] = (a[r.state] ?? 0) + 1; return a; }, {});
  wrong += bad.length; aims += rows.length;
  console.log(`${m.padEnd(14)} ${String(rows.length).padStart(4)} aims, ${bad.length} wrong; red with the crosshair beside every enemy ${red.filter((r) => r.beside).length}; ${JSON.stringify(states)}`);
  for (const r of bad.slice(0, 10)) console.log(`   ${r.tag}: says ${r.state}, hits [${r.hit}]`);
}
T.close();
console.log(wrong ? `${wrong} of ${aims} aims wrong` : `${aims} aims: the crosshair was right every time`);
process.exitCode = wrong ? 1 : 0;
