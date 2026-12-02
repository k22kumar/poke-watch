// SPIKE G0b (docs/tasks/G0b.md scope 6, "The two judges"): where the navmesh and the physics body disagree about a gap
// that is not on a rung. A field split by a 3.70 m wall with one gap of width w (0.60 to 2.20 m in 0.05 m steps), the
// gap's two faces built from convex parts and the whole gap turned by 0°, 20° or 45° about y:
//   slab    flat vertical faces (the rung case, but off the ladder and turned)
//   bulge   two rocks whose faces bulge into the gap: the gap is w at 0.80 m high, w + 0.60 m at the floor and w + 1.00 m
//           at 2.40 m (an uneven natural gap: narrowest at a body's middle)
// The navmesh judge: is each width group (narrow, large, xl) routed through, at plan offsets 0, 3 and 6 cm against the
// 0.1 m cells (all three must agree for "open"; "mixed" when they do not)? The physics judge: does the character
// controller carry each size class's capsule through, aimed at the gap's centre, in 240 ticks at 4 m/s?
// A disagreement: the group's navmesh is open and one of its classes cannot pass (an enemy would plan through a gap its
// body cannot take), or the navmesh is shut and a class of the group passes (a route its enemies cannot follow).
// usage: npx tsx scripts/g0b/judges.ts [--json <file>]
import '../../tests/setup/physics';
import '../../tests/setup/nav';
import { writeFileSync } from 'node:fs';
import { defaultRules } from '../../src/rules/defaults';
import { generateAuthored } from '../../src/world/gen';
import { NavWorld } from '../../src/nav/world';
import { PhysicsWorld } from '../../src/physics/world';
import { shifted } from '../lib/necks';
import type { AuthoredMap, IRShape } from '../../src/world/ir';
import type { CharacterMove } from '../../src/physics/controller';
import { SHAPE_YARD } from '../../src/rules/maps/shapeyard';

const argv = process.argv.slice(2);
const jsonOut = argv.includes('--json') ? argv[argv.indexOf('--json') + 1] : null;
const rules = { ...defaultRules, gen: { ...defaultRules.gen, keepAway: 0 } };
const c = (m: number) => Math.round(m * 20);
type P = [number, number, number];

/** the gap's parts in its own frame (x across, z along the passage), turned by th and put on the lattice */
function gapMap(w: number, th: number, kind: 'slab' | 'bulge'): { map: AuthoredMap; actual: number } {
  const cs = Math.cos(th), sn = Math.sin(th);
  const put = (x: number, y: number, z: number): P => [c(x * cs - z * sn), c(y), c(x * sn + z * cs)];
  const box = (x0: number, x1: number, z0: number, z1: number, y1: number) => [x0, x1].flatMap((x) => [z0, z1].flatMap((z) => [put(x, -0.05, z), put(x, y1, z)]));
  const parts: P[][] = [], h = w / 2;
  if (kind === 'slab') {
    parts.push(box(-24, -h, -0.6, 0.6, 3.7), box(h, 24, -0.6, 0.6, 3.7));
  } else {
    for (const s of [-1, 1]) {
      const prof: [number, number][] = [[h + 0.3, -0.05], [h, 0.8], [h + 0.5, 2.4], [h + 0.5, 3.7]];
      const pts: P[] = [];
      for (const z of [-1.5, 1.5]) { for (const [x, y] of prof) pts.push(put(s * x, y, z)); pts.push(put(s * (h + 3), -0.05, z), put(s * (h + 3), 3.7, z)); }
      parts.push(pts);
      parts.push(s < 0 ? box(-24, -h - 2.5, -0.6, 0.6, 3.7) : box(h + 2.5, 24, -0.6, 0.6, 3.7));
    }
  }
  // (the walls run past the plan's edge, where the map edge closes them: the gap is the only way through)
  // the gap as built: the plan distance between the two faces' nearest points at the narrowest height, from the lattice
  const narrowY = kind === 'slab' ? 0 : 0.8;
  const facing = (i: number) => parts[i].filter((p) => Math.abs(p[1] - c(narrowY)) <= 1 || (kind === 'slab' && p[1] === c(-0.05)));
  const L = facing(0), Rr = facing(kind === 'slab' ? 1 : 2);
  const across = (p: P) => (p[0] * cs + p[2] * sn) / 20;
  const actual = Math.min(...Rr.map(across)) - Math.max(...L.map(across));
  const shape: IRShape = { id: 'gap', space: 'field', kind: 'solid', role: 'rock', top: 'rock', parts };
  return {
    actual,
    map: {
      id: `gap-${kind}-${w}-${th}`, name: 'gap', physical: SHAPE_YARD.physical, style: 'meadow', liquids: {},
      ir: {
        plan: { x0: c(-14), z0: c(-14), x1: c(14), z1: c(14) },
        spaces: [{ id: 'field', role: 'combat', tags: [], rect: { x0: c(-14), z0: c(-14), x1: c(14), z1: c(14) }, floor: 0, ceiling: null, medium: 'air', surface: 'ground' }],
        portals: [], links: [], blocks: [], pieces: [], volumes: [], terrain: [], stations: [], shapes: [shape],
        markers: [{ kind: 'spawn', space: 'field', at: [0, c(-6)] }],
      },
    },
  };
}

