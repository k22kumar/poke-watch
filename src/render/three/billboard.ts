// Creature billboards in TSL, ported from spike/s2-three (src/spike/s2/webgpu.ts, docs/spikes/S2-renderer.md "The
// billboard port"): the game's CREATURE_VS / CREATURE_FS, LEAN_GLSL and SPRITE_SAMPLE_GLSL as nodes, one instanced mesh
// per atlas with the game's 20-float instance layout, the x-ray as a second material with GreaterDepth. The look of
// actors is I2b's: the cards are filled from the page's lists (render/threehost.ts ThreeFrame), the x-ray keeps today's
// colours and leaves out the rows under the feet (F41). EA2a, the default since EA2a-P: the cards are
// `litCreatureMaterial`s, lit by the world and casting their own silhouette; the page's blob decals
// (render/three/effects.ts) stay only beyond the shadow map's reach (docs/RENDER3D.md "Pokémon in the world's light").
// `creatureMaterial` draws the x-ray card.
import { DoubleSide, DynamicDrawUsage, GreaterDepth, InstancedBufferAttribute, InstancedBufferGeometry, BufferAttribute, LightingModel, Mesh, MeshBasicNodeMaterial, Vector3, Vector4, type Texture } from 'three/webgpu';
import { Discard, Fn, If, abs, atan, attribute, clamp, cos, dFdx, dFdy, diffuseColor, dot, float, floor, length, max, min, mix, mod, positionGeometry, screenCoordinate, select, sign, sin, texture, textureSize, uniform, varying, vec2, vec3, vec4 } from 'three/tsl';
import { TEXELS_PER_METRE } from '../../assets/art';

type N = any; // TSL node chains are loosely typed in @types/three 0.187 (S2 F42)
const tsize: N = textureSize, v2: N = vec2, fmax: N = max, fsel: N = select;

/** per instance: iA x y z scale | iB w h ax ay | iUV u0 v0 u1 v1 | iC flash dissolve dx bias | iD rgb dy (the page's 20
 *  floats) | iL the local-light tint (linear rgb, I2b: render/world3d/bake.ts ActorLamps), the pull (m, task TW1: how
 *  far nearer the camera the card's depth is drawn; FRAMING.cardDepth) */
export const BILLBOARD_ATTRS = ['iA', 'iB', 'iUV', 'iC', 'iD', 'iL'] as const;

/** the uniforms every creature material shares, written once a frame */
export class CreatureUniforms {
  readonly right = new Vector3(); readonly fwd = new Vector3(); readonly cam = new Vector3(); readonly light = new Vector3(1, 1, 1);
  readonly sil = new Vector4(0.55, 0.95, 1, 1);
  readonly uRight: N = uniform(this.right); readonly uFwd: N = uniform(this.fwd); readonly uCam: N = uniform(this.cam);
  readonly uLight: N = uniform(this.light); readonly uSil: N = uniform(this.sil);
  readonly uLean: N = uniform(0);
  /** the lamp channel's time-of-day strength (LightUniforms.lamp; written by the scene's `apply` alone, D12) */
  readonly uLamp: N = uniform(0);
}

/** SPRITE_SAMPLE_GLSL as nodes: one nearest tap at a texel per pixel or larger, else an n×n box (n 2 or 3) of nearest
 *  taps clamped inside the frame, alpha-weighted; a real branch, so a close sprite pays one tap (S2) */
function spriteTex(tex: Texture, uv: N, rect: N): N {
  const ts = v2(tsize(texture(tex), 0));
  const dx = dFdx(uv), dy = dFdy(uv);
  const fp = fmax(length(dx.mul(ts)), length(dy.mul(ts)));
  const out: N = vec4(0).toVar();
  If(fp.lessThan(1.3), () => { out.assign((texture(tex, uv) as N).level(0)); }).Else(() => {
    const n = fsel(fp.lessThan(2.3), float(2), float(3));
    const half = vec2(0.5).div(ts);
    const lo = min(rect.xy, rect.zw).add(half), hi = fmax(rect.xy, rect.zw).sub(half);
    let acc: N = vec4(0);
    for (let j = 0; j < 3; j++) for (let i = 0; i < 3; i++) {
      const k = vec2(i + 0.5, j + 0.5).div(n).sub(0.5);
      const c: N = (texture(tex, clamp(uv.add(dx.mul(k.x)).add(dy.mul(k.y)), lo, hi)) as N).level(0);
      const m = i < 2 && j < 2 ? float(1) : fsel(n.greaterThan(2.5), float(1), float(0));
      acc = acc.add(vec4(c.rgb.mul(c.a), c.a).mul(m));
    }
    acc = acc.div(n.mul(n));
    out.assign(fsel(acc.a.greaterThan(0), vec4(acc.rgb.div(acc.a), acc.a), vec4(0)));
  });
  return out;
}

