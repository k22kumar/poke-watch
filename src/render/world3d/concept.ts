// The `concept` shape language's skin builders (task G1c; docs/looksheet/2026-12-02-concept/STYLE_NOTES.md; numbers in
// src/rules/styles/concept.ts): the same pieces G1b's builders skin (builders.ts), drawn in the language of the owner's
// concept art. Pure arrays, no three. The rules are G1b's and hold by construction:
//   archetypes  a formation is a list of convex pieces; each is cut only between its outer hull (the proxy grown by the
//               archetype's tolerance) and its inner hull (the proxy shrunk by it), so it fills the one and stays inside
//               the other (Q15.7) whatever the numbers; extra masses (a shoulder, a root flare) are cut out of the outer
//               hull, so they stay inside it too
//   kit pieces  an exposed side is a row of stone blocks whose fronts lie within KIT_TOLERANCE of the collider's face;
//               a top keeps the collider's height exactly; a grass lip stands at most KIT_TOLERANCE proud
//   strokes     wear marks, ring strokes and caps lie on their face's plane (drawn with a depth offset), 3 cm in from
//               its edges
// Visual geometry never moves a model vertex. The dressing, the backdrop and the water are conceptdress.ts.
import { archetypeOf } from '../../rules/archetypes';
import type { StyleRole } from '../../rules/styles/bindings';
import { CONCEPT_DRESSING, KIT_TOLERANCE, type BuilderId } from '../../rules/styles/builders';
import { CANOPY_LAYERS, LEDGE, ROCK, WEAR, WOOD } from '../../rules/styles/concept';
import type { DressInstance } from '../../world/gen/dress';
import type { Skin } from '../../world/presentation';
import { SIDES, UP, blob, emitSolid, isTop, jitter, kitBox, type BuildCtx, type GeoSink, type Layer, type Variant } from './builders';
import { dressConcept } from './conceptdress';
import { boxSolid, cut, cutBetween, norm, pieceOfBox, shapeRng, solidPoints, type Box3, type ConvexPiece, type Face, type V3 } from './solid';
import type { TopField } from './topfield';

type Rnd = () => number;
const span = (r: readonly [number, number], t: number) => r[0] + (r[1] - r[0]) * t;
const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const add = (a: V3, b: V3, k = 1): V3 => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const neg = (a: V3): V3 => [-a[0], -a[1], -a[2]];
const reach = (P: V3[], n: V3) => P.reduce((m, p) => Math.max(m, dot(n, p)), -Infinity);
const centre = (P: V3[]): V3 => { const c: V3 = [0, 0, 0]; for (const p of P) { c[0] += p[0] / P.length; c[1] += p[1] / P.length; c[2] += p[2] / P.length; } return c; };
const areaOf = (f: Face) => { let s = 0; for (let i = 1; i + 1 < f.pts.length; i++) s += Math.hypot(...cross(sub(f.pts[i], f.pts[0]), sub(f.pts[i + 1], f.pts[0]))); return s / 2; };
const mutedOf = (s: Skin, C: BuildCtx): Variant => (C.muted.has(s.space) ? 'muted' : 'base');

/** is p (on the face's plane) inside the convex face, at least `inset` m from every edge? Either winding */
function within(f: Face, p: V3, inset: number): boolean {
  const c = centre(f.pts), P = f.pts;
  for (let i = 0; i < P.length; i++) {
    const a = P[i], e = sub(P[(i + 1) % P.length], a);
    let inw = norm(cross(f.n, e));
    if (dot(inw, sub(c, a)) < 0) inw = neg(inw);
    if (dot(sub(p, a), inw) < inset) return false;
  }
  return true;
}

// ---- strokes: wear marks and ring strokes (STYLE_NOTES 5, 8) ----------------------------------------------------------

/** a strip along a → b on the face's plane, `half` m to each side */
function strip(G: GeoSink, role: StyleRole, variant: Variant, f: Face, a: V3, b: V3, half: number, layer: Layer = 'world') {
  const d = norm(sub(b, a)), s = cross(f.n, d), P = G.part(role, layer, variant);
  G.quad(P, add(a, s, -half), add(b, s, -half), add(b, s, half), add(a, s, half), f.n);
}

/** how a mark is drawn on a role: a dark stroke on stone, pale cut wood on bark */
const markOn = (role: StyleRole): [StyleRole, Variant] => (role === 'trunk' ? ['endgrain', 'decal'] : [role, 'stroke']);

/**
 * Wear marks on a solid's steep faces (STYLE_NOTES 8): the shape block's stroke density is the ceiling, and a face takes
 * it times the wear field's value at the piece (C.wear), so most pieces take none. A mark set is a claw mark (three
 * parallel slashes) or a crack (one branching line from an edge inward). Every point of a mark lies on its face, 3 cm
 * in from its edges.
 */
