// The world material family (docs/WORLDGEN3D.md Q18.2 as superseded by Q23; docs/RENDER3D.md "The material family"):
// one TSL node material for every opaque world surface, driven by a role's resolved parameters, never by a biome:
//   - a diffuse ramp from continuous (bands 0) to banded, on the key light (one DirectionalLight with its shadow map);
//   - the ambient rig: two sets of six colours (open sky, enclosed), blended by the vertex's baked sky visibility and
//     read by the world normal as an ambient cube, times the role's shadow tint (tinted shadows, never black);
//   - the baked lamp channel (per-vertex local light) times the time-of-day lamp strength;
//   - the profile's paint terms: facet tone, vertical gradient, strata (edge light is drawn by the ink pass);
//   - emissive for self-lit liquids.
// The liquid kind is the same family with transparency (Q18.3). Normal modes are the geometry's (render/world3d/mesh.ts).
// Every value here comes from a ResolvedStyle (rules/styles) or the LightUniforms of the one time-of-day path.
import { DoubleSide, FrontSide, LightingModel, NodeMaterial, Vector3 } from 'three/webgpu';
import { Discard, Fn, attribute, clamp, diffuseColor, dot, float, floor, fract, length, max, min, mix, mod, mrt, normalView, normalWorld, packNormalToRGB, positionWorld, screenCoordinate, select, smoothstep, uniform, vec2, vec3, vec4 } from 'three/tsl';
import type { Ramp } from '../../rules/styles/profiles';
import type { RoleMaterial } from '../../rules/styles/resolve';
import type { PaintBlock } from '../../rules/styles/profiles';
import { srgbToLinear, type LightUniforms } from '../world3d/lighting';
import type { EnvTerms } from '../../rules/envart';

type N = any; // TSL node chains are loosely typed in @types/three 0.187 (S2 F42)

/** the light rig's uniforms, shared by every world material and written only by `apply` (the one path, D12) */
export class WorldLight {
  readonly open = Array.from({ length: 6 }, () => new Vector3());
  readonly enclosed = Array.from({ length: 6 }, () => new Vector3());
  readonly uOpen: N[] = this.open.map((v) => uniform(v));
  readonly uEnclosed: N[] = this.enclosed.map((v) => uniform(v));
  readonly uLamp: N = uniform(0);
  apply(L: LightUniforms) {
    for (let i = 0; i < 6; i++) {
      this.open[i].set(L.ambOpen[i * 3], L.ambOpen[i * 3 + 1], L.ambOpen[i * 3 + 2]);
      this.enclosed[i].set(L.ambEnclosed[i * 3], L.ambEnclosed[i * 3 + 1], L.ambEnclosed[i * 3 + 2]);
    }
    this.uLamp.value = L.lamp;
  }
}

/** Props between the lens and the Pokémon dissolve (task I2b): props never stop the 3D rig's lens (render/rigworld.ts,
 *  owner 2026-11-18), so the world material of a prop role (FRAMING.lensPasses) transcribes the old billboard props' two
 *  rules (render/tilestage.ts BB_FS): a 50 % screen door within 1.1 m of the line from the lens to the Pokémon, on the
 *  lens's side of it, and an ordered dissolve near the lens out to where the Pokémon stands (full from 3/8 of that in).
 *  Dressing near a low lens takes the second rule too (owner, D16; F97): G1b's dressing materials pass it. Written once a
 *  frame by the scene */
export class LensDissolve {
  readonly lens = new Vector3(); readonly subject = new Vector3(); readonly feet = new Vector3(); readonly behind = new Vector3(0, 0, 1);
  readonly uLens: N = uniform(this.lens); readonly uSubject: N = uniform(this.subject); readonly uFeet: N = uniform(this.feet); readonly uBehind: N = uniform(this.behind);
  readonly uNear: N = uniform(4);
  /** the lens, the Pokémon's feet and its sight point (the 3D rig's origin) */
  set(lens: readonly number[], feet: readonly number[], subject: readonly number[]) {
    this.lens.set(lens[0], lens[1], lens[2]); this.feet.set(feet[0], feet[1], feet[2]); this.subject.set(subject[0], subject[1], subject[2]);
    const bx = lens[0] - feet[0], bz = lens[2] - feet[2], bl = Math.hypot(bx, bz) || 1;
    this.behind.set(bx / bl, 0, bz / bl);
    this.uNear.value = Math.max(4, bl + 0.5);
  }
}

