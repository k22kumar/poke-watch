// The 3D range's readability lints (task G1b; docs/WORLDGEN3D.md Q12(d) class F, Q15.8, Q16.7, Q18.6, Q23.3): render-side,
// offline, never a generator gate. Each runs on the generated range at its fixed hour (11:00, the meadow binding) with
// the shipped profile, headless (no browser, no Rapier): the builders' parts and the model's colliders are intersected
// directly. tests/rangelint.test.ts gates them; scripts/rangelint.ts prints them.
//
//   topSide       Q23.3, mark 1: every top/side role pair the range draws (its muted variants too), ΔL* ≥ 12
//   affordance    Q16.7: the affordance groups the range draws read apart (not camouflaged against each other)
//   camouflage    Q18.6: the range's targets and the featured heroes against every resolved role they can stand before
//   phantomCover  Q15.8: rays at each gameplay-tier piece hit its drawn mesh within its tolerance of its proxy
//   concealment   Q15.8: what hides a body on screen blocks sight in the sim (per kind); dressing hides nothing
//
// Thresholds: mark 1's 12 (docs/looksheet), today's camouflage line (ΔL* < 12 and ΔE < 20; src/render/metrics.ts's until X1b-2 deleted it) and
// the proxies' tolerances are recorded. The rest are provisional (G1b, decided without asking): CAMO_SHARE and the
// concealment test's body points (LINT below).
import { authoredModel } from '../../src/world/gen';
import { presentAuthored } from '../../src/world/gen/present';
import { AUTHORED_MAPS } from '../../src/rules/maps/range';
import { ARCHETYPES } from '../../src/rules/archetypes';
import { defaultRules, type Rules } from '../../src/rules/defaults';
import { envelope } from '../../src/rules/envelope';
import { resolve, type ResolvedStyle } from '../../src/rules/styles/resolve';
import type { ShapeBlock } from '../../src/rules/styles/profiles';
import { bindingFor, hexRgb, type StyleRole } from '../../src/rules/styles/bindings';
import { LEDGE, WEAR } from '../../src/rules/styles/concept';
import type { Presentation } from '../../src/world/presentation';
import { KIT_TOLERANCE } from '../../src/rules/styles/builders';
import { RANGE_TARGETS } from '../../src/rules/targets';
import { FEATURED } from '../../src/rules/heroes';
import { lightAt, type LightUniforms } from '../../src/render/world3d/lighting';
import { faceTone, lstar, topSideGap } from '../../src/render/world3d/tones';
import { GeoSink, buildSkin, variantColour, type BuildCtx, type Part, type Variant } from '../../src/render/world3d/builders';
import { mutedSpaces, presentationParts } from '../../src/render/world3d/present3d';
import { unskinned } from '../../src/render/world3d/mesh';
import { TopField } from '../../src/render/world3d/topfield';
import { shapeRng } from '../../src/render/world3d/solid';
import type { WorldModel } from '../../src/world/model';
import type { Skin } from '../../src/world/presentation';
import { decodeDataUrl } from './png';
import { readFileSync } from 'node:fs';

type V3 = [number, number, number];

/** the provisional numbers of the lints that had none (G1b, D10; docs/RENDER3D.md "The 3D range") */
export const LINT = {
  /** mark 1 (docs/looksheet): a top's ΔL* over its sides */
  topSide: 12,
  /** today's camouflage line (render/metrics.ts's until X1b-2): a pixel is camouflaged at ΔL* < 12 and ΔE < 20 */
  camoL: 12, camoE: 20,
  /** a sprite is camouflaged against a role when this share of its opaque pixels is (provisional, from measurement) */
  camoShare: 0.5,
  /** concealment: a body is hidden on screen when at least this many of its five sample points are covered */
  hiddenPoints: 4,
};

export interface RangeLintCtx {
  model: WorldModel; skins: Skin[]; muted: Set<string>; S: ResolvedStyle; L: LightUniforms; field: TopField; parts: Part[]; rules: Rules;
  /** the affordance pairs known to fail on this binding (the map's own binding: AFFORDANCE_KNOWN; any other: none) */
  known: string[];
  /** the presentation the parts were built from (G1c: the concept language's dressing set differs) */
  presentation: Presentation;
}

/** the lints' inputs; `shape` overrides the profile's shape block (the shape sheet's variants; G1c: its `language` picks
 *  the builders and the dressing set), `o.art` the binding (G1c: the concept sheet's `basin`) */
