// Creature billboards in TSL, ported from spike/s2-three (src/spike/s2/webgpu.ts, docs/spikes/S2-renderer.md "The
// billboard port"): the game's CREATURE_VS / CREATURE_FS, LEAN_GLSL and SPRITE_SAMPLE_GLSL as nodes, one instanced mesh
// per atlas with the game's 20-float instance layout, the x-ray as a second material with GreaterDepth. The look of
// actors is I2b's: the cards are filled from the page's lists (render/threehost.ts ThreeFrame), the x-ray keeps today's
// colours and leaves out the rows under the feet (F41). EA2a, the default since EA2a-P: the cards are
// `litCreatureMaterial`s, lit by the world and casting their own silhouette; the page's blob decals
// (render/three/effects.ts) stay only beyond the shadow map's reach (docs/RENDER3D.md "Pokémon in the world's light").
// `creatureMaterial` draws the x-ray card.
import { DepthTexture, DoubleSide, DynamicDrawUsage, GreaterDepth, InstancedBufferAttribute, InstancedBufferGeometry, BufferAttribute, InterleavedBuffer, InterleavedBufferAttribute, LightingModel, Mesh, MeshBasicNodeMaterial, Vector3, Vector4, type Texture } from 'three/webgpu';
import { Discard, Fn, If, abs, atan, attribute, cameraFar, cameraNear, cameraProjectionMatrix, cameraViewMatrix, clamp, cos, dFdx, dFdy, depth, diffuseColor, dot, float, floor, ivec2, length, max, min, mix, mod, perspectiveDepthToViewZ, positionGeometry, positionView, screenCoordinate, screenSize, select, sign, sin, smoothstep, sqrt, texture, textureSize, uniform, varying, vec2, vec3, vec4, viewZToPerspectiveDepth } from 'three/tsl';
import { TEXELS_PER_METRE } from '../../assets/art';

type N = any; // TSL node chains are loosely typed in @types/three 0.187 (S2 F42)
const tsize: N = textureSize, v2: N = vec2, fmax: N = max, fsel: N = select;

/** per instance: iA x y z scale | iB w h ax ay | iUV u0 v0 u1 v1 | iC flash dissolve dx bias | iD rgb dy (the page's 20
 *  floats) | iL the local-light tint (linear rgb, I2b: render/world3d/bake.ts ActorLamps), the pull (m, task TW1: how
 *  far nearer the camera the card's depth is drawn; FRAMING.cardDepth) | iP the body (task TW2-P: its footprint radius
 *  and class height, m; 0 radius: no picture rule, the card drawn as TW1 drew it) */
export const BILLBOARD_ATTRS = ['iA', 'iB', 'iUV', 'iC', 'iD', 'iL', 'iP'] as const;

/** the uniforms every creature material shares, written once a frame */
export class CreatureUniforms {
  readonly right = new Vector3(); readonly fwd = new Vector3(); readonly cam = new Vector3(); readonly light = new Vector3(1, 1, 1);
  readonly sil = new Vector4(0.55, 0.95, 1, 1);
  readonly uRight: N = uniform(this.right); readonly uFwd: N = uniform(this.fwd); readonly uCam: N = uniform(this.cam);
  readonly uLight: N = uniform(this.light); readonly uSil: N = uniform(this.sil);
  readonly uLean: N = uniform(0);
  /** the lamp channel's time-of-day strength (LightUniforms.lamp; written by the scene's `apply` alone, D12) */
  readonly uLamp: N = uniform(0);
  /** task TW3 (CAMX.fade.zone): the soft circle round the crosshair the own card goes see-through in: the tangents of its
   *  two radii and how see-through its middle is; written once a frame, read only by the card marked as the own one */
  readonly zone = new Vector4(0, 1, 0, 0); readonly uZone: N = uniform(this.zone);
}

/** how see-through the soft circle makes what is seen at the tangent `t` from the crosshair (render/framing.ts zoneFade) */
export const zoneNode = (zone: N, t: N): N => float(1).sub(smoothstep(zone.x, zone.y, t)).mul(zone.z);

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

