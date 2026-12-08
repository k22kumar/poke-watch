// The signal language in the 3D scene (task I2c; WORLDGEN3D Q23.4; rules/signals.ts is the registry): one material
// draws every signal kind the page packs into ThreeFrame.signals, in the signal scene, composited after grading (so no
// map's grade, fog or bloom changes it, Q23 confirmed point 6; render/three/passes.ts). The treatments:
//   - a two-tone keyline on every shape (a dark band outside the coloured stroke, a light band inside it);
//   - a dark underlay beneath ground areas;
//   - the side's edge and stroke (own smooth and solid, hostile notched and dashed, neutral doubled: TEAM_TRAITS);
//   - the area patterns and pulse timings that only signals use;
//   - a code-made icon per kind (Q23.6: painted once at load into a small atlas, no authored images).
// Colours are the player's team colours (rules/teamcolours.ts), written once a frame. Motion carries no meaning a static
// trait does not also carry (Q23.4(a)), so the pulse switch (Settings, owner 2026-12-02) removes no information.
import { BufferAttribute, CanvasTexture, DoubleSide, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, MeshBasicNodeMaterial, NearestFilter, Vector3 } from 'three/webgpu';
import { Discard, Fn, If, abs, atan, clamp, cos, float, floor, fract, fwidth, length, max, min, mix, mod, positionGeometry, select, sin, smoothstep, step, texture, uniform, varying, vec2, vec3, vec4, attribute } from 'three/tsl';
import { ICONS, SIGNAL_STRIDE, type Icon, type SignalLook } from '../../rules/signals';
import type { Side } from '../../rules/signals';
import type { TeamPalette } from '../../rules/teamcolours';
import type { ThreeList } from '../threehost';
import { srgbToLinear } from '../world3d/lighting';
import type { EffectUniforms } from './effects';

type N = any; // TSL node chains are loosely typed in @types/three 0.187 (S2 F42)
const v2: N = vec2, sel: N = select;


// ---- the icons ----------------------------------------------------------------------------------------------------

/** 11 × 11 masks, '#' ink, painted into 16 px cells with a one-pixel dark outline around the ink */
const MASKS: Record<Exclude<Icon, 'none'>, string[]> = {
  you: ['.....#.....', '....###....', '...#####...', '..#######..', '.#########.', '###########', '.#########.', '..#######..', '...#####...', '....###....', '.....#.....'],
  cross: ['.....#.....', '.....#.....', '.....#.....', '...........', '.....#.....', '###.###.###', '.....#.....', '...........', '.....#.....', '.....#.....', '.....#.....'],
  blocked: ['##.......##', '###.....###', '.###...###.', '..###.###..', '...#####...', '....###....', '...#####...', '..###.###..', '.###...###.', '###.....###', '##.......##'],
  shield: ['###########', '###########', '##.......##', '##.......##', '##.......##', '##.......##', '.##.....##.', '.##.....##.', '..##...##..', '...##.##...', '....###....'],
  spark: ['.....#.....', '.....#.....', '....###....', '....###....', '..#######..', '###########', '..#######..', '....###....', '....###....', '.....#.....', '.....#.....'],
  burst: ['#....#....#', '.#...#...#.', '..#.....#..', '...........', '....###....', '###.###.###', '....###....', '...........', '..#.....#..', '.#...#...#.', '#....#....#'],
  warn: ['....###....', '....###....', '....###....', '....###....', '....###....', '....###....', '....###....', '...........', '...........', '....###....', '....###....'],
  arrow: ['##.........', '###........', '.###.......', '..###......', '...###.....', '....###....', '...###.....', '..###......', '.###.......', '###........', '##.........'],
  flag: ['##.........', '########...', '##########.', '##########.', '########...', '##.........', '##.........', '##.........', '##.........', '##.........', '##.........'],
  hex: ['...#####...', '..#######..', '.##.....##.', '##.......##', '##.......##', '##...#...##', '##.......##', '##.......##', '.##.....##.', '..#######..', '...#####...'],
  wave: ['...........', '...........', '.##....##..', '#..#..#..#.', '....##....#', '...........', '.##....##..', '#..#..#..#.', '....##....#', '...........', '...........'],
  flame: ['.....#.....', '....##.....', '....###....', '...####....', '..#####.#..', '..########.', '.#########.', '.####.####.', '.###...###.', '..##...##..', '...#####...'],
  drop: ['.....#.....', '.....#.....', '....###....', '....###....', '...#####...', '..#######..', '.#########.', '.#########.', '.#########.', '..#######..', '...#####...'],
  flake: ['.....#.....', '..#..#..#..', '...#.#.#...', '....###....', '.#..###..#.', '###########', '.#..###..#.', '....###....', '...#.#.#...', '..#..#..#..', '.....#.....'],
  bolt: ['......####.', '.....####..', '....####...', '...####....', '..########.', '.........##', '.......##..', '.....##....', '....#......', '...#.......', '..#........'],
};
export const ICON_CELL = 16;