export function rangeLintCtx(shape?: Partial<ShapeBlock>, o: { art?: string } = {}): RangeLintCtx {
  const rules = defaultRules as unknown as Rules, map = AUTHORED_MAPS.range, e = authoredModel(map, rules);
  const S = resolve('lowpoly', o.art ?? map.style, shape ? { overlay: { shape } } : {}), L = lightAt(S.time, S.time.hour), field = TopField.of(e.model);
  const P = presentAuthored(map, e, rules, S.shape.language);
  return { model: e.model, skins: P.skins, muted: mutedSpaces(P), S, L, field, parts: presentationParts(e.model, P, S.shape, field, undefined, S.topTreatment), rules, known: S.binding === bindingFor(map.style).id ? AFFORDANCE_KNOWN : [], presentation: P };
}

/** the concept sheet's variants as lint inputs (docs/looksheet/2026-12-02-concept): the control, the new binding alone,
 *  the new builders and dressing alone, and both */
export const CONCEPT_VARIANTS: Record<string, () => RangeLintCtx> = {
  'a-today': () => rangeLintCtx(),
  'b-colour': () => rangeLintCtx(undefined, { art: 'basin' }),
  'c-shape': () => rangeLintCtx({ language: 'concept', irregularity: 1, strokeDensity: WEAR.ceiling }),
  'd-concept': () => rangeLintCtx({ language: 'concept', irregularity: 1, strokeDensity: WEAR.ceiling }, { art: 'basin' }),
};

// ---- colour -------------------------------------------------------------------------------------------------------

const linToSrgb = (c: number) => (c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055);
/** CIE Lab of a linear RGB colour */
export function labLin(c: V3): V3 {
  const [R, G, B] = c;
  const X = (R * 0.4124 + G * 0.3576 + B * 0.1805) / 0.95047, Y = R * 0.2126 + G * 0.7152 + B * 0.0722, Z = (R * 0.0193 + G * 0.1192 + B * 0.9505) / 1.08883;
  const t = (v: number) => (v > 0.008856 ? Math.cbrt(v) : 7.787 * v + 16 / 116);
  return [116 * t(Y) - 16, 500 * (t(X) - t(Y)), 200 * (t(Y) - t(Z))];
}
const srgbLin = (c: number) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const camo = (a: V3, b: V3) => { const A = labLin(a), B = labLin(b); return Math.abs(A[0] - B[0]) < LINT.camoL && Math.hypot(A[0] - B[0], A[1] - B[1], A[2] - B[2]) < LINT.camoE; };
const dE = (a: V3, b: V3) => { const A = labLin(a), B = labLin(b); return { dL: Math.abs(A[0] - B[0]), dE: Math.hypot(A[0] - B[0], A[1] - B[1], A[2] - B[2]) }; };

/** a style whose `role` takes another base colour (a variant, a liquid) */
const withBase = (S: ResolvedStyle, role: StyleRole, base: [number, number, number]): ResolvedStyle => ({ ...S, roles: { ...S.roles, [role]: { ...S.roles[role], base } } });
const styleFor = (S: ResolvedStyle, role: StyleRole, v: Variant) => (v === 'base' ? S : withBase(S, role, variantColour(S.roles[role].base, v)));
const UP: V3 = [0, 1, 0], SIDES: V3[] = [[1, 0, 0], [-1, 0, 0], [0, 0, 1], [0, 0, -1]];
/** a role's drawn top tone and its darkest and brightest side tones (linear), in a variant */
function tones(C: RangeLintCtx, role: StyleRole, v: Variant = 'base', L: LightUniforms = C.L) {
  const S = styleFor(C.S, role, v);
  const sides = SIDES.map((n) => faceTone(S, L, role, n, 0, 0.5));
  return { top: faceTone(S, L, role, UP), sides };
}

// ---- 1. tops against sides (Q23.3) --------------------------------------------------------------------------------

export function topSide(C: RangeLintCtx) {
  const pairs = new Map<string, { top: StyleRole; side: StyleRole; variant: Variant }>();
  const add = (top: StyleRole, side: StyleRole, variant: Variant) => pairs.set(`${top}/${side}/${variant}`, { top, side, variant });
  // exposed tops only (Q23.3): a liquid space's floor is its bed, seen through the liquid, never exposed
  const liquidSpaces = new Set(C.model.spaces.filter((s) => s.medium !== 'air').map((s) => s.id));
  for (const s of C.skins) {
    if (s.kind === 'archetype' && ARCHETYPES[s.archetype!].kind === 'grate') continue; // a rail: no top to stand on
    if (s.kind === 'floor' && liquidSpaces.has(s.space)) continue;
    add(s.top, s.side, C.muted.has(s.space) ? 'muted' : 'base');
  }
  // the terrain patch (ground over cliff skirts), the canopies and the plates
  add('ground', 'cliff', 'base'); add('foliage', 'foliage', 'base'); add('plate', 'plate', 'base');
  // G1c, the concept language's top treatments (Q23.3): a top that hangs a lip of its own role over its side, a moss lip
  // or cap on a stone top, a log's cut ends under its pale top, the backdrop's ledges
  if (C.S.shape.language === 'concept') {
    for (const s of C.skins) {
      if (s.kind === 'archetype' || s.kind === 'ramp' || s.kind === 'stairs' || (s.kind === 'floor' && liquidSpaces.has(s.space))) continue;
      const v: Variant = C.muted.has(s.space) ? 'muted' : 'base';
      if (LEDGE.lipOwn.includes(s.top)) add(s.top, s.top, v);
      else if (C.S.topTreatment[s.top] === 'moss') { add('moss', s.side, v); add('moss', 'moss', v); }
    }
    if (C.S.topTreatment.rock === 'moss') add('moss', 'rock', 'base');
    add('endgrain', 'endgrain', 'base'); add('cliff', 'cliff', 'base');
  }
  const rows = [...pairs.values()].map(({ top, side, variant }) => {
    const S = styleFor(styleFor(C.S, top, variant), side, variant);
    const g = topSideGap(S, C.L, top, side);
    return { top, side, variant, gap: +g.gap.toFixed(1), shadowTop: +g.shadowTop.toFixed(1), pass: g.gap >= LINT.topSide };
  });
  return { id: 'topSide', threshold: `ΔL* ≥ ${LINT.topSide}`, pass: rows.every((r) => r.pass), rows };
}

