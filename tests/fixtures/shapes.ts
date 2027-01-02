// Bodies that no Pokémon has, for the camera's rules (tests/camshape.test.ts, tests/clearview.test.ts): each is drawn as pixels and measured as a
// real sprite is (assets/measure.ts silhouetteOf, render/framing.ts outlineOf), so a rule that only suits today's roster
// fails here first. Sizes are in metres; `at(frame, clip)` says what a frame of a clip draws
// (a shape that does not read `clip` looks the same in all of them).
import { ANIM_STATES, TEXELS_PER_METRE, type AnimState, type Clip, type Silhouette } from '../../src/assets/art';
import { silhouetteOf } from '../../src/assets/measure';
import { outlineOf } from '../../src/render/framing';
import type { CoverBody } from '../../scripts/lib/cover';

/** a filled rectangle: its middle's place across, its lower edge, its width and its height (m) */
export type Part = [x: number, bottom: number, width: number, height: number];
export interface Shape { height: number; at: (frame: number, clip: AnimState) => Part[] }

/** the sprite's own resolution: the tallest side of any shape is drawn this many texels tall, whatever its size in metres */
const TEXELS = 48, FRAMES = 8;

type Drawn = Pick<CoverBody, 'clips' | 'alpha'> & { silhouette: Silhouette; k: number };
const drawings = new WeakMap<Shape, Drawn>();
/** a shape drawn and measured as the game draws and measures a sprite, once: `k` texels to a metre */
function draw(s: Shape): Drawn {
  const old = drawings.get(s);
  if (old) return old;
  const drawn = ANIM_STATES.map((st) => Array.from({ length: FRAMES }, (_, i) => s.at(i, st))), ps = drawn.flat(2);
  const reach = Math.max(...ps.map(([x, b, w, h]) => Math.max(Math.abs(x) + w / 2, b + h, -b))), k = TEXELS / reach;
  const half = TEXELS + 4, W = 2 * half, H = 2 * half; // the anchor in the middle of a frame that holds every part
  const texels = drawn.flat().map((parts) => {
    const a = new Uint8Array(W * H);
    for (const [x, b, w, h] of parts) for (let Y = Math.round(half - (b + h) * k); Y < Math.round(half - b * k); Y++) for (let X = Math.round(half + (x - w / 2) * k); X < Math.round(half + (x + w / 2) * k); X++) a[Y * W + X] = 255;
    return a;
  });
  const clip = (c: number): Clip => ({ loop: ANIM_STATES[c] === 'idle' || ANIM_STATES[c] === 'walk', frames: Array.from({ length: 8 }, () => drawn[c].map((_, i) => ({ x: (c * FRAMES + i) * W, y: 0, w: W, h: H, ax: half, ay: half }))), durations: drawn[c].map(() => 0.1) }) as unknown as Clip;
  const clips = Object.fromEntries(ANIM_STATES.map((st, c) => [st, clip(c)])) as Record<AnimState, Clip>, alpha = (x: number, y: number) => texels[Math.floor(x / W)][y * W + (x % W)];
  const d = { clips, alpha, silhouette: silhouetteOf(clips, alpha), k };
  drawings.set(s, d);
  return d;
}
/** a shape as a body of the game; `scale` makes the whole body bigger or smaller */
export function shapeBody(name: string, s: Shape, scale = 1): CoverBody {
  const d = draw(s), k = scale / d.k;
  return { name: `${name} × ${scale}`, outline: outlineOf(d.silhouette, k * TEXELS_PER_METRE), height: s.height * scale, eye: 0.75 * s.height * scale, clips: d.clips, alpha: d.alpha, k };
}
/** the outline alone */
export const measureShape = (s: Shape, scale = 1) => shapeBody('', s, scale).outline;

const block = (w: number, h: number): Shape => ({ height: h, at: () => [[0, 0, w, h]] });
export const SHAPES: Record<string, Shape> = {
  'plain, the reference size': block(0.96, 1.04),
  'a pole': block(0.25, 6),
  'a slab': block(8, 0.9),
  'tiny': block(0.12, 0.14),
  'a giant': block(9, 12),
  'floating': { height: 3, at: (f) => [[0, 1.4 + 0.2 * Math.sin(f), 1.5, 1.5]] },
  'one arm raised for one frame': { height: 2.5, at: (f) => [[0, 0, 2, 2.5], ...(f === 3 ? [[0, 2.5, 0.3, 1.5] as Part] : [])] },
  'an antenna at the side': { height: 2.5, at: () => [[0, 0, 2, 2.5], [0.85, 2.5, 0.2, 2]] },
  'wings that beat': { height: 2, at: (f) => [[0, 0, 0.8, 2], [-1.4, 1 + Math.sin(f), 2, 1.6], [1.4, 1 + Math.sin(f), 2, 1.6]] },
  'a ring': { height: 3, at: () => [[0, 0, 3, 0.4], [0, 2.6, 3, 0.4], [-1.3, 0, 0.4, 3], [1.3, 0, 0.4, 3]] },
  'two pillars with a gap': { height: 3, at: () => [[-1.2, 0, 0.8, 3], [1.2, 0, 0.8, 3], [0, 0, 1.6, 0.5]] },
  'a long tail under the feet': { height: 2, at: () => [[0, 0, 1, 2], [0, -1.5, 0.3, 1.5]] },
  'a head far to one side': { height: 2.4, at: () => [[0, 0, 2.4, 1.2], [-1, 1.2, 0.5, 1.2]] },
  // task CC: bodies that move
  'stands low and moves high': { height: 1.6, at: (f, c) => [[0, c === 'walk' ? 0.4 + 0.3 * Math.sin((f * Math.PI) / 4) : 0, 1.2, 1.5]] },
  'hops while it attacks': { height: 1.2, at: (f, c) => [[0, c === 'attack' || c === 'shoot' ? 0.9 * Math.sin(((f + 0.5) * Math.PI) / 8) : 0, 1, 1.2]] },
  'moves higher than the camera may rise': { height: 1.2, at: (f, c) => [[0, c === 'walk' && f % 3 === 0 ? 2.2 : 0, 1.1, 1.2]] },
};