export function wearMarks(G: GeoSink, faces: Face[], C: BuildCtx, key: string, at: [number, number], sideRole: StyleRole) {
  const w = C.wear?.(at[0], at[1]) ?? 0, density = C.shape.strokeDensity * w;
  if (!(density > 0)) return;
  const rnd = shapeRng(`wear:${key}`), [role, variant] = markOn(sideRole), inset = 0.03 + WEAR.half;
  for (const f of faces) {
    if (Math.abs(f.n[1]) > 0.5) continue;
    const A = areaOf(f);
    if (A < 0.2) continue;
    const sets = Math.min(2, Math.floor(A * density + rnd()));
    // the face's own axes: t level along it, b up it
    const t = norm(cross(UP, f.n)), b = cross(f.n, t), c = centre(f.pts);
    for (let k = 0; k < sets; k++) {
      // a point inside the face: a convex mix of its corners, pulled toward the middle
      const ws = f.pts.map(() => 0.4 + rnd()), sw = ws.reduce((x, y) => x + y, 0);
      const o: V3 = [0, 0, 0];
      f.pts.forEach((q, i) => { o[0] += (q[0] * ws[i]) / sw; o[1] += (q[1] * ws[i]) / sw; o[2] += (q[2] * ws[i]) / sw; });
      if (rnd() < 0.55) {
        // a claw mark: slashes running down across the face, each a shallow curve of two segments
        const a = 0.9 + 0.5 * rnd(), sg = rnd() < 0.5 ? 1 : -1, ca = Math.cos(a) * sg;
        const d0 = norm(add([t[0] * ca, t[1] * ca, t[2] * ca], b, -Math.sin(a))), perp = cross(f.n, d0), len = span(WEAR.claw.length, rnd());
        for (let j = 0; j < WEAR.claw.slashes; j++) {
          const off = (j - (WEAR.claw.slashes - 1) / 2) * WEAR.claw.gap, l = len * (0.8 + 0.3 * rnd());
          const p0 = add(add(o, perp, off), d0, -l / 2), p1 = add(add(p0, d0, l * 0.55), perp, 0.02), p2 = add(add(o, perp, off), d0, l / 2);
          if (![p0, p1, p2].every((q) => within(f, q, inset))) continue;
          strip(G, role, variant, f, p0, p1, WEAR.half); strip(G, role, variant, f, p1, p2, WEAR.half * 0.8);
        }
      } else {
        // a crack: from near an edge toward the middle, turning a little at each segment, with one branch
        const i = Math.floor(rnd() * f.pts.length), e0 = f.pts[i], e1 = f.pts[(i + 1) % f.pts.length], m = add(e0, sub(e1, e0), 0.25 + 0.5 * rnd());
        let p = add(m, sub(c, m), 0.12), head = norm(sub(c, m));
        const n = Math.round(span(WEAR.crack.segments, rnd())), branchAt = 1 + Math.floor(rnd() * (n - 1));
        for (let j = 0; j < n; j++) {
          const turn = (rnd() - 0.5) * 1.1, side = cross(f.n, head);
          head = norm(add([head[0] * Math.cos(turn), head[1] * Math.cos(turn), head[2] * Math.cos(turn)], side, Math.sin(turn)));
          const q = add(p, head, span(WEAR.crack.length, rnd()));
          if (!within(f, p, inset) || !within(f, q, inset)) break;
          strip(G, role, variant, f, p, q, WEAR.half * (1 - 0.12 * j));
          if (j === branchAt) {
            const bh = norm(add(head, side, rnd() < 0.5 ? 0.9 : -0.9)), r = add(p, bh, span(WEAR.crack.length, rnd()) * 0.7);
            if (within(f, r, inset)) strip(G, role, variant, f, p, r, WEAR.half * 0.7);
          }
          p = q;
        }
      }
    }
  }
}

/** ring strokes on a cut face (STYLE_NOTES 5: "a pale end with one or two ring strokes"): the face's outline drawn
 *  again inside it, smaller, about a point a little off its middle */
function ringStrokes(G: GeoSink, f: Face, rnd: Rnd, layer: Layer = 'world') {
  if (areaOf(f) < 0.08) return;
  const c0 = centre(f.pts), c = add(c0, sub(f.pts[Math.floor(rnd() * f.pts.length)], c0), 0.12 * rnd());
  const n = Math.round(span(WOOD.rings, rnd()));
  for (let r = 0; r < n; r++) {
    const k = n === 1 ? 0.5 : 0.36 + 0.34 * r;
    const ring = f.pts.map((p) => add(c, sub(p, c), k));
    for (let i = 0; i < ring.length; i++) strip(G, 'endgrain', 'stroke', f, ring[i], ring[(i + 1) % ring.length], 0.012, layer);
  }
}