// ---- 2. affordance groups (Q16.7) ---------------------------------------------------------------------------------

/** Q16.7's groups and Q16.7(b)'s cue set, as the range draws them: each member's drawn tone (a top for what is walked
 *  on, a side for what blocks) */
export const AFFORDANCE: Record<string, { roles: StyleRole[]; face: 'top' | 'side' }> = {
  walkable: { roles: ['ground', 'path', 'floor'], face: 'top' },
  blocking: { roles: ['cliff', 'wall'], face: 'side' },
  soil: { roles: ['soil'], face: 'top' },
  hazard: { roles: ['hazard'], face: 'top' },
  concealment: { roles: ['grass'], face: 'side' },
  // Q16.7(b)'s climbable cue: no surface draws it yet (the range's climbing wall waits for climb; ROADMAP F155)
  climbable: { roles: [], face: 'side' },
  'station cue': { roles: ['plate'], face: 'top' },
};

/** pairs known to fail, by identity, each waiting on a recorded decision: the meadow binding's soil (#c8ae80) against its
 *  path (#dcc596) and floor (#e8c890), transcribed from the tile tables (I2a), camouflaged at base colour (ΔE 8.5;
 *  ROADMAP F151, the owner's look question). A pair that starts to pass, or a new failure, fails the lint */
export const AFFORDANCE_KNOWN: string[] = ['walkable|soil'];

/** G1c: a thing drawn on a group's surfaces that shares the group's affordance (worn ground is walkable ground). It is
 *  compared with every other group in rows of its own, so it can never pass under its group's known pair (the brief:
 *  worn ground "must not read as `soil`"), and it is not compared with its own group */
export const AFFORDANCE_MEMBERS: Record<string, { role: StyleRole; of: string; face: 'top' | 'side' }> = {
  'worn ground': { role: 'worn', of: 'walkable', face: 'top' },
};

export function affordance(C: RangeLintCtx) {
  const drawn = new Set<string>([...C.parts.map((p) => p.role), ...C.model.surfaces.map((c) => c.role ?? '')]);
  // the range's ground cover between tiles: is `soil` drawn as a surface a body stands on? (the soft-soil pen's floor)
  const groups = Object.entries(AFFORDANCE).map(([id, g]) => ({ id, roles: g.roles.filter((r) => drawn.has(r)), face: g.face }));
  const liquid: V3 = (() => { const b = hexRgb(C.S.liquids.water.colour); return faceTone(withBase(C.S, 'bed', b), C.L, 'bed', UP); })();
  // each role in every variant the range draws it in (a waiting station's surfaces are muted while it waits)
  const variants = new Map<string, Set<Variant>>();
  for (const p of C.parts) if (p.variant !== 'stroke') { let s = variants.get(p.role); if (!s) variants.set(p.role, (s = new Set())); s.add(p.variant); }
  for (const c of C.model.surfaces) if (c.role && !variants.has(c.role)) variants.set(c.role, new Set(['base']));
  const toneOf = (g: (typeof groups)[number]): V3[] => g.roles.flatMap((r) => [...(variants.get(r) ?? ['base'])].flatMap((v) => { const t = tones(C, r, v as Variant); return g.face === 'top' ? [t.top] : t.sides; }));
  const G = [...groups.filter((g) => g.roles.length).map((g) => ({ id: g.id, tones: toneOf(g) })), { id: 'water', tones: [liquid] }];
  const rows: { a: string; b: string; minDL: number; minDE: number; pass: boolean }[] = [];
  for (let i = 0; i < G.length; i++) for (let j = i + 1; j < G.length; j++) {
    let mL = Infinity, mE = Infinity, ok = true;
    for (const x of G[i].tones) for (const y of G[j].tones) { const d = dE(x, y); mL = Math.min(mL, d.dL); mE = Math.min(mE, d.dE); if (camo(x, y)) ok = false; }
    rows.push({ a: G[i].id, b: G[j].id, minDL: +mL.toFixed(1), minDE: +mE.toFixed(1), pass: ok });
  }
  // the members (G1c): each against every group but its own, never exempt
  for (const [id, m] of Object.entries(AFFORDANCE_MEMBERS)) {
    if (!drawn.has(m.role)) continue;
    const mine = toneOf({ id, roles: [m.role], face: m.face });
    for (const g of G) {
      if (g.id === m.of) continue;
      let mL = Infinity, mE = Infinity, ok = true;
      for (const x of mine) for (const y of g.tones) { const d = dE(x, y); mL = Math.min(mL, d.dL); mE = Math.min(mE, d.dE); if (camo(x, y)) ok = false; }
      rows.push({ a: id, b: g.id, minDL: +mL.toFixed(1), minDE: +mE.toFixed(1), pass: ok });
    }
  }
  const notDrawn = groups.filter((g) => !g.roles.length).map((g) => g.id);
  const known = rows.filter((r) => !r.pass && C.known.includes(`${r.a}|${r.b}`)).map((r) => `${r.a}|${r.b}`);
  return { id: 'affordance', threshold: `no pair camouflaged (ΔL* < ${LINT.camoL} and ΔE < ${LINT.camoE}), but the known pairs`, pass: rows.every((r) => r.pass || known.includes(`${r.a}|${r.b}`)), rows, known, notDrawn };
}

