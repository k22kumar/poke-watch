// Shape-system test cases (task SH1): one parameter set per generator, the U arch of the SH0 stack yard as a closed mesh,
// and a print mode for the second-process determinism check:
//   node --import tsx tests/fixtures/shapecases.ts --print <seed>
// prints every case's parts as JSON on one line.
import { generate, type GeneratorId, type Params } from '../../src/world/shapes/generators';

/** every generator with a parameter set that uses its seeded choices (lengths in lattice cells) */
export const GEN_CASES: readonly { id: GeneratorId; params: Params; seeded: boolean }[] = [
  { id: 'box', params: { w: 30, d: 20, h: 9 }, seeded: false },
  { id: 'box', params: { w: 30, d: 20, h: 9, yaw: 0.4, x: 7 }, seeded: false },
  { id: 'wedge', params: { w: 40, d: 60, h: 12, yaw: 0.3 }, seeded: false },
  { id: 'rock', params: { w: 32, d: 40, h: 30, lean: 4, yaw: 0.7 }, seeded: true },
  { id: 'slab', params: { w: 60, d: 40, t: 8, y: 40 }, seeded: true },
  { id: 'chain', params: { x0: -60, z0: 0, x1: 60, z1: 10, r: 6, r1: 4, segs: 4, arch: 50, bend: 8, wobble: 3 }, seeded: true },
  { id: 'chain', params: { x0: -60, z0: 0, x1: 60, z1: 0, r: 7, segs: 3, branches: 2, wobble: 2 }, seeded: true },
  { id: 'cluster', params: { w: 120, d: 80, n: 5, size: 30, h: 25 }, seeded: true },
  { id: 'terrace', params: { w: 120, d: 120, levels: 3, rise: 9, ramp: 1 }, seeded: true },
];

/** the SH0 stack yard's one-piece arch (spike/sh0-shapes `uArch`), in cells: a U profile in (x, y) from x0 to x1, legs
 *  `leg` wide, clear to `clear`, top at `top`, its base one cell under the floor, extruded from z0 to z1 */
export function uArch(x0: number, x1: number, leg: number, clear: number, top: number, z0: number, z1: number): { pts: [number, number, number][]; tris: number[] } {
  const prof: [number, number][] = [[x0, -1], [x0 + leg, -1], [x0 + leg, clear], [x1 - leg, clear], [x1 - leg, -1], [x1, -1], [x1, top], [x0, top]];
  const faces = [[0, 1, 2], [0, 2, 7], [2, 3, 6], [2, 6, 7], [3, 4, 5], [3, 5, 6]];
  const pts: [number, number, number][] = [], tris: number[] = [], n = prof.length;
  for (const [x, y] of prof) pts.push([x, y, z0]);
  for (const [x, y] of prof) pts.push([x, y, z1]);
  for (const [a, b, d] of faces) tris.push(n + a, n + b, n + d, a, d, b);
  for (let i = 0; i < n; i++) { const j = (i + 1) % n; tris.push(i, j, n + j, i, n + j, n + i); }
  return { pts, tris };
}

/** the stack yard's arch in cells: 8 m wide, legs 1.5 m, clear 2.8 m, top 3.6 m, 4 m deep */
export const ARCH = { x0: -200, x1: -40, leg: 30, clear: 56, top: 72, z0: -40, z1: 40 };
export const archMesh = () => uArch(ARCH.x0, ARCH.x1, ARCH.leg, ARCH.clear, ARCH.top, ARCH.z0, ARCH.z1);

/** every case's parts at one seed, as one JSON string */
export const printCases = (seed: number) => JSON.stringify(GEN_CASES.map((c) => generate(c.id, c.params, seed)));

if (process.argv.includes('--print')) process.stdout.write(printCases(Number(process.argv[process.argv.indexOf('--print') + 1])));
