// Task JL (docs/tasks/JL.md; ROADMAP D45): jumps at the shape test ground's faces with the validation set's heroes
// (docs/SHAPES.md section 11), on the real run (both 3D flags, the shape switch on). For each face, run-up jumps from a
// range of distances with the wish held at it: whether the body ended higher than it started, the feet's highest point
// in the air before that, and the lift (where it ended less that highest point: a body that ends on a top its feet
// never reached was lifted by that much), with the ledge catches the controller counted.
//
//   npx tsx scripts/jlground.ts [--rise <m>] [--map shapeground|range]
import '../tests/setup/physics';
import '../tests/setup/nav';
import { createRun, disposeRun, step } from '../src/sim/run';
import { RANGE } from '../src/mods';
import { NO_INPUT } from '../src/sim/types';
import { SHAPEGROUND_TARGETS } from '../src/rules/targets';
import { defaultRules } from '../src/rules/defaults';
import { bodyOf } from '../src/rules/sizing';
import { SPECIES_BY_ID } from '../src/rules/species';

const arg = (k: string, d: string) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : d; };
const RISE = Number(arg('--rise', String(defaultRules.locomotion.ledge.rise)));
const MAP = arg('--map', 'shapeground');
const ONLY = arg('--face', '');
const HEROES = (arg('--species', 'pichu,totodile,croconaw,tauros,feraligatr')).split(',');

/** a point on a face, the heading at it (unit, world x z) and what it is */
interface Face { id: string; kind: string; x: number; z: number; hx: number; hz: number; floor: number }
const FACES: Record<string, Face[]> = {
  shapeground: [
    { id: 'boulder-from-step', kind: 'rock (hull, 2.2 m) from its 0.45 m step', x: -6.25, z: -12, hx: -1, hz: 0, floor: 0.45 },
    { id: 'boulder-north', kind: 'rock (hull, 2.2 m)', x: -8, z: -10.5, hx: 0, hz: -1, floor: 0 },
    { id: 'boulder-west', kind: 'rock (hull, 2.2 m)', x: -9.75, z: -12, hx: 1, hz: 0, floor: 0 },
    { id: 'cover-boulder', kind: 'rock (hull, turned, 1.45 m)', x: -13, z: -6, hx: -1, hz: 0, floor: 0 },
    { id: 'ledge-80', kind: 'ledge (slab hull, 0.85 m)', x: -1.8, z: -3, hx: -1, hz: 0, floor: 0 },
    { id: 'terrace-1', kind: 'terrace (generated, 1.2 m)', x: -7, z: 10, hx: -1, hz: 0, floor: 0 },
    { id: 'west-terrace', kind: 'wall (box, 2.0 m)', x: 13, z: 6.5, hx: 0, hz: 1, floor: 0 },
    { id: 'east-terrace', kind: 'wall (box, 2.0 m)', x: 19, z: 0, hx: 1, hz: 0, floor: 0 },
    { id: 'bridge-side', kind: 'platform (root bridge deck, 1.4-2.0 m)', x: 17.5, z: 7, hx: 0, hz: 1, floor: 0 },
    { id: 'arch-leg', kind: 'root (hull leg, 3.7 m)', x: 10, z: -9.25, hx: 0, hz: -1, floor: 0 },
  ],
  range: [
    { id: 'rock-1-west', kind: 'rock (box, 1.45 m)', x: -6.5, z: -3.5, hx: 1, hz: 0, floor: 0 },
  ],
};

const over = MAP === 'shapeground' ? { physics: { engine: 'rapier' }, nav: { engine: 'navmesh' }, world: { source: 'mesh', map: 'shapeground', shapes: true } }
  : { physics: { engine: 'rapier' }, nav: { engine: 'navmesh' }, world: { source: 'mesh', map: 'range' } };
console.log(`map ${MAP}, ledge rise ${RISE} m`);
console.log('face                 hero         runs  higher  caught  maxLift  (lift = end height - feet\'s highest point in the air)');
let worst = 0;
const RUNS: Record<string, unknown>[] = [];
for (const f of FACES[MAP].filter((k) => !ONLY || k.id === ONLY)) {
  for (const sp of HEROES) {
    const ctx = createRun({ mode: RANGE, seed: 1, species: sp, ...(MAP === 'shapeground' ? { targets: SHAPEGROUND_TARGETS } : {}), ruleOverrides: { ...over, locomotion: { ledge: { rise: RISE } } } as never });
    let runs = 0, higher = 0, caught = 0, maxLift = 0, at = '';
    try {
      const P = ctx.player, stats = () => ctx.world.physics?.worldFor(ctx.world).characterStats?.catches ?? 0;
      const foot = bodyOf(SPECIES_BY_ID[sp]).body;
      for (let d = foot + 0.05; d <= 4.0 + 1e-9; d += 0.05) {
        P.x = P.px = f.x - f.hx * d; P.z = P.pz = f.z - f.hz * d; P.y = P.py = f.floor + 0.05; P.vx = P.vy = P.vz = 0; P.grounded = false;
        for (let s = 0; s < 30; s++) step(ctx, NO_INPUT);
        if (!P.grounded || Math.abs(P.y - f.floor) > 0.05) continue; // no clear start here
        runs++;
        const y0 = P.y, c0 = stats();
        let maxFeet = y0, airborne = false, landed = false;
        for (let s = 0; s < 120; s++) {
          step(ctx, { ...NO_INPUT, mx: f.hx, mz: f.hz, ...(s === 0 ? { jump: true, jumpPressed: true } : s < 12 ? { jump: true } : {}) });
          if (!P.grounded) { airborne = true; maxFeet = Math.max(maxFeet, P.y); }
          else if (airborne) { landed = true; break; }
        }
        if (!landed) continue;
        const c = stats() > c0;
        // after landing, keep pushing: the roll from a caught edge carries the body up over the next ticks, until its axis
        // crosses the edge (within its footprint of where it landed); past that it walks on, which is not the jump's
        const lx = P.x, lz = P.z, reach = bodyOf(SPECIES_BY_ID[sp]).body + 0.1;
        let endY = P.y;
        for (let s = 0; s < 40 && P.grounded && Math.hypot(P.x - lx, P.z - lz) <= reach; s++) { endY = Math.max(endY, P.y); step(ctx, { ...NO_INPUT, mx: f.hx, mz: f.hz }); }
        if (Math.hypot(P.x - lx, P.z - lz) <= reach) endY = Math.max(endY, P.y);
        if (c) caught++;
        RUNS.push({ face: f.id, sp, d: +d.toFixed(2), higher: endY > y0 + 0.3, caught: c, maxFeet: +maxFeet.toFixed(3), endY: +endY.toFixed(3) });
        if (endY > y0 + 0.3) {
          higher++;
          const lift = endY - maxFeet;
          if (lift > maxLift) { maxLift = lift; at = `d ${d.toFixed(2)}`; }
        }
      }
    } finally { disposeRun(ctx); }
    worst = Math.max(worst, maxLift);
    console.log(`${f.id.padEnd(20)} ${sp.padEnd(12)} ${String(runs).padStart(4)}  ${String(higher).padStart(6)}  ${String(caught).padStart(6)}  ${maxLift.toFixed(3)}  ${at}`);
  }
}
console.log(`\nworst lift ${worst.toFixed(3)} m`);
const J = arg('--json', '');
if (J) (await import('node:fs')).writeFileSync(J, JSON.stringify({ rise: RISE, runs: RUNS }, null, 1));
