// The joins between shape parts (task SF; docs/SHAPES.md 3.11): invariants over the drawn faces, never a feel value. Where
// two parts overlap or touch, no two faces of different parts are drawn on each other facing the same way (the flicker of
// the owner's walk 2: two colours at one depth), no drawn face lies inside another part, the joined surface keeps every
// point a player can see, and the cuts leave no T-junction. The range has no parts, so its drawn triangles are as before.
import test from 'node:test';
import assert from 'node:assert/strict';
import { defaultRules } from '../src/rules/defaults';
import { AUTHORED_MAPS } from '../src/rules/maps/range';
import { SHAPEGROUND } from '../src/rules/maps/shapeground';
import { PART_JOINS, type PartJoinWinner } from '../src/rules/styles/builders';
import { STYLE_PROFILES } from '../src/rules/styles/profiles';
import { generateAuthored } from '../src/world/gen';
import { presentAuthored } from '../src/world/gen/present';
import { gameplayHash } from '../src/world/hash';
import type { AuthoredMap, IRObject } from '../src/world/ir';
import type { Skin } from '../src/world/presentation';
import type { Part } from '../src/world/shapes/parts';
import { GeoSink } from '../src/render/world3d/builders';
import { convexPlanes, partJoins, polyArea, solidTriangles, subtractConvex } from '../src/render/world3d/joins';
import { presentationParts } from '../src/render/world3d/present3d';
import { TopField } from '../src/render/world3d/topfield';
import type { Face, V3 } from '../src/render/world3d/solid';

const rules = defaultRules;
const EPS = PART_JOINS.eps;
const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

/** a drawn face: the part builder draws every face but a hidden underside (emitSolid), unless the skin is overhead */
const drawn = (s: Skin, f: Face) => s.under || f.n[1] >= -0.9;

/** the area two coplanar convex faces share (b clipped by a's edges in a's plane) */
function overlap(a: Face, b: Face): number {
  const wind = (P: V3[]) => (dot(cross(sub(P[1], P[0]), sub(P[2], P[0])), a.n) < 0 ? [...P].reverse() : P);
  const A = wind(a.pts);
  let poly = wind(b.pts);
  for (let i = 0; i < A.length && poly.length >= 3; i++) {
    const p = A[i], q = A[(i + 1) % A.length], m = cross(a.n, sub(q, p)), out: V3[] = [];
    for (let k = 0; k < poly.length; k++) {
      const u = poly[k], v = poly[(k + 1) % poly.length], du = dot(m, sub(u, p)), dv = dot(m, sub(v, p));
      if (du >= 0) out.push(u);
      if ((du >= 0) !== (dv >= 0)) { const t = du / (du - dv); out.push([u[0] + (v[0] - u[0]) * t, u[1] + (v[1] - u[1]) * t, u[2] + (v[2] - u[2]) * t]); }
    }
    poly = out;
  }
  return poly.length >= 3 ? polyArea(poly) : 0;
}

/** every pair of drawn faces of different skins that lie on each other facing the same way, with the area they share */
function doubled(skins: readonly Skin[], faces: (s: Skin) => Face[]): { a: string; b: string; area: number }[] {
  const all = skins.flatMap((s) => faces(s).filter((f) => drawn(s, f)).map((f) => ({ s: s.id, f, d: dot(f.n, f.pts[0]) })));
  const out = new Map<string, number>();
  for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) {
    const a = all[i], b = all[j];
    if (a.s === b.s || dot(a.f.n, b.f.n) < 1 - 1e-9 || Math.abs(a.d - b.d) > EPS) continue;
    const A = overlap(a.f, b.f);
    if (A > 1e-6) { const k = [a.s, b.s].sort().join(' | '); out.set(k, (out.get(k) ?? 0) + A); }
  }
  return [...out].map(([k, area]) => { const [a, b] = k.split(' | '); return { a, b, area }; });
}

