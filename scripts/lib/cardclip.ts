// The picture rule's measure (task TW2-P, docs/tasks/TW2-P.md Stage 0): the core of scripts/cardclip.ts, shared with
// tests/picturerule.test.ts (the pass marks on the card shader's CPU twin; docs/research/sprite-body-mismatch.md
// "Step 5: Validation plan"). For each Pokémon, site, camera distance, camera yaw (a full turn) and
// facing row, the opaque texels of the idle frame are placed where the card shader draws them (render/framing.ts
// cardPoint, its CPU twin) and each is tested against the world with the physics world's segment query (what the
// world's colliders hide, a stand-in for the drawn world's depth):
//   reference  the owner's rule (research Step 1.1 item 3): a texel is hidden exactly when the line from the lens to the
//              body point at the same height, at the same sideways offset clamped to the body's width, is blocked; the
//              height is clamped to the body's (from `EPS` above the feet to its class height)
//   axis       the card at its axis (before task TW1)
//   tw1        task TW1's rule (FRAMING.cardDepth): every texel pulled toward the lens by the footprint, at most half
//              the distance (the shipped rule)
//   cyl        Stage 1a: inside the body's width the pull is the front of the body's cylinder, sqrt(r² − s²); outside,
//              TW1's
//   w1         Stage 1b, the shipped picture rule (research W1; render/three/billboard.ts pictureRule, PICTURE.cardRule):
//              inside the body's rectangle, the cylinder's front; outside it, the occlusion of the body's edge or top
//              point at the same height and offset, read `edgePixels` inside the edge (at 1080p, the rig's 64° view);
//              hidden only where the world stands more than `tolerance` nearer; the rows below the feet are hidden
//              where the rule or TW1's depth hides them (PICTURE.cardRule.feet off, the shipped default)
//   w1f        the same with the feet switch on: the rows below the feet take the rule too
// slice = opaque texels hidden while their reference is visible; leak = visible while the reference is hidden; each as
// a share of the card's opaque texels, one share per pose; printed as p50 / p95 / p99 / max over the poses of a site
// and distance. `grazing`: at a wall site, the poses whose view runs within 30° of the wall's face (60–90° from its
// normal) with the lens on the body's side (the research's case A; the brief's stop line: 10 m).
import type { Box } from '../../tests/fixtures/testmaps';
import { testMap } from '../../tests/fixtures/testmaps';
import { createRun, disposeRun } from '../../src/sim/run';
import { RANGE } from '../../src/mods';
import { worldOf } from '../../src/sim/worldquery';
import { rigWorldFor } from '../../src/render/rigworld';
import { cardPoint } from '../../src/render/framing';
import { FRAMING } from '../../src/rules/framing';
import { followBack } from './restcamera';
import { partnerFootprint, partnerHeight } from '../../src/rules/sizing';
import { SPECIES_BY_ID } from '../../src/rules/species';
import { PROTOTYPE } from '../../src/rules/heroes';
import { PICTURE } from '../../src/rules/picture';
import { TEXELS_PER_METRE } from '../../src/assets/art';
import { frameAlpha, spriteOutline } from './silhouette';
import type { SimContext } from '../../src/sim/types';
import type { MeshWorld } from '../../src/sim/meshworld';

/** the test ground's frame set and the research's extremes (widest over footprint, narrowest), every size class */
export const DEFAULT_SPECIES = ['pichu', 'totodile', 'croconaw', 'tauros', 'feraligatr', 'avalugg', 'quilava', 'dugtrio', 'togetic', 'eelektross', 'mewtwo', 'magnemite'];
/** the reference's lowest point over the feet (m): a point on the ground is on the edge of being hidden by it */
const EPS = 0.05;
/** the shader's pixel at a depth: the rig's vertical view (64°) over 1080 rows */
const PX_PER_M = 1080 / (2 * Math.tan((32 * Math.PI) / 180));
/** at most about this many texels per card (a stride over the frame's texels) */
const SAMPLES = 160;
export const DISTANCES: (number | 'own')[] = ['own', 8, 10, 15];
export const VARIANTS = ['axis', 'tw1', 'cyl', 'w1', 'w1f'] as const;
export type Variant = typeof VARIANTS[number];

