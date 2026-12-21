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
import { BlendMode, DoubleSide, FrontSide, LightingModel, MaterialBlending, NodeMaterial, Vector3, type Texture } from 'three/webgpu';
import { Discard, Fn, attribute, clamp, diffuseColor, dot, float, floor, fract, length, max, min, mix, mrt, normalView, normalWorld, packNormalToRGB, positionWorld, select, smoothstep, texture, uniform, vec2, vec3, vec4 } from 'three/tsl';
import { PICTURE, type Picture } from '../../rules/picture';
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

/** Props between the lens and the Pokémon fade (task I2b; its look task TW2, D54 item 4): props never stop the 3D rig's
 *  lens (render/rigworld.ts, owner 2026-11-18), so the world material of a prop role (FRAMING.lensPasses) keeps I2b's two
 *  rules of where a prop gives way (render/tilestage.ts BB_FS): within 1.1 m of the line from the lens to the Pokémon,
 *  on the lens's side of it, and near the lens out to where the Pokémon stands (full from 3/8 of that in). Dressing near
 *  a low lens takes the second rule too (owner, D16; F97): G1b's dressing materials pass it.
 *  TW2: in place of I2b's 50 % screen door and ordered dissolve, smooth partial transparency (no blur, no distortion):
 *  inside the line a prop keeps `PICTURE.seeThrough.minOpacity`, at the lens `nearOpacity`, across a soft band of
 *  `edge` metres at the rules' edges. The line follows the lens and the Pokémon at `fadeSpeed` a second, so a prop coming
 *  into the way fades out over time and one leaving it fades back. Drawing only: collision, the aim and attack
 *  obstruction never read it. Written once a frame by the scene */
export class LensDissolve {
  readonly lens = new Vector3(); readonly subject = new Vector3(); readonly feet = new Vector3(); readonly behind = new Vector3(0, 0, 1);
  readonly uLens: N = uniform(this.lens); readonly uSubject: N = uniform(this.subject); readonly uFeet: N = uniform(this.feet); readonly uBehind: N = uniform(this.behind);
  readonly uNear: N = uniform(4);
  /** the line's length (m), for the soft band along it */
  readonly uLen: N = uniform(1);
  /** the testing values (rules/picture.ts PICTURE.seeThrough), written by `set` */
  readonly uMin: N = uniform(PICTURE.seeThrough.minOpacity); readonly uNearMin: N = uniform(PICTURE.seeThrough.nearOpacity); readonly uEdge: N = uniform(PICTURE.seeThrough.edge);
  /** task TW3: the experiment camera's concealment row (rules/camx.ts CAMX.conceal: 1 fades as today, 0 never), read only
   *  by the experiment's materials (TacFade) */
  readonly uConceal: N = uniform(1);
  private primed = false;
  /** the lens, the Pokémon's feet and its sight point (the 3D rig's origin), the frame's seconds, and the testing values
   *  (the page's, through the scene's host: render/threehost.ts): the line follows them at the fade speed (a jump of
   *  more than 4 m, a respawn or a new map, is taken at once) */
  set(lens: readonly number[], feet: readonly number[], subject: readonly number[], dt = 0, T: Picture['seeThrough'] = PICTURE.seeThrough) {
    const jump = Math.hypot(lens[0] - this.lens.x, lens[1] - this.lens.y, lens[2] - this.lens.z) > 4 || Math.hypot(feet[0] - this.feet.x, feet[1] - this.feet.y, feet[2] - this.feet.z) > 4;
    const k = !this.primed || jump || !(T.fadeSpeed > 0) ? 1 : 1 - Math.exp(-Math.max(0, dt) * T.fadeSpeed);
    const ease = (v: Vector3, to: readonly number[]) => v.set(v.x + (to[0] - v.x) * k, v.y + (to[1] - v.y) * k, v.z + (to[2] - v.z) * k);
    ease(this.lens, lens); ease(this.feet, feet); ease(this.subject, subject);
    this.primed = true;
    const bx = this.lens.x - this.feet.x, bz = this.lens.z - this.feet.z, bl = Math.hypot(bx, bz) || 1;
    this.behind.set(bx / bl, 0, bz / bl);
    this.uNear.value = Math.max(4, bl + 0.5);
    this.uLen.value = Math.max(0.1, this.subject.distanceTo(this.lens));
    this.uMin.value = T.minOpacity; this.uNearMin.value = T.nearOpacity; this.uEdge.value = Math.max(0.01, T.edge);
  }
  /** the near-lens zone's reach about the lens (m, on the ground plane) and the line's ends, for the scene's culling of
   *  the fading twins (render/three/view.ts) */
  reach(): { near: number; edge: number } { return { near: this.uNear.value as number, edge: this.uEdge.value as number }; }
}