// ---- 3. roster camouflage (Q18.6) ---------------------------------------------------------------------------------

let ART: Record<string, { art?: { atlas?: string } }> | null = null;
/** a species' opaque sprite pixels (linear RGB), sampled to at most `n` */
export function spritePixels(id: string, n = 4000): V3[] {
  ART ??= JSON.parse(readFileSync(new URL('../../src/content/art.json', import.meta.url), 'utf8')).species;
  const url = ART![id]?.art?.atlas;
  if (!url) return [];
  const { px } = decodeDataUrl(url), out: V3[] = [];
  const step = Math.max(1, Math.floor(px.length / 4 / (n * 4)));
  for (let i = 0; i < px.length; i += 4 * step) if (px[i + 3] > 128) out.push([srgbLin(px[i] / 255), srgbLin(px[i + 1] / 255), srgbLin(px[i + 2] / 255)]);
  return out;
}

/** `o` (EA2a, rules/actorlight.ts): the sprite's light over the actor light (`light`, per channel), the world's light
 *  (`L`, e.g. the sun removed for full shade) and the species (default: the range's targets and the featured heroes);
 *  without it, today's lint */
export function camouflage(C: RangeLintCtx, o: { light?: V3; L?: LightUniforms; species?: string[]; extraTops?: { name: string; base: [number, number, number] }[] } = {}) {
  const species = o.species ?? [...new Set([...RANGE_TARGETS.targets.map((t) => t.species), ...FEATURED])];
  // EA2b-R (F218): ground colours the environment base paints over the ground (soil, moss, a bank's bands, lush grass),
  // each linted as a ground top of that base colour under the same light
  const extra = (o.extraTops ?? []).map((x) => ({ name: x.name, ctx: { ...C, S: withBase(C.S, 'ground', x.base) } }));
  // what a body stands before on the range: the walked tops, the blocking and prop sides, tall grass, the plates
  const roles: { role: StyleRole; face: 'top' | 'side' }[] = [
    ...(['ground', 'path', 'floor', 'soil', 'endgrain', 'plate'] as StyleRole[]).map((role) => ({ role, face: 'top' as const })),
    ...(['cliff', 'wall', 'rock', 'trunk', 'foliage', 'grass', 'trim'] as StyleRole[]).map((role) => ({ role, face: 'side' as const })),
  ];
  // G1c: what the concept language adds under or behind a body: worn ground and moss caps, a moss lip
  const drawn = new Set<string>(C.parts.map((p) => p.role));
  if (drawn.has('worn')) roles.push({ role: 'worn', face: 'top' });
  if (drawn.has('moss')) roles.push({ role: 'moss', face: 'top' }, { role: 'moss', face: 'side' });
  const k = o.light ?? [1, 1, 1], actor = C.S.actor.map((a, c) => a * k[c]);
  const rows: { species: string; role: string; share: number; pass: boolean }[] = [];
  for (const sp of species) {
    const px = spritePixels(sp).map((c) => c.map((x, k) => x * actor[k]) as V3);
    if (!px.length) continue;
    for (const r of roles) {
      const t = tones(C, r.role, 'base', o.L ?? C.L), bg = r.face === 'top' ? [t.top] : t.sides;
      let worst = 0;
      for (const b of bg) { let k = 0; for (const p of px) if (camo(p, b)) k++; worst = Math.max(worst, k / px.length); }
      rows.push({ species: sp, role: `${r.role} ${r.face}`, share: +worst.toFixed(3), pass: worst < LINT.camoShare });
    }
    for (const x of extra) {
      const b = tones(x.ctx, 'ground', 'base', o.L ?? C.L).top;
      let k = 0; for (const p of px) if (camo(p, b)) k++;
      rows.push({ species: sp, role: `${x.name} top`, share: +(k / px.length).toFixed(3), pass: k / px.length < LINT.camoShare });
    }
  }
  return { id: 'camouflage', threshold: `under ${LINT.camoShare * 100} % of a sprite's pixels camouflaged against any role`, pass: rows.every((r) => r.pass), rows: rows.sort((a, b) => b.share - a.share), species };
}

