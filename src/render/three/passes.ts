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
import { NoToneMapping, RenderPipeline, SRGBColorSpace, Vector3, type Camera, type Scene, type WebGPURenderer } from 'three/webgpu';
import { Fn, If, abs, convertToTexture, getViewPosition, floor, ivec2, step, mod, reference, screenCoordinate, clamp, dot, float, length, max, mix, mrt, normalView, output, packNormalToRGB, pass, perspectiveDepthToViewZ, pow, renderOutput, screenUV, smoothstep, textureSize, uniform, vec2, vec3, vec4 } from 'three/tsl';
import { bloom } from 'three/addons/tsl/display/BloomNode.js';
import { PASS_NEEDS, type PostPassId } from '../../rules/styles/passes';
import type { ResolvedStyle } from '../../rules/styles/resolve';
import { srgbToLinear, type LightUniforms } from '../world3d/lighting';

type N = any; // TSL node chains are loosely typed in @types/three 0.187 (S2 F42)
const tsize: N = textureSize, v2: N = vec2, v4: N = vec4;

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

interface PassInput { col: N; scene: N; S: ResolvedStyle; fog: FogCurve; camera: Camera }
type PassImpl = (p: PassInput) => N;

/** the ink pass (S2's edge pass over depth and normals): darkens depth and normal edges by the ink weight × the role's
 *  ink share (the normal target's alpha), and lightens normal creases by the paint block's edge light */
