// Pokémon in the world's light, the scene's side (task EA2a; rules/actorlight.ts; docs/RENDER3D.md "Pokémon in the
// world's light"): the contact darkening's material and quads, from render/world3d/actorlists.ts contactList. Built
// whenever the treatment has a contact darkening (render/three/view.ts; the default `shade` has one since EA2a-P); the
// lit card itself is render/three/billboard.ts litCreatureMaterial.
import { DoubleSide, MeshBasicNodeMaterial } from 'three/webgpu';
import { Discard, Fn, attribute, clamp, float, length, positionGeometry, pow, smoothstep, uniform, varying, vec3, vec4 } from 'three/tsl';
import { Quads } from './effects';

type N = any; // TSL node chains are loosely typed in @types/three 0.187 (S2 F42)

/** the contact darkening: a soft disc on the ground under the feet (8 floats: x y z r | opacity 0 0 0) */
export function contactMaterial(): { material: MeshBasicNodeMaterial; uStrength: N } {
  const iP: N = attribute('iP', 'vec4'), iA: N = attribute('iA', 'vec4');
  const corner: N = (positionGeometry as N).xy;
  const uStrength: N = uniform(0);
  const m = new MeshBasicNodeMaterial();
  m.side = DoubleSide;
  m.positionNode = vec3(iP.x.add(corner.x.mul(iP.w)), iP.y, iP.z.add(corner.y.mul(iP.w)));
  const vC: N = varying(corner), vA: N = varying(iA.x);
  m.colorNode = Fn(() => {
    const r = length(vC);
    Discard(r.greaterThan(1.0));
    // a squared falloff from the centre, darkest under the feet; alpha as the decals' (linear light, effects.ts)
    const a: N = pow(smoothstep(1.0, 0.0, r), 2.0).mul(uStrength).mul(vA);
    return vec4(vec3(0.02, 0.02, 0.04), float(1).sub(pow(float(1).sub(clamp(a, 0, 1)), 2.2)));
  })();
  m.transparent = true; m.depthWrite = false; m.fog = false;
  m.polygonOffset = true; m.polygonOffsetFactor = -2; m.polygonOffsetUnits = -4;
  return { material: m, uStrength };
}

const CORNERS = [-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0];
const IDX = [0, 1, 2, 0, 2, 3];
export const contactQuads = (m: MeshBasicNodeMaterial, cap: number) => new Quads(['iP', 'iA'], CORNERS, IDX, m, cap);