/** the vertex stage and varyings every creature material shares */
function cardNodes(U: CreatureUniforms) {
  const iA: N = attribute('iA', 'vec4'), iB: N = attribute('iB', 'vec4'), iUV: N = attribute('iUV', 'vec4'), iC: N = attribute('iC', 'vec4'), iD: N = attribute('iD', 'vec4');
  const corner: N = positionGeometry.xy;
  const worldPos: N = Fn(() => {
    const tx = corner.x.add(0.5).mul(iB.x);
    const ty = corner.y.mul(iB.y);
    const d = iA.xyz.sub(U.uCam);
    const st = clamp(length(d).div(fmax(length(d.xz), 0.5)), 1.0, 1.6);
    // LEAN_GLSL leanUp: the excess of the seen elevation over uLean tilts the card's up axis about the camera's right
    const el = atan(d.y.negate(), length(d.xz));
    const ex = fsel(U.uLean.greaterThan(0), sign(el).mul(fmax(0, abs(el).sub(U.uLean))), float(0));
    const up = vec3(U.uFwd.x.mul(sin(ex)), cos(ex), U.uFwd.z.mul(sin(ex)));
    const lx = tx.sub(iB.z).div(TEXELS_PER_METRE).mul(iA.w).add(iC.z);
    const ly = ty.sub(iB.y.sub(iB.w)).div(TEXELS_PER_METRE).mul(iA.w).mul(st).add(iD.w);
    return iA.xyz.add(U.uRight.mul(lx)).add(up.mul(ly.sub(iD.w))).add(vec3(0, iD.w, 0)).sub(U.uFwd.mul(iC.w));
  })();
  const iL: N = attribute('iL', 'vec4');
  // Task TW1 (FRAMING.cardDepth): every corner moves along its own line of sight toward the camera by the same share of
  // its distance (the pull over the anchor's distance; the page caps the pull at FRAMING.cardDepth.most of that
  // distance), so each pixel stays where it was on the screen and its depth is the front of the body's: a solid beside
  // the body no longer crosses the card. The card's shade and the x-ray's rows read the card where it stands (`world0`)
  const share: N = clamp(iL.w.div(fmax(length(iA.xyz.sub(U.uCam)), 1e-3)), 0, 0.9);
  const pulled: N = worldPos.add(U.uCam.sub(worldPos).mul(share));
  return { vLamp: varying(iL.xyz) as N, worldPos: pulled, world0: varying(worldPos) as N, vUV: varying(vec2(mix(iUV.x, iUV.z, corner.x.add(0.5)), mix(iUV.w, iUV.y, corner.y))) as N, vRect: varying(iUV).setInterpolation('flat') as N, vC: varying(iC) as N, vTint: varying(iD.xyz) as N,
    vBelow: varying(iA.y.sub(worldPos.y)) as N };
}

/** a card's dissolve over this counts as fading (task TW2: drawn by the batch's `fade` twin) */
const FADING = 0.001;

