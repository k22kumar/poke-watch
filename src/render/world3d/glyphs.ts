// The station plates' icons (task G1b; owner's answer 2): one pictogram per waiting ability (rules/stationcues.ts), as
// polylines in a unit square (x right, y up, −0.5..0.5). The plate builder turns each into low raised strokes: code-made
// geometry, no image texture (Q23.6). Shapes, not colours, tell them apart.
import type { CueId } from '../../rules/stationcues';

type P = [number, number];
const arc = (cx: number, cy: number, r: number, a0: number, a1: number, n = 8): P[] =>
  Array.from({ length: n + 1 }, (_, i) => { const a = a0 + ((a1 - a0) * i) / n; return [cx + r * Math.cos(a), cy + r * Math.sin(a)] as P; });
const wave = (y: number, x0 = -0.4, x1 = 0.4, amp = 0.07, n = 8): P[] =>
  Array.from({ length: n + 1 }, (_, i) => [x0 + ((x1 - x0) * i) / n, y + (i % 2 ? amp : -amp)] as P);
const arrowDown = (x: number, y0: number, y1: number): P[][] => [[[x, y0], [x, y1]], [[x - 0.12, y1 + 0.12], [x, y1], [x + 0.12, y1 + 0.12]]];

export const GLYPHS: Record<CueId, P[][]> = {
  wade: [wave(0.05), wave(-0.2)],
  dive: [wave(0.3), ...arrowDown(0, 0.15, -0.35)],
  concealment: [[[-0.3, -0.35], [-0.2, 0.3]], [[0, -0.35], [0, 0.4]], [[0.3, -0.35], [0.2, 0.3]]],
  breaking: [[[-0.1, 0.4], [0.1, 0.1], [-0.12, -0.05], [0.12, -0.4]], [[-0.35, -0.4], [0.35, -0.4]]],
  hazards: [[[0, 0.4], [0.38, -0.32], [-0.38, -0.32], [0, 0.4]], [[0, 0.15], [0, -0.08]], [[0, -0.18], [0, -0.22]]],
  features: [arc(0, 0, 0.32, 0.3, 2.9), arc(0, 0, 0.32, 3.44, 6.04), [[0.18, 0.32], [0.3, 0.22], [0.36, 0.38]]],
  barrier: [[[-0.3, 0.35], [0.3, 0.35], [0.3, 0], [0, -0.4], [-0.3, 0], [-0.3, 0.35]]],
  items: [[[0, 0.38], [0.3, 0], [0, -0.38], [-0.3, 0], [0, 0.38]]],
  objects: [arc(0, 0, 0.3, 0, Math.PI * 2, 12), [[-0.15, 0], [0.15, 0]], [[0, -0.15], [0, 0.15]]],
  burrow: [arc(0, -0.1, 0.35, 0, Math.PI, 8), ...arrowDown(0, 0.2, -0.3)],
  climb: [[[-0.2, -0.4], [-0.2, 0.4]], [[0.2, -0.4], [0.2, 0.4]], [[-0.2, -0.2], [0.2, -0.2]], [[-0.2, 0.05], [0.2, 0.05]], [[-0.2, 0.3], [0.2, 0.3]]],
  flight: [[[-0.4, -0.05], [-0.15, 0.25], [0, 0], [0.15, 0.25], [0.4, -0.05]], [[-0.25, -0.3], [0.25, -0.3]]],
  cave: [[[-0.38, -0.35], ...arc(0, -0.35, 0.38, Math.PI, 0, 10).slice(1)]],
};
