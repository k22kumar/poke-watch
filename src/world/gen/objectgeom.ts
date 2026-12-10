// A shape object's geometry at a run-time pose, shape or state (task SH4; docs/SHAPES.md 5.3): what `build` and `emit`
// give an object at the map's start, for any pose and shape source, by the same rules (src/world/gen/build.ts
// objectParts, emit.ts partGeometry, partSkin, partKind). Pure: integers in its own frame, the pose by detmath, so every
// engine gets the same colliders (D2). The sim's change command (src/sim/objects.ts) calls it; physics, navigation and
// the renderer read its output.
//
// Its walkable faces follow emit's rule for an interactive object (SH4): every up-facing face within the walk slope of a
// walkable, colliding part, an axis box's top whole (no other piece cuts it). emit writes an interactive object's faces
// the same way, so the object's faces at its start pose equal its run in navInput (tests/shapechange.test.ts).
import type { AuthoredMap, IRObject, ShapeSource } from '../ir';
import type { Envelope } from '../../rules/envelope';
import type { ShapeRules } from '../../rules/worldshapes';
import type { Collider } from '../model';
import type { Skin } from '../presentation';
import type { Pose } from '../shapes/parts';
import { dcos } from '../../core/detmath';
import { objectParts } from './build';
import { partGeometry, partKind, partSkin, upOf } from './emit';

/** an object's geometry at one pose and shape */
export interface ObjectGeometry {
  /** its colliders in part order (a part the small-part rule dropped has none); each names the object */
  colliders: Collider[];
  /** each collider's world kind (GenReport.worldKinds' rule) */
  kinds: ('wall' | 'deck')[];
  /** its walkable faces: triangles, nine numbers each (metres) */
  walk: number[];
  /** its parts as the renderer's skins (no chunk faces) */
  skins: Skin[];
}

/** the IR object of `id` on `map`, and its space's floor (cells) */
export function irObject(map: AuthoredMap, id: string): { o: IRObject; floor: number } | null {
  const o = (map.ir.objects ?? []).find((q) => q.id === id);
  if (!o) return null;
  const s = map.ir.spaces.find((q) => q.id === o.space);
  return s ? { o, floor: s.floor } : null;
}

/**
 * An object of `map` placed at `pose` (cells, radians) from `shape` (null: gone, no geometry). Throws when the parts fail
 * build's checks: a change the map's build would refuse is refused too.
 */
export function objectGeometry(map: AuthoredMap, id: string, pose: Pose, shape: ShapeSource | null, E: Pick<Envelope, 'lattice' | 'slope'>, S: ShapeRules): ObjectGeometry {
  const out: ObjectGeometry = { colliders: [], kinds: [], walk: [], skins: [] };
  if (!shape) return out;
  const r = irObject(map, id);
  if (!r) throw new Error(`shapes: no object '${id}' on ${map.id}`);
  const { o, floor } = r;
  const P = objectParts(o, pose, shape, { id: o.space, floor }, S, E);
  if (!P.built) throw new Error(`shapes: object '${id}' refused: ${P.failures.map((f) => `${f.where} ${f.detail}`).join('; ')}`);
  const PER = Math.round(1 / E.lattice), cosWalk = dcos((E.slope.walk * Math.PI) / 180);
  for (const p of P.built.parts) {
    const solid = p.kind === 'solid', sight = p.kind !== 'grate';
    const G = partGeometry(p, PER, { material: map.physical[p.side], role: p.side, blocksShots: solid, blocksSight: sight, foliage: false, object: p.object });
    out.skins.push(partSkin(p, G, []));
    if (!p.collide) continue;
    out.colliders.push(G.collider); out.kinds.push(partKind(p));
    if (!p.walk) continue;
    const axis = G.collider.shape === 'box' && G.collider.yaw === 0;
    for (let t = 0; t < G.tris.length; t += 3) {
      const a = G.tris[t], b = G.tris[t + 1], c = G.tris[t + 2], up = upOf(G.pos, a, b, c);
      if (axis && up > 0.5) continue;
      if (up >= cosWalk) for (const v of [a, b, c]) out.walk.push(G.pos[3 * v], G.pos[3 * v + 1], G.pos[3 * v + 2]);
    }
    if (axis && G.collider.shape === 'box') {
      // the top quad as emit's navQuad writes it: (x0, z0) → (x0, z1) → (x1, z1) → (x1, z0), two triangles 0 1 2, 0 2 3
      const C = G.collider, x0 = C.centre[0] - C.half[0], x1 = C.centre[0] + C.half[0], z0 = C.centre[2] - C.half[2], z1 = C.centre[2] + C.half[2], y = C.centre[1] + C.half[1];
      out.walk.push(x0, y, z0, x0, y, z1, x1, y, z1, x0, y, z0, x1, y, z1, x1, y, z0);
    }
  }
  return out;
}