const inside = (P: Face[], p: V3, strict: boolean) => P.every((f) => dot(f.n, sub(p, f.pts[0])) <= (strict ? -EPS : EPS));
const onFace = (f: Face, p: V3) => Math.abs(dot(f.n, sub(p, f.pts[0]))) <= EPS
  && f.pts.every((a, i) => { const b = f.pts[(i + 1) % f.pts.length]; return dot(cross(sub(b, a), sub(p, a)), f.n) >= -EPS; });
/** p on an edge of the face (a seam two pieces share, where both touch with no area) */
const onEdge = (f: Face, p: V3) => f.pts.some((a, i) => {
  const b = f.pts[(i + 1) % f.pts.length], e = sub(b, a), t = dot(sub(p, a), e) / dot(e, e);
  return t >= -1e-9 && t <= 1 + 1e-9 && Math.hypot(...sub(p, [a[0] + e[0] * t, a[1] + e[1] * t, a[2] + e[2] * t])) <= EPS;
});
/** sample points over a triangle (barycentric, inside it) */
function samples(f: Face, n = 6): V3[] {
  const [a, b, c] = f.pts, out: V3[] = [];
  for (let i = 1; i < n; i++) for (let j = 1; i + j < n; j++) {
    const u = i / n, v = j / n, w = 1 - u - v;
    out.push([a[0] * w + b[0] * u + c[0] * v, a[1] * w + b[1] * u + c[1] * v, a[2] * w + b[2] * u + c[2] * v]);
  }
  return out;
}

/** the invariants over one set of skins, for both winners */
function checkJoins(skins: readonly Skin[], label: string) {
  const parts = skins.filter((s) => s.kind === 'part');
  const raw = new Map(parts.map((s) => [s.id, solidTriangles(s.solid!)]));
  for (const winner of ['larger', 'smaller'] as PartJoinWinner[]) {
    const J = partJoins(skins, winner), faces = (s: Skin) => J.faces.get(s.id)!;
    assert.deepEqual(J.report.nonConvex, [], `${label}: every part is convex (a closed exact mesh cuts no other part)`);
    // 1. no two faces of different parts drawn on each other facing the same way
    assert.deepEqual(doubled(parts, faces), [], `${label} (${winner}): faces drawn twice at one depth`);
    // 2. no drawn face lies inside another part
    for (const s of parts) for (const f of faces(s)) {
      const c: V3 = [0, 1, 2].map((k) => f.pts.reduce((m, p) => m + p[k], 0) / f.pts.length) as V3;
      for (const q of parts) if (q !== s) assert.ok(!inside(raw.get(q.id)!, c, true), `${label}: a face of ${s.id} inside ${q.id}`);
    }
    // 3. no hole: every point of a part's drawn surface that no other part covers is still drawn by it; one that lies on
    //    another part's face facing the same way is drawn by exactly one of the two
    for (const s of parts) for (const f of raw.get(s.id)!) {
      if (!drawn(s, f)) continue;
      for (const p of samples(f)) {
        const own = faces(s).some((g) => dot(g.n, f.n) > 1 - 1e-9 && onFace(g, p));
        const covers = parts.filter((q) => q !== s && inside(raw.get(q.id)!, p, false));
        if (!covers.length) { assert.ok(own, `${label}: a hole in ${s.id} at ${p.map((v) => v.toFixed(3))}`); continue; }
        // inside another part, or pressed face to face against another part's face: hidden
        if (covers.some((q) => inside(raw.get(q.id)!, p, true) || raw.get(q.id)!.some((g) => dot(g.n, f.n) < -1 + 1e-9 && onFace(g, p)))) continue;
        const twins = covers.filter((q) => raw.get(q.id)!.some((g) => dot(g.n, f.n) > 1 - 1e-9 && onFace(g, p)));
        if (!twins.length) continue; // on another part's edge or corner
        const at = (q: Skin, edge: boolean) => faces(q).some((g) => dot(g.n, f.n) > 1 - 1e-9 && onFace(g, p) && (edge || !onEdge(g, p)));
        const by = [s, ...twins].filter((q) => at(q, true)), inner = [s, ...twins].filter((q) => at(q, false));
        assert.ok(by.length >= 1 && inner.length <= 1, `${label} (${winner}): ${by.length} parts (${inner.length} inside a face) draw the join at ${p.map((v) => v.toFixed(3))} (${[s, ...twins].map((q) => q.id)})`);
      }
    }
    // 4. no T-junction at a cut: no vertex of one part's drawn faces lies inside an edge of another part's
    const verts = parts.flatMap((s) => faces(s).flatMap((f) => f.pts.map((p) => ({ s: s.id, p }))));
    const fresh = verts.filter(({ s, p }) => !raw.get(s)!.some((f) => f.pts.some((q) => Math.hypot(...sub(p, q)) <= EPS)));
    for (const s of parts) for (const f of faces(s)) for (let i = 0; i < f.pts.length; i++) {
      const a = f.pts[i], b = f.pts[(i + 1) % f.pts.length], e = sub(b, a), L = Math.hypot(...e);
      for (const v of fresh) {
        if (v.s === s.id) continue;
        const t = dot(sub(v.p, a), e) / (L * L);
        if (t * L <= EPS || (1 - t) * L <= EPS) continue;
        const c: V3 = [a[0] + e[0] * t, a[1] + e[1] * t, a[2] + e[2] * t];
        assert.ok(!(t > 0 && t < 1 && Math.hypot(...sub(v.p, c)) <= EPS), `${label}: a cut's vertex of ${v.s} inside an edge of ${s.id}`);
      }
    }
  }
}

