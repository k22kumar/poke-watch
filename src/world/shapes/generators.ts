// The shape generators (docs/SHAPES.md 3.5; task SH1).
//
// A generator is a pure function (params, seed) → Part[]: lattice integers out, in the object's own frame, every random
// choice from `new Rng(seed)` (the caller passes a seed drawn from its own stream: the world's `cover` stream, Q19.2).
// Sines and cosines come from detmath; points are rounded to whole cells; each part takes its lowest form (pointsForm,
// boxForm). A formation (`cluster`, `terrace`, a branching `chain`) calls other generators with seeds drawn from its own
// Rng. No generator reads a biome, a style, a role or a category: a `rock` is the same rock on any map.
//
// Units: every length parameter is in lattice cells (any number: outputs are rounded), heights above the object's floor;
// `yaw` in radians from +x toward +z. A missing required parameter throws. Defaults are listed per generator.
import { dcos, dsin } from '../../core/detmath';
import { Rng } from '../../core/rng';
import { boxForm, pointsForm } from './forms';
import type { Part } from './parts';

export type GeneratorId = 'box' | 'wedge' | 'rock' | 'slab' | 'chain' | 'cluster' | 'terrace';
export type Params = Readonly<Record<string, number>>;
export type Generator = (params: Params, seed: number) => Part[];

type Pt = [number, number, number];
const TAU = 2 * Math.PI;

function req(p: Params, k: string, gen: string): number {
  const v = p[k];
  if (typeof v !== 'number' || !Number.isFinite(v)) throw new Error(`${gen}: parameter \`${k}\` is required`);
  return v;
}
const opt = (p: Params, k: string, dflt: number): number => (typeof p[k] === 'number' && Number.isFinite(p[k]) ? p[k] : dflt);

/** a local point (x, y, z) turned by `yaw` about the plan origin, moved by (ox, oz), rounded to the lattice */
function place(x: number, y: number, z: number, yaw: number, ox: number, oz: number): Pt {
  const c = yaw ? dcos(yaw) : 1, s = yaw ? dsin(yaw) : 0;
  return [Math.round(ox + x * c - z * s), Math.round(y), Math.round(oz + x * s + z * c)];
}

/** a 32-bit seed for a sub-generator, drawn from the formation's Rng */
const subSeed = (rng: Rng) => Math.floor(rng.next() * 4294967296) >>> 0;

/** box: one axis or turned box. Params: w, d, h; x = 0, z = 0 (plan centre), y = 0 (bottom), yaw = 0 */
const box: Generator = (p) => {
  const w = Math.round(req(p, 'w', 'box')), d = Math.round(req(p, 'd', 'box')), h = Math.round(req(p, 'h', 'box'));
  const x0 = Math.round(opt(p, 'x', 0) - w / 2), z0 = Math.round(opt(p, 'z', 0) - d / 2), y0 = Math.round(opt(p, 'y', 0));
  return [boxForm([x0, y0, z0], [x0 + w, y0 + h, z0 + d], opt(p, 'yaw', 0))];
};

/** wedge: one convex ramp, w wide, rising from `base` at z = −d/2 to h at z = +d/2. Params: w, d, h; x, z, yaw = 0;
 *  base = −1 (buried one cell) */
const wedge: Generator = (p) => {
  const w = req(p, 'w', 'wedge'), d = req(p, 'd', 'wedge'), h = req(p, 'h', 'wedge');
  const yaw = opt(p, 'yaw', 0), ox = opt(p, 'x', 0), oz = opt(p, 'z', 0), b = opt(p, 'base', -1);
  const P = (x: number, y: number, z: number) => place(x, y, z, yaw, ox, oz);
  return [pointsForm([P(-w / 2, b, -d / 2), P(w / 2, b, -d / 2), P(-w / 2, b, d / 2), P(w / 2, b, d / 2), P(-w / 2, h, d / 2), P(w / 2, h, d / 2)])];
};

/** rock: one convex part on three seeded rings and a crown point (19 points before the hull). Params: w, d (base, full),
 *  h (top); lean = 0 (the top shifts along +x); x, z, yaw = 0; base = −1 */
const rock: Generator = (p, seed) => {
  const w = req(p, 'w', 'rock'), d = req(p, 'd', 'rock'), h = req(p, 'h', 'rock');
  const lean = opt(p, 'lean', 0), yaw = opt(p, 'yaw', 0), ox = opt(p, 'x', 0), oz = opt(p, 'z', 0), b = opt(p, 'base', -1);
  const rng = new Rng(seed), out: Pt[] = [];
  const ring = (n: number, rx: number, rz: number, y: number, shift: number, jit: number, sag: number) => {
    for (let i = 0; i < n; i++) {
      const a = ((i + 0.5 * rng.next()) / n) * TAU, r = 1 - jit * rng.next(), yy = y * (1 - sag * rng.next());
      out.push(place(shift + rx * r * dcos(a), yy, rz * r * dsin(a), yaw, ox, oz));
    }
  };
  ring(7, w / 2, d / 2, b, 0, 0.18, 0);
  ring(6, (w / 2) * 1.02, (d / 2) * 1.02, h * 0.45, lean * 0.45, 0.15, 0.12);
  ring(5, (w / 2) * 0.62, (d / 2) * 0.62, h, lean, 0.3, 0.12);
  out.push(place(lean, h, 0, yaw, ox, oz));
  return [pointsForm(out)];
};

