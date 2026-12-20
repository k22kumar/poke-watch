// The page renderer's effects in the three.js scene (task I2b; ROADMAP F106, docs/RENDER3D.md "Actors and effects"):
// ground decals (blob shadows, rings, zones, surface states, telegraphs), the pixel effect sprites (projectiles, bodies,
// particles), the additive halos and the beam ribbons, each a TSL transcription of the page shader it replaces
// (render/shaders.ts DECAL_*, GLOW_*, RIBBON_*; render/pixelfx.ts FX_*), drawn from the instance lists the page fills
// each frame (render/threehost.ts ThreeFrame). Code-made only (WORLDGEN3D Q23 confirmed point 2): shader maths, and
// the pixel atlas the page paints in code (render/pixelart.ts).
//
// Colour (decided without asking, docs/RENDER3D.md): the page blends in display space, the scene in linear light. Each
// instance colour is linearised (x^2.2) and a blended decal's alpha is mapped to 1 − (1 − a)^2.2, so a dark decal
// darkens the ground underneath exactly as much on screen as on the page; coloured overlaps differ slightly.
import {
  BufferAttribute, CanvasTexture, CustomBlending, DoubleSide, DynamicDrawUsage, InstancedBufferAttribute, InstancedBufferGeometry, LinearFilter, LinearMipmapLinearFilter, Mesh, MeshBasicNodeMaterial,
  NearestFilter, OneFactor, OneMinusSrcAlphaFactor, SRGBColorSpace, Vector3,
} from 'three/webgpu';
import { Discard, Fn, If, abs, atan, attribute, clamp, cos, cross, float, floor, length, max, mix, mod, normalize, positionGeometry, pow, select, sin, smoothstep, texture, uniform, varying, vec2, vec3, vec4 } from 'three/tsl';
import type { ThreeList } from '../threehost';

type N = any; // TSL node chains are loosely typed in @types/three 0.187 (S2 F42)
const fsel: N = select, v2: N = vec2;

/** the camera basis every effect material reads, written once a frame */
export class EffectUniforms {
  readonly right = new Vector3(1, 0, 0); readonly up = new Vector3(0, 1, 0); readonly cam = new Vector3();
  readonly uRight: N = uniform(this.right); readonly uUp: N = uniform(this.up); readonly uCam: N = uniform(this.cam);
}

const lin = (c: N): N => pow(max(c, vec3(0)), vec3(2.2));
/** a display-space blend alpha as the linear-light alpha that darkens a surface by the same amount on screen */
const linA = (a: N): N => float(1).sub(pow(float(1).sub(clamp(a, 0, 1)), 2.2));

/** an instanced quad mesh fed from a page instance list: `names` vec4 attributes per instance, in the list's order */
export class Quads {
  readonly geo = new InstancedBufferGeometry();
  readonly mesh: Mesh;
  private attrs: InstancedBufferAttribute[] = [];
  private cap: number;
  constructor(readonly names: readonly string[], corners: number[], index: number[], material: MeshBasicNodeMaterial, cap: number) {
    this.geo.setAttribute('position', new BufferAttribute(new Float32Array(corners), 3));
    this.geo.setIndex(new BufferAttribute(new Uint16Array(index), 1));
    this.cap = cap;
    this.alloc();
    this.mesh = new Mesh(this.geo, material);
    this.mesh.frustumCulled = false;
    // empty until the first fill (three's default instance count is infinite: a frame drawn before any fill, such as the
    // scene's preparation, would ask for an infinite draw; task SM-D)
    this.geo.instanceCount = 0; this.mesh.visible = false;
  }
  private alloc() {
    this.attrs = this.names.map((name) => { const a = new InstancedBufferAttribute(new Float32Array(this.cap * 4), 4); a.setUsage(DynamicDrawUsage); this.geo.setAttribute(name, a); return a; });
  }
  /** upload `list` (its stride is 4 × the attribute count), up to the capacity (grown at a frame that needs it) */
  fill(list: ThreeList | null | undefined) {
    const n = list ? list.count : 0, k = this.names.length, st = k * 4;
    if (n > this.cap) { while (this.cap < n) this.cap *= 2; this.alloc(); }
    this.geo.instanceCount = n; this.mesh.visible = n > 0;
    if (!n || !list) return;
    const d = list.data;
    for (let a = 0; a < k; a++) {
      const out = this.attrs[a].array as Float32Array;
      for (let i = 0; i < n; i++) { const s = i * st + a * 4, o = i * 4; out[o] = d[s]; out[o + 1] = d[s + 1]; out[o + 2] = d[s + 2]; out[o + 3] = d[s + 3]; }
      this.attrs[a].clearUpdateRanges(); this.attrs[a].addUpdateRange(0, n * 4); this.attrs[a].needsUpdate = true;
    }
  }
}