/** the atlas: one 16 px cell per icon in ICONS order; red = the ink, green = the ink and its dark outline */
export function iconAtlas(): CanvasTexture {
  const n = ICONS.length, c = document.createElement('canvas');
  c.width = n * ICON_CELL; c.height = ICON_CELL;
  const g = c.getContext('2d')!, img = g.createImageData(c.width, c.height);
  ICONS.forEach((id, k) => {
    if (id === 'none') return;
    const m = MASKS[id], ink = (x: number, y: number) => y >= 0 && y < 11 && x >= 0 && x < 11 && m[y][x] === '#';
    for (let y = 0; y < ICON_CELL; y++) for (let x = 0; x < ICON_CELL; x++) {
      const mx = x - 2, my = y - 2;
      const on = ink(mx, my);
      let near = on;
      for (let dy = -1; dy <= 1 && !near; dy++) for (let dx = -1; dx <= 1 && !near; dx++) near = ink(mx + dx, my + dy);
      const o = (y * c.width + k * ICON_CELL + x) * 4;
      img.data[o] = on ? 255 : 0; img.data[o + 1] = near ? 255 : 0; img.data[o + 2] = 0; img.data[o + 3] = 255;
    }
  });
  g.putImageData(img, 0, 0);
  const t = new CanvasTexture(c);
  t.magFilter = t.minFilter = NearestFilter; t.generateMipmaps = false; t.flipY = false;
  return t;
}

// ---- the uniforms -------------------------------------------------------------------------------------------------

const lin = (c: readonly number[]): [number, number, number] => [srgbToLinear(c[0]), srgbToLinear(c[1]), srgbToLinear(c[2])];

/** written once a frame from the look block, the player's team colours and the pulse choice */
export class SignalUniforms {
  readonly cols = Array.from({ length: 6 }, () => new Vector3());
  readonly uCols: N[] = this.cols.map((v) => uniform(v));
  readonly dark = new Vector3(); readonly light = new Vector3();
  readonly uDark: N = uniform(this.dark); readonly uLight: N = uniform(this.light);
  readonly uKey: N = uniform(0.05); readonly uKeyPx: N = uniform(1.5); readonly uStroke: N = uniform(0.08); readonly uStrokePx: N = uniform(2);
  readonly uUnder: N = uniform(0.45); readonly uFill: N = uniform(0.28); readonly uPeriod: N = uniform(0.6);
  readonly uSlow: N = uniform(1.25); readonly uFast: N = uniform(0.3); readonly uBeat: N = uniform(0.8);
  readonly uIcon: N = uniform(0.42); readonly uIconMax: N = uniform(0.7);
  readonly uPulse: N = uniform(1); readonly uTime: N = uniform(0); readonly uYaw: N = uniform(0);
  set(look: SignalLook, pal: Record<Side, TeamPalette>, pulse: boolean, time: number, yaw: number) {
    const order: [Side, 'main' | 'alt'][] = [['own', 'main'], ['own', 'alt'], ['hostile', 'main'], ['hostile', 'alt'], ['neutral', 'main'], ['neutral', 'alt']];
    order.forEach(([s, k], i) => this.cols[i].set(...lin(pal[s][k])));
    this.dark.set(...lin(look.keyDark)); this.light.set(...lin(look.keyLight));
    this.uKey.value = look.keyline; this.uKeyPx.value = look.keyPx; this.uStroke.value = look.stroke; this.uStrokePx.value = look.strokePx;
    this.uUnder.value = look.underlay; this.uFill.value = look.fill; this.uPeriod.value = look.period;
    this.uSlow.value = look.slow; this.uFast.value = look.fast; this.uBeat.value = look.beat;
    this.uIcon.value = look.icon; this.uIconMax.value = look.iconMax;
    this.uPulse.value = pulse ? 1 : 0; this.uTime.value = time; this.uYaw.value = yaw;
  }
}

