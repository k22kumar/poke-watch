// EA1 spike (never merged): the method samples for the environment art study (docs/ENVIRONMENT_ART.md).
// One page, three.js 0.187 WebGPURenderer + TSL (the game's renderer, both backends). Everything here is code-made
// except the Pokémon sprite (exempt, Q23.6) and the optional Blender-made .glb files (offline method).
// URL: samples.html?shot=<id>&backend=webgl|webgpu&res=WxH&perf=1&set=code|blender&sprite=<mode>&shadow=<m>&ao=0|1
//   shot: vignette | rock | root | canopy | ground | water
//   sprite: none | flat (today: unlit card + blob) | lit (scene light on the card) | cast (card casts a real shadow)
//           | rim | outline | pixel (the world drawn at 1/3 resolution, nearest upscale) | full (lit + cast + contact)
//   shadow: the sun's shadow box half-width in m (default 14; the game uses 40)
import {
  ACESFilmicToneMapping, BufferAttribute, BufferGeometry, CatmullRomCurve3, Color, DirectionalLight, DoubleSide, Group, IcosahedronGeometry,
  InstancedMesh, LightingModel, Matrix4, Mesh, MeshBasicNodeMaterial, NearestFilter, NodeMaterial, NoToneMapping, Object3D, PCFSoftShadowMap, PerspectiveCamera,
  PlaneGeometry, Quaternion, Raycaster, RenderPipeline, Scene, SRGBColorSpace, TextureLoader, TubeGeometry, Vector3, WebGPURenderer, type Texture,
} from 'three/webgpu';
import {
  Discard, Fn, abs, attribute, clamp, diffuseColor, dot, float, floor, fract, length, max, mix, normalView, normalWorld, pass, positionWorld, renderOutput,
  select, sin, smoothstep, texture, time, uniform, uv, vec2, vec3, vec4, fog, positionView,
} from 'three/tsl';
import { ConvexGeometry } from 'three/addons/geometries/ConvexGeometry.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

type N = any;
const Q = new URLSearchParams(location.search);
const shot = Q.get('shot') ?? 'vignette';
const set = Q.get('set') ?? 'code';
const spriteMode = Q.get('sprite') ?? 'full';
const useAO = Q.get('ao') !== '0';
const [W0, H0] = (Q.get('res') ?? '1280x720').split('x').map(Number);