interface Site {
  name: string; ctx: () => SimContext;
  /** where the body stands (x, z), the height its support is read below, and the wall face beside it (a point on the
   *  face's plane and its normal toward the body) for the grazing subset */
  at: (foot: number) => [number, number]; ref: number; face?: { p: [number, number]; n: [number, number] };
  /** the lens stays under this height (a ceiling) */
  ceiling?: number;
  /** the species' sim height must be at most this (a ceiling it fits under) */
  fits?: (h: number) => boolean;
}

const runOf = (map: string) => createRun({ mode: RANGE, seed: 1, species: 'croconaw', ruleOverrides: { enemy: { despawnDistance: 1e9, holdRelocate: 1e9 }, world: { map, shapes: true } } as never });
const slab = (T: number): Box[] => [{ x0: -6, x1: 6, z0: 0, z1: T, top: 4.0, role: 'cover' }];
/** the kit takes a top or bottom only outside the size classes' height bands (src/rules/envelope.ts topFault) */
const DECKS: [number, number][] = [[1.45, 1.95], [2.05, 3.7], [3.7, 4.2]];
const deck = (bottom: number, top: number): Box[] => [{ x0: -20, x1: 20, z0: -20, z1: 20, top, bottom }];

export const SITES: Site[] = [
  // the slope's south wall on the shape test ground (TW1's `corner-wall`): face z 12.4, x -8 to -5.4, 2.2 m high
  { name: 'corner-wall', ctx: () => runOf('shapeground'), at: (f) => [-6.4, 12.4 - f - 0.02], ref: 1, face: { p: [-6.4, 12.4], n: [0, -1] } },
  // the range: the wall corner nearest the spawn (filled in at run time)
  { name: 'range-corner', ctx: () => runOf('range'), at: () => [0, 0], ref: 0, face: undefined },
  { name: 'open', ctx: () => runOf(testMap([], 40)), at: () => [0, 0], ref: 1 },
  // cover of each thickness between the lens and the body, the body hugging its far face
  ...[0.15, 0.3, 0.6].map((T): Site => ({ name: `cover-${T}`, ctx: () => runOf(testMap(slab(T), 40, [0, -10])), at: (f) => [0, T + f + 0.02], ref: 1, face: { p: [0, T], n: [0, 1] } })),
  // ceilings over the body: the lowest the body fits under with 10 cm to spare
  ...DECKS.map(([b, top], i, all): Site => ({ name: `ceiling-${b}`, ctx: () => runOf(testMap(deck(b, top), 40, [0, 30])), at: () => [0, 0], ref: b - 0.2, ceiling: b - 0.15, fits: (h) => h + 0.1 <= b && (i === 0 || h + 0.1 > all[i - 1][0]) })),
];

/** the range's wall corner nearest the spawn: a `wall` or `cliff` box over 2 m tall standing on the ground; the body 2
 *  cm off its south face, 0.6 m in from its west corner */
function rangeCorner(ctx: SimContext, site: Site) {
  const M = (ctx.world as unknown as MeshWorld).model, P = ctx.player;
  let best: { c: number[]; h: number[]; d: number } | null = null;
  for (const c of M.colliders) {
    if (c.shape !== 'box' || (c.role !== 'wall' && c.role !== 'cliff') || Math.abs(c.yaw ?? 0) > 1e-3) continue;
    const top = c.centre[1] + c.half[1], face = c.centre[2] - c.half[2];
    const g = (ctx.world as unknown as { height(x: number, z: number, y: number): number }).height(c.centre[0] - c.half[0] + 0.6, face - 1, 40);
    if (top - g < 2 || c.half[0] < 1.5) continue;
    const d = Math.hypot(c.centre[0] - P.x, face - P.z);
    if (!best || d < best.d) best = { c: c.centre, h: c.half, d };
  }
  if (!best) throw new Error('range-corner: no wall found');
  const x = best.c[0] - best.h[0] + 0.6, z = best.c[2] - best.h[2];
  site.at = (f) => [x, z - f - 0.02];
  site.face = { p: [x, z], n: [0, -1] };
  site.ref = 40;
}