// ---- ray casting over triangles and boxes --------------------------------------------------------------------------

interface Tri { a: V3; b: V3; c: V3; tag: string }
/** triangles bucketed on a 2 m grid in plan */
class TriGrid {
  readonly cell = 2;
  readonly cells = new Map<string, number[]>();
  stamp: Uint32Array; mark = 0;
  constructor(readonly tris: Tri[]) {
    tris.forEach((t, i) => {
      const x0 = Math.floor(Math.min(t.a[0], t.b[0], t.c[0]) / this.cell), x1 = Math.floor(Math.max(t.a[0], t.b[0], t.c[0]) / this.cell);
      const z0 = Math.floor(Math.min(t.a[2], t.b[2], t.c[2]) / this.cell), z1 = Math.floor(Math.max(t.a[2], t.b[2], t.c[2]) / this.cell);
      for (let x = x0; x <= x1; x++) for (let z = z0; z <= z1; z++) { const k = `${x},${z}`; let l = this.cells.get(k); if (!l) this.cells.set(k, (l = [])); l.push(i); }
    });
    this.stamp = new Uint32Array(tris.length);
  }
  /** the first hit t in (0, maxT) along o + t·d (unit d), skipping tags `skip` returns true for */
  first(o: V3, d: V3, maxT: number, skip?: (tag: string) => boolean): { t: number; tag: string } | null {
    this.mark++;
    let best = null as { t: number; tag: string } | null;
    for (let s = 0; s <= maxT + this.cell; s += this.cell / 2) {
      const tt = Math.min(s, maxT), x = Math.floor((o[0] + d[0] * tt) / this.cell), z = Math.floor((o[2] + d[2] * tt) / this.cell);
      for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) {
        const l = this.cells.get(`${x + dx},${z + dz}`);
        if (!l) continue;
        for (const i of l) {
          if (this.stamp[i] === this.mark) continue;
          this.stamp[i] = this.mark;
          const T = this.tris[i];
          if (skip?.(T.tag)) continue;
          const t = rayTri(o, d, T.a, T.b, T.c);
          if (t > 1e-4 && t < maxT && (!best || t < best.t)) best = { t, tag: T.tag };
        }
      }
      if (best && best.t < s - this.cell) break;
    }
    return best;
  }
}

function rayTri(o: V3, d: V3, a: V3, b: V3, c: V3): number {
  const e1 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], e2 = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
  const p = [d[1] * e2[2] - d[2] * e2[1], d[2] * e2[0] - d[0] * e2[2], d[0] * e2[1] - d[1] * e2[0]];
  const det = e1[0] * p[0] + e1[1] * p[1] + e1[2] * p[2];
  if (Math.abs(det) < 1e-12) return Infinity;
  const inv = 1 / det, s = [o[0] - a[0], o[1] - a[1], o[2] - a[2]], u = (s[0] * p[0] + s[1] * p[1] + s[2] * p[2]) * inv;
  if (u < 0 || u > 1) return Infinity;
  const q = [s[1] * e1[2] - s[2] * e1[1], s[2] * e1[0] - s[0] * e1[2], s[0] * e1[1] - s[1] * e1[0]], v = (d[0] * q[0] + d[1] * q[1] + d[2] * q[2]) * inv;
  if (v < 0 || u + v > 1) return Infinity;
  return (e2[0] * q[0] + e2[1] * q[1] + e2[2] * q[2]) * inv;
}

