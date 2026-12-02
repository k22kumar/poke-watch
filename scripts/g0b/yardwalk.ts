// SPIKE G0b (docs/tasks/G0b.md scope 6, "Movement" and "Enemy clipping"): bodies on irregular shapes, on the 3D stack.
//   routes   the trainer of every size class walks its navmesh route from the spawn to each yard piece (scripts/lib/
//            meshwalk.ts driveTrainer: arrival, stuck, capsule overlap ticks)
//   lines    the trainer of every size class walks straight lines across the pieces (through the cluster's gaps, the
//            arch, the tunnel, into the den, under the leaning rock, into the hollow and the pool, over a rock), and each
//            tick is read: upward kicks (the feet rise more than 0.10 m in one grounded tick that is not a step onto a
//            higher support), jitter (the grounded feet's vertical step changes sign with both steps over 2 cm), snags
//            (12 or more ticks in a row moving under a fifth of the wished speed while the line is not finished)
//   slopes   each size class walks straight up each wedge of the slope ladder (25°, 38°, 45°, 55°): the height reached,
//            and whether each width group's navmesh has a polygon on the wedge's upper half
//   pursuit  an enemy of each width group pursues the player standing at each yard piece; its clipping depth on every
//            grounded tick (F120's 0.06 m), on the yard and at 8 points of the rockfield
// usage: npx tsx scripts/g0b/yardwalk.ts [routes|lines|slopes|pursuit]… [--json <file>]
import '../../tests/setup/physics';
import '../../tests/setup/nav';
import { writeFileSync } from 'node:fs';
import { authoredModel } from '../../src/world/gen';
import { defaultRules } from '../../src/rules/defaults';
import { SHAPE_YARD, ROCKFIELD } from '../../src/rules/maps/shapeyard';
import { TRAINERS, WALKERS, driveTrainer, meshRun, pursue } from '../lib/meshwalk';
import { disposeRun, step } from '../../src/sim/run';
import { NO_INPUT } from '../../src/sim/types';
import { worldOf } from '../../src/sim/worldquery';
import type { Vec3 } from '../../src/world/model';

const argv = process.argv.slice(2);
const jsonOut = argv.includes('--json') ? argv.splice(argv.indexOf('--json'), 2)[1] : null;
const parts = argv.length ? argv : ['routes', 'lines', 'slopes', 'pursuit'];
const out: Record<string, unknown> = {};
const M = authoredModel(SHAPE_YARD, defaultRules).model;
const yard = M.markers.filter((m) => m.kind === 'anchor' && m.name?.startsWith('yard-'));
const at = (name: string) => M.markers.find((m) => m.name === name)!.position as Vec3;

if (parts.includes('routes')) {
  const rows: unknown[] = [];
  console.log('== routes from the spawn to each yard piece');
  for (const m of yard) for (const [cls, sp, g] of TRAINERS) {
    const w = driveTrainer('shapeyard', sp, g, m.position as Vec3);
    console.log(`  ${(m.name! + '/' + cls).padEnd(26)} ${w.arrived ? `arrived ${w.t.toFixed(1)} s` : `NOT (${w.note})`}${w.clipTicks ? `, overlap on ${w.clipTicks} ticks` : ''}`);
    rows.push({ to: m.name, cls, ...w });
  }
  out.routes = rows;
}

/** the cluster's gaps as built: between neighbouring rocks, the narrowest plan distance between their cross-sections
 *  at 0.30 m and 1.00 m high, and the midpoint there (the lines run through it along z) */
function clusterGaps(): [string, number, number, number, number][] {
  const rocks = M.colliders.filter((q) => q.shape === 'hull' && q.positions.length && q.role === 'rock').map((q) => q.positions)
    .filter((P) => { let z = 0; for (let i = 2; i < P.length; i += 3) z += P[i]; z /= P.length / 3; return z < -22 && z > -26; })
    .sort((a, b) => a[0] - b[0]);
  const sec = (P: Float32Array, y: number) => {
    const idx: number[] = []; // hull vertex sets: use the points' plan projection near height y
    const pts: [number, number][] = [];
    for (let i = 0; i < P.length; i += 3) if (Math.abs(P[i + 1] - y) < 0.6) pts.push([P[i], P[i + 2]]);
    void idx; return pts;
  };
  const out: [string, number, number, number, number][] = [];
  for (let k = 0; k + 1 < rocks.length; k++) {
    let best = Infinity, mx = 0, mz = 0;
    for (const y of [0.3, 1.0]) for (const a of sec(rocks[k], y)) for (const b of sec(rocks[k + 1], y)) {
      const d = Math.hypot(a[0] - b[0], a[1] - b[1]);
      if (d < best) { best = d; mx = (a[0] + b[0]) / 2; mz = (a[1] + b[1]) / 2; }
    }
    out.push([`cluster gap ${k + 1} (~${best.toFixed(2)} m)`, mx, mz + 6, mx, mz - 6]);
  }
  return out;
}

