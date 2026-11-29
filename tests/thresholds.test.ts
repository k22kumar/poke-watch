// The step band's exact thresholds in test-only fixtures (docs/WORLDGEN3D.md Q22.5: geometry that probes a threshold on
// purpose is built with the same kit and never ships; owner, 2026-11-28, G1a answer 2A). The shipped range keeps a 0.45 m
// step and a 1.40 m wall (ROADMAP F143); here a 0.50 m rise (the band's walked edge) is walked up by every size class and
// joined by the navmesh, and a 0.80 m rise (its wall edge) is refused by both. The fixtures drop the cover-top keep-away
// (Q15.5), which is what forbids 0.50 and 0.80 m on shipped maps. The controller's own 0.60 / 0.62 m step and refusal are
// tests/stepping.test.ts's.
import test from 'node:test';
import assert from 'node:assert/strict';
import './setup/physics';
import './setup/nav';
import { generateAuthored } from '../src/world/gen';
import { RANGE_PHYSICAL } from '../src/rules/maps/range';
import { defaultRules, type Rules } from '../src/rules/defaults';
import { envelope } from '../src/rules/envelope';
import { PhysicsWorld } from '../src/physics/world';
import { NavWorld } from '../src/nav/world';
import type { AuthoredMap } from '../src/world/ir';
import type { CharacterMove } from '../src/physics/controller';

const c = (m: number) => Math.round(m * 20);
const fixtureRules: Rules = { ...defaultRules, gen: { ...defaultRules.gen, keepAway: 0 } };
const BODIES: [string, number, number][] = [['tiny', 0.3, 0.6], ['small', 0.4, 0.9], ['medium', 0.46, 1.2], ['large', 0.66, 1.7], ['xl', 0.88, 2.4]];

/** a field with a platform `rise` m high east of x = 2 */
function riser(rise: number): AuthoredMap {
  return {
    id: `riser-${rise}`, name: 'riser', physical: RANGE_PHYSICAL, style: 'meadow', liquids: {},
    ir: {
      plan: { x0: c(-12), z0: c(-8), x1: c(12), z1: c(8) },
      spaces: [
        { id: 'field', role: 'combat', tags: [], rect: { x0: c(-12), z0: c(-8), x1: c(12), z1: c(8) }, floor: 0, ceiling: null, medium: 'air', surface: 'ground' },
        { id: 'top', role: 'vantage', tags: [], rect: { x0: c(2), z0: c(-6), x1: c(10), z1: c(6) }, floor: c(rise), ceiling: null, medium: 'air', surface: 'ground' },
      ],
      portals: [], links: [], blocks: [], pieces: [], volumes: [], terrain: [], stations: [],
      markers: [{ kind: 'spawn', space: 'field', at: [c(-6), 0] }],
    },
  };
}

/** walk a body east from x −4 into the rise for 3 s; where its feet end */
function walkUp(P: PhysicsWorld, r: number, h: number): number {
  const C = defaultRules.physics.controller, io: CharacterMove = { x: -4, y: 0, z: 0, dx: 0, dy: 0, dz: 0, r, h, stepUp: defaultRules.player.stepHeight, supported: true, onGround: true, ceiling: false, stepped: false };
  let vy = 0;
  for (let t = 0; t < 180; t++) { vy = io.onGround ? 0 : vy - 30 / 60; io.dx = 4 / 60; io.dz = 0; io.dy = vy / 60; io.supported = io.onGround; P.moveCharacter(io, C); }
  return io.y;
}

test('the step band in fixtures: 0.50 m is walked up and joined, 0.80 m is refused (Q6.2)', () => {
  const E = envelope(defaultRules);
  assert.ok(Math.abs(E.step.walk - 0.5) < 1e-9 && Math.abs(E.step.wall - 0.8) < 1e-9);
  for (const [rise, walked] of [[E.step.walk, true], [E.step.wall, false]] as [number, boolean][]) {
    const M = generateAuthored(riser(rise), fixtureRules).model, P = PhysicsWorld.build(M), N = NavWorld.build(M, defaultRules);
    try {
      for (const [cls, r, h] of BODIES) {
        const y = walkUp(P, r, h);
        assert.ok(walked ? Math.abs(y - rise) < 1e-6 : y < 1e-6, `${cls} at a ${rise} m rise ends at ${y}`);
      }
      for (let g = 0; g < 3; g++) {
        const F = N.field(g, 'riser', 6, rise, 0, 2), joined = !!F && N.distance(g, F, -6, 0, 0, 2) < Infinity;
        assert.equal(joined, walked, `group ${g}: the navmesh ${walked ? 'joins' : 'does not join'} a ${rise} m rise`);
      }
    } finally { P.dispose(); N.dispose(); }
  }
});

test('the shipped rules refuse the thresholds themselves: a 0.50 m or 0.80 m top is within 0.10 m of a body (Q15.5, F143)', () => {
  for (const rise of [0.5, 0.8]) assert.throws(() => generateAuthored(riser(rise), defaultRules), /top/);
});
