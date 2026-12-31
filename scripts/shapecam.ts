// The camera under the shape test ground's ceilings (task SH3 scope 6; docs/SHAPES.md 6.4; D31 answer 5). A report,
// never a gate: only the owner's walk judges the camera.
//   clearance  G0b's probe (scripts/g0b/camyard.ts on spike/g0b-shapes): the game's lens probe (render/rigworld.ts) at
//              sample points in each enclosed place, 8 headings, the lens at the eye and the arm straight back; per place
//              and body, the share of poses where the follow distance (lib/restcamera.ts followBack) fits, where the
//              far bound fits, the shortest free arm and the lens's clearance under what is overhead. A body that does not
//              fit at a point (its capsule overlaps) is skipped there; "does not fit" when it fits at none.
//   pull-in    the game's rig (render/rig3d.ts) riding a walk into and out of each place (scripts/lib/tightcases.ts
//              shapeCases), per species: the lens's least distance to the eye, frames under 0.5 m, frames the player's
//              own Pokémon is faded over half, frames behind a solid (the lens hidden from the eye, or inside a solid),
//              frames roofed (a surface over the lens: camtight's "under", which here is the place's own ceiling, not
//              the ground), the largest move of the lens in one frame and the frames over 0.5 m
// usage: npx tsx scripts/shapecam.ts [--species id[,id…]]
import '../tests/setup/physics';
import '../tests/setup/nav';
import { rigWorldFor } from '../src/render/rigworld';
import { cameraDistance } from '../src/rules/framing';
import { worldOf } from '../src/sim/worldquery';
import { disposeRun } from '../src/sim/run';
import { meshRun } from './lib/meshwalk';
import { followBack } from './lib/restcamera';
import { measure, shapeCases, summarise } from './lib/tightcases';
import type { MeshWorld } from '../src/sim/meshworld';

const argv = process.argv.slice(2), si = argv.indexOf('--species');
const species = (si >= 0 ? argv[si + 1] : 'tynamo,charmander,croconaw,tauros,hariyama').split(',');

// ---- clearance (G0b's bodies: name, height, footprint radius, eye fraction)
const BODIES: [string, number, number, number][] = [
  ['tiny (eye 0.33)', 0.552, 0.3, 0.6], ['small', 0.9, 0.4, 0.8], ['medium', 1.2, 0.46, 0.8], ['large', 1.7, 0.66, 0.8], ['xl', 2.4, 0.88, 0.8], ['giant', 3.57, 0.88, 0.9],
];
/** a place, its sample points and the height its floor is found from (the support is read below it) */
const PLACES: [string, [number, number][], number][] = [
  ['tunnel (inside, 1.45 m clear)', [[6, -16], [8, -16], [10, -16], [7, -15.8], [9, -16.2]], 1.0],
  ['root arch (under, 3.70 m clear)', [[12, -10], [13, -10], [14.5, -10], [13, -9.5], [13, -10.5]], 1.0],
  ['root bridge (under, 1.40 m clear)', [[17.5, 7.6], [17.5, 8], [17.5, 8.4], [17, 8], [18, 8]], 1.0],
  ['root bridge (on its top, 2.0 m)', [[17, 8], [17.5, 8], [18, 8]], 3.0],
  ['the crest (on its top, 4.30 m)', [[11, -10], [13, -10], [15, -10]], 6.0],
  ['open field (reference)', [[5, 0], [8, 3], [3, -5]], 0.5],
];
const ctx = meshRun('shapeground', 'croconaw');
try {
  const W = worldOf(ctx), Ph = ctx.physics!.worldFor(W), model = (ctx.world as unknown as MeshWorld).model, probe = rigWorldFor(ctx, model), P = ctx.physics!;
  console.log('== clearance: place / body: follow fits %, far bound fits %, shortest free arm (m), lens clearance overhead (min, m), samples');
  for (const [place, pts, ref] of PLACES) {
    for (const [name, h, foot, f] of BODIES) {
      const eye = h * f, far = cameraDistance(h), follow = followBack(h);
      let n = 0, fitF = 0, fitFar = 0, shortest = Infinity, over = Infinity;
      for (const [x, z] of pts) {
        const y0 = Ph.bodySupportBelow(x, ref, z);
        if (!P.bodyClear(ctx.world, x, y0, z, foot, h, 2e-3)) continue;
        over = Math.min(over, probe.ray(x, y0 + 0.05, z, 0, 1, 0, 20) - eye - 0.05);
        for (let k = 0; k < 8; k++) {
          const a = (k / 8) * 2 * Math.PI, dx = Math.sin(a), dz = Math.cos(a), free = probe.free(x, y0 + eye, z, -dx, 0, -dz, far);
          n++; if (free >= follow - 1e-6) fitF++; if (free >= far - 1e-6) fitFar++; shortest = Math.min(shortest, free);
        }
      }
      if (!n) { console.log(`  ${place.padEnd(36)} ${name.padEnd(16)} does not fit`); continue; }
      console.log(`  ${place.padEnd(36)} ${name.padEnd(16)} follow ${follow.toFixed(2)} m fits ${(100 * fitF / n).toFixed(0).padStart(3)} %   far ${far.toFixed(2)} m fits ${(100 * fitFar / n).toFixed(0).padStart(3)} %   shortest ${shortest.toFixed(2)} m   overhead ${over > 19 ? 'sky' : over.toFixed(2) + ' m'}   (${n})`);
    }
  }
} finally { disposeRun(ctx); }

// ---- pull-in
const f2 = (v: number) => v.toFixed(2).padStart(6), n6 = (v: number) => String(v).padStart(6);
console.log(`\n== pull-in\n${'case'.padEnd(13)} ${'species'.padEnd(10)}  ticks minDist   <0.5 fade>0.5 behind roofed maxJump jumps>0.5`);
for (const c of shapeCases()) {
  for (const sp of species) {
    const rows = measure(c, sp), s = summarise(rows);
    console.log(`${c.id.padEnd(13)} ${sp.padEnd(10)} ${n6(rows.length)} ${f2(s.minDist)} ${n6(s.near)}   ${n6(s.faded)} ${n6(s.behind)} ${n6(s.under)}  ${f2(s.maxJump)}    ${n6(s.jumps)}`);
  }
}
