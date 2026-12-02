// SPIKE G0b: a debugging probe: is there navmesh on the yard pool's bed, under its level (−0.30 m)?
import '../../tests/setup/physics';
import '../../tests/setup/nav';
import { worldOf } from '../../src/sim/worldquery';
import { disposeRun } from '../../src/sim/run';
import { meshRun } from '../lib/meshwalk';
const ctx = meshRun('shapeyard', 'pichu');
try {
  const N = ctx.nav!.navFor(worldOf(ctx)), P = new Float64Array(3);
  for (const [x, z] of [[-28, 22], [-26, 20], [-30, 24], [-24, 18]]) {
    const out: string[] = [];
    for (let g = 0; g < 3; g++) { const p = N.locate(g, x, -1.0, z, 0.6, P); out.push(p >= 0 ? `poly at y ${P[1].toFixed(2)}` : 'none'); }
    console.log(`(${x}, ${z}) narrow/large/xl: ${out.join(' | ')}`);
  }
} finally { disposeRun(ctx); }
