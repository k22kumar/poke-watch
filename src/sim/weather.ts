// Weather on the ground (docs/hero-shooter-pivot.md §11, owner 2026-11-20): the weather a move sets (src/sim/moves.ts,
// ctx.weather) acts on the ground grid around the player through the cell agents (src/sim/cells.ts applyAgent). Twice
// a second: Rain soaks open ground, Hail chills wet ground. Harsh Sun lit the tall grass of the tile maps; the ground
// grid has no tall grass (X1b-3), so Sun picks its points and changes nothing (its draws stay, so rng.world is drawn as
// before; I4 gives the 3D stack burning). Draws only from rng.world, and only while a weather is up.
import { dcos, dsin } from '../core/detmath';
import { applyAgent, CS } from './cells';
import type { SimContext, System } from './types';
import { GROUND, worldOf } from './worldquery';

export const weatherSystem: System = {
  name: 'weather',
  update(ctx: SimContext) {
    const el = ctx.weather.element;
    if (!el || ctx.tick % 30 !== 0) return;
    const P = ctx.player, W = worldOf(ctx), C = W.cells;
    const tries = el === 'tide' ? 10 : el === 'blaze' ? 4 : el === 'frost' ? 8 : 0;
    for (let k = 0; k < tries; k++) {
      const a = ctx.rng.world.range(0, Math.PI * 2), r = ctx.rng.world.range(1, 14);
      const x = P.x + dsin(a) * r, z = P.z + dcos(a) * r;
      const t = C.tile(x, z);
      if (t < 0) continue;
      if (el === 'tide') { if (W.walkableAt(x, GROUND, z)) applyAgent(ctx, 'wet', x, z, 1.2); }
      else if (el === 'frost' && C.state[t] === CS.wet) applyAgent(ctx, 'cold', x, z, 0.8);
    }
  },
};