/** a world fragment's opacity under the lens fade (1: solid): the line rule and the near-lens rule, each with soft edges */
function lensOpacity(D: LensDissolve): N {
  const vW: N = positionWorld;
  const ab: N = D.uSubject.sub(D.uLens), ap: N = vW.sub(D.uLens);
  const t: N = clamp(dot(ap, ab).div(max(dot(ab, ab), 1e-4)), 0, 1);
  const e: N = D.uEdge;
  // inside 1.1 m of the line, short of 0.93 of the way to the Pokémon, and 0.2 m or more on the lens's side of its feet
  const inLine: N = float(1).sub(smoothstep(float(1.1).sub(e), 1.1, length(vW.sub(D.uLens.add(ab.mul(t))))))
    .mul(float(1).sub(smoothstep(float(0.93).sub(e.div(D.uLen)), 0.93, t)))
    .mul(smoothstep(0.2, float(0.2).add(e), dot(vW.sub(D.uFeet), D.uBehind)));
  const nl: N = smoothstep(D.uNear, D.uNear.mul(0.375), length(vW.xz.sub(D.uLens.xz)));
  return min(mix(float(1), D.uMin, inLine), mix(float(1), D.uNearMin, nl));
}

/** the two parts of a prop role's material (task TW2): `solid` draws what is solid (opacity 1) with depth; `fade` draws only
 *  what fades, blended, with no depth and no ink (render/three/view.ts gives each prop mesh a twin with it), so what is
 *  behind a fading prop shows through it, and the own silhouette never draws over it */
export type LensPart = 'solid' | 'fade';
/** an opacity this close to 1 counts as solid */
const SOLID = 0.999;

/** Task TW3: the experiment camera's fade (D61 item 2): a material built with it fades a fragment by the gameplay class of
 *  the collider it is drawn for (the vertex attribute `aTac`, render/world3d/tactical.ts: 0 clear, 1 conceal, 2 retract),
 *  never by its role. Clear fades; retract never does (the camera moves instead); conceal fades as the camera with the
 *  flag off would (`today`: the role fades today) times the concealment row. Built only once the flag is first on
 *  (render/three/view.ts), so the page with the flag off builds exactly today's materials */
export interface TacFade { today: boolean }
function tacWeight(D: LensDissolve, T: TacFade): N {
  const cls: N = attribute('aTac', 'float');
  return select(cls.lessThan(0.5), float(1), select(cls.lessThan(1.5), D.uConceal.mul(T.today ? 1 : 0), float(0)));
}

