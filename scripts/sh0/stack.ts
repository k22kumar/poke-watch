// SPIKE SH0 (docs/tasks/SH0.md scope 1, 4): the stack yard. Navigation on two layers over one ground point (an arch as one
// closed non-convex mesh, and as three convex parts), the inside rule for both and for turned boxes, routes to the top
// and underneath for every width group; the controller standing on a turned box and stopped by a taller one.
// Measurements, not gates. usage: npx tsx scripts/sh0/stack.ts
import '../../tests/setup/physics';
import '../../tests/setup/nav';
import { defaultRules } from '../../src/rules/defaults';
import { generateAuthored } from '../../src/world/gen';
import { STACK_YARD } from '../../src/rules/maps/shapeyard';
import { NavWorld } from '../../src/nav/world';
import { PhysicsWorld } from '../../src/physics/world';
import { NONE } from '../../src/nav/graph';
import type { CharacterMove } from '../../src/physics/controller';

const M = generateAuthored(STACK_YARD, defaultRules).model;
const t0 = performance.now(), N = NavWorld.build(M, defaultRules), tn = performance.now() - t0;
console.log(`stack yard: ${M.colliders.length} colliders, navmesh (3 groups) ${tn.toFixed(0)} ms`);
const out = new Float64Array(3);
const probes: [string, number, number, number, boolean][] = [
  ['mesh arch: under (floor)', -6, 0, 0, true], ['mesh arch: top', -6, 3.6, 0, true], ['mesh arch: inside the left leg (floor)', -9.25, 0, 0, false],
  ['mesh arch: inside the lintel (y 3.2)', -6, 3.2, 0, false], ['mesh arch: top over the left leg', -9.25, 3.6, 0, true],
  ['parts arch: under (floor)', -6, 0, 12, true], ['parts arch: top', -6, 3.6, 12, true], ['parts arch: inside the left leg (floor)', -9.25, 0, 12, false],
  ['turned step 0.45 m: top', 10, 0.45, 0, true], ['turned step: the floor inside it', 10, 0, 0, false],
  ['turned wall 1.2 m: the floor inside it', 10.5, 0, 9, false],
];
for (const [name, x, y, z, want] of probes) {
  const r = N.names.map((g, gi) => { const p = N.locate(gi, x, y, z, 0.05, out); return `${g} ${p === NONE ? '—' : `poly at y ${out[1].toFixed(2)}`}`; });
  console.log(`  ${name.padEnd(40)} want ${want ? 'walkable' : 'none    '}  ${r.join(', ')}`);
}
console.log('routes from the spawn (12, 0, -12), route length (m) per group:');
for (const [name, x, y, z] of [['mesh arch: under', -6, 0, 0], ['mesh arch: top', -6, 3.6, 0], ['parts arch: under', -6, 0, 12], ['parts arch: top', -6, 3.6, 12], ['turned step: top', 10, 0.45, 0]] as [string, number, number, number][]) {
  const r = N.names.map((g, gi) => { const F = N.field(gi, name, x, y, z, 0.3); return `${g} ${N.distance(gi, F, 12, 0, -12, 0.5).toFixed(1)}`; });
  console.log(`  ${name.padEnd(22)} ${r.join(', ')}`);
}
N.dispose();

// the controller on turned boxes
const P = PhysicsWorld.build(M), C = defaultRules.physics.controller;
const walk = (x: number, z: number, dx: number, dz: number, r: number, h: number, ticks: number) => {
  const io = { x, y: 0, z, dx: 0, dy: 0, dz: 0, r, h, stepUp: 0.6, supported: true, onGround: true, ceiling: false, stepped: false } as unknown as CharacterMove;
  let vy = 0;
  for (let k = 0; k < ticks; k++) { io.dx = dx / 60; io.dz = dz / 60; vy = io.onGround ? 0 : vy - 30 / 60; io.dy = vy / 60; io.supported = io.onGround; P.moveCharacter(io, C); }
  return io;
};
for (const [name, r, h] of [['tiny', 0.3, 0.6], ['medium', 0.46, 1.2], ['xl', 0.88, 2.4]] as [string, number, number][]) {
  const a = walk(7, 0, 2, 0, r, h, 90), b = walk(13.5, 9, -2, 0, r, h, 120), c = walk(7, -5, 2, 0, r, h, 90);
  console.log(`  ${name.padEnd(7)} onto the turned 0.45 m step: ends x ${a.x.toFixed(3)}, feet y ${a.y.toFixed(6)}   onto the axis 0.45 m step: ends x ${c.x.toFixed(3)}, feet y ${c.y.toFixed(6)}   into the turned 1.2 m box: stopped at x ${b.x.toFixed(3)}, y ${b.y.toFixed(3)}`);
}
P.dispose();