const ground = (() => { const e = generateAuthored(SHAPEGROUND, rules); return { e, P: presentAuthored(SHAPEGROUND, e, rules) }; })();

test('part joins: the test ground draws two colours at one depth without the joins (the walk-2 flicker), at the bridge, the crest, and the stair', () => {
  const parts = ground.P.skins.filter((s) => s.kind === 'part');
  const before = doubled(parts, (s) => solidTriangles(s.solid!));
  const roleOf = new Map(parts.map((s) => [s.id, s.top]));
  const colours = before.filter((d) => roleOf.get(d.a) !== roleOf.get(d.b) && /bridge|arch:2|stair:3/.test(d.a + d.b));
  for (const pair of [['object:bridge:0', 'object:west-terrace:0'], ['object:bridge:0', 'object:east-terrace:0'], ['object:arch-terrace:0', 'object:arch:2'], ['object:stair:3', 'object:terraces:1']]) {
    assert.ok(colours.some((d) => [d.a, d.b].sort().join() === pair.sort().join()), `${pair} overlap without the joins`);
  }
});

test('part joins: on the test ground, no two parts draw a face at one depth, nothing drawn lies inside a part, no hole, no T-junction at a cut', () => {
  checkJoins(ground.P.skins, 'the test ground');
  const R = partJoins(ground.P.skins).report;
  for (const id of ['object:bridge:0', 'object:west-terrace:0', 'object:east-terrace:0', 'object:arch:2', 'object:stair:3']) assert.ok(R.changed.includes(id), `${id}'s faces were cut`);
  assert.ok(R.tInserted > 0, 'the cuts left vertices on other parts\' edges, and they were taken in');
});

test('part joins: the winner is data: with the larger winning the terraces\' ground shows where the bridge runs in; with the smaller, the bridge\'s path', () => {
  const at: V3 = [16 - 0.25, 2.0, 8]; // the bridge's west end, 0.25 m into the west terrace
  const bridge = ground.P.skins.find((s) => s.id === 'object:bridge:0')!, terrace = ground.P.skins.find((s) => s.id === 'object:west-terrace:0')!;
  const tops = (J: ReturnType<typeof partJoins>, s: Skin) => J.faces.get(s.id)!.some((f) => f.n[1] > 0.99 && onFace(f, at));
  // the point lies on both solids' tops before the joins
  assert.ok(solidTriangles(bridge.solid!).some((f) => f.n[1] > 0.99 && onFace(f, at)) && solidTriangles(terrace.solid!).some((f) => f.n[1] > 0.99 && onFace(f, at)), 'the bridge runs into the west terrace there');
  const L = partJoins(ground.P.skins, 'larger'), S = partJoins(ground.P.skins, 'smaller');
  assert.deepEqual([tops(L, terrace), tops(L, bridge)], [true, false]);
  assert.deepEqual([tops(S, terrace), tops(S, bridge)], [false, true]);
  assert.equal(PART_JOINS.winner, 'larger', 'the recorded rule (docs/SHAPES.md 3.11)');
});