/** a corner's distance right of the anchor along the card (m), as the card's vertex stage places it */
const lxOf = (corner: N, iA: N, iB: N, iC: N): N => corner.x.add(0.5).mul(iB.x).sub(iB.z).div(TEXELS_PER_METRE).mul(iA.w).add(iC.z);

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
  const iP: N = attribute('iP', 'vec4');
  return { vLamp: varying(iL.xyz) as N, worldPos: pulled, world0: varying(worldPos) as N,
    // task TW2-P (the picture rule): the texel's place on the card (m right of the anchor's axis, m over the feet), the
    // anchor (the body's feet) and the body (radius, height)
    vLx: varying(lxOf(corner, iA, iB, iC)) as N, vHy: varying(worldPos.y.sub(iA.y)) as N,
    vAnchor: varying(iA.xyz).setInterpolation('flat') as N, vBody: varying(iP.xyz).setInterpolation('flat') as N, vUV: varying(vec2(mix(iUV.x, iUV.z, corner.x.add(0.5)), mix(iUV.w, iUV.y, corner.y))) as N, vRect: varying(iUV).setInterpolation('flat') as N, vC: varying(iC) as N, vTint: varying(iD.xyz) as N,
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

/** Task TW2-P (D57 item 4, the owner's pick, 2026-12-20: "I choose option b"): the picture rule's uniforms, written by
 *  the scene once a frame from the testing values (rules/picture.ts PICTURE.cardRule), and the world's depth: the
 *  scene's depth-only pre-pass of the world's solid meshes (render/three/view.ts `worldDepth`), drawn before the scene
 *  pass, so it holds no Pokémon and no prop fading near the lens */
export class CardRuleUniforms {
  /** 1: the rule draws; 0: every card as TW1 drew it */
  readonly uOn: N = uniform(1);
  /** 1: the rows drawn below the feet take the rule too (they show wherever the body's feet show); 0: they keep TW1's
   *  depth (the ground in front of a body hides them as before) */
  readonly uFeet: N = uniform(1);
  /** a texel is hidden only where the world stands more than this nearer than its reference (m) */
  readonly uTol: N = uniform(0.02);
  /** a texel the rule shows is drawn this far in front of the world at its pixel (m) */
  readonly uBias: N = uniform(0.02);
  /** and in front by this many pixels of the world's own depth change at its pixel (the smaller of the two sides, each
   *  way), at most `uSlopeMost` m: with MSAA each sample tests the one depth the texel writes, so on ground seen at a
   *  grazing angle a margin under the ground's depth change across the pixel covered only some samples and the feet drew
   *  half blended with the ground (F323's feet, the TW2-P follow-up) */
  readonly uSlope: N = uniform(1);
  readonly uSlopeMost: N = uniform(1);
  /** the edge's reference is read this many pixels inside the body's edge, so a wall the body stands beside is not
   *  read at the edge's own pixel */
  readonly uEdgePx: N = uniform(0.5);
  /** the reference's lowest point over the feet (m) and the pull's cap (FRAMING.cardDepth.most) */
  readonly uEps: N = uniform(0.05);
  readonly uMost: N = uniform(0.5);
  /** the world's depth (the pre-pass's depth texture, the size of the drawing buffer) */
  readonly uWorld: N;
  constructor(readonly worldDepth: DepthTexture) { this.uWorld = texture(worldDepth); }
}

/** Task TW2-P: whether the world's depth pre-pass (render/three/view.ts `worldDepth`) leaves a mesh out: a card (`cards`:
 *  the rule draws them), a mesh whose fading twin shows (`fading`: a prop fading near the lens never hides a picture by
 *  the rule; its solid part still hides it by depth in the scene pass), and anything transparent or writing no depth
 *  (water, effects, the fading twins themselves) */
export function outOfWorldDepth(m: Mesh, cards: ReadonlySet<Mesh>, fading: ReadonlySet<Mesh>): boolean {
  const mat = m.material as { transparent?: boolean; depthWrite?: boolean };
  return cards.has(m) || fading.has(m) || !!mat.transparent || mat.depthWrite === false;
}

/** The picture rule (task TW2-P; docs/RENDER3D.md "The picture rule (task TW2-P)"; the research's W1,
 *  docs/research/sprite-body-mismatch.md): a card texel is hidden by the world exactly when the line from the lens to
 *  the body point at the texel's height (clamped to the body's), at its sideways offset clamped to the body's width, is
 *  blocked. Inside the body's rectangle that point is the front of the body's cylinder on the texel's own line of sight;
 *  outside it, the body's edge or top at the texel's height or offset. Returns the depth to write: TW1's, or just in
 *  front of the world where the rule shows a texel the world would hide (a wall beside the body); a hidden texel is
 *  discarded when `discard`, else drawn at TW1's depth (the own silhouette's card: the composite shows it where the world
 *  is nearer). The rows below the feet, with PICTURE.cardRule.feet off, are hidden where the rule hides them and keep
 *  TW1's depth (the ground in front of a far body hides them as before). A card with no body (radius 0), or the rule
 *  off, keeps TW1's depth */
function pictureRule(U: CreatureUniforms, R: CardRuleUniforms, n: { world0: N; vLx: N; vHy: N; vAnchor: N; vBody: N }, discard: boolean): N {
  return Fn(() => {
    const near: N = cameraNear, far: N = cameraFar;
    const own: N = viewZToPerspectiveDepth(positionView.z, near, far);
    const out: N = own.toVar();
    const r: N = n.vBody.x, H: N = n.vBody.y, lx: N = n.vLx, hy: N = n.vHy, A: N = n.vAnchor;
    const below: N = hy.lessThan(R.uEps);
    // the rows below the feet, with the feet switch off: hidden where the rule hides them (behind cover) and, as before,
    // where TW1's depth puts them behind the ground in front of a far body
    const keepTw1: N = below.and(R.uFeet.lessThan(0.5));
    If(R.uOn.greaterThan(0.5).and(r.greaterThan(0)), () => {
      const size: N = screenSize;
      const worldZ = (px: N): N => perspectiveDepthToViewZ((R.uWorld as N).load(ivec2(clamp(px, vec2(0), size.sub(1)))).r, near, far);
      const viewZ = (p: N): N => cameraViewMatrix.mul(vec4(p, 1)).z;
      const here: N = worldZ(floor(screenCoordinate.xy));
      const hidden: N = float(0).toVar();
      const inside: N = abs(lx).lessThanEqual(r).and(below.not()).and(hy.lessThanEqual(H));
      If(inside, () => {
        // the front of the body's cylinder on this texel's line of sight: the card pulled by sqrt(r² − s²)
        const dist: N = max(length(A.sub(U.uCam)), 1e-3);
        const share: N = clamp(min(sqrt(max(r.mul(r).sub(lx.mul(lx)), 0)), R.uMost.mul(dist)).div(dist), 0, 0.9);
        const C: N = n.world0.add(U.uCam.sub(n.world0).mul(share));
        hidden.assign(select(here.greaterThan(viewZ(C).add(R.uTol)), float(1), float(0)));
      }).Else(() => {
        // the body's edge (or top, or feet) at this texel's height and offset, read a little inside the edge
        const zA: N = viewZ(A).negate();
        const pxM: N = zA.mul(2).div(max((cameraProjectionMatrix as N).element(1).element(1), 1e-3)).div(size.y);
        const lim: N = max(r.sub(pxM.mul(R.uEdgePx)), 0);
        const cl: N = clamp(lx, lim.negate(), lim);
        const hc: N = clamp(hy, R.uEps, H);
        const P: N = A.add(U.uRight.mul(cl)).add(vec3(0, hc, 0));
        const clip: N = cameraProjectionMatrix.mul(cameraViewMatrix).mul(vec4(P, 1));
        const ndc: N = clip.xy.div(clip.w);
        const px: N = floor(vec2(ndc.x.mul(0.5).add(0.5), float(0.5).sub(ndc.y.mul(0.5))).mul(size));
        const onScreen: N = px.x.greaterThanEqual(0).and(px.y.greaterThanEqual(0)).and(px.x.lessThan(size.x)).and(px.y.lessThan(size.y)).and(clip.w.greaterThan(0));
        hidden.assign(select(onScreen.and(worldZ(px).greaterThan(viewZ(P).add(R.uTol))), float(1), float(0)));
      });
      if (discard) Discard(hidden.greaterThan(0.5));
      // shown: never behind the world at this pixel (the rows below the feet with the switch off keep TW1's depth)
      If(hidden.lessThan(0.5).and(keepTw1.not()), () => {
        // the world's depth change over one pixel at this pixel: on each axis the smaller of the two sides, so the edge of
        // a solid (a step to the sky or to a far face) does not count; the larger axis
        const at: N = floor(screenCoordinate.xy);
        const dx: N = min(abs(worldZ(at.add(vec2(1, 0))).sub(here)), abs(here.sub(worldZ(at.sub(vec2(1, 0))))));
        const dy: N = min(abs(worldZ(at.add(vec2(0, 1))).sub(here)), abs(here.sub(worldZ(at.sub(vec2(0, 1))))));
        const margin: N = R.uBias.add(min(max(dx, dy).mul(R.uSlope), R.uSlopeMost));
        out.assign(min(own, viewZToPerspectiveDepth(here.add(margin), near, far)));
      });
    });
    return out;
  })();
}

class LitCardMaterial extends MeshBasicNodeMaterial {
  /** task TW2-P: the picture rule's depth (pictureRule), written in this material's own depth step: three's shadow pass
   *  copies a material's `depthNode` (task TW1's reason for no fragment depth), never this step */
  rule: N = null;
  constructor(private readonly make: () => LightingModel) { super(); }
  setupLightingModel() { return this.make(); }
  setupDepth(builder: N) {
    if (!this.rule) { super.setupDepth(builder); return; }
    (depth as N).assign(this.rule).toStack();
  }
}

/** a world card lit by the world (task EA2a): the same card, sampling and fades as `creatureMaterial`'s, taking shade
 *  from the sun's shadow map, and casting the shadow of its own pixel silhouette from a copy that faces the sun (so the
 *  shadow does not turn with the camera). The mesh needs `receiveShadow`, and `castShadow` for the cast */
/** `part` (task TW2): a card that fades (its dissolve over 0: spawning, fainting, the eye policy, the own card at the
 *  lens) is drawn by the batch's `fade` twin, blended by its share, with no depth and no cast; every other card by the
 *  `solid` material, as before. In place of the 4 × 4 ordered dissolve (D53 item 2) */
export function litCreatureMaterial(U: CreatureUniforms, L: CardLightUniforms, tex: Texture, part: 'solid' | 'fade' = 'solid', R?: CardRuleUniforms): MeshBasicNodeMaterial {
  const nodes = cardNodes(U), { worldPos, world0, vUV, vRect, vC, vTint, vLamp, vBody } = nodes;
  const iA: N = attribute('iA', 'vec4'), iB: N = attribute('iB', 'vec4'), iC: N = attribute('iC', 'vec4'), iD: N = attribute('iD', 'vec4');
  const m = new LitCardMaterial(() => new CardLighting(L, U.uLight, vLamp.mul(U.uLamp), vC.x));
  m.positionNode = worldPos;
  if (R) m.rule = pictureRule(U, R, nodes, true);
  const sprite: N = Fn(() => spriteTex(tex, vUV, vRect))();
  m.colorNode = Fn(() => {
    const c: N = sprite;
    Discard(c.a.lessThan(0.5));
    // a texel's see-through: the card's own (a fade of the whole picture), and on the own card the soft circle's. Texel by
    // texel, the solid ones are drawn by `solid` with their depth and the others by `fade`
    const f: N = clamp(vC.y, 0, 1).toVar();
    If(vBody.z.greaterThan(0), () => { f.assign(max(f, zoneNode(U.uZone, length(positionView.xy).div(max(positionView.z.negate(), 1e-3))))); });
    if (part === 'solid') { Discard(f.greaterThan(FADING)); return vec4(c.rgb.mul(vTint), 1.0); }
    Discard(f.lessThanEqual(FADING));
    return vec4(c.rgb.mul(vTint), float(1).sub(f));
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
/** `R` (task TW2-P): the own silhouette's card takes the picture rule's depth (never discarding), read from the world's
 *  depth pre-pass, so the composite shows the silhouette exactly where the rule hides the card */
export function creatureMaterial(U: CreatureUniforms, tex: Texture, xray: boolean, silhouette = false, R?: CardRuleUniforms): MeshBasicNodeMaterial {
  const nodes = cardNodes(U), { worldPos, vUV, vRect, vC, vTint, vBelow, vLamp } = nodes;
  const m = new MeshBasicNodeMaterial();
  m.positionNode = worldPos;
  if (silhouette && R) m.depthNode = pictureRule(U, R, nodes, false);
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

// the quad's position and normal in one buffer (task TW2-P: the body attribute `iP` made nine vertex buffers, and WebGPU
// allows eight)
const QUAD = new InterleavedBuffer(new Float32Array([-0.5, 0, 0, 0, 0, 1, 0.5, 0, 0, 0, 0, 1, 0.5, 1, 0, 0, 0, 1, -0.5, 1, 0, 0, 0, 1]), 6);
const QUAD_POS = new InterleavedBufferAttribute(QUAD, 3, 0);
const QUAD_NRM = new InterleavedBufferAttribute(QUAD, 3, 3);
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
  /** append one instance (20 floats in the first five attributes' order; no local light), with its pull (m) and its
   *  body (radius, height; task TW2-P) */
  push(v: ArrayLike<number>, pull = 0, r = 0, h = 0) {
    if (this.n >= this.cap) return;
    const k = this.n++ * 4;
    for (let a = 0; a < 5; a++) (this.attrs[a].array as Float32Array).set([v[a * 4], v[a * 4 + 1], v[a * 4 + 2], v[a * 4 + 3]], k);
    (this.attrs[5].array as Float32Array).set([0, 0, 0, pull], k);
    (this.attrs[6].array as Float32Array).set([r, h, 0, 0], k);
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
   *  capacity, with each one's pull (m; 0 where the list has none) and body (two floats each, radius and height; 0 where
   *  the list has none: task TW2-P); `own`: the card the soft circle applies to (-1: none) */
  fill(d: Float32Array, count: number, pull?: Float32Array, body?: Float32Array, own = -1) {
    const n = Math.min(count, this.cap);
    for (let a = 0; a < 5; a++) {
      const out = this.attrs[a].array as Float32Array;
      for (let i = 0; i < n; i++) { const s = i * 20 + a * 4, o = i * 4; out[o] = d[s]; out[o + 1] = d[s + 1]; out[o + 2] = d[s + 2]; out[o + 3] = d[s + 3]; }
    }
    const L = this.attrs[5].array as Float32Array;
    for (let i = 0; i < n; i++) L[i * 4 + 3] = pull ? pull[i] : 0;
    const B = this.attrs[6].array as Float32Array;
    for (let i = 0; i < n; i++) { B[i * 4] = body ? body[i * 2] : 0; B[i * 4 + 1] = body ? body[i * 2 + 1] : 0; B[i * 4 + 2] = i === own ? 1 : 0; }
    this.n = n;
  }
  /** upload what was pushed this frame */
  commit() {
    this.geo.instanceCount = this.n; this.mesh.visible = this.n > 0;
    if (this.fadeMesh) {
      // the dissolve is the second float of iC (the fourth attribute)
      const C = this.attrs[3].array as Float32Array, B = this.attrs[6].array as Float32Array;
      let fading = false;
      for (let i = 0; i < this.n && !fading; i++) fading = C[i * 4 + 1] > FADING || B[i * 4 + 2] > 0;
      this.fadeMesh.visible = fading;
    }
    if (this.n) for (const a of this.attrs) { a.clearUpdateRanges(); a.addUpdateRange(0, this.n * 4); a.needsUpdate = true; }
  }
}
