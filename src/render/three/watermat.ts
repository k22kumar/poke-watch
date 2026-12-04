// The look of water's materials (task EA2e; docs/RENDER3D.md "Environment art (EA2e)"): TSL on both backends, every
// number from the look's data (src/rules/envwater.ts), the light from the world's one path (D12: the shared WorldLight
// uniforms, the sun as three's directional light). Four materials:
//   surface  per body: colour by the depth to the bed, the bed's stones seen through shallow water, foam at the shore and
//            round anything standing out of the water, ripple rings moving out from it, streaks carried by the flow,
//            white water where a fall lands, sun glints, the sky at a grazing view
//   sheet    the falls: a streaked sheet falling at the look's speed, white at the lip and at the foot
//   splash   solid white puffs that swell and settle (STYLE_NOTES §10), lit as the world is
//   mist     soft cards turned to the camera, drifting up and fading (F152)
// Animated by one uniform, the sim's time (`WaterUniforms.time`), so capture mode draws the same frame for the same tick.
// The surface's terms are summed in one place (`surfaceColour`) with a slot for a later reaction input (WR, D43 item 2:
// ripples, wakes and splashes from Pokémon), which this round leaves empty.
import { ClampToEdgeWrapping, CustomBlending, DataTexture, DataUtils, DoubleSide, FrontSide, HalfFloatType, LightingModel, LinearFilter, MeshBasicNodeMaterial, NodeMaterial, OneFactor, OneMinusSrcAlphaFactor, RGBAFormat, type Texture } from 'three/webgpu';
import { Fn, abs, attribute, cameraPosition, clamp, diffuseColor, dot, float, floor, fract, length, max, min, mix, normalView, normalWorld, normalize, positionGeometry, positionWorld, pow, select, sin, smoothstep, texture, uniform, varying, vec2, vec3, vec4 } from 'three/tsl';
import type { WaterLook } from '../../rules/envwater';
import type { WaterField } from '../world3d/water';
import { srgbToLinear } from '../world3d/lighting';
import type { WorldLight } from './worldmat';

type N = any; // TSL node chains are loosely typed in @types/three 0.187 (S2 F42)

/** the water's animated uniforms: the sim's time (s), written once a frame by the scene */
export class WaterUniforms {
  readonly time: N = uniform(0);
}

const lin = (c: readonly number[]): N => vec3(srgbToLinear(c[0]), srgbToLinear(c[1]), srgbToLinear(c[2]));

/** an ambient cube from the world's open-sky colours (the shared rig; worldmat.ts reads the same) */
function cube(n: N, six: N[]): N {
  const n2 = n.mul(n);
  return select(n.x.greaterThan(0), six[0], six[1]).mul(n2.x)
    .add(select(n.y.greaterThan(0), six[2], six[3]).mul(n2.y))
    .add(select(n.z.greaterThan(0), six[4], six[5]).mul(n2.z));
}

/** water's light: the key light on n·l (no bands: water is smooth), the open sky's ambient, and `glint` added on the key
 *  light only (so a glint goes out in shadow) */
class WaterLighting extends LightingModel {
  constructor(private readonly W: WorldLight, private readonly glint: N | null) { super(); }
  direct({ lightDirection, lightColor, reflectedLight }: N) {
    const ndl = normalView.dot(lightDirection).clamp();
    reflectedLight.directDiffuse.addAssign(ndl.mul(lightColor).mul(diffuseColor.rgb));
    if (this.glint) reflectedLight.directSpecular.addAssign(lightColor.mul(this.glint));
  }
  indirect(builder: N) {
    const { reflectedLight } = builder.context;
    reflectedLight.indirectDiffuse.addAssign(cube(normalWorld, this.W.uOpen).mul(diffuseColor.rgb));
  }
}

class WaterNodeMaterial extends NodeMaterial {
  constructor(private readonly make: () => LightingModel) { super(); this.lights = true; }
  setupLightingModel() { return this.make(); }
}

/** a 2D hash without sines (Hoskins' hash22): two values 0..1 per lattice point */
function hash22(p: N): N {
  let p3: N = fract(vec3(p.x, p.y, p.x).mul(vec3(0.1031, 0.103, 0.0973)));
  p3 = p3.add(dot(p3, vec3(p3.y, p3.z, p3.x).add(33.33)));
  return fract(vec2(p3.x.add(p3.y).mul(p3.z), p3.x.add(p3.z).mul(p3.y)));
}

