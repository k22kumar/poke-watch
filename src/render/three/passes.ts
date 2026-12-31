// The post passes and the frame's pass order (docs/WORLDGEN3D.md Q18.4 as superseded by Q23, S2 decision 2;
// docs/RENDER3D.md "Pass order"). One RenderPipeline:
//
//   scene pass (world, actors; MRT normals only when a built pass needs them)
//   → the profile's registry passes, in its order (ink, bloom; a pass at zero weight is not built)
//   → renderOutput (tone mapping and the sRGB transform)
//   → grading (lift, gamma, gain, saturation: a keyframe value of the one time-of-day path) and the vignette
//   → the signal composite: the signal scene's own pass, sRGB-encoded and laid over the graded frame.
//
// Signals are drawn after grading and never see the scene's fog (their scene has none) or bloom (it runs on the scene
// pass only), so a signal's colour and luminance on screen do not change with a map's grade, fog or bloom (Q23 confirmed
// point 6). tools/three-signal.mjs checks the pixels. The signal kinds and their occlusion rules are I2c's
// (rules/signals.ts): "always visible" and "hidden by the world" marks draw in the signal scene with no depth test (the
// mark share of render/gate.ts, not the depth buffer, hides the second: Q15.8; docs/VISIBILITY.md); "silhouette through cover", the own Pokémon's x-ray, writes
// its card's depth into the signal pass and is laid over the graded frame where the world hides it ("the own silhouette"
// below).
import { NoToneMapping, RenderPipeline, SRGBColorSpace, Vector2, Vector3, type Camera, type Scene, type WebGPURenderer } from 'three/webgpu';
import { Fn, If, abs, convertToTexture, getViewPosition, floor, ivec2, step, reference, screenCoordinate, clamp, dot, float, length, max, mix, mrt, normalView, output, packNormalToRGB, pass, perspectiveDepthToViewZ, pow, renderOutput, round, screenUV, smoothstep, textureSize, uniform, vec2, vec3, vec4 } from 'three/tsl';
import { bloom } from 'three/addons/tsl/display/BloomNode.js';
import { fxaa } from 'three/addons/tsl/display/FXAANode.js';
import { smaa } from 'three/addons/tsl/display/SMAANode.js';
import { MSAA_SAMPLES, type AaMode } from '../../rules/picture';
import { PASS_NEEDS, type PostPassId } from '../../rules/styles/passes';
import type { ResolvedStyle } from '../../rules/styles/resolve';
import { srgbToLinear, type LightUniforms } from '../world3d/lighting';
import { zoneNode } from './billboard';

type N = any; // TSL node chains are loosely typed in @types/three 0.187 (S2 F42)
const tsize: N = textureSize, v2: N = vec2, v4: N = vec4, iv2: N = ivec2;

/** grading's uniforms, written only by `apply` from the one time-of-day path */
export class Grade {
  readonly lift = new Vector3(); readonly gamma = new Vector3(1, 1, 1); readonly gain = new Vector3(1, 1, 1);
  readonly uLift: N = uniform(this.lift); readonly uGamma: N = uniform(this.gamma); readonly uGain: N = uniform(this.gain);
  readonly uSat: N = uniform(1);
  apply(L: LightUniforms) { this.lift.set(...L.lift); this.gamma.set(...L.gamma); this.gain.set(...L.gain); this.uSat.value = L.saturation; }
}

/** the scene's fog: its amount (0..1) at a view distance (m), the one curve the world's fog node uses, and its colour
 *  (view.ts) */
export interface FogCurve { at: (dist: N) => N; colour: N }

interface PassInput { col: N; scene: N; S: ResolvedStyle; fog: FogCurve; camera: Camera; px: N }
type PassImpl = (p: PassInput) => N;

/** the ink pass (S2's edge pass over depth and normals): darkens depth and normal edges by the ink weight × the role's
 *  ink share (the normal target's alpha), and lightens normal creases by the paint block's edge light */