// ---------- deterministic noise (no Math.random; the presentation would be seeded the same way) ----------
function rng(seed: number) { let s = seed >>> 0 || 1; return () => { s ^= s << 13; s >>>= 0; s ^= s >> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; }; }
const hash2 = (x: number, z: number) => { const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453; return s - Math.floor(s); };
function vnoise(x: number, z: number) {
  const xi = Math.floor(x), zi = Math.floor(z), xf = x - xi, zf = z - zi;
  const u = xf * xf * (3 - 2 * xf), v = zf * zf * (3 - 2 * zf);
  const a = hash2(xi, zi), b = hash2(xi + 1, zi), c = hash2(xi, zi + 1), d = hash2(xi + 1, zi + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
const fbm = (x: number, z: number) => vnoise(x, z) * 0.55 + vnoise(x * 2.1, z * 2.1) * 0.3 + vnoise(x * 4.3, z * 4.3) * 0.15;

// ---------- palette (STYLE_NOTES §1, linear-ish sRGB picks) ----------
const C = {
  stoneLit: '#e9b49c', stone: '#9f8090', stoneShadow: '#5f5a82',
  grass: '#9ebf2e', grassLit: '#bfd52c', grassDeep: '#5d8a28', dirt: '#e2a96c', dirtDeep: '#b97c55', moss: '#8fac2f',
  bark: '#a8714c', barkDeep: '#5a4231', leaf: '#93b324', leafLit: '#c3d72b', leafDeep: '#4a6f22',
  waterShallow: '#19c3c4', waterDeep: '#0a86b4', foam: '#e6eefc', fall: '#7cc8f0',
  skyLow: '#a4cffa', skyHigh: '#3993f7',
};
const col = (h: string) => new Color(h);
const lin = (h: string) => { const c = new Color(h); return vec3(c.r, c.g, c.b); }; // Color() stores linear in three r152+

// ---------- the painted material: warm key, cool ambient cube, AO, facet tone (the game's model + AO) ----------
const ambSky = uniform(new Color('#6f86c4')), ambGround = uniform(new Color('#4c5a3a')), ambSide = uniform(new Color('#6a6aa8'));
class Painted extends LightingModel {
  constructor(private bands: number) { super(); }
  direct({ lightDirection, lightColor, reflectedLight }: N) {
    let ndl: N = normalView.dot(lightDirection).clamp();
    if (this.bands > 0) ndl = floor(ndl.mul(this.bands).add(0.5)).div(this.bands);
    reflectedLight.directDiffuse.addAssign(ndl.mul(lightColor).mul(vec3(1.0, 0.93, 0.82)).mul(diffuseColor.rgb));
  }
  indirect(builder: N) {
    const { reflectedLight } = builder.context;
    const n: N = normalWorld;
    const up = n.y.max(0), dn = n.y.negate().max(0), side = float(1).sub(abs(n.y));
    const amb: N = vec3(ambSky).mul(up).add(vec3(ambGround).mul(dn)).add(vec3(ambSide).mul(side));
    const ao: N = useAO ? attribute('aAO', 'float') : float(1);
    reflectedLight.indirectDiffuse.addAssign(amb.mul(ao).mul(diffuseColor.rgb));
  }
}
class PaintedMat extends NodeMaterial {
  constructor(private bands = 0) { super(); this.lights = true; }
  setupLightingModel() { return new Painted(this.bands); }
}
/** vertex colour × optional moss on up faces (world-space noise edge) */
function paintedMat(opts: { moss?: number; bands?: number } = {}): NodeMaterial {
  const m = new PaintedMat(opts.bands ?? 0);
  let c: N = attribute('color', 'vec3');
  if (opts.moss) {
    const p: N = positionWorld;
    const nz: N = sin(p.x.mul(3.1).add(sin(p.z.mul(2.3)))).mul(0.5).add(sin(p.z.mul(5.7).add(p.x)).mul(0.25));
    const k: N = smoothstep(0.55 + 0.1, 0.8, normalWorld.y.add(nz.mul(0.18)));
    c = mix(c, lin(C.moss), k.mul(opts.moss));
  }
  m.colorNode = vec4(c, 1);
  return m;
}

// ---------- geometry helpers ----------
function flatten(g: BufferGeometry): BufferGeometry { const n = g.index ? g.toNonIndexed() : g; n.computeVertexNormals(); return n; }
/** per-face colour: a base mixed toward lit/shadow by the face's facing, plus a small per-facet tone (STYLE_NOTES §1.3) */
function faceColours(g: BufferGeometry, base: string, lit: string, deep: string, seed: number, tone = 0.05) {
  const pos = g.getAttribute('position'), nor = g.getAttribute('normal'), r = rng(seed);
  const cols = new Float32Array(pos.count * 3);
  const B = col(base), L = col(lit), D = col(deep), t = new Color();
  for (let i = 0; i < pos.count; i += 3) {
    const ny = (nor.getY(i) + nor.getY(i + 1) + nor.getY(i + 2)) / 3;
    t.copy(B);
    if (ny > 0.55) t.lerp(L, Math.min(1, (ny - 0.55) * 2.2) * 0.75); else if (ny < -0.2) t.lerp(D, 0.5);
    const f = 1 + (r() * 2 - 1) * tone;
    for (let k = 0; k < 3; k++) { cols[(i + k) * 3] = t.r * f; cols[(i + k) * 3 + 1] = t.g * f; cols[(i + k) * 3 + 2] = t.b * f; }
  }
  g.setAttribute('color', new BufferAttribute(cols, 3));
}

/** a rock from the rock sheet's rules (STYLE_NOTES §3): a jittered block, corners cut into bevels, a tilted top,
 *  inward-leaning sides; optional shoulder mass. Convex hull, flat faces */
function rockGeo(seed: number, w: number, h: number, d: number): BufferGeometry {
  const r = rng(seed), pts: Vector3[] = [];
  const tilt = (r() * 2 - 1) * 0.22, tiltZ = (r() * 2 - 1) * 0.15; // 5–15° top
  const lean = 0.08 + r() * 0.12;
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.PI / 4 + (r() - 0.5) * 0.5;
    const rx = Math.cos(a) * w * (0.45 + r() * 0.12), rz = Math.sin(a) * d * (0.45 + r() * 0.12);
    // the base corner, cut by two points (a vertical bevel)
    for (const s of [-0.12, 0.12]) {
      const b = a + s;
      pts.push(new Vector3(Math.cos(b) * w * 0.52, 0, Math.sin(b) * d * 0.52));
    }
    // the top corner pulled in (sides lean) and cut (a broad top bevel: two heights)
    const top = h * (1 + rx / w * tilt + rz / d * tiltZ);
    pts.push(new Vector3(rx * (1 - lean), top * (0.78 + r() * 0.06), rz * (1 - lean)));
    pts.push(new Vector3(rx * (1 - lean) * 0.72, top, rz * (1 - lean) * 0.72));
  }
  // a mid-height belt point per side breaks the planes
  for (let i = 0; i < 3; i++) { const a = r() * Math.PI * 2; pts.push(new Vector3(Math.cos(a) * w * 0.55, h * (0.35 + r() * 0.25), Math.sin(a) * d * 0.55)); }
  const g = flatten(new ConvexGeometry(pts));
  faceColours(g, C.stone, C.stoneLit, C.stoneShadow, seed);
  return g;
}

/** an arching root: a tube along a curve that leaves the ground, arches and dives, with a 7-sided faceted section,
 *  flared ends and a jittered radius */
function rootGeo(seed: number, from: Vector3, to: Vector3, height: number, radius: number): BufferGeometry {
  const r = rng(seed), mid = from.clone().lerp(to, 0.5);
  const side = new Vector3(-(to.z - from.z), 0, to.x - from.x).normalize().multiplyScalar((r() - 0.5) * 1.2);
  const curve = new CatmullRomCurve3([
    from.clone().add(new Vector3(0, -0.4, 0)), from.clone().lerp(mid, 0.35).add(new Vector3(0, height * 0.75, 0)).add(side),
    mid.clone().add(new Vector3(0, height, 0)).add(side.clone().multiplyScalar(0.5)), mid.clone().lerp(to, 0.6).add(new Vector3(0, height * 0.6, 0)), to.clone().add(new Vector3(0, -0.4, 0)),
  ]);
  const seg = 22, rad = 7;
  const g = new TubeGeometry(curve, seg, radius, rad, false);
  const pos = g.getAttribute('position');
  for (let i = 0; i <= seg; i++) {
    const t = i / seg, flare = 1 + 0.9 * Math.pow(Math.max(0, 1 - t * 4), 2) + 0.6 * Math.pow(Math.max(0, t * 4 - 3), 2);
    const c = curve.getPointAt(t);
    for (let j = 0; j <= rad; j++) {
      const k = i * (rad + 1) + j, v = new Vector3().fromBufferAttribute(pos, k).sub(c);
      v.multiplyScalar(flare * (0.9 + 0.2 * hash2(i * 3.1 + seed, j * 1.7)));
      v.y *= 0.8; // a flatter section reads as a root, not a pipe
      pos.setXYZ(k, c.x + v.x, c.y + v.y, c.z + v.z);
    }
  }
  const f = flatten(g);
  faceColours(f, C.bark, '#c98b5c', C.barkDeep, seed, 0.06);
  return f;
}

/** a canopy: 5–7 flattened, jittered icosahedron clusters (STYLE_NOTES §5: 2:1, upper clusters lighter) and a short
 *  thick trunk with a root flare */
function treeGroup(seed: number, scale: number, matLeaf: NodeMaterial, matBark: NodeMaterial): Group {
  const r = rng(seed), g = new Group(), H = 3.2 * scale;
  const trunk = new TubeGeometry(new CatmullRomCurve3([new Vector3(0, -0.3, 0), new Vector3(0.1 * scale, H * 0.5, 0), new Vector3(-0.1 * scale, H, 0.05)]), 6, 0.45 * scale, 8, false);
  const tp = trunk.getAttribute('position');
  for (let i = 0; i < tp.count; i++) { const y = tp.getY(i), k = 1 + 1.2 * Math.max(0, 1 - (y + 0.3) / (H * 0.35)) ** 2; tp.setX(i, tp.getX(i) * k); tp.setZ(i, tp.getZ(i) * k); }
  const tg = flatten(trunk); faceColours(tg, C.bark, '#c98b5c', C.barkDeep, seed + 1, 0.06);
  const tm = new Mesh(tg, matBark); tm.castShadow = tm.receiveShadow = true; g.add(tm);
  const n = 5 + Math.floor(r() * 3);
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + r() * 0.6, rr = i === 0 ? 0 : (1.1 + r() * 0.9) * scale;
    const ico = new IcosahedronGeometry(1, 1), p = ico.getAttribute('position');
    for (let k = 0; k < p.count; k++) { const s = 0.85 + 0.3 * hash2(p.getX(k) * 9 + seed + i, p.getZ(k) * 7 + p.getY(k) * 3); p.setXYZ(k, p.getX(k) * s, p.getY(k) * s, p.getZ(k) * s); }
    const cg = flatten(ico);
    const sx = (1.5 + r() * 0.6) * scale, sy = (0.75 + r() * 0.3) * scale;
    cg.scale(sx, sy, sx * (0.85 + r() * 0.3));
    const y = H + (i === 0 ? 0.9 * scale : (r() * 0.9 - 0.1) * scale);
    cg.translate(Math.cos(a) * rr, y, Math.sin(a) * rr);
    const lift = (y - H) / (1.5 * scale);
    faceColours(cg, C.leaf, C.leafLit, C.leafDeep, seed * 7 + i, 0.07);
    if (lift > 0.4) { const c = cg.getAttribute('color'); for (let k = 0; k < c.count; k++) c.setXYZ(k, c.getX(k) * 1.08, c.getY(k) * 1.08, c.getZ(k) * 1.02); }
    const m = new Mesh(cg, matLeaf); m.castShadow = m.receiveShadow = true; g.add(m);
  }
  return g;
}

