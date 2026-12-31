// The camera probe per size class in a 3.70 m space (docs/WORLDGEN3D.md Q7(b), hosted on the range's camera room:
// Q22a; task G1a): a Large body, an Extra Large body and a giant at the cap stand on a grid of points in the room, in four
// headings, with the lens at the eye and the arm straight back at the
// follow distance and at the far bound (rules/framing.ts cameraDistance, CL-Q8). The game's rig probe (render/rigworld.ts, Node-safe) says how
// far the lens may go and keep its clearance; printed per body: how often the whole arm fits, the shortest free arm,
// and the lens's clearance under the ceiling. A measurement, not a gate (Q7b: "records the measured lens clearance").
// usage: npx tsx scripts/camprobe.ts
import '../tests/setup/physics';
import '../tests/setup/nav';
import { rigWorldFor } from '../src/render/rigworld';
import { cameraDistance, FRAMING, tallestBody } from '../src/rules/framing';
import { maxEyeFraction } from '../src/rules/anatomy';
import { defaultRules } from '../src/rules/defaults';
import { worldOf } from '../src/sim/worldquery';
import { disposeRun } from '../src/sim/run';
import { meshRun } from './lib/meshwalk';
import { followBack } from './lib/restcamera';
import type { MeshWorld } from '../src/sim/meshworld';

const ctx = meshRun('range', 'pichu');
try {
  const W = worldOf(ctx), model = (ctx.world as unknown as MeshWorld).model, probe = rigWorldFor(ctx, model);
  const room = model.spaces.find((s) => s.id === 'camera-room')!, xs = room.footprint.map((p) => p[0]), zs = room.footprint.map((p) => p[1]);
  const x0 = Math.min(...xs), x1 = Math.max(...xs), z0 = Math.min(...zs), z1 = Math.max(...zs), ceil = room.ceiling!;
  const S = defaultRules.size, xl = S.classes[S.classes.length - 1], f = maxEyeFraction(defaultRules);
  const bodies: [string, number, number][] = [
    ['Large (tallest, 1.84 m)', S.classes[3].height * (1 + S.tilt), S.classes[3].body],
    ['Extra Large class (2.40 m)', xl.height, xl.body],
    ['giant at the cap (3.57 m)', tallestBody(defaultRules), xl.body],
  ];
  console.log(`camera-room ${(x1 - x0).toFixed(2)} × ${(z1 - z0).toFixed(2)} m, ceiling ${ceil.toFixed(2)} m; the eye at ${f} of the height (the largest eye fraction)`);
  for (const [name, h, foot] of bodies) {
    const eye = h * f, far = cameraDistance(h), follow = followBack(h);
    let samples = 0, fitFollow = 0, fitFar = 0, shortest = Infinity;
    for (let x = x0 + foot + 0.5; x <= x1 - foot - 0.5; x += 1) for (let z = z0 + foot + 0.5; z <= z1 - foot - 0.5; z += 1) for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const y = W.surfaceAt(x, 0, z) + eye, free = probe.free(x, y, z, -dx, 0, -dz, far);
      samples++; if (free >= follow - 1e-6) fitFollow++; if (free >= far - 1e-6) fitFar++; shortest = Math.min(shortest, free);
    }
    const clearUnder = ceil - eye;
    console.log(`${name.padEnd(28)} eye ${eye.toFixed(2)} m, under the ceiling ${clearUnder.toFixed(2)} m (deck clearance ${FRAMING.deckClearance} m: ${clearUnder >= FRAMING.deckClearance - 1e-9 ? 'kept' : 'short'}); follow ${follow.toFixed(2)} m fits ${(100 * fitFollow / samples).toFixed(1)} %, far bound ${far.toFixed(2)} m fits ${(100 * fitFar / samples).toFixed(1)} % of ${samples} poses; shortest free arm ${shortest.toFixed(2)} m`);
  }
} finally { disposeRun(ctx); }