/** a world fragment a prop role draws: discarded where the lens dissolve says so */
function dissolved(D: LensDissolve, colour: N): N {
  return Fn(() => {
    const vW: N = positionWorld;
    const ab: N = D.uSubject.sub(D.uLens), ap: N = vW.sub(D.uLens);
    const t: N = clamp(dot(ap, ab).div(max(dot(ab, ab), 1e-4)), 0, 1);
    const q: N = mod(floor(screenCoordinate.xy), 2.0);
    Discard(t.lessThan(0.93).and(length(vW.sub(D.uLens.add(ab.mul(t)))).lessThan(1.1)).and(dot(vW.sub(D.uFeet), D.uBehind).greaterThan(0.2)).and(q.x.equal(q.y)));
    const nl: N = smoothstep(D.uNear, D.uNear.mul(0.375), length(vW.xz.sub(D.uLens.xz)));
    const g: N = mod(floor(screenCoordinate.xy), 4.0);
    const bayer: N = mod(g.x.mul(2).add(g.y.mul(5)), 8.0).add(0.5).div(8);
    Discard(bayer.lessThan(nl));
    return colour;
  })();
}

/** the ramp on n·l: continuous, or `bands` steps with soft edges */
function ramp(ndl: N, r: Ramp): N {
  if (r.bands <= 0) return ndl;
  const x = ndl.mul(r.bands);
  const s = Math.max(0.001, r.soft);
  return clamp(floor(x).add(smoothstep(float(1 - s), float(1), fract(x))).div(r.bands), 0, 1);
}

/** an ambient cube: the six colours weighted by the squared normal components, the sign picking each axis's side */
function cube(n: N, six: N[]): N {
  const n2 = n.mul(n);
  return select(n.x.greaterThan(0), six[0], six[1]).mul(n2.x)
    .add(select(n.y.greaterThan(0), six[2], six[3]).mul(n2.y))
    .add(select(n.z.greaterThan(0), six[4], six[5]).mul(n2.z));
}

class WorldLighting extends LightingModel {
  constructor(private readonly r: Ramp, private readonly W: WorldLight, private readonly tint: [number, number, number], private readonly ao = 0, private readonly aoDirect = 0) { super(); }
  direct({ lightDirection, lightColor, reflectedLight }: N) {
    const ndl = normalView.dot(lightDirection).clamp();
    let lit: N = ramp(ndl, this.r).mul(lightColor).mul(diffuseColor.rgb);
    // EA2b: a share of the contact occlusion darkens the key light too (envart aoDirect); terms at zero build no node
    if (this.ao > 0 && this.aoDirect > 0) lit = lit.mul(mix(float(1), attribute('aAO', 'float'), this.ao * this.aoDirect));
    reflectedLight.directDiffuse.addAssign(lit);
  }
  indirect(builder: N) {
    const { reflectedLight } = builder.context;
    const sky: N = attribute('aSky', 'float');
    let amb: N = mix(cube(normalWorld, this.W.uEnclosed), cube(normalWorld, this.W.uOpen), sky).mul(vec3(...this.tint));
    // EA2b: the baked contact occlusion removes `ao` of the ambient where surfaces touch (terms at zero build no node)
    if (this.ao > 0) amb = amb.mul(mix(float(1), attribute('aAO', 'float'), this.ao));
    const lamp: N = attribute('aLamp', 'vec3').mul(this.W.uLamp);
    reflectedLight.indirectDiffuse.addAssign(amb.add(lamp).mul(diffuseColor.rgb));
  }
}

class WorldNodeMaterial extends NodeMaterial {
  constructor(private readonly make: () => LightingModel) { super(); this.lights = true; }
  setupLightingModel() { return this.make(); }
}

const lin = (c: [number, number, number]): [number, number, number] => [srgbToLinear(c[0]), srgbToLinear(c[1]), srgbToLinear(c[2])];

/** a hash of a lattice point to 0..1 (the shader twin of render/world3d/envbake.ts valueNoise) */
const h2 = (p: N): N => fract(dot(p, vec2(127.1, 311.7)).sin().mul(43758.5453));
/** smooth value noise in 0..1 with a wave length in metres */
function vnoise(wave: number, salt: number): N {
  const q: N = positionWorld.xz.div(wave).add(salt * 17.3), i: N = floor(q), f: N = fract(q), u: N = f.mul(f).mul(float(3).sub(f.mul(2)));
  const a: N = h2(i), b: N = h2(i.add(vec2(1, 0))), c: N = h2(i.add(vec2(0, 1))), d: N = h2(i.add(vec2(1, 1)));
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}

/** what a material takes from the environment base (task EA2b): the terms, and for a ground role the four colours of the
 *  blend (grass, dirt, moss, bank; sRGB) */
export interface EnvMaterial { terms: EnvTerms; blend?: [[number, number, number], [number, number, number], [number, number, number], [number, number, number]] }

/** the paint terms on the base colour (Q23.6): facet tone, the vertical gradient below the local top, strata on steep
 *  faces. Terms at zero build no nodes. EA2b adds, only with `env`: the ground's blend of four colours in place of the
 *  one base, then world-space colour variation and the lit-top tint */