/** the uniforms of the lit cards (task EA2a, rules/actorlight.ts), written by the scene's `apply` and once a frame */
export class CardLightUniforms {
  readonly tint = new Vector3(1, 1, 1); readonly sunCol = new Vector3(1, 1, 1); readonly sunDir = new Vector3(0, 1, 0); readonly sunRight = new Vector3(1, 0, 0);
  /** the shade tint (rules/actorlight.ts shadeTint), the sun's colour, its direction (toward the sun), its right axis */
  readonly uTint: N = uniform(this.tint); readonly uSunCol: N = uniform(this.sunCol); readonly uSunDir: N = uniform(this.sunDir); readonly uSunRight: N = uniform(this.sunRight);
  /** EA2c (D35): the card's light in sun over the actor light (rules/actorlight.ts cardSunTint): the sun gain times the key
   *  light's colour by the environment's influence; (1, 1, 1) unless the environment base asks (every other view as before) */
  readonly sunTint = new Vector3(1, 1, 1); readonly uSunTint: N = uniform(this.sunTint);
  /** the share of light full shadow removes; the share of the silhouette that casts; the self-shadow margin (m) */
  readonly uShade: N = uniform(0); readonly uCast: N = uniform(1); readonly uMargin: N = uniform(0.15);
}

const LUM = [0.2126, 0.7152, 0.0722] as const;

/** the lit card's light (EA2a): the sun's direct light arrives through the lights system with the shadow map applied,
 *  so its luminance over the sun's own gives the card's sun visibility; in sun the card is lit exactly as the unlit card
 *  (`creatureMaterial`: the actor light) times the sun tint (EA2c; (1, 1, 1) unless the environment base asks), in shadow
 *  by `(1 − shade) × tint` of it (rules/actorlight.ts cardLight); the
 *  lamp channel, the clamp and the hurt flash as the unlit card's */
class CardLighting extends LightingModel {
  constructor(private readonly L: CardLightUniforms, private readonly key: N, private readonly lamp: N, private readonly flash: N) { super(); }
  direct({ lightColor, reflectedLight }: N) {
    const lum = vec3(...LUM);
    const vis: N = clamp(dot(lightColor, lum).div(max(dot(this.L.uSunCol, lum), 1e-4)), 0, 1);
    const k: N = this.L.uSunTint.mul(vis).add(float(1).sub(vis).mul(float(1).sub(this.L.uShade)).mul(this.L.uTint));
    reflectedLight.directDiffuse.addAssign(diffuseColor.rgb.mul(this.key).mul(k));
  }
  indirect({ context }: N) {
    context.reflectedLight.indirectDiffuse.addAssign(diffuseColor.rgb.mul(this.lamp));
  }
  finish({ context }: N) {
    const o: N = context.outgoingLight;
    o.rgb.assign(mix(min(o.rgb, vec3(1.0)), vec3(1.0), this.flash));
  }
}

class LitCardMaterial extends MeshBasicNodeMaterial {
  constructor(private readonly make: () => LightingModel) { super(); }
  setupLightingModel() { return this.make(); }
}

/** a world card lit by the world (task EA2a): the same card, sampling and fades as `creatureMaterial`'s, taking shade
 *  from the sun's shadow map, and casting the shadow of its own pixel silhouette from a copy that faces the sun (so the
 *  shadow does not turn with the camera). The mesh needs `receiveShadow`, and `castShadow` for the cast */
/** `part` (task TW2): a card that fades (its dissolve over 0: spawning, fainting, the eye policy, the own card at the
 *  lens) is drawn by the batch's `fade` twin, blended by its share, with no depth and no cast; every other card by the
 *  `solid` material, as before. In place of the 4 × 4 ordered dissolve (D53 item 2) */
