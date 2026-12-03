// The 3D generator's entry (docs/WORLDGEN3D.md Q1; task G1a): an authored map (Q22.1: the range) enters at `build` and
// takes `emit`; G2a adds `plan`, `check` and `embed` in front for recipes. Pure: the same map and rules give the same
// model byte for byte (tests/worldgen.test.ts), with no clock and no Math.random (Q19.1).
import type { AuthoredMap } from '../ir';
import type { Rules } from '../../rules/defaults';
import { envelope } from '../../rules/envelope';
import { build, partsOf } from './build';
import { emit, type Emitted } from './emit';

export { GenError, type GenFailure } from './build';
export type { Emitted, GenReport, EmitCounts } from './emit';
export { WORLD_VERSION } from './version';

/** an authored map's WorldModel and report under these rules (throws GenError on a failed build or backstop) */
export function generateAuthored(map: AuthoredMap, rules: Rules): Emitted {
  const E = envelope(rules);
  return emit(build(map, E, rules.shapes), E, rules);
}

/** Does the map need the shape switch (task SH2; docs/SHAPES.md section 12)? True when an object has any part other than
 *  an axis box: a turned box (by its own yaw or the object's), a convex part or an exact mesh. A run (src/sim/run.ts) and
 *  the page (src/main.ts) refuse such a map with rules.world.shapes off; the generator builds every map either way */
export function needsShapes(map: AuthoredMap): boolean {
  return (map.ir.objects ?? []).some((o) => {
    let parts;
    try { parts = partsOf(o); } catch { return true; }
    return parts.some((p) => p.form !== 'box' || !!p.yaw || o.yaw !== 0);
  });
}

const cache = new WeakMap<Rules['gen'], Map<string, Emitted>>();
/** generateAuthored, cached per map id and rules.gen (a map is static after validation: Q3 scope notes) */
export function authoredModel(map: AuthoredMap, rules: Rules): Emitted {
  let m = cache.get(rules.gen);
  if (!m) cache.set(rules.gen, (m = new Map()));
  let e = m.get(map.id);
  if (!e) { e = generateAuthored(map, rules); m.set(map.id, e); }
  return e;
}