// ---------- the ground: a height field with a path, a pool basin and painterly variation ----------
const POOL = { x: 3.2, z: -2.0, rx: 4.2, rz: 3.0, depth: 1.1, level: -0.18 };
const pathD = (x: number, z: number) => { // distance to a winding path along the scene's left
  const cx = -2.6 + Math.sin(z * 0.35) * 1.4; return Math.abs(x - cx);
};
function poolT(x: number, z: number) { return Math.hypot((x - POOL.x) / POOL.rx, (z - POOL.z) / POOL.rz); }
function groundH(x: number, z: number) {
  let h = (fbm(x * 0.12, z * 0.12) - 0.5) * 0.5 + Math.max(0, -z - 6) * 0.25; // rises toward the back
  const t = poolT(x, z);
  if (t < 1.25) h -= POOL.depth * smoothstepJS(1.25, 0.55, t);
  return h;
}
function smoothstepJS(a: number, b: number, x: number) { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); }

function groundMesh(): Mesh {
  const S = 34, n = 136;
  const g = new PlaneGeometry(S, S, n, n); g.rotateX(-Math.PI / 2);
  const pos = g.getAttribute('position');
  const wDirt = new Float32Array(pos.count), wMoss = new Float32Array(pos.count), wBank = new Float32Array(pos.count);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i);
    pos.setY(i, groundH(x, z));
    const e = (fbm(x * 0.9, z * 0.9) - 0.5) * 0.9; // the edge's breakup
    const pd = pathD(x, z) + e;
    wDirt[i] = 1 - smoothstepJS(0.75, 1.15, pd);
    wMoss[i] = smoothstepJS(0.7, 1.05, pd) * (1 - smoothstepJS(1.1, 1.7, pd));
    wBank[i] = smoothstepJS(1.35, 0.95, poolT(x, z) + e * 0.15);
  }
  g.setAttribute('aDirt', new BufferAttribute(wDirt, 1));
  g.setAttribute('aMoss', new BufferAttribute(wMoss, 1));
  g.setAttribute('aBank', new BufferAttribute(wBank, 1));
  g.computeVertexNormals();
  const m = new PaintedMat(0);
  const p: N = positionWorld;
  // painterly variation: two low-frequency value fields in world space (code-made, Q23.6), hue shifts toward yellow
  const n1: N = sin(p.x.mul(0.43).add(sin(p.z.mul(0.31)).mul(1.7))).mul(sin(p.z.mul(0.37).add(p.x.mul(0.11)))).mul(0.5).add(0.5);
  const n2: N = sin(p.x.mul(1.9).add(p.z.mul(1.3))).mul(sin(p.z.mul(2.3).sub(p.x.mul(0.7)))).mul(0.5).add(0.5);
  let grass: N = mix(lin(C.grassDeep), lin(C.grass), smoothstep(0.15, 0.85, n1));
  grass = mix(grass, lin(C.grassLit), smoothstep(0.6, 1.0, n2).mul(0.45));
  const dirt: N = mix(lin(C.dirtDeep), lin(C.dirt), smoothstep(0.2, 0.9, n2).mul(0.6).add(0.4));
  let c: N = mix(grass, lin(C.moss), attribute('aMoss', 'float').mul(0.55));
  c = mix(c, dirt, smoothstep(0.35, 0.65, attribute('aDirt', 'float')));
  c = mix(c, mix(lin(C.dirtDeep), lin(C.stone), 0.5), attribute('aBank', 'float').mul(0.85));
  if (Q.get('texel') === '1') {
    // texel-density matching: a value speckle on the sprite's own grid (1/16 m, TEXELS_PER_METRE), code-made
    const cell: N = floor(p.xz.mul(16));
    const h: N = fract(sin(cell.x.mul(12.9898).add(cell.y.mul(78.233))).mul(43758.5453));
    c = c.mul(float(0.94).add(h.mul(0.12)));
  }
  m.colorNode = vec4(c, 1);
  const mesh = new Mesh(g, m); mesh.receiveShadow = true; mesh.castShadow = true;
  return mesh;
}