// ---- rocks: a formation of convex pieces (STYLE_NOTES 3) -------------------------------------------------------------

/** a convex piece's side directions (its outer hull's steep faces) and its upright edges (pairs of side faces that
 *  share an edge): what the cuts are laid along, for a box and for any other convex hull alike */
function sidesOf(P: ConvexPiece): { dirs: V3[]; pairs: [V3, V3][] } {
  const S = P.outer.filter((f) => Math.abs(f.n[1]) < 0.5);
  const near = (a: V3, b: V3) => Math.abs(a[0] - b[0]) < 1e-6 && Math.abs(a[1] - b[1]) < 1e-6 && Math.abs(a[2] - b[2]) < 1e-6;
  const pairs: [V3, V3][] = [];
  for (let i = 0; i < S.length; i++) for (let j = i + 1; j < S.length; j++) {
    if (S[i].pts.filter((p) => S[j].pts.some((q) => near(p, q))).length >= 2) pairs.push([S[i].n, S[j].n]);
  }
  return { dirs: S.map((f) => f.n), pairs };
}

/**
 * One convex piece of a formation as faces (STYLE_NOTES 3): few large flat faces, a broad top plane with a slight tilt,
 * broad bevels, sides that lean and turn so no two are parallel, no symmetry, and a stepped shoulder where the envelope
 * allows. `irr` (the shape block's irregularity) scales every cut: 0 leaves the outer hull, 1 uses the whole envelope.
 * The main mass contains every inner point; the shoulder is cut out of the outer hull. Two pieces differ by `key`.
 */