/** the ray's entry into a box (slab test), or Infinity */
function rayBox(o: V3, d: V3, min: V3, max: V3): number {
  let t0 = 0, t1 = Infinity;
  for (let k = 0; k < 3; k++) {
    if (Math.abs(d[k]) < 1e-12) { if (o[k] < min[k] || o[k] > max[k]) return Infinity; continue; }
    let a = (min[k] - o[k]) / d[k], b = (max[k] - o[k]) / d[k];
    if (a > b) [a, b] = [b, a];
    t0 = Math.max(t0, a); t1 = Math.min(t1, b);
    if (t0 > t1) return Infinity;
  }
  return t0;
}
const boxDist = (p: V3, min: V3, max: V3) => Math.hypot(...[0, 1, 2].map((k) => Math.max(min[k] - p[k], 0, p[k] - max[k])));
/** a point's distance to a box's surface (inside: to the nearest face) */
const surfDist = (p: V3, min: V3, max: V3) => { const out = boxDist(p, min, max); return out > 0 ? out : Math.min(...[0, 1, 2].flatMap((k) => [p[k] - min[k], max[k] - p[k]])); };

const trisOf = (pos: ArrayLike<number>, idx: ArrayLike<number>, tag: string, out: Tri[]) => {
  for (let t = 0; t < idx.length; t += 3) {
    const v = (i: number): V3 => [pos[idx[i] * 3], pos[idx[i] * 3 + 1], pos[idx[i] * 3 + 2]];
    out.push({ a: v(t), b: v(t + 1), c: v(t + 2), tag });
  }
};

// ---- 4. phantom cover (Q15.8) -------------------------------------------------------------------------------------

/** rays at each piece from outside its visible box, aimed into it: the drawn first hit lies within the piece's tolerance
 *  of its proxy's surface. Grates (a rail) are drawn open by kind (shots and sight pass) and are not compared; the tree's
 *  canopy is dressing above reach and is not the proxy's */
export function phantomCover(C: RangeLintCtx, raysPer = 48) {
  const ctx: BuildCtx = { shape: C.S.shape, field: C.field, muted: new Set(), topTreatment: C.S.topTreatment };
  const rows: { id: string; tol: number; rays: number; misses: number; worst: number; pass: boolean }[] = [];
  for (const s of C.skins) {
    if (s.kind === 'archetype' && ARCHETYPES[s.archetype!].kind === 'grate') continue;
    const G = new GeoSink();
    if (s.ramp) {
      // a ramp or a stair flight collides as its slope (Q3a): rays from above at points of its plan meet the drawn
      // surface within the kit tolerance of the slope's height there
      buildSkin(G, s, ctx);
      const tris: Tri[] = [];
      for (const p of G.parts.values()) trisOf(p.pos, p.idx, s.id, tris);
      const r = s.ramp, [x0, , z0] = s.min, [x1, , z1] = s.max, rnd = shapeRng(`cover:${s.id}`);
      const h = (x: number, z: number) => r.from + (r.to - r.from) * (r.rise === 'n' ? (z1 - z) / (z1 - z0) : r.rise === 's' ? (z - z0) / (z1 - z0) : r.rise === 'e' ? (x - x0) / (x1 - x0) : (x1 - x) / (x1 - x0));
      let misses = 0, worst = 0;
      for (let k = 0; k < raysPer; k++) {
        const x = x0 + 0.02 + (x1 - x0 - 0.04) * rnd(), z = z0 + 0.02 + (z1 - z0 - 0.04) * rnd(), o: V3 = [x, s.max[1] + 3, z];
        let best = Infinity;
        for (const T of tris) { const t = rayTri(o, [0, -1, 0], T.a, T.b, T.c); if (t > 0 && t < best) best = t; }
        if (best === Infinity) { misses++; continue; }
        worst = Math.max(worst, Math.abs(o[1] - best - h(x, z)));
      }
      rows.push({ id: s.id, tol: KIT_TOLERANCE, rays: raysPer, misses, worst: +worst.toFixed(4), pass: misses === 0 && worst <= KIT_TOLERANCE + 1e-6 });
      continue;
    }
    buildSkin(G, s, ctx);
    const tris: Tri[] = [];
    for (const p of G.parts.values()) if (!(s.archetype === 'tree' && p.role === 'foliage')) trisOf(p.pos, p.idx, s.id, tris);
    const tol = s.kind === 'archetype' ? ARCHETYPES[s.archetype!].tolerance : KIT_TOLERANCE;
    const y0 = s.under ? s.min[1] : s.base, min: V3 = [s.min[0], y0, s.min[2]], max: V3 = [s.max[0], s.max[1], s.max[2]];
    const rnd = shapeRng(`cover:${s.id}`);
    const dirs: V3[] = [[1, 0, 0], [-1, 0, 0], [0, 0, 1], [0, 0, -1], [0, 1, 0], ...(s.under ? [[0, -1, 0] as V3] : [])];
    let misses = 0, worst = 0, n = 0;
    for (let k = 0; k < raysPer; k++) {
      const f = dirs[k % dirs.length];
      // a point on that face of the box shrunk by the tolerance (the visual must cover it), and an origin 3 m out
      const q: V3 = [0, 1, 2].map((a) => (f[a] !== 0 ? (f[a] > 0 ? max[a] - tol : min[a] + tol) : min[a] + tol + (max[a] - min[a] - 2 * tol) * rnd())) as V3;
      if (q.some((v, a) => !(max[a] - min[a] > 2 * tol) && f[a] === 0 && Number.isFinite(v))) continue;
      const o: V3 = [q[0] + f[0] * 3 + (rnd() - 0.5) * 1.5, q[1] + f[1] * 3 + (rnd() - 0.5) * 1.5, q[2] + f[2] * 3 + (rnd() - 0.5) * 1.5];
      const L = Math.hypot(q[0] - o[0], q[1] - o[1], q[2] - o[2]), d: V3 = [(q[0] - o[0]) / L, (q[1] - o[1]) / L, (q[2] - o[2]) / L];
      if (rayBox(o, d, min, max) === Infinity) continue;
      n++;
      let best = Infinity;
      for (const T of tris) { const t = rayTri(o, d, T.a, T.b, T.c); if (t > 0 && t < best) best = t; }
      if (best === Infinity) { misses++; continue; }
      const hit: V3 = [o[0] + d[0] * best, o[1] + d[1] * best, o[2] + d[2] * best];
      worst = Math.max(worst, surfDist(hit, min, max));
    }
    rows.push({ id: s.id, tol, rays: n, misses, worst: +worst.toFixed(4), pass: misses === 0 && worst <= tol + 1e-6 });
  }
  return { id: 'phantomCover', threshold: 'every ray aimed into the shrunk proxy hits the drawn mesh, within the tolerance of the proxy\'s surface', pass: rows.every((r) => r.pass), rows };
}

