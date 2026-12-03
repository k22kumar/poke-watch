// The shape system's benchmarks on the test ground (task SH2; docs/tasks/SH2.md scope 10; docs/SHAPES.md section 9): the
// test ground against the same layout as axis boxes (`shapeground-box`: every part replaced by its world bounding box,
// on the lattice, unturned), measured, never a gate.
//   nav    the navmesh build of each (3 groups, median of 5, one process): the target is at most 1.5 × the boxes'
//   crowd  perf-sim's crowd on either map: registers `shapeground-box` and runs scripts/perf-sim.ts in this process, so
//          perf-sim's own arguments follow (PERF_RULES picks the map: {"world":{"source":"mesh","map":"<id>","shapes":true}})
// usage: npx tsx scripts/shapebench.ts nav
//        PERF_RULES='{"world":{"source":"mesh","map":"shapeground-box","shapes":true}}' npx tsx scripts/shapebench.ts crowd 500 --repeat 3 --physics rapier --nav navmesh
import { AUTHORED_MAPS } from '../src/rules/maps/range';
import { SHAPEGROUND } from '../src/rules/maps/shapeground';
import { defaultRules } from '../src/rules/defaults';
import { generateAuthored } from '../src/world/gen';
import { partsOf } from '../src/world/gen/build';
import { worldTriangles, type Part } from '../src/world/shapes/parts';
import type { AuthoredMap, IRObject } from '../src/world/ir';

/** the test ground with every part as its world bounding box (cells, outward to the lattice), in unturned objects */
export function boxTwin(map: AuthoredMap): AuthoredMap {
  const objects: IRObject[] = (map.ir.objects ?? []).map((o) => {
    const parts: Part[] = partsOf(o).map((p) => {
      const { pos } = worldTriangles(p, { at: o.at, yaw: o.yaw }, 1);
      const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
      for (let i = 0; i < pos.length; i += 3) for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], pos[i + k]); hi[k] = Math.max(hi[k], pos[i + k]); }
      return { form: 'box', min: [Math.floor(lo[0] + 1e-9), Math.round(lo[1]), Math.floor(lo[2] + 1e-9)], max: [Math.ceil(hi[0] - 1e-9), Math.round(hi[1]), Math.ceil(hi[2] - 1e-9)] };
    });
    return { ...o, at: [0, 0], yaw: 0, shape: { parts } };
  });
  return { ...map, id: `${map.id}-box`, ir: { ...map.ir, objects } };
}

const [what] = process.argv.splice(2, 1);
const twin = boxTwin(SHAPEGROUND);
(AUTHORED_MAPS as Record<string, AuthoredMap>)[twin.id] = twin;

if (what === 'nav') {
  await import('../tests/setup/nav');
  const { NavWorld } = await import('../src/nav/world');
  for (const map of [twin, SHAPEGROUND]) {
    const M = generateAuthored(map, defaultRules).model, times: number[] = [];
    for (let k = 0; k < 5; k++) { const t0 = performance.now(), N = NavWorld.build(M, defaultRules); times.push(performance.now() - t0); N.dispose(); }
    times.sort((a, b) => a - b);
    const kinds = M.colliders.reduce((r, c) => { const k = c.shape === 'box' ? (c.yaw ? 'turned' : 'box') : c.shape === 'hull' ? 'hull' : c.closed ? 'mesh' : 'trimesh'; r[k] = (r[k] ?? 0) + 1; return r; }, {} as Record<string, number>);
    console.log(`${map.id.padEnd(16)} navmesh build (3 groups) median ${times[2].toFixed(1)} ms of 5 (min ${times[0].toFixed(1)}, max ${times[4].toFixed(1)}); colliders ${JSON.stringify(kinds)}`);
  }
} else if (what === 'crowd') {
  await import('./perf-sim');
} else {
  console.log('usage: npx tsx scripts/shapebench.ts nav | crowd <perf-sim arguments>');
  process.exit(2);
}