export function formationFaces(P: ConvexPiece, key: string, irr: number): { main: Face[]; shoulder: Face[] | null; shoulderDir: V3 | null } {
  const rnd = shapeRng(`formation:${key}`), k = Math.max(0, Math.min(1, irr));
  const { dirs, pairs } = sidesOf(P), outer = P.outerPts, inner = P.innerPts;
  let F = P.outer;
  const go = (n: V3, f: number) => { F = cutBetween(F, n, outer, inner, k * f); };
  const sh = dirs.length && rnd() < ROCK.shoulder.chance ? Math.floor(rnd() * dirs.length) : -1;
  // upright corners, each leaning in toward the top
  for (const [a, b] of pairs) { const k2 = 0.55 + 0.9 * rnd(); go(jitter(rnd, [a[0] * k2 + b[0], ROCK.cornerLean * rnd(), a[2] * k2 + b[2]], 0.2), span(ROCK.corner, rnd())); }
  // sides: each leans in and turns by its own amount; the shoulder's side is cut upright at the inner hull, so the
  // shoulder stands proud of it
  const tall = reach(outer, UP) + reach(outer, [0, -1, 0]);
  dirs.forEach((d, i) => {
    if (i === sh) { go(d, 1); return; }
    // a plane through the inner hull's edge swings out by its lean times the piece's height and its turn times its
    // width: together less than the depth it was moved in from the outer hull, so it cuts the whole side and leaves no
    // strip of the outer hull's own upright face (two such strips would be parallel)
    const t: V3 = [-d[2], 0, d[0]], f = span(ROCK.side, rnd()), room = k * f * (reach(outer, d) - reach(inner, d)), wide = reach(outer, t) + reach(outer, neg(t));
    const lean = Math.min(span(ROCK.lean, rnd()), (0.55 * room) / Math.max(tall, 1e-6)), turn = Math.min(ROCK.turn, (0.4 * room) / Math.max(wide, 1e-6)) * (rnd() < 0.5 ? -1 : 1) * (0.5 + 0.5 * rnd());
    go([d[0] + t[0] * turn, lean, d[2] + t[2] * turn], f);
  });
  // broad bevels from the top down some of the sides
  const order = dirs.map((_, i) => i), nb = Math.round(span(ROCK.bevels, rnd()));
  for (let i = order.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [order[i], order[j]] = [order[j], order[i]]; }
  for (const i of order.slice(0, nb)) go(jitter(rnd, [dirs[i][0], span(ROCK.bevelUp, rnd()), dirs[i][2]], 0.18), span(ROCK.bevel, rnd()));
  // top corners: a facet where two bevels meet
  for (const [a, b] of pairs) if (rnd() < 0.7) go(jitter(rnd, [a[0] + b[0], 1.1 + 0.5 * rnd(), a[2] + b[2]], 0.25), span(ROCK.topCorner, rnd()));
  // an undercut foot on some sides
  dirs.forEach((d, i) => { if (i !== sh && rnd() < ROCK.foot.chance) go(jitter(rnd, [d[0], -span(ROCK.foot.down, rnd()), d[2]], 0.15), span(ROCK.foot.depth, rnd())); });
  // the top plane's tilt: it drops a share q of the envelope's depth across the piece, toward a bearing of its own. A
  // plane moved in by q and no steeper than q × depth ÷ width lies under the whole of the outer hull's top, so no level
  // strip of that top is left
  const az = rnd() * Math.PI * 2, h: V3 = [Math.cos(az), 0, Math.sin(az)], q = k * span(ROCK.topTilt, rnd());
  const across = reach(outer, h) + reach(outer, neg(h)), slope = (0.98 * q * (reach(outer, UP) - reach(inner, UP))) / Math.max(across, 1e-6);
  if (q > 0) F = cutBetween(F, [h[0] * slope, 1, h[2] * slope], outer, inner, q);

  let shoulder: Face[] | null = null;
  if (sh >= 0 && k > 0.3) {
    const d = dirs[sh], t: V3 = [-d[2], 0, d[0]];
    const dOut = reach(outer, d), dIn = reach(inner, d), back = dOut - k * (dOut - dIn);
    const y0 = -reach(outer, [0, -1, 0]), y1 = reach(inner, UP), top = y0 + (y1 - y0) * span(ROCK.shoulder.height, rnd());
    const t0 = -reach(inner, neg(t)), t1 = reach(inner, t), len = (t1 - t0) * span(ROCK.shoulder.span, rnd()), from = t0 + (t1 - t0 - len) * rnd();
    // the part of the outer hull beyond the main mass's side, below `top`, over `len` of the side
    let S = cut(cut(cut(cut(P.outer, neg(d), -back), UP, top), t, from + len), neg(t), -from);
    if (S.length >= 4 && dOut - back > 0.02) {
      // its own cuts, between its hull and a smaller copy of it: a bevel down its front, cut ends, a leaning front, a tilt
      const sp = solidPoints(S), c = centre(sp), si = sp.map((p) => add(c, sub(p, c), 0.5));
      const cs = (n: V3, f: number) => { S = cutBetween(S, n, sp, si, f); };
      cs(jitter(rnd, [d[0], 0.8 + 0.6 * rnd(), d[2]], 0.2), 0.45 + 0.5 * rnd());
      cs(jitter(rnd, [t[0] + d[0] * 0.7, 0.15 * rnd(), t[2] + d[2] * 0.7], 0.2), 0.35 + 0.6 * rnd());
      cs(jitter(rnd, [-t[0] + d[0] * 0.7, 0.15 * rnd(), -t[2] + d[2] * 0.7], 0.2), 0.35 + 0.6 * rnd());
      cs([d[0], 0.1 + 0.12 * rnd(), d[2]], 0.2 + 0.5 * rnd());
      cs([t[0] * 0.12 * (rnd() * 2 - 1), 1, t[2] * 0.12 * (rnd() * 2 - 1)], 0.2 + 0.5 * rnd());
      shoulder = S;
    }
  }
  return { main: F, shoulder, shoulderDir: shoulder ? dirs[sh] : null };
}

/** a moss cap on a solid's top face (STYLE_NOTES 3: "rocks beside water or under trees carry a green tint on their
 *  top"): the top's outline drawn again inside it, smaller and uneven, as a decal on the face's plane */
function mossCap(G: GeoSink, faces: Face[], rnd: Rnd, cover: number) {
  const top = faces.filter((f) => isTop(f.n)).sort((a, b) => areaOf(b) - areaOf(a))[0];
  if (!top || areaOf(top) < 0.25) return;
  const c0 = centre(top.pts), c = add(c0, sub(top.pts[Math.floor(rnd() * top.pts.length)], c0), 0.25 * rnd());
  // two points to an edge, each at its own share of the way out: an uneven outline, star-shaped about c
  const ring: V3[] = [];
  top.pts.forEach((p, i) => { const q = top.pts[(i + 1) % top.pts.length]; ring.push(add(c, sub(p, c), cover * (0.85 + 0.15 * rnd())), add(c, sub(add(p, sub(q, p), 0.5), c), cover * (0.7 + 0.3 * rnd()))); });
  const P = G.part('moss', 'world', 'decal');
  for (let i = 0; i < ring.length; i++) G.face(P, { n: top.n, pts: [c, ring[i], ring[(i + 1) % ring.length]] });
}

