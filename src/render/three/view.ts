// The three.js scene (task I2a; docs/RENDER3D.md): the WorldModel's chunks as world meshes in the material family,
// the light rig read from one time-of-day value, the sky and the fog curve, the creature billboards S2 ported, and the
// RenderPipeline. It draws from the page renderer's lens and reads sim state, never writes it.
//
// Dev URL parameters (docs/RENDER3D.md "Dev parameters"): backend, profile, tod (D12), shadow, perf, the dev
// experiment layer of Q18.4a (ink, inkshare, bloom, bloomres, edge, facet, vgrad, strata, bands, soft, grade), lamps=0, signalcheck,
// bench3, sigwall=wall|prop (I2c: a slab between the lens and the Pokémon, a wall or a dissolving prop, for the
// silhouette's frames) and sigbg=rrggbb (I2c: a flat ground colour behind the signals, the sheet's lint grounds).
import {
  BoxGeometry, BufferAttribute, BufferGeometry, CanvasTexture, Color, DirectionalLight, IcosahedronGeometry, InstancedBufferAttribute, InstancedBufferGeometry,
  ClampToEdgeWrapping, DataTexture, DataUtils, HalfFloatType, LinearFilter, LinearMipmapLinearFilter, RedFormat, RepeatWrapping, RGBAFormat, UnsignedByteType,
  BasicShadowMap, DepthTexture, InstancedMesh, RenderTarget, Vector2, Matrix4, Mesh, Vector3, MeshBasicNodeMaterial, NearestFilter, PCFShadowMap, PerspectiveCamera, PlaneGeometry, Scene, SRGBColorSpace, AdditiveBlending, type NodeMaterial,
} from 'three/webgpu';
import { Fn, attribute, clamp, fog, length, mix, positionGeometry, positionView, positionWorldDirection, pow, uniform, vec3, vec4, float, uv } from 'three/tsl';
import { dirIndex, frameAt, type AnimState, type CreatureArt } from '../../assets/art';
import type { SimContext } from '../../sim/types';
import type { Skin as SkinT } from '../../world/presentation';
import { isProfileId, type ProfileId } from '../../rules/styles/profiles';
import { PASS_NEEDS } from '../../rules/styles/passes';
import { resolve, type ResolvedStyle, type RoleMaterial } from '../../rules/styles/resolve';
import { hourFromParam } from '../../rules/styles/timeofday';
import type { CreateThreeView, ThreeCamera, ThreeFrame, ThreeReport, ThreeSheet, ThreeView } from '../threehost';
import { devLayer } from '../world3d/devlayer';
import { lightAt, type LightUniforms } from '../world3d/lighting';
import { buildWorld, type WorldBuild } from '../world3d/mesh';
import { GeoSink, variantColour } from '../world3d/builders';
import { presentationParts, skinParts } from '../world3d/present3d';
import type { TopField } from '../world3d/topfield';
import { ActorLamps } from '../world3d/bake';
import { createBackend, backendPick } from './backend';
import { CardBatch, CardLightUniforms, CardRuleUniforms, CreatureUniforms, creatureMaterial, litCreatureMaterial, outOfWorldDepth } from './billboard';
import { ACTOR_LIGHT, actorLightOf, cardSunTint, shadeTint, sunRight } from '../../rules/actorlight';
import { contactMaterial, contactQuads } from './actorlight';
import { blobsFiltered, contactList } from '../world3d/actorlists';
import { Grade, PixelScale, SilhouetteTones, buildPipeline, type FogCurve, type Pipeline } from './passes';
import { DISPLAY_DEFAULT, PICTURE, aaFor, displayChoice, pixelRatioOf, type DisplayChoice } from '../../rules/picture';
import { DynamicResolution } from '../dynres';
import { SignalQuads, SignalUniforms, iconAtlas, signalMaterial } from './signals';
import { LensDissolve, WorldLight, liquidMaterial, worldMaterial, type EnvFieldTextures, type EnvMaterial, type LensPart, type TacFade } from './worldmat';
import { ObstructionIndex } from '../world3d/tactical';
import type { EnvField } from '../world3d/envfield';
import { noiseTile } from '../world3d/envbake';
import type { MapTime } from '../../rules/styles/timeofday';
import { ENV_LIGHTS, ENV_PIECE_FAMILY, ENV_PLANTING, ENV_PROPS, ENV_SLOTS, VEG_FAMILIES, envArtOf, type EnvArtLayer, type EnvLight, type PropPlacement } from '../../rules/envart';
import { placeVegetation, pieceHash, type Placed } from '../world3d/envplace';
import { buildProps, type PropStats } from './envassets';
import { shadowClassOf, shadowDevOf, shadowReachOf, sunShadowOf, vegBatchingOf } from '../../rules/shadows';
import { CSMShadowNode } from 'three/addons/csm/CSMShadowNode.js';
import { LENS_PASSES as LENS_ROLES } from '../../rules/lenspasses';
import { EffectUniforms, atlasTexture, decalMaterial, decalQuads, fxMaterial, fxQuads, glowMaterial, glowQuads, ribbonMaterial, ribbonQuads, smoothAtlasTexture, type Quads } from './effects';
import { WaterUniforms, waterFieldTexture, waterMistMaterial, waterSheetMaterial, waterSplashMaterial, waterSurfaceMaterial } from './watermat';
import { buildWater, type Geometry as WaterGeometry, type WaterBuild } from '../world3d/water';
import { envWaterOf, type WaterLook } from '../../rules/envwater';

type N = any; // TSL node chains are loosely typed in @types/three 0.187 (S2 F42)

/** the fog veil past `far` (render/view.ts FOG_VEIL: today's curve) */
const FOG_VEIL = 0.5;
/** the sun's shadow box follows the player (S2: ±40 m, 2048²) */
const SHADOW_EXTENT = 40, SHADOW_SIZE = 2048;

const q = (a: number[], p: number) => { if (!a.length) return NaN; const s = [...a].sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(p * (s.length - 1)))]; };
const r2 = (x: number) => Math.round(x * 100) / 100;

interface Sheet { art: CreatureArt; tex: CanvasTexture; batch: CardBatch; info: ThreeSheet }

