// Which creatures the page puts in the three.js scene's lists (render/renderer.ts drawSprites): those within the view
// radius of the lens. The radius is where a biome's fog has closed completely (render/three/view.ts draws the same fog
// curve), so skipping what lies past it never makes anything on screen appear or vanish.

/** what to put in the lists: everything within `r` of (x, z) (the lens); `fx`, `fz`: the view's horizontal forward */
export interface StageView { x: number; z: number; r: number; fx?: number; fz?: number }

/** the draw radius around the lens (m), at most: the whole map and its decorative ring from anywhere in it (a 128 m
 *  region plus 15 m of ring is 223 m corner to corner) */
export const CHASE_VIEW_R = 230;
/** past the fog's far distance the fog closes completely over this fraction of it more (render/three/view.ts FOG_VEIL) */
export const FOG_VEIL = 0.5;
/** a billboard reaches this far sideways of its base (the widest props are ~6 m) */
export const VIEW_MARGIN = 4;
/** the draw radius for a biome's fog: nothing past it can be seen (it is exactly the fog colour, as is the sky at the
 *  horizon). Bounds what is listed on a map of any size */
export const chaseViewR = (fogFar: number) => Math.min(CHASE_VIEW_R, fogFar * (1 + FOG_VEIL) + VIEW_MARGIN);
/** how much fog covers a point `d` m from the lens (the scene's fog curve, render/three/view.ts, for tests) */
export function fogAt(d: number, near: number, far: number, amount: number): number {
  const f = Math.min(1, Math.max(0, (d - near) / (far - near))), veil = Math.min(1, Math.max(0, (d - far) / (FOG_VEIL * far)));
  return f * f * amount + (1 - amount) * veil;
}