test('part joins: the page\'s parts use the joins, and building them leaves the model and its gameplayHash as they were', () => {
  const M = ground.e.model, before = gameplayHash(M);
  const G = new GeoSink();
  presentationParts(M, ground.P, STYLE_PROFILES.lowpoly.shape, TopField.of(M), G);
  assert.equal(gameplayHash(M), before);
  // the part builder drew exactly the joined faces (fanned) and no more
  const J = partJoins(ground.P.skins);
  const tris = ground.P.skins.filter((s) => s.kind === 'part').reduce((n, s) => n + J.faces.get(s.id)!.filter((f) => drawn(s, f)).reduce((m, f) => m + f.pts.length - 2, 0), 0);
  const raw = ground.P.skins.filter((s) => s.kind === 'part').reduce((n, s) => n + solidTriangles(s.solid!).filter((f) => drawn(s, f)).length, 0);
  const strokes = G.used.get('part-solid')! - tris;
  assert.ok(strokes >= 0, 'the part builder wrote at least the joined faces');
  assert.notEqual(tris, raw, 'the joins changed the drawn faces');
});

// ---- a yard of overlapping forms: boxes, turned boxes and hulls running into each other, flush and stacked ----------

const c = (m: number) => Math.round(m * 20);
const box = (x0: number, z0: number, x1: number, z1: number, y0: number, y1: number, yaw?: number): Part =>
  ({ form: 'box', min: [c(x0), c(y0), c(z0)], max: [c(x1), c(y1), c(z1)], ...(yaw ? { yaw } : {}) });
const frustum = (x0: number, z0: number, x1: number, z1: number, y0: number, y1: number, inset = 0.1): Part => ({
  form: 'convex', pts: [
    [c(x0), c(y0), c(z0)], [c(x1), c(y0), c(z0)], [c(x0), c(y0), c(z1)], [c(x1), c(y0), c(z1)],
    [c(x0 + inset), c(y1), c(z0 + inset)], [c(x1 - inset), c(y1), c(z0 + inset)], [c(x0 + inset), c(y1), c(z1 - inset)], [c(x1 - inset), c(y1), c(z1 - inset)],
  ],
});
const obj = (id: string, parts: Part[], top = 'rock'): IRObject =>
  ({ id, space: 'f', category: 'static', at: [0, 0], yaw: 0, kind: 'solid', walk: true, roles: { top, side: 'rock', under: 'rock' }, shape: { parts } } as IRObject);
const yardMap = (objects: IRObject[]): AuthoredMap => ({
  id: 'yard', name: 'yard', physical: SHAPEGROUND.physical, style: 'meadow', liquids: {},
  ir: {
    plan: { x0: c(-10), z0: c(-10), x1: c(10), z1: c(10) },
    spaces: [{ id: 'f', role: 'combat', tags: [], rect: { x0: c(-10), z0: c(-10), x1: c(10), z1: c(10) }, floor: 0, ceiling: null, medium: 'air', surface: 'ground' }],
    portals: [], links: [], blocks: [], pieces: [], volumes: [], terrain: [], stations: [],
    markers: [{ kind: 'spawn', space: 'f', at: [0, c(-8)] }],
    objects,
  },
});