/** straight lines (x0, z0) → (x1, z1) */
const LINES: [string, number, number, number, number][] = [
  ...clusterGaps(),
  ['through the arch', 19, -14, 19, -27], ['along the tunnel', 23.6, 9, 22.1, -9], ['into the den', -4, -6, -4, -15],
  ['under the leaning rock', -18, -20, -24, -20], ['across the hollow', -38, 0, -22, 0], ['into the pool', -28, 34, -28, 22],
  ['over a cover block 0.70', 9, 20, 9, 10], ['along the cover row', 7, 13.4, 29, 13.4], ['diagonal through the cluster', -12, -19, 9, -28],
];
if (parts.includes('lines')) {
  const rows: unknown[] = [];
  console.log('== straight lines: upward kicks, jitter, snag episodes (ticks), end (m from the line end)');
  for (const [name, x0, z0, x1, z1] of LINES) for (const [cls, sp] of TRAINERS) {
    const ctx = meshRun('shapeyard', sp);
    try {
      const P = ctx.player, W = worldOf(ctx);
      P.x = P.px = x0; P.z = P.pz = z0; P.y = P.py = W.surfaceAt(x0, 30, z0); P.vx = P.vz = P.vy = 0;
      const L = Math.hypot(x1 - x0, z1 - z0), ux = (x1 - x0) / L, uz = (z1 - z0) / L;
      let kicks = 0, jitter = 0, snagEp = 0, slow = 0, lastDy = 0, maxY = -Infinity, ticks = 0;
      const speed: number[] = [];
      for (let k = 0; k < 600; k++) {
        P.iframes = 1; P.hp = P.maxHp;
        const ox = P.x, oy = P.y, oz = P.z, wasG = P.grounded;
        step(ctx, { ...NO_INPUT, mx: ux, mz: uz });
        ticks++;
        const dy = P.y - oy, moved = Math.hypot(P.x - ox, P.z - oz);
        maxY = Math.max(maxY, P.y);
        if (wasG && P.grounded) {
          if (dy > 0.1 && dy > ctx.rules.player.stepHeight + 0.01) kicks++;
          if (Math.abs(dy) > 0.02 && Math.abs(lastDy) > 0.02 && Math.sign(dy) !== Math.sign(lastDy)) jitter++;
        }
        lastDy = P.grounded ? dy : 0;
        speed.push(moved * 60);
        const along = (P.x - x0) * ux + (P.z - z0) * uz;
        if (along > L - 0.3) break;
        if (moved * 60 < 1.0) { slow++; if (slow === 12) snagEp++; } else slow = 0;
        if (slow > 120) break;
      }
      const along = (P.x - x0) * ux + (P.z - z0) * uz;
      const r = { line: name, cls, kicks, jitter, snags: snagEp, end: L - along, maxY, ticks };
      rows.push(r);
      console.log(`  ${(name + '/' + cls).padEnd(40)} kicks ${kicks}  jitter ${jitter}  snags ${snagEp}  left ${Math.max(0, L - along).toFixed(2)} m  top ${maxY.toFixed(2)} m`);
    } finally { disposeRun(ctx); }
  }
  out.lines = rows;
}

if (parts.includes('slopes')) {
  const rows: unknown[] = [];
  console.log('== the slope ladder: the height each class reaches walking straight up (of 1.50 m), and the navmesh on its upper half');
  for (const deg of [25, 38, 45, 55]) {
    const i = [25, 38, 45, 55].indexOf(deg), x = -18 + 3.5 * i + 1.25, run = 1.5 / Math.tan((deg * Math.PI) / 180);
    const ctx0 = meshRun('shapeyard', 'pichu');
    let navUp: string;
    try {
      const N = ctx0.nav!.navFor(worldOf(ctx0)), Pz = new Float64Array(3);
      navUp = [0, 1, 2].map((g) => { const p = N.locate(g, x, 1.2, -run * 0.25, 0.3, Pz); return p >= 0 && Math.abs(Pz[1] - 1.5 * 0.75) < 0.4 ? 'o' : '.'; }).join('');
    } finally { disposeRun(ctx0); }
    const reach: string[] = [];
    for (const [cls, sp] of TRAINERS) {
      const ctx = meshRun('shapeyard', sp);
      try {
        const P = ctx.player, W = worldOf(ctx), z0 = -run - 2;
        P.x = P.px = x; P.z = P.pz = z0; P.y = P.py = W.surfaceAt(x, 30, z0); P.vx = P.vz = P.vy = 0;
        let top = 0;
        for (let k = 0; k < 240; k++) { P.iframes = 1; step(ctx, { ...NO_INPUT, mx: 0, mz: 1 }); if (P.grounded) top = Math.max(top, P.y); }
        reach.push(`${cls} ${top.toFixed(2)}`);
        rows.push({ deg, cls, top, navUpper: navUp });
      } finally { disposeRun(ctx); }
    }
    console.log(`  ${deg}° (run ${run.toFixed(2)} m)  navmesh upper half (narrow large xl) ${navUp}  reached: ${reach.join(', ')}`);
  }
  out.slopes = rows;
}

if (parts.includes('pursuit')) {
  const rows: unknown[] = [];
  console.log('== pursuit: an enemy of each group to the player at each piece; clipping depth (F120: at most 0.06 m)');
  const rf = authoredModel(ROCKFIELD, defaultRules).model;
  const targets: [string, string, Vec3][] = [
    ...yard.map((m) => ['shapeyard', m.name!, m.position as Vec3] as [string, string, Vec3]),
    ...[[30, 0], [-30, 5], [0, 35], [5, -40], [40, 40], [-45, -35], [55, -10], [-20, 50]].map(([x, z], i) => ['rockfield', `rockfield-${i + 1}`, [x, 0, z] as Vec3] as [string, string, Vec3]),
  ];
  void rf;
  for (const [map, name, p] of targets) for (const [g, sp] of WALKERS) {
    const w = pursue(map, g, sp, p);
    console.log(`  ${(name + '/' + g).padEnd(28)} ${w.arrived ? `arrived ${w.t.toFixed(1)} s` : `NOT (${w.note})`}; clipped ${w.clipTicks} of ${w.ticks}, deepest ${w.deepest.toFixed(3)} m`);
    rows.push({ map, to: name, group: g, ...w });
  }
  out.pursuit = rows;
}

if (jsonOut) writeFileSync(jsonOut, JSON.stringify(out, null, 1));
void at;
