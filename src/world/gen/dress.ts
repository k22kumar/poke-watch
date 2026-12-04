// `dress` (docs/WORLDGEN3D.md Q1 stage 7, Q17.4, Q17.5, Q17.8, Q23; owner, G1a answer 4): visual-only geometry placed
// after the gameplay model is frozen, as plain data beside the WorldModel. It has no collider, never enters gameplayHash
// (src/world/hash.ts reads only the model) and draws from its own RNG stream (`dress`, Q19.2), so a change here moves no
// map. src/render builds its meshes (G1b, which fills the range's dressing; this places the generic ground cover).
//
// Keep-outs (Q17.5), checked by dressingFaults:
//   height     in reachable space an instance's envelope is at most the lowest supported eye less the keep-away (answer 4:
//              about 0.23 m today, src/rules/envelope.ts `dressing`); taller only outside the plan grown by the camera
//              keep-out (cameraClearance's 9.30 m): the backdrop
//   zero       nothing on a station's marker or a target's place (2 m), a link's landing, a portal's threshold, a hazard
//              volume, an item candidate, or inside a camera-clearance space (Q2c)
import { Rng, streamSeed } from '../../core/rng';
import type { Envelope } from '../../rules/envelope';
import type { ShapeLanguage } from '../../rules/styles/profiles';
import type { AuthoredMap } from '../ir';
import { footprintBox, type WorldModel, type Vec3 } from '../model';
import { dressConceptSet } from './dressconcept';

export interface DressInstance {
  /** a dressing archetype id (G1b's registry: 'flowers', 'tuft', 'backdrop-tree', …) */
  archetype: string;
  position: Vec3;
  /** yaw (rad) and the height its visual envelope reaches above its floor (m) */
  yaw: number; height: number;
  /** G1c, where an archetype needs them: its plan extents (m; a patch's radii, a cliff's width and depth, a foam line's
   *  run), one more length (m; how far it reaches, a width), and its own seed (so two of a kind differ) */
  size?: [number, number];
  extent?: number;
  seed?: number;
  /** G1c: a small whole number whose meaning is the archetype's own (a cliff's row, 0 the nearer; 1 on a far peak that
   *  carries snow) */
  tag?: number;
}
/** an atmosphere emitter (Q17.8: halo, mist, steam, shaft) */
export interface Emitter { kind: 'halo' | 'mist' | 'steam' | 'shaft'; position: Vec3; radius: number }
/** what `dress` writes beside the model: never hashed, never collides */
export interface Dressing { instances: DressInstance[]; backdrop: DressInstance[]; emitters: Emitter[] }

/** the zero-density discs and boxes of Q17.5 for a model */
function keepOuts(M: WorldModel): { discs: [number, number, number][]; boxes: [number, number, number, number][] } {
  const discs: [number, number, number][] = [], boxes: [number, number, number, number][] = [];
  for (const m of M.markers) if (m.kind === 'station' || m.kind === 'anchor' || m.kind === 'item' || m.kind === 'spawn' || m.kind === 'body') discs.push([m.position[0], m.position[2], 2]);
  for (const p of M.portals) discs.push([p.centre[0], p.centre[2], p.width / 2 + 1]);
  for (const v of M.volumes) if (v.kind === 'hazard' || v.kind === 'kill' || v.kind === 'barrier') boxes.push([v.box.min[0], v.box.min[2], v.box.max[0], v.box.max[2]]);
  for (const s of M.spaces) if (s.tags.includes('camera-clearance')) { const xs = s.footprint.map((q) => q[0]), zs = s.footprint.map((q) => q[1]); boxes.push([Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs)]); }
  return { discs, boxes };
}
const inKeepOut = (K: ReturnType<typeof keepOuts>, x: number, z: number) =>
  K.discs.some(([cx, cz, r]) => (x - cx) * (x - cx) + (z - cz) * (z - cz) < r * r) || K.boxes.some(([x0, z0, x1, z1]) => x >= x0 && x <= x1 && z >= z0 && z <= z1);