// ---------- water: depth colour, shore and rock foam, bed glimpses; a falling sheet with streaks; solid splash ----------
function waterMesh(rocks: { x: number; z: number; r: number }[]): Mesh {
  const g = new PlaneGeometry(POOL.rx * 2.8, POOL.rz * 2.8, 120, 90); g.rotateX(-Math.PI / 2); g.translate(POOL.x, POOL.level, POOL.z);
  const pos = g.getAttribute('position'), dep = new Float32Array(pos.count), ring = new Float32Array(pos.count);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i);
    dep[i] = POOL.level - groundH(x, z);
    let d = 9; for (const k of rocks) d = Math.min(d, Math.hypot(x - k.x, z - k.z) - k.r);
    ring[i] = d;
  }
  g.setAttribute('aDepth', new BufferAttribute(dep, 1)); g.setAttribute('aRing', new BufferAttribute(ring, 1));
  const m = new MeshBasicNodeMaterial();
  const depth: N = attribute('aDepth', 'float'), rd: N = attribute('aRing', 'float'), p: N = positionWorld;
  m.colorNode = Fn(() => {
    Discard(depth.lessThan(-0.02));
    const wob: N = sin(p.x.mul(3.0).add(time.mul(0.9))).mul(sin(p.z.mul(2.6).sub(time.mul(0.7)))).mul(0.02);
    let c: N = mix(lin(C.waterShallow), lin(C.waterDeep), smoothstep(0.05, 0.9, depth));
    // the bed as large flat stones seen through the water (a cell pattern: lighter cells, dark seams)
    const q: N = p.xz.mul(0.9).add(vec2(sin(p.z.mul(0.7)), sin(p.x.mul(0.6))).mul(0.3));
    const cell: N = fract(q), seam: N = smoothstep(0.0, 0.08, cell.x).mul(smoothstep(0.0, 0.08, cell.y)).mul(smoothstep(1.0, 0.92, cell.x)).mul(smoothstep(1.0, 0.92, cell.y));
    c = mix(c, c.mul(1.18), seam.mul(smoothstep(0.9, 0.2, depth)).mul(0.6));
    // foam: a 0.05–0.10 m line at the shore and round each rock, a ripple arc outside the rock ring
    const shore: N = smoothstep(0.07, 0.0, depth.add(wob));
    const rf: N = smoothstep(0.1, 0.02, rd.add(wob)).add(smoothstep(0.035, 0.0, abs(rd.sub(0.32).add(wob.mul(3)))).mul(0.6));
    c = mix(c, lin(C.foam), clamp(shore.add(rf), 0, 1));
    return vec4(c, mix(0.82, 0.95, smoothstep(0.1, 1.0, depth)));
  })();
  m.transparent = true; m.depthWrite = false;
  const mesh = new Mesh(g, m); mesh.renderOrder = 2;
  return mesh;
}
function fallGroup(lip: Vector3, w: number, h: number): Group {
  const g = new Group();
  // the sheet: a strip that rolls over the lip and drops (a bent plane), scrolling streaks in uv
  const sh = new PlaneGeometry(w, h, 6, 18), sp = sh.getAttribute('position');
  for (let i = 0; i < sp.count; i++) { const y = sp.getY(i), t = (h / 2 - y) / h; sp.setXYZ(i, sp.getX(i), -t * h, Math.sin(Math.min(1, t * 3) * Math.PI / 2) * 0.55 + t * 0.15); }
  sh.translate(lip.x, lip.y, lip.z);
  const m = new MeshBasicNodeMaterial(); const U: N = uv();
  const streak: N = fract(U.x.mul(9).add(sin(U.x.mul(31)).mul(0.3))).sub(0.5).abs();
  const flow: N = fract(U.y.mul(2.0).add(time.mul(1.4)).add(sin(U.x.mul(17)).mul(0.4)));
  const bright: N = smoothstep(0.32, 0.5, streak).mul(smoothstep(0.2, 0.6, flow)).mul(0.55);
  m.colorNode = vec4(mix(lin(C.fall), lin(C.foam), bright.add(smoothstep(0.85, 1.0, U.y).mul(0.5))), 0.9);
  m.transparent = true; m.side = DoubleSide;
  g.add(new Mesh(sh, m));
  // the splash: chunky white solids (STYLE_NOTES §10), bobbing
  const ico = flatten(new IcosahedronGeometry(1, 0));
  const pm = new PaintedMat(2); pm.colorNode = vec4(lin(C.foam), 1);
  const im = new InstancedMesh(ico, pm, 14); const r = rng(77), M = new Matrix4();
  for (let i = 0; i < 14; i++) { const s = 0.18 + r() * 0.3; M.compose(new Vector3(lip.x + (r() - 0.5) * w * 1.1, lip.y - h + 0.05 + r() * 0.25, lip.z + 0.6 + r() * 0.6), new Quaternion().setFromAxisAngle(new Vector3(r(), r(), r()).normalize(), r() * 6), new Vector3(s, s * 0.8, s)); im.setMatrixAt(i, M); }
  const ao = new Float32Array(ico.getAttribute('position').count).fill(1); ico.setAttribute('aAO', new BufferAttribute(ao, 1));
  g.add(im);
  return g;
}

/** grass tufts and broad-leaf clumps where two things meet (STYLE_NOTES §6): instanced 3-blade fans */
function tufts(points: Vector3[], seed: number): InstancedMesh {
  const blade = new BufferGeometry(); const v: number[] = [];
  for (let b = 0; b < 4; b++) { const a = (b / 4) * Math.PI + 0.3, cx = Math.cos(a), cz = Math.sin(a), lean = 0.12 * (b % 2 ? 1 : -1);
    v.push(-0.05 * cz, 0, 0.05 * cx, 0.05 * cz, 0, -0.05 * cx, lean * cx, 0.32 + 0.08 * (b % 3), lean * cz); }
  blade.setAttribute('position', new BufferAttribute(new Float32Array(v), 3)); blade.computeVertexNormals();
  const c = new Float32Array(v.length); for (let i = 0; i < v.length / 3; i++) { const k = v[i * 3 + 1] > 0.1 ? col(C.grassLit) : col(C.grassDeep); c.set([k.r, k.g, k.b], i * 3); }
  blade.setAttribute('color', new BufferAttribute(c, 3)); blade.setAttribute('aAO', new BufferAttribute(new Float32Array(v.length / 3).fill(1), 1));
  const m = paintedMat(); m.side = DoubleSide;
  const im = new InstancedMesh(blade, m, points.length); const r = rng(seed), M = new Matrix4();
  points.forEach((p, i) => { const s = 0.45 + r() * 0.6; M.compose(p, new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), r() * 6.3), new Vector3(s, s, s)); im.setMatrixAt(i, M); });
  im.castShadow = false; im.receiveShadow = true;
  return im;
}