function painted(base: [number, number, number], P: PaintBlock, env?: EnvMaterial): N {
  let c: N = vec3(...lin(base));
  if (env?.blend && env.terms.blend > 0) {
    const w: N = attribute('aBlend', 'vec4'), B = env.blend.map((x) => vec3(...lin(x)));
    const blended: N = B[0].mul(w.x).add(B[1].mul(w.y)).add(B[2].mul(w.z)).add(B[3].mul(w.w));
    c = mix(c, blended, env.terms.blend);
  }
  if (env) {
    const T = env.terms;
    if (T.varValue > 0 || T.varHue > 0) {
      const nl: N = vnoise(T.varLong, 1).sub(0.5).mul(2), ns: N = vnoise(T.varShort, 2).sub(0.5).mul(2), v: N = nl.mul(0.65).add(ns.mul(0.35));
      c = c.mul(float(1).add(v.mul(T.varValue)));
      if (T.varHue > 0) { const hh: N = vnoise(T.varLong * 1.7, 5).sub(0.5).mul(2).mul(T.varHue); c = c.mul(vec3(float(1).add(hh), float(1), float(1).sub(hh))); }
    }
    if (T.litTop > 0) {
      const up: N = smoothstep(0.55, 0.95, normalWorld.y);
      c = mix(c, c.mul(vec3(...lin(T.litTint))).mul(1.35), up.mul(T.litTop));
    }
  }
  if (P.facetTone > 0) {
    // by plane: the baked hash; locked to orientation: + on tops (normal within 60° of up), − on every other face
    const top: N = normalWorld.y.greaterThan(0.5);
    const f: N = P.facetMode === 'oriented' ? select(top, float(1), float(-1)) : attribute('aFacet', 'float');
    c = c.mul(float(1).add(f.mul(P.facetTone)));
  }
  if (P.verticalGradient > 0) c = c.mul(float(1).sub(min(float(1), attribute('aDepth', 'float').div(4)).mul(P.verticalGradient)));
  if (P.strata > 0) {
    const steep = float(1).sub(smoothstep(0.35, 0.6, normalWorld.y.abs()));
    const band = smoothstep(0.42, 0.5, fract(positionWorld.y.div(P.strataSpacing)));
    c = c.mul(float(1).sub(band.mul(steep).mul(P.strata)));
  }
  return c;
}

/** the normal target's value for a surface: view normal, and the ink share in alpha (render/three/passes.ts reads it).
 *  Set only when the pipeline has a normal target: with none, a material MRT would replace the colour output */
export const normalTarget = (ink: number): N => (vec4 as N)(packNormalToRGB(normalView), ink);

/** one role's opaque world material; `normals`: the pipeline has a normal target (a built pass needs it); `lens`: a prop
 *  role, which dissolves between the lens and the Pokémon; `front`: back faces culled (G1b, F148: generated maps, whose
 *  faces `emit` and the builders wind outward) */
export function worldMaterial(m: RoleMaterial, P: PaintBlock, W: WorldLight, normals = false, lens?: LensDissolve, front = false, env?: EnvMaterial): NodeMaterial {
  const mat = new WorldNodeMaterial(() => new WorldLighting(m.ramp, W, m.shadowTint, env?.terms.ao ?? 0, env?.terms.aoDirect ?? 0));
  mat.colorNode = lens ? dissolved(lens, vec4(painted(m.base, P, env), 1)) : vec4(painted(m.base, P, env), 1);
  if (normals) mat.mrtNode = mrt({ normal: normalTarget(m.ink) });
  // the adapter's side faces are not consistently wound (ROADMAP F104): DoubleSide until X1b deletes it
  mat.side = front ? FrontSide : DoubleSide;
  return mat;
}

/** a liquid's material: the same family, transparent, self-lit by its `emissive` share. `shallow` (G1c): the colour
 *  where the liquid is shallow, blended to `colour` by the vertex's baked liquid depth (render/world3d/mesh.ts) */
export function liquidMaterial(colour: [number, number, number], emissive: number, opacity: number, r: Ramp, W: WorldLight, shallow?: { colour: [number, number, number]; depth: number }): NodeMaterial {
  const mat = new WorldNodeMaterial(() => new WorldLighting(r, W, [1, 1, 1]));
  const deep = vec3(...lin(colour));
  const c: N = shallow ? mix(vec3(...lin(shallow.colour)), deep, clamp(attribute('aDepth', 'float').div(Math.max(0.05, shallow.depth)), 0, 1)) : deep;
  mat.colorNode = vec4(c, opacity);
  if (emissive > 0) (mat as N).emissiveNode = c.mul(emissive);
  mat.transparent = true; mat.depthWrite = false;
  return mat;
}
