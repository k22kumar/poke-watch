// A neck fixture built with the 3D kit (task G1a; D14): a field split by a 3.70 m wall with one gap, for the rung tests.
import { generateAuthored } from '../../src/world/gen';
import { NavWorld } from '../../src/nav/world';
import { RANGE_PHYSICAL } from '../../src/rules/maps/range';
import type { Rules } from '../../src/rules/defaults';
import type { AuthoredMap } from '../../src/world/ir';
import type { WorldModel } from '../../src/world/model';

const c = (m: number) => Math.round(m * 20);

/** the field 20 × 20 m with a wall along z = 0 and a gap of `w` m centred on x = 0 */
export function neckMap(w: number): AuthoredMap {
  const h = c(w) / 2;
  return {
    id: `neck-${w}`, name: 'neck', physical: RANGE_PHYSICAL, style: 'meadow', liquids: {},
    ir: {
      plan: { x0: c(-10), z0: c(-10), x1: c(10), z1: c(10) },
      spaces: [{ id: 'field', role: 'combat', tags: [], rect: { x0: c(-10), z0: c(-10), x1: c(10), z1: c(10) }, floor: 0, ceiling: null, medium: 'air', surface: 'ground' }],
      portals: [], links: [], pieces: [], volumes: [], terrain: [], stations: [],
      blocks: [
        { id: 'wall-w', space: 'field', rect: { x0: c(-10), z0: c(-0.2), x1: -h, z1: c(0.2) }, top: c(3.7), surface: 'wall', side: 'wall' },
        { id: 'wall-e', space: 'field', rect: { x0: h, z0: c(-0.2), x1: c(10), z1: c(0.2) }, top: c(3.7), surface: 'wall', side: 'wall' },
      ],
      markers: [{ kind: 'spawn', space: 'field', at: [0, c(-5)] }],
    },
  };
}

/** a model moved by dx in x (everything navigation reads) */
export function shifted(M: WorldModel, dx: number): WorldModel {
  const S = structuredClone(M);
  for (const col of S.colliders) if (col.shape === 'box') col.centre[0] += dx; else for (let i = 0; i < col.positions.length; i += 3) col.positions[i] += dx;
  for (let i = 0; i < S.navInput.positions.length; i += 3) S.navInput.positions[i] += dx;
  S.bounds.min[0] += dx; S.bounds.max[0] += dx;
  return S;
}

/** per offset 0..9 cm: is each width group (narrow, large, xl) routed through the gap (and, with `back`, back again)? */
export function neckOpen(w: number, rules: Rules, back = false): boolean[][] {
  const M = generateAuthored(neckMap(w), rules).model, out: boolean[][] = [];
  for (let k = 0; k < 10; k++) {
    const dx = k / 100, N = NavWorld.build(shifted(M, dx), rules);
    try {
      out.push([0, 1, 2].map((g) => {
        const F = N.field(g, 'neck', dx, 0, 5, 2), there = !!F && N.distance(g, F, dx, 0, -5, 2) < Infinity;
        if (!back || !there) return there;
        const B = N.field(g, 'neck-back', dx, 0, -5, 2);
        return !!B && N.distance(g, B, dx, 0, 5, 2) < Infinity;
      }));
    } finally { N.dispose(); }
  }
  return out;
}
