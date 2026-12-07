// The ground under a page effect (ROADMAP F153, task X1a). Pure, no DOM: tests/ground.test.ts pins it in Node.
import type { SimContext } from '../sim/types';
import { worldOf } from '../sim/worldquery';

/** The ground under a page effect at (x, z) that has no height of its own: a reaction's label, a smite, a melee strike's
 *  burst, a shove's word. The tile World answers its ground. A mesh world's height with no reference is the highest
 *  surface, the roof over a covered space among them, so there the effect takes the surface at or below the player's
 *  feet; where the ground at (x, z) stands above the feet (a terrace, a block, a hill), the highest surface.
 *  Presentation only: the sim never reads it */
export function effectGround(ctx: SimContext, x: number, z: number): number {
  if (!worldOf(ctx).tiles.mesh) return ctx.world.height(x, z);
  const feet = ctx.player.y, under = ctx.world.height(x, z, feet);
  return under > feet + 1e-3 ? ctx.world.height(x, z) : under;
}