const ink: PassImpl = ({ col: input, scene, S, fog, camera, px }) => {
  // a pass before this one hands over a node, not a texture: sample it through one
  const col: N = input.isTextureNode ? input : (convertToTexture as N)(input);
  const nrm: N = scene.getTextureNode('normal'), dtex: N = scene.getTextureNode('depth');
  // the scene camera's own projection: inside the pipeline's quad pass the camera* nodes are the quad's camera
  const near: N = reference('near', 'float', camera), far: N = reference('far', 'float', camera), projInv: N = uniform((camera as N).projectionMatrixInverse);
  const lin = (uv: N): N => (perspectiveDepthToViewZ as N)(dtex.sample(uv).r, near, far).negate();
  const I = S.ink, edgeLight = S.paint.edgeLight;
  return Fn(() => {
    // the line's reach is one CSS pixel at every pixel ratio (task TW2): the neighbours sit `px` device pixels away
    const texel = v2(1).div(v2(tsize(col, 0))).mul(px);
    const d = lin(screenUV);
    const n0: N = nrm.sample(screenUV);
    const n = n0.xyz.mul(2).sub(1);
    let sum: N = float(0), ne: N = float(0);
    for (const o of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const uv = screenUV.add(vec2(o[0], o[1]).mul(texel));
      sum = sum.add(lin(uv));
      ne = ne.add(float(1).sub(dot(n, nrm.sample(uv).xyz.mul(2).sub(1))));
    }
    const de = abs(sum.sub(d.mul(4)));
    const depthEdge = de.greaterThan(d.mul(I.depthEdge)).select(1, 0);
    const normalEdge = ne.greaterThan(I.normalEdge).select(1, 0);
    // the pass runs after the scene's fog, so the lines take the fog of the surface they outline: the ink colour is
    // fogged by the scene's own curve at the pixel's view distance, and edge light fades by the same amount; a line
    // then loses contrast exactly as its surface does
    const f = fog.at(length((getViewPosition as N)(screenUV, dtex.sample(screenUV).r, projInv)));
    const e = clamp(depthEdge.add(normalEdge), 0, 1).mul(n0.a).mul(I.weight);
    const c: N = col.sample(screenUV);
    const lit = edgeLight > 0 ? c.rgb.add(vec3(normalEdge.mul(edgeLight).mul(n0.a).mul(float(1).sub(f)))) : c.rgb;
    return vec4(mix(lit, mix(vec3(...I.colour.map(srgbToLinear)), fog.colour, f), e), c.a);
  })();
};

/** bloom (three's BloomNode), added over the scene; Q23.5: nothing depends on it */
const bloomPass: PassImpl = ({ col, S }) => {
  const b: N = bloom(col, S.bloom.strength, S.bloom.radius, S.bloom.threshold);
  b.setResolutionScale?.(S.bloom.resolution);
  return col.add(b);
};

/** the closed registry's implementations (rules/styles/passes.ts ids) */
export const PASS_IMPLS: Record<PostPassId, PassImpl> = { ink, bloom: bloomPass };

/** display-space grading: lift, gain, gamma per channel, then saturation around luminance */
function grade(c: N, G: Grade): N {
  let x: N = c.add(G.uLift.mul(float(1).sub(c))).mul(G.uGain);
  x = pow(max(x, vec3(0)), vec3(1).div(G.uGamma));
  const l = dot(x, vec3(0.2126, 0.7152, 0.0722));
  return mix(vec3(l), x, G.uSat);
}

export interface Pipeline {
  pipe: RenderPipeline;
  /** the passes actually built, in order */
  built: PostPassId[];
  normals: boolean;
  signals: boolean;
  /** the anti-aliasing it was built with (task TW2) */
  aa: AaMode;
  /** the scene passes (the scene, then the signal scene when there is one): what `ThreeView.prepare` compiles before a
   *  match (task SM-D), each in its own target and its MRT, so the pipelines match the ones the frame draws with */
  scenePasses: { compileAsync(renderer: WebGPURenderer): Promise<void> }[];
}

/** the own silhouette's tones (sRGB 0..1), written once a frame: the fill colour (the own team colour, or the testing
 *  value's), the light and the dark keyline tones, and the fill's opacity (task TW2: a smooth semi-transparent fill,
 *  D54 item 6) */
