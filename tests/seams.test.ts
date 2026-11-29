// Seams between colliders (docs/WORLDGEN3D.md Q3(b); task G1a): a controller of every size class walks across terrain
// chunk edges (one grid, shared edge vertices, FIX_INTERNAL_EDGES), from box ground onto a terrain patch and off it, and
// up a ramp onto its deck, and never snags (stops short of half its desired step) or is kicked up (its feet over the
// support's own rise in a tick by more than a walk up the steepest legal slope gives in that tick: 4 m/s × 1/60 s × tan 40°,
// 0.056 m; a round bottom rolling onto a slope's foot rises that way, an internal-edge kick far faster).
const KICK = (4 / 60) * 0.8391;
import test from 'node:test';
import assert from 'node:assert/strict';
import './setup/physics';
import { PhysicsWorld } from '../src/physics/world';
import { generateAuthored } from '../src/world/gen';
import { RANGE3D, RANGE_PHYSICAL } from '../src/rules/maps/range';
import { defaultRules } from '../src/rules/defaults';
import type { CharacterMove } from '../src/physics/controller';
import type { AuthoredMap } from '../src/world/ir';

const c = (m: number) => Math.round(m * 20);
const BODIES: [string, number, number][] = [['tiny', 0.3, 0.6], ['small', 0.4, 0.9], ['medium', 0.46, 1.2], ['large', 0.66, 1.7], ['xl', 0.88, 2.4]];

/** a 132 × 132 m terrain patch: three 64 m chunks a side, so a walk across x = −2 and z = −2 crosses chunk edges */
function slopes(): AuthoredMap {
  const n = 132, h: number[] = [];
  // a ridge rising 0.05 per metre to the middle in x, with a 0.10 m ripple every other row in z (at most about 7°)
  for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) h.push(Math.round(c(0.05 * Math.min(i, n - i) + 0.1 * (j % 2))));
  const R = { x0: c(-66), z0: c(-66), x1: c(66), z1: c(66) };
  return {
    id: 'slopes', name: 'slopes', physical: RANGE_PHYSICAL, style: 'meadow', liquids: {},
    ir: {
      plan: R, portals: [], links: [], blocks: [], pieces: [], volumes: [], stations: [], markers: [{ kind: 'spawn', space: 'g', at: [0, 0] }],
      spaces: [{ id: 'g', role: 'combat', tags: [], rect: R, floor: 0, ceiling: null, medium: 'air', surface: 'ground', terrain: 't' }],
      terrain: [{ id: 't', rect: R, heights: h, surface: 'ground' }],
    },
  };
}

/** walk a body from a to b on P at 4 m/s with gravity; the worst progress ratio and the worst kick (m) */
function walk(P: PhysicsWorld, r: number, h: number, a: [number, number], b: [number, number]): { snag: number; kick: number; end: [number, number, number] } {
  const C = defaultRules.physics.controller, dt = 1 / 60, dx = b[0] - a[0], dz = b[1] - a[1], L = Math.hypot(dx, dz);
  const io: CharacterMove = { x: a[0], y: P.bodySupportBelow(a[0], 40, a[1]), z: a[1], dx: 0, dy: 0, dz: 0, r, h, stepUp: 0.6, supported: true, onGround: true, ceiling: false, stepped: false };
  let vy = 0, snag = 1, kick = 0, lastY = io.y, lastS = io.y;
  for (let t = 0; t < Math.ceil(L / (4 * dt)); t++) {
    const x0 = io.x, z0 = io.z, sx = (dx / L) * 4 * dt, sz = (dz / L) * 4 * dt;
    vy = io.onGround ? 0 : vy - 30 * dt;
    io.dx = sx; io.dz = sz; io.dy = vy * dt; io.supported = io.onGround;
    P.moveCharacter(io, C);
    const prog = ((io.x - x0) * sx + (io.z - z0) * sz) / (sx * sx + sz * sz);
    if (t > 5) snag = Math.min(snag, prog);
    // a kick: the feet rise in a tick by more than the ground under the axis rose (a round bottom on a slope rides a
    // constant r·(1/cos θ − 1) over it, which is no kick)
    const s = P.bodySupportBelow(io.x, io.y + 0.6, io.z);
    if (t > 0 && io.onGround) kick = Math.max(kick, (io.y - lastY) - (s - lastS));
    lastY = io.y; lastS = s;
  }
  return { snag, kick, end: [io.x, io.y, io.z] };
}

test('Q3b: no snag and no kick across terrain chunk edges', () => {
  const M = generateAuthored(slopes(), { ...defaultRules, gen: { ...defaultRules.gen, budgets: { ...defaultRules.gen.budgets, plan: 200 } } }).model;
  assert.ok(M.colliders.filter((col) => col.shape === 'trimesh').length >= 9, 'several chunks');
  const P = PhysicsWorld.build(M);
  try {
    for (const [cls, r, h] of BODIES) for (const [a, b] of [[[-10, -1], [10, -1]], [[-0.5, -10], [-0.5, 10]], [[-8, -8], [8, 8]]] as [[number, number], [number, number]][]) {
      const w = walk(P, r, h, [a[0] - 2, a[1]], [b[0] - 2, b[1]]);
      assert.ok(w.snag > 0.5, `${cls} ${a}→${b}: progress ratio ${w.snag.toFixed(2)}`);
      assert.ok(w.kick < KICK, `${cls} ${a}→${b}: kicked ${w.kick.toFixed(3)} m over its support`);
    }
  } finally { P.dispose(); }
});

test('Q3b: no snag and no kick from box ground onto a terrain patch, or up a ramp onto its deck', () => {
  const M = generateAuthored(RANGE3D, defaultRules).model, P = PhysicsWorld.build(M);
  try {
    for (const [cls, r, h] of BODIES) {
      // the field (boxes) onto the hills (x −64..−48, z 12..36) and back off it, through the mound's top
      const on = walk(P, r, h, [-40, 24], [-62, 24]);
      assert.ok(on.snag > 0.5 && on.kick < KICK, `${cls} onto the hills: progress ${on.snag.toFixed(2)}, kick ${on.kick.toFixed(3)}`);
      // up the deck ramp (x −59.5..−54.5, from z −18 to −26) onto the deck at 2.00 m
      const up = walk(P, r, h, [-57, -14], [-57, -30]);
      assert.ok(up.snag > 0.5 && up.kick < KICK && Math.abs(up.end[1] - 2) < 1e-6, `${cls} up the ramp: progress ${up.snag.toFixed(2)}, kick ${up.kick.toFixed(3)}, ended at ${up.end[1]}`);
    }
  } finally { P.dispose(); }
});
