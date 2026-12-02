// The `concept` dressing set (task G1c; numbers in src/rules/styles/concept.ts; docs/looksheet/2026-12-02-concept
// STYLE_NOTES 6, 7, 9, 10, 11): what `dress` places when the shape language is `concept`. The same rules as the generic
// set (dress.ts): plain data beside the model, its own stream, never hashed, never a collider, every keep-out kept.
//
//   in reach    low plants, pebbles, nests, stone rings and worn ground, each under the decoration limit; plants gather
//               at the foot of rocks and ledges and along shores, and the open ground stays mostly clear
//   the shore   a foam line along each liquid's bank, on the liquid's side, and ripple rings on its surface
//   beyond      the ground past the play edge at the bounds' floor (the play field stands over it as it does today), and
//               the backdrop: cliffs that enclose the basin, trees, bamboo, berry trees, the great tree, a waterfall, far
//               mountains, clouds and a small handful of ruins. Every backdrop piece stands outside the camera keep-out
//
// Each instance's archetype is its builder's id (src/rules/styles/builders.ts CONCEPT_BUILDERS). No three.
import { dcos, dhypot, dsin } from '../../core/detmath';
import type { Rng } from '../../core/rng';
import type { Envelope } from '../../rules/envelope';
import { BACKDROP, GROUND, WATER, WEAR } from '../../rules/styles/concept';
import type { AuthoredMap } from '../ir';
import type { WorldModel, Vec3 } from '../model';
import type { Dressing, DressInstance } from './dress';

type KeepOuts = { discs: [number, number, number][]; boxes: [number, number, number, number][] };
type Box2 = [number, number, number, number];
const TAU = 6.283185307179586;