/** Dress an authored map: ground cover on its open ground spaces (the dress stream; seed 0 for the range, Q22.2) and a
 *  ring of backdrop trees beyond the plan and the camera keep-out. `extra` draws are taken first (the stream-isolation
 *  test: tests/dress.test.ts) */
export function dress(M: WorldModel, map: AuthoredMap, E: Envelope, seed = 0, extra = 0, set: ShapeLanguage = 'block'): Dressing {
  const rng = new Rng(streamSeed(seed, 'dress')), K = keepOuts(M), out: Dressing = { instances: [], backdrop: [], emitters: [] };
  for (let k = 0; k < extra; k++) rng.next();
  // G1c: the `concept` shape language places its own set (dressconcept.ts), on the same stream and under the same rules
  if (set === 'concept') return dressConceptSet(M, map, E, rng, K);
  const b = M.bounds, PER = Math.round(1 / E.lattice);
  for (const s of map.ir.spaces) {
    if (s.formed || s.medium !== 'air' || s.ceiling !== null || s.enclosure || s.terrain || (s.surface !== 'ground' && s.surface !== 'soil')) continue;
    const x0 = s.rect.x0 / PER, z0 = s.rect.z0 / PER, x1 = s.rect.x1 / PER, z1 = s.rect.z1 / PER, y = s.floor / PER;
    const n = Math.floor(((x1 - x0) * (z1 - z0)) / 16);
    for (let k = 0; k < n; k++) {
      const x = x0 + rng.next() * (x1 - x0), z = z0 + rng.next() * (z1 - z0), yaw = rng.next() * 6.283185307179586, h = E.dressing * (0.5 + 0.5 * rng.next());
      if (inKeepOut(K, x, z) || M.spaces.some((o) => { if (o.id === s.id) return false; const [bx0, bz0, bx1, bz1] = footprintBox(o.footprint); return bx0 < x && bx1 > x && bz0 < z && bz1 > z; })) continue;
      out.instances.push({ archetype: 'flowers', position: [x, y, z], yaw, height: h });
    }
  }
  // the backdrop: beyond the plan grown by the keep-out, so a camera backed against the edge never clips it (Q17.5)
  const ring = E.camera.keepOut + 4;
  for (let k = 0; k < 48; k++) {
    const side = k % 4, t = rng.next(), yaw = rng.next() * 6.283185307179586;
    const x = side < 2 ? b.min[0] + t * (b.max[0] - b.min[0]) : side === 2 ? b.min[0] - ring : b.max[0] + ring;
    const z = side >= 2 ? b.min[2] + t * (b.max[2] - b.min[2]) : side === 0 ? b.min[2] - ring : b.max[2] + ring;
    out.backdrop.push({ archetype: 'backdrop-tree', position: [x, 0, z], yaw, height: 8 + 4 * rng.next() });
  }
  return out;
}

/** every keep-out an instance breaks (Q17.5, answer 4): empty for a legal dressing */
export function dressingFaults(D: Dressing, M: WorldModel, E: Envelope): string[] {
  const out: string[] = [], K = keepOuts(M), b = M.bounds, g = E.camera.keepOut;
  const inReach = (x: number, z: number) => x > b.min[0] - g && x < b.max[0] + g && z > b.min[2] - g && z < b.max[2] + g;
  for (const d of [...D.instances, ...D.backdrop]) {
    const [x, , z] = d.position;
    if (d.height > E.dressing + 1e-9 && inReach(x, z)) out.push(`${d.archetype} ${d.height.toFixed(2)} m tall at (${x.toFixed(1)}, ${z.toFixed(1)}) within ${g} m of reachable space (the limit there is ${E.dressing.toFixed(3)} m)`);
    if (inKeepOut(K, x, z)) out.push(`${d.archetype} at (${x.toFixed(1)}, ${z.toFixed(1)}) in a keep-out`);
  }
  return out;
}
