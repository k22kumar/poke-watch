// Bodies that no Pokémon has, for the camera's rules (tests/camshape.test.ts): each is drawn as pixels and measured as a
// real sprite is (assets/measure.ts silhouetteOf, render/framing.ts outlineOf), so a rule that only suits today's roster
// fails here first. Sizes are in metres; `at(frame)` says what a frame of the idle or walk clip draws.
import { ANIM_STATES, TEXELS_PER_METRE, type AnimState, type Clip } from '../../src/assets/art';
import { silhouetteOf } from '../../src/assets/measure';
import { outlineOf, type Outline } from '../../src/render/framing';

/** a filled rectangle: its middle's place across, its lower edge, its width and its height (m) */
export type Part = [x: number, bottom: number, width: number, height: number];
export interface Shape { height: number; at: (frame: number) => Part[] }

/** the sprite's own resolution: the tallest side of any shape is drawn this many texels tall, whatever its size in metres */
const TEXELS = 48, FRAMES = 8;

/** measure a shape as the game measures a sprite; `scale` makes the whole body bigger or smaller */
export function measureShape(s: Shape, scale = 1): Outline {
  const all = Array.from({ length: FRAMES }, (_, i) => s.at(i)), ps = all.flat();
  const reach = Math.max(...ps.map(([x, b, w, h]) => Math.max(Math.abs(x) + w / 2, b + h, -b))), k = TEXELS / reach;
  const half = TEXELS + 4, W = 2 * half, H = 2 * half; // the anchor in the middle of a frame that holds every part
  const texels = all.map((parts) => {
    const a = new Uint8Array(W * H);
    for (const [x, b, w, h] of parts) for (let Y = Math.round(half - (b + h) * k); Y < Math.round(half - b * k); Y++) for (let X = Math.round(half + (x - w / 2) * k); X < Math.round(half + (x + w / 2) * k); X++) a[Y * W + X] = 255;
    return a;
  });
  const clip = (): Clip => ({ frames: Array.from({ length: 8 }, () => texels.map((_, i) => ({ x: i * W, y: 0, w: W, h: H, ax: half, ay: half }))), durations: texels.map(() => 0.1) }) as unknown as Clip;
  const clips = Object.fromEntries(ANIM_STATES.map((st) => [st, clip()])) as Record<AnimState, Clip>;
  return outlineOf(silhouetteOf(clips, (x, y) => texels[Math.floor(x / W)][y * W + (x % W)]), (scale * TEXELS_PER_METRE) / k);
}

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
};
