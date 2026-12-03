// SPIKE G0b (docs/tasks/G0b.md scope 6, "The camera"): the game's lens probe (render/rigworld.ts, Node-safe) in the yard's
// arch, tunnel, den, under the leaning rock, in the cluster's gaps and in the hollow, per size class. A body stands at
// each sample point (on its floor there) in 8 headings with the lens at its eye (CL-Q4, CL-Q5) and the arm straight back;
// printed per place and body: how often the follow distance (60 % of the far bound, FRAMING.law) fits, how often the
// far bound fits, the shortest free arm, and the lens's clearance under what is overhead (deck clearance 0.45 m).
// A body that does not fit at a point (its capsule overlaps) is skipped there. Note: the lens passes props only when
// they are boxes (rigworld.ts PropIndex); the yard's rocks are role `rock`, which the lens never passes, as today.
// usage: npx tsx scripts/g0b/camyard.ts
import '../../tests/setup/physics';
import '../../tests/setup/nav';
import { rigWorldFor } from '../../src/render/rigworld';
import { cameraDistance, FRAMING } from '../../src/rules/framing';
import { worldOf } from '../../src/sim/worldquery';
import { disposeRun } from '../../src/sim/run';
import { meshRun } from '../lib/meshwalk';
import type { MeshWorld } from '../../src/sim/meshworld';

const ctx = meshRun('shapeyard', 'pichu');
const BODIES: [string, number, number, number][] = [ // name, height, footprint radius, eye fraction (a typical shape)
  ['tiny (Tynamo-like eye 0.33)', 0.552, 0.3, 0.6], ['small', 0.9, 0.4, 0.8], ['medium', 1.2, 0.46, 0.8], ['large', 1.7, 0.66, 0.8], ['xl', 2.4, 0.88, 0.8], ['giant', 3.57, 0.88, 0.9],
];
/** a place, its sample points and the height its floor lies under (the support is read below it) */
const PLACES: [string, [number, number][], number][] = [
  ['arch (under)', [[19, -20], [18.5, -19.5], [19.5, -20.5]], 1.0],
  ['tunnel (inside)', [[22.4, -4], [22.7, -1], [23.0, 2], [23.3, 4]], 1.0],
  ['den (inside)', [[-4, -10], [-4, -11.5], [-4.5, -12.5]], 0.5],
  ['leaning rock (under the lean)', [[-20.6, -20], [-20.4, -19], [-20.5, -21]], 0.5],
  ['cluster (in the gaps)', [[-8.3, -24], [-5.2, -24], [-2.1, -24], [1.2, -24], [4.9, -24]], 0.5],
  ['hollow (bottom)', [[-30, 0], [-29, 1], [-31, -1]], -0.5],
  ['open field (reference)', [[0, 6], [10, 0], [-10, 6]], 0.5],
];
try {
  const W = worldOf(ctx), Ph = ctx.physics!.worldFor(W), model = (ctx.world as unknown as MeshWorld).model, probe = rigWorldFor(ctx, model), P = ctx.physics!;
  console.log('place / body: follow fits %, far bound fits %, shortest free arm (m), lens clearance overhead (min, m), samples');
  for (const [place, pts, ref] of PLACES) {
    for (const [name, h, foot, f] of BODIES) {
      const eye = h * f, far = cameraDistance(h), follow = far * FRAMING.law.share;
      let n = 0, fitF = 0, fitFar = 0, shortest = Infinity, over = Infinity;
      for (const [x, z] of pts) {
        const y0 = Ph.bodySupportBelow(x, ref, z);
        if (!P.bodyClear(ctx.world, x, y0, z, foot, h, 2e-3)) continue;
        const up = probe.ray(x, y0 + 0.05, z, 0, 1, 0, 20) - eye - 0.05;
        over = Math.min(over, up);
        for (let k = 0; k < 8; k++) {
          const a = (k / 8) * 2 * Math.PI, dx = Math.sin(a), dz = Math.cos(a);
          const free = probe.free(x, y0 + eye, z, -dx, 0, -dz, far);
          n++; if (free >= follow - 1e-6) fitF++; if (free >= far - 1e-6) fitFar++; shortest = Math.min(shortest, free);
        }
      }
      if (!n) { console.log(`  ${place.padEnd(32)} ${name.padEnd(28)} does not fit`); continue; }
      console.log(`  ${place.padEnd(32)} ${name.padEnd(28)} follow ${follow.toFixed(2)} m fits ${(100 * fitF / n).toFixed(0).padStart(3)} %   far ${far.toFixed(2)} m fits ${(100 * fitFar / n).toFixed(0).padStart(3)} %   shortest ${shortest.toFixed(2)} m   overhead ${over > 19 ? 'sky' : over.toFixed(2) + ' m'}   (${n})`);
    }
  }
} finally { disposeRun(ctx); }