function formationSkin(G: GeoSink, s: Skin, C: BuildCtx) {
  const A = archetypeOf(s.archetype!), variant = mutedOf(s, C), y0 = s.under ? s.min[1] : s.base;
  // today the list is the archetype's proxy boxes, one skin to a box; a formation's pieces share its seed
  const key = `${s.piece ?? s.id}:${s.part ?? 0}`, pieces: ConvexPiece[] = [pieceOfBox([s.min[0], y0, s.min[2]], s.max, A.tolerance)];
  const at: [number, number] = [(s.min[0] + s.max[0]) / 2, (s.min[2] + s.max[2]) / 2];
  pieces.forEach((P, i) => {
    const { main, shoulder, shoulderDir } = formationFaces(P, `${key}:${i}`, C.shape.irregularity);
    emitSolid(G, main, s.top, s.side, 'world', variant);
    // the shoulder's back lies in the main mass: not drawn
    const sh = shoulder && shoulderDir ? shoulder.filter((f) => dot(f.n, shoulderDir) > -0.9) : [];
    emitSolid(G, sh, s.top, s.side, 'world', variant);
    const rnd = shapeRng(`moss:${key}:${i}`);
    if (variant === 'base' && C.topTreatment?.[s.top] === 'moss' && rnd() < ROCK.moss.chance) mossCap(G, main, rnd, span(ROCK.moss.cover, rnd()));
    wearMarks(G, [...main, ...sh], C, `${key}:${i}`, at, s.side);
  });
}

// ---- kit pieces as natural stone and earth (STYLE_NOTES 4) -----------------------------------------------------------

interface Run { a0: number; a1: number; low: number }

/** the stretches of a box's side where the surface beside it is lower than its top (so the side shows), each with the
 *  height it shows from. Sampled on the top field every half metre, 0.3 m out; a box's own corner marks the corner
 *  cells of the field, so an end sample takes its neighbour's answer */
function exposedRuns(F: TopField, s: Skin, dir: V3, y0: number): Run[] {
  const alongX = dir[0] === 0, [t0, t1] = alongX ? [s.min[0], s.max[0]] : [s.min[2], s.max[2]], top = s.max[1], off = 0.3;
  const n = Math.max(1, Math.round((t1 - t0) / 0.5)), step = (t1 - t0) / n;
  const hAt = (u: number) => (alongX ? F.at(u, dir[2] > 0 ? s.max[2] + off : s.min[2] - off) : F.at(dir[0] > 0 ? s.max[0] + off : s.min[0] - off, u));
  const h = Array.from({ length: n }, (_, i) => hAt(t0 + (i + 0.5) * step));
  const open = h.map((v) => !Number.isFinite(v) || v < top - 0.1);
  if (n >= 3) { open[0] = open[1]; open[n - 1] = open[n - 2]; h[0] = h[1]; h[n - 1] = h[n - 2]; }
  const out: Run[] = [];
  for (let i = 0; i < n; i++) {
    if (!open[i]) continue;
    let j = i, low = Infinity;
    while (j < n && open[j]) { low = Math.min(low, Number.isFinite(h[j]) ? h[j] : y0); j++; }
    out.push({ a0: t0 + i * step, a1: t0 + j * step, low: Math.max(y0, low) });
    i = j;
  }
  return out;
}