/** the bed's flat stones: the distance to the nearest jittered cell centre (F1) and to the second (F2), cells of `size`
 *  m; F2 − F1 is small on a seam */
function cells(xz: N, size: number): { f1: N; f2: N } {
  const q: N = xz.div(size), i: N = floor(q), f: N = fract(q);
  let f1: N = float(8), f2: N = float(8);
  for (let y = -1; y <= 1; y++) for (let x = -1; x <= 1; x++) {
    const o = vec2(x, y), c: N = o.add(hash22(i.add(o)).mul(0.8).add(0.1)), d: N = length(c.sub(f));
    f2 = min(max(f1, d), f2); f1 = min(f1, d);
  }
  return { f1, f2 };
}

/** a field (render/world3d/water.ts) as a half-float texture, filtered linearly, clamped */
export function waterFieldTexture(F: WaterField): DataTexture {
  const h = new Uint16Array(F.data.length);
  for (let i = 0; i < h.length; i++) h[i] = DataUtils.toHalfFloat(F.data[i]);
  const t = new DataTexture(h, F.nx, F.nz, RGBAFormat, HalfFloatType);
  t.magFilter = LinearFilter; t.minFilter = LinearFilter; t.wrapS = ClampToEdgeWrapping; t.wrapT = ClampToEdgeWrapping;
  t.generateMipmaps = false; t.needsUpdate = true;
  return t;
}

/** what a surface fragment knows, for its terms and for a later reaction input (WR) */
export interface SurfaceNodes { shore: N; depth: N; flow: N; speed: N; time: N; xz: N }
/** a later term over the surface (WR): returns a foam amount 0..1 at the fragment; absent this round */
export type SurfaceTerm = (s: SurfaceNodes) => N;

/** the water surface of one body: the field's texture, the look, the shared light, the page's noise tile (four
 *  value-noise channels, repeating every 16 cells) and the sky's horizon colour (a reflection at a grazing view) */
