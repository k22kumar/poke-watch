// Bundled by scripts/worldhash.ts for headless Chromium (task X1a, docs/tasks/X1a.md item 15): one replay scenario of
// tests/fixtures/scenarios.ts run in the browser, so its hashes can be compared with Node's. Rapier and recast load as
// the page loads them (src/physics/web.ts, src/nav/web.ts: the wasm fetched from beside the page); the Node test setups
// the scenarios import are stubbed out by the bundle.
import { bootRapier } from '../../src/physics/web';
import { bootRecast } from '../../src/nav/web';
import { SCENARIOS, runScenario } from '../../tests/fixtures/scenarios';

(globalThis as unknown as { RUN_SCENARIO: (id: string) => Promise<{ checkpoints: string[]; end: string }> }).RUN_SCENARIO = async (id) => {
  await bootRapier();
  await bootRecast();
  const s = SCENARIOS.find((x) => x.id === id);
  if (!s) throw new Error(`no scenario ${id}`);
  const r = runScenario(s);
  return { checkpoints: r.checkpoints, end: r.end };
};