function stoneKit(G: GeoSink, s: Skin, C: BuildCtx) {
  const variant = mutedOf(s, C), t = KIT_TOLERANCE, y0 = s.under ? s.min[1] : s.base, top = s.max[1];
  const w = s.max[0] - s.min[0], d = s.max[2] - s.min[2];
  const runs = SIDES.map((dir) => exposedRuns(C.field, s, dir, y0).filter((r) => top - Math.max(y0, r.low - 0.05) >= 0.1 && r.a1 - r.a0 >= 0.3));
  // a thin piece, or one with no side showing, is drawn as it collides (G1b's box, with none of its even strokes)
  if (Math.min(w, d) < 6 * t || !runs.some((r) => r.length)) { kitBox(G, s, { ...C, shape: { ...C.shape, strokeDensity: 0 } }); return; }
  const rnd = shapeRng(`ledge:${s.id}`);
  const topPart = G.part(s.top, 'world', variant), sidePart = G.part(s.side, 'world', variant);
  // the top, inset by the tolerance on every side (the edge bands are drawn with their sides), and an overhead slab's
  // underside
  G.quad(topPart, [s.min[0] + t, top, s.min[2] + t], [s.min[0] + t, top, s.max[2] - t], [s.max[0] - t, top, s.max[2] - t], [s.max[0] - t, top, s.min[2] + t], UP);
  if (s.under) G.quad(sidePart, [s.min[0], y0, s.min[2]], [s.max[0], y0, s.min[2]], [s.max[0], y0, s.max[2]], [s.min[0], y0, s.max[2]], [0, -1, 0]);
  const lipOwn = LEDGE.lipOwn.includes(s.top), lipMoss = !lipOwn && C.topTreatment?.[s.top] === 'moss';
  SIDES.forEach((dir, si) => {
    const alongX = dir[0] === 0, sgn = dir[0] + dir[2], face = alongX ? (sgn > 0 ? s.max[2] : s.min[2]) : sgn > 0 ? s.max[0] : s.min[0];
    const [t0, t1] = alongX ? [s.min[0], s.max[0]] : [s.min[2], s.max[2]], tang: V3 = alongX ? [1, 0, 0] : [0, 0, 1];
    /** a point of this side: `u` along it, `y` up, `depth` out from the collider's face */
    const at = (u: number, y: number, depth: number): V3 => (alongX ? [u, y, face + sgn * depth] : [face + sgn * depth, y, u]);
    /** a stretch with no cladding: the edge band of the top, and the side as it collides */
    const plain = (a0: number, a1: number, from: number, to: number, band: boolean) => {
      if (a1 - a0 < 1e-6) return;
      if (band) G.quad(topPart, at(a0, top, -t), at(a1, top, -t), at(a1, top, 0), at(a0, top, 0), UP);
      if (to - from > 1e-6) G.quad(sidePart, at(a0, from, 0), at(a1, from, 0), at(a1, to, 0), at(a0, to, 0), dir);
    };
    let u = t0;
    for (const r of runs[si]) {
      plain(u, r.a0, y0, top, true);
      u = r.a1;
      const low = Math.max(y0, r.low - 0.05), H = top - low;
      // the hidden part under the run, as it collides
      plain(r.a0, r.a1, y0, low, false);
      const lip = lipOwn || (lipMoss && rnd() < LEDGE.lip.mossShare), lipRole: StyleRole = lipOwn ? s.top : 'moss';
      // the blocks: columns along the run, bands up it
      const L = r.a1 - r.a0, nc = Math.max(1, Math.round(L / span(LEDGE.block, 0.5)));
      const ws = Array.from({ length: nc }, () => span(LEDGE.block, rnd())), sw = ws.reduce((x, y) => x + y, 0);
      const nb = H > LEDGE.three ? 3 : H > LEDGE.two ? 2 : 1;
      let ua = r.a0;
      for (let c = 0; c < nc; c++) {
        const ub = c === nc - 1 ? r.a1 : ua + (ws[c] / sw) * L;
        const ys = Array.from({ length: nb + 1 }, (_, j) => (j === 0 ? low : j === nb ? top : low + H * (j / nb + ((rnd() - 0.5) * 2 * LEDGE.joint) / nb)));
        for (let j = 0; j < nb; j++) {
          const upper = j === nb - 1, dmax = upper && lip ? t * 0.5 : t;
          const corners = (depth: number): V3[] => [at(ua, ys[j], depth), at(ub, ys[j], depth), at(ua, ys[j + 1], depth), at(ub, ys[j + 1], depth)];
          const outer = [...corners(-t), ...corners(dmax)], inner = [...corners(-t), ...corners(-t + 0.012)];
          const mn: V3 = [Math.min(...outer.map((p) => p[0])), ys[j], Math.min(...outer.map((p) => p[2]))], mx: V3 = [Math.max(...outer.map((p) => p[0])), ys[j + 1], Math.max(...outer.map((p) => p[2]))];
          let F = boxSolid({ min: mn, max: mx });
          const cb = (n: V3, f: number) => { F = cutBetween(F, n, outer, inner, f); };
          // the front: its own turn and lean; then narrow bevels on its two upright joints and its top edge
          cb(add(add(dir, tang, LEDGE.turn * (rnd() * 2 - 1)), UP, span(LEDGE.lean, rnd())), 0.15 + 0.8 * rnd());
          cb(add(dir, tang, 0.8 + 0.5 * rnd()), 0.3 + 0.6 * rnd());
          cb(add(dir, tang, -(0.8 + 0.5 * rnd())), 0.3 + 0.6 * rnd());
          if (!(upper && lip)) cb(add(dir, UP, upper ? 0.8 + 0.6 * rnd() : 1.2 + rnd()), 0.3 + 0.6 * rnd());
          for (const f of F) {
            if (dot(f.n, dir) < -0.9) continue; // its back, inside the piece
            if (f.n[1] < -0.9 && !(s.under && j === 0)) continue;
            if (upper && lip && f.n[1] > 0.9) continue; // under the lip's band
            G.face(isTop(f.n) && upper ? topPart : sidePart, f);
          }
          wearMarks(G, F.filter((f) => dot(f.n, dir) > 0.7), C, `${s.id}:${si}:${c}:${j}`, alongX ? [(ua + ub) / 2, face] : [face, (ua + ub) / 2], s.side);
        }
        ua = ub;
      }
      if (lip) {
        // the lip: the top's edge band out to an uneven line, and a hanging band with pointed lobes
        const LP = G.part(lipRole, 'world', variant), cap = LEDGE.lip.cap * H;
        let ka = r.a0, da = t * (0.6 + 0.4 * rnd()), ha = Math.min(cap, span(LEDGE.lip.short, rnd())), long = rnd() < 0.5;
        while (ka < r.a1 - 1e-6) {
          let kb = ka + span(LEDGE.lip.step, rnd());
          if (kb > r.a1 - LEDGE.lip.step[0] * 0.5) kb = r.a1;
          const db = t * (0.6 + 0.4 * rnd()), hb = Math.min(cap, span(long ? LEDGE.lip.long : LEDGE.lip.short, rnd()));
          G.quad(LP, at(ka, top, -t), at(kb, top, -t), at(kb, top, db), at(ka, top, da), UP);
          G.quad(LP, at(ka, top - ha, da), at(kb, top - hb, db), at(kb, top, db), at(ka, top, da), dir);
          ka = kb; da = db; ha = hb; long = !long;
        }
      }
    }
    plain(u, t1, y0, top, true);
  });
}