const CENTER = [-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0];
const QUAD_IDX = [0, 1, 2, 0, 2, 3];

/** DECAL_VS / DECAL_FS: flat discs and tile overlays on the ground (12 floats: x y z r | rgba | kind th prog rot) */
export function decalMaterial(): MeshBasicNodeMaterial {
  const iP: N = attribute('iP', 'vec4'), iCol: N = attribute('iCol', 'vec4'), iShape: N = attribute('iShape', 'vec4');
  const corner: N = (positionGeometry as N).xy;
  const m = new MeshBasicNodeMaterial();
  m.side = DoubleSide; // the page draws with no face culling
  m.positionNode = Fn(() => {
    const c = cos(iShape.w), s = sin(iShape.w);
    const q = v2(c.mul(corner.x).sub(s.mul(corner.y)), s.mul(corner.x).add(c.mul(corner.y))).mul(iP.w);
    return vec3(iP.x.add(q.x), iP.y, iP.z.add(q.y));
  })();
  const vC: N = varying(corner), vCol: N = varying(iCol), vShape: N = varying(iShape);
  m.colorNode = Fn(() => {
    const k = vShape.x, out: N = vec4(0).toVar();
    If(k.greaterThan(4.5), () => {
      // a tile overlay: joins its same-state neighbours (bits 1 east, 2 west, 4 south, 8 north), rounded where they end
      const mm = floor(vShape.y.add(0.5));
      const bit = (b: number): N => mod(floor(mm.div(b)), 2.0);
      const ex = fsel(vC.x.greaterThan(0), fsel(bit(1).greaterThan(0.5), float(0), max(0, vC.x.sub(0.25))), fsel(bit(2).greaterThan(0.5), float(0), max(0, vC.x.negate().sub(0.25))));
      const ez = fsel(vC.y.greaterThan(0), fsel(bit(4).greaterThan(0.5), float(0), max(0, vC.y.sub(0.25))), fsel(bit(8).greaterThan(0.5), float(0), max(0, vC.y.negate().sub(0.25))));
      const d = length(v2(ex, ez));
      Discard(d.greaterThan(0.72));
      // a soft rim instead of a hard square edge (task TW2: in place of the stippled rim, D53 item 2)
      out.assign(vec4(lin(vCol.rgb), linA(vCol.a.mul(float(1).sub(smoothstep(0.5, 0.72, d))))));
    }).Else(() => {
      const r = length(vC);
      Discard(r.greaterThan(1.0));
      const a: N = float(0).toVar();
      If(k.lessThan(0.5), () => { a.assign(fsel(r.lessThan(0.6), float(0.42), float(0.28))); }) // the blob shadow: flat, two tones
        .ElseIf(k.lessThan(1.5), () => { const t = vShape.y; a.assign(smoothstep(t, 0.0, abs(r.sub(float(1).sub(t))))); }) // a ring
        .ElseIf(k.lessThan(2.5), () => { // a telegraph: faint fill, rim, growing inner fill
          const rim = smoothstep(0.08, 0.0, abs(r.sub(0.96)));
          a.assign(max(rim, fsel(r.lessThan(vShape.z), float(0.35), float(0.12))));
        })
        .ElseIf(k.lessThan(3.5), () => { // a swirl (vortex, portal)
          const ang = atan(vC.y, vC.x);
          const sw = float(0.5).add(float(0.5).mul(sin(ang.mul(3).add(r.mul(9)).sub(vShape.z.mul(6)))));
          a.assign(sw.mul(smoothstep(1.0, 0.6, r)).mul(0.7).add(smoothstep(0.1, 0.0, abs(r.sub(0.95))).mul(0.8)));
        })
        .Else(() => { a.assign(smoothstep(1.0, 0.85, r).mul(0.6)); }); // a filled disc with a soft edge
      out.assign(vec4(lin(vCol.rgb), linA(a.mul(vCol.a))));
    });
    return out;
  })();
  m.transparent = true; m.depthWrite = false; m.fog = false;
  m.polygonOffset = true; m.polygonOffsetFactor = -2; m.polygonOffsetUnits = -4;
  return m;
}
export const decalQuads = (m: MeshBasicNodeMaterial, cap: number) => new Quads(['iP', 'iCol', 'iShape'], CENTER, QUAD_IDX, m, cap);

