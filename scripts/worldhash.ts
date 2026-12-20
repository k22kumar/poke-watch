// The map fingerprints in Node and in headless Chromium (docs/WORLDGEN3D.md Q19.7 "cross-engine"; owner, G1a answer 7:
// "compare the result in Node and Chromium" before the first golden is recorded). Every authored map is generated in
// both engines and its gameplayHash compared; --check also compares them with the golden record
// (tests/fixtures/worldhashes.json); --record writes the golden record, only when both engines agree. Run by hand (it needs
// `npm i --no-save playwright@1.65.0` and its Chromium), like tests/browser/range.py.
// Task X1a (docs/tasks/X1a.md item 15): it also runs one replay scenario on the shipped 3D range
// (`range-charmander`, or --scenario <id>; `range-charmander-mesh` until X1b-1 dropped the suffix) in both engines and compares its 10 s checkpoints and its end hash: the
// whole sim on Rapier and recast, the browser loading their wasm as the page does (scripts/lib/scenario-entry.ts).
// usage: npx tsx scripts/worldhash.ts [--check | --record] [--scenario <id>]
import { build } from 'esbuild';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import '../tests/setup/physics';
import '../tests/setup/nav';
import { SCENARIOS, runScenario } from '../tests/fixtures/scenarios';
import { rapierWasm } from './lib/rapierwasm.mjs';
import { navWasm } from './lib/navwasm.mjs';
import { AUTHORED_MAPS } from '../src/rules/maps/range';
import { defaultRules } from '../src/rules/defaults';
import { generateAuthored, WORLD_VERSION } from '../src/world/gen';
import { gameplayHash, requirementsStamp } from '../src/world/hash';
import { MODEL_VERSION } from '../src/world/model';

const GOLDEN = 'tests/fixtures/worldhashes.json';
const node = Object.fromEntries(Object.entries(AUTHORED_MAPS).map(([id, m]) => [id, gameplayHash(generateAuthored(m, defaultRules).model)]));
const out = await build({ entryPoints: ['scripts/lib/worldhash-entry.ts'], bundle: true, format: 'iife', write: false, platform: 'browser', target: 'es2022', logLevel: 'silent' });
// playwright is not a dependency (CLAUDE.md "Browser checks": `npm i --no-save playwright@1.65.0`): imported by a name the
// typecheck does not resolve, so `npm run typecheck` passes without it
const PLAYWRIGHT = 'playwright';
type Page = { setContent(h: string): Promise<void>; goto(u: string): Promise<unknown>; addScriptTag(o: { content: string }): Promise<unknown>; evaluate<T, A = unknown>(f: (a: A) => T, a?: A): Promise<T> };
const { chromium } = (await import(PLAYWRIGHT)) as { chromium: { launch(o?: { args?: string[] }): Promise<{ newPage(): Promise<Page>; close(): Promise<void> }> } };
// X1a: one scenario, bundled with the wasm beside a page in a scratch folder (the Node test setups stubbed: the bundle
// boots Rapier and recast as the page does)
const scenarioId = process.argv.includes('--scenario') ? process.argv[process.argv.indexOf('--scenario') + 1] : 'range-charmander';
const scenario = SCENARIOS.find((x) => x.id === scenarioId);
if (!scenario) throw new Error(`--scenario: no scenario ${scenarioId}`);
const dir = mkdtempSync(path.join(os.tmpdir(), 'worldhash-'));
const stubSetups = { name: 'stub-test-setups', setup(b: { onResolve(o: { filter: RegExp }, f: () => { path: string; namespace: string }): void; onLoad(o: { filter: RegExp; namespace: string }, f: () => { contents: string }): void }) {
  b.onResolve({ filter: /\/setup\/(physics|nav)$/ }, () => ({ path: 'stub', namespace: 'stub-setup' }));
  b.onLoad({ filter: /.*/, namespace: 'stub-setup' }, () => ({ contents: 'export {};' }));
} };
await build({ entryPoints: ['scripts/lib/scenario-entry.ts'], bundle: true, format: 'iife', outfile: path.join(dir, 'scenario.js'), platform: 'browser', target: 'es2022', logLevel: 'silent', plugins: [stubSetups as never, rapierWasm(dir), navWasm(dir)] });
writeFileSync(path.join(dir, 'index.html'), '<!doctype html><title>worldhash scenario</title><script src="scenario.js"></script>');
const browser = await chromium.launch({ args: ['--allow-file-access-from-files'] });
let chrome: Record<string, string> = {}, ua = '', chromeRun: { checkpoints: string[]; end: string } | null = null;
try {
  const page = await browser.newPage();
  await page.setContent('<!doctype html><title>worldhash</title>');
  await page.addScriptTag({ content: out.outputFiles[0].text });
  chrome = await page.evaluate(() => (globalThis as unknown as { WORLDHASH: Record<string, string> }).WORLDHASH);
  ua = await page.evaluate(() => navigator.userAgent);
  const run = await browser.newPage();
  await run.goto(pathToFileURL(path.join(dir, 'index.html')).href);
  chromeRun = await run.evaluate((id: string) => (globalThis as unknown as { RUN_SCENARIO: (i: string) => Promise<{ checkpoints: string[]; end: string }> }).RUN_SCENARIO(id), scenarioId);
} finally { await browser.close(); rmSync(dir, { recursive: true, force: true }); }
let bad = 0;
console.log(`node ${process.version} against ${ua.match(/(?:Headless)?Chrome\/[\d.]+/)?.[0] ?? ua}`);
const golden = (() => { try { return JSON.parse(readFileSync(GOLDEN, 'utf8')); } catch { return {}; } })();
for (const id of Object.keys(node)) {
  const same = node[id] === chrome[id], g = golden[id]?.gameplayHash;
  if (!same) bad++;
  if (process.argv.includes('--check') && g !== node[id]) bad++;
  console.log(`${same ? 'ok  ' : 'FAIL'} ${id.padEnd(14)} node ${node[id]}  chromium ${chrome[id] ?? 'none'}${g ? `  golden ${g}${g === node[id] ? '' : ' (moved)'}` : ''}`);
}
{
  const r = runScenario(scenario), c = chromeRun!;
  const same = r.end === c.end && r.checkpoints.join() === c.checkpoints.join();
  if (!same) bad++;
  console.log(`${same ? 'ok  ' : 'FAIL'} scenario ${scenarioId}: node ${r.checkpoints.join(' ')} end ${r.end}  chromium ${c.checkpoints.join(' ')} end ${c.end}`);
}
if (process.argv.includes('--record')) {
  if (bad) { console.log('not recorded: the engines disagree'); process.exit(1); }
  const rec: Record<string, unknown> = {};
  // the requirements stamp (task SH3, src/world/hash.ts requirementsStamp): what each map's gates check
  for (const id of Object.keys(node)) rec[id] = { gameplayHash: node[id], modelVersion: MODEL_VERSION, worldVersion: WORLD_VERSION, requirementsHash: requirementsStamp(AUTHORED_MAPS[id]) };
  writeFileSync(GOLDEN, JSON.stringify(rec, null, 2) + '\n');
  console.log(`recorded ${GOLDEN}`);
}
process.exit(bad ? 1 : 0);