// ---- 5. phantom concealment (Q15.8) -------------------------------------------------------------------------------

/** bodies at the range's markers and behind every piece, seen from lenses round them: a body the drawn world hides
 *  (LINT.hiddenPoints of five points covered) must be one the sim's sight is blocked from (a sight-blocking collider or
 *  a concealment volume between the lens and its eye), except within a tolerance of a sight-blocking proxy; and no
 *  dressing ever covers a point */
export function concealment(C: RangeLintCtx) {
  const M = C.model;
  // the drawn world: the builders' parts and the model's chunks they do not replace (the terrain patch, liquids are
  // see-through and left out)
  const drawn: Tri[] = [];
  for (const p of C.parts) if (p.layer !== 'backdrop') trisOf(p.pos, p.idx, `${p.layer}:${p.role}`, drawn);
  for (const c of unskinned(M, C.skins)) if (c.material !== 'liquid') trisOf(c.positions, c.indices, `world:${c.role}`, drawn);
  const DG = new TriGrid(drawn);
  // the sim's sight: sight-blocking boxes and trimeshes, and concealment volumes
  const boxes = M.colliders.filter((c) => c.shape === 'box' && c.blocksSight).map((c) => c.shape === 'box' ? { min: [c.centre[0] - c.half[0], c.centre[1] - c.half[1], c.centre[2] - c.half[2]] as V3, max: [c.centre[0] + c.half[0], c.centre[1] + c.half[1], c.centre[2] + c.half[2]] as V3 } : null!);
  for (const v of M.volumes) if (v.kind === 'concealment') boxes.push({ min: [...v.box.min], max: [...v.box.max] });
  const simTris: Tri[] = [];
  for (const c of M.colliders) if (c.shape === 'trimesh' && c.blocksSight) trisOf(c.positions, c.indices, 'sim', simTris);
  const SG = new TriGrid(simTris);
  const tolNear = (o: V3, d: V3, len: number) => {
    // the ray passes within 0.1 m (the largest tolerance) of a sight-blocking box: inside the visual envelope band
    for (let s = 0; s <= len; s += 0.1) { const p: V3 = [o[0] + d[0] * s, o[1] + d[1] * s, o[2] + d[2] * s]; if (boxes.some((b) => boxDist(p, b.min, b.max) < 0.1 + 1e-6)) return true; }
    return false;
  };
  const simBlocked = (o: V3, q: V3) => {
    const L = Math.hypot(q[0] - o[0], q[1] - o[1], q[2] - o[2]), d: V3 = [(q[0] - o[0]) / L, (q[1] - o[1]) / L, (q[2] - o[2]) / L];
    if (boxes.some((b) => { const t = rayBox(o, d, b.min, b.max); return t > 1e-4 && t < L - 1e-3; })) return true;
    return !!SG.first(o, d, L - 1e-3);
  };
  const onPiece = (x: number, z: number) => C.skins.some((s) => (s.kind === 'archetype' || s.kind === 'wall' || s.kind === 'cheek' || s.kind === 'roof') && x >= s.min[0] - 0.3 && x <= s.max[0] + 0.3 && z >= s.min[2] - 0.3 && z <= s.max[2] + 0.3);
  const inSolid = (p: V3) => M.colliders.some((c) => c.shape === 'box' && Math.abs(p[0] - c.centre[0]) < c.half[0] && Math.abs(p[1] - c.centre[1]) < c.half[1] && Math.abs(p[2] - c.centre[2]) < c.half[2]);
  // where bodies stand: the markers, and 1.4 m off each side of every archetype and block (where cover matters)
  const spots: [number, number][] = M.markers.filter((m) => m.kind !== 'body').map((m) => [m.position[0], m.position[2]]);
  for (const s of C.skins) if (s.kind === 'archetype' || s.kind === 'block') for (const f of SIDES) spots.push([(s.min[0] + s.max[0]) / 2 + f[0] * ((s.max[0] - s.min[0]) / 2 + 1.4), (s.min[2] + s.max[2]) / 2 + f[2] * ((s.max[2] - s.min[2]) / 2 + 1.4)]);
  const heights = [0.55, 1.2, 1.84];
  let pairs = 0, hiddenDrawn = 0, phantom = 0, dressingCovers = 0, banded = 0;
  const examples: string[] = [], covers: string[] = [];
  for (const [x, z] of spots) {
    const g = C.field.at(x, z);
    if (!Number.isFinite(g)) continue;
    for (const h of heights) {
      const feet: V3 = [x, g, z];
      if (inSolid([x, g + 0.1, z]) || inSolid([x, g + h * 0.8, z])) continue;
      const pts: V3[] = [[x, g + h * 0.8, z], [x, g + h * 0.98, z], [x, g + h * 0.5, z], [x + 0.25 * h, g + h * 0.5, z], [x - 0.25 * h, g + h * 0.5, z]];
      for (let k = 0; k < 8; k++) for (const dist of [3, 7]) for (const lh of [0.33, 1.6]) {
        const a = (k * Math.PI) / 4, lx = x + Math.cos(a) * dist, lz = z + Math.sin(a) * dist, lg = C.field.at(lx, lz);
        if (!Number.isFinite(lg)) continue;
        const lens: V3 = [lx, lg + lh, lz];
        // a lens stands where a body can: not on a piece's top (a rock, a tree, a wall), not inside anything
        if (inSolid(lens) || onPiece(lx, lz)) continue;
        pairs++;
        let covered = 0;
        const by: string[] = [];
        for (const q of pts) {
          const L = Math.hypot(q[0] - lens[0], q[1] - lens[1], q[2] - lens[2]), d: V3 = [(q[0] - lens[0]) / L, (q[1] - lens[1]) / L, (q[2] - lens[2]) / L];
          // a grate (a rail: role trim) is drawn open, as its kind lets sight through: its two bars and posts cover at
          // most about a fifth of its face (0.18 of 1.45 m in bars, 0.12 of every 1.5 m in posts), never a body
          const hit = DG.first(lens, d, L - 1e-3, (t) => t === 'world:trim');
          if (hit) {
            covered++; by.push(hit.tag);
            if (hit.tag.startsWith('dressing:') && !hit.tag.endsWith(':grass') && !DG.first(lens, d, L - 1e-3, (t) => t.startsWith('dressing:'))) {
              dressingCovers++;
              if (covers.length < 8) covers.push(`${hit.tag} ${hit.t.toFixed(2)} m from a lens at (${lens.map((v) => v.toFixed(2)).join(', ')}) toward (${q.map((v) => v.toFixed(2)).join(', ')})`);
            }
          }
        }
        if (covered < LINT.hiddenPoints) continue;
        hiddenDrawn++;
        if (simBlocked(lens, pts[0])) continue;
        const L = Math.hypot(pts[0][0] - lens[0], pts[0][1] - lens[1], pts[0][2] - lens[2]);
        if (tolNear(lens, [(pts[0][0] - lens[0]) / L, (pts[0][1] - lens[1]) / L, (pts[0][2] - lens[2]) / L], L)) { banded++; continue; }
        phantom++;
        if (examples.length < 8) examples.push(`body ${h} m at (${x.toFixed(1)}, ${z.toFixed(1)}) from (${lens.map((v) => v.toFixed(1)).join(', ')}): ${[...new Set(by)].join(' ')}`);
        void feet;
      }
    }
  }
  return { id: 'concealment', threshold: `no body hidden on screen (${LINT.hiddenPoints} of 5 points) that the sim sees, outside a proxy's tolerance band; dressing covers no point`, pass: phantom === 0 && dressingCovers === 0, pairs, hiddenDrawn, phantom, banded, dressingCovers, examples, covers };
}

export function rangeLints(C = rangeLintCtx()) {
  return { topSide: topSide(C), affordance: affordance(C), camouflage: camouflage(C), phantomCover: phantomCover(C), concealment: concealment(C) };
}

export { lstar };
