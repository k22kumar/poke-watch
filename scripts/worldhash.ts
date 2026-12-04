// The map fingerprints in Node and in headless Chromium (docs/WORLDGEN3D.md Q19.7 "cross-engine"; owner, G1a answer 7:
// "compare the result in Node and Chromium" before the first golden is recorded). Every authored map is generated in
// both engines and its gameplayHash compared; --check also compares them with the golden record
// (tests/fixtures/worldhashes.json); --record writes the golden record, only when both engines agree. Run by hand (it needs
// `npm i --no-save playwright` and its Chromium), like tests/browser/range.py.
// usage: npx tsx scripts/worldhash.ts [--check | --record]
import { build } from 'esbuild';
import { readFileSync, writeFileSync } from 'node:fs';
import { AUTHORED_MAPS } from '../src/rules/maps/range';
import { defaultRules } from '../src/rules/defaults';
import { generateAuthored, WORLD_VERSION } from '../src/world/gen';
import { gameplayHash, requirementsStamp } from '../src/world/hash';
import { MODEL_VERSION } from '../src/world/model';

const GOLDEN = 'tests/fixtures/worldhashes.json';
const node = Object.fromEntries(Object.entries(AUTHORED_MAPS).map(([id, m]) => [id, gameplayHash(generateAuthored(m, defaultRules).model)]));
const out = await build({ entryPoints: ['scripts/lib/worldhash-entry.ts'], bundle: true, format: 'iife', write: false, platform: 'browser', target: 'es2022', logLevel: 'silent' });
// playwright is not a dependency (CLAUDE.md "Browser checks": `npm i --no-save playwright`): imported by a name the
// typecheck does not resolve, so `npm run typecheck` passes without it
const PLAYWRIGHT = 'playwright';
type Page = { setContent(h: string): Promise<void>; addScriptTag(o: { content: string }): Promise<unknown>; evaluate<T>(f: () => T): Promise<T> };
const { chromium } = (await import(PLAYWRIGHT)) as { chromium: { launch(): Promise<{ newPage(): Promise<Page>; close(): Promise<void> }> } };
const browser = await chromium.launch();
let chrome: Record<string, string> = {}, ua = '';
try {
  const page = await browser.newPage();
  await page.setContent('<!doctype html><title>worldhash</title>');
  await page.addScriptTag({ content: out.outputFiles[0].text });
  chrome = await page.evaluate(() => (globalThis as unknown as { WORLDHASH: Record<string, string> }).WORLDHASH);
  ua = await page.evaluate(() => navigator.userAgent);
} finally { await browser.close(); }
let bad = 0;
console.log(`node ${process.version} against ${ua.match(/(?:Headless)?Chrome\/[\d.]+/)?.[0] ?? ua}`);
const golden = (() => { try { return JSON.parse(readFileSync(GOLDEN, 'utf8')); } catch { return {}; } })();
for (const id of Object.keys(node)) {
  const same = node[id] === chrome[id], g = golden[id]?.gameplayHash;
  if (!same) bad++;
  if (process.argv.includes('--check') && g !== node[id]) bad++;
  console.log(`${same ? 'ok  ' : 'FAIL'} ${id.padEnd(14)} node ${node[id]}  chromium ${chrome[id] ?? 'none'}${g ? `  golden ${g}${g === node[id] ? '' : ' (moved)'}` : ''}`);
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