/** slab: one convex plate, a seeded outline of n points from y to y + t. Params: w, d, t; y = 0; x, z, yaw = 0; n = 8
 *  (3–16); jit = 0.15 (share of the radius) */
const slab: Generator = (p, seed) => {
  const w = req(p, 'w', 'slab'), d = req(p, 'd', 'slab'), t = req(p, 't', 'slab');
  const y = opt(p, 'y', 0), yaw = opt(p, 'yaw', 0), ox = opt(p, 'x', 0), oz = opt(p, 'z', 0);
  const n = Math.max(3, Math.min(16, Math.round(opt(p, 'n', 8)))), jit = opt(p, 'jit', 0.15), rng = new Rng(seed), out: Pt[] = [];
  for (let i = 0; i < n; i++) {
    const a = ((i + 0.5 * rng.next()) / n) * TAU, r = 1 - jit * rng.next();
    const x = (w / 2) * r * dcos(a), z = (d / 2) * r * dsin(a);
    out.push(place(x, y, z, yaw, ox, oz), place(x, y + t, z, yaw, ox, oz));
  }
  return [pointsForm(out)];
};

/** chain: convex parts along a centreline from (x0, y0, z0) to (x1, y1, z1), one per segment: the hull of two rings of
 *  `sides` points across the line. Params: x0, z0, x1, z1, r; y0 = r, y1 = r; segs = 3 (1–8); r1 = r (the end radius);
 *  bend = 0 (sideways sag at the middle, toward the left of the line); arch = 0 (upward rise at the middle);
 *  wobble = 0 (seeded sideways jitter of the inner centreline points); sides = 6 (3–16); branches = 0 (each a chain of
 *  2 segments from a seeded point of the middle half, to the ground beside the line, `blen` long, default half the
 *  line) */
const chain: Generator = (p, seed) => {
  const x0 = req(p, 'x0', 'chain'), z0 = req(p, 'z0', 'chain'), x1 = req(p, 'x1', 'chain'), z1 = req(p, 'z1', 'chain'), r = req(p, 'r', 'chain');
  const y0 = opt(p, 'y0', r), y1 = opt(p, 'y1', r), r1 = opt(p, 'r1', r), bend = opt(p, 'bend', 0), arch = opt(p, 'arch', 0), wobble = opt(p, 'wobble', 0);
  const segs = Math.max(1, Math.min(8, Math.round(opt(p, 'segs', 3)))), sides = Math.max(3, Math.min(16, Math.round(opt(p, 'sides', 6))));
  const branches = Math.max(0, Math.round(opt(p, 'branches', 0)));
  const rng = new Rng(seed), L = Math.sqrt((x1 - x0) * (x1 - x0) + (z1 - z0) * (z1 - z0));
  if (L === 0) throw new Error('chain: the two ends share a plan point');
  const ux = (x1 - x0) / L, uz = (z1 - z0) / L, lx = uz, lz = -ux; // the line's plan direction and its left
  const centre = (t: number, side: number): [number, number, number] => {
    const k = 4 * t * (1 - t);
    return [x0 + (x1 - x0) * t + lx * (bend * k + side), y0 + (y1 - y0) * t + arch * k, z0 + (z1 - z0) * t + lz * (bend * k + side)];
  };
  const jit = Array.from({ length: segs + 1 }, (_, i) => (i === 0 || i === segs ? 0 : wobble * (rng.next() * 2 - 1)));
  const ringAt = (i: number): Pt[] => {
    const t = i / segs, [cx, cy, cz] = centre(t, jit[i]), rr = r + (r1 - r) * t, out: Pt[] = [];
    for (let k = 0; k < sides; k++) {
      const a = (k / sides) * TAU, s = rr * dcos(a), v = rr * dsin(a);
      out.push([Math.round(cx + lx * s), Math.round(cy + v), Math.round(cz + lz * s)]);
    }
    return out;
  };
  const parts: Part[] = [];
  for (let i = 0; i < segs; i++) parts.push(pointsForm([...ringAt(i), ...ringAt(i + 1)]));
  const blen = opt(p, 'blen', L / 2);
  for (let b = 0; b < branches; b++) {
    const t = 0.25 + 0.5 * rng.next(), [sx, sy, sz] = centre(t, 0), side = rng.next() < 0.5 ? -1 : 1, along = (rng.next() * 2 - 1) * 0.5;
    const dx = lx * side + ux * along, dz = lz * side + uz * along, dl = Math.sqrt(dx * dx + dz * dz);
    const rb = Math.max(1, (r + (r1 - r) * t) * 0.7);
    parts.push(...chain({ x0: sx, z0: sz, y0: sy, x1: sx + (dx / dl) * blen, z1: sz + (dz / dl) * blen, y1: rb, r: rb, r1: Math.max(1, rb * 0.7), segs: 2, sides }, subSeed(rng)));
  }
  return parts;
};