export function waterSurfaceMaterial(F: WaterField, tex: Texture, L: WaterLook, W: WorldLight, U: WaterUniforms, noise: Texture, skyColour: N, extra?: SurfaceTerm): NodeMaterial {
  const w = F.nx * F.cell, d = F.nz * F.cell;
  const xz: N = positionWorld.xz;
  const fieldAt: N = texture(tex, xz.sub(vec2(F.x0, F.z0)).div(vec2(w, d)));
  const shore: N = fieldAt.x, depth: N = fieldAt.y, flow: N = vec2(fieldAt.z, fieldAt.w), speed: N = length(flow);
  const t: N = U.time;
  const nz = (p: N, wave: number, ch: 'x' | 'y' | 'z' | 'w'): N => (texture(noise, p.div(wave * 16)) as N)[ch];
  // the flow carries the streaks: two phases of a 2 s cycle, each sampling the noise moved back along the flow,
  // crossfaded so neither stretches too far (a flow map)
  // the noise is read in the flow's own frame, stretched four times along it, so what it carries reads as streaks
  const ph0: N = fract(t.mul(0.5)), ph1: N = fract(t.mul(0.5).add(0.5)), wgt: N = abs(ph0.mul(2).sub(1));
  const dir: N = flow.div(max(speed, 0.05)), along = (p: N): N => vec2(dot(p, dir).mul(0.25), dot(p, vec2(dir.y.negate(), dir.x)));
  const s0: N = nz(along(xz.sub(flow.mul(ph0.mul(2)))), L.streakSize, 'x'), s1: N = nz(along(xz.sub(flow.mul(ph1.mul(2)))).add(5.3), L.streakSize, 'x');
  const streakN: N = mix(s0, s1, wgt);
  // a glint ripple field drifting slowly, and a ragged break-up for the foam
  const rippleN: N = nz(xz.add(vec2(t.mul(0.21), t.mul(0.13))), L.glintSize, 'y');
  const ragged: N = nz(xz.add(vec2(t.mul(0.05), 0)), 0.6, 'z').sub(0.5).mul(2 * L.foamRagged);

  const surface: N = Fn(() => {
    const dd: N = smoothstep(0, L.deepDepth, depth);
    let c: N = mix(lin(L.shallow), lin(L.deep), dd);
    if (L.bed > 0) {
      // the bed's stones: lighter inside a cell, darker on a seam, seen less as the water deepens
      const C = cells(xz, L.bedCell), seam: N = smoothstep(0.015, 0.06, C.f2.sub(C.f1));
      const vis: N = float(1).sub(smoothstep(0, L.bedDepth, depth)).mul(L.bed);
      // each stone a little lighter toward its middle (F1 small), the seams a thin darker line
      const stone: N = mix(lin(L.bedLight), c, smoothstep(0.15, 0.55, C.f1));
      c = mix(c, mix(lin(L.bedSeam), stone, seam), vis);
    }
    // the sky at a grazing view (a cheap reflection)
    if (L.sky > 0) {
      const v: N = normalize(cameraPosition.sub(positionWorld)), f: N = pow(float(1).sub(max(v.y, 0)), 5).mul(L.sky);
      c = mix(c, skyColour, clamp(f, 0, 1));
    }
    let white: N = float(0);
    // streaks carried by the flow, stronger where it runs fast; white water where it runs fastest (a landing, a lip)
    const fast: N = clamp(speed.div(Math.max(0.01, L.landSpeed)), 0, 1);
    // streaks: thin lines along the noise's contours, carried by the flow, stronger where it runs fast
    if (L.streak > 0) {
      const line: N = float(1).sub(smoothstep(0.03, 0.08, abs(fract(streakN.mul(3)).sub(0.5))));
      white = white.add(line.mul(clamp(speed.div(Math.max(0.01, L.lipSpeed)), 0, 1)).mul(L.streak));
    }
    // white water: thin lines where the streak noise crosses a band, the band widening as the water runs faster
    if (L.whiteWater > 0) {
      const line: N = float(1).sub(smoothstep(0.0, fast.mul(0.05).add(0.012), abs(streakN.sub(0.5))));
      white = white.add(line.mul(smoothstep(0.35, 0.85, fast)).mul(L.whiteWater));
    }
    // ripple rings moving out from the shore, `rings` of them within reach, fading outward
    if (L.ring > 0 && L.rings > 0) {
      const r: N = shore.sub(L.foamWidth).sub(t.mul(L.ringSpeed)), band: N = fract(r.div(L.ringSpacing));
      const thin: N = smoothstep(0.0, 0.12, band).mul(float(1).sub(smoothstep(0.12, 0.3, band)));
      const within: N = float(1).sub(smoothstep(L.foamWidth, Math.min(L.ringReach, L.foamWidth + L.rings * L.ringSpacing), shore));
      white = white.add(thin.mul(within).mul(L.ring));
    }
    // foam: a sharp, ragged line at the shore and round anything standing out of the water
    if (L.foam > 0) white = white.add(float(1).sub(smoothstep(L.foamWidth * 0.8, L.foamWidth, shore.add(ragged))).mul(L.foam));
    if (extra) white = white.add(extra({ shore, depth, flow, speed, time: t, xz }));
    const k: N = clamp(white, 0, 1);
    c = mix(c, lin(L.foamColour), k);
    const a: N = mix(float(L.opacityShallow), float(L.opacityDeep), dd);
    return vec4(c, clamp(max(a, k), 0, 1));
  })();
  // glints: the ripple field's crests, on the key light only
  const glint: N | null = L.glint > 0 ? smoothstep(0.84, 0.9, rippleN).mul(L.glint) : null;
  const mat = new WaterNodeMaterial(() => new WaterLighting(W, glint));
  mat.colorNode = vec4(surface.rgb.mul(1 - L.selfLit), surface.a);
  (mat as N).emissiveNode = surface.rgb.mul(L.selfLit);
  mat.transparent = true; mat.depthWrite = false; mat.side = FrontSide;
  return mat;
}

/** the falls' sheets (render/world3d/water.ts fallsGeometry): streaks falling at `fallSpeed`, white at the lip and at
 *  the foot, softened at the run's two ends; self-lit by the falls' share, the rest on the world's light */