export const createThreeView: CreateThreeView = async (host) => {
  const P0 = host.params;
  const perf = P0.has('perf') || P0.has('bench3');
  const T: Record<string, number> = { start: performance.now() };
  const B = await createBackend(host.canvas, backendPick(P0.get('backend')), perf);
  const R = B.renderer;
  const shadows = P0.get('shadow') !== '0', canopyShadows = P0.get('canopyshadow') !== '0';
  // VS: the dev switches that turn a class's casting or receiving off, for attributing the shadows' cost (rules/shadows.ts)
  const SD = shadowDevOf(P0), VB = vegBatchingOf(P0);
  /** the backend's uniform buffer limit in bytes (WebGL 2's MAX_UNIFORM_BLOCK_SIZE, WebGPU's maxUniformBufferBindingSize),
   *  which decides where three keeps an instanced batch's matrices (VS, src/rules/shadows.ts `VegBatching.matrices`) */
  const uniformLimit = (): number => {
    const n = (R as N).backend?.capabilities?.getUniformBufferLimit?.();
    return typeof n === 'number' && n > 0 ? n : 65536;
  };
  // VS: the sun's shadow as data (rules/shadows.ts SUN_SHADOW): its filter, its box or cascades (below)
  const SS = sunShadowOf(P0), REACH = shadowReachOf(SS);
  R.shadowMap.enabled = shadows; R.shadowMap.type = SS.filter === 'basic' ? BasicShadowMap : PCFShadowMap;
  R.setClearColor(0x000000, 0);
  T.renderer = performance.now();
  const profile: ProfileId = isProfileId(P0.get('profile')) ? (P0.get('profile') as ProfileId) : 'lowpoly';
  const dev = devLayer(P0);

  const scene = new Scene();
  // the signal scene, composited after grading (docs/RENDER3D.md "Pass order"): the signal language (I2c,
  // render/three/signals.ts), the decals the page still draws over everything, and the signal check's cards with
  // ?signalcheck=1. The own silhouette's card is drawn there first, depth only (passes.ts)
  const signals = new Scene(), SIL = new SilhouetteTones();
  // task TW2 (rules/picture.ts; Settings → Display): the display choice, the pixel ratio the scene draws at (the device's
  // times the render scale, or dynamic resolution's scale), and the dev overrides for measuring (?aa=off|fxaa|smaa|msaa,
  // ?rscale=<a render scale step>), which win over the saved choice
  const devDisplay: Partial<DisplayChoice> = {
    ...(P0.has('aa') ? { aa: P0.get('aa') as DisplayChoice['aa'] } : {}),
    ...(P0.has('rscale') ? { scale: Number(P0.get('rscale')) } : {}),
  };
  let disp: DisplayChoice = displayChoice({ ...DISPLAY_DEFAULT, ...devDisplay }), pr = 1, drawScale = disp.scale;
  // the testing values: the page's object (the testing panel edits it live); this bundle's own copy only without a host's
  const PIC = host.picture ?? PICTURE;
  const PS = new PixelScale(), DR = new DynamicResolution();
  const camera = new PerspectiveCamera(64, 1, 0.3, 240);
  camera.rotation.order = 'YXZ';

  // the light rig's consumers: every one is written by `apply` alone (the one path, D12)
  const W = new WorldLight(), G = new Grade(), CU = new CreatureUniforms();
  // Pokémon in the world's light (EA2a, rules/actorlight.ts): the default treatment `shade` (EA2a-P), or the dev
  // comparison ?actorlight=<preset> picks
  const AL = actorLightOf(P0), CL = new CardLightUniforms();
  /** task TW2-P: the picture rule's uniforms and the world's depth the cards read: a depth-only pre-pass of the world's
   *  solid meshes, drawn before the scene pass (a copy of the scene pass's own depth breaks that pass: with MSAA it stores
   *  and reloads every sample, +6.4 ms p95 at the owner's display; docs/tasks/TW2-P.md "Record") */
  const worldDepthRT = new RenderTarget(1, 1, { depthBuffer: true, type: UnsignedByteType });
  worldDepthRT.depthTexture = new DepthTexture(1, 1);
  const CR = new CardRuleUniforms(worldDepthRT.depthTexture);
  const depthOnly = new MeshBasicNodeMaterial(); depthOnly.colorWrite = false;
  const dbSize = new Vector2();
  /** the meshes the pre-pass leaves out: the cards (they are what the rule draws) */
  const notWorld = new Set<Mesh>();
  CL.uShade.value = AL.shade; CL.uCast.value = AL.castStrength; CL.uMargin.value = ACTOR_LIGHT.selfMargin;
  // props dissolve between the lens and the Pokémon (I2b; the render-side endgrain is a cut trunk top)
  const LD = new LensDissolve(), LENS_PASSES = new Set<string>([...LENS_ROLES, 'endgrain']);
  // EA2e: the look of water (rules/envwater.ts): its clock, and the current world's water counts for the report
  const WU = new WaterUniforms();
  let waterStats: WaterBuild['stats'] | null = null;
  /** EA2e: draws the model's water with the look: a surface per body over its field, the falls' sheets, the splash and
   *  the mist. Called by the world's load with the meshes and materials it disposes */
  const addWater = (model: Parameters<typeof buildWater>[0], L: WaterLook, meshes: Mesh[], materials: NodeMaterial[], textures: DataTexture[]): WaterBuild['stats'] => {
    const B = buildWater(model, L, () => performance.now());
    const geo = (g: WaterGeometry) => {
      const b = new BufferGeometry();
      b.setAttribute('position', new BufferAttribute(g.positions, 3));
      for (const [k, a] of Object.entries(g.attributes)) b.setAttribute(k, new BufferAttribute(a.data, a.size));
      if (!g.attributes.normal) { const n = new Float32Array(g.positions.length); for (let i = 1; i < n.length; i += 3) n[i] = 1; b.setAttribute('normal', new BufferAttribute(n, 3)); }
      b.setIndex(new BufferAttribute(g.indices, 1)); b.computeBoundingSphere();
      return b;
    };
    const add = (g: WaterGeometry, m: NodeMaterial, order: number, shadow: { cast: boolean; receive: boolean }) => {
      if (!g.indices.length) return;
      const mesh = new Mesh(geo(g), m);
      mesh.renderOrder = order; mesh.castShadow = shadow.cast; mesh.receiveShadow = shadow.receive;
      scene.add(mesh); meshes.push(mesh);
      if (!materials.includes(m)) materials.push(m);
    };
    const noise = noiseTexture();
    B.fields.forEach((F, i) => {
      const tex = waterFieldTexture(F); textures.push(tex);
      add(B.surfaces[i], waterSurfaceMaterial(F, tex, L, W, WU, noise, uHor), 1, { cast: false, receive: true });
    });
    add(B.sheets, waterSheetMaterial(L, W, WU, noise), 2, { cast: false, receive: true });
    add(B.splash, waterSplashMaterial(L, W, WU), 0, { cast: false, receive: true });
    add(B.mist, waterMistMaterial(L, WU, EU.uRight, EU.uUp) as unknown as NodeMaterial, 3, { cast: false, receive: false });
    return B.stats;
  };
  const uFog: N = uniform(new Color()), uFogNear: N = uniform(30), uFogFar: N = uniform(130), uFogK: N = uniform(0.85);
  const uHor: N = uniform(new Color()), uZen: N = uniform(new Color());
  // today's fog curve (render/tilestage.ts FOG_GLSL): a squared ramp to the biome's amount at `far`, then a veil
  const fogAt = (dist: N): N => {
    const f: N = clamp(dist.sub(uFogNear).div(uFogFar.sub(uFogNear)), 0, 1);
    const veil: N = clamp(dist.sub(uFogFar).div(uFogFar.mul(FOG_VEIL)), 0, 1);
    return f.mul(f).mul(uFogK).add(float(1).sub(uFogK).mul(veil));
  };
  scene.fogNode = (fog as N)(uFog, fogAt(length(positionView)));
  // the sky (render/renderer.ts SKY_FS's colours and curve): horizon to zenith in a smooth gradient (task TW2: the six
  // dithered bands went, D53 item 2), the fog colour below the horizon
  scene.backgroundNode = Fn(() => {
    const t = clamp(positionWorldDirection.y.div(0.75), 0, 1);
    return (vec4 as N)(mix(uHor, uZen, pow(t, 0.7)), 1);
  })();

  const sun = new DirectionalLight(0xffffff, 1);
  sun.castShadow = shadows;
  sun.shadow.mapSize.set(SHADOW_SIZE, SHADOW_SIZE);
  // S2's bias left acne on level ground under a low sun; 0.08 m of normal bias clears it down to about 15° of sun
  // elevation, and whole-tile stripes remain below that (ROADMAP F110). The filter radius is the treatment's softness
  // (EA2a; every shadow: one shadow map), 2 in every preset
  sun.shadow.radius = AL.softness; sun.shadow.bias = -0.0005; sun.shadow.normalBias = 0.08;
  Object.assign(sun.shadow.camera, { left: -SHADOW_EXTENT, right: SHADOW_EXTENT, top: SHADOW_EXTENT, bottom: -SHADOW_EXTENT, near: 1, far: 200 });
  sun.shadow.camera.updateProjectionMatrix();
  scene.add(sun, sun.target);
  // VS: the box above by default (its size from the data); with `shadowmode=csm` three's cascaded shadow maps, each
  // cascade a clone of this shadow (its bias, normal bias, filter radius) fitted to a slice of the view. The oval's reach
  // follows the shadow's (shadowReachOf)
  if (SS.box.size !== SHADOW_SIZE) sun.shadow.mapSize.set(SS.box.size, SS.box.size);
  let csm: CSMShadowNode | null = null, csmKey = '';
  if (shadows && SS.mode === 'csm') {
    sun.shadow.mapSize.set(SS.csm.size, SS.csm.size);
    // the cascade's light stands `margin` metres sunward of its slice's box, which is at most the slice's diagonal deep
    sun.shadow.camera.far = SS.csm.margin + 3 * SS.csm.far; sun.shadow.camera.updateProjectionMatrix();
    csm = new CSMShadowNode(sun, { cascades: SS.csm.cascades, maxFar: SS.csm.far, mode: SS.csm.split, lightMargin: SS.csm.margin });
    csm.fade = SS.csm.fade;
    (sun.shadow as N).shadowNode = csm;
  }
  let sunDir: [number, number, number] = [0.5, 0.8, 0.3];

  /** apply one instant's lighting: the only writer of every light, fog, sky and grading uniform */
  let applied: LightUniforms | null = null;
  /** EA2b: the map's atmosphere (a multiple of the binding's fog distances); 1 unless the environment base is on */
  let fogScale = 1;
  /** EA2b-R: the map's time with the page's light override (envart's `light`), read by the map load and setHour; and
   *  whether the cards take the key light's brightness without its colour (`envcard=neutral`) */
  let mapTime: MapTime | null = null, cardLight: Pick<EnvLight, 'cardColour' | 'cardSun'> = ENV_LIGHTS.today;
  /** EA2b-R: the ground field's textures of the current world (disposed with it) */
  let envTex: DataTexture[] = [];
  const apply = (L: LightUniforms) => {
    applied = L;
    W.apply(L); G.apply(L); CU.uLamp.value = L.lamp;
    sun.color.setRGB(L.sun[0], L.sun[1], L.sun[2]); sun.intensity = 1; sunDir = L.sunDir;
    CL.tint.set(...shadeTint(L.ambOpen, AL.ambient));
    // the sun's colour only feeds the card's sun visibility (a luminance ratio); the card's colour in sun is the sun tint's
    CL.sunCol.set(L.sun[0], L.sun[1], L.sun[2]);
    // EA2c (D35): the card in sun, by the environment's colour influence and the sun gain; (1, 1, 1) without the base
    CL.sunTint.set(...cardSunTint(L.sun, cardLight.cardColour, cardLight.cardSun));
    CL.sunDir.set(L.sunDir[0], L.sunDir[1], L.sunDir[2]).normalize(); CL.sunRight.set(...sunRight(L.sunDir));
    (uFog.value as Color).setRGB(...L.fogColour); uFogNear.value = L.fogNear * fogScale; uFogFar.value = L.fogFar * fogScale; uFogK.value = L.fogAmount;
    (uHor.value as Color).setRGB(...L.skyHor); (uZen.value as Color).setRGB(...L.skyZen);
  };

  // ---- the see-through twins (task TW2; worldmat.ts LensDissolve) -----------------------------------------------
  // A prop mesh draws its solid part; its twin, the same geometry with the `fade` part of its material, draws what fades,
  // blended, with no depth. A twin is shown only while its mesh's bounds reach the fade's zones (the near-lens zone, the
  // line to the Pokémon), so a frame pays for the twins near the camera only
  const fadeOf = new WeakMap<object, NodeMaterial>();
  /** `today`: the twin draws with the experiment camera off; `tac`: with it on (task TW3: by the gameplay class of what its
   *  mesh is drawn for; a twin made for the experiment alone has `today` false) */
  const twins: { mesh: Mesh; twin: Mesh; c: Vector3; r: number; today: boolean; tac: boolean }[] = [];
  const twinOf = (mesh: Mesh, fm: NodeMaterial | undefined = fadeOf.get(mesh.material as object), today = true): Mesh | null => {
    if (!fm) return null;
    let twin: Mesh;
    if ((mesh as InstancedMesh).isInstancedMesh) {
      const im = mesh as InstancedMesh, t = new InstancedMesh(im.geometry, fm, im.count);
      t.instanceMatrix = im.instanceMatrix; if (im.instanceColor) t.instanceColor = im.instanceColor;
      im.computeBoundingSphere(); t.boundingSphere = im.boundingSphere;
      twin = t;
    } else {
      twin = new Mesh(mesh.geometry, fm);
      if (!mesh.geometry.boundingSphere) mesh.geometry.computeBoundingSphere();
    }
    twin.castShadow = false; twin.receiveShadow = mesh.receiveShadow; twin.frustumCulled = mesh.frustumCulled;
    twin.position.copy(mesh.position); twin.quaternion.copy(mesh.quaternion); twin.scale.copy(mesh.scale);
    twin.renderOrder = mesh.renderOrder; twin.visible = false;
    mesh.updateMatrixWorld();
    const bs = (mesh as InstancedMesh).isInstancedMesh ? (mesh as InstancedMesh).boundingSphere! : mesh.geometry.boundingSphere!;
    const c = bs.center.clone().applyMatrix4(mesh.matrixWorld), r = bs.radius * mesh.matrixWorld.getMaxScaleOnAxis();
    scene.add(twin); twins.push({ mesh, twin, c, r, today, tac: today });
    return twin;
  };
  const dropTwin = (m: Mesh) => { const i = twins.findIndex((t) => t.twin === m || t.mesh === m); if (i >= 0) { scene.remove(twins[i].twin); twins.splice(i, 1); } };
  /** show the twins whose mesh reaches the fade's zones this frame */
  /** Task TW2-P: the world's depth for the picture rule (CardRuleUniforms): the scene's solid meshes, depth only, at the
   *  drawing buffer's size, before the scene pass. Left out: the cards, anything transparent or writing no depth (water,
   *  effects, the fading twins) and a prop whose fading twin shows (a prop fading near the lens never hides a picture by
   *  the rule; its solid part still hides it by depth in the scene pass) */
  const worldDepth = () => {
    R.getDrawingBufferSize(dbSize);
    if (worldDepthRT.width !== dbSize.x || worldDepthRT.height !== dbSize.y) worldDepthRT.setSize(dbSize.x, dbSize.y);
    const fading = new Set<Mesh>();
    for (const t of twins) if (t.twin.visible) fading.add(t.mesh);
    const hidden: Mesh[] = [];
    scene.traverseVisible((o) => {
      const m = o as Mesh;
      if (!m.isMesh) return;
      if (outOfWorldDepth(m, notWorld, fading)) hidden.push(m);
    });
    for (const m of hidden) m.visible = false;
    const was = scene.overrideMaterial, bg = scene.background;
    scene.overrideMaterial = depthOnly; scene.background = null;
    const rt = R.getRenderTarget();
    try { R.setRenderTarget(worldDepthRT); R.render(scene, camera); } finally {
      R.setRenderTarget(rt); scene.overrideMaterial = was; scene.background = bg;
      for (const m of hidden) m.visible = true;
    }
  };
  const showTwins = () => {
    const L = LD.lens, Sb = LD.subject, near = LD.uNear.value as number, edge = (LD.uEdge.value as number) + 1.1;
    const abx = Sb.x - L.x, aby = Sb.y - L.y, abz = Sb.z - L.z, ab2 = abx * abx + aby * aby + abz * abz || 1;
    for (const t of twins) {
      const { c, r } = t;
      if (!(tacOn ? t.tac : t.today)) { t.twin.visible = false; continue; }
      let on = Math.hypot(c.x - L.x, c.z - L.z) < near + r;
      if (!on) {
        const k = Math.min(1, Math.max(0, ((c.x - L.x) * abx + (c.y - L.y) * aby + (c.z - L.z) * abz) / ab2));
        on = Math.hypot(c.x - L.x - abx * k, c.y - L.y - aby * k, c.z - L.z - abz * k) < edge + r;
      }
      t.twin.visible = on && t.mesh.visible;
    }
  };

  // ---- the experiment camera's fade (task TW3; worldmat.ts TacFade, world3d/tactical.ts) ----------------------------
  // With the flag on, a world mesh that may fade is drawn with materials that fade each fragment by the gameplay class
  // of the collider it is drawn for (D61 item 2), and its twin with their fading part. They are built the first time the
  // flag is on and kept for the world; with the flag off the scene draws today's materials, and a page that never turns
  // it on builds nothing more than today (F324: every object made shifts the capture's particles)
  type ChunkInfo = {
    role: string; dressing: boolean; lensRole: boolean; key: string; base: NodeMaterial;
    make: (part: LensPart, tac: TacFade) => NodeMaterial;
    /** set up: the experiment's solid material (null: the mesh never fades, it keeps its own) and fading material */
    alt?: NodeMaterial | null; altFade?: NodeMaterial; baseFade?: NodeMaterial; twin?: (typeof twins)[number];
  };
  const chunkInfo = new Map<Mesh, ChunkInfo>();
  const altCache = new Map<string, { solid: NodeMaterial; fade: NodeMaterial }>();
  let tacOn = false, tacIndex: ObstructionIndex | null = null, tacModel: Parameters<typeof buildWorld>[0] | null = null;
  const setupTac = (mesh: Mesh, ci: ChunkInfo) => {
    tacIndex ??= new ObstructionIndex(tacModel!);
    if (!(ci.lensRole || ci.dressing || tacIndex.roleMayFade(ci.role))) { ci.alt = null; return; }
    mesh.updateMatrixWorld();
    const cls = tacIndex.classify(mesh.geometry.getAttribute('position').array, ci.role, ci.dressing, mesh.matrixWorld.elements);
    mesh.geometry.setAttribute('aTac', new BufferAttribute(cls, 1));
    let fadeable = false;
    for (const v of cls) if (v < 0.5 || (v < 1.5 && ci.lensRole)) { fadeable = true; break; }
    let A = altCache.get(ci.key);
    if (!A) {
      const T: TacFade = { today: ci.lensRole }, solid = ci.make('solid', T), fade = ci.make('fade', T);
      for (const m of [solid, fade]) { m.polygonOffset = ci.base.polygonOffset; m.polygonOffsetFactor = ci.base.polygonOffsetFactor; m.polygonOffsetUnits = ci.base.polygonOffsetUnits; mats.push(m); }
      altCache.set(ci.key, (A = { solid, fade }));
    }
    ci.alt = A.solid; ci.altFade = A.fade;
    let t = twins.find((q) => q.mesh === mesh);
    if (!t && fadeable) { const tw = twinOf(mesh, A.fade, false); if (tw) { worldMeshes.push(tw); t = twins[twins.length - 1]; } }
    if (t) { t.tac = fadeable; ci.twin = t; ci.baseFade = t.today ? (t.twin.material as NodeMaterial) : undefined; }
  };
  /** the scene's materials for the experiment camera on or off (only the meshes that may fade change) */
  const applyTac = (on: boolean) => {
    if (!on && !tacOn) return;
    tacOn = on;
    for (const [mesh, ci] of chunkInfo) {
      if (!mesh.parent) { chunkInfo.delete(mesh); continue; }
      if (on && ci.alt === undefined) setupTac(mesh, ci);
      const want = on && ci.alt ? ci.alt : ci.base;
      if (mesh.material !== want) mesh.material = want;
      const t = ci.twin;
      if (t) { const fm = on && ci.altFade ? ci.altFade : ci.baseFade; if (fm && t.twin.material !== fm) t.twin.material = fm; }
    }
  };

  // ---- the world ----------------------------------------------------------------------------------------------
  let map: unknown = null, style: ResolvedStyle | null = null, built: WorldBuild | null = null, pipeline: Pipeline | null = null, hour = 0;
  /** the actors' local-light tint (I2b), null on a map with no emitters */
  let actorLamps: ActorLamps | null = null;
  let worldMeshes: Mesh[] = [];
  // SH4 (docs/SHAPES.md 5.3 step 6): shape objects in their own node. `objectNodes` is the current world's way to draw
  // one (its materials, its skins as the map starts, the build of a skin list, and the objects drawn this way);
  // `objDrawn` holds each one's meshes and the revision they show. A frame whose run shows a newer revision (the
  // objectChanged event's) draws that object again from its parts now; one not drawn in its own node yet (a static
  // object that changed: promoted, never demoted) rebuilds the world once without it
  let objectNodes: { addChunks: (chunks: WorldBuild['chunks'], out: Mesh[]) => void; skins: (id: string) => SkinT[]; build: (skins: SkinT[]) => WorldBuild['chunks']; own: Set<string> } | null = null;
  const objDrawn = new Map<string, { rev: number; meshes: Mesh[] }>();
  /** SH4: the objects redrawn, and the ms the last redraw took (the report) */
  const objectStats = { redraws: 0, lastMs: 0, worldRebuilds: 0 };
  const clearObjects = () => {
    for (const d of objDrawn.values()) for (const m of d.meshes) { scene.remove(m); m.geometry.dispose(); dropTwin(m); }
    objDrawn.clear();
  };
  /** draw each object in its own node whose drawn revision is not the run's (all of them after a world build) */
  const drawObjects = (ctx: SimContext): boolean => {
    const N = objectNodes;
    if (!N) return false;
    const recs = ctx.objects?.byId;
    for (const id of N.own) {
      const rec = recs?.get(id), rev = rec?.revision ?? 0, d = objDrawn.get(id);
      if (d && d.rev === rev) continue;
      const t0 = performance.now();
      if (d) for (const m of d.meshes) { scene.remove(m); m.geometry.dispose(); dropTwin(m); }
      const skins = rec && rec.revision > 0 ? rec.geo?.skins ?? [] : N.skins(id), meshes: Mesh[] = [];
      if (skins.length) N.addChunks(N.build(skins), meshes);
      objDrawn.set(id, { rev, meshes });
      objectStats.redraws++; objectStats.lastMs = performance.now() - t0;
    }
    // a changed object not drawn in its own node yet: the world is built again without it (once per object a run)
    if (recs) for (const rec of recs.values()) if (rec.revision > 0 && !N.own.has(rec.id)) return true;
    return false;
  };
  /** EA2b: the placed props' cost (null when the map has none), and the build the async load belongs to */
  let envProps: PropStats | null = null, worldSerial = 0;
  /** SM-D: the current world's placed props, which arrive after the world (buildProps is async); `prepare` waits for them */
  let propsReady: Promise<void> = Promise.resolve();
  /** EA2c: the planting rules' placements of the current world (the report counts them by rule) */
  let plants: Placed[] = [];
  /** the builders' triangle counts for the last world build (G1b; the report) */
  let builders: GeoSink | null = null, worldSource = '';
  const mats: NodeMaterial[] = [];
  /** the signal sheet's flat ground (?sigbg=), read at each world build */
  let bg: [number, number, number] | null = null;
  /** the frame's pipeline for a style, with the display choice's anti-aliasing (task TW2) */
  const aaNow = () => aaFor(disp.aa, B.actual === 'WebGPU');
  const makePipeline = (S: ResolvedStyle): Pipeline => buildPipeline(R, scene, signals, camera, S, G, { at: fogAt, colour: uFog } satisfies FogCurve, true, SIL, bg, aaNow(), PS);
  /** draw at a render scale: the canvas's pixel ratio is the device's times the scale (task TW2; D54 item 3) */
  const drawAt = (scale: number) => {
    drawScale = scale;
    const next = pixelRatioOf(window.devicePixelRatio || 1, scale);
    if (Math.abs(next - pr) < 1e-4 && R.getPixelRatio() === next) return;
    pr = next; PS.uPx.value = pr;
    R.setPixelRatio(pr);
    // (before the page's first resize the size is not known yet: `resize` sizes the canvas at this ratio)
    if (sized) R.setSize(w0, h0, true);
  };
  const setWorld = (ctx: SimContext) => {
    const t0 = performance.now();
    for (const m of worldMeshes) { scene.remove(m); m.geometry.dispose(); }
    twins.length = 0;
    chunkInfo.clear(); altCache.clear(); tacIndex = null; tacOn = false;
    for (const m of mats) m.dispose();
    for (const t of envTex) t.dispose();
    envTex = [];
    worldMeshes = []; mats.length = 0;
    pipeline?.pipe.dispose();
    const w = host.world(ctx);
    tacModel = w.model;
    const stagings = w.model.markers.filter((m) => m.kind === 'staging').map((m) => [m.position[0], m.position[2]] as [number, number]);
    style = resolve(profile, w.artKey, { overlay: dev, stagings });
    const S = style;
    // EA2b: the environment base (docs/RENDER3D.md "Environment art (EA2b)"): only with ?envart=1, or on the art bench
    const E: EnvArtLayer | null = envArtOf(P0, ctx.rules.world.map, w.artKey);
    fogScale = E?.atmosphere.fogScale ?? 1;
    cardLight = E?.light ?? ENV_LIGHTS.today;
    // EA2b-R: the ground field's textures, made once the world is built (below); every role reads them
    let fieldTex: EnvFieldTextures | null = null;
    const envFor = (role: string): EnvMaterial | undefined => (E ? {
      terms: E.terms,
      ...(role === 'ground' ? { blend: [S.roles.ground.base, S.roles.path.base, E.terms.mossColour, S.roles.soil.base] as EnvMaterial['blend'] } : {}),
      ...(fieldTex ? { field: fieldTex, ground: role === 'ground', noise: noiseTexture() } : {}),
    } : undefined);
    // G1b: a generated map is drawn through its presentation record (the builders' skins, dressing, tall grass and the
    // station plates), front faces only (F148); an adapter map as its chunks, both sides, until X1b
    const P = w.presentation, gen = !!P;
    // EA2c: the pieces an environment family draws in place of their builder (their chunk triangles still go: the skins
    // list stays whole for `unskinned`)
    const pieceArt = E?.plants ? ENV_PIECE_FAMILY[ctx.rules.world.map] : undefined;
    // EA2c: a map whose vegetation the planting rules draw drops the generator's dressing and backdrop (the plain tufts and
    // the blocky backdrop trees), so the two do not stand on each other
    const plantsReplace = !!E?.plants && !!ENV_PLANTING[ctx.rules.world.map];
    // SH4: the shape objects drawn in their own node (objectNodes): interactive ones, and any changed this run
    const ownNode = new Set<string>([...(w.model.objects ?? []).filter((o) => o.category === 'interactive').map((o) => o.id), ...(ctx.objects?.list ?? []).filter((o) => o.category === 'interactive').map((o) => o.id)]);
    const drawnPresentation = (Q: NonNullable<typeof P>): NonNullable<typeof P> => ({
      ...Q,
      skins: Q.skins.filter((k) => !(pieceArt && k.archetype && pieceArt[k.archetype]) && !(k.kind === 'part' && k.piece && ownNode.has(k.piece))),
      ...(plantsReplace ? { dressing: { ...Q.dressing, instances: [], backdrop: [] } } : {}),
    });
    worldSource = w.model.meta.source;
    builders = new GeoSink();
    const GS = builders;
    built = buildWorld(w.model, {
      normalMode: (r) => S.roles[r].normal, creaseAngle: S.creaseAngle, lamps: P0.get('lamps') === '0' ? [] : w.lamps,
      ...(E ? { env: { terms: E.terms, paths: E.paths } } : {}),
      ...(P ? { skins: P.skins, parts: (f: TopField) => presentationParts(w.model, drawnPresentation(P), S.shape, f, GS, S.topTreatment) } : {}),
    });
    if (built.envField) { fieldTex = fieldTextures(built.envField); envTex.push(fieldTex.tex as DataTexture, fieldTex.height as DataTexture); }
    const byRole = new Map<string, NodeMaterial>();
    const normalsNeeded = S.passes.some((id) => PASS_NEEDS[id].normals);
    // EA2e: with the look of water on, the water's chunks give way to its own surfaces (other liquids draw as before)
    const WL = envWaterOf(P0, !!E);
    // the chunks as meshes (the world's, and SH4's shape objects drawn in their own node: objectNodes below)
    const addChunks = (chunks: WorldBuild['chunks'], out: Mesh[]) => { for (const c of chunks) {
      if (WL && c.kind === 'liquid' && (c.liquid ?? 'water') === 'water') continue;
      const g = new BufferGeometry();
      g.setAttribute('position', new BufferAttribute(c.positions, 3));
      g.setAttribute('normal', new BufferAttribute(c.normals, 3));
      g.setAttribute('aSky', new BufferAttribute(c.sky, 1));
      g.setAttribute('aLamp', new BufferAttribute(c.lamp, 3));
      g.setAttribute('aFacet', new BufferAttribute(c.facet, 1));
      g.setAttribute('aDepth', new BufferAttribute(c.depth, 1));
      if (c.ao) g.setAttribute('aAO', new BufferAttribute(c.ao, 1));
      if (c.blend) g.setAttribute('aBlend', new BufferAttribute(c.blend, 4));
      g.setIndex(new BufferAttribute(c.indices, 1));
      g.computeBoundingSphere();
      const id = c.kind === 'liquid' ? `liquid:${c.liquid}` : `${c.role!}|${c.variant}|${c.layer === 'dressing' ? 'd' : ''}`;
      let mat = byRole.get(id);
      if (!mat) {
        if (c.kind === 'liquid') {
          const L = S.liquids[c.liquid!] ?? S.liquids.water;
          mat = liquidMaterial(hexToRgb(L.colour), L.emissive, S.liquid.opacity, S.liquid.ramp, W, L.shallow ? { colour: hexToRgb(L.shallow.colour), depth: L.shallow.depth } : undefined);
        } else {
          const R0 = S.roles[c.role!], R = c.variant === 'base' ? R0 : { ...R0, base: variantColour(R0.base, c.variant) };
          // props and dressing fade between the lens and the Pokémon (F97, D16): the solid part here, the fading part on
          // each mesh's twin (task TW2, below)
          const lens = LENS_PASSES.has(c.role!) || c.layer === 'dressing' ? LD : undefined;
          mat = worldMaterial(R, S.paint, W, normalsNeeded, lens, gen, envFor(c.role!));
          if (lens) { const fm = worldMaterial(R, S.paint, W, normalsNeeded, lens, gen, envFor(c.role!), 'fade'); fadeOf.set(mat, fm); mats.push(fm); }
          // strokes lie on their face's plane: drawn over it by a depth offset, never lifted off it (G1b); so do
          // decals (G1c: a moss cap, worn ground, a foam line), under any stroke on the same face
          if (c.variant === 'stroke') { mat.polygonOffset = true; mat.polygonOffsetFactor = -1; mat.polygonOffsetUnits = -4; }
          if (c.variant === 'decal') { mat.polygonOffset = true; mat.polygonOffsetFactor = -1; mat.polygonOffsetUnits = -2; }
        }
        byRole.set(id, mat); mats.push(mat);
      }
      const mesh = new Mesh(g, mat);
      // task TW3: what the experiment camera's fade needs to build this mesh's materials, should the flag turn on
      if (c.kind !== 'liquid') {
        const role = c.role!, R1 = S.roles[role], Rv = c.variant === 'base' ? R1 : { ...R1, base: variantColour(R1.base, c.variant) };
        chunkInfo.set(mesh, { role, dressing: c.layer === 'dressing', lensRole: LENS_PASSES.has(role) || c.layer === 'dressing', key: id, base: mat,
          make: (part, tac) => worldMaterial(Rv, S.paint, W, normalsNeeded, LD, gen, envFor(role), part, tac) });
      }
      // the world casts shadows; dressing and cues only receive them; the backdrop neither (Q17.8). G1c: a part marked
      // `cast` (a tree's canopy in the concept language) casts too, unless ?canopyshadow=0; a decal casts nothing
      mesh.castShadow = !SD.noCast.has('world') && c.kind !== 'liquid' && c.variant !== 'decal' && (c.layer === 'world' || (!!c.cast && canopyShadows)); mesh.receiveShadow = !SD.noRecv.has('world') && c.layer !== 'backdrop';
      scene.add(mesh); out.push(mesh);
      if (c.variant === 'stroke' || c.variant === 'decal') { const fm = fadeOf.get(mat); if (fm) { fm.polygonOffset = mat.polygonOffset; fm.polygonOffsetFactor = mat.polygonOffsetFactor; fm.polygonOffsetUnits = mat.polygonOffsetUnits; } }
      const tw = twinOf(mesh);
      if (tw) out.push(tw);
    } };
    addChunks(built.chunks, worldMeshes);
    // SH4: every shape object that may change (interactive, or changed already this run) in its own node, left out of
    // the world's parts above (its chunk triangles too: the skins list stays whole for `unskinned`)
    clearObjects();
    if (P) objectNodes = { addChunks, skins: (id) => P.skins.filter((k) => k.kind === 'part' && k.piece === id), build: (skins) => buildWorld(w.model, {
      normalMode: (r) => S.roles[r].normal, creaseAngle: S.creaseAngle, partsOnly: true, skins: [], parts: (f: TopField) => skinParts(w.model, skins, S.shape, f, S.topTreatment),
    }).chunks, own: ownNode };
    drawObjects(ctx);
    waterStats = WL ? addWater(w.model, WL, worldMeshes, mats, envTex) : null;
    CU.light.set(...S.actor);
    // EA2b: the map's placed assets, fetched after the world draws (a map with none fetches nothing)
    envProps = null; propsReady = Promise.resolve();
    const mapId = ctx.rules.world.map, serial = ++worldSerial, places: PropPlacement[] = E ? (ENV_PROPS[mapId] ?? []).filter((q) => E.plants || !VEG_FAMILIES[q.family]) : [];
    // EA2c: the pieces drawn by a family (fitted to their proxy), then the planting rules (where two things meet)
    if (E && P && pieceArt) {
      for (const k of P.skins) {
        const family = k.archetype ? pieceArt[k.archetype] : undefined;
        if (!family || !k.piece) continue;
        const h = pieceHash(k.piece), n = VEG_FAMILIES[family]?.seeds.length ?? 1;
        places.push({ family, variant: Math.floor(h * n) % n, at: [(k.min[0] + k.max[0]) / 2, (k.min[2] + k.max[2]) / 2], y: k.min[1], yaw: (k.turn ?? 0) * Math.PI / 2 + h * 6.283185307179586, scale: 1 });
      }
    }
    const planting = E?.plants ? ENV_PLANTING[mapId] : undefined;
    if (E && planting && built.envField && w.limits) {
      plants = placeVegetation({ model: w.model, field: built.envField, planting, limit: w.limits.dressing, keepOut: w.limits.keepOut });
      places.push(...plants);
    } else plants = [];
    // GT: `envskip` leaves families out (a dev parameter for attributing the frame's cost)
    if (E?.skip.size) { plants = plants.filter((q) => !E.skip.has(q.family)); for (let i = places.length - 1; i >= 0; i--) if (E.skip.has(places[i].family)) places.splice(i, 1); }
    if (E && places.length) {
      const pm = worldMaterial(S.roles.cover, S.paint, W, normalsNeeded, LD, true, envFor('cover')); mats.push(pm);
      { const fm = worldMaterial(S.roles.cover, S.paint, W, normalsNeeded, LD, true, envFor('cover'), 'fade'); fadeOf.set(pm, fm); mats.push(fm); }
      // EA2c: a plant part's material by its colour slot (src/rules/envart.ts ENV_SLOTS): its role's shading, its own
      // colour, the painted shade and the leaf wrap; no strata (a plant is not a layered face); both sides
      const slotMats = new Map<string, NodeMaterial>(), roles = S.roles as Record<string, RoleMaterial>;
      const vegPaint = { ...S.paint, strata: 0 };
      const material = (family: string, slot: string): NodeMaterial => {
        const st = ENV_SLOTS[slot];
        if (family === 'bench-marker' || !st) return pm;
        let m = slotMats.get(slot);
        if (!m) {
          const role = roles[st.role] ?? S.roles.foliage, env = envFor(st.role)!;
          const vegEnv: EnvMaterial = { terms: env.terms, ...(st.field && env.field ? { field: env.field, noise: env.noise, ground: false } : {}), veg: { shade: st.shade, wrap: st.wrap } };
          m = worldMaterial({ ...role, base: st.colour ?? role.base }, vegPaint, W, normalsNeeded, LD, false, vegEnv);
          slotMats.set(slot, m); mats.push(m);
          const fm = worldMaterial({ ...role, base: st.colour ?? role.base }, vegPaint, W, normalsNeeded, LD, false, vegEnv, 'fade'); fadeOf.set(m, fm); mats.push(fm);
        }
        return m;
      };
      propsReady = buildProps(places, built.field, material, {
        casts: (family) => !SD.noCast.has(shadowClassOf(family)) && VEG_FAMILIES[family]?.castShadow !== false,
        receives: (family) => !SD.noRecv.has(shadowClassOf(family)),
        ...(VB.matrices === 'attribute' ? { uniformLimit: uniformLimit() } : {}),
      }).then((r) => {
        if (serial !== worldSerial) return;
        for (const m of r.meshes) { scene.add(m); worldMeshes.push(m); const tw = twinOf(m); if (tw) worldMeshes.push(tw); }
        envProps = r.stats;
      }).catch((e) => console.warn('[three] environment props:', e instanceof Error ? e.message : e));
    }
    const lampList = P0.get('lamps') === '0' ? [] : w.lamps;
    actorLamps = lampList.length ? new ActorLamps(built.field, lampList) : null;
    hour = hourFromParam(P0.get('tod'), E?.atmosphere.hour ?? S.time.hour);
    mapTime = E?.light.override ? { ...S.time, light: E.light.override } : S.time;
    apply(lightAt(mapTime, hour));
    bg = /^[0-9a-f]{6}$/i.test(P0.get('sigbg') ?? '') ? hexToRgb('#' + P0.get('sigbg')) : null;
    pipeline = makePipeline(S);
    map = ctx.world;
    T.world = performance.now() - t0;
    if (S.log.length) console.info('[three] style clamps:', S.log.join('; '));
  };

  // ---- creatures (S2's port) ----------------------------------------------------------------------------------
  /** a lit card reads the sun's shadow, and casts its silhouette when the treatment says so (EA2a) */
  const litFlags = (b: CardBatch) => { notWorld.add(b.mesh); b.mesh.receiveShadow = !SD.noRecv.has('cards'); b.mesh.castShadow = AL.cast && !SD.noCast.has('cards'); if (b.fadeMesh) b.fadeMesh.receiveShadow = b.mesh.receiveShadow; };
  const arts = new Map<string, CreatureArt>();
  const sheets = new Map<string, Sheet>();
  const sheetOf = (id: string): Sheet | undefined => {
    let s = sheets.get(id);
    if (s) return s;
    const art = arts.get(id), info = host.sheet(id);
    if (!art || !info) return undefined;
    const tex = new CanvasTexture(art.atlas);
    tex.magFilter = tex.minFilter = NearestFilter; tex.generateMipmaps = false; tex.flipY = false; tex.colorSpace = SRGBColorSpace;
    const mat = litCreatureMaterial(CU, CL, tex, 'solid', CR), fadeMat = litCreatureMaterial(CU, CL, tex, 'fade', CR);
    // the player's species may also walk as enemies: one batch per atlas, room for the crowd; its fading cards drawn by
    // the batch's twin (task TW2)
    const batch = new CardBatch(256, mat, fadeMat);
    litFlags(batch);
    scene.add(batch.mesh, batch.fadeMesh!);
    s = { art, tex, batch, info };
    sheets.set(id, s);
    return s;
  };
  let xray: { id: string; batch: CardBatch } | null = null;
  const xrayOf = (s: Sheet, id: string) => {
    if (xray?.id === id) return xray.batch;
    if (xray) { signals.remove(xray.batch.mesh); xray.batch.geo.dispose(); }
    const m = creatureMaterial(CU, s.tex, true, true, CR);
    const b = new CardBatch(1, m);
    b.mesh.renderOrder = -1;
    signals.add(b.mesh);
    xray = { id, batch: b };
    return b;
  };
  const v20 = new Float32Array(20);
  const push = (s: Sheet, out: CardBatch, yaw: number, x: number, y: number, z: number, scale: number, facing: number, state: AnimState, t: number, flash: number, dis: number) => {
    const clip = s.art.clips[state] ?? s.art.clips.idle;
    const row = clip.frames[dirIndex(facing - (yaw - Math.PI))] ?? clip.frames[0];
    const fr = row[Math.min(frameAt(clip, t), row.length - 1)];
    const tw = s.art.atlas.width, th = s.art.atlas.height;
    v20.set([x, y, z, scale * s.info.scale, fr.w, fr.h, fr.ax, fr.ay, fr.x / tw, fr.y / th, (fr.x + fr.w) / tw, (fr.y + fr.h) / th, flash, dis, 0, 0, 1, 1, 1, 0]);
    out.push(v20);
  };
  let drawn = 0;
  const fillCreatures = (ctx: SimContext, alpha: number, cam: ThreeCamera) => {
    for (const s of sheets.values()) s.batch.n = 0;
    const E = ctx.enemies, yaw = cam.yaw;
    drawn = 0;
    for (let i = 0; i < E.hi; i++) {
      if (!E.alive[i]) continue;
      const sp = ctx.speciesIndex[E.species[i]], s = sheetOf(sp.id);
      if (!s) continue;
      const x = E.px[i] + (E.x[i] - E.px[i]) * alpha, y = E.py[i] + (E.y[i] - E.py[i]) * alpha, z = E.pz[i] + (E.z[i] - E.pz[i]) * alpha;
      const hurt = E.flash[i] > 0;
      push(s, s.batch, yaw, x, y, z, E.size[i] * (sp.scale ?? 1), E.facing[i], hurt ? 'hurt' : 'walk', hurt ? 0.12 - E.flash[i] : E.animT[i] * s.info.walkRate, hurt ? 0.85 : 0, E.spawnT[i] < 0.25 ? (1 - E.spawnT[i] / 0.25) * 0.9 : 0);
      drawn++;
    }
    const P = ctx.player, ps = sheetOf(P.species.id);
    if (ps) {
      // the own Pokémon where the page draws it (ThreeCamera.feet: render/drawnfeet.ts), its stair offset on it
      const px = cam.feet[0], py = cam.feet[1] + cam.spriteStep, pz = cam.feet[2];
      const state: AnimState = P.moving || !P.grounded ? 'walk' : 'idle';
      const t = state === 'walk' ? P.animT * ps.info.walkRate : ctx.time;
      push(ps, ps.batch, yaw, px, py, pz, 1, P.facing, state, t, 0, 0);
      const xb = xrayOf(ps, P.species.id);
      xb.n = 0;
      push(ps, xb, yaw, px, py, pz, 1, P.facing, state, t, 0, 0);
      xb.commit();
      drawn++;
    }
    for (const s of sheets.values()) s.batch.commit();
  };

  // ---- the page's effects (I2b, F106: render/three/effects.ts) ---------------------------------------------------
  const EU = new EffectUniforms();
  const decals = decalQuads(decalMaterial(), 4096), decalsTop = decalQuads(decalMaterial(), 256);
  decals.mesh.renderOrder = 1;
  { const m = decalsTop.mesh.material as NodeMaterial; m.depthTest = false; m.polygonOffset = false; }
  const glows = glowQuads(glowMaterial(EU), 4096), ribbons = ribbonQuads(ribbonMaterial(EU), 512);
  glows.mesh.renderOrder = 2; ribbons.mesh.renderOrder = 3;
  scene.add(decals.mesh, glows.mesh, ribbons.mesh); signals.add(decalsTop.mesh);
  // the signal language (I2c): every kind in one instanced draw, coloured by the player's team colours
  const SU = new SignalUniforms(), sigQ = new SignalQuads(signalMaterial(SU, EU, iconAtlas()));
  signals.add(sigQ.mesh);
  // EA2a: the contact darkening under the feet, and the decal list without the ovals the shadow map now draws
  const contact = AL.contact > 0 ? (() => { const c = contactMaterial(); c.uStrength.value = AL.contact; const q = contactQuads(c.material, 256); q.mesh.renderOrder = 1; scene.add(q.mesh); return q; })() : null;
  const contactBuf = { data: new Float32Array(64), count: 0 }, decalBuf = { data: new Float32Array(0), count: 0 };
  let fx: { q: Quads; smooth: Mesh | null; version: number; canvas: HTMLCanvasElement; smoothCanvas?: HTMLCanvasElement } | null = null;
  /** the effects' quads for the frame's atlases (a new material when an atlas changes). Task TW2: one instance list, two
   *  meshes on its geometry: the pixel sprites (the pixel atlas: the bodies, the hit impacts) and the smooth sprites
   *  (render/fxsmooth.ts: projectiles and particles), each discarding the other's instances */
  const fxFor = (f: ThreeFrame): Quads => {
    if (!fx || fx.version !== f.fxVersion || fx.canvas !== f.fxAtlas || fx.smoothCanvas !== f.fxSmooth) {
      if (fx) { scene.remove(fx.q.mesh); if (fx.smooth) scene.remove(fx.smooth); fx.q.geo.dispose(); }
      const q = fxQuads(fxMaterial(EU, atlasTexture(f.fxAtlas), 'pixel'), 4096);
      const smooth = f.fxSmooth ? new Mesh(q.geo, fxMaterial(EU, smoothAtlasTexture(f.fxSmooth), 'smooth')) : null;
      if (smooth) { smooth.frustumCulled = false; smooth.visible = false; smooth.renderOrder = 2; }
      fx = { q, smooth, version: f.fxVersion, canvas: f.fxAtlas, smoothCanvas: f.fxSmooth };
      scene.add(q.mesh); if (smooth) scene.add(smooth);
    }
    return fx.q;
  };
  const fillEffects = (f: ThreeFrame, px: number, pz: number) => {
    const fxq = fxFor(f);
    // VS: the oval stands in beyond the shadow map's reach, about the player (the box) or the eye (the cascades)
    const [rx, rz] = REACH.from === 'eye' ? [camera.position.x, camera.position.z] : [px, pz];
    decals.fill(blobsFiltered(AL, shadows, rx, rz, f.decals, decalBuf, REACH.reach));
    if (contact) contact.fill(contactList(AL, shadows, rx, rz, f.sprites.values(), contactBuf, REACH.reach));
    decalsTop.fill(f.decalsTop); fxq.fill(f.fx); glows.fill(f.glows); ribbons.fill(f.ribbons);
    if (fx?.smooth) fx.smooth.visible = fxq.mesh.visible;
    sigQ.fill(f.signals);
  };
  /** the signals' look this frame: the team colours and the pulse (Settings), the look block, the clock, the lens yaw */
  const styleSignals = (f: ThreeFrame, time: number, yaw: number) => {
    const st = f.signalStyle;
    SU.set(st.look, st.palettes, st.pulse, time, yaw);
    // task TW2: the signals' pixel minimums are CSS pixels (scaled by the pixel ratio, so a keyline keeps its width on
    // screen); the silhouette's fill colour and opacity are testing values (rules/picture.ts; '' = the own team colour)
    SU.uKeyPx.value = st.look.keyPx * pr; SU.uStrokePx.value = st.look.strokePx * pr;
    const sc = PIC.silhouette.colour, hex = /^#[0-9a-f]{6}$/i.test(sc) ? hexToRgb(sc) : null;
    SIL.own.set(...(hex ?? st.palettes.own.main)); SIL.light.set(...st.look.keyLight); SIL.dark.set(...st.look.keyDark);
    SIL.uOpacity.value = Math.min(1, Math.max(0, PIC.silhouette.opacity));
  };
  const lampAt = (x: number, z: number, out: Float32Array, o: number) => actorLamps?.at(x, z, out, o);
  /** the creature cards from the page's lists: enemies, the fainting, the player (its fades and stair offset in) */
  const fillFromFrame = (f: ThreeFrame, cam: ThreeCamera) => {
    for (const s of sheets.values()) s.batch.n = 0;
    drawn = 0;
    for (const [id, l] of f.sprites) {
      let s = sheetOf(id);
      if (!s) continue;
      if (l.count > s.batch.cap) s = growSheet(id, s, l.count);
      s.batch.fill(l.data, l.count, l.pull, l.body, cam.zone ? l.own : undefined);
      s.batch.light(actorLamps ? lampAt : null);
      drawn += s.batch.n;
    }
    for (const s of sheets.values()) s.batch.commit();
    const xs = f.xray ? sheetOf(f.xray.id) : undefined;
    if (xray && (!f.xray || !xs)) { xray.batch.n = 0; xray.batch.commit(); }
    if (f.xray && xs) { const xb = xrayOf(xs, f.xray.id); xb.n = 0; xb.push(f.xray.data, f.xray.pull ?? 0, f.xray.body?.[0] ?? 0, f.xray.body?.[1] ?? 0); xb.commit(); }
  };
  const growSheet = (id: string, s: Sheet, n: number): Sheet => {
    let cap = s.batch.cap;
    while (cap < n) cap *= 2;
    scene.remove(s.batch.mesh); if (s.batch.fadeMesh) scene.remove(s.batch.fadeMesh); s.batch.geo.dispose();
    const batch = new CardBatch(cap, s.batch.mesh.material as MeshBasicNodeMaterial, s.batch.fadeMesh?.material as MeshBasicNodeMaterial | undefined);
    litFlags(batch);
    scene.add(batch.mesh); if (batch.fadeMesh) scene.add(batch.fadeMesh);
    const t = { ...s, batch };
    sheets.set(id, t);
    return t;
  };

  // ---- dev: the signal check and the budget benches -------------------------------------------------------------
  // the signal check (tools/three-signal.mjs): signal cards in the signal scene and world cards of the same colour in
  // the world scene, a pair 3 m ahead of the lens and a pair 100 m ahead (inside the fog), each sized to the same share
  // of the screen. Grading, fog and bloom change the world cards and must leave the signal cards alone
  const SIGNAL_LIN: [number, number, number] = [1, 0.1329, 0.0144]; // sRGB (255, 102, 31), a hostile orange
  const cards: { mesh: Mesh; dist: number; side: number }[] = [];
  if (P0.has('signalcheck')) {
    for (const [dist, side] of [[3, -1], [100, -1], [3, 1], [100, 1]] as const) {
      const m = new MeshBasicNodeMaterial(); m.colorNode = vec4(vec3(...SIGNAL_LIN), 1);
      const signal = cards.length < 2;
      if (signal) m.fog = false;
      const mesh = new Mesh(new PlaneGeometry(1, 1), m);
      mesh.scale.setScalar(dist * 0.12);
      (signal ? signals : scene).add(mesh);
      cards.push({ mesh, dist, side });
    }
  }
  /** each check card's centre on screen (CSS px), signal cards first: near, far */
  const probe = () => cards.map((c) => { const v = c.mesh.position.clone().project(camera); return [Math.round((v.x * 0.5 + 0.5) * w0), Math.round((-v.y * 0.5 + 0.5) * h0)]; });
  const bench = new Map((P0.get('bench3') ?? '').split(',').filter(Boolean).map((s) => { const [k, v] = s.split(':'); return [k, Number(v)] as const; }));
  const benchStats: Record<string, number> = {};
  let benchCards: { geo: InstancedBufferGeometry; uR: N; uU: N } | null = null;
  const addBench = (ctx: SimContext) => {
    const P = ctx.player, GOLD = Math.PI * (3 - Math.sqrt(5)), M = new Matrix4();
    if (bench.has('backdrop') && style) {
      // a backdrop: low-poly hulls (an 80-triangle icosphere) on a ring past the map bounds, no shadow casting (Q17.8)
      const n = bench.get('backdrop')!, g = new IcosahedronGeometry(1, 1), mesh = new InstancedMesh(g, worldMaterial(style.roles.rock, style.paint, W), n);
      const b = built!.field;
      const rx = (b.nx * b.cell) / 2 + 8, rz = (b.nz * b.cell) / 2 + 8, cx = b.x0 + (b.nx * b.cell) / 2, cz = b.z0 + (b.nz * b.cell) / 2;
      for (let k = 0; k < n; k++) { const a = k * GOLD, r = 1 + ((k * 0.618) % 1) * 0.6, s = 3 + ((k * 0.381) % 1) * 9; M.makeScale(s, s * 1.4, s).setPosition(cx + Math.cos(a) * rx * r, P.y - 2, cz + Math.sin(a) * rz * r); mesh.setMatrixAt(k, M); }
      mesh.geometry.setAttribute('aSky', new InstancedBufferAttribute(new Float32Array(n).fill(1), 1));
      g.setAttribute('aSky', new BufferAttribute(new Float32Array(g.attributes.position.count).fill(1), 1));
      g.setAttribute('aLamp', new BufferAttribute(new Float32Array(g.attributes.position.count * 3), 3));
      mesh.castShadow = false; mesh.receiveShadow = false; mesh.frustumCulled = false;
      scene.add(mesh); benchStats.backdropTris = n * 80;
    }
    if (bench.has('strokes') && style) {
      // painted accents as stroke geometry (Q23.6): thin raised quads on the ground around the player
      const n = bench.get('strokes')!, g = new BoxGeometry(0.5, 0.02, 0.05);
      g.setAttribute('aSky', new BufferAttribute(new Float32Array(g.attributes.position.count).fill(1), 1));
      g.setAttribute('aLamp', new BufferAttribute(new Float32Array(g.attributes.position.count * 3), 3));
      const mesh = new InstancedMesh(g, worldMaterial(style.roles.path, style.paint, W), n);
      for (let k = 0; k < n; k++) { const a = k * GOLD, r = 1 + 30 * Math.sqrt((k + 0.5) / n); M.makeRotationY(a * 3).setPosition(P.x + Math.cos(a) * r, P.y + 0.012, P.z + Math.sin(a) * r); mesh.setMatrixAt(k, M); }
      mesh.receiveShadow = true; mesh.frustumCulled = false;
      scene.add(mesh); benchStats.strokeTris = n * 12;
    }
    if (bench.has('cards')) {
      // particle cards (Q23 effect cards): additive glow sprites from shader maths, camera-facing, over the lens's view
      const n = bench.get('cards')!, geo = new InstancedBufferGeometry();
      geo.setAttribute('position', new BufferAttribute(new Float32Array([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0]), 3));
      geo.setAttribute('uv', new BufferAttribute(new Float32Array([0, 0, 1, 0, 1, 1, 0, 1]), 2));
      geo.setIndex(new BufferAttribute(new Uint16Array([0, 1, 2, 0, 2, 3]), 1));
      const ip = new Float32Array(n * 4);
      for (let k = 0; k < n; k++) { const a = k * GOLD, r = 2 + 10 * ((k * 0.618) % 1); ip.set([P.x + Math.cos(a) * r, P.y + 0.5 + ((k * 0.37) % 1) * 2.5, P.z + Math.sin(a) * r, 1.2], k * 4); }
      geo.setAttribute('iP', new InstancedBufferAttribute(ip, 4));
      geo.instanceCount = n;
      const uR: N = uniform(new Color(1, 0, 0)), uU: N = uniform(new Color(0, 1, 0));
      const m = new MeshBasicNodeMaterial();
      const iP: N = attribute('iP', 'vec4');
      m.positionNode = iP.xyz.add(vec3(uR).mul(positionGeometry.x.mul(iP.w))).add(vec3(uU).mul(positionGeometry.y.mul(iP.w)));
      const d: N = length(uv().sub(0.5)).mul(2);
      m.colorNode = vec4(vec3(1, 0.7, 0.35).mul(pow(clamp(float(1).sub(d), 0, 1), 2)), 1);
      m.transparent = true; m.depthWrite = false; m.blending = AdditiveBlending;
      const mesh = new Mesh(geo, m); mesh.frustumCulled = false; scene.add(mesh);
      benchCards = { geo, uR, uU }; benchStats.cards = n;
    }
  };

  // ---- dev: a slab between the lens and the Pokémon (?sigwall=wall|prop, the silhouette's frames, I2c) -------------
  let slab: Mesh | null = null, slabTwin: Mesh | null = null;
  const placeSlab = (cam: ThreeCamera) => {
    const kind = P0.get('sigwall');
    if (!kind || !style) return;
    if (!slab) {
      const g = new BoxGeometry(2.4, 1.6, 0.3);
      g.setAttribute('aSky', new BufferAttribute(new Float32Array(g.attributes.position.count).fill(1), 1));
      g.setAttribute('aLamp', new BufferAttribute(new Float32Array(g.attributes.position.count * 3), 3));
      g.setAttribute('aFacet', new BufferAttribute(new Float32Array(g.attributes.position.count), 1));
      g.setAttribute('aDepth', new BufferAttribute(new Float32Array(g.attributes.position.count), 1));
      const prop = kind === 'prop';
      const normals = style.passes.some((id) => PASS_NEEDS[id].normals);
      const m = worldMaterial(style.roles[prop ? 'cover' : 'cliff'], style.paint, W, false, prop ? LD : undefined);
      slab = new Mesh(g, m); scene.add(slab);
      // a fading prop's twin (task TW2): it moves with the slab, so it is shown every frame, not culled by `showTwins`
      if (prop) { slabTwin = new Mesh(g, worldMaterial(style.roles.cover, style.paint, W, normals, LD, false, undefined, 'fade')); scene.add(slabTwin); }
    }
    // a wall stands 0.8 m in front of the Pokémon, a prop 1.2 m from the lens (where the near-lens dissolve works)
    const s = cam.subject, e = cam.eye, dx = e[0] - s[0], dz = e[2] - s[2], L = Math.hypot(dx, dz) || 1;
    const d = P0.get('sigwall') === 'prop' ? L - 1.2 : 0.8;
    slab.position.set(s[0] + (dx / L) * d, cam.feet[1] + 0.8, s[2] + (dz / L) * d);
    slab.rotation.set(0, Math.atan2(dx, dz), 0);
    if (slabTwin) { slabTwin.position.copy(slab.position); slabTwin.rotation.copy(slab.rotation); }
  };

  // ---- the frame ------------------------------------------------------------------------------------------------
  const st = { iv: [] as number[], cpu: [] as number[], gpu: [] as number[], calls: 0, tris: 0, shN: [] as number[], shCalls: 0, shTris: 0 };
  // VS: the shadow pass per frame: how many times a shadow map renders, and its draw calls and triangles. Three's shadow
  // pass renders the scene with its shadow pass material as the scene's override, which tells its renders apart
  const sh = { n: 0, calls: 0, tris: 0, at: [] as number[] };
  // VS: per render call GPU times (?passes=1, WebGPU), keyed `r:<call index in the frame>`
  const passes = perf && P0.get('passes') === '1', passMs: Record<string, number[]> = {};
  if (perf) {
    const raw = R.render.bind(R);
    (R as N).render = (s: Scene, c: N) => {
      if (!(s.overrideMaterial as N)?.isShadowPassMaterial) return raw(s, c);
      const i = R.info.render as N, c0 = i.drawCalls, t0 = i.triangles;
      const r = raw(s, c);
      if (passes) sh.at.push(i.frameCalls);
      sh.n++; sh.calls += i.drawCalls - c0; sh.tris += i.triangles - t0;
      return r;
    };
  }
  let last = -1, w0 = 1, h0 = 1, benched = false, sized = false;
  const overlay = P0.has('perf') ? document.createElement('pre') : null;
  if (overlay) { overlay.style.cssText = 'position:fixed;right:8px;top:8px;margin:0;z-index:9;background:rgba(10,14,24,.84);color:#e8eefc;font:12px/1.4 ui-monospace,Menlo,monospace;padding:8px 10px;border-radius:6px;pointer-events:none'; document.body.appendChild(overlay); }
  let textT = 0;
  const report = (iv = st.iv, cpu = st.cpu, gpu = st.gpu): ThreeReport => ({
    backend: B.actual, pick: B.pick, profile, passes: pipeline?.built ?? [], normals: pipeline?.normals ?? false, signals: pipeline?.signals ?? false,
    res: `${host.canvas.width}x${host.canvas.height}`, shadows, hour, binding: style?.binding,
    // task TW2: the display as drawn: the pixel ratio, the render scale (dynamic resolution's when it is on), the
    // anti-aliasing, and the see-through twins shown this frame
    display: { pixelRatio: r2(pr), scale: r2(drawScale), aa: pipeline?.aa ?? aaNow(), aaChoice: disp.aa, dynamic: disp.dyn, twins: twins.length, twinsShown: twins.filter((t) => t.twin.visible).length },
    // task TW3: the experiment camera's fade: on, and the world meshes drawn with its materials now
    camx: { on: tacOn, meshes: [...chunkInfo].filter(([m, c]) => !!c.alt && m.material === c.alt).length },
    actorLight: AL,
    // VS: the sun's shadow and the vegetation's batching as drawn
    sunShadow: { filter: SS.filter, ...(SS.mode === 'csm' ? { mode: 'csm', ...SS.csm } : { mode: 'box', ...SS.box }) }, vegBatching: VB,
    frames: iv.length, frameMs: { p50: r2(q(iv, 0.5)), p95: r2(q(iv, 0.95)), p99: r2(q(iv, 0.99)), max: r2(q(iv, 1)) },
    cpuRenderMs: { p50: r2(q(cpu, 0.5)), p95: r2(q(cpu, 0.95)) }, gpuMs: gpu.length ? { p50: r2(q(gpu, 0.5)), p95: r2(q(gpu, 0.95)), p99: r2(q(gpu, 0.99)), max: r2(q(gpu, 1)), p25: r2(q(gpu, 0.25)), p75: r2(q(gpu, 0.75)), mean: r2(gpu.reduce((x, y) => x + y, 0) / gpu.length) } : null,
    // VS: the shadow pass (with ?perf=1): shadow map renders per frame (the most in any frame, and the mean), and the last
    // frame's shadow draw calls and triangles (inside `calls` and `triangles`, which count every pass)
    ...(passes ? { passMs: Object.fromEntries(Object.entries(passMs).map(([k, a]) => [k, r2(q(a, 0.5))])), shadowCallAt: [...new Set(sh.at)] } : {}),
    ...(perf ? { shadowPass: { rendersMax: st.shN.length ? Math.max(...st.shN) : 0, rendersMean: st.shN.length ? r2(st.shN.reduce((a, b) => a + b, 0) / st.shN.length) : 0, calls: st.shCalls, triangles: st.shTris } } : {}),
    // GT round 5: the GPU times' histogram (0.25 ms bins) to read the spread of one run, not only its percentiles
    gpuHist: gpu.length ? gpu.reduce<Record<string, number>>((h, t) => { const k = (Math.floor(t * 4) / 4).toFixed(2); h[k] = (h[k] ?? 0) + 1; return h; }, {}) : null,
    calls: st.calls, triangles: st.tris, creaturesDrawn: drawn, world: built?.stats ?? null, bench: benchStats,
    // G1b: the map's source and its presentation (generated maps): the builders' triangles, by layer, the shape block
    mesh: built && builders?.used.size ? {
      source: worldSource, front: true, builders: Object.fromEntries(builders.used), shape: style?.shape, language: style?.shape.language,
      casters: built.chunks.filter((c) => c.cast).reduce((n, c) => n + c.indices.length / 3, 0), materials: mats.length,
      layers: built.chunks.reduce<Record<string, number>>((a, c) => ({ ...a, [c.layer]: (a[c.layer] ?? 0) + c.indices.length / 3 }), {}),
      strokes: built.chunks.filter((c) => c.variant === 'stroke').reduce((n, c) => n + c.indices.length / 3, 0),
      muted: built.chunks.filter((c) => c.variant === 'muted').reduce((n, c) => n + c.indices.length / 3, 0),
    } : { source: worldSource, front: false },
    ...(envProps ? { envProps, envPlants: plants.reduce((a, q) => { a[q.rule] = (a[q.rule] ?? 0) + 1; return a; }, {} as Record<string, number>) } : {}),
    ...(waterStats ? { water: waterStats } : {}),
    boot: Object.fromEntries(Object.entries(T).map(([k, v]) => [k, Math.round(v)])),
    // SM-D: the last match preparation, and the pipelines three holds now (a count that moves in play is a first use)
    prepare: prepStats, pipelines: pipelineCount(),
    // SH4: shape objects drawn in their own node (redraws, the last one's ms, world rebuilds for a promoted object)
    objects: { ...objectStats, nodes: objDrawn.size },
  });

  // ---- preparing a match (task SM-D, docs/RENDER3D.md "Preparing the pipelines") --------------------------------
  /** the last preparation's cost: its time, and the pipelines it made (three's pipeline cache) */
  let prepStats: { ms: number; compileMs: number; warmMs: number; pipelines: number } | null = null;
  const pipelineCount = () => ((R as N)._pipelines?.caches?.size ?? 0) as number;
  /** build the run's world and compile every pipeline its frames can draw, before its first frame. Without it the first
   *  frame builds the world, and each mesh drawn from an instance list compiles at its first draw (it is hidden while
   *  its list is empty): one stall at the start of a match and one at each effect's first use (ROADMAP F186) */
  const prepareNow = async (ctx: SimContext, frame: ThreeFrame | null) => {
    const t0 = performance.now(), n0 = pipelineCount();
    if (ctx.world !== map) setWorld(ctx);
    await propsReady;
    // task TW3: with the experiment camera on, its materials join the scene now, so they compile with the rest
    applyTac(!!host.camx?.on);
    // the creature cards of every sheet whose art has arrived (the match's art), the own silhouette, the effects' atlas
    for (const id of arts.keys()) sheetOf(id);
    const own = sheetOf(ctx.player.species.id);
    if (own) xrayOf(own, ctx.player.species.id);
    if (frame) fxFor(frame);
    // every object visible and never culled while it compiles: a list's mesh is hidden while the list is empty, and the
    // frustum would leave out what the lens does not see now. An empty list also draws one instance in the frame below
    // (whatever its buffer holds; that frame is never shown): the GPU finishes a pipeline's state at its first real
    // draw, which a zero-instance draw skips (measured with a cold shader cache: 133 ms at the first glow, SM-D)
    const was: [{ visible: boolean; frustumCulled: boolean }, boolean, boolean][] = [];
    const empty: { instanceCount: number }[] = [];
    for (const root of [scene, signals]) root.traverse((o) => {
      was.push([o, o.visible, o.frustumCulled]); o.visible = true; o.frustumCulled = false;
      const g = (o as Mesh).geometry as unknown as { isInstancedBufferGeometry?: boolean; instanceCount: number } | undefined;
      if (g?.isInstancedBufferGeometry && g.instanceCount === 0) empty.push(g);
    });
    const t1 = performance.now();
    let t2 = t1;
    const draw = () => { (R as N)._nodes.nodeFrame.update(); worldDepth(); pipeline!.pipe.render(); };
    try {
      for (const p of pipeline!.scenePasses) await p.compileAsync(R);
      // one frame drawn with everything in: it compiles what the scene passes do not hold, the shadow map's materials
      // (every caster, also those outside the sun's shadow box now) and the pipeline's own quads (post passes, output)
      t2 = performance.now();
      for (const g of empty) g.instanceCount = 1;
      draw();
    } finally {
      for (const g of empty) g.instanceCount = 0;
      for (const [o, v, f] of was) { o.visible = v; o.frustumCulled = f; }
    }
    // then the frame as the scene stands (the last lens, the cards as last filled), in the same task, so only this one is
    // shown: the same world the title showed
    draw();
    const t3 = performance.now();
    prepStats = { ms: r2(t3 - t0), compileMs: r2(t2 - t1), warmMs: r2(t3 - t2), pipelines: pipelineCount() - n0 };
  };
  let preparing: Promise<void> = Promise.resolve();

  const view: ThreeView & { scene: Scene; camera: PerspectiveCamera; renderer: typeof R; lighting: () => LightUniforms | null; setHour: (h: number) => void; probe: () => number[][] } = {
    // VS: the lens's camera, for tools that project world points to the screen (tools/vssheet.ts)
    backend: B.actual, scene, camera, renderer: R, probe,
    lighting: () => applied,
    setHour: (h: number) => { if (style) { hour = h; apply(lightAt(mapTime ?? style.time, h)); } },
    addArt(id, art) { arts.set(id, art); },
    prepare(ctx, frame) {
      // one at a time: a match restarted while the last one prepares waits for it
      preparing = preparing.then(() => prepareNow(ctx, frame)).catch((e) => console.warn('[three] prepare:', e instanceof Error ? e.message : e));
      return preparing;
    },
    resize(w, h) {
      w0 = Math.max(1, Math.floor(w)); h0 = Math.max(1, Math.floor(h)); sized = true;
      pr = pixelRatioOf(window.devicePixelRatio || 1, drawScale); PS.uPx.value = pr; R.setPixelRatio(pr);
      R.setSize(w0, h0, true); camera.aspect = w0 / h0; camera.updateProjectionMatrix();
    },
    display(choice) {
      disp = displayChoice({ ...choice, ...devDisplay });
      if (pipeline && style && pipeline.aa !== aaNow()) { pipeline.pipe.dispose(); pipeline = makePipeline(style); }
      drawAt(disp.dyn > 0 ? Math.min(disp.scale, DR.scale) : disp.scale);
    },
    gap() { last = -1; },
    render(ctx, alpha, cam, _dt, frame) {
      const now = performance.now();
      if (last >= 0) {
        st.iv.push(now - last);
        // task TW2: dynamic resolution follows the frame interval (render/dynres.ts), within the player's render scale
        if (disp.dyn > 0) {
          const k = DR.frame(now - last, { target: disp.dyn, ceiling: disp.scale, floor: PIC.dynamic.floor, hold: PIC.dynamic.hold });
          if (Math.abs(k - drawScale) > 1e-3) drawAt(k);
        } else if (drawScale !== disp.scale) drawAt(disp.scale);
      }
      last = now;
      if (ctx.world !== map) setWorld(ctx);
      // SH4: an object whose revision moved is drawn again; a static one that changed rebuilds the world once
      else if (ctx.objects && drawObjects(ctx)) { objectStats.worldRebuilds++; setWorld(ctx); }
      if (!benched && bench.size) { addBench(ctx); benched = true; }
      camera.position.set(cam.eye[0], cam.eye[1], cam.eye[2]);
      camera.rotation.set(-cam.pitch, cam.yaw - Math.PI, 0);
      camera.fov = (cam.fov * 180) / Math.PI; camera.near = cam.near; camera.far = cam.far; camera.aspect = w0 / h0;
      camera.updateProjectionMatrix();
      // VS: the cascades' slices follow the lens's projection (CSMShadowNode reads it once, at its first build)
      if (csm?.camera) { const k = `${camera.fov}|${camera.aspect}|${camera.near}|${camera.far}`; if (k !== csmKey) { csmKey = k; csm.updateFrustums(); } }
      // the sun's box on the own Pokémon where the page draws it (ThreeCamera.feet)
      const px = cam.feet[0], py = cam.feet[1], pz = cam.feet[2];
      sun.target.position.set(px, py, pz); sun.position.set(px + sunDir[0] * 60, py + sunDir[1] * 60, pz + sunDir[2] * 60);
      CU.right.set(-Math.cos(cam.yaw), 0, Math.sin(cam.yaw)); CU.fwd.set(Math.sin(cam.yaw), 0, Math.cos(cam.yaw));
      CU.cam.set(cam.eye[0], cam.eye[1], cam.eye[2]); CU.uLean.value = cam.leanFrom;
      { const K = PIC.cardRule; CR.uOn.value = K.on ? 1 : 0; CR.uFeet.value = K.feet ? 1 : 0; CR.uTol.value = K.tolerance; CR.uBias.value = K.bias; CR.uEdgePx.value = K.edgePixels; CR.uSlope.value = K.slopePixels; CR.uSlopeMost.value = K.slopeMost; }
      LD.set(cam.eye, cam.feet, cam.subject, _dt, PIC.seeThrough);
      // task TW3: the experiment camera's fade (by gameplay class) and its concealment row
      applyTac(cam.tac === 1);
      LD.uConceal.value = cam.conceal ?? 1;
      showTwins();
      WU.time.value = ctx.time;
      placeSlab(cam);
      if (benchCards) {
        // camera right and up for the camera-facing cards
        camera.updateMatrixWorld();
        const e = camera.matrixWorld.elements;
        (benchCards.uR.value as Color).setRGB(e[0], e[1], e[2]); (benchCards.uU.value as Color).setRGB(e[4], e[5], e[6]);
      }
      if (cards.length) {
        // the cards straight ahead of the lens, either side of centre, facing it
        camera.updateMatrixWorld();
        const e = camera.matrixWorld.elements, fx = -e[8], fy = -e[9], fz = -e[10];
        for (const c of cards) {
          // near cards 0.1 rad either side of centre; far cards 0.3 rad out and 0.35 rad up, in open sky over any terrain
          const far = c.dist > 10, off = c.side * c.dist * (far ? 0.3 : 0.1), up = c.dist * (far ? 0.35 : 0.08);
          c.mesh.position.set(cam.eye[0] + fx * c.dist + e[0] * off, cam.eye[1] + fy * c.dist + e[1] * off + up, cam.eye[2] + fz * c.dist + e[2] * off);
          c.mesh.quaternion.copy(camera.quaternion);
        }
      }
      // the camera basis for the effects' camera-facing cards
      camera.updateMatrixWorld();
      { const e = camera.matrixWorld.elements; EU.right.set(e[0], e[1], e[2]); EU.up.set(e[4], e[5], e[6]); EU.cam.set(cam.eye[0], cam.eye[1], cam.eye[2]); }
      if (frame) { fillFromFrame(frame, cam); fillEffects(frame, px, pz); styleSignals(frame, ctx.time, cam.yaw); } else fillCreatures(ctx, alpha, cam);
      // task TW3: the own silhouette as the experiment camera's fallback (its strength eases in and out: render/rig3d.ts)
      if (cam.sil !== undefined) SIL.uOpacity.value = Math.min(1, Math.max(0, PIC.silhouette.opacity)) * Math.min(1, Math.max(0, cam.sil));
      // and with the soft circle the outline's dark edge eases with it, and both are clear round the crosshair
      { const Z = cam.zone; if (Z) CU.zone.set(Z[0], Z[1], Z[2], 0); SIL.uKey.value = Z ? Math.min(1, Math.max(0, cam.sil ?? 1)) : 1;
        if (Z) { SIL.zone.set(Z[0], Z[1], Z[2]); SIL.half.set(Math.tan(cam.fov / 2) * camera.aspect, Math.tan(cam.fov / 2)); } else SIL.zone.set(0, 1, 0); }
      const t0 = performance.now();
      // one node frame per drawn frame: PassNode renders once per frame id, and three advances the id only on its own
      // rAF tick, so capture mode (many frames in one task, pokewatch.advance) would redraw a stale scene pass
      (R as N)._nodes.nodeFrame.update();
      R.info.autoReset = false; R.info.reset();
      sh.n = sh.calls = sh.tris = 0; if (sh.at.length > 64) sh.at.length = 0;
      worldDepth();
      pipeline!.pipe.render();
      R.info.autoReset = true;
      if (perf) { st.shN.push(sh.n); st.shCalls = sh.calls; st.shTris = sh.tris; }
      const t1 = performance.now();
      if (B.timestamps) {
        const pr = R.resolveTimestampsAsync('render');
        // VS (?passes=1): each render call's GPU time, by its order in the frame (WebGPU keeps one per render context)
        if (passes) void Promise.resolve(pr).then(() => {
          const T = (R as N).backend?.timestampQueryPool?.render?.timestamps as Map<string, number> | undefined;
          if (!T) return;
          const f: Record<string, number> = {};
          for (const [uid, ms] of T) { const k = uid.split(':').slice(0, 2).join(':'); f[k] = (f[k] ?? 0) + ms; }
          for (const [k, ms] of Object.entries(f)) (passMs[k] ??= []).push(ms);
        });
      }
      const inf = R.info.render as unknown as { drawCalls: number; triangles: number; timestamp: number };
      st.calls = inf.drawCalls; st.tris = inf.triangles;
      st.cpu.push(t1 - t0);
      if (B.timestamps && inf.timestamp > 0) st.gpu.push(inf.timestamp);
      for (const k of ['iv', 'cpu', 'gpu', 'shN'] as const) if (st[k].length > 6000) st[k].splice(0, 3000);
      if (T.firstRender === undefined) T.firstRender = t1;
      if (overlay && (textT -= _dt) <= 0) {
        textT = 0.25;
        const n = Math.min(st.iv.length, 240), r = report(st.iv.slice(-n), st.cpu.slice(-n), st.gpu.slice(-n)) as N;
        overlay.textContent = `three ${r.backend}  ${r.profile}  passes ${r.passes.join('+') || 'none'}  ${r.res}\n` +
          `frame p50 ${r.frameMs.p50}  p95 ${r.frameMs.p95}  p99 ${r.frameMs.p99} ms\ncpu render p50 ${r.cpuRenderMs.p50}  p95 ${r.cpuRenderMs.p95} ms\n` +
          `gpu ${r.gpuMs ? `p50 ${r.gpuMs.p50}  p95 ${r.gpuMs.p95} ms` : 'n/a'}\ndraw calls ${r.calls}  triangles ${r.triangles}  actors ${r.creaturesDrawn}\nhour ${hour.toFixed(2)} (${r.binding})`;
      }
    },
    report: () => report(),
    collect: (seconds) => new Promise((res) => { st.iv.length = st.cpu.length = st.gpu.length = st.shN.length = 0; for (const k in passMs) delete passMs[k]; sh.at.length = 0; setTimeout(() => res(report()), seconds * 1000); }),
  };
  return view;
};

