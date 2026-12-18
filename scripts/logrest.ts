// Task TW1 item 4 (docs/tasks/TW1.md): big Pokémon on small objects. Each hero of the validation set is put on the
// change yard's root segment ("the log": a six-sided chain 0.9 m high, src/rules/maps/shapeground.ts `yard-root`) at
// offsets across it, and settles. Printed per offset: whether it stays on the log, where its feet rest against the
// log's own surface under its axis (a body resting on its round bottom over the log's rounded side stands below the
// log's highest point and above the surface under its axis), and how far its drawn card reaches past its capsule
// (scripts/lib/silhouette.ts, the outline the camera frames, at the drawn scale).
//   npx tsx scripts/logrest.ts [--species a,b]
import '../tests/setup/physics';
import '../tests/setup/nav';
import { createRun, disposeRun, step } from '../src/sim/run';
import { RANGE } from '../src/mods';
import { NO_INPUT } from '../src/sim/types';
import { SHAPEGROUND_TARGETS } from '../src/rules/targets';
import { bodyOf, partnerFootprint } from '../src/rules/sizing';
import { SPECIES_BY_ID } from '../src/rules/species';
import { spriteOutline } from './lib/silhouette';

const arg = (k: string, d: string) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : d; };
const HEROES = arg('--species', 'pichu,totodile,croconaw,tauros,feraligatr').split(',');
const LX = 5.5, LZ = 16.5;

for (const sp of HEROES) {
  const ctx = createRun({ mode: RANGE, seed: 1, species: sp, targets: SHAPEGROUND_TARGETS, ruleOverrides: { world: { map: 'shapeground', shapes: true } } as never });
  try {
    const P = ctx.player, PW = ctx.world.physics!.worldFor(ctx.world);
    const foot = partnerFootprint(SPECIES_BY_ID[sp], ctx.rules), o = spriteOutline(sp)?.outline;
    const half = o ? Math.max(o.left, o.right) : NaN;
    const highest = PW.supportBelow(LX, 5, LZ, 10);
    console.log(`\n${sp} (${bodyOf(SPECIES_BY_ID[sp]).className}): footprint ${foot.toFixed(2)} m, card half-width ${half.toFixed(2)} m (overhang past the capsule ${(half - foot).toFixed(2)} m), the log's top ${highest.toFixed(3)} m`);
    console.log('  offset  stays  feet    surface-under-axis  feet-surface');
    for (let dz = 0; dz <= 0.8 + 1e-9; dz += 0.1) {
      P.x = P.px = LX; P.z = P.pz = LZ + dz; P.y = P.py = highest + 0.2; P.vx = P.vy = P.vz = 0; P.kx = P.kz = 0; P.grounded = false;
      for (let k = 0; k < 60; k++) step(ctx, NO_INPUT);
      const under = PW.supportBelow(P.x, P.y + 0.25, P.z, 3);
      const stays = P.grounded && P.y > 0.05;
      console.log(`  ${dz.toFixed(1)}     ${stays ? 'yes' : 'no '}    ${P.y.toFixed(3)}  ${under.toFixed(3)}              ${(P.y - under).toFixed(3)}${stays ? `   (axis ${(P.z - LZ).toFixed(2)} m off the log's middle)` : ''}`);
    }
  } finally { disposeRun(ctx); }
}