export function litCreatureMaterial(U: CreatureUniforms, L: CardLightUniforms, tex: Texture, part: 'solid' | 'fade' = 'solid'): MeshBasicNodeMaterial {
  const { worldPos, world0, vUV, vRect, vC, vTint, vLamp } = cardNodes(U);
  const iA: N = attribute('iA', 'vec4'), iB: N = attribute('iB', 'vec4'), iC: N = attribute('iC', 'vec4'), iD: N = attribute('iD', 'vec4');
  const m = new LitCardMaterial(() => new CardLighting(L, U.uLight, vLamp.mul(U.uLamp), vC.x));
  m.positionNode = worldPos;
  const sprite: N = Fn(() => spriteTex(tex, vUV, vRect))();
  m.colorNode = Fn(() => {
    const c: N = sprite;
    Discard(c.a.lessThan(0.5));
    if (part === 'solid') { Discard(vC.y.greaterThan(FADING)); return vec4(c.rgb.mul(vTint), 1.0); }
    Discard(vC.y.lessThanEqual(FADING));
    return vec4(c.rgb.mul(vTint), float(1).sub(clamp(vC.y, 0, 1)));
  })();
  if (part === 'fade') { m.transparent = true; m.depthWrite = false; }
  // the cast: the card upright, facing the sun, at the same anchor and size (no camera stretch, lean or depth bias)
  const corner: N = positionGeometry.xy;
  (m as N).castShadowPositionNode = Fn(() => {
    const lx = corner.x.add(0.5).mul(iB.x).sub(iB.z).div(TEXELS_PER_METRE).mul(iA.w).add(iC.z);
    const ly = corner.y.mul(iB.y).sub(iB.y.sub(iB.w)).div(TEXELS_PER_METRE).mul(iA.w).add(iD.w);
    return iA.xyz.add(L.uSunRight.mul(lx)).add(vec3(0, ly, 0));
  })();
  // only the silhouette's opaque texels cast, thinned by an ordered dither in the shadow map's pixels below strength 1
  (m as N).maskShadowNode = Fn(() => {
    const g: N = mod(floor(screenCoordinate.xy), 4.0);
    const th = g.x.mul(4.0).add(g.y).add(0.5).div(16.0);
    return sprite.a.greaterThanEqual(0.5).and(th.lessThan(L.uCast));
  })();
  (m as N).shadowSide = DoubleSide;
  // the shade sample moves toward the sun past the card's own half-width, so the card never reads its own cast shadow
  const half: N = varying(iB.x.div(TEXELS_PER_METRE).mul(iA.w).mul(0.5));
  // (from where the card stands, not its pulled depth: task TW1)
  (m as N).receivedShadowPositionNode = world0.add(L.uSunDir.mul(half.add(L.uMargin)));
  return m;
}

/** `silhouette` (I2c): the own Pokémon's card in the signal scene (render/three/passes.ts): depth only, ordinary depth
 *  test, no colour; the composite decides where it shows and how it looks */
export function creatureMaterial(U: CreatureUniforms, tex: Texture, xray: boolean, silhouette = false): MeshBasicNodeMaterial {
  const { worldPos, vUV, vRect, vC, vTint, vBelow, vLamp } = cardNodes(U);
  const m = new MeshBasicNodeMaterial();
  m.positionNode = worldPos;
  m.colorNode = Fn(() => {
    const c: N = spriteTex(tex, vUV, vRect);
    Discard(c.a.lessThan(0.5));
    if (xray) {
      // F41 (I2b): the rows a PMD sprite draws below its anchor sit in the ground the Pokémon stands on; the x-ray shows
      // only what stands over its feet, so the ground under it never draws them through
      Discard(vBelow.greaterThan(0.02));
      if (silhouette) return vec4(c.rgb, 1.0);
      // task TW2: a smooth fill of the own colour in place of the checker (the 3D game draws the silhouette in the
      // composite, render/three/passes.ts; this path is the plain x-ray card)
      return vec4(select(dot(c.rgb, vec3(0.299, 0.587, 0.114)).lessThan(0.04), vec3(0.04, 0.1, 0.16), U.uSil.rgb), 1.0);
    }
    // task TW2: a fading card is not dithered; the unlit card (no game path draws it since EA2a) is solid until it is gone
    Discard(vC.y.greaterThanEqual(0.999));
    // the actor's own key light, plus the local light where it stands (I2b; Q18.9 as superseded by Q23)
    const col = min(c.rgb.mul(vTint).mul(U.uLight.add(vLamp.mul(U.uLamp))), vec3(1.0));
    return vec4(mix(col, vec3(1.0), vC.x), 1.0);
  })();
  if (xray && !silhouette) { m.depthFunc = GreaterDepth; m.depthWrite = false; m.fog = false; }
  if (silhouette) { m.fog = false; m.colorWrite = false; }
  return m;
}

const QUAD_POS = new BufferAttribute(new Float32Array([-0.5, 0, 0, 0.5, 0, 0, 0.5, 1, 0, -0.5, 1, 0]), 3);
const QUAD_NRM = new BufferAttribute(new Float32Array([0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1]), 3);
const QUAD_IDX = new BufferAttribute(new Uint16Array([0, 1, 2, 0, 2, 3]), 1);

