// Diagnostic (task HB2): does the crosshair say what the attack does? Every aimed kind against every scene and aim of
// tests/fixtures/attacktable.ts; tests/attacktrace.test.ts runs a fifth of it.
//   npx tsx scripts/aimtruth.ts [hero] [move,move,...] [shot width, 1]
import '../tests/setup/physics';
import '../tests/setup/nav';
import { AIMS, KINDS, SCENES, Table } from '../tests/fixtures/attacktable';

const [hero = 'charmander', moves = KINDS.join(','), wide = '1'] = process.argv.slice(2), T = new Table(hero);
let wrong = 0;
for (const m of moves.split(',')) {
  const rows = SCENES.flatMap((s) => T.rows(m, s, AIMS, Number(wide))), bad = rows.filter((r) => !r.ok), red = rows.filter((r) => r.state === 'target');
  const states = rows.reduce<Record<string, number>>((a, r) => { a[r.state] = (a[r.state] ?? 0) + 1; return a; }, {});
  wrong += bad.length;
  console.log(`${m.padEnd(14)} ${String(rows.length).padStart(4)} aims, ${bad.length} wrong; red with the crosshair beside every enemy ${red.filter((r) => r.beside).length}; ${JSON.stringify(states)}`);
  for (const r of bad.slice(0, 10)) console.log(`   ${r.tag}: says ${r.state}, hits [${r.hit}]`);
}
T.close();
console.log(wrong ? `${wrong} wrong` : 'the crosshair was right every time');
process.exitCode = wrong ? 1 : 0;