export class SilhouetteTones {
  readonly own = new Vector3(0.55, 0.95, 1); readonly light = new Vector3(0.96, 0.97, 1); readonly dark = new Vector3(0.04, 0.05, 0.09);
  readonly uOwn: N = uniform(this.own); readonly uLight: N = uniform(this.light); readonly uDark: N = uniform(this.dark);
  readonly uOpacity: N = uniform(0.55);
  /** task TW3: the dark keyline's strength (it eases with the fill: F335), the soft circle round the crosshair (as
   *  render/three/billboard.ts CreatureUniforms.zone; its middle's see-through 0: none) and the picture's half size as
   *  tangents (across, up) */
  readonly uKey: N = uniform(1);
  readonly zone = new Vector3(0, 1, 0); readonly half = new Vector2(1, 1); readonly uZone: N = uniform(this.zone); readonly uHalf: N = uniform(this.half);
}

/** the frame's pixel ratio (device pixels per CSS pixel; task TW2), written by the scene: every size the passes give in
 *  pixels is in CSS pixels, scaled by it, so it keeps its size on screen at every pixel ratio and render scale */
export class PixelScale {
  readonly uPx: N = uniform(1);
}

/** assemble the frame. `signals`: the signal scene, or null when nothing draws there (no pass is built for it).
 *  `silhouette`: the signal scene holds the own Pokémon's card, drawn first with ordinary depth and no colour, so the
 *  signal pass's depth is the card's depth where it covers (no pass of its own: a pass costs about 1 ms on WebGPU at
 *  1080p, measured 2026-12-02) */
/** `ground` (the signal sheet, ?sigbg=rrggbb): a flat display colour in place of the graded scene, so the signals are
 *  seen against exactly the ground the lint names. `aa` (task TW2; Settings → Display): MSAA draws the scene pass with
 *  MSAA_SAMPLES samples a pixel; FXAA and SMAA run over the graded frame and the silhouette, before the signals */
