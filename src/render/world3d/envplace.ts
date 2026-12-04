// Where the vegetation stands (task EA2c; docs/RENDER3D.md "Environment art (EA2c)"; docs/ENVIRONMENT_ART.md 6.5 rule 2:
// "Plants and small rocks gather where two surfaces meet; open ground stays open"). The rules are data
// (src/rules/envart.ts ENV_PLANTING); this module turns them into placements at load, from the ground field (the distances
// to the paths, the water and the walls' feet, envfield.ts) and the model. Presentation only, never hashed. Pure (no
// three) and deterministic: the same model, field and rules give the same placements in Node and the browser.
//
// The decoration rule holds for everything in reach (docs/WORLDGEN3D.md R6, the decoration limit; D32: today's
// restrictions stand until the shape system's steps land): a plant in reach is at most the limit tall, less any drop
// beside it (a body in the pond or below a ledge stands lower: G1c's eased rule, src/world/gen/dressconcept.ts capAt).
// Anything taller stands where no body reaches and no camera goes: beyond the play edge and the camera keep-out.
import type { PlantRule, PropPlacement, Planting } from '../../rules/envart';
import { footprintBox, type WorldModel } from '../../world/model';
import type { EnvField } from './envfield';

/** a hash of a lattice point and a salt to 0..1 (deterministic; no Math.random in presentation that a test compares) */
function hash(i: number, j: number, salt: number): number {
  let h = (Math.imul(i | 0, 0x27d4eb2d) ^ Math.imul(j | 0, 0x165667b1) ^ Math.imul(salt | 0, 0x9e3779b1)) >>> 0;
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b) >>> 0;
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35) >>> 0;
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
/** a piece id's hash to 0..1: which variant draws it, and its turn */
export function pieceHash(id: string): number {
  let h = 2166136261;
  for (let i = 0; i < id.length; i++) h = Math.imul(h ^ id.charCodeAt(i), 16777619) >>> 0;
  return hash(h, 0, 17);
}
/** smooth value noise 0..1 at wave length `w` (m): clumps and clearings */
function vnoise(x: number, z: number, w: number, salt: number): number {
  const qx = x / w, qz = z / w, i = Math.floor(qx), j = Math.floor(qz), fx = qx - i, fz = qz - j;
  const u = fx * fx * (3 - 2 * fx), v = fz * fz * (3 - 2 * fz);
  const a = hash(i, j, salt), b = hash(i + 1, j, salt), c = hash(i, j + 1, salt), d = hash(i + 1, j + 1, salt);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}

export interface PlaceInput {
  model: WorldModel;
  field: EnvField;
  planting: Planting;
  /** the decoration limit (m): rules/envelope.ts `dressing` */
  limit: number;
  /** the camera keep-out (m): nothing tall within it beyond the play edge (rules/envelope.ts camera.keepOut) */
  keepOut: number;
}

export interface Placed extends PropPlacement { rule: string; height: number }

/** the field's channels at a plan point (NaN outside it) */
function sample(F: EnvField, x: number, z: number) {
  const i = Math.floor((x - F.x0) / F.cell), j = Math.floor((z - F.z0) / F.cell);
  if (i < 0 || j < 0 || i >= F.nx || j >= F.nz) return null;
  const k = j * F.nx + i;
  return { path: F.data[k * 4], water: F.data[k * 4 + 1], foot: F.data[k * 4 + 2], ao: F.data[k * 4 + 3], h: F.height[k] };
}