/** cluster: n rocks at seeded places inside a w × d footprint. Params: w, d, n (1–8), size (a rock's mean base width), h
 *  (its mean height); x, z = 0 */
const cluster: Generator = (p, seed) => {
  const w = req(p, 'w', 'cluster'), d = req(p, 'd', 'cluster'), size = req(p, 'size', 'cluster'), h = req(p, 'h', 'cluster');
  const n = Math.max(1, Math.min(8, Math.round(req(p, 'n', 'cluster')))), ox = opt(p, 'x', 0), oz = opt(p, 'z', 0);
  const rng = new Rng(seed), parts: Part[] = [];
  for (let i = 0; i < n; i++) {
    const rw = size * (0.6 + 0.6 * rng.next()), rd = size * (0.6 + 0.6 * rng.next()), rh = h * (0.5 + 0.6 * rng.next());
    const x = ox + (rng.next() - 0.5) * Math.max(0, w - rw), z = oz + (rng.next() - 0.5) * Math.max(0, d - rd), yaw = rng.next() * TAU;
    parts.push(...rock({ w: rw, d: rd, h: rh, x, z, yaw }, subSeed(rng)));
  }
  return parts;
};

/** terrace: `levels` plateaus stepping up along +z inside a w × d footprint, each a convex part from `base` to its top
 *  (level i at (i + 1) × rise) with a seeded front edge; ramp = 1 adds a wedge up to the first level. Params: w, d,
 *  levels (1–7), rise; jit = 0.15 (front-edge jitter, a share of a level's depth); run = 2 × rise (the ramp's length);
 *  x, z, yaw = 0; base = −1 */
const terrace: Generator = (p, seed) => {
  const w = req(p, 'w', 'terrace'), d = req(p, 'd', 'terrace'), rise = req(p, 'rise', 'terrace');
  const levels = Math.max(1, Math.min(7, Math.round(req(p, 'levels', 'terrace')))), jit = opt(p, 'jit', 0.15), run = opt(p, 'run', 2 * rise);
  const yaw = opt(p, 'yaw', 0), ox = opt(p, 'x', 0), oz = opt(p, 'z', 0), b = opt(p, 'base', -1), ramp = opt(p, 'ramp', 0) >= 1;
  const rng = new Rng(seed), depth = d / levels, parts: Part[] = [];
  const P = (x: number, y: number, z: number) => place(x, y, z, yaw, ox, oz);
  for (let i = 0; i < levels; i++) {
    const zf = -d / 2 + i * depth, top = (i + 1) * rise, plan: [number, number][] = [[-w / 2, d / 2], [w / 2, d / 2]];
    const k = 4; // front-edge points
    for (let j = 0; j < k; j++) plan.push([-w / 2 + (w * j) / (k - 1), zf + (i === 0 ? 0 : jit * depth * rng.next())]);
    parts.push(pointsForm(plan.flatMap(([x, z]) => [P(x, b, z), P(x, top, z)])));
  }
  if (ramp) parts.push(...wedge({ w, d: run, h: rise, x: 0, z: -d / 2 - run / 2, base: b }, 0).map((q) => (yaw || ox || oz ? turnPart(q, yaw, ox, oz) : q)));
  return parts;
};

/** a generated part's points turned and moved (rounded to the lattice); its form chosen again */
function turnPart(q: Part, yaw: number, ox: number, oz: number): Part {
  if (q.form === 'mesh') throw new Error('turnPart: a mesh is never generated');
  const pts: readonly (readonly number[])[] = q.form === 'convex' ? q.pts : [0, 1, 2, 3, 4, 5, 6, 7].map((c) => [c & 1 ? q.max[0] : q.min[0], c & 2 ? q.max[1] : q.min[1], c & 4 ? q.max[2] : q.min[2]]);
  return pointsForm(pts.map(([x, y, z]) => place(x, y, z, yaw, ox, oz)));
}

/** the registry */
export const GENERATORS: Readonly<Record<GeneratorId, Generator>> = { box, wedge, rock, slab, chain, cluster, terrace };

/** run a generator by id */
export function generate(id: GeneratorId, params: Params, seed: number): Part[] {
  const g = GENERATORS[id];
  if (!g) throw new Error(`generate: no generator \`${id}\``);
  return g(params, seed >>> 0);
}