// ---- wood (STYLE_NOTES 5) --------------------------------------------------------------------------------------------

/**
 * Bark: a trunk as long facets round its axis. Upright (a stump, a tree's trunk): a main column that fills the inner
 * hull, and a root flare, a lower mass cut out of the outer hull that widens to it at the foot. Lying (a log): the
 * facets run round its long axis and its ends are cut flat.
 */
export function barkFaces(P: ConvexPiece, key: string, irr: number, lying: boolean): { main: Face[]; flare: Face[] | null; axis: V3 } {
  const rnd = shapeRng(`bark:${key}`), k = 0.5 + 0.5 * Math.max(0, Math.min(1, irr));
  const outer = P.outerPts, inner = P.innerPts;
  const ex = (n: V3) => reach(outer, n) + reach(outer, neg(n));
  const n = Math.round(span(WOOD.facets, rnd())), a0 = rnd() * Math.PI * 2;
  let F = P.outer;
  if (lying) {
    // the long axis is the wider of x and z; facets turn round it
    const axis: V3 = ex([1, 0, 0]) >= ex([0, 0, 1]) ? [1, 0, 0] : [0, 0, 1], across: V3 = axis[0] ? [0, 0, 1] : [1, 0, 0];
    for (let i = 0; i < n; i++) {
      const a = a0 + ((i + 0.3 * (rnd() - 0.5)) / n) * Math.PI * 2;
      F = cutBetween(F, add([0, Math.sin(a), 0], across, Math.cos(a)), outer, inner, k * (0.8 + 0.2 * rnd()));
    }
    return { main: F, flare: null, axis };
  }
  const y0 = -reach(outer, [0, -1, 0]), y1 = reach(inner, UP);
  for (let i = 0; i < n; i++) {
    const a = a0 + ((i + 0.3 * (rnd() - 0.5)) / n) * Math.PI * 2;
    F = cutBetween(F, [Math.cos(a), 0.02 + 0.03 * rnd(), Math.sin(a)], outer, inner, k * (0.82 + 0.18 * rnd()));
  }
  F = cutBetween(F, jitter(rnd, UP, 0.1), outer, inner, 0.4 * k);
  // the flare: the outer hull below `h`, cut by planes that touch the inner hull at `h` and lean out to the foot
  const h = Math.min(WOOD.flareMax, Math.max(0.2, (y1 - y0) * WOOD.flare)), lowInner = inner.map((p): V3 => [p[0], Math.min(p[1], y0 + h), p[2]]);
  let S = cut(P.outer, UP, y0 + h);
  const lowOuter = solidPoints(S);
  for (let i = 0; i < n; i++) {
    const a = a0 + ((i + 0.5 + 0.3 * (rnd() - 0.5)) / n) * Math.PI * 2;
    S = cutBetween(S, [Math.cos(a), 0.12 + 0.3 * rnd(), Math.sin(a)], lowOuter, lowInner, 0.85 + 0.15 * rnd());
  }
  return { main: F, flare: S.length >= 4 ? S : null, axis: UP };
}