const ink: PassImpl = ({ col: input, scene, S, fog, camera }) => {
  // a pass before this one hands over a node, not a texture: sample it through one
  const col: N = input.isTextureNode ? input : (convertToTexture as N)(input);
  const nrm: N = scene.getTextureNode('normal'), dtex: N = scene.getTextureNode('depth');
  // the scene camera's own projection: inside the pipeline's quad pass the camera* nodes are the quad's camera
  const near: N = reference('near', 'float', camera), far: N = reference('far', 'float', camera), projInv: N = uniform((camera as N).projectionMatrixInverse);
  const lin = (uv: N): N => (perspectiveDepthToViewZ as N)(dtex.sample(uv).r, near, far).negate();
  const I = S.ink, edgeLight = S.paint.edgeLight;
  return Fn(() => {
    const texel = v2(1).div(v2(tsize(col, 0)));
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

/** the 4 × 4 Bayer threshold (render/renderer.ts VIG_FS's table) at a pixel's (x mod 4, y mod 4), in (0, 1) */
export function bayer4(g: N): N {
  // b[y * 4 + x] = 0 8 2 10 / 12 4 14 6 / 3 11 1 9 / 15 7 13 5, as bit maths: the classic recursive construction
  const x: N = g.x, y: N = g.y;
  const x0 = mod(x, 2), y0 = mod(y, 2), x1 = floor(x.div(2)), y1 = floor(y.div(2));
  const lo = x0.mul(2).add(y0.mul(3)).sub(x0.mul(y0).mul(4)); // 0 2 / 3 1 at the fine level
  const hi = x1.mul(2).add(y1.mul(3)).sub(x1.mul(y1).mul(4));
  return lo.mul(4).add(hi).add(0.5).div(16);
}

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
  /** the scene passes (the scene, then the signal scene when there is one): what `ThreeView.prepare` compiles before a
   *  match (task SM-D), each in its own target and its MRT, so the pipelines match the ones the frame draws with */
  scenePasses: { compileAsync(renderer: WebGPURenderer): Promise<void> }[];
}

/** the own silhouette's tones (sRGB 0..1), written once a frame: the own team colour, the light and the dark keyline */
export class SilhouetteTones {
  readonly own = new Vector3(0.55, 0.95, 1); readonly light = new Vector3(0.96, 0.97, 1); readonly dark = new Vector3(0.04, 0.05, 0.09);
  readonly uOwn: N = uniform(this.own); readonly uLight: N = uniform(this.light); readonly uDark: N = uniform(this.dark);
}

/** the share of a 4 × 4 block's silhouette pixels that may still see through before the block counts as "seen through":
 *  below it the world hides the Pokémon there; at or over it something in front is dissolving (F125). A prop's screen
 *  door keeps half its pixels and its near-lens dissolve a growing share, so a block in front of one always has seen
 *  pixels; a wall, a cliff or the ground has none. 4 of 16 (decided without asking, docs/RENDER3D.md "Signals (I2c)") */
export const SEEN_THROUGH = 4;

/** assemble the frame. `signals`: the signal scene, or null when nothing draws there (no pass is built for it).
 *  `silhouette`: the signal scene holds the own Pokémon's card, drawn first with ordinary depth and no colour, so the
 *  signal pass's depth is the card's depth where it covers (no pass of its own: a pass costs about 1 ms on WebGPU at
 *  1080p, measured 2026-12-02) */
/** `ground` (the signal sheet, ?sigbg=rrggbb): a flat display colour in place of the graded scene, so the signals are
 *  seen against exactly the ground the lint names */
export function buildPipeline(renderer: WebGPURenderer, scene: Scene, signals: Scene | null, camera: Camera, S: ResolvedStyle, G: Grade, fog: FogCurve, silhouette = false, sil: SilhouetteTones = new SilhouetteTones(), ground: [number, number, number] | null = null): Pipeline {
  const built = S.passes;
  const normals = built.some((id) => PASS_NEEDS[id].normals);
  const sp: N = pass(scene, camera);
  // the normal target's alpha is the material's ink share: 0 here (sky, actors, liquids), a role's share where a world
  // material sets its own (worldmat.ts normalTarget)
  if (normals) sp.setMRT(mrt({ output, normal: v4(packNormalToRGB(normalView), 0) }));
  let col: N = sp.getTextureNode('output');
  for (const id of built) col = PASS_IMPLS[id]({ col, scene: sp, S, fog, camera });
  // the output step: tone mapping and the colour transform, then grading and the vignette in display space
  let disp: N = grade((renderOutput as N)(col, NoToneMapping, SRGBColorSpace).rgb, G);
  const V = S.vignette;
  if (V.amount > 0) {
    // today's vignette (render/renderer.ts VIG_FS): an ellipse following the screen (r 1 in the corners), four flat
    // levels dithered between them on a 4 × 4 Bayer grid
    const r = length(screenUV.sub(0.5).mul(Math.SQRT2));
    const g: N = mod(floor(screenCoordinate.xy), 4.0);
    const th = bayer4(g);
    const a = floor(smoothstep(0.55, 1.0, r).mul(V.amount * 4).add(th)).div(4);
    disp = mix(disp, vec3(...V.colour), a);
  }
  if (ground) disp = vec3(...ground);
  const sg: N = signals ? pass(signals, camera) : null;
  if (silhouette && sg) {
    // the own silhouette (I2c; F125): the own card's depth from the signal pass, shown where the scene's depth is nearer
    // (the world hides it), except where its 4 × 4 block has SEEN_THROUGH or more pixels that the scene does not hide:
    // there a dissolving prop stands in front and the Pokémon already shows through it. A two-pixel dark keyline rings
    // the drawn silhouette. Laid over the graded frame, so neither grade, fog nor bloom changes it (Q23 point 6)
    const xd: N = sg.getTextureNode('depth'), sd: N = sp.getTextureNode('depth');
    const near: N = reference('near', 'float', camera), far: N = reference('far', 'float', camera);
    const vz = (t: N, at: N): N => (perspectiveDepthToViewZ as N)(t.load(at).r, near, far).negate();
    // the card covers a pixel where the signal pass's depth is nearer than its clear value
    const covered = (at: N): N => step(xd.load(at).r, float(0.999999));
    const hidden = (at: N): N => covered(at).mul(step(vz(sd, at).add(0.05), vz(xd, at)));
    const sil0 = Fn(() => {
      const px = floor(screenCoordinate.xy);
      const here: N = ivec2(px);
      const out: N = v4(0).toVar();
      // only pixels on or next to the card do the block test (five loads elsewhere): it is the frame's costliest step
      // the keyline's reach: two pixels out (the card carries no outline of its own: depth only)
      const RING = [[1, 0], [-1, 0], [0, 1], [0, -1], [2, 0], [-2, 0], [0, 2], [0, -2], [1, 1], [-1, 1], [1, -1], [-1, -1]];
      let near: N = covered(here);
      for (const [dx, dy] of RING) near = max(near, covered(ivec2(px.add(vec2(dx, dy)))));
      If(near.greaterThan(0.5), () => {
        const base = floor(px.div(4)).mul(4);
        let seen: N = float(0);
        for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) {
          const at: N = ivec2(base.add(vec2(i, j)));
          seen = seen.add(covered(at).sub(hidden(at)));
        }
        const draw = hidden(here).mul(step(seen, float(SEEN_THROUGH - 0.5)));
        // the keyline: a pixel next to a hidden silhouette pixel that is not one itself
        let ring: N = float(0);
        for (const [dx, dy] of RING) ring = max(ring, hidden(ivec2(px.add(vec2(dx, dy)))));
        const edge = ring.mul(float(1).sub(hidden(here))).mul(step(seen, float(SEEN_THROUGH - 0.5)));
        // today's checker of the own colour and white (billboard.ts), now the team colour and the light keyline tone
        const q: N = mod(px, 2.0);
        const chk = mix(sil.uLight, sil.uOwn, step(abs(q.x.sub(q.y)), float(0.5)));
        const c = chk;
        out.assign(v4(c, max(draw, edge.mul(0.9))).add(v4(sil.uDark.sub(c).mul(edge.mul(float(1).sub(draw))), 0)));
      });
      return out;
    })();
    disp = mix(disp, sil0.rgb, sil0.a);
  }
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
  return { pipe, built, normals, signals: !!signals, scenePasses: sg ? [sp, sg] : [sp] };
}
