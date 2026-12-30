// The shared navigation test setup (docs/OVERHAUL_3D.md "Migration rules": async WASM is initialised once at boot and
// once in a shared test setup; createRun stays synchronous). A test file that builds a run with rules.nav.engine =
// 'navmesh', or a NavWorld, imports this module, which loads recast-navigation once per process (node --test runs each
// file in its own process) with the Node loader (src/nav/node.ts). Importing it twice awaits the same init.
import { initNavNode } from '../../src/nav/node';
import { recastMemoryBytes } from '../../src/nav/recast';
import fs from 'node:fs';
import { NavWorld } from '../../src/nav/world';
import { NavBridge } from '../../src/sim/navseam';
import { gameplayHash } from '../../src/world/hash';

// QM1 (spike only, never merged): count every navigation build of the process, its time and its distinct inputs
if (process.env.QM1_NAVLOG) {
  NavBridge.clock = () => performance.now();
  const build = NavWorld.build, keys = new Map<string, number>(), hashes = new WeakMap<object, string>();
  let n = 0, ms = 0, hashes_n = 0;
  NavWorld.build = (model, rules, extra = [], drops = null) => {
    const t0 = performance.now(), N = build.call(NavWorld, model, rules, extra, drops);
    ms += performance.now() - t0; n++;
    let h = hashes.get(model); if (!h) { try { h = gameplayHash(model); } catch { h = `hand-built ${hashes_n++}`; } hashes.set(model, h); }
    const k = `${h} ${JSON.stringify([rules.nav, extra, drops?.rules ?? null])}`; keys.set(k, (keys.get(k) ?? 0) + 1);
    return N;
  };
  process.on('exit', () => fs.appendFileSync(process.env.QM1_NAVLOG!, JSON.stringify({ file: process.argv[1]?.split('/').pop(), n, ms, keys: [...keys] }) + '\n'));
}

export const RN = await initNavNode();
/** the wasm linear memory now (bytes): it only grows, so a leak shows as growth over a batch of builds */
export const navWasmBytes = (): number => recastMemoryBytes();