/** FX_VS / FX_FS: camera-facing effect sprites (12 floats: x y z size | uv | rot a flash atlas). Task TW2 (D54 item 5):
 *  two kinds on one instance list, each discarding the other's instances by the fourth float of the third vec4:
 *  `smooth` (1: render/fxsmooth.ts's atlas, projectiles and particles) is filtered, with soft edges, premultiplied over
 *  the scene and writing no depth; `pixel` (0: the pixel atlas, the bodies and the hit impacts, TW6's) keeps its crisp
 *  texels, its fade a smooth alpha in place of the stippled fade-out (D53 item 2) */
export function fxMaterial(U: EffectUniforms, atlas: CanvasTexture, kind: 'pixel' | 'smooth' = 'pixel'): MeshBasicNodeMaterial {
  const iA: N = attribute('iA', 'vec4'), iB: N = attribute('iB', 'vec4'), iC: N = attribute('iC', 'vec4');
  const corner: N = (positionGeometry as N).xy;
  const m = new MeshBasicNodeMaterial();
  m.side = DoubleSide; // the page draws with no face culling
  m.positionNode = Fn(() => {
    const c = cos(iC.x), s = sin(iC.x);
    const q = v2(c.mul(corner.x).sub(s.mul(corner.y)), s.mul(corner.x).add(c.mul(corner.y))).mul(0.5).mul(iA.w);
    return iA.xyz.add(U.uRight.mul(q.x)).add(U.uUp.mul(q.y));
  })();
  const t = corner.mul(0.5).add(0.5);
  const vUV: N = varying(v2(mix(iB.x, iB.z, t.x), mix(iB.w, iB.y, t.y))), vA: N = varying(iC.y), vF: N = varying(iC.z), vK: N = varying(iC.w);
  if (kind === 'smooth') {
    m.colorNode = Fn(() => {
      Discard(vK.lessThan(0.5));
      // the atlas is uploaded premultiplied (smoothAtlasTexture), so filtering never darkens a soft edge
      const c: N = texture(atlas, vUV);
      const a: N = c.a.mul(clamp(vA, 0, 1));
      Discard(a.lessThan(0.004));
      return vec4(mix(c.rgb, c.a, vF).mul(clamp(vA, 0, 1)), a);
    })();
    m.fog = false;
    premultiplied(m);
    return m;
  }
  m.colorNode = Fn(() => {
    Discard(vK.greaterThan(0.5));
    const c: N = (texture(atlas, vUV) as N).level(0);
    Discard(c.a.lessThan(0.5));
    return vec4(mix(c.rgb, vec3(1.0), vF), clamp(vA, 0, 1));
  })();
  m.fog = false; m.transparent = true;
  return m;
}
export const fxQuads = (m: MeshBasicNodeMaterial, cap: number) => new Quads(['iA', 'iB', 'iC'], CENTER, QUAD_IDX, m, cap);

/** task TW2: the smooth sprites' atlas (render/fxsmooth.ts) as a texture: filtered, mipmapped (no shimmer when small),
 *  uploaded premultiplied, sRGB */