export function dressConceptSet(M: WorldModel, map: AuthoredMap, E: Envelope, rng: Rng, K: KeepOuts): Dressing {
  const out: Dressing = { instances: [], backdrop: [], emitters: [] };
  const b = M.bounds, PER = Math.round(1 / E.lattice), LIM = E.dressing;
  const pick = (r: readonly [number, number]) => r[0] + (r[1] - r[0]) * rng.next();
  const weighted = (list: [string, number][]) => { let t = list.reduce((s, q) => s + q[1], 0) * rng.next(); for (const q of list) { t -= q[1]; if (t <= 0) return q[0]; } return list[0][0]; };
  const rectOf = (r: { x0: number; z0: number; x1: number; z1: number }): Box2 => [r.x0 / PER, r.z0 / PER, r.x1 / PER, r.z1 / PER];
  const inBox = (q: Box2, x: number, z: number, g = 0) => x > q[0] - g && x < q[2] + g && z > q[1] - g && z < q[3] + g;

  // what low dressing keeps clear of: the keep-outs, every space but the open ground it stands on, props, liquids, links
  const root = map.ir.spaces.reduce((a, s) => ((s.rect.x1 - s.rect.x0) * (s.rect.z1 - s.rect.z0) > (a.rect.x1 - a.rect.x0) * (a.rect.z1 - a.rect.z0) ? s : a));
  const spaces = map.ir.spaces.map((s) => ({ s, box: rectOf(s.rect) }));
  const props: Box2[] = M.colliders.filter((c) => c.shape === 'box' && c.half[0] <= 2.5 && c.half[2] <= 2.5).map((c) => (c.shape === 'box' ? [c.centre[0] - c.half[0], c.centre[2] - c.half[2], c.centre[0] + c.half[0], c.centre[2] + c.half[2]] : [0, 0, 0, 0]));
  const liquids: { box: Box2; y: number }[] = M.volumes.filter((v) => v.kind === 'liquid').map((v) => ({ box: [v.box.min[0], v.box.min[2], v.box.max[0], v.box.max[2]], y: v.box.max[1] }));
  const links: Box2[] = map.ir.links.flatMap((l) => (l.rect ? [rectOf(l.rect)] : []));
  /** is a disc of radius r at (x, z) clear, standing on the open ground of space `home`? */
  const clear = (x: number, z: number, r: number, home: string): boolean => {
    if (!(x > b.min[0] + 0.5 + r && x < b.max[0] - 0.5 - r && z > b.min[2] + 0.5 + r && z < b.max[2] - 0.5 - r)) return false;
    if (K.discs.some(([cx, cz, R]) => dhypot(x - cx, z - cz) < R + r)) return false;
    if (K.boxes.some(([x0, z0, x1, z1]) => inBox([x0, z0, x1, z1], x, z, r))) return false;
    if (spaces.some((q) => q.s.id !== home && q.s.id !== root.id && inBox(q.box, x, z, r + 0.1))) return false;
    if (home !== root.id && !inBox(spaces.find((q) => q.s.id === home)!.box, x, z, -r - 0.3)) return false;
    if (props.some((q) => inBox(q, x, z, r + 0.12))) return false;
    if (liquids.some((q) => inBox(q.box, x, z, r + 0.15))) return false;
    return !links.some((q) => inBox(q, x, z, r + 0.5));
  };
  // Beside a drop the limit is lower. The decoration limit keeps a plant under the lowest eye standing on the plant's own
  // ground; a body in a pond or a pit beside it stands lower, so a plant on the bank could cover it from an eye on the
  // bank. Within DROP_REACH m of a lower standable surface (a liquid's surface, a lower space's floor) a plant is at most
  // the limit less the drop, eased back to the whole limit at DROP_REACH (the concealment lint checks the result)
  const DROP_REACH = 5;
  const lower: { box: Box2; y: number }[] = [...liquids, ...spaces.filter((q) => q.s.medium === 'air').map((q) => ({ box: q.box, y: q.s.floor / PER }))];
  const capAt = (x: number, z: number, y: number): number => {
    let cap = LIM;
    for (const q of lower) {
      if (!(q.y < y - 0.05)) continue;
      const a = dhypot(Math.max(q.box[0] - x, 0, x - q.box[2]), Math.max(q.box[1] - z, 0, z - q.box[3]));
      if (a < DROP_REACH) cap = Math.min(cap, LIM - (y - q.y) * (1 - a / DROP_REACH));
    }
    return cap;
  };
  /** a low instance at (x, y, z), as tall as the limit there allows; null where nothing of its kind fits */
  const low = (archetype: string, x: number, y: number, z: number): DressInstance | null => {
    const cap = capAt(x, z, y), yaw = rng.next() * TAU, h = Math.min(cap, LIM * (0.55 + 0.45 * rng.next()));
    return h >= (archetype === 'pebbles' ? 0.06 : 0.025) ? { archetype, position: [x, y, z], yaw, height: h } : null;
  };
  const add = (d: DressInstance | null) => { if (d) out.instances.push(d); };

  // ---- plants at feet: round each prop, each raised open ledge and each liquid's bank --------------------------------
  const rootY = root.floor / PER;
  const feet: Box2[] = [...props, ...spaces.filter((q) => q.s.id !== root.id && q.s.medium === 'air' && !q.s.enclosure && !q.s.terrain && q.s.ceiling === null && q.s.floor > root.floor).map((q) => q.box), ...liquids.map((q) => q.box)];
  for (const f of feet) {
    const w = f[2] - f[0], d = f[3] - f[1], per = 2 * (w + d), n = Math.round(per * GROUND.edge);
    for (let k = 0; k < n; k++) {
      // a point of the perimeter, then out from it
      let u = rng.next() * per, x: number, z: number;
      const off = 0.3 + 0.7 * rng.next() * rng.next();
      if (u < w) { x = f[0] + u; z = f[1] - off; } else if ((u -= w) < d) { x = f[2] + off; z = f[1] + u; } else if ((u -= d) < w) { x = f[2] - u; z = f[3] + off; } else { x = f[0] - off; z = f[3] - (u - w); }
      const a = weighted(GROUND.atFoot);
      if (clear(x, z, 0.1, root.id)) add(low(a, x, rootY, z));
    }
  }
  // ---- plants in the open: few, on open ground spaces -----------------------------------------------------------------
  for (const { s, box } of spaces) {
    if (s.medium !== 'air' || s.ceiling !== null || s.enclosure || s.terrain || s.surface !== 'ground') continue;
    const n = Math.floor((((box[2] - box[0]) * (box[3] - box[1])) / 100) * GROUND.open);
    for (let k = 0; k < n; k++) {
      const x = box[0] + rng.next() * (box[2] - box[0]), z = box[1] + rng.next() * (box[3] - box[1]), a = weighted(GROUND.inOpen);
      if (clear(x, z, 0.18, s.id)) add(low(a, x, s.floor / PER, z));
    }
  }
  // ---- worn ground: patches round each wear source, and a chain of patches from the spawn toward it -----------------
  const sources = M.markers.filter((m) => WEAR.sources.some((q) => q.kind === m.kind && (m.name ?? '').startsWith(q.prefix)));
  const spawn = M.markers.find((m) => m.kind === 'spawn');
  const patch = (x: number, z: number, r: number) => {
    if (!clear(x, z, r, root.id)) return false;
    out.instances.push({ archetype: 'worn-patch', position: [x, rootY, z], yaw: rng.next() * TAU, height: 0, size: [r, r * (0.65 + 0.3 * rng.next())] });
    return true;
  };
  for (const m of sources) {
    for (let k = 0, tries = 0; k < GROUND.worn.perSource && tries < GROUND.worn.tries; tries++) {
      const a = rng.next() * TAU, d = pick(GROUND.worn.ring), r = pick(GROUND.worn.radius);
      if (!patch(m.position[0] + dcos(a) * d, m.position[2] + dsin(a) * d, r)) continue;
      k++;
      if (rng.next() < 0.6) {
        // a few small stones lie beside a patch
        const sa = rng.next() * TAU, sx = m.position[0] + dcos(a) * d + dcos(sa) * (r + 0.25), sz = m.position[2] + dsin(a) * d + dsin(sa) * (r + 0.25);
        if (clear(sx, sz, 0.2, root.id)) add(low('pebbles', sx, rootY, sz));
      }
    }
    if (!spawn) continue;
    const dx = m.position[0] - spawn.position[0], dz = m.position[2] - spawn.position[2], L = dhypot(dx, dz), steps = Math.floor(L / GROUND.worn.pathStep);
    for (let k = 1; k < steps; k++) {
      // a step of the path: a few tries to either side of the line, so a keep-out bends the path and does not cut it
      for (let tries = 0; tries < 4; tries++) {
        const t = k / steps, wob = (rng.next() - 0.5) * 2 * GROUND.worn.pathWander * (1 + tries);
        if (patch(spawn.position[0] + dx * t - (dz / L) * wob, spawn.position[2] + dz * t + (dx / L) * wob, pick(GROUND.worn.pathRadius))) break;
      }
    }
  }
  // ---- nests and stone rings, away from every station ------------------------------------------------------------------
  const place = (archetype: string, n: number, r: number, inner: string | null) => {
    for (let k = 0, tries = 0; k < n && tries < 200; tries++) {
      const x = b.min[0] + rng.next() * (b.max[0] - b.min[0]), z = b.min[2] + rng.next() * (b.max[2] - b.min[2]);
      if (!clear(x, z, r + 4, root.id) || capAt(x, z, rootY) < LIM) continue;
      if (inner) out.instances.push({ archetype: inner, position: [x, rootY, z], yaw: rng.next() * TAU, height: 0, size: [r * 0.8, r * 0.75] });
      out.instances.push({ archetype, position: [x, rootY, z], yaw: rng.next() * TAU, height: LIM * (0.7 + 0.3 * rng.next()), size: [r, r] });
      k++;
    }
  };
  place('nest', GROUND.nests, 0.5, null);
  place('stone-ring', GROUND.rings, 0.85, 'worn-patch');

  // ---- the shore: a foam line along each bank, and ripple rings ---------------------------------------------------------
  for (const q of liquids) {
    const [x0, z0, x1, z1] = q.box;
    // each edge, with the direction along it that keeps the liquid on its left: a bank where no other liquid lies beyond
    const edges: [number, number, number, number, number, number][] = [[x0, z0, x1, z0, 0, -1], [x1, z0, x1, z1, 1, 0], [x1, z1, x0, z1, 0, 1], [x0, z1, x0, z0, -1, 0]];
    for (const [ax, az, bx, bz, ox, oz] of edges) {
      const mx = (ax + bx) / 2 + ox * 0.2, mz = (az + bz) / 2 + oz * 0.2;
      if (liquids.some((o) => o !== q && inBox(o.box, mx, mz, 1e-6))) continue;
      out.instances.push({ archetype: 'shore-foam', position: [ax, q.y, az], yaw: 0, height: 0, size: [bx - ax, bz - az], extent: WATER.foam });
    }
    const n = Math.round((((x1 - x0) * (z1 - z0)) / 100) * WATER.ripples);
    for (let k = 0; k < n; k++) {
      const r = pick(WATER.ring), x = x0 + r + 0.3 + rng.next() * Math.max(0, x1 - x0 - 2 * r - 0.6), z = z0 + r + 0.3 + rng.next() * Math.max(0, z1 - z0 - 2 * r - 0.6);
      if (K.discs.some(([cx, cz, R]) => dhypot(x - cx, z - cz) < R + r)) continue;
      out.instances.push({ archetype: 'ripple', position: [x, q.y, z], yaw: rng.next() * TAU, height: 0, size: [r, r] });
    }
  }

  // ---- beyond the play edge ----------------------------------------------------------------------------------------------
  const floorY = b.min[1], g = E.camera.keepOut, ring = g + BACKDROP.cliff.off[0];
  // the ground past the edge, at the bounds' floor: from the play field's own cliff out under the backdrop
  out.instances.push({ archetype: 'basin-floor', position: [b.min[0], floorY, b.min[2]], yaw: 0, height: 0, size: [b.max[0] - b.min[0], b.max[2] - b.min[2]], extent: 150 });
  // cliffs: two rows round the four sides, the second higher and further; each side is walked from corner to corner.
  // A cliff's yaw turns its own axes (x along its face, z back from it) so that its back points out of the map:
  // (−sin yaw, cos yaw) is the way out. North (−z), east (+x), south (+z), west (−x)
  const cliffs: DressInstance[] = [];
  const sides: [number, number, number, number, number][] = [[b.min[0], b.min[2], 1, 0, Math.PI], [b.max[0], b.min[2], 0, 1, -Math.PI / 2], [b.max[0], b.max[2], -1, 0, 0], [b.min[0], b.max[2], 0, -1, Math.PI / 2]];
  const span = [b.max[0] - b.min[0], b.max[2] - b.min[2]];
  // the waterfall stands in a gap of the west cliffs' first row: their faces look toward the key light at the range's
  // fixed hour, so the fall is lit
  const wz = b.min[2] + span[1] * 0.83, wx = b.min[0] - (g + 3);
  sides.forEach(([sx, sz, tx, tz, yaw], si) => {
    // out of the map across this side: the tangent turned a quarter
    const ox = tz, oz = -tx, L = span[si % 2];
    for (const row of [0, 1]) {
      let u = -(ring + 14);
      while (u < L + ring + 14) {
        const w = pick(BACKDROP.cliff.width), d = pick(BACKDROP.cliff.depth), off = row === 0 ? pick(BACKDROP.cliff.off) : BACKDROP.cliff.off[1] + d * 0.6 + 6 * rng.next();
        const h = pick(BACKDROP.cliff.height) + (row === 1 ? pick(BACKDROP.cliff.back) : 0), dist = g + off + d / 2;
        const cx = sx + tx * (u + w / 2) + ox * dist, cz = sz + tz * (u + w / 2) + oz * dist, seed = Math.floor(rng.next() * 1e9);
        const gap = si === 3 && row === 0 && cz > wz - 5 - w / 2 && cz < wz + 5 + w / 2;
        if (!gap) cliffs.push({ archetype: 'cliff', position: [cx, floorY, cz], yaw, height: h - floorY, size: [w, d], seed, tag: row });
        u += w * (0.82 + 0.12 * rng.next());
      }
    }
  });
  out.backdrop.push(...cliffs);
  // trees on the cliff tops; bamboo stands and berry trees among them. A crown is as wide as its tree is tall asks,
  // and never so wide that it reaches inside the camera keep-out (`size[0]` is the widest it may be)
  const beyond = (x: number, z: number) => Math.max(b.min[0] - x, x - b.max[0], b.min[2] - z, z - b.max[2]);
  const onTop = (archetype: string, c: DressInstance, h: number, crown: number) => {
    const x = c.position[0] + (rng.next() - 0.5) * c.size![0] * 0.5, z = c.position[2] + (rng.next() - 0.5) * c.size![1] * 0.4, yaw = rng.next() * TAU, seed = Math.floor(rng.next() * 1e9);
    const wide = Math.min(crown, 2 * (beyond(x, z) - g - 0.4));
    if (wide >= 1.6) out.backdrop.push({ archetype, position: [x, c.position[1] + c.height, z], yaw, height: h, size: [wide, wide], seed });
  };
  for (const c of cliffs) {
    if (c.tag === 1 && rng.next() > 0.7) continue;
    const n = Math.round(pick(BACKDROP.treesPerCliff));
    for (let k = 0; k < n; k++) { const h = 7 + 6 * rng.next(); onTop('forest-tree', c, h, h * 0.62); }
  }
  for (let k = 0; k < BACKDROP.bamboo; k++) onTop('bamboo', cliffs[Math.floor(rng.next() * cliffs.length)], 6 + 3 * rng.next(), 3.2);
  for (let k = 0; k < BACKDROP.berry; k++) { const h = 4.5 + 2 * rng.next(); onTop('berry-tree', cliffs[Math.floor(rng.next() * cliffs.length)], h, h * 0.8); }
  // the great tree, behind the north cliffs (−z: ahead of the spawn's view over the firing field)
  const gz = b.min[2] - (g + 30);
  out.backdrop.push({ archetype: 'great-tree', position: [b.min[0] + span[0] * 0.44, 4, gz], yaw: rng.next() * TAU, height: BACKDROP.greatTree, size: [40, 40], seed: Math.floor(rng.next() * 1e9) });
  // the waterfall's own cliff, in the gap, and the fall down its face
  out.backdrop.push({ archetype: 'cliff', position: [wx - 6, floorY, wz], yaw: Math.PI / 2, height: 14 - floorY, size: [13, 12], seed: Math.floor(rng.next() * 1e9), tag: 0 });
  out.backdrop.push({ archetype: 'waterfall', position: [wx + 0.3, 14, wz], yaw: Math.PI / 2, height: 14 - floorY, size: [4.2, 3], seed: Math.floor(rng.next() * 1e9) });
  // far mountains to the north, clouds all round
  for (const p of BACKDROP.peaks) out.backdrop.push({ archetype: 'far-peak', position: [b.min[0] + span[0] * (0.5 + p.along), floorY, b.min[2] - p.off], yaw: rng.next() * TAU, height: p.height, size: [p.radius, p.radius], tag: p.snow ? 1 : 0, seed: Math.floor(rng.next() * 1e9) });
  const mx = (b.min[0] + b.max[0]) / 2, mz = (b.min[2] + b.max[2]) / 2;
  for (let k = 0; k < BACKDROP.clouds; k++) {
    // on a square ring past the keep-out (a cloud's plan lies outside it too), by its bearing from the map's middle
    const a = ((k + rng.next() * 0.6) / BACKDROP.clouds) * TAU, ca = dcos(a), sa = dsin(a), w = 16 + 14 * rng.next();
    const r = (Math.max(span[0], span[1]) / 2 + g + w / 2 + 6 + 26 * rng.next()) / Math.max(Math.abs(ca), Math.abs(sa));
    out.backdrop.push({ archetype: 'cloud', position: [mx + ca * r, 46 + 26 * rng.next(), mz + sa * r], yaw: 0, height: 5 + 4 * rng.next(), size: [w, w * (0.5 + 0.2 * rng.next())], seed: Math.floor(rng.next() * 1e9) });
  }
  // a small handful of ruins on the far west cliffs: broken pillars and one arch bridge
  const rx = b.min[0] - (g + BACKDROP.cliff.off[1] + 16), ry = 20;
  out.backdrop.push({ archetype: 'cliff', position: [rx - 4, floorY, mz - 22], yaw: Math.PI / 2, height: ry - floorY, size: [44, 14], seed: Math.floor(rng.next() * 1e9), tag: 1 });
  for (let k = 0; k < BACKDROP.pillars; k++) out.backdrop.push({ archetype: 'ruin-pillar', position: [rx + 1.5 * rng.next(), ry, mz - 38 + k * 6.5 + rng.next()], yaw: rng.next() * TAU, height: 3.5 + 3.5 * rng.next(), seed: Math.floor(rng.next() * 1e9) });
  for (let k = 0; k < BACKDROP.arches; k++) out.backdrop.push({ archetype: 'ruin-arch', position: [rx, ry, mz - 10 + k * 14], yaw: Math.PI / 2, height: 7.5, size: [11, 1.6], seed: Math.floor(rng.next() * 1e9) });
  return out;
}

export type { Vec3 };