function barkSkin(G: GeoSink, s: Skin, C: BuildCtx, tree: boolean) {
  const A = archetypeOf(s.archetype!), variant = mutedOf(s, C), y0 = s.under ? s.min[1] : s.base;
  const wd = Math.max(s.max[0] - s.min[0], s.max[2] - s.min[2]), lying = !tree && wd > 1.6 * (s.max[1] - s.base);
  const key = `${s.piece ?? s.id}:${s.part ?? 0}`, P = pieceOfBox([s.min[0], y0, s.min[2]], s.max, A.tolerance);
  const { main, flare, axis } = barkFaces(P, key, C.shape.irregularity, lying), rnd = shapeRng(`rings:${key}`);
  if (lying) {
    // a log's cut ends are endgrain, with ring strokes; its upper facets take the piece's top role (the model's)
    for (const f of main) {
      if (f.n[1] < -0.9) continue;
      const end = Math.abs(dot(f.n, axis)) > 0.9;
      G.face(G.part(end ? 'endgrain' : isTop(f.n) ? s.top : s.side, 'world', variant), f);
      if (end && variant === 'base') ringStrokes(G, f, rnd);
    }
  } else {
    emitSolid(G, main, s.top, s.side, 'world', variant);
    // the flare is bark all over: its level top is a narrow step round the column
    if (flare) emitSolid(G, flare, s.side, s.side, 'world', variant);
    if (s.top === 'endgrain' && variant === 'base') { const top = main.filter((f) => isTop(f.n)).sort((a, b) => areaOf(b) - areaOf(a))[0]; if (top) ringStrokes(G, top, rnd); }
  }
  wearMarks(G, [...main, ...(flare ?? [])], C, key, [(s.min[0] + s.max[0]) / 2, (s.min[2] + s.max[2]) / 2], s.side);
}

/** a canopy as layered leaf clusters (STYLE_NOTES 5): flat faceted pads in tiers, wider than tall, the upper ones
 *  catching the light. `at` is the middle of its underside. Dressing above everything's clear height on the range's
 *  tree (it casts shadows there); the backdrop's trees use it too */
export function leafCanopy(G: GeoSink, key: string, at: V3, W: number, H: number, layer: Layer, variant: Variant = 'base', cast = false, role: StyleRole = 'foliage', clusters?: number) {
  const rnd = shapeRng(`leaves:${key}`), n = clusters ?? Math.round(span(CANOPY_LAYERS.clusters, rnd()));
  const pad = (cx: number, cy: number, cz: number, w: number, h: number) => {
    const box: Box3 = { min: [cx - w / 2, cy, cz - w / 2], max: [cx + w / 2, cy + h, cz + w / 2] };
    emitSolid(G, blob(box, rnd, 0.9), role, role, layer, variant, true, cast);
  };
  // a ring of low pads, a middle pad over them, a crown
  const low = Math.max(2, n - 2), a0 = rnd() * Math.PI * 2;
  for (let i = 0; i < low; i++) {
    const a = a0 + ((i + 0.3 * (rnd() - 0.5)) / low) * Math.PI * 2, r = W * (0.24 + 0.06 * rnd()), w = W * (0.46 + 0.1 * rnd());
    pad(at[0] + Math.cos(a) * r, at[1] + H * 0.12 * rnd(), at[2] + Math.sin(a) * r, w, H * (0.34 + 0.08 * rnd()));
  }
  pad(at[0] + (rnd() - 0.5) * W * 0.1, at[1] + H * 0.32, at[2] + (rnd() - 0.5) * W * 0.1, W * 0.62, H * 0.38);
  pad(at[0] + (rnd() - 0.5) * W * 0.16, at[1] + H * 0.6, at[2] + (rnd() - 0.5) * W * 0.16, W * 0.4, H * 0.4);
}

function leafTree(G: GeoSink, s: Skin, C: BuildCtx) {
  barkSkin(G, s, C, true);
  leafCanopy(G, s.id, [(s.min[0] + s.max[0]) / 2, s.max[1] + CANOPY_LAYERS.gap, (s.min[2] + s.max[2]) / 2], CANOPY_LAYERS.width, CANOPY_LAYERS.height, 'dressing', mutedOf(s, C), true);
}

// ---- the registry's concept entries ------------------------------------------------------------------------------------

/** skin one piece in the concept language; false: the builder is one both languages share (builders.ts runs it) */
export function conceptSkin(G: GeoSink, s: Skin, C: BuildCtx, id: BuilderId): boolean {
  if (id === 'formation') formationSkin(G, s, C);
  else if (id === 'stone-kit') stoneKit(G, s, C);
  else if (id === 'bark-wood') barkSkin(G, s, C, false);
  else if (id === 'leaf-tree') leafTree(G, s, C);
  else return false;
  return true;
}

/** a concept dressing instance (`dress` writes it under its builder's id); null: not one */
export function conceptDressing(G: GeoSink, d: DressInstance, C: BuildCtx, backdrop: boolean): BuilderId | null {
  if (!(CONCEPT_DRESSING as readonly string[]).includes(d.archetype)) return null;
  dressConcept(G, d, C, backdrop);
  return d.archetype as BuilderId;
}