const hexToRgb = (h: string): [number, number, number] => [parseInt(h.slice(1, 3), 16) / 255, parseInt(h.slice(3, 5), 16) / 255, parseInt(h.slice(5, 7), 16) / 255];

/** EA2b-R: the ground field (render/world3d/envfield.ts) as two half-float textures, filtered linearly (WebGL 2 filters
 *  half floats without an extension), clamped at the edges: RGBA = path, water, foot, ao; R = the ground's height */
function fieldTextures(f: EnvField): EnvFieldTextures {
  const half = (a: Float32Array) => { const o = new Uint16Array(a.length); for (let i = 0; i < a.length; i++) o[i] = DataUtils.toHalfFloat(a[i]); return o; };
  const make = (data: Uint16Array, format: typeof RGBAFormat | typeof RedFormat) => {
    const t = new DataTexture(data, f.nx, f.nz, format, HalfFloatType);
    t.magFilter = LinearFilter; t.minFilter = LinearFilter; t.wrapS = ClampToEdgeWrapping; t.wrapT = ClampToEdgeWrapping;
    t.generateMipmaps = false; t.needsUpdate = true;
    return t;
  };
  return { tex: make(half(f.data), RGBAFormat), height: make(half(f.height), RedFormat), x0: f.x0, z0: f.z0, w: f.nx * f.cell, d: f.nz * f.cell };
}

/** EA2b-R: the material base's noise tile (render/world3d/envbake.ts noiseTile), made once for the page and shared by
 *  every world: repeating, mipmapped (no shimmer at a distance), data, not colour */
let NOISE: DataTexture | null = null;
function noiseTexture(): DataTexture {
  if (NOISE) return NOISE;
  const t = new DataTexture(noiseTile(), 256, 256, RGBAFormat, UnsignedByteType);
  t.wrapS = RepeatWrapping; t.wrapT = RepeatWrapping; t.magFilter = LinearFilter; t.minFilter = LinearMipmapLinearFilter;
  t.generateMipmaps = true; t.needsUpdate = true;
  return (NOISE = t);
}
