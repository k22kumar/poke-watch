// The quick test loop (testing audit, 2026-12-02; docs/TESTING.md): every suite of `npm test` except the ones listed in
// TILE_SUITES. It skipped the frozen tile game's habitat and location suites (decision D8); X1b-3 deleted them with
// their code, so the list is empty and the loop runs every suite. A suite added to the list still runs in `npm test`,
// in every gate profile and in the deploy workflow; only the mid-edit loop skips it.
//   npm run test:quick [-- <node --test options>]
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

/** suites the quick loop skips (the frozen tile suites until X1b-3 deleted them) */
export const TILE_SUITES: string[] = [];

const root = path.resolve(import.meta.dirname, '..');
const missing = TILE_SUITES.filter((f) => !fs.existsSync(path.join(root, f)));
if (missing.length) {
  console.error(`test:quick: listed tile suites not found (deleted? update TILE_SUITES): ${missing.join(', ')}`);
  process.exit(2);
}
const suites = fs.readdirSync(path.join(root, 'tests')).filter((f) => f.endsWith('.test.ts')).map((f) => `tests/${f}`)
  .filter((f) => !TILE_SUITES.includes(f)).sort();
console.log(`test:quick: ${suites.length} suites${TILE_SUITES.length ? ` (skipped ${TILE_SUITES.length}; npm test runs them)` : ''}`);
const r = spawnSync('npx', ['tsx', '--test', ...process.argv.slice(2), ...suites], { cwd: root, stdio: 'inherit' });
process.exit(r.status ?? 1);