// ---------- AO baked per vertex by ray casting against the scene (the code method; Blender bakes it offline) ----------
function bakeAO(meshes: Mesh[], blockers: Object3D[], rays = 24, dist = 2.2) {
  const rc = new Raycaster(); rc.far = dist; const dirs: Vector3[] = [];
  for (let i = 0; i < rays; i++) { const u = (i + 0.5) / rays, phi = i * 2.399963; const y = u; const r = Math.sqrt(1 - y * y); dirs.push(new Vector3(Math.cos(phi) * r, y, Math.sin(phi) * r)); }
  const n = new Vector3(), o = new Vector3(), d = new Vector3(), q = new Quaternion(), up = new Vector3(0, 1, 0);
  let samples = 0; const t0 = performance.now();
  // a blocker counts for a vertex only when its bounding sphere is within reach (a cheap broad phase)
  const spheres = blockers.map((b) => { const m = b as Mesh; m.updateMatrixWorld(); m.geometry.computeBoundingSphere(); const s = m.geometry.boundingSphere!.clone().applyMatrix4(m.matrixWorld); return { b, s }; });
  for (const mesh of meshes) {
    mesh.updateMatrixWorld();
    if (mesh.geometry.userData.bakedAO) continue; // Blender baked it offline
    const g = mesh.geometry, pos = g.getAttribute('position'), nor = g.getAttribute('normal');
    const ao = new Float32Array(pos.count).fill(1);
    const nm = mesh.matrixWorld.clone().invert().transpose();
    for (let i = 0; i < pos.count; i++) {
      n.fromBufferAttribute(nor, i).applyMatrix4(nm).normalize();
      o.fromBufferAttribute(pos, i).applyMatrix4(mesh.matrixWorld).addScaledVector(n, 0.02);
      const near = spheres.filter((k) => k.s.center.distanceTo(o) < k.s.radius + dist).map((k) => k.b);
      if (!near.length) { samples++; continue; }
      q.setFromUnitVectors(up, n);
      let hit = 0;
      for (const dd of dirs) { d.copy(dd).applyQuaternion(q); rc.set(o, d); const h = rc.intersectObjects(near, false); if (h.length) hit += 1 - h[0].distance / dist; }
      const hg = Math.min(1, Math.max(0, (o.y - groundH(o.x, o.z)) / 0.7)); ao[i] = (1 - 0.85 * (hit / rays)) * (mesh.name === "ground" ? 1 : 0.55 + 0.45 * hg); samples++;
    }
    g.setAttribute('aAO', new BufferAttribute(ao, 1));
  }
  return { samples, ms: performance.now() - t0 };
}

// ---------- the Pokémon card: the game's billboard, with the cohesion variants ----------
async function spriteCard(tex: Texture, rect: number[], heightM: number, U: { sunDir: N; shadowMode: string }): Promise<{ card: Mesh; blob: Mesh | null; shadowCard: Mesh | null }> {
  const [x, y, w, h] = rect, tw = tex.image.width, th = tex.image.height;
  const aspect = w / h, H = heightM, Wd = H * aspect;
  const g = new PlaneGeometry(Wd, H); g.translate(0, H / 2, 0);
  const uvs = g.getAttribute('uv');
  for (let i = 0; i < uvs.count; i++) uvs.setXY(i, (x + uvs.getX(i) * w) / tw, 1 - (y + (1 - uvs.getY(i)) * h) / th);
  tex.magFilter = NearestFilter; tex.minFilter = NearestFilter; tex.colorSpace = SRGBColorSpace; tex.generateMipmaps = false;
  const m = new MeshBasicNodeMaterial();
  const s: N = texture(tex, uv());
  const lit = spriteMode === 'lit' || spriteMode === 'full' || spriteMode === 'rim' || spriteMode === 'pixel';
  m.colorNode = Fn(() => {
    Discard(s.a.lessThan(0.5));
    let c: N = s.rgb;
    if (lit) {
      // the scene's light on a card: a fixed half-lit normal (a card has no normal of its own), the warm key share
      // and the cool sky ambient, normalised so the sprite's canon colours stay at 1.0 in full sun
      // the scene's warm key (72 %) and cool sky (28 %) as a tint, normalised to luminance 1.0: in full sun the sprite
      // keeps its brightness and takes the scene's colour balance (a card does not receive the shadow map here: F190)
      const key = float(0.72), amb = vec3(ambSky).mul(0.55).add(vec3(ambSide).mul(0.45));
      const tint: N = vec3(1.0, 0.95, 0.88).mul(key).add(amb.mul(float(1).sub(key)));
      c = c.mul(tint.div(dot(tint, vec3(0.2126, 0.7152, 0.0722))));
    }
    if (spriteMode === 'rim') {
      // a rim from the sun's side: texels next to a transparent texel on the lit side brighten
      const off: N = vec2(1 / tw, 0).mul(select(U.sunDir.x.greaterThan(0), float(1), float(-1)));
      const edge: N = float(1).sub((texture(tex, uv().add(off)) as N).a);
      c = mix(c, vec3(1.0, 0.97, 0.85), edge.mul(0.45));
    }
    if (spriteMode === 'outline') {
      const o: N = vec2(1 / tw, 1 / th);
      const a4: N = (texture(tex, uv().add(vec2(o.x, 0))) as N).a.mul((texture(tex, uv().sub(vec2(o.x, 0))) as N).a).mul((texture(tex, uv().add(vec2(0, o.y))) as N).a).mul((texture(tex, uv().sub(vec2(0, o.y))) as N).a);
      c = mix(vec3(1.0, 1.0, 1.0), c, a4);
    }
    return vec4(c, 1);
  })();
  m.fog = true;
  const card = new Mesh(g, m); card.renderOrder = 3;
  if (spriteMode !== 'flat' && spriteMode !== 'none' && spriteMode !== 'lit' && spriteMode !== 'outline') { (m as N).maskShadowNode = s.a.greaterThan(0.5); m.side = DoubleSide; (m as N).shadowSide = DoubleSide; card.castShadow = true; }
  let blob: Mesh | null = null, shadowCard: Mesh | null = null;
  if (spriteMode === 'flat' || spriteMode === 'none') {
    const bg = new PlaneGeometry(Wd * 1.0, Wd * 0.55); bg.rotateX(-Math.PI / 2);
    const bm = new MeshBasicNodeMaterial(); const r: N = length(uv().sub(0.5).mul(vec2(2, 2)));
    bm.colorNode = vec4(0, 0, 0, select(r.lessThan(0.6), float(0.42), select(r.lessThan(1.0), float(0.28), float(0)))); bm.transparent = true; bm.depthWrite = false;
    blob = new Mesh(bg, bm); blob.position.y = 0.02; blob.renderOrder = 1;
  }
  if (spriteMode === 'cast' || spriteMode === 'full' || spriteMode === 'pixel' || spriteMode === 'rim') {
    // a shadow-only copy of the card facing the sun: the sprite's own silhouette as a real cast shadow
    const sm = new MeshBasicNodeMaterial(); sm.colorNode = Fn(() => { Discard(s.a.lessThan(0.5)); return vec4(1, 1, 1, 1); })();
    sm.colorWrite = false; sm.depthWrite = false;
    (sm as N).maskShadowNode = s.a.greaterThan(0.5); sm.side = DoubleSide; (sm as N).shadowSide = DoubleSide;
    shadowCard = new Mesh(g.clone(), sm); shadowCard.castShadow = true;
  }
  return { card, blob, shadowCard };
}