export function smoothAtlasTexture(c: HTMLCanvasElement): CanvasTexture {
  const tex = new CanvasTexture(c);
  tex.magFilter = LinearFilter; tex.minFilter = LinearMipmapLinearFilter; tex.generateMipmaps = true; tex.flipY = false;
  tex.premultiplyAlpha = true; tex.colorSpace = SRGBColorSpace;
  return tex;
}

/** the pixel atlas as a texture (nearest, no flip, sRGB, as the page uploads it) */
export function atlasTexture(c: HTMLCanvasElement): CanvasTexture {
  const tex = new CanvasTexture(c);
  tex.magFilter = tex.minFilter = NearestFilter; tex.generateMipmaps = false; tex.flipY = false; tex.colorSpace = SRGBColorSpace;
  return tex;
}

const premultiplied = (m: MeshBasicNodeMaterial) => {
  m.transparent = true; m.depthWrite = false; m.fog = false;
  m.blending = CustomBlending;
  m.blendSrc = OneFactor; m.blendDst = OneMinusSrcAlphaFactor; m.blendSrcAlpha = OneFactor; m.blendDstAlpha = OneMinusSrcAlphaFactor;
  m.premultipliedAlpha = true;
};

/** GLOW_VS / GLOW_FS: a soft halo with a white core (8 floats: x y z size | rgba), premultiplied over the scene */
export function glowMaterial(U: EffectUniforms): MeshBasicNodeMaterial {
  const iP: N = attribute('iP', 'vec4'), iCol: N = attribute('iCol', 'vec4');
  const corner: N = (positionGeometry as N).xy;
  const m = new MeshBasicNodeMaterial();
  m.side = DoubleSide; // the page draws with no face culling
  m.positionNode = iP.xyz.add(U.uRight.mul(corner.x).add(U.uUp.mul(corner.y)).mul(iP.w));
  const vC: N = varying(corner), vCol: N = varying(iCol);
  m.colorNode = Fn(() => {
    const r = length(vC);
    Discard(r.greaterThan(1.0));
    const core = smoothstep(0.45, 0.0, r), halo = pow(float(1).sub(r), 2.0);
    const c = lin(vCol.rgb).mul(halo).add(vec3(0.7).mul(core)); // the core's 0.85, linearised
    return vec4(c.mul(vCol.a), clamp(halo.mul(0.8).add(core).mul(vCol.a), 0, 1));
  })();
  premultiplied(m);
  return m;
}
export const glowQuads = (m: MeshBasicNodeMaterial, cap: number) => new Quads(['iP', 'iCol'], CENTER, QUAD_IDX, m, cap);

/** RIBBON_VS / RIBBON_FS: a camera-facing strip from A to B (12 floats: A width | B alpha | rgba), premultiplied */
export function ribbonMaterial(U: EffectUniforms): MeshBasicNodeMaterial {
  const iA: N = attribute('iA', 'vec4'), iB: N = attribute('iB', 'vec4'), iCol: N = attribute('iCol', 'vec4');
  const corner: N = (positionGeometry as N).xy;
  const m = new MeshBasicNodeMaterial();
  m.side = DoubleSide; // the page draws with no face culling
  m.positionNode = Fn(() => {
    const p = mix(iA.xyz, iB.xyz, corner.x);
    const dir = normalize(iB.xyz.sub(iA.xyz).add(vec3(1e-4)));
    const side = normalize((cross as N)(dir, normalize(U.uCam.sub(p))));
    return p.add(side.mul(corner.y).mul(iA.w));
  })();
  const vC: N = varying(corner), vCol: N = varying(vec4(iCol.rgb, iCol.a.mul(iB.w)));
  m.colorNode = Fn(() => {
    const e = float(1).sub(abs(vC.y));
    const core = smoothstep(0.55, 1.0, e);
    const c = lin(vCol.rgb).mul(e).add(vec3(0.79).mul(core)); // the core's 0.9, linearised
    return vec4(c.mul(vCol.a), e.mul(vCol.a));
  })();
  premultiplied(m);
  return m;
}
export const ribbonQuads = (m: MeshBasicNodeMaterial, cap: number) => new Quads(['iA', 'iB', 'iCol'], [0, -1, 0, 1, -1, 0, 1, 1, 0, 0, 1, 0], QUAD_IDX, m, cap);