// shape ids: rules/signals.ts SHAPES order
const S_RETICLE = 1, S_AREA = 2, S_STRIP = 3, S_BRACKET = 4;

/** the signal material: all kinds in one draw (instanced quads, the signal scene: no depth test, no fog) */
export function signalMaterial(U: SignalUniforms, E: EffectUniforms, atlas: CanvasTexture): MeshBasicNodeMaterial {
  const iP: N = attribute('iP', 'vec4'), iA: N = attribute('iA', 'vec4'), iB: N = attribute('iB', 'vec4'), iC: N = attribute('iC', 'vec4'), iD: N = attribute('iD', 'vec4');
  const corner: N = (positionGeometry as N).xy;
  const m = new MeshBasicNodeMaterial();
  m.side = DoubleSide;
  m.positionNode = Fn(() => {
    const strip = iA.x.equal(S_STRIP);
    const sx = sel(strip, iB.y, iP.w).mul(iD.w), sz = iP.w.mul(iD.w);
    const c = cos(iB.x), s = sin(iB.x);
    const lx = corner.x.mul(sx), lz = corner.y.mul(sz);
    const ground = vec3(iP.x.add(c.mul(lx).sub(s.mul(lz))), iP.y, iP.z.add(s.mul(lx).add(c.mul(lz))));
    const screen = iP.xyz.add(E.uRight.mul(corner.x.mul(sz))).add(E.uUp.mul(corner.y.mul(sz)));
    return sel(iD.z.greaterThan(0.5), screen, ground);
  })();
  const vC: N = varying(corner), vA: N = varying(iA), vB: N = varying(iB), vCc: N = varying(iC), vD: N = varying(iD), vP: N = varying(iP);
  const vW: N = varying(Fn(() => {
    // the world position on the ground plane (patterns are laid in metres, so they do not swim with the mark's size)
    const strip = iA.x.equal(S_STRIP);
    const sx = sel(strip, iB.y, iP.w).mul(iD.w), sz = iP.w.mul(iD.w);
    const c = cos(iB.x), s = sin(iB.x);
    return v2(iP.x.add(c.mul(corner.x.mul(sx)).sub(s.mul(corner.y.mul(sz)))), iP.z.add(s.mul(corner.x.mul(sx)).add(c.mul(corner.y.mul(sz)))));
  })());
  m.colorNode = Fn(() => {
    const shape = vA.x, pat = vA.y, icon = vA.z, prog = vA.w;
    const len = vB.y, vis = vB.z, side = vB.w;
    const notched = vCc.x.greaterThan(0.5), stroke = vCc.y, under = vCc.z.greaterThan(0.5), pulse = vCc.w;
    const part = vD.x, alt = vD.y.greaterThan(0.5), R0 = vP.w.mul(vD.w);
    // the side's colour (own, hostile, neutral; main or second)
    const k = side.mul(2).add(sel(alt, float(1), float(0)));
    const col: N = sel(k.lessThan(0.5), U.uCols[0], sel(k.lessThan(1.5), U.uCols[1], sel(k.lessThan(2.5), U.uCols[2], sel(k.lessThan(3.5), U.uCols[3], sel(k.lessThan(4.5), U.uCols[4], U.uCols[5])))));
    // the radial coordinate: 1 at the outer edge. Strips measure to their rectangle, brackets to their square
    const q = vC.mul(v2(sel(shape.equal(S_STRIP), len, R0), R0));
    const boxD = max(abs(q.x).sub(len), abs(q.y).sub(R0));
    const rho: N = sel(shape.equal(S_STRIP), float(1).add(boxD.div(R0)), sel(shape.equal(S_BRACKET), max(abs(vC.x), abs(vC.y)), length(vC)));
    const ang = atan(vC.y, vC.x);
    // along the outline (dashes): the angle, or metres along a strip's or a bracket's sides
    const along: N = sel(shape.equal(S_STRIP).or(shape.equal(S_BRACKET)), q.x.add(q.y).div(max(R0, 0.2)).mul(1.4), ang.mul(16 / (2 * Math.PI)));
    const px: N = max(fwidth(rho), 1e-4);
    const kw: N = max(U.uKey, px.mul(U.uKeyPx)), sw: N = max(U.uStroke, px.mul(U.uStrokePx));
    // the hostile edge: notched (a sawtooth rim)
    const outer: N = sel(notched.and(shape.notEqual(S_STRIP)), float(1).sub(fract(ang.mul(12 / (2 * Math.PI))).mul(0.12)), float(1));
    Discard(rho.greaterThan(outer));
    const pm: N = vec4(0).toVar(); // premultiplied accumulation
    const over = (c: N, a: N) => { pm.assign(vec4(pm.rgb.mul(float(1).sub(a)).add(c.mul(a)), pm.a.mul(float(1).sub(a)).add(a))); };
    // a dot (part 1): a disc with a dark rim and a light centre; a pip (part 2) is its kind's icon alone, below; parts 3
    // and 4 are the whole mark with its icon moved off the centre (to the right or the left of the lens), so a ring
    // around the own Pokémon never draws over its feet
    const isPip = part.greaterThan(1.5).and(part.lessThan(2.5)), isDot = part.greaterThan(0.5).and(part.lessThan(1.5));
    If(isPip, () => { /* the icon only */ }).ElseIf(isDot, () => {
      over(U.uDark, float(1));
      over(col, step(rho, float(0.72)));
      over(U.uLight, step(rho, float(0.3)));
    }).Else(() => {
      const area = shape.equal(S_AREA).or(shape.equal(S_STRIP));
      const inner = outer.sub(kw.mul(2)).sub(sw);
      // the underlay beneath a ground area
      over(U.uDark, sel(under, U.uUnder, float(0)));
      // the area's pattern (metres), and the growing inner fill (a telegraph's progress, an objective's charge)
      const w = vW.div(U.uPeriod);
      const pv: N = sel(pat.lessThan(0.5), float(1),
        sel(pat.lessThan(1.5), step(fract(w.x.add(w.y).mul(0.5)), float(0.5)),
          sel(pat.lessThan(2.5), step(fract(w.y.add(abs(fract(w.x).sub(0.5)))), float(0.5)),
            sel(pat.lessThan(3.5), step(length(fract(w).sub(0.5)), float(0.22)),
              sel(pat.lessThan(4.5), mod(floor(w.x).add(floor(w.y)), 2), step(fract(w.x.sub(w.y).mul(0.5)), float(0.35)))))));
      const inArea = area.and(rho.lessThan(inner));
      over(col, sel(inArea, pv.mul(U.uFill), float(0)));
      over(col, sel(inArea.and(rho.lessThan(prog.mul(inner))), float(0.35), float(0)));
      // the reticle's four ticks
      const tick = shape.equal(S_RETICLE).and(min(abs(vC.x), abs(vC.y)).lessThan(sw.mul(0.6))).and(rho.greaterThan(0.45)).and(rho.lessThan(inner));
      over(U.uDark, sel(tick, float(1), float(0)));
      // the keyline and the stroke: light band, coloured stroke (dashed or doubled by side), dark band
      const lb = rho.greaterThan(inner).and(rho.lessThan(inner.add(kw)));
      const sb = rho.greaterThanEqual(inner.add(kw)).and(rho.lessThan(outer.sub(kw)));
      const db = rho.greaterThanEqual(outer.sub(kw));
      const gap = sel(stroke.lessThan(0.5), float(0), sel(stroke.lessThan(1.5),
        step(float(0.62), fract(along)),                                          // dashed
        step(abs(rho.sub(inner.add(kw).add(sw.mul(0.5)))), sw.mul(0.18))));        // doubled: a dark seam down the middle
      // a bracket keeps only its four corners: on its square outline one coordinate is near 1, so the other must be too
      const show = sel(shape.equal(S_BRACKET), step(float(0.4), min(abs(vC.x), abs(vC.y))), float(1));
      over(U.uLight, sel(lb, show, float(0)));
      over(col, sel(sb, show.mul(float(1).sub(gap)), float(0)));
      over(U.uDark, sel(sb, show.mul(gap), float(0)));
      over(U.uDark, sel(db, show, float(0)));
    });
    // the icon at the centre: a ground icon turns to face the camera
    const isz: N = sel(isPip, float(1), min(U.uIcon, U.uIconMax.div(max(R0, 0.05))).mul(sel(vD.z.greaterThan(0.5), float(0.55), float(1))));
    const off: N = sel(part.greaterThan(3.5), float(-0.62), sel(part.greaterThan(2.5), float(0.62), float(0)));
    const cy = cos(U.uYaw), sy = sin(U.uYaw);
    const ground = vD.z.lessThan(0.5);
    // on the ground: the world offset from the centre (in radii) against the camera's right (−cos, sin) and its forward
    // (sin, cos), so the icon's top points away from the lens; a screen mark uses its own corners
    const d = vW.sub(vP.xz).div(max(R0, 0.05));
    const ic = sel(ground, v2(d.y.mul(sy).sub(d.x.mul(cy)).sub(off), d.x.mul(sy).add(d.y.mul(cy)).negate()), v2(vC.x, vC.y.negate()));
    const iuv = ic.div(isz).mul(0.5).add(0.5);
    const inIcon = icon.greaterThan(0.5).and(isDot.not()).and(iuv.x.greaterThan(0)).and(iuv.x.lessThan(1)).and(iuv.y.greaterThan(0)).and(iuv.y.lessThan(1));
    const t: N = (texture(atlas, v2(icon.add(clamp(iuv.x, 0, 1)).div(ICONS.length), clamp(iuv.y, 0, 1))) as N).level(0);
    over(U.uDark, sel(inIcon, t.g, float(0)));
    over(U.uLight, sel(inIcon, t.r, float(0)));
    // the pulse: a signal's own timing, off with the player's choice; it never carries meaning alone
    const per = sel(pulse.lessThan(1.5), U.uSlow, sel(pulse.lessThan(2.5), U.uFast, U.uBeat));
    const ph = fract(U.uTime.div(per));
    const wave = sel(pulse.lessThan(2.5), float(0.5).add(cos(ph.mul(2 * Math.PI)).mul(0.5)), smoothstep(0.3, 0.0, ph));
    const pa = sel(pulse.greaterThan(0.5).and(U.uPulse.greaterThan(0.5)), mix(float(0.55), float(1), wave), float(1));
    const a = clamp(pm.a.mul(vis).mul(pa), 0, 1);
    Discard(a.lessThan(0.004));
    return vec4(pm.rgb.div(max(pm.a, 1e-4)), a);
  })();
  m.transparent = true; m.depthWrite = false; m.depthTest = false; m.fog = false;
  return m;
}