export function waterSheetMaterial(L: WaterLook, W: WorldLight, U: WaterUniforms, noise: Texture): NodeMaterial {
  const v: N = attribute('aV', 'float'), u: N = attribute('aU', 'float'), len: N = attribute('aLen', 'float'), wid: N = attribute('aWidth', 'float');
  const t: N = U.time;
  const colour: N = Fn(() => {
    // streaks: noise stretched down the sheet (across: fallStreaks per m), moving down
    const p: N = vec2(u.mul(L.fallStreaks), v.sub(t.mul(L.fallSpeed)).mul(0.35));
    const s: N = (texture(noise, p.div(16)) as N).x, s2: N = (texture(noise, p.mul(vec2(2.1, 0.7)).add(3.7).div(16)) as N).y;
    let c: N = mix(lin(L.fallColour), lin(L.fallStreakColour), smoothstep(0.45, 0.7, s));
    c = mix(c, lin(L.fallWhite), smoothstep(0.62, 0.8, s2).mul(0.7));
    // white over the lip (the first 0.3 m of the drop, and the rim's film) and toward the foot (the last 0.5 m)
    const lip: N = float(1).sub(smoothstep(0.0, 0.3, v)).mul(0.75), foot: N = smoothstep(len.sub(0.6), len, v).mul(0.9);
    c = mix(c, lin(L.fallWhite), clamp(lip.add(foot), 0, 1));
    // the run's ends thin out
    const edge: N = smoothstep(0, 0.25, min(u, wid.sub(u)));
    const a: N = float(L.fallOpacity).mul(mix(0.55, 1, edge)).mul(mix(0.8, 1, s));
    return vec4(c, clamp(a, 0, 1));
  })();
  const mat = new WaterNodeMaterial(() => new WaterLighting(W, null));
  mat.colorNode = vec4(colour.rgb.mul(1 - L.fallSelfLit), colour.a);
  (mat as N).emissiveNode = colour.rgb.mul(L.fallSelfLit);
  mat.transparent = true; mat.depthWrite = false; mat.side = DoubleSide;
  return mat;
}

/** the splash's puffs (splashGeometry): each swells and settles about its centre at `splashRate`, out of step with its
 *  neighbours; white, lit as the world is, with the falls' self-lit share */
export function waterSplashMaterial(L: WaterLook, W: WorldLight, U: WaterUniforms): NodeMaterial {
  const centre: N = attribute('aCentre', 'vec3'), phase: N = attribute('aPhase', 'float');
  const mat = new WaterNodeMaterial(() => new WaterLighting(W, null));
  mat.positionNode = Fn(() => {
    const k: N = float(1).add(sin(U.time.mul(L.splashRate * 2 * Math.PI).add(phase.mul(6.2832))).mul(L.splashSwell));
    return centre.add(positionGeometry.sub(centre).mul(k));
  })();
  const c: N = lin(L.splashColour);
  mat.colorNode = vec4(c.mul(1 - L.fallSelfLit), 1);
  (mat as N).emissiveNode = c.mul(L.fallSelfLit);
  mat.side = FrontSide;
  return mat;
}

/** the mist's cards (mistGeometry): turned to the camera (the effects' basis), each rising over a 4 s cycle from its
 *  base, growing, and fading in and out; premultiplied over the scene, not lit (it is light in the air) */
export function waterMistMaterial(L: WaterLook, U: WaterUniforms, right: N, up: N): MeshBasicNodeMaterial {
  const centre: N = attribute('aCentre', 'vec3'), corner: N = attribute('aCorner', 'vec2'), phase: N = attribute('aPhase', 'float');
  const cyc: N = fract(U.time.div(4).add(phase));
  const m = new MeshBasicNodeMaterial();
  m.positionNode = Fn(() => {
    const size: N = mix(0.5, 1, cyc).mul(L.mistSize * 0.5);
    const base: N = centre.add(vec3(0, cyc.mul(L.mistRise * 4), 0));
    return base.add(right.mul(corner.x).add(up.mul(corner.y)).mul(size));
  })();
  const vC: N = varying(corner), vCyc: N = varying(cyc);
  m.colorNode = Fn(() => {
    const r: N = length(vC), soft: N = pow(clamp(float(1).sub(r), 0, 1), 1.5);
    const life: N = smoothstep(0, 0.2, vCyc).mul(float(1).sub(smoothstep(0.6, 1, vCyc)));
    const a: N = soft.mul(life).mul(L.mistOpacity);
    return vec4(lin(L.splashColour).mul(a), a);
  })();
  m.transparent = true; m.depthWrite = false; m.side = DoubleSide;
  m.blending = CustomBlending;
  m.blendSrc = OneFactor; m.blendDst = OneMinusSrcAlphaFactor; m.blendSrcAlpha = OneFactor; m.blendDstAlpha = OneMinusSrcAlphaFactor;
  m.premultipliedAlpha = true;
  return m;
}
