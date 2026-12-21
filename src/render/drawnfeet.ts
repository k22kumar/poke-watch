// Where the page draws the own Pokémon's feet this frame (render/renderer.ts render: its picture, shadow, ring, signals
// and the camera all read it; the three.js scene's own fallback and sun read the same point through ThreeCamera.feet).
// Pure: Node-tested (tests/camx.test.ts) and used by scripts/camxlatency.ts.
//
//   today         between the last two sim ticks: prev + (latest − prev) × alpha, so what is drawn is up to one tick old
//   predict       task TW3's "Draw at the frame's moment" (rules/camx.ts CAMX.predict): the latest tick carried forward
//                 by its velocity, latest + (latest − prev) × alpha. On the ground right after landing the height is
//                 the latest tick's, and a fall carried forward never goes under the ground beneath it (the last tick of
//                 a fall would put the feet in the floor for a frame)

/** the body's two last ticks (Player's px/py/pz and x/y/z) and its support over them */
export interface TickBody { x: number; y: number; z: number; px: number; py: number; pz: number; grounded: boolean; pgrounded: boolean }

/** the feet as drawn at `alpha` (0..1 of a tick past the latest); `support(x, z, y)`: the ground under a point
 *  (-Infinity over a void), read only when a fall is carried forward */
export function drawnFeet(P: TickBody, alpha: number, predict: boolean, support: (x: number, z: number, y: number) => number, out: [number, number, number] = [0, 0, 0]): [number, number, number] {
  if (!predict) {
    out[0] = P.px + (P.x - P.px) * alpha; out[1] = P.py + (P.y - P.py) * alpha; out[2] = P.pz + (P.z - P.pz) * alpha;
    return out;
  }
  const x = P.x + (P.x - P.px) * alpha, z = P.z + (P.z - P.pz) * alpha;
  let y = P.grounded && !P.pgrounded ? P.y : P.y + (P.y - P.py) * alpha;
  if (y < P.y) { const g = support(x, z, P.y + 0.05); if (g > -Infinity && y < g) y = Math.min(P.y, g); }
  out[0] = x; out[1] = y; out[2] = z;
  return out;
}