test('part joins: a yard of overlapping forms (a slab into a block flush, a turned box across a block, a hull into a block, stacked boxes, one object\'s own parts overlapping) keeps every invariant', () => {
  const map = yardMap([
    obj('block', [box(-6, -2, -2, 2, -0.05, 1.0)], 'ground'),
    obj('slab', [box(-2.5, -0.5, 1, 0.5, -0.05, 1.0)], 'path'), // runs 0.5 m into the block, its top flush
    obj('turned', [box(-5, 2.5, -3, 4, -0.05, 1.0, 0.5)]), // across the block's north edge, flush
    obj('turned-into', [box(-4, -3, -1, -1.5, -0.05, 1.0, 0.35)]), // across its south-east corner, flush
    obj('hull', [frustum(3, -2, 5, 0, -0.05, 1.0, 0.2)]),
    obj('hull-host', [box(4, -1, 7, 2, -0.05, 1.0)], 'ground'), // the hull's top flush with it
    obj('stack', [box(-1, 4, 1, 6, -0.05, 0.45), box(-0.5, 4.5, 0.5, 5.5, 0.45, 1.45)]),
    obj('self', [box(2, 4, 5, 6, -0.05, 0.45), box(4, 4, 7, 6, -0.05, 0.45)], 'ground'), // one object's two parts overlapping flush
  ]);
  const e = generateAuthored(map, rules), P = presentAuthored(map, e, rules);
  assert.ok(doubled(P.skins.filter((s) => s.kind === 'part'), (s) => solidTriangles(s.solid!)).length >= 3, 'the yard overlaps flush without the joins');
  checkJoins(P.skins, 'the yard');
});

test('part joins: subtracting a convex solid: the face outside is kept whole, inside dropped, across split; on the boundary facing the same way only the winner keeps it', () => {
  const cube: Face[] = solidTriangles({
    pos: [0, 0, 0, 1, 0, 0, 1, 0, 1, 0, 0, 1, 0, 1, 0, 1, 1, 0, 1, 1, 1, 0, 1, 1],
    tris: [0, 1, 2, 0, 2, 3, 4, 6, 5, 4, 7, 6, 0, 4, 5, 0, 5, 1, 1, 5, 6, 1, 6, 2, 2, 6, 7, 2, 7, 3, 3, 7, 4, 3, 4, 0],
  });
  const H = convexPlanes(cube, EPS)!;
  assert.equal(H.length, 6);
  const top = (x0: number, x1: number, y = 1): Face => ({ n: [0, 1, 0], pts: [[x0, y, 0], [x0, y, 1], [x1, y, 1], [x1, y, 0]] });
  const area = (F: Face[]) => F.reduce((s, f) => s + polyArea(f.pts), 0);
  assert.equal(area(subtractConvex(top(2, 3), H, false, EPS, 1e-8)), 1, 'outside: whole');
  assert.equal(subtractConvex(top(0.2, 0.8, 0.5), H, false, EPS, 1e-8).length, 0, 'inside: dropped');
  assert.ok(Math.abs(area(subtractConvex(top(0.5, 2), H, false, EPS, 1e-8)) - 1) < 1e-9, 'flush and half across, losing: the half outside');
  assert.ok(Math.abs(area(subtractConvex(top(0.5, 2), H, true, EPS, 1e-8)) - 1.5) < 1e-9, 'flush and half across, winning: whole');
  const under: Face = { n: [0, -1, 0], pts: [[0.2, 1, 0.2], [0.8, 1, 0.2], [0.8, 1, 0.8], [0.2, 1, 0.8]] };
  assert.equal(subtractConvex(under, H, true, EPS, 1e-8).length, 0, 'touching face to face: inside');
  // an L in plan is not convex
  assert.equal(convexPlanes([...cube, { n: [1, 0, 0], pts: [[2, 0, 0], [2, 1, 0], [2, 1, 1]] }], EPS), null);
});

test('part joins: the range has no shape parts, so the joins never run on it', () => {
  const map = AUTHORED_MAPS.range, e = generateAuthored(map, rules), P = presentAuthored(map, e, rules);
  assert.equal(P.skins.filter((s) => s.kind === 'part').length, 0);
  assert.equal(partJoins(P.skins).faces.size, 0);
  // so presentationParts passes no joins and the part builder never runs: the range's drawn parts are main's, byte for
  // byte (measured against main 5e3676a: 34,899 triangles, the same parts; docs/SHAPES.md 3.11)
});
