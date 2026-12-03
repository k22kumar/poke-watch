// SPIKE G0b: generate the yard and the rockfield maps; counts, generation time (median of 5) and the fingerprint
// usage: npx tsx scripts/g0b/gen.ts
import { generateAuthored } from '../../src/world/gen';
import { defaultRules } from '../../src/rules/defaults';
import { SHAPE_MAPS } from '../../src/rules/maps/shapeyard';
import { RANGE3D } from '../../src/rules/maps/range';
import { gameplayHash } from '../../src/world/hash';

for (const [id, map] of [['range', RANGE3D], ...Object.entries(SHAPE_MAPS)] as const) {
  const t: number[] = [];
  let e = generateAuthored(map, defaultRules);
  for (let k = 0; k < 5; k++) { const t0 = performance.now(); e = generateAuthored(map, defaultRules); t.push(performance.now() - t0); }
  t.sort((a, b) => a - b);
  const C = e.report.counts;
  const hulls = e.model.colliders.filter((q) => q.shape === 'hull').length;
  console.log(`${id.padEnd(15)} gen ${t[2].toFixed(1).padStart(6)} ms  colliders ${String(C.colliders).padStart(4)} (boxes ${C.boxes}, hulls ${hulls}, meshes ${C.trimeshes - hulls}; non-box tris ${C.trimeshTris})  nav tris ${C.navTris}  render tris ${C.renderTris}  model ${(C.bytes / 1024).toFixed(0)} KB  hash ${gameplayHash(e.model)}`);
}
