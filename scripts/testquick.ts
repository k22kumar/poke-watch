// The quick test loop (testing audit, 2026-12-02; docs/TESTING.md): every suite of `npm test` except the suites of the
// frozen tile game's habitat and location generators (decision D8: no task changes that code until X1b deletes it).
// Those suites are about half of `npm test`'s summed test time. They still run in `npm test`, in every gate profile and
// in the deploy workflow, so nothing loses them: only the mid-edit loop skips them.
//   npm run test:quick [-- <node --test options>]
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

/** the frozen tile suites (D8); X1b deletes them with their code */
export const TILE_SUITES = [
  'habitat', 'habaudit', 'habsanct', 'habstate', 'habtac', 'habtide', 'lagoon', 'graves', 'locations',
].map((n) => `tests/${n}.test.ts`);

const root = path.resolve(import.meta.dirname, '..');
const missing = TILE_SUITES.filter((f) => !fs.existsSync(path.join(root, f)));
if (missing.length) {
  console.error(`test:quick: listed tile suites not found (deleted? update TILE_SUITES): ${missing.join(', ')}`);
  process.exit(2);
}
const suites = fs.readdirSync(path.join(root, 'tests')).filter((f) => f.endsWith('.test.ts')).map((f) => `tests/${f}`)
  .filter((f) => !TILE_SUITES.includes(f)).sort();
console.log(`test:quick: ${suites.length} suites (skipped ${TILE_SUITES.length} frozen tile suites; npm test runs them)`);
const r = spawnSync('npx', ['tsx', '--test', ...process.argv.slice(2), ...suites], { cwd: root, stdio: 'inherit' });
process.exit(r.status ?? 1);