/** a world fragment a prop role draws: its part of the lens fade */
function dissolved(D: LensDissolve, colour: N, part: LensPart, tac?: TacFade): N {
  return Fn(() => {
    let o: N = lensOpacity(D);
    if (tac) o = mix(float(1), o, tacWeight(D, tac));
    if (part === 'solid') { Discard(o.lessThan(SOLID)); return colour; }
    Discard(o.greaterThanEqual(SOLID));
    return vec4(colour.rgb, o);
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
  /** `ao`: the occlusion node (1 open, less where surfaces touch), or null for none; `aoDirect` its share on the key light */
  constructor(private readonly r: Ramp, private readonly W: WorldLight, private readonly tint: [number, number, number], private readonly ao: N | null = null, private readonly aoDirect = 0, private readonly wrap = 0) { super(); }
  direct({ lightDirection, lightColor, reflectedLight }: N) {
    // EA2c: leaf wrap, light reaching the far side of a leaf cluster (n·l shifted by `wrap`, rescaled); 0 builds no node
    const ndl = this.wrap > 0 ? normalView.dot(lightDirection).add(this.wrap).div(1 + this.wrap).clamp() : normalView.dot(lightDirection).clamp();
    let lit: N = ramp(ndl, this.r).mul(lightColor).mul(diffuseColor.rgb);
    // EA2b: a share of the contact occlusion darkens the key light too (envart aoDirect); terms at zero build no node
    if (this.ao && this.aoDirect > 0) lit = lit.mul(mix(float(1), this.ao, this.aoDirect));
    reflectedLight.directDiffuse.addAssign(lit);
  }
  indirect(builder: N) {
    const { reflectedLight } = builder.context;
    const sky: N = attribute('aSky', 'float');
    let amb: N = mix(cube(normalWorld, this.W.uEnclosed), cube(normalWorld, this.W.uOpen), sky).mul(vec3(...this.tint));
    // EA2b: the baked contact occlusion removes `ao` of the ambient where surfaces touch (terms at zero build no node)
    if (this.ao) amb = amb.mul(this.ao);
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
/** smooth value noise in 0..1 with a wave length in metres, from the hash (four sines a sample) */
function hashNoise(wave: number, salt: number): N {
  const q: N = positionWorld.xz.div(wave).add(salt * 17.3), i: N = floor(q), f: N = fract(q), u: N = f.mul(f).mul(float(3).sub(f.mul(2)));
  const a: N = h2(i), b: N = h2(i.add(vec2(1, 0))), c: N = h2(i.add(vec2(0, 1))), d: N = h2(i.add(vec2(1, 1)));
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}
/** EA2b-R: the noise tile (render/world3d/envbake.ts noiseTile) the material being built samples instead, one fetch a
 *  sample (the round's frame budget); set only while a round-2 material builds its nodes, so round 1 draws as before */
let tile: Texture | null = null;
const TILE_CELLS = 16;
const CH = ['x', 'y', 'z', 'w'] as const;
/** smooth value noise in 0..1 with a wave length in metres: from the tile when one is set (a channel and an offset per
 *  salt, so uses do not repeat one another), else from the hash */
function vnoise(wave: number, salt: number): N {
  if (!tile) return hashNoise(wave, salt);
  const off = vec2((salt * 0.1373) % 1, (salt * 0.3119) % 1);
  return (texture(tile, positionWorld.xz.div(wave * TILE_CELLS).add(off)) as N)[CH[salt % 4]];
}

/** the ground field's textures and their plan (EA2b-R; render/world3d/envfield.ts): `tex` RGBA = path, water, foot, ao;
 *  `height` R = the ground's height */
export interface EnvFieldTextures { tex: Texture; height: Texture; x0: number; z0: number; w: number; d: number }

/** what a material takes from the environment base (task EA2b): the terms, and for a ground role the four colours of the
 *  blend (grass, dirt, moss, bank; sRGB). EA2b-R: the field's textures (`field`), and whether the role is the ground's
 *  (`ground`: the field paints it; any other role reads the field for a wall's base) */
export interface EnvMaterial { terms: EnvTerms; blend?: [[number, number, number], [number, number, number], [number, number, number], [number, number, number]]; field?: EnvFieldTextures; ground?: boolean; noise?: Texture; veg?: VegMaterial }
/** EA2c: an asset's colour slot (src/rules/envart.ts ENV_SLOTS): the per-vertex shade the Blender script painted
 *  (`aShade`, a colour multiplier), its strength (0 builds no node), and the leaf wrap (0 builds no node) */
export interface VegMaterial { shade: number; wrap: number }

/** EA2b-R: the field's nodes a material reads: the ground's four channels at the fragment, and for a steep face the
 *  height over the ground at its foot (read 0.4 m out along the face's normal) and how steep it is */
interface FieldNodes { F: N; h: N; side: N }
function fieldNodes(fx: EnvFieldTextures): FieldNodes {
  const uvOf = (xz: N): N => xz.sub(vec2(fx.x0, fx.z0)).div(vec2(fx.w, fx.d));
  const F: N = texture(fx.tex, uvOf(positionWorld.xz));
  const gh: N = texture(fx.height, uvOf(positionWorld.xz.add(normalWorld.xz.mul(0.4)))).x;
  return { F, h: positionWorld.y.sub(gh), side: float(1).sub(smoothstep(0.35, 0.6, normalWorld.y.abs())) };
}

/** EA2b-R: the occlusion a material's light takes: round 1's per-vertex contact occlusion, or with the field the ground's
 *  broad occlusion from the field and the contact darkening at a wall's foot, on the ground and on the wall's base */
function occlusion(env: EnvMaterial | undefined, fn: FieldNodes | null): N | null {
  if (!env || !(env.terms.ao > 0 || (fn && env.terms.contact > 0))) return null;
  const T = env.terms;
  if (fn && env.ground) {
    let o: N = mix(float(1), fn.F.w, T.ao);
    if (T.contact > 0) o = o.mul(float(1).sub(float(1).sub(smoothstep(0, T.contactReach, fn.F.z)).mul(T.contact)));
    return o;
  }
  let o: N = T.ao > 0 ? mix(float(1), attribute('aAO', 'float'), T.ao) : float(1);
  if (fn && T.contact > 0) o = o.mul(float(1).sub(float(1).sub(smoothstep(0, T.contactReach * 0.6, fn.h)).mul(fn.side).mul(T.contact)));
  return o;
}

/** EA2b-R: the ground painted from the field (docs/RENDER3D.md "Environment art (EA2b-R)"): grass by its surroundings,
 *  the damp and moss at a wall's foot, the bank's soil, the path, the bank's wet edge, in that order. Every edge is a
 *  threshold on a distance broken by noise at three scales, so it is sharp and ragged at the pixel, never a gradient
 *  between vertices. Terms at zero build no node */
function fieldGround(c0: N, T: EnvTerms, fn: FieldNodes): N {
  const F = fn.F;
  let c: N = c0;
  const n1: N = vnoise(0.9, 11).sub(0.5), n2: N = vnoise(2.7, 12).sub(0.5), n3: N = vnoise(0.3, 13).sub(0.5);
  if (T.grassField > 0) {
    // lush toward water, a wall's foot and closed-in ground, a slow break-up, drier on higher ground
    const moist: N = float(1).sub(smoothstep(0, T.moistReach, F.y)), foot: N = float(1).sub(smoothstep(0, T.moistReach * 0.4, F.z));
    const closed: N = float(1).sub(F.w), brk: N = vnoise(18, 17).sub(0.5).mul(2 * T.grassBreak), elev: N = clamp(positionWorld.y.mul(T.elevLean), -0.5, 0.5);
    const lush: N = clamp(moist.mul(0.85).add(foot.mul(0.5)).add(closed.mul(0.8)).add(brk.mul(0.35)).sub(elev).add(0.12), 0, 1);
    c = mix(c, vec3(...lin(T.grassLush)), lush.mul(T.grassField));
  }
  if (T.wallMoss > 0 && T.mossReach > 0) {
    // moss in patches with a sharp, ragged edge, reaching out from the foot to about `mossReach`
    const m: N = float(1).sub(smoothstep(T.mossReach * 0.7 - 0.04, T.mossReach * 0.7 + 0.04, F.z.add(n1.mul(0.7)).add(n3.mul(0.35))));
    c = mix(c, vec3(...lin(T.mossColour)), m.mul(0.9));
  }
  if (T.damp > 0) {
    // the damp darkens whatever is at the foot, moss included: a soft band (moisture has no edge)
    const d: N = float(1).sub(smoothstep(0, T.dampReach, F.z.add(n1.mul(0.25))));
    c = mix(c, c.mul(vec3(...T.dampColour)), d.mul(T.damp));
  }
  const bankOn = T.bankWet + T.bankDry > 0, wd: N = bankOn ? F.y.add(n1.mul(T.bankRagged)).add(n2.mul(T.bankRagged * 0.6)) : null, e = 0.05;
  if (bankOn && T.bankDry > 0) {
    const soil: N = float(1).sub(smoothstep(T.bankWet + T.bankDry - e, T.bankWet + T.bankDry + e, wd));
    c = mix(c, vec3(...lin(T.bankSoil)).mul(float(1).add(n3.mul(0.2))), soil);
  }
  if (T.pathEdge > 0 || T.pathRagged > 0) {
    // the width changes at two scales along the path, a long swell and a shorter one, leaning to wider than the path's
    // own width (a worn path spreads where it is walked; it never thins to a thread)
    const wv: N = vnoise(T.pathWidthWave, 14).sub(0.38).mul(2 * T.pathWidthVar * 0.7).add(vnoise(T.pathWidthWave * 0.4, 18).sub(0.38).mul(2 * T.pathWidthVar * 0.3));
    const dp: N = F.x.sub(wv).add(n1.mul(T.pathRagged)).add(n2.mul(T.pathRagged * 0.7)).add(n3.mul(T.pathRagged * 0.3));
    const soft: N = mix(float(Math.max(0.005, T.pathEdge)), float(Math.max(0.005, T.pathSoft)), smoothstep(1 - T.pathSoftShare - 0.08, 1 - T.pathSoftShare + 0.08, vnoise(6, 15)));
    const dirt: N = float(1).sub(smoothstep(float(0).sub(soft), soft, dp));
    // the soil varies toward its worn colour in broad patches, with sparse small flecks of it (small-scale definition,
    // the concept's 04 and 09, never per-pixel noise: each fleck is a threshold on a 0.35 m field, sharp-edged)
    const worn: N = smoothstep(0.3, 0.75, vnoise(1.4, 16)).mul(T.dirtVar);
    const fleck: N = smoothstep(0.74, 0.78, vnoise(0.35, 19)).mul(T.dirtVar * 0.8);
    const dc: N = mix(vec3(...lin(T.dirtColour)), vec3(...lin(T.dirtDeep)), clamp(worn.add(fleck), 0, 1));
    c = mix(c, dc, dirt);
  }
  if (bankOn && T.bankWet > 0) {
    const wet: N = float(1).sub(smoothstep(T.bankWet - e, T.bankWet + e, wd));
    c = mix(c, vec3(...lin(T.bankDamp)), wet);
  }
  return c;
}

/** EA2b-R: a steep face's base: moss up to `wallMossHeight` m over the ground at its foot (a ragged top), and the damp
 *  darkening of its lowest 0.35 m */
function fieldWall(c0: N, T: EnvTerms, fn: FieldNodes): N {
  let c: N = c0;
  const above: N = smoothstep(-0.08, 0, fn.h);
  if (T.wallMoss > 0 && T.wallMossHeight > 0) {
    // a sharp, ragged top edge (moss stops, it does not fade), its height varying along the wall at two scales
    const nm: N = vnoise(0.8, 21).sub(0.5).mul(T.wallMossHeight * 0.9).add(vnoise(0.22, 22).sub(0.5).mul(T.wallMossHeight * 0.3));
    const m: N = float(1).sub(smoothstep(T.wallMossHeight * 0.85 - 0.025, T.wallMossHeight * 0.85 + 0.025, fn.h.sub(nm))).mul(fn.side).mul(above);
    c = mix(c, vec3(...lin(T.mossColour)), m.mul(T.wallMoss));
  }
  if (T.damp > 0) {
    const d: N = float(1).sub(smoothstep(0, 0.35, fn.h)).mul(fn.side).mul(above);
    c = mix(c, c.mul(vec3(...T.dampColour)), d.mul(T.damp));
  }
  return c;
}

/** the paint terms on the base colour (Q23.6): facet tone, the vertical gradient below the local top, strata on steep
 *  faces. Terms at zero build no nodes. EA2b adds, only with `env`: the ground's blend of four colours in place of the
 *  one base, then world-space colour variation and the lit-top tint. EA2b-R: with the field, the ground is painted from
 *  it and a steep face's base takes moss and damp */
function painted(base: [number, number, number], P: PaintBlock, env?: EnvMaterial, fn?: FieldNodes | null): N {
  let c: N = vec3(...lin(base));
  // EA2c: the painted value of a plant's vertex (lighter outer leaves, darker inner ones, a stem's foot)
  if (env?.veg && env.veg.shade > 0) c = c.mul(mix(float(1), attribute('aShade', 'float'), env.veg.shade));
  if (fn && env) c = env.ground ? fieldGround(c, env.terms, fn) : fieldWall(c, env.terms, fn);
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
 *  role, which fades between the lens and the Pokémon, and `part` which part of the fade this material draws (TW2: the
 *  `fade` part is blended, with no depth, and leaves the normal target as it is); `front`: back faces culled (G1b,
 *  F148: generated maps, whose faces `emit` and the builders wind outward) */
export function worldMaterial(m: RoleMaterial, P: PaintBlock, W: WorldLight, normals = false, lens?: LensDissolve, front = false, env?: EnvMaterial, part: LensPart = 'solid', tac?: TacFade): NodeMaterial {
  const fn = env?.field && env.terms.field > 0 ? fieldNodes(env.field) : null;
  const ao = occlusion(env, fn);
  const mat = new WorldNodeMaterial(() => new WorldLighting(m.ramp, W, m.shadowTint, ao, env?.terms.aoDirect ?? 0, env?.veg?.wrap ?? 0));
  tile = fn && env?.noise ? env.noise : null;
  try { mat.colorNode = lens ? dissolved(lens, vec4(painted(m.base, P, env, fn), 1), part, tac) : vec4(painted(m.base, P, env, fn), 1); } finally { tile = null; }
  const fading = !!lens && part === 'fade';
  // the fading part writes the normal target with alpha 0 under its own (the material's) blending: the target keeps what
  // is behind the prop, so the ink pass outlines that, not the fading prop
  if (normals) mat.mrtNode = fading ? mrt({ normal: vec4(0, 0, 0, 0) }).setBlendMode('normal', new BlendMode(MaterialBlending)) : mrt({ normal: normalTarget(m.ink) });
  if (fading) { mat.transparent = true; mat.depthWrite = false; mat.forceSinglePass = true; }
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