export function buildPipeline(renderer: WebGPURenderer, scene: Scene, signals: Scene | null, camera: Camera, S: ResolvedStyle, G: Grade, fog: FogCurve, silhouette = false, sil: SilhouetteTones = new SilhouetteTones(), ground: [number, number, number] | null = null, aa: AaMode = 'off', PS: PixelScale = new PixelScale()): Pipeline {
  const built = S.passes;
  const normals = built.some((id) => PASS_NEEDS[id].normals);
  const sp: N = aa === 'msaa' ? pass(scene, camera, { samples: MSAA_SAMPLES }) : pass(scene, camera);
  // the normal target's alpha is the material's ink share: 0 here (sky, actors, liquids), a role's share where a world
  // material sets its own (worldmat.ts normalTarget)
  if (normals) sp.setMRT(mrt({ output, normal: v4(packNormalToRGB(normalView), 0) }));
  let col: N = sp.getTextureNode('output');
  for (const id of built) col = PASS_IMPLS[id]({ col, scene: sp, S, fog, camera, px: PS.uPx });
  // the output step: tone mapping and the colour transform, then grading and the vignette in display space
  let disp: N = grade((renderOutput as N)(col, NoToneMapping, SRGBColorSpace).rgb, G);
  const V = S.vignette;
  if (V.amount > 0) {
    // the vignette (render/renderer.ts VIG_FS's ellipse and strength): an ellipse following the screen (r 1 in the
    // corners), a smooth falloff (task TW2: the four dithered levels went, D53 item 2; the same strength and colour)
    const r = length(screenUV.sub(0.5).mul(Math.SQRT2));
    disp = mix(disp, vec3(...V.colour), smoothstep(0.55, 1.0, r).mul(V.amount));
  }
  if (ground) disp = vec3(...ground);
  const sg: N = signals ? pass(signals, camera) : null;
  if (silhouette && sg) {
    // the own silhouette (I2c; task TW2): the own card's depth from the signal pass, shown where the scene's depth is
    // nearer (the world hides it). A prop fading between the camera and the Pokémon writes no depth where it fades
    // (worldmat.ts: its fading part is drawn by a twin without depth), so the silhouette never draws over it (F125's
    // block test went with the screen door). A smooth fill of the own colour at the testing opacity, its edge smoothed
    // over the 3 × 3 pixels around each pixel, and a soft dark keyline two CSS pixels wide. Laid over the graded frame,
    // so neither grade, fog nor bloom changes it (Q23 point 6)
    const xd: N = sg.getTextureNode('depth'), sd: N = sp.getTextureNode('depth');
    const near: N = reference('near', 'float', camera), far: N = reference('far', 'float', camera);
    const vz = (z: N): N => (perspectiveDepthToViewZ as N)(z, near, far).negate();
    const hidden = (at: N): N => {
      const zc: N = xd.load(at).r;
      // the card covers a pixel where the signal pass's depth is nearer than its clear value, and the world hides it
      // there where the scene's depth is nearer than the card's by more than 5 cm
      return step(zc, float(0.999999)).mul(step(vz(sd.load(at).r).add(0.05), vz(zc)));
    };
    const sil0 = Fn(() => {
      const px = floor(screenCoordinate.xy);
      const out: N = v4(0).toVar();
      // only pixels on or near the card do the work (one load elsewhere): the keyline reaches two CSS pixels out
      const k: N = max(float(1), round(PS.uPx));
      const RING = [[1, 0], [-1, 0], [0, 1], [0, -1], [2, 0], [-2, 0], [0, 2], [0, -2], [1, 1], [-1, 1], [1, -1], [-1, -1]];
      let nearCard: N = step(xd.load(iv2(px)).r, float(0.999999));
      for (const [dx, dy] of RING) nearCard = max(nearCard, step(xd.load(iv2(px.add(vec2(dx, dy).mul(k)))).r, float(0.999999)));
      If(nearCard.greaterThan(0.5), () => {
        // the fill's coverage: the share of the 3 × 3 device pixels around this one that are hidden silhouette pixels
        let cov: N = float(0);
        for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) cov = cov.add(hidden(iv2(px.add(vec2(i, j)))));
        cov = cov.div(9);
        // the keyline: around the hidden silhouette, softened by how many of its ring's samples are hidden
        let ring: N = float(0);
        for (const [dx, dy] of RING) ring = ring.add(hidden(iv2(px.add(vec2(dx, dy).mul(k)))));
        const edge: N = clamp(ring.div(4), 0, 1).mul(float(1).sub(cov));
        const fillA: N = cov.mul(sil.uOpacity), keyA: N = edge.mul(0.9).mul(sil.uKey);
        // over the frame: the fill, then the keyline (premultiplied: rgb already weighted, a the total cover)
        const a: N = fillA.add(keyA.mul(float(1).sub(fillA)));
        const rgb: N = sil.uOwn.mul(fillA).mul(float(1).sub(keyA)).add(sil.uDark.mul(keyA));
        const shown: N = float(1).sub(zoneNode(sil.uZone, length(screenUV.sub(0.5).mul(2).mul(sil.uHalf))));
        out.assign(v4(rgb, a).mul(shown));
      });
      return out;
    })();
    disp = disp.mul(float(1).sub(sil0.a)).add(sil0.rgb);
  }
  // task TW2: FXAA and SMAA smooth the graded frame (in display space, as both expect), before the signals are laid over
  // it: a signal smooths its own edges (signals.ts) and keeps its colours exactly (Q23 point 6; `three-signal`)
  if (aa === 'fxaa') disp = (fxaa as N)(v4(disp, 1)).rgb;
  else if (aa === 'smaa') disp = (smaa as N)(v4(disp, 1)).rgb;
  let final: N = v4(disp, 1);
  if (signals) {
    // the signal pass is drawn over a clear target, so its colour is premultiplied by its alpha: unpremultiply before the
    // colour transform, then lay it over the graded frame (an opaque signal reads the same either way)
    const s: N = sg.getTextureNode('output');
    const a: N = clamp(s.a, 0, 1);
    const enc: N = (renderOutput as N)(v4(s.rgb.div(a.max(1e-4)), 1), NoToneMapping, SRGBColorSpace);
    final = v4(mix(disp, enc.rgb, a), 1);
  }
  const pipe = new RenderPipeline(renderer, final);
  pipe.outputColorTransform = false;
  return { pipe, built, normals, signals: !!signals, aa, scenePasses: sg ? [sp, sg] : [sp] };
}
