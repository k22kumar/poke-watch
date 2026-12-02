// SPIKE G0b: a debugging probe (floor reads and body fit at given points of the yard)
import '../../tests/setup/physics';
import '../../tests/setup/nav';
import { worldOf, GROUND } from '../../src/sim/worldquery';
import { disposeRun } from '../../src/sim/run';
import { meshRun } from '../lib/meshwalk';
const ctx = meshRun('shapeyard', 'pichu');
try {
  const W = worldOf(ctx), P = ctx.physics!;
  for (const [x, z] of [[-4, -10], [-4, -11.5], [-30, 0], [-29, 1], [10, 0]]) {
    const a = W.surfaceAt(x, 0.6, z), g = W.surfaceAt(x, GROUND, z);
    console.log(x, z, 'surfaceAt(0.6)', a, 'GROUND', g, 'clear tiny', P.bodyClear(ctx.world, x, a, z, 0.3, 0.552, 2e-3), 'medium', P.bodyClear(ctx.world, x, a, z, 0.46, 1.2, 2e-3));
  }
} finally { disposeRun(ctx); }