/** the share at fraction `p` of a sorted list */
export const quantile = (a: number[], p: number) => (a.length ? a[Math.min(a.length - 1, Math.floor(p * a.length))] : NaN);

/** per pose, the share of a card's opaque texels: sliced (all), sliced above the feet, leaked */
export interface Tally { slice: number[]; above: number[]; leak: number[] }
export interface MeasureOptions {
  species: string[];
  /** the camera's yaw step (degrees) */
  yaw: number;
  /** the sites by name (all when empty) */
  sites?: string[];
  /** a texel stride (0: about SAMPLES a card) */
  stride?: number;
  distances?: (number | 'own')[];
  /** the picture rule's values (PICTURE.cardRule by default) */
  rule?: Partial<typeof PICTURE.cardRule>;
  log?: (line: string) => void;
}

/** Measure the variants at the sites: per `site|distance` (and `site|distance|grazing`), each variant's tallies */
export function measureCards(o: MeasureOptions): Map<string, Record<Variant, Tally>> {
  const K = { ...PICTURE.cardRule, ...(o.rule ?? {}) }, SPECIES = o.species, YAW = o.yaw, STRIDE0 = o.stride ?? 0, ONLY = o.sites ?? [];
  const log = o.log ?? (() => {}), DIST = o.distances ?? DISTANCES;
  const tallies = new Map<string, Record<Variant, Tally>>();
  const tally = (key: string) => {
    let t = tallies.get(key);
    if (!t) { t = Object.fromEntries(VARIANTS.map((v) => [v, { slice: [], above: [], leak: [] }])) as unknown as Record<Variant, Tally>; tallies.set(key, t); }
    return t;
  };
for (const site of SITES) {
  if (ONLY.length && !ONLY.includes(site.name)) continue;
  const ctx = site.ctx();
  try {
    if (site.name === 'range-corner') rangeCorner(ctx, site);
    const W = worldOf(ctx), Ph = ctx.physics!.worldFor(W), probe = rigWorldFor(ctx, (ctx.world as unknown as MeshWorld).model);
    const ground = (x: number, z: number, y: number) => Ph.bodySupportBelow(x, y, z);
    const clear = (e: number[], p: number[]) => W.segmentClear(e[0], e[1], e[2], p[0], p[1], p[2]);
    let poses = 0;
    for (const id of SPECIES) {
      const sp = SPECIES_BY_ID[id], o = spriteOutline(id);
      if (!sp || !o) continue;
      const r = partnerFootprint(sp, ctx.rules), H = partnerHeight(sp, ctx.rules);
      if (site.fits && !site.fits(H)) continue;
      const [x, z] = site.at(r), y = ground(x, z, site.ref);
      if (!Number.isFinite(y) || !ctx.physics!.bodyClear(ctx.world, x, y, z, r, H, 2e-3)) { log(`  ${site.name} ${id}: the body does not fit at (${x.toFixed(2)}, ${z.toFixed(2)})`); continue; }
      const a = [x, y, z], k = o.scale / TEXELS_PER_METRE;
      const follow = followBack(H, o.outline);
      for (let row = 0; row < 8; row++) {
        const fr = frameAlpha(id, 'idle', row);
        if (!fr) continue;
        // the opaque texels (the shader discards alpha under 0.5), a stride keeping about SAMPLES of them
        const opaque: [number, number][] = [];
        for (let j = 0; j < fr.h; j++) for (let i = 0; i < fr.w; i++) if (fr.alpha[j * fr.w + i] >= 128) opaque.push([(i + 0.5 - fr.ax) * k, (fr.ay - j - 0.5) * k]);
        const stride = STRIDE0 || Math.max(1, Math.round(opaque.length / SAMPLES));
        const S = opaque.filter((_, n) => n % stride === 0);
        for (let deg = 0; deg < 360; deg += YAW) {
          const yaw = (deg * Math.PI) / 180, dx = Math.sin(yaw), dz = Math.cos(yaw);
          for (const D0 of DIST) {
            let eye: number[];
            if (D0 === 'own') {
              // the own camera: the lens at the body's eye (0.8 × its height, the shape probes' fraction) and the arm
              // pulled in by the rig's own probe (render/rigworld.ts free)
              const ey = y + 0.8 * H, D = Math.min(follow, probe.free(x, ey, z, -dx, 0, -dz, follow));
              if (D < 0.5) continue;
              eye = [x - dx * D, ey, z - dz * D];
            } else {
              // a second viewer: a lens 1.2 m over the ground D m away (a medium Pokémon's), under any ceiling
              const ex = x - dx * D0, ez = z - dz * D0, g = ground(ex, ez, site.ceiling ?? 40);
              if (!Number.isFinite(g)) continue;
              eye = [ex, Math.min(g + 1.2, site.ceiling ?? Infinity), ez];
            }
            if (W.solidAt(eye[0], eye[1], eye[2])) continue;
            if (site.ceiling !== undefined && eye[1] > site.ceiling) continue;
            const view = { eye, yaw: Math.atan2(x - eye[0], z - eye[2]), viewPitch: 0 };
            const dist = Math.hypot(x - eye[0], y - eye[1], z - eye[2]);
            const rx = -Math.cos(view.yaw), rz = Math.sin(view.yaw);
            const shareOf = (pull: number) => Math.min(0.9, Math.max(0, Math.min(pull, FRAMING.cardDepth.most * dist) / dist));
            const pulled = (P: number[], pull: number) => { const s = shareOf(pull); return [P[0] + (eye[0] - P[0]) * s, P[1] + (eye[1] - P[1]) * s, P[2] + (eye[2] - P[2]) * s]; };
            const n = Object.fromEntries(VARIANTS.map((v) => [v, [0, 0, 0]])) as unknown as Record<Variant, [number, number, number]>;
            for (const [lx, ly] of S) {
              const P = cardPoint(view, a, lx, ly);
              const hy = P[1] - y, cl = Math.max(-r, Math.min(r, lx)), ch = Math.max(EPS, Math.min(H, hy));
              const ref = !clear(eye, [x + rx * cl, y + ch, z + rz * cl]);
              const inside = Math.abs(lx) <= r && hy >= EPS && hy <= H;
              const cylPull = Math.sqrt(Math.max(0, r * r - cl * cl));
              const tw1 = !clear(eye, pulled(P, r * FRAMING.cardDepth.pull));
              // the picture rule's test of a point: hidden where the world stands more than `tolerance` nearer than it
              const ruleHides = (Q: number[]) => { const d = Math.hypot(Q[0] - eye[0], Q[1] - eye[1], Q[2] - eye[2]), k = Math.max(0, 1 - K.tolerance / d); return !clear(eye, [eye[0] + (Q[0] - eye[0]) * k, eye[1] + (Q[1] - eye[1]) * k, eye[2] + (Q[2] - eye[2]) * k]); };
              const lim = Math.max(0, r - (K.edgePixels * dist) / PX_PER_M), ce = Math.max(-lim, Math.min(lim, lx));
              const rule = inside ? ruleHides(pulled(P, cylPull)) : ruleHides([x + rx * ce, y + ch, z + rz * ce]);
              const hid: Record<Variant, boolean> = {
                axis: !clear(eye, P),
                tw1,
                cyl: Math.abs(lx) <= r ? !clear(eye, pulled(P, cylPull)) : tw1,
                w1: hy < EPS ? tw1 || rule : rule,
                w1f: rule,
              };
              for (const v of VARIANTS) { if (hid[v] && !ref) { n[v][0]++; if (hy >= EPS) n[v][2]++; } if (!hid[v] && ref) n[v][1]++; }
            }
            const keys = [`${site.name}|${D0}`];
            if (site.face && D0 !== 'own') {
              const f = site.face, along = Math.abs(dx * f.n[0] + dz * f.n[1]) <= 0.5, side = (eye[0] - f.p[0]) * f.n[0] + (eye[2] - f.p[1]) * f.n[1] > 0;
              if (along && side) keys.push(`${site.name}|${D0}|grazing`);
            }
            for (const key of keys) { const t = tally(key); for (const v of VARIANTS) { t[v].slice.push(n[v][0] / S.length); t[v].above.push(n[v][2] / S.length); t[v].leak.push(n[v][1] / S.length); } }
            poses++;
          }
        }
      }
    }
    log(`${site.name}: ${poses} poses`);
  } finally { disposeRun(ctx); }
}
  return tallies;
}