const CENTER = [-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0];
const QUAD_IDX = [0, 1, 2, 0, 2, 3];

/** the signal instances: the page's list uploaded each frame */
export class SignalQuads {
  readonly geo = new InstancedBufferGeometry();
  readonly mesh: Mesh;
  private attrs: InstancedBufferAttribute[] = [];
  private cap: number;
  private static readonly NAMES = ['iP', 'iA', 'iB', 'iC', 'iD'];
  constructor(material: MeshBasicNodeMaterial, cap = 256) {
    this.geo.setAttribute('position', new BufferAttribute(new Float32Array(CENTER), 3));
    this.geo.setIndex(new BufferAttribute(new Uint16Array(QUAD_IDX), 1));
    this.cap = cap; this.alloc();
    this.mesh = new Mesh(this.geo, material);
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 5;
    // empty until the first fill (Quads, effects.ts)
    this.geo.instanceCount = 0; this.mesh.visible = false;
  }
  private alloc() {
    this.attrs = SignalQuads.NAMES.map((name) => { const a = new InstancedBufferAttribute(new Float32Array(this.cap * 4), 4); this.geo.setAttribute(name, a); return a; });
  }
  fill(list: ThreeList | null | undefined) {
    const n = list ? list.count : 0;
    if (n > this.cap) { while (this.cap < n) this.cap *= 2; this.alloc(); }
    this.geo.instanceCount = n; this.mesh.visible = n > 0;
    if (!n || !list) return;
    const d = list.data;
    for (let a = 0; a < 5; a++) {
      const out = this.attrs[a].array as Float32Array;
      for (let i = 0; i < n; i++) { const s = i * SIGNAL_STRIDE + a * 4, o = i * 4; out[o] = d[s]; out[o + 1] = d[s + 1]; out[o + 2] = d[s + 2]; out[o + 3] = d[s + 3]; }
      this.attrs[a].clearUpdateRanges(); this.attrs[a].addUpdateRange(0, n * 4); this.attrs[a].needsUpdate = true;
    }
  }
}
