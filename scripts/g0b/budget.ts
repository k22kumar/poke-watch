// SPIKE G0b (docs/tasks/G0b.md scope 6, "Budgets"): one map per process (wasm memory never shrinks): the Rapier build time
// and memory, the navmesh build time for every width group, and the model's counts.
// usage: npx tsx scripts/g0b/budget.ts <map>
import '../../tests/setup/physics';
import '../../tests/setup/nav';
import { AUTHORED_MAPS } from '../../src/rules/maps/range';
import { defaultRules } from '../../src/rules/defaults';
import { generateAuthored } from '../../src/world/gen';
import { PhysicsWorld } from '../../src/physics/world';
import { rapierMemoryBytes } from '../../src/physics/rapier';
import { NavWorld } from '../../src/nav/world';

const id = process.argv[2], map = AUTHORED_MAPS[id];
const e = generateAuthored(map, defaultRules), M = e.model, C = e.report.counts;
const m0 = rapierMemoryBytes(), t0 = performance.now(), P = PhysicsWorld.build(M), tb = performance.now() - t0, mem = rapierMemoryBytes() - m0;
P.dispose();
const nav: number[] = [];
for (let k = 0; k < 3; k++) { const t1 = performance.now(), N = NavWorld.build(M, defaultRules); nav.push(performance.now() - t1); N.dispose(); }
nav.sort((a, b) => a - b);
console.log(`${id.padEnd(15)} rapier build ${tb.toFixed(1)} ms, +${(mem / 1048576).toFixed(2)} MB wasm; navmesh build (3 groups) median ${nav[1].toFixed(0)} ms; ${C.colliders} colliders, ${C.renderTris} render triangles, model ${(C.bytes / 1024).toFixed(0)} KB`);