/** one atlas's instanced card mesh with room for `cap` instances */
export class CardBatch {
  readonly geo = new InstancedBufferGeometry();
  readonly attrs: InstancedBufferAttribute[];
  readonly mesh: Mesh;
  /** task TW2: the twin that draws this batch's fading cards (the same instances, `litCreatureMaterial`'s `fade` part),
   *  shown only on a frame where one of them fades */
  readonly fadeMesh: Mesh | null;
  n = 0;
  constructor(readonly cap: number, material: MeshBasicNodeMaterial, fadeMaterial?: MeshBasicNodeMaterial) {
    this.geo.setAttribute('position', QUAD_POS); this.geo.setAttribute('normal', QUAD_NRM); this.geo.setIndex(QUAD_IDX);
    this.attrs = BILLBOARD_ATTRS.map((name) => { const a = new InstancedBufferAttribute(new Float32Array(cap * 4), 4); a.setUsage(DynamicDrawUsage); this.geo.setAttribute(name, a); return a; });
    this.geo.instanceCount = 0;
    this.mesh = new Mesh(this.geo, material);
    this.mesh.frustumCulled = false;
    this.fadeMesh = fadeMaterial ? new Mesh(this.geo, fadeMaterial) : null;
    if (this.fadeMesh) { this.fadeMesh.frustumCulled = false; this.fadeMesh.visible = false; this.fadeMesh.castShadow = false; }
  }
  /** append one instance (20 floats in the first five attributes' order; no local light), with its pull (m) */
  push(v: ArrayLike<number>, pull = 0) {
    if (this.n >= this.cap) return;
    const k = this.n++ * 4;
    for (let a = 0; a < 5; a++) (this.attrs[a].array as Float32Array).set([v[a * 4], v[a * 4 + 1], v[a * 4 + 2], v[a * 4 + 3]], k);
    (this.attrs[5].array as Float32Array).set([0, 0, 0, pull], k);
  }
  /** the local-light tint of every instance, from a sampler at its feet (x, z); the pull (w) is kept */
  light(at: ((x: number, z: number, out: Float32Array, o: number) => void) | null) {
    const A = this.attrs[0].array as Float32Array, L = this.attrs[5].array as Float32Array;
    for (let i = 0; i < this.n; i++) {
      const w = L[i * 4 + 3];
      if (at) at(A[i * 4], A[i * 4 + 2], L, i * 4); else L[i * 4] = L[i * 4 + 1] = L[i * 4 + 2] = 0;
      L[i * 4 + 3] = w;
    }
  }
  /** replace this frame's instances with a page list (20 floats each, render/threehost.ts ThreeFrame.sprites), up to the
   *  capacity, with each one's pull (m; 0 where the list has none) */
  fill(d: Float32Array, count: number, pull?: Float32Array) {
    const n = Math.min(count, this.cap);
    for (let a = 0; a < 5; a++) {
      const out = this.attrs[a].array as Float32Array;
      for (let i = 0; i < n; i++) { const s = i * 20 + a * 4, o = i * 4; out[o] = d[s]; out[o + 1] = d[s + 1]; out[o + 2] = d[s + 2]; out[o + 3] = d[s + 3]; }
    }
    const L = this.attrs[5].array as Float32Array;
    for (let i = 0; i < n; i++) L[i * 4 + 3] = pull ? pull[i] : 0;
    this.n = n;
  }
  /** upload what was pushed this frame */
  commit() {
    this.geo.instanceCount = this.n; this.mesh.visible = this.n > 0;
    if (this.fadeMesh) {
      // the dissolve is the second float of iC (the fourth attribute)
      const C = this.attrs[3].array as Float32Array;
      let fading = false;
      for (let i = 0; i < this.n && !fading; i++) fading = C[i * 4 + 1] > FADING;
      this.fadeMesh.visible = fading;
    }
    if (this.n) for (const a of this.attrs) { a.clearUpdateRanges(); a.addUpdateRange(0, this.n * 4); a.needsUpdate = true; }
  }
}