const CLASSES: [string, number, number, number][] = [['tiny', 0.3, 0.6, 0], ['small', 0.4, 0.9, 0], ['medium', 0.46, 1.2, 0], ['large', 0.66, 1.7, 1], ['xl', 0.88, 2.4, 2]];
const GROUPS = ['narrow', 'large', 'xl'];

function physicsPass(P: PhysicsWorld, th: number, r: number, h: number): boolean {
  const C = defaultRules.physics.controller, dt = 1 / 60, dx = -Math.sin(th), dz = Math.cos(th);
  const x = -dx * 3, z = -dz * 3, y = P.bodySupportBelow(x, 10, z);
  const io: CharacterMove = { x, y, z, dx: 0, dy: 0, dz: 0, r, h, stepUp: 0.6, supported: true, onGround: true, ceiling: false, stepped: false };
  let vy = 0;
  for (let k = 0; k < 240; k++) {
    io.dx = 4 * dx * dt; io.dz = 4 * dz * dt; vy = io.onGround ? 0 : vy - 30 * dt; io.dy = vy * dt; io.supported = io.onGround;
    P.moveCharacter(io, C);
    if (io.x * dx + io.z * dz > 2.5) return true;
  }
  return false;
}

const rows: unknown[] = [];
let disagreements = 0;
for (const kind of ['slab', 'bulge'] as const) for (const deg of [0, 20, 45]) {
  console.log(`== ${kind}, turned ${deg}°   (navmesh: narrow large xl, o open . shut ~ mixed over offsets 0/3/6 cm; body: T S M L X, o passes)`);
  for (let w = 0.6; w <= 2.2001; w += 0.05) {
    const th = (deg * Math.PI) / 180, { map, actual } = gapMap(Number(w.toFixed(2)), th, kind);
    const M = generateAuthored(map, rules).model;
    const nav: boolean[][] = [];
    for (const off of [0, 0.03, 0.06]) {
      const N = NavWorld.build(shifted(M, off), rules);
      try {
        const sx = off - Math.sin(th) * -6, sz = Math.cos(th) * -6, ex = off - Math.sin(th) * 6, ez = Math.cos(th) * 6;
        nav.push([0, 1, 2].map((g) => { const F = N.field(g, 'gap', ex, 0, ez, 2); return !!F && N.distance(g, F, sx, 0, sz, 2) < Infinity; }));
      } finally { N.dispose(); }
    }
    const navState = [0, 1, 2].map((g) => (nav.every((o) => o[g]) ? 'o' : nav.every((o) => !o[g]) ? '.' : '~'));
    const P = PhysicsWorld.build(M);
    let body: boolean[];
    try { body = CLASSES.map(([, r, hh]) => physicsPass(P, th, r, hh)); } finally { P.dispose(); }
    const notes: string[] = [];
    CLASSES.forEach(([cls, , , g], i) => {
      if (navState[g] === 'o' && !body[i]) notes.push(`${GROUPS[g]} open, ${cls} cannot pass`);
      if (navState[g] === '.' && body[i]) notes.push(`${GROUPS[g]} shut, ${cls} passes`);
      if (navState[g] === '~') notes.push(`${GROUPS[g]} mixed by offset`);
    });
    const uniq = [...new Set(notes)];
    disagreements += uniq.filter((n) => !n.includes('mixed')).length ? 1 : 0;
    console.log(`  ${w.toFixed(2)} (built ${actual.toFixed(3)})  nav ${navState.join('')}  body ${body.map((b) => (b ? 'o' : '.')).join('')}  ${uniq.join('; ')}`);
    rows.push({ kind, deg, w: Number(w.toFixed(2)), actual, nav: navState.join(''), body: body.map((b) => (b ? 'o' : '.')).join(''), notes: uniq });
  }
}
console.log(`gaps with a judge disagreement: ${disagreements} of ${rows.length}`);
if (jsonOut) writeFileSync(jsonOut, JSON.stringify(rows, null, 1));