// ---------- the scene ----------
async function main() {
  const canvas = document.querySelector('canvas')!;
  // 'pixel': the whole frame drawn at 1/3 resolution and upscaled without filtering (CSS pixelated), as A Short Hike
  const DIV = spriteMode === 'pixel' ? 3 : 1;
  canvas.style.width = `${W0}px`; canvas.style.height = `${H0}px`; canvas.style.imageRendering = 'pixelated';
  const backend = Q.get('backend') ?? 'webgpu', perf = Q.get('perf') === '1';
  const R = new WebGPURenderer({ canvas, antialias: false, forceWebGL: backend === 'webgl', trackTimestamp: perf, powerPreference: 'high-performance' } as never);
  R.setPixelRatio(1); R.setSize(Math.round(W0 / DIV), Math.round(H0 / DIV), false); await R.init();
  R.shadowMap.enabled = Q.get('shadows') !== '0'; R.shadowMap.type = PCFSoftShadowMap; R.toneMapping = NoToneMapping;
  const scene = new Scene();
  scene.background = new Color(C.skyLow);
  const camera = new PerspectiveCamera(64, W0 / H0, 0.1, 400);
  // the sun at 11:00 (75° up), to one side
  const sun = new DirectionalLight(0xffffff, Number(Q.get("sun") ?? 1.45));
  const sd = new Vector3(-0.42, 0.88, 0.22).normalize();
  sun.position.copy(sd).multiplyScalar(40); sun.target.position.set(0, 0, 0);
  sun.castShadow = true; const SE = Number(Q.get('shadow') ?? 14);
  sun.shadow.mapSize.set(2048, 2048); Object.assign(sun.shadow.camera, { left: -SE, right: SE, top: SE, bottom: -SE, near: 1, far: 90 });
  sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.03; sun.shadow.radius = 1.5;
  scene.add(sun, sun.target);
  const sunDir = uniform(sd);

  // sky dome: horizon haze to zenith (STYLE_NOTES §1 sky)
  const skyG = new IcosahedronGeometry(200, 3); const skyM = new MeshBasicNodeMaterial(); skyM.side = 1; skyM.fog = false;
  skyM.colorNode = vec4(mix(lin(C.skyLow), lin(C.skyHigh), smoothstep(-0.02, 0.45, positionWorld.y.div(200))), 1);
  scene.add(new Mesh(skyG, skyM));

  const stats: Record<string, unknown> = { shot, set, spriteMode, backend };
  const rockMat = paintedMat({ moss: 0.85 }), barkMat = paintedMat({ moss: 1 }), leafMat = paintedMat({ bands: 0 });
  const ground = groundMesh(); ground.name = "ground"; scene.add(ground);
  const meshes: Mesh[] = [];
  const addMesh = (g: BufferGeometry, m: NodeMaterial, x = 0, y = 0, z = 0, ry = 0) => { const mm = new Mesh(g, m); mm.position.set(x, y, z); mm.rotation.y = ry; mm.castShadow = mm.receiveShadow = true; scene.add(mm); meshes.push(mm); return mm; };

  // rocks: around the pool, by the path, one in the water (picture 04's arrangement)
  const ROCKS: [number, number, number, number, number, number][] = [ // seed, x, z, w, h, d
    [11, -0.9, 1.6, 1.6, 1.1, 1.3], [12, 0.6, -5.4, 2.2, 1.5, 1.8], [13, 6.8, 0.2, 1.8, 1.2, 1.5], [14, 3.4, -1.6, 1.1, 0.55, 0.9],
    [15, -4.6, -2.4, 1.2, 0.7, 1.0], [16, 7.8, -4.6, 2.6, 2.4, 2.0], [17, -1.4, 4.4, 0.8, 0.45, 0.7], [18, 5.6, 2.8, 1.3, 0.6, 1.1],
  ];
  let blenderRocks: BufferGeometry[] = [], blenderRoot: BufferGeometry | null = null, blenderCanopy: Group | null = null;
  if (set === 'blender') {
    const L = new GLTFLoader();
    const load = (f: string) => L.loadAsync(`blender/${f}`);
    const t0 = performance.now();
    // bake each node's transform into its geometry: the assets are then in one known space
    const baked = (sc: Object3D) => { sc.updateMatrixWorld(true); const out: Mesh[] = []; sc.traverse((o: N) => { if (o.isMesh) { o.geometry = o.geometry.clone().applyMatrix4(o.matrixWorld); out.push(o); } }); return out; };
    const rk = await load('rocks.glb'); for (const m of baked(rk.scene)) blenderRocks.push(m.geometry);
    const rt = await load('root.glb'); blenderRoot = baked(rt.scene)[0].geometry;
    const cn = await load('tree.glb'); const tg = new Group(); for (const m of baked(cn.scene)) { const mm = new Mesh(m.geometry); mm.name = m.name; tg.add(mm); } blenderCanopy = tg;
    stats.glbBytes = 0;
    stats.glbLoadMs = performance.now() - t0;
  }
  const geoColour = (g: BufferGeometry, base: string, lit: string, deep: string, seed: number) => {
    const f = g.index ? flatten(g) : g;
    if (!f.getAttribute('color')) faceColours(f, base, lit, deep, seed);
    const ao = f.getAttribute('_ao') ?? f.getAttribute('_AO');
    if (ao) { const a = new Float32Array(ao.count); let lo = 1, hi = 0; for (let i = 0; i < ao.count; i++) { a[i] = ao.getX(i); lo = Math.min(lo, a[i]); hi = Math.max(hi, a[i]); } f.setAttribute('aAO', new BufferAttribute(a, 1)); f.userData.bakedAO = true; stats.blenderAO = [+lo.toFixed(2), +hi.toFixed(2)]; }
    return f;
  };
  const rockSpots: { x: number; z: number; r: number }[] = [];
  ROCKS.forEach(([s, x, z, w, h, d], i) => {
    const y = groundH(x, z) - 0.12;
    const g = set === 'blender' && blenderRocks.length ? geoColour(blenderRocks[i % blenderRocks.length].clone(), C.stone, C.stoneLit, C.stoneShadow, s) : rockGeo(s, w, h, d);
    if (set === 'blender') { g.computeBoundingBox(); const b = g.boundingBox!; const sx = w / (b.max.x - b.min.x), sy = h / (b.max.y - b.min.y), sz = d / (b.max.z - b.min.z); g.translate(-(b.min.x + b.max.x) / 2, -b.min.y, -(b.min.z + b.max.z) / 2); g.scale(sx, sy, sz); }
    addMesh(g, rockMat, x, y, z, s * 1.3);
    if (poolT(x, z) < 1.3) rockSpots.push({ x, z, r: Math.max(w, d) * 0.45 });
  });
  // the shoulder rock (a lower mass against a taller one, picture 01)
  if (set === 'code') addMesh(rockGeo(21, 1.4, 1.1, 1.2), rockMat, 8.9, groundH(8.9, -3.6) - 0.1, -3.4, 0.4);

  // the root arch over the back of the pool, and a second low root (picture 07)
  const rootG = set === 'blender' && blenderRoot ? geoColour((blenderRoot as BufferGeometry).clone(), C.bark, '#c98b5c', C.barkDeep, 5) : rootGeo(5, new Vector3(-7.5, 0, -7), new Vector3(1.5, 0, -9.5), 2.6, 0.42);
  if (set === 'blender') { // fit the Blender root to the code root's span: 9.3 m long, 3 m high, from (-7.5,-7) to (1.5,-9.5)
    rootG.computeBoundingBox(); const b = rootG.boundingBox!; rootG.translate(-(b.min.x + b.max.x) / 2, -b.min.y - 0.4, -(b.min.z + b.max.z) / 2);
    rootG.scale(9.3 / (b.max.x - b.min.x), 3.0 / (b.max.y - b.min.y), 1); rootG.rotateY(Math.atan2(2.5, 9)); rootG.translate(-3, 0, -8.25);
  }
  addMesh(rootG, barkMat, 0, groundH(-3, -8), 0);
  if (set === 'code') addMesh(rootGeo(6, new Vector3(-9, 0, -3.5), new Vector3(-5.5, 0, -6.2), 1.0, 0.3), barkMat, 0, groundH(-7, -5), 0);

  // trees: the near canopy over the path (its shadow dapples the path: picture 04's foreground) and two behind
  const trees: Group[] = [];
  const addTree = async (seed: number, x: number, z: number, s: number) => {
    const t = set === 'blender' && blenderCanopy ? blenderCanopy.clone() : treeGroup(seed, s, leafMat, barkMat);
    if (set === 'blender') { const bb = new (await import('three/webgpu')).Box3().setFromObject(t); const k = (6.2 * s) / (bb.max.y - bb.min.y); t.children.forEach((c: N) => { c.geometry = c.geometry.clone(); c.geometry.translate(-(bb.min.x + bb.max.x) / 2, -bb.min.y, -(bb.min.z + bb.max.z) / 2); c.geometry.scale(k, k, k); }); t.traverse((o: N) => { if (o.isMesh) { o.geometry = geoColour(o.geometry, o.name.includes('trunk') ? C.bark : C.leaf, o.name.includes('trunk') ? '#c98b5c' : C.leafLit, o.name.includes('trunk') ? C.barkDeep : C.leafDeep, seed); o.material = o.name.includes('trunk') ? barkMat : leafMat; o.castShadow = o.receiveShadow = true; meshes.push(o); } }); }
    else t.traverse((o: N) => { if (o.isMesh) meshes.push(o); });
    t.position.set(x, groundH(x, z) - 0.1, z); scene.add(t); trees.push(t);
  };
  await addTree(31, -7.2, 3.5, 1.15); await addTree(32, -9.5, -10, 1.0); await addTree(33, 10.5, -11, 1.2); await addTree(34, 13, -2, 0.9);

  // the cliff behind the pool and the fall (STYLE_NOTES §4: bands of blocks, set back)
  for (let b = 0; b < 2; b++) for (let i = 0; i < 6; i++) {
    const x = -2 + i * 2.6 + (hash2(i, b) - 0.5) * 0.6, z = -11.5 - b * 1.8;
    addMesh(rockGeo(100 + i + b * 10, 3.1, 1.9 + hash2(i * 2, b) * 0.7, 2.6), rockMat, x, groundH(x, z) - 0.2 + b * 1.85, z, (hash2(i, b * 3) - 0.5) * 0.3);
  }
  scene.add(fallGroup(new Vector3(5.2, groundH(5.2, -10.5) + 4.6, -10.6), 1.6, 4.9));
  scene.add(waterMesh(rockSpots));

  // plants where things meet: rock feet, the path edge, the shore
  const tp: Vector3[] = []; const tr = rng(9);
  for (let i = 0; i < 2600; i++) {
    const x = (tr() - 0.5) * 30, z = (tr() - 0.5) * 26 + 2, pd = pathD(x, z), pt = poolT(x, z);
    let nearRock = false; for (const [, rx, rz, w] of ROCKS) if (Math.hypot(x - rx, z - rz) < w * 0.75 + 0.35 && Math.hypot(x - rx, z - rz) > w * 0.45) nearRock = true;
    const edge = (pd > 0.9 && pd < 1.6) || (pt > 1.08 && pt < 1.3) || nearRock;
    if (edge && tr() < 0.9) tp.push(new Vector3(x, groundH(x, z) - 0.02, z));
  }
  scene.add(tufts(tp, 4)); stats.tufts = tp.length;

  // AO per vertex: rocks, roots, trunks, ground against everything
  if (useAO) {
    const blockers = [...meshes]; // the ground occludes analytically (height above it), not by rays
    const a = bakeAO([...meshes], blockers, 20, 1.8);
    const gAO = bakeAO([ground], meshes, 16, 2.4);
    stats.aoBake = { vertices: a.samples + gAO.samples, ms: Math.round(a.ms + gAO.ms) };
  } else { for (const m of [ground, ...meshes]) m.geometry.setAttribute('aAO', new BufferAttribute(new Float32Array(m.geometry.getAttribute('position').count).fill(1), 1)); }

  // the Pokémon on the path
  let card: Mesh | null = null;
  if (spriteMode !== 'none') {
    const tex = await new TextureLoader().loadAsync(Q.get('atlas') ?? 'charmander.png');
    const S = await spriteCard(tex, [491, 1, 20, 21], 1.25, { sunDir, shadowMode: spriteMode });
    const px = -2.3, pz = 3.2, py = groundH(px, pz);
    S.card.position.set(px, py - 0.05, pz); scene.add(S.card); card = S.card;
    if (S.blob) { S.blob.position.set(px, py + 0.03, pz); scene.add(S.blob); }
    if (S.shadowCard) { S.shadowCard.position.set(px, py - 0.05, pz); S.shadowCard.lookAt(px + sd.x * 10, py - 0.05, pz + sd.z * 10); scene.add(S.shadowCard); }
    if (spriteMode === 'full' || spriteMode === 'pixel') {
      // contact: a small, soft darkening under the feet (the ground's AO for a body that is not in the bake)
      const cg = new PlaneGeometry(0.9, 0.5); cg.rotateX(-Math.PI / 2); const cm = new MeshBasicNodeMaterial();
      const r: N = length(uv().sub(0.5).mul(2)); cm.colorNode = vec4(0.12, 0.1, 0.22, smoothstep(1.0, 0.2, r).mul(0.35)); cm.transparent = true; cm.depthWrite = false;
      const c = new Mesh(cg, cm); c.position.set(px, py + 0.025, pz); c.renderOrder = 1; scene.add(c);
    }
  }

  // camera shots: the gameplay camera's FOV (64°) and a chase pose behind the Pokémon, or a close look per sample
  const SHOTS: Record<string, [number[], number[]]> = {
    vignette: [[-3.6, 2.3, 7.4], [1.0, 0.4, -4.0]],
    rock: [[3.2, 1.6, 4.8], [4.2, 0.4, -0.8]],
    root: [[-1.0, 1.9, -1.0], [-3.0, 1.4, -8.5]],
    canopy: [[-2.0, 2.0, 9.5], [-7.0, 3.4, 3.0]],
    ground: [[-2.0, 2.6, 8.5], [-2.6, 0, 1.0]],
    water: [[1.0, 1.5, 4.0], [4.6, 0.0, -4.0]],
    high: [[-2, 9.5, 12], [2.0, 0, -3]],
    chase: [[-1.9, 1.85, 6.5], [-2.6, 0.95, 0.5]],
  };
  const [e, t] = SHOTS[shot] ?? SHOTS.vignette;
  camera.position.set(e[0], e[1], e[2]); camera.lookAt(t[0], t[1], t[2]);
  if (card) { const tc = camera.position.clone(); card.lookAt(tc.x, card.position.y, tc.z); }

  // aerial perspective: the far ground and cliffs fade toward the sky's low blue, never white
  const fogC = uniform(col(C.skyLow));
  (scene as N).fogNode = (fog as N)(fogC, smoothstep(14.0, 70.0, length(positionView)).mul(0.55));

  // pipeline: the scene, optionally drawn at 1/3 resolution and upscaled nearest (the 'pixel' variant)
  const pipe = new RenderPipeline(R);
  const sp: N = pass(scene, camera);
  pipe.outputNode = sp.getTextureNode();
  { let tri = 0, meshesN = 0; scene.traverse((o: N) => { if (o.isMesh) { meshesN++; const g = o.geometry; const n = (g.index ? g.index.count : g.getAttribute('position').count) / 3; tri += o.isInstancedMesh ? n * o.count : n; } }); stats.sceneTriangles = Math.round(tri); stats.meshes = meshesN; }

  const gpu: number[] = [];
  let frames = 0;
  const T0 = performance.now();
  const frame = () => {
    R.info.autoReset = false; R.info.reset(); pipe.render(); R.info.autoReset = true;
    if (perf) { void R.resolveTimestampsAsync('render'); const ts = (R.info.render as N).timestamp; if (ts > 0) gpu.push(ts); }
    frames++;
  };
  (window as N).ea1 = {
    ready: true, stats,
    run: async (n: number) => { for (let i = 0; i < n; i++) { frame(); await new Promise((r) => requestAnimationFrame(r)); } },
    report: () => { const s = [...gpu].sort((a, b) => a - b); const q = (p: number) => s.length ? +s[Math.min(s.length - 1, Math.floor(p * s.length))].toFixed(3) : null; return { ...stats, frames, gpuP50: q(0.5), gpuP95: q(0.95), calls: (R.info.render as N).drawCalls, triangles: (R.info.render as N).triangles, setupMs: Math.round(performance.now() - T0), backend: (R as N).backend.isWebGPUBackend ? 'WebGPU' : 'WebGL 2' }; },
  };
  R.info.autoReset = true;
  frame();
}
main().catch((e) => { console.error(e); (window as N).ea1 = { error: String(e?.stack ?? e) }; });