/** every placement of a map's planting rules */
export function placeVegetation(I: PlaceInput): Placed[] {
  const { model: M, field: F, planting: P, limit: LIM } = I, out: Placed[] = [];
  const [bx0, bz0] = [M.bounds.min[0], M.bounds.min[2]], [bx1, bz1] = [M.bounds.max[0], M.bounds.max[2]];
  // what no low plant stands on: liquids, links (stairs, ramps), the pieces' boxes (their feet are the field's `foot`)
  const liquids = M.volumes.filter((v) => v.kind === 'liquid').map((v) => ({ x0: v.box.min[0], z0: v.box.min[2], x1: v.box.max[0], z1: v.box.max[2], y: v.box.max[1] }));
  const keep = P.keepClear.map(([x, z, r]) => ({ x, z, r }));
  const inBox = (b: { x0: number; z0: number; x1: number; z1: number }, x: number, z: number, m: number) => x > b.x0 - m && x < b.x1 + m && z > b.z0 - m && z < b.z1 + m;
  // lower standable surfaces: the liquids' tops and the floors of open spaces (the drop rule)
  // (a formed space's footprint is a polygon, SH3: its bounds; a rectangle's are its corners 0 and 2, as before)
  const lower = [...liquids, ...M.spaces.filter((s) => s.medium === 'air').map((s) => { const [x0, z0, x1, z1] = footprintBox(s.footprint); return { x0, z0, x1, z1, y: s.floor }; })];
  const capAt = (x: number, z: number, y: number): number => {
    let cap = LIM;
    for (const q of lower) {
      if (!(q.y < y - 0.05)) continue;
      const a = Math.hypot(Math.max(q.x0 - x, 0, x - q.x1), Math.max(q.z0 - z, 0, z - q.z1));
      if (a < P.dropReach) cap = Math.min(cap, LIM - (y - q.y) * (1 - a / P.dropReach));
    }
    return cap;
  };
  P.rules.forEach((R, ri) => {
    const salt = P.seed * 131 + ri * 7919;
    if (R.where === 'beyond') { placeBeyond(I, R, salt, out); return; }
    const s = R.spacing;
    for (let j = Math.floor(bz0 / s); j <= Math.ceil(bz1 / s); j++) {
      for (let i = Math.floor(bx0 / s); i <= Math.ceil(bx1 / s); i++) {
        const u = hash(i, j, salt);
        if (u > R.density) continue;
        const x = (i + hash(i, j, salt + 1)) * s, z = (j + hash(i, j, salt + 2)) * s;
        if (x < bx0 + 0.5 || x > bx1 - 0.5 || z < bz0 + 0.5 || z > bz1 - 0.5) continue;
        const f = sample(F, x, z);
        if (!f || f.h < -100) continue;
        if (f.path < R.pathClear || f.water < 0.15) continue;
        if (liquids.some((b) => inBox(b, x, z, 0.15)) || keep.some((k) => Math.hypot(x - k.x, z - k.z) < k.r)) continue;
        const d = R.where === 'wall-foot' ? f.foot : R.where === 'bank' ? f.water : R.where === 'path-edge' ? f.path : 0;
        if (R.where !== 'open' && !(d >= R.reach[0] && d <= R.reach[1])) continue;
        // open ground stays open: the `open` rule only grows in clumps of a slow noise field
        if (R.where === 'open' && vnoise(x, z, R.clump ?? 6, salt + 3) < (R.clumpCut ?? 0.7)) continue;
        // a plant needs flat ground to stand on: the field's height must agree with its four neighbours
        const nb = [sample(F, x + 0.3, z), sample(F, x - 0.3, z), sample(F, x, z + 0.3), sample(F, x, z - 0.3)];
        if (nb.some((q) => !q || Math.abs(q.h - f.h) > 0.08)) continue;
        const cap = Math.min(capAt(x, z, f.h), R.height[1]);
        const h = Math.min(cap, R.height[0] + (R.height[1] - R.height[0]) * hash(i, j, salt + 4));
        if (h < R.minHeight) continue;
        const variant = Math.floor(hash(i, j, salt + 5) * R.variants);
        out.push({ family: R.family, variant, at: [x, z], yaw: hash(i, j, salt + 6) * 6.283185307179586, scale: 1, height: h, rule: R.id });
      }
    }
  });
  return out;
}

/** a band beyond the play edge, past the camera keep-out, where no body reaches: the tall families */
function placeBeyond(I: PlaceInput, R: PlantRule, salt: number, out: Placed[]) {
  const M = I.model, s = R.spacing, [x0, z0] = [M.bounds.min[0], M.bounds.min[2]], [x1, z1] = [M.bounds.max[0], M.bounds.max[2]];
  const inner = I.keepOut + R.reach[0], outer = I.keepOut + R.reach[1];
  for (let j = Math.floor((z0 - outer) / s); j <= Math.ceil((z1 + outer) / s); j++) {
    for (let i = Math.floor((x0 - outer) / s); i <= Math.ceil((x1 + outer) / s); i++) {
      if (hash(i, j, salt) > R.density) continue;
      const x = (i + hash(i, j, salt + 1)) * s, z = (j + hash(i, j, salt + 2)) * s;
      const d = Math.max(x0 - x, x - x1, z0 - z, z - z1);
      if (d < inner || d > outer) continue;
      // the points kept clear hold beyond the edge too: the great tree's foot (its roots sweep 10 m out)
      if (I.planting.keepClear.some(([kx, kz, kr]) => Math.hypot(x - kx, z - kz) < kr)) continue;
      if (R.clump && vnoise(x, z, R.clump, salt + 3) < (R.clumpCut ?? 0.5)) continue;
      const h = R.height[0] + (R.height[1] - R.height[0]) * hash(i, j, salt + 4);
      const variant = Math.floor(hash(i, j, salt + 5) * R.variants);
      out.push({ family: R.family, variant, at: [x, z], y: I.planting.beyondY, yaw: hash(i, j, salt + 6) * 6.283185307179586, scale: 1, height: h, rule: R.id });
    }
  }
}
