// The page's frame model: reads sim state (never writes it) and turns sim events into effects. Each frame it runs the
// game's camera (render/rig3d.ts), takes the projection the HUD and the overlay read, and fills the instance lists the
// three.js scene draws (render/threehost.ts ThreeFrame): the creature cards from the asset layer (src/assets), shadows,
// rings and zones, the pixel effects, glows, ribbons and the signals. It draws nothing itself: the tile stage, the fixed
// views and their WebGL drawing went at X1b-2 (D52).
import { ELEMENTS, ELEMENT_DEFS, type Element } from '../rules/elements';
import { SPECIES, SPECIES_BY_ID } from '../rules/species';
import { BIOMES } from '../rules/stages';
import { footprintOf, partnerFootprint, partnerHeight, speciesSizing, type SizeRules, type SpeciesSizing } from '../rules/sizing';
import { defaultRules } from '../rules/defaults';
import { BODY_KINDS, BODY_TEMPLATES } from '../rules/materials';
import { PK, ZK } from '../sim/pools';
import type { SimContext, SimEvent } from '../sim/types';
import { pinchActive } from '../sim/combat';
import { MOVE_BY_KEY } from '../rules/moves';
const MOVE_NAMES: Record<string, string> = new Proxy({}, { get: (_t, k: string) => MOVE_BY_KEY[k]?.name });
import { CAST_CLIP, OVERLAY, TEXELS_PER_METRE, clipLength, dirIndex, frameAt, hitTime, type AnimState, type CreatureArt } from '../assets/art';
import { artLoader, placeholderArt } from '../assets/loader';
import { overlayReach } from '../assets/measure';
import { InstanceBatch } from './batches';
import { hexToRgb, mat4 } from './mat4';
import { chaseViewR, type StageView } from './view';
import { PixelLayer } from './pixelfx';
import { ELEMENT_FX } from './pixelart';
import { skyFor } from './sky';

/** palette key for a world: the stage biome */
const artKey = (ctx: SimContext) => ctx.world.biome.id;
import { bearingOf, CHASE_CONFIG, chaseAim, lookPitchRange, offFrameCue, type OffFrameCue, type ViewSample } from './camera';
import type { ThreeCamera, ThreeFrame, ThreeSheet } from './threehost';
import { chaseSubject } from './chaseinput';
import { Rig3D } from './rig3d';
import { effectGround } from './ground';
import { FRAMING, lawFor } from '../rules/framing';
import { aboveAnchor, liftRoom, smoothLift, AirLifts, airLift, belowAnchor, drawnRise, edgeLift, enemyLift } from './airfeet';
import { Visibility, type CameraGate, type InfoGate } from './gate';
import { VISIBILITY, type BodyPolicy } from '../rules/visibility';
import { SignalList, damageText, faintShare, fillSignals, hitFeedbackShown, latchShare, markShown, reactionShown, type SignalTransient } from './signalfill';
import { FEEDBACK_TONES, SIGNAL_KINDS, SIGNAL_LOOK, SIGNALS, type Pattern, type SignalKind } from '../rules/signals';
import { teamPalettes } from '../rules/teamcolours';
import { drawnFeet } from './drawnfeet';
import { rigWorldFor, type RigWorld } from './rigworld';
import { anatomyOf } from '../rules/anatomy';
import { ShotDraw, lineHeading, mouthPoint } from './shotdraw';
import type { WorldModel } from '../world/model';
import { cardOf, classOutline, OwnFade, zoneTangents, LEAN_FROM, outlineOf, subjectBox, type CardBounds, type Outline, type SubjectBox } from './framing';

/** sprite tint per coat (rules/reactions.ts AG index) */
const COAT_TINT: [number, number, number][] = [[1, 1, 1], [1.3, 0.85, 0.6], [0.72, 0.9, 1.35], [0.8, 1.15, 1.3], [1.3, 1.25, 0.6]];
/** the internal lines the third-person view is laid out at (the page canvas's size: the HUD's projection and pixel scale) */
const LINES = 400;
const ELC: Record<string, [number, number, number]> = Object.fromEntries(ELEMENTS.map((e) => [e, hexToRgb(ELEMENT_DEFS[e].color)]));
const TAU = Math.PI * 2;

interface SpriteSet {
  art: CreatureArt; batch: InstanceBatch; tw: number; th: number; walkRate: number; size: SpeciesSizing;
  /** per instance of `batch`: how far toward the camera its card's depth is drawn (m; task TW1: the body's footprint, so
   *  a solid hides the card only where it stands in front of the body: render/three/billboard.ts) */
  pull: Float32Array;
  /** per instance of `batch`, two floats: its body's radius and height (m; task TW2-P, the picture rule; 0 for a card
   *  with no body, a fainting one) */
  body: Float32Array;
  /** the own card's place in `batch` this frame, where the soft circle applies to it (task TW3; -1: not here) */
  own: number;
  /** drawn with the shared placeholder while the species' art loads (assets/loader.ts placeholderArt) */
  placeholder?: boolean;
  /** the sprite's measured outline at its drawn scale: what the third-person rig frames (render/framing.ts); absent when
   *  the art was not measured */
  outline?: Outline;
}
interface Dying { sp: string; x: number; y: number; z: number; dir: number; frame: number; t: number; scale: number }
interface Ribbon { ax: number; ay: number; az: number; bx: number; by: number; bz: number; w: number; c: [number, number, number]; life: number; max: number }
interface Ring { x: number; z: number; r: number; c: [number, number, number]; life: number; max: number; kind: number; grow: boolean }
interface Num { x: number; y: number; z: number; text: string; color: string; life: number; size: number; /** the enemy slot it marks while the enemy lives, and the gate share it last had (3D view: hidden with its body, I2c; render/signalfill.ts latchShare) */ slot?: number; share?: number }

class Particles {
  cap = 6000; n = 0;
  x = new Float32Array(this.cap); y = new Float32Array(this.cap); z = new Float32Array(this.cap);
  vx = new Float32Array(this.cap); vy = new Float32Array(this.cap); vz = new Float32Array(this.cap);
  life = new Float32Array(this.cap); max = new Float32Array(this.cap); size = new Float32Array(this.cap);
  r = new Float32Array(this.cap); g = new Float32Array(this.cap); b = new Float32Array(this.cap); grav = new Float32Array(this.cap);
  add(x: number, y: number, z: number, vx: number, vy: number, vz: number, life: number, size: number, c: number[], grav = 0) {
    if (this.n >= this.cap) return;
    const i = this.n++;
    this.x[i] = x; this.y[i] = y; this.z[i] = z; this.vx[i] = vx; this.vy[i] = vy; this.vz[i] = vz;
    this.life[i] = this.max[i] = life; this.size[i] = size; this.r[i] = c[0]; this.g[i] = c[1]; this.b[i] = c[2]; this.grav[i] = grav;
  }
  update(dt: number) {
    for (let i = 0; i < this.n; i++) {
      this.life[i] -= dt;
      if (this.life[i] <= 0) {
        const j = --this.n;
        this.x[i] = this.x[j]; this.y[i] = this.y[j]; this.z[i] = this.z[j]; this.vx[i] = this.vx[j]; this.vy[i] = this.vy[j]; this.vz[i] = this.vz[j];
        this.life[i] = this.life[j]; this.max[i] = this.max[j]; this.size[i] = this.size[j]; this.r[i] = this.r[j]; this.g[i] = this.g[j]; this.b[i] = this.b[j]; this.grav[i] = this.grav[j];
        i--; continue;
      }
      this.vy[i] -= this.grav[i] * dt;
      this.x[i] += this.vx[i] * dt; this.y[i] += this.vy[i] * dt; this.z[i] += this.vz[i] * dt;
      const d = Math.exp(-2.2 * dt);
      this.vx[i] *= d; this.vz[i] *= d;
    }
  }
}

export class Renderer {
  sheets = new Map<string, SpriteSet>();
  /** the size rules every sheet's `size` and `outline` were computed with: the drawn run's rules.size (useSizeRules) */
  private sizeRules: SizeRules = defaultRules.size;
  private readonly glows = new InstanceBatch([4, 4], 2048);
  private readonly decals = new InstanceBatch([4, 4, 4], 4096);
  private readonly decalsTop = new InstanceBatch([4, 4, 4], 64);
  private readonly ribbons = new InstanceBatch([4, 4, 4], 256);
  private parts = new Particles();
  private dying: Dying[] = [];
  private rib: Ribbon[] = [];
  /** D51 (task AC): the player's line attacks drawn from the mouth onto the sim's path (render/shotdraw.ts) */
  private readonly shotDraw = new ShotDraw();
  private readonly drawAt: [number, number, number] = [0, 0, 0];
  private rings: Ring[] = [];
  nums: Num[] = [];
  // the camera as the rig left it this frame: a new run looks north (-z), then the player turns it
  yaw = Math.PI; pitch = 0.82; dist = 30;
  camX = 0; camY = 0; camZ = 0;
  eye = [0, 0, 0];
  V = mat4.create(); P = mat4.create(); VP = mat4.create();
  right = [1, 0, 0]; up = [0, 1, 0]; fwd = [0, 0, -1];
  /** the cards' stretch is per card in the scene's shader (render/three/billboard.ts), so -1 here (the sinking faint's
   *  offset reads it) */
  private readonly stretch = -1;
  time = 0;
  width = 1; height = 1;
  quality = 1;
  /** the game's camera (render/rig3d.ts, docs/CAMERA.md "The game's camera"): CL's law */
  readonly rig = new Rig3D();
  /** the own Pokémon's feet as drawn this frame (render/drawnfeet.ts) */
  private readonly feetNow: [number, number, number] = [0, 0, 0];
  /** the rig's world: the map's WorldModel (useModel) and its probe */
  private modelOf: ((ctx: SimContext) => WorldModel) | null = null;
  private rigWorld: RigWorld | null = null;
  /** the body policy the view draws enemies by (rules/visibility.ts, D26; the page sets it from ?vis= before
   *  useModel) */
  visibility: BodyPolicy = VISIBILITY.body;
  /** the view's visibility shares (render/gate.ts, task VR): `marks` hides an enemy's marks and `body(i)` its body;
   *  under the `eye` policy (CL-Q7's anti-peek gate) enemies the player's eye does not see fade out. Made by useModel */
  vis: Visibility | null = null;
  /** the marks' gate (the tools read its shares and times); null before useModel */
  get gate(): InfoGate | CameraGate | null { return this.vis?.marks ?? null; }
  /** FOV offset in degrees (player setting, -10..+12) */
  fovOffset = 0;
  pixelScale = 1; // CSS pixels per internal pixel (integer)
  /** aimed combat: the crosshair's ground point (main.ts sampleInput). `on` also shows the crosshair. The view draws no
   *  mark there (AR): the crosshair carries the shot's feedback */
  aim = { x: 0, z: 0, on: false };
  /** third person (R3, decision B): where the player's own Pokémon is while the view has left it (looking up), for the
   *  HUD's edge cue (ui.selfCue); null while it is in frame */
  selfCue: OffFrameCue | null = null;
  readonly px = new PixelLayer();
  private ambientAcc = 0;
  // animation controller state for the player
  // attack timeline: the pre-hit frames are fitted into the sim's wind-up so the HitFrame lands
  // on the release; the recovery is shortened so long source clips never hold up movement
  private pAnim: { state: AnimState; start: number; until: number; wind: number; hitT: number; postScale: number } = { state: 'idle', start: 0, until: 0, wind: 0, hitT: 0, postScale: 1 };
  private deadAt = -1;
  private lastHp = -1;
  /** captures and diagnostics: hide layers (the creatures, the player's own Pokémon, the ground overlays) */
  debugHide = { actors: false, player: false, overlays: false };
  /** the rig reads the world through the sim's seam and the map's model (`modelOf`: the scene's map, render/threeload.ts);
   *  the visibility shares start here, under `visibility` */
  useModel(modelOf: (ctx: SimContext) => WorldModel) {
    this.modelOf = modelOf; this.rigWorld = null; this.vis = new Visibility(this.visibility);
  }
  /** the instance lists this frame's render() filled for the three.js scene (render/threehost.ts ThreeFrame); made on
   *  first use (threeFrame) */
  frame3: ThreeFrame | null = null;
  private fxVersion = 0;
  /** this frame's signals (render/signalfill.ts) and the page's transient signal marks
   *  (telegraph and line events) */
  readonly sig = new SignalList();
  private sigT: SignalTransient[] = [];
  /** how signals look: the player's team colours and pulse choice, the look block (main.ts sets it from Settings) */
  signalStyle: ThreeFrame['signalStyle'] = { palettes: teamPalettes('standard'), pulse: true, look: SIGNAL_LOOK };
  /** ?signalcheck (tools/three-signal.mjs, I2c): one mark of every scene kind 4 m ahead of the lens, facing it, at full
   *  strength, and where each one's coloured stroke falls on screen (signalProbe) */
  signalCheck = false;
  private checkPts: { kind: SignalKind; at: [number, number, number] }[] = [];
  signalProbe(): { kind: SignalKind; x: number; y: number }[] {
    return this.checkPts.flatMap((c) => { const p = this.project(...c.at); return p ? [{ kind: c.kind, x: Math.round(p[0]), y: Math.round(p[1]) }] : []; });
  }
  /** where the own Pokémon's sight point falls on screen (the silhouette's check, tools/three-signal.mjs) */
  subjectProbe(): [number, number] | null { const p = this.project(...this.cam3.subject); return p ? [Math.round(p[0]), Math.round(p[1])] : null; }
  private fillCheck() {
    const c = this.cam3, sy = Math.sin(c.yaw), cy = Math.cos(c.yaw), sp = Math.sin(c.pitch), cp = Math.cos(c.pitch);
    const fwd = [cp * sy, -sp, cp * cy], right = [-cy, 0, sy], up = [sp * sy, cp, sp * cy];
    const kinds = (SIGNAL_KINDS as readonly SignalKind[]).filter((k) => SIGNALS[k].face !== 'dom' && SIGNALS[k].shape !== 'silhouette');
    this.checkPts = [];
    kinds.forEach((k, j) => {
      // two rows of five below the screen's centre, clear of the check's own cards (render/three/view.ts)
      const col = (j % 5) - 2, row = Math.floor(j / 5), R0 = 0.65;
      const at = [0, 1, 2].map((a) => c.eye[a] + fwd[a] * 5 + right[a] * col * 1.6 - up[a] * (0.8 + row * 1.5)) as [number, number, number];
      this.sig.push(k, undefined, at[0], at[1], at[2], R0, { face: 1 });
      // a point on the coloured stroke (render/three/signals.ts, the provisional widths): a bracket's corner; inside a
      // notched rim's tooth (0.05 rad: the rim at 0.989); a doubled stroke's outer half, clear of its seam; else the middle
      // the stroke band is [rim − keyline − stroke, rim − keyline] in the look in use (the sheet varies the keyline)
      const L = this.signalStyle.look, mid = (rim: number) => rim - L.keyline - L.stroke / 2;
      const notch = 1 - ((0.05 * 12) / (2 * Math.PI)) * 0.12, bracketRim = 1 - ((Math.atan2(0.75, 0.9) * 12) / (2 * Math.PI) % 1) * 0.12;
      const u = SIGNALS[k].shape === 'bracket' ? [mid(bracketRim), 0.75] : SIGNALS[k].side === 'hostile' ? [mid(notch) * Math.cos(0.05), mid(notch) * Math.sin(0.05)]
        : SIGNALS[k].side === 'neutral' ? [1 - L.keyline - L.stroke * 0.22, 0] : [mid(1), 0];
      this.checkPts.push({ kind: k, at: [0, 1, 2].map((a) => at[a] + right[a] * u[0] * R0 + up[a] * u[1] * R0) as [number, number, number] });
    });
  }
  /** the look sheet's dev pattern for telegraphs (?sigpat=) */
  telegraphPattern: Pattern | undefined;
  /** the damage numbers the overlay draws: in the 3D view a number on an enemy the eye no longer sees is left out */
  numsShown(): readonly Num[] {
    return !this.gate ? this.nums : this.nums.filter(markShown);
  }
  readonly cam3: ThreeCamera = { eye: [0, 0, 0], yaw: Math.PI, pitch: 0, fov: 1, near: 0.3, far: 240, spriteStep: 0, leanFrom: 0, feet: [0, 0, 0], subject: [0, 0.7, 0] };

  /** `canvas`: the page's canvas, under the scene's (render/threeload.ts): it takes the input, and its size sets the
   *  projection and the pixel scale the HUD reads (resize). Nothing is drawn on it */
  constructor(readonly canvas: HTMLCanvasElement) {}

  /** Upload a creature's atlas
 (baked or imported) and give it an instance batch. The art loader calls it as each
   *  species' art arrives (assets/loader.ts). */
  addArt(id: string, art: CreatureArt) {
    this.putSheet(id, art, this.sheets.get(id)?.batch);
  }

  /** the shared placeholder art (made on first need) */
  private ph: CreatureArt | null = null;
  /** A species drawn before its art arrived: one nothing could know in advance (a dev parameter; a match's species are
   *  loaded before it starts). Its art is fetched now and it draws as a size-class placeholder until it arrives;
   *  undefined when the game has no art for it at all. */
  private sheetOf(id: string): SpriteSet | undefined {
    const s = this.sheets.get(id);
    if (s || !artLoader.has(id) || artLoader.failed.has(id)) return s;
    artLoader.request(id);
    this.ph ??= placeholderArt();
    this.putSheet(id, this.ph, undefined, true);
    return this.sheets.get(id);
  }

  private putSheet(id: string, art: CreatureArt, batch: InstanceBatch | undefined, placeholder = false) {
    const sp = SPECIES_BY_ID[id];
    batch ??= new InstanceBatch([4, 4, 4, 4, 4], sp?.boss || sp?.playable ? 4 : 128);
    // walk cadence: 1.6 frames per metre travelled, whatever the source's frame count
    const walk = art.clips.walk;
    const walkRate = (clipLength(walk) / Math.max(1, walk.durations.length)) * 1.6;
    this.sheets.set(id, { art, batch, tw: art.atlas.width, th: art.atlas.height, walkRate, placeholder, pull: new Float32Array(batch.cap), body: new Float32Array(batch.cap * 2), own: -1, ...this.sizedArt(id, art) });
  }

  /** visible size (rules/sizing.ts) under the current size rules: one multiplier per species, from its size class's
   *  visual target against the asset's own neutral reference pose (idle, facing the camera, frame 0; width-normalised
   *  when Wide), and the measured outline at that scale. Bosses keep their authored `sp.scale`, which `drawSprites`
   *  applies on top, so `size.scale` is 1 for them and nothing compounds. */
  private sizedArt(id: string, art: CreatureArt): Pick<SpriteSet, 'size' | 'outline'> {
    const sp = SPECIES_BY_ID[id];
    const size = speciesSizing(sp ?? { id, name: id, elements: [], stats: { hp: 0, atk: 0, def: 0, spa: 0, spd: 0, spe: 0 }, height: art.heightPx / TEXELS_PER_METRE, art: id, scale: 1 }, art.heightPx / TEXELS_PER_METRE, (art.widthPx ?? 0) / TEXELS_PER_METRE, this.sizeRules);
    return { size, outline: art.silhouette ? outlineOf(art.silhouette, size.scale * (sp?.scale ?? 1)) : undefined };
  }

  /** Draw with a run's size rules (ctx.rules.size): re-sizes every loaded sheet when they differ from the last ones.
   *  setStage and render call it, so a run started with ruleOverrides.size is drawn (and framed) as the sim sizes it */
  useSizeRules(size: SizeRules) {
    if (size === this.sizeRules) return;
    this.sizeRules = size;
    for (const [id, s] of this.sheets) Object.assign(s, this.sizedArt(id, s.art));
  }

  /** What the visible-size rule (rules/sizing.ts) submits for every loaded sheet: source extent and its
   *  provenance, class, target core, the asset's neutral reference core, the species multiplier, and the
   *  authored multiplier the draw call applies on top (bosses). For captures and reports. */
  sizes(): (SpeciesSizing & { authoredScale: number; submittedScale: number })[] {
    return [...this.sheets.values()].map((s) => {
      const authoredScale = SPECIES_BY_ID[s.size.id]?.scale ?? 1;
      return { ...s.size, authoredScale, submittedScale: s.size.scale * authoredScale };
    });
  }

  portrait(id: string): HTMLCanvasElement | undefined {
    return artLoader.portrait(id);
  }

  setStage(ctx: SimContext) {
    this.useSizeRules(ctx.rules.size);
    this.px.parts = [];
    this.parts.n = 0; this.dying = []; this.rib = []; this.rings = []; this.nums = [];
    this.gate?.reset();
    this.sigT.length = 0;
    this.camX = ctx.player.x; this.camY = ctx.player.y; this.camZ = ctx.player.z;
    this.rig.snapTo(ctx.player.x, ctx.player.y, ctx.player.z, this.rig.yaw);
  }

  /** The trainer was put somewhere else in the same stage (the next Pokémon after a hazard knockout): the camera cuts there. */
  snapCamera(ctx: SimContext) {
    this.camX = ctx.player.x; this.camY = ctx.player.y; this.camZ = ctx.player.z;
    this.rig.snapTo(ctx.player.x, ctx.player.y, ctx.player.z, this.rig.yaw);
  }

  /** a loaded creature sheet's draw facts (visible-size scale, walk cadence, outline) for the three.js scene */
  sheetInfo(id: string): ThreeSheet | undefined {
    const s = this.sheetOf(id);
    return s && !s.placeholder ? { scale: s.size.scale, walkRate: s.walkRate, outline: s.outline } : undefined;
  }

  /** the page canvas's size: `LINES` internal lines at an integer upscale (the HUD's projection and pixel scale) */
  resize(w: number, h: number, dpr: number) {
    void dpr;
    const target = LINES / Math.max(0.6, this.quality); // internal lines; more lines = a wider view at the same pixel size
    const scale = Math.max(1, Math.round(h / target));
    const iw = Math.max(1, Math.floor(w / scale)), ih = Math.max(1, Math.floor(h / scale));
    this.canvas.width = iw; this.canvas.height = ih;
    this.canvas.style.width = iw * scale + 'px'; this.canvas.style.height = ih * scale + 'px';
    this.canvas.style.imageRendering = 'pixelated';
    this.pixelScale = scale;
    this.width = iw * scale; this.height = ih * scale;
  }

  /** project() for markers that must always point somewhere: a point behind the lens is placed far off-screen in its
   *  bearing, so the HUD's edge arrow shows it (straight behind = the bottom edge) */
  projectEdge(x: number, y: number, z: number): [number, number] | null {
    const p = this.project(x, y, z);
    if (p) return p;
    const [ang] = bearingOf(this.rig.yaw, this.rig.px, this.rig.pz, x, z);
    return [this.width / 2 + Math.sin(ang) * 1e4, this.height / 2 - Math.cos(ang) * 1e4];
  }

  /** the ground under a page effect with no height of its own (render/ground.ts effectGround; ROADMAP F153, task X1a) */
  ground(ctx: SimContext, x: number, z: number): number { return effectGround(ctx, x, z); }

  /** turn the third-person camera: dyaw > 0 turns right, dpitch > 0 looks further down (radians) */
  look(dyaw: number, dpitch: number) {
    // the rig owns look input (render/rig3d.ts Rig3D.look)
    this.rig.look(dyaw, dpitch);
    this.yaw = this.rig.yaw;
  }

  /** the third-person view as it stands now (after this frame's look input); the host takes one per frame and aims every
   *  tick of the frame with it (render/hostframe.ts) */
  viewSample(): ViewSample { return this.rig.sample(this.width, this.height); }

  /** a new run: look north and put the rig on the Pokémon */
  resetView(ctx: SimContext) { this.yaw = Math.PI; this.rig.resetLook(); this.rig.snapTo(ctx.player.x, ctx.player.y, ctx.player.z, Math.PI); }

  /** the third-person aim point (ground, in the camera's yaw plane) for a view sample */
  chaseAim(ctx: SimContext, view: ViewSample): [number, number] {
    return chaseAim(view, ctx.player.x, ctx.player.z, view.aspect, (x, z) => ctx.world.height(x, z));
  }

  // ------------------------------------------------------------------ events -> fx
  handleEvents(ctx: SimContext, events: SimEvent[]) {
    const P = ctx.player;
    for (const e of events) {
      switch (e.t) {
        case 'hit': {
          // a hit on an enemy the player's eye does not see shows nothing (I2c, owner 2026-12-02 answer 1)
          if (!hitFeedbackShown(this.gate?.vis ?? null, e.enemy)) break;
          const fx = ELEMENT_FX[e.element] ?? ELEMENT_FX.plain;
          const big = e.crit || e.eff > 1;
          this.px.spawn(big ? 'impactBig' : 'impact', e.x, e.y - 0.3, e.z, 0, 0, 0, big ? 0.16 : 0.1, big ? 2 : 1, 0, 0);
          const n = e.crit ? 4 : 2;
          for (let k = 0; k < n; k++) this.px.spawn(fx[1 + (k % 2)], e.x, e.y - 0.3, e.z, rnd(-4, 4), rnd(2, 5), rnd(-4, 4), rnd(0.25, 0.45), 1, 14, rnd(-8, 8));
          if (this.nums.length < 50 && (e.crit || this.nums.length < 24 || Math.random() < 0.2)) {
            // the registry's variants carry a non-colour trait (rules/signals.ts damage), and the number remembers its
            // enemy so it hides with it
            const d = damageText(e.amount, e.crit, e.eff);
            this.nums.push({ x: e.x + rnd(-0.3, 0.3), y: e.y + 0.2, z: e.z, text: d.text, color: FEEDBACK_TONES.damage[d.variant], life: 0.75, size: d.scale, slot: e.enemy, share: this.gate?.vis[e.enemy] ?? 1 });
          }
          break;
        }
        case 'kill': {
          // an enemy fainting where the eye does not see it shows nothing (I2c)
          if (faintShare(ctx.enemies, this.gate?.vis ?? null, e.x, e.z) < 0.5) break;
          const sp = SPECIES[e.species];
          const set = this.sheets.get(sp.id);
          if (set && this.dying.length < 120) this.dying.push({ sp: sp.id, x: e.x, y: e.y, z: e.z, dir: 0, frame: 0, t: 0, scale: sp.scale ?? 1 });
          const fx = ELEMENT_FX[e.element] ?? ELEMENT_FX.plain;
          for (let k = 0; k < 5; k++) this.px.spawn('dust', e.x + rnd(-0.4, 0.4), e.y + 0.3, e.z + rnd(-0.4, 0.4), rnd(-2, 2), rnd(1, 3), rnd(-2, 2), rnd(0.3, 0.5), 1, 2);
          for (let k = 0; k < 3; k++) this.px.spawn(fx[1], e.x, e.y + 0.5, e.z, rnd(-3, 3), rnd(3, 6), rnd(-3, 3), rnd(0.35, 0.6), 1, 12, rnd(-6, 6));
          break;
        }
        case 'windup': this.playerAttack(e.archetype, e.dur); break;
        case 'cast': {
          this.shotDraw.cast(ctx, e);
          this.castFx(ctx, e); if (this.pAnim.until < this.time || this.pAnim.state === 'hurt') this.playerAttack(e.archetype, 0);
          // Phase 3: device aim assistance bent this cast (stick / touch): a brief ring under the enemy it bent to
          const a = e.assist, E = ctx.enemies;
          if (a !== undefined && E.alive[a]) this.rings.push({ x: E.x[a], z: E.z[a], r: E.radius[a] + 0.4, c: [0.6, 0.9, 1], life: 0.25, max: 0.25, kind: 2, grow: false });
          break;
        }
        case 'beam': {
          // Phase 2C: a spatial beam is drawn exactly where the sim traced it (muzzle to where its core stopped); a planar
          // one at the partner's chest
          const y1 = e.y1 ?? P.y + 0.8, y2 = e.y2 ?? y1;
          const bfx = ELEMENT_FX[e.element] ?? ELEMENT_FX.plain;
          if (e.y1 !== undefined && ctx.rules.aim.crosshairLine) {
            // D51 (task AC): the beam runs along the crosshair's line; it is drawn from the mouth, easing onto that line
            // (render/shotdraw.ts), a ribbon per piece
            const pts = this.shotDraw.beam(ctx, e);
            for (let k = 0; k + 1 < pts.length; k++) {
              const a = pts[k], b = pts[k + 1];
              this.rib.push({ ax: a[0], ay: a[1], az: a[2], bx: b[0], by: b[1], bz: b[2], w: e.width * 1.2, c: ELC[e.element], life: e.life + 0.1, max: e.life + 0.1 });
              for (let q = 0; q < Math.max(1, Math.round(12 / (pts.length - 1))); q++) { const t = Math.random(); this.px.spawn(bfx[1 + (q % 2)], a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t, rnd(-1, 1), rnd(0, 2), rnd(-1, 1), rnd(0.3, 0.5), 1, 0, rnd(-6, 6)); }
            }
          } else {
            this.rib.push({ ax: e.x1, ay: y1, az: e.z1, bx: e.x2, by: y2, bz: e.z2, w: e.width * 1.2, c: ELC[e.element], life: e.life + 0.1, max: e.life + 0.1 });
            for (let k = 0; k < 12; k++) { const t = Math.random(); this.px.spawn(bfx[1 + (k % 2)], e.x1 + (e.x2 - e.x1) * t, y1 + (y2 - y1) * t, e.z1 + (e.z2 - e.z1) * t, rnd(-1, 1), rnd(0, 2), rnd(-1, 1), rnd(0.3, 0.5), 1, 0, rnd(-6, 6)); }
          }
          // it met cover: a puff where the core stopped
          if (e.why === 'world') { this.px.spawn('impact', e.x2, y2, e.z2, 0, 0, 0, 0.12, 1, 0, 0); for (let k = 0; k < 4; k++) this.px.spawn(bfx[1], e.x2, y2, e.z2, rnd(-2, 2), rnd(0, 2), rnd(-2, 2), 0.25, 1, 10, rnd(-6, 6)); }
          break;
        }
        case 'chain': {
          const pts = e.pts;
          for (let k = 0; k + 3 < pts.length; k += 2) {
            const ax = pts[k], az = pts[k + 1], bx = pts[k + 2], bz = pts[k + 3];
            const ay = this.ground(ctx, ax, az) + 0.9, by = this.ground(ctx, bx, bz) + 0.9;
            // jagged: 3 sub-segments
            let px = ax, py = ay, pz = az;
            for (let s = 1; s <= 3; s++) {
              const t = s / 3;
              const nx = ax + (bx - ax) * t + (s < 3 ? rnd(-0.5, 0.5) : 0), ny = ay + (by - ay) * t + (s < 3 ? rnd(-0.4, 0.4) : 0), nz = az + (bz - az) * t + (s < 3 ? rnd(-0.5, 0.5) : 0);
              this.rib.push({ ax: px, ay: py, az: pz, bx: nx, by: ny, bz: nz, w: 0.22, c: ELC[e.element], life: 0.22, max: 0.22 });
              px = nx; py = ny; pz = nz;
            }
          }
          break;
        }
        case 'ring':
          // an element ring on enemies the eye does not see (a healer's pulse, an overload) shows nothing (I2c)
          if (!reactionShown(ctx, this.gate?.vis ?? null, e.x, e.z, e.r)) break;
          this.rings.push({ x: e.x, z: e.z, r: e.r, c: ELC[e.element], life: e.life, max: e.life, kind: 1, grow: true }); break;
        case 'react': {
          // a reaction on enemies the eye does not see shows nothing (I2c)
          if (!reactionShown(ctx, this.gate?.vis ?? null, e.x, e.z, e.r)) break;
          const RC: Record<string, [number, number, number]> = { steam: [0.95, 0.97, 1], freeze: [0.6, 0.95, 1], shatter: [0.8, 1, 1], conduct: [1, 0.92, 0.25], overload: [1, 0.55, 0.2], cancel: [0.8, 0.8, 0.85] };
          const c = RC[e.kind] ?? [1, 1, 1];
          this.rings.push({ x: e.x, z: e.z, r: Math.max(1, e.r), c, life: e.deep ? 0.5 : 0.3, max: e.deep ? 0.5 : 0.3, kind: 1, grow: true });
          if (e.deep || e.kind === 'shatter') {
            const label = e.kind[0].toUpperCase() + e.kind.slice(1) + (e.n > 1 ? ' ×' + e.n : '');
            if (this.nums.length < 60) this.nums.push({ x: e.x, y: this.ground(ctx, e.x, e.z) + 2.2, z: e.z, text: label, color: '#' + c.map((v) => Math.round(Math.min(1, v) * 255).toString(16).padStart(2, '0')).join(''), life: 0.9, size: 1.15 });
          }
          if (e.kind === 'shatter' || e.kind === 'freeze') for (let k = 0; k < 8; k++) this.px.spawn('snow', e.x + rnd(-0.5, 0.5), this.ground(ctx, e.x, e.z) + 0.6, e.z + rnd(-0.5, 0.5), rnd(-2, 2), rnd(1, 3), rnd(-2, 2), 0.5, 1);
          break;
        }
        case 'block': this.rings.push({ x: e.x, z: e.z, r: 0.9, c: [0.85, 0.92, 1], life: 0.2, max: 0.2, kind: 1, grow: true }); break;
        case 'telegraph':
          // an area attack's warning as a signal (I2c)
          this.sigT.push({ kind: e.hostile ? 'telegraph' : 'own-telegraph', variant: e.hostile ? 'area' : undefined, x: e.x, z: e.z, r: e.r, life: e.life, max: e.life });
          break;
        case 'line': {
          // a line attack's warning as a signal strip (I2c): centred on the line, its half-length along it
          const dx = e.x2 - e.x1, dz = e.z2 - e.z1, L = Math.hypot(dx, dz) || 1;
          this.sigT.push({ kind: 'telegraph', variant: 'line', x: (e.x1 + e.x2) / 2, z: (e.z1 + e.z2) / 2, r: e.width, len: L / 2, rot: Math.atan2(dz, dx), life: e.life, max: e.life });
          break;
        }
        case 'smite': {
          const y = this.ground(ctx, e.x, e.z);
          this.rib.push({ ax: e.x, ay: y + 14, az: e.z, bx: e.x, by: y, bz: e.z, w: 0.9, c: ELC[e.element], life: 0.3, max: 0.3 });
          this.rings.push({ x: e.x, z: e.z, r: 2.4, c: ELC[e.element], life: 0.4, max: 0.4, kind: 1, grow: true });
          break;
        }
        case 'evolveEnd':
          for (let k = 0; k < 70; k++) { const a = rnd(0, TAU); this.px.spawn(k % 3 ? 'star' : 'impact', P.x, P.y + 1, P.z, Math.cos(a) * rnd(2, 9), rnd(1, 9), Math.sin(a) * rnd(2, 9), rnd(0.6, 1.2), 1, 4, rnd(-5, 5)); }
          this.rings.push({ x: P.x, z: P.z, r: 7, c: [1, 1, 1], life: 0.8, max: 0.8, kind: 1, grow: true });
          break;
        case 'playerHurt':
          this.nums.push({ x: P.x, y: P.y + 2, z: P.z, text: '-' + Math.round(e.amount), color: '#ff5a5a', life: 0.8, size: 1.1 });
          break;
        case 'heal':
          if (e.amount >= 2) this.nums.push({ x: P.x, y: P.y + 2.2, z: P.z, text: '+' + Math.round(e.amount), color: '#7dff8a', life: 0.8, size: 1 });
          break;
        case 'dash':
          for (let k = 0; k < 8; k++) this.px.spawn('dust', P.x, P.y + 0.2, P.z, rnd(-2, 2), rnd(0, 2), rnd(-2, 2), 0.35, 1);
          break;
        case 'jump':
          for (let k = 0; k < 5; k++) this.px.spawn('dust', P.x, P.y + 0.1, P.z, rnd(-2, 2), rnd(0.5, 1.5), rnd(-2, 2), 0.3, 1);
          break;
        case 'stageStart':
          this.setStage(ctx);
          break;
        case 'shotEnd':
          // a spatial shot met cover (a wall, a cliff face, a deck) or ran out of reach: a puff where it stopped
          if (e.why === 'world') { const sfx = ELEMENT_FX[e.element] ?? ELEMENT_FX.plain; this.px.spawn('impact', e.x, e.y, e.z, 0, 0, 0, 0.1, 1, 0, 0); for (let k = 0; k < 3; k++) this.px.spawn(sfx[1], e.x, e.y, e.z, rnd(-2, 2), rnd(0, 2), rnd(-2, 2), 0.25, 1, 10, rnd(-6, 6)); }
          break;
        case 'deflect': case 'parry':
          this.rings.push({ x: e.x, z: e.z, r: 1.6, c: [1, 1, 1], life: 0.25, max: 0.25, kind: 1, grow: true });
          break;
        case 'push':
          // a push that moved it: a white burst; too heavy: a grey "clunk" ring and a word
          if (!e.ok && this.nums.length < 50 && Math.random() < 0.5) this.nums.push({ x: e.x, y: this.ground(ctx, e.x, e.z) + 2, z: e.z, text: 'too heavy', color: '#c8ccd8', life: 0.6, size: 0.8 });
          if (e.combined && this.nums.length < 50) this.nums.push({ x: e.x, y: this.ground(ctx, e.x, e.z) + 2.2, z: e.z, text: 'combined!', color: '#ffffff', life: 0.8, size: 0.9 });
          this.rings.push({ x: e.x, z: e.z, r: e.ok ? (e.combined ? 2.2 : 1.4) : 1.0, c: e.ok ? [1, 1, 1] : [0.45, 0.45, 0.5], life: 0.25, max: 0.25, kind: 1, grow: e.ok });
          break;
        case 'bodyHit':
          if (e.amount > 0.5 && this.nums.length < 50) this.nums.push({ x: e.x + rnd(-0.3, 0.3), y: e.y + 0.3, z: e.z, text: String(Math.round(e.amount)), color: e.eff > 1 ? '#ff8f5a' : e.eff < 1 ? '#b8c0cc' : '#e8dcc0', life: 0.7, size: 1 });
          for (let k = 0; k < 3; k++) this.px.spawn('rockChunk', e.x, e.y, e.z, rnd(-2, 2), rnd(1, 3), rnd(-2, 2), 0.4, 1, 9, rnd(-6, 6));
          break;
        case 'break':
          for (let k = 0; k < 10 + e.r * 10; k++) this.px.spawn(k % 3 ? 'rockChunk' : 'dust', e.x + rnd(-e.r, e.r), this.ground(ctx, e.x, e.z) + rnd(0.2, 1.2), e.z + rnd(-e.r, e.r), rnd(-4, 4), rnd(2, 6), rnd(-4, 4), 0.7, 1, 14, rnd(-8, 8));
          this.rings.push({ x: e.x, z: e.z, r: e.r * 2.2, c: [0.85, 0.75, 0.55], life: 0.35, max: 0.35, kind: 1, grow: true });
          break;
        case 'spark':
          this.rings.push({ x: e.x, z: e.z, r: 1.4, c: [1, 0.95, 0.3], life: e.life, max: e.life, kind: 2, grow: false });
          for (let k = 0; k < 4; k++) this.px.spawn('spark', e.x + rnd(-0.5, 0.5), this.ground(ctx, e.x, e.z) + rnd(0.5, 1.2), e.z + rnd(-0.5, 0.5), rnd(-1, 1), rnd(0.5, 1.5), rnd(-1, 1), 0.3, 1);
          break;
        case 'brace':
          this.rings.push({ x: P.x, z: P.z, r: 1.3, c: [0.55, 0.8, 1], life: 0.2, max: 0.2, kind: 1, grow: true });
          break;
        case 'tag': {
          // a white puff where the Pokémon swap places
          this.rings.push({ x: P.x, z: P.z, r: 1.6, c: [1, 1, 1], life: 0.3, max: 0.3, kind: 1, grow: true });
          for (let k = 0; k < 8; k++) this.px.spawn('dust', P.x + rnd(-0.5, 0.5), P.y + 0.4, P.z + rnd(-0.5, 0.5), rnd(-3, 3), rnd(1, 3), rnd(-3, 3), rnd(0.3, 0.5), 1, 2);
          break;
        }
        case 'tagAction':
          if (this.nums.length < 60) this.nums.push({ x: P.x, y: P.y + 2.2, z: P.z, text: (MOVE_NAMES[e.key] ?? e.key) + '!', color: '#9fe7ff', life: 0.9, size: 1 });
          break;
        case 'ability':
          if (!hitFeedbackShown(this.gate?.vis ?? null, e.enemy)) break;
          if (this.nums.length < 60) this.nums.push({ x: e.x, y: this.ground(ctx, e.x, e.z) + 2.4, z: e.z, text: e.name + '!', color: '#fff3a0', life: 1.1, size: 0.9, slot: e.enemy, share: this.gate?.vis[e.enemy] ?? 1 });
          break;
      }
    }
  }

  private castFx(ctx: SimContext, e: Extract<SimEvent, { t: 'cast' }>) {
    const c = ELC[e.element];
    const P = ctx.player;
    const y = P.y + 0.7;
    // Phase 2B: a spatial cast leaves from its real muzzle: a small flash there. D51 (task AC): a cast along the crosshair's
    // line is drawn from the mouth (render/shotdraw.ts), so its flash is there
    if (e.o) {
      const sfx = ELEMENT_FX[e.element] ?? ELEMENT_FX.plain;
      const o = e.o.line ? mouthPoint(ctx, ...lineHeading(e.o.o, e.o.t, ctx.player.facing)) : e.o.o;
      this.px.spawn('impact', o[0], o[1], o[2], 0, 0, 0, 0.08, 1, 0, 0); for (let k = 0; k < 3; k++) this.px.spawn(sfx[1], o[0], o[1], o[2], rnd(-1, 1), rnd(-0.5, 1), rnd(-1, 1), 0.18, 1, 0, rnd(-6, 6));
    }
    switch (e.archetype) {
      case 'strike': {
        const ty = this.ground(ctx, e.tx, e.tz) + 0.6;
        this.rings.push({ x: e.tx, z: e.tz, r: 1.7, c, life: 0.18, max: 0.18, kind: 1, grow: true });
        const a = Math.atan2(e.tx - e.x, e.tz - e.z);
        const sfx = ELEMENT_FX[e.element] ?? ELEMENT_FX.plain; this.px.spawn('impactBig', e.tx, ty, e.tz, 0, 0, 0, 0.12, 2); for (let k = -2; k <= 2; k++) { const b = a + k * 0.3; this.px.spawn(sfx[1], e.tx, ty, e.tz, Math.sin(b) * 6, rnd(0, 1), Math.cos(b) * 6, 0.22, 1, 0, rnd(-6, 6)); }
        break;
      }
      case 'cone': {
        const a = Math.atan2(e.tx - e.x, e.tz - e.z);
        const cfx = ELEMENT_FX[e.element] ?? ELEMENT_FX.plain; for (let k = 0; k < 22; k++) { const b = a + rnd(-0.8, 0.8); const sp = rnd(7, 14); this.px.spawn(k % 3 ? cfx[1] : cfx[0], e.x, y, e.z, Math.sin(b) * sp, rnd(-0.5, 1.5), Math.cos(b) * sp, rnd(0.35, 0.55), 1, 0, rnd(-6, 6)); }
        break;
      }
      case 'aura':
        this.rings.push({ x: P.x, z: P.z, r: 3, c, life: 0.3, max: 0.3, kind: 1, grow: false });
        const afx = ELEMENT_FX[e.element] ?? ELEMENT_FX.plain; for (let k = 0; k < 5; k++) { const a = rnd(0, TAU); this.px.spawn(afx[1], P.x + Math.cos(a) * 2.6, y, P.z + Math.sin(a) * 2.6, 0, rnd(1, 3), 0, 0.4, 1, 0, rnd(-4, 4)); }
        break;
      case 'buff': case 'weather':
        const wfx = ELEMENT_FX[e.element] ?? ELEMENT_FX.plain; for (let k = 0; k < 20; k++) { const a = rnd(0, TAU); this.px.spawn(wfx[1 + (k % 2)], P.x + Math.cos(a), P.y + 0.2, P.z + Math.sin(a), 0, rnd(3, 6), 0, 0.8, 1, 0, rnd(-4, 4)); }
        break;
      case 'dash':
        const dfx = ELEMENT_FX[e.element] ?? ELEMENT_FX.plain; for (let k = 0; k < 8; k++) this.px.spawn(dfx[1], P.x, y, P.z, rnd(-1, 1), rnd(0, 1), rnd(-1, 1), 0.4, 1, 0, rnd(-6, 6));
        break;
    }
  }

  // ------------------------------------------------------------------ frame
  render(ctx: SimContext, alpha: number, dt: number, simDt: number) {
    this.time += dt;
    this.shotDraw.frame(ctx);
    this.useSizeRules(ctx.rules.size);
    const P = ctx.player;
    // the own Pokémon's feet as drawn (render/drawnfeet.ts): between the last two ticks, or with task TW3's "Draw at the
    // frame's moment" (rules/camx.ts CAMX.predict) the latest tick carried forward. Its picture, shadow, ring, signals and
    // the camera read this one point
    const [px, py, pz] = drawnFeet(P, alpha, this.rig.x.on && this.rig.x.predict, (x, z, y) => ctx.world.support(x, z, y), this.feetNow);
    // over open air (a chasm: sim/hazards.ts) the camera stays at the height of the last safe ground and watches the fall,
    // instead of diving into the chasm after the Pokémon
    const overVoid = ctx.rules.hazards.enabled && ctx.world.support(px, pz, py) === -Infinity;
    const cy = overVoid ? Math.max(py, P.safeY) : py;
    // third person: the rig orbits the Pokémon (mouse / right stick), on CL's law: the law from the anatomy table, the
    // sprite's measured outline as drawn (render/framing.ts; the size class's fallback without art) and the framing source
    // (a Pokémon's own row, when it has one), the world through the sim's seam (render/rig3d.ts). No screen shake: the
    // lens is the crosshair ray's origin
    const rig = this.rig;
    const outline = this.sheets.get(P.species.id)?.outline;
    const an = anatomyOf(P.species, ctx.rules), model = this.modelOf?.(ctx);
    // task TW3: the experiment camera (rules/camx.ts) probes the world by gameplay properties, and reads the body's radius
    const camx = rig.x.on;
    this.rigWorld = model ? rigWorldFor(ctx, model, this.rigWorld, camx) : null;
    rig.update({ dt, x: px, y: cy, z: pz, grounded: P.pgrounded && P.grounded, eye: an.eye.up, height: an.height, outline: outline ?? classOutline(chaseSubject(ctx).visual), law: lawFor(P.species.id), lookYaw: 0, lookPitch: 0, probe: this.rigWorld, ...(camx ? { radius: partnerFootprint(P.species, ctx.rules) || an.height / 3, ...(this.airFeet ? { support: ctx.world.supportAt(px, cy, pz) } : {}), ...(this.airFeet && rig.x.fall.on ? { fall: { vy: overVoid ? 0 : P.vy, gravity: ctx.rules.player.gravity, under: (x: number, y: number, z: number) => ctx.world.supportAt(x, y, z) } } : {}) } : {}) }, { pitchRange: lookPitchRange(), fovOffset: this.fovOffset });
    // the drawn sprite's height (idle frame x the species' visible-size scale), for the off-frame cue's points
    const pSet = this.sheets.get(P.species.id), f0 = pSet?.art.clips.idle?.frames[0]?.[0];
    this.yaw = rig.yaw; this.pitch = rig.viewPitch; this.dist = rig.boomUsed;
    const fov = rig.fov;
    const [fx, fz] = rig.forward();
    this.eye = [rig.eye[0], rig.eye[1], rig.eye[2]];
    this.camX = rig.px; this.camY = rig.py; this.camZ = rig.pz;
    const near = rig.near, far = 240;
    this.subjectH = f0 ? (f0.h / TEXELS_PER_METRE) * (pSet ? pSet.size.scale : 1) : 1.1;
    // R2: the basis from the yaw, not lookAt's world up (degenerate at a vertical view): the view looks from the eye along
    // (yaw, pitch), and stays orthonormal past the old envelope
    mat4.viewYawPitch(this.V, this.eye, this.yaw, this.pitch);
    mat4.perspective(this.P, fov, this.width / this.height, near, far);
    mat4.mul(this.VP, this.P, this.V);
    this.right = [this.V[0], this.V[4], this.V[8]];
    this.up = [this.V[1], this.V[5], this.V[9]];
    this.fwd = [fx, 0, fz];
    // the off-frame cue looks at the Pokémon as drawn: feet, middle and head of its sprite
    this.selfCue = offFrameCue(this.rig.sample(this.width, this.height), [[px, py, pz], [px, py + this.subjectH / 2, pz], [px, py + this.subjectH, pz]]);
    const c3 = this.cam3;
    c3.eye[0] = this.eye[0]; c3.eye[1] = this.eye[1]; c3.eye[2] = this.eye[2];
    c3.yaw = this.yaw; c3.pitch = this.pitch; c3.fov = fov; c3.near = near; c3.far = far;
    c3.spriteStep = this.rig.spriteStep; c3.leanFrom = this.leanFrom();
    c3.feet[0] = px; c3.feet[1] = py; c3.feet[2] = pz;
    { const o = this.rig.origin; c3.subject[0] = o[0]; c3.subject[1] = o[1]; c3.subject[2] = o[2]; }
    // task TW3: the experiment camera's fade rule and the silhouette's strength (absent with the flag off: today's)
    if (this.rig.x.on) { c3.tac = 1; c3.conceal = this.rig.x.conceal; c3.sil = this.rig.silhouette; } else { delete c3.tac; delete c3.conceal; delete c3.sil; }
    this.fill3(ctx, alpha, dt, simDt, px, py, pz, fx, fz);
    this.ageNums(dt);
  }

  /** the instance lists handed to the three.js scene (frame3), made on first use: the scene's `prepare` reads the
   *  effects' atlas from it before the first frame fills it (task SM-D) */
  threeFrame(): ThreeFrame {
    const L = (b: InstanceBatch) => ({ data: b.data, count: b.count });
    return this.frame3 ?? (this.frame3 = { sprites: new Map(), xray: null, decals: L(this.decals), decalsTop: L(this.decalsTop), fx: L(this.px.fx), fxAtlas: this.px.fxAtlas.canvas, fxSmooth: this.px.smooth.canvas, fxVersion: this.fxVersion, glows: L(this.glows), ribbons: L(this.ribbons), signals: { data: this.sig.data, count: this.sig.count }, signalStyle: this.signalStyle });
  }

  /** fill every instance list (sprites, decals, pixel effects, glows, ribbons, signals) and hand them to the three.js
   *  scene (frame3) */
  private fill3(ctx: SimContext, alpha: number, dt: number, simDt: number, px: number, py: number, pz: number, fx: number, fz: number) {
    const sk = skyFor(artKey(ctx));
    const view: StageView = { x: this.eye[0], z: this.eye[2], r: chaseViewR(sk.fogFar), fx, fz };
    // every particle a frame makes (weather, air, fire, steam, trails) is made on the sim's clock, the one the particles
    // age on: a frame without sim time (a pause, the end screen) makes none (QM8)
    this.px.held = simDt <= 0;
    if (ctx.weather.element === 'tide' && this.quality > 0) {
      for (let k = 0; k < Math.min(12, Math.ceil(simDt * 260)); k++) {
        const x = this.camX + rnd(-15, 15), z = this.camZ + rnd(-11, 13);
        this.px.spawn('drop', x, ctx.world.height(x, z) + rnd(5, 9), z, 0.6, -14, 0.3, 0.55, 1, 0);
      }
    }
    if (this.gate) {
      // in view: the enemy's middle inside the frame, with a margin (clip space, this frame's view-projection)
      const E = ctx.enemies, M = this.VP;
      this.gate.update(ctx, dt, (i) => {
        const x = E.x[i], y = E.y[i] + E.tall[i] * 0.5, z = E.z[i];
        const w = M[3] * x + M[7] * y + M[11] * z + M[15];
        if (w <= 0.05) return false;
        const cx = (M[0] * x + M[4] * y + M[8] * z + M[12]) / w, cy = (M[1] * x + M[5] * y + M[9] * z + M[13]) / w;
        return cx > -1.25 && cx < 1.25 && cy > -1.35 && cy < 1.35;
      }, this.eye);
      // the DOM marks on enemies follow their enemy's share while it lives, then keep the last one (I2c)
      for (const n of this.nums) latchShare(n, E.alive, this.gate.vis);
    }
    this.drawSprites(ctx, alpha, px, py, pz, dt, simDt, view);
    this.fillDecals(ctx, alpha, dt, simDt, px, py, pz);
    // the signals (I2c): the registry's kinds from sim state, the gate and the transients
    for (let k = this.sigT.length - 1; k >= 0; k--) { const t = this.sigT[k]; t.life -= dt; if (t.life <= 0) this.sigT.splice(k, 1); }
    { const W = ctx.world;
      fillSignals(ctx, { gate: this.gate?.vis ?? null, alpha, px, py, pz, height: (x, z, r) => (r === undefined ? this.ground(ctx, x, z) : W.height(x, z, r)), transients: this.sigT, telegraphPattern: this.telegraphPattern, cx: this.camX, cz: this.camZ }, this.sig);
      if (this.signalCheck) this.fillCheck(); }
    this.px.update(simDt);
    this.px.beginFx();
    this.queuePixelFx(ctx, alpha);
    this.px.queueParticles(this.eye, 0.55);
    this.parts.update(simDt);
    this.ambient(ctx, simDt);
    this.px.held = false; // an event's particles (handleEvents) come from a tick: always made
    this.fillGlows(ctx, alpha);
    this.fillRibbons(dt);
    const L = (b: InstanceBatch) => ({ data: b.data, count: b.count });
    const f = this.threeFrame();
    f.sprites.clear();
    for (const [id, s] of this.sheets) if (s.batch.count && !s.placeholder) f.sprites.set(id, { ...L(s.batch), pull: s.pull, body: s.body, ...(s.own >= 0 ? { own: s.own } : {}) });
    let silId = '';
    if (this.silSheet) for (const [id, s] of this.sheets) if (s === this.silSheet) silId = id;
    f.xray = silId ? { id: silId, data: this.silData, pull: this.silPull, body: this.silBody } : null;
    f.decals = L(this.decals); f.decalsTop = L(this.decalsTop); f.fx = L(this.px.fx); f.glows = L(this.glows); f.ribbons = L(this.ribbons);
    f.fxAtlas = this.px.fxAtlas.canvas; f.fxVersion = this.fxVersion; f.fxSmooth = this.px.smooth.canvas;
    f.signals = { data: this.sig.data, count: this.sig.count }; f.signalStyle = this.signalStyle;
  }

  /** damage numbers age */
  private ageNums(dt: number) {
    for (let i = this.nums.length - 1; i >= 0; i--) {
      const n = this.nums[i];
      n.life -= dt; n.y += dt * 1.6;
      if (n.life <= 0) this.nums.splice(i, 1);
    }
  }

  /** start the player's attack clip: `wind` seconds to the HitFrame (0 = start at the hit) */
  playerAttack(archetype: string, wind: number) {
    if (this.pAnim.state === 'hurt' && this.pAnim.until > this.time) return;
    const st = CAST_CLIP[archetype] ?? 'attack';
    const clip = this.sheets.get(this.playerId)?.art.clips[st];
    const len = clip ? clipLength(clip) : 0.3;
    const hitT = clip ? Math.min(hitTime(clip), len) : 0.12;
    const postLen = Math.max(0.05, len - hitT);
    const post = Math.min(postLen, 0.26);
    this.pAnim = { state: st, start: this.time, until: this.time + wind + post, wind, hitT, postScale: postLen / post };
  }
  /** clip time for the current attack at elapsed seconds e */
  private attackClipTime(e: number) {
    const A = this.pAnim;
    return e < A.wind ? (e / A.wind) * A.hitT : A.hitT + (e - A.wind) * A.postScale;
  }
  private playerId = '';

  private drawSprites(ctx: SimContext, alpha: number, px: number, py: number, pz: number, dt: number, simDt: number, view: StageView) {
    for (const s of this.sheets.values()) { s.batch.begin(); s.own = -1; }
    const E = ctx.enemies;
    const r2 = (view.r + 4) * (view.r + 4);
    const right = this.right;
    // the frame the last push() drew (row, frame, scale, procedural offset): read back for the player's own sprite
    let lastRow = 0, lastFrame = 0, lastScale = 1, lastDx = 0, lastDy = 0;
    const push = (id: string, x: number, y: number, z: number, scale: number, facing: number, state: AnimState, t: number, flash: number, dissolve: number, tint: number[], bias = 0, lift = 0, pull = 0, tall = 0) => {
      const set = this.sheetOf(id);
      if (!set) return;
      scale *= set.size.scale;
      const clip = set.art.clips[state];
      // the sprite sheet is drawn for a camera looking north (yaw PI); a camera at another yaw sees it rotated
      const dir = dirIndex(facing - (this.yaw - Math.PI));
      const row = clip.frames[dir] ?? clip.frames[0];
      const fi = Math.min(frameAt(clip, t), row.length - 1);
      const f = row[fi];
      lastRow = clip.frames[dir] ? dir : 0; lastFrame = fi; lastScale = scale;
      // procedural overlays for states the source didn't animate
      let dx = 0, dy = 0;
      // (the offsets are OVERLAY's: assets/measure.ts reserves the same reach in the third-person framing)
      if (clip.overlay === 'bob') dy = Math.floor((Math.sin(this.time * 4 + x) * 0.5 + 0.5) * 1.99) * OVERLAY.bob;
      else if (clip.overlay === 'lunge') { const k = Math.sin(Math.min(1, t / 0.25) * Math.PI) * OVERLAY.lunge; dx = (Math.sin(facing) * right[0] + Math.cos(facing) * right[2]) * k; dy = k * OVERLAY.lungeLift; }
      else if (clip.overlay === 'flash') flash = Math.max(flash, 0.7);
      else if (clip.overlay === 'dissolve') dissolve = Math.max(dissolve, Math.min(1, t / 0.6));
      else if (clip.overlay === 'sink') { const k = Math.min(1, t / 0.5); dy = -k * k * (f.h / TEXELS_PER_METRE) * scale * this.stretch; if (t < 0.1) flash = Math.max(flash, 0.8); }
      dy += lift;
      lastDx = dx; lastDy = dy;
      const o = set.batch.push();
      set.batch.data.set([x, y, z, scale, f.w, f.h, f.ax, f.ay, f.x / set.tw, f.y / set.th, (f.x + f.w) / set.tw, (f.y + f.h) / set.th, flash, dissolve, dx, bias, tint[0], tint[1], tint[2], dy], o);
      if (set.pull.length < set.batch.cap) { const g = new Float32Array(set.batch.cap); g.set(set.pull); set.pull = g; }
      set.pull[set.batch.count - 1] = this.cardPull(pull, x, y, z);
      if (set.body.length < set.batch.cap * 2) { const g = new Float32Array(set.batch.cap * 2); g.set(set.body); set.body = g; }
      set.body[(set.batch.count - 1) * 2] = pull; set.body[(set.batch.count - 1) * 2 + 1] = tall;
    };
    const leanFrom = this.leanFrom();
    for (let i = 0; i < E.hi; i++) {
      if (!E.alive[i] || this.debugHide.actors) continue;
      const x = E.px[i] + (E.x[i] - E.px[i]) * alpha, z = E.pz[i] + (E.z[i] - E.pz[i]) * alpha, y = E.py[i] + (E.y[i] - E.py[i]) * alpha;
      const ddx = x - view.x, ddz = z - view.z;
      if (ddx * ddx + ddz * ddz > r2) continue;
      const sp = SPECIES[E.species[i]];
      const set = this.sheetOf(sp.id);
      if (!set) continue;
      const roles = E.roles[i];
      let tint = [1, 1, 1];
      if (E.burn[i] > 0) tint = [1.15, 0.8, 0.6];
      else if (E.poison[i] > 0) tint = [0.9, 0.7, 1.1];
      else if (E.chill[i] > 0) tint = [0.7, 0.95, 1.2];
      else if (E.sleep[i] > 0 || E.stun[i] > 0) tint = [0.8, 0.8, 0.8];
      else if (E.confuse[i] > 0) tint = [1.1, 0.8, 1.05];
      // coats read as a tint on top (Soaked blue, Scorched orange, Chilled cyan, Charged yellow); frozen is ice
      if (E.frozen[i] > 0) tint = [0.62, 0.9, 1.45];
      else if (E.coat[i]) { const ct = COAT_TINT[E.coat[i]]; const k = E.coatDeep[i] === 2 ? 1 : 0.6; tint = [tint[0] * (1 + (ct[0] - 1) * k), tint[1] * (1 + (ct[1] - 1) * k), tint[2] * (1 + (ct[2] - 1) * k)]; }
      if (E.blind[i] > 0) tint = [tint[0] * 0.8, tint[1] * 0.8, tint[2] * 0.85];
      // the body's share (3D view, render/gate.ts): under the `eye` policy an enemy the player's eye does not see
      // dissolves away; under natural hiding (`camera`) it is whole, and the depth buffer hides what the world covers
      const seen = this.vis ? this.vis.body(i) : 1;
      if (seen <= 0) continue;
      const spawnFade = Math.max(E.spawnT[i] < 0.25 ? 1 - E.spawnT[i] / 0.25 : 0, 1 - seen);
      let flash = E.flash[i] > 0 ? 0.85 : 0;
      // animation state from the sim's state
      let state: AnimState = 'walk', t = E.animT[i] * set.walkRate;
      if (E.flash[i] > 0) { state = 'hurt'; t = 0.12 - E.flash[i]; }
      if (E.sleep[i] > 0) { state = 'sleep'; t = this.time; }
      if (sp.behaviour === 'charger' && E.state[i] === 1) { state = 'charge'; t = ctx.rules.enemy.chargeWindup - E.stateT[i]; flash = Math.max(flash, 0.4 + 0.4 * Math.sin(this.time * 30)); }
      else if (sp.behaviour === 'charger' && E.state[i] === 2) { state = 'attack'; t = 0.1; }
      const inGrass = E.hover[i] === 0 && ctx.world.inTallGrass(x, z);
      // task JL: the same card rule as the player's (render/airfeet.ts); a walker on the ground (no fall speed, no hover,
      // no lift left to ease) asks no support
      // task TW1-R: a walker standing on a top rises so its lowest drawn row ends at the top's front edge (edgeLift)
      const below = () => {
        const clip = set.art.clips[state], dir = dirIndex(E.facing[i] - (this.yaw - Math.PI)), row = clip.frames[dir] ? dir : 0;
        return belowAnchor(set.art.silhouette, state, row, E.size[i] * (sp.scale ?? 1) * set.size.scale);
      };
      const lift = !this.airFeet ? 0 : enemyLift(this.airLifts, i, E.vy[i], E.hover[i], E.spawnT[i] < 0.05, y, () => ctx.world.supportAt(x, y, z),
        () => below() * drawnRise(x - this.eye[0], y - this.eye[1], z - this.eye[2], leanFrom), dt,
        () => edgeLift(this.view, [x, y, z], below(), leanFrom > 0, (qx, qz) => ctx.world.supportAt(qx, y, qz)));
      push(sp.id, x, y, z, E.size[i] * (sp.scale ?? 1), E.facing[i], state, t, flash, seen < 1 ? spawnFade : spawnFade * 0.9, tint, inGrass ? -0.12 : 0, lift, footprintOf(sp, E.size[i], ctx.rules), E.tall[i]);
    }
    // fainting enemies: faint clip, then dissolve
    for (let k = this.dying.length - 1; k >= 0 && !this.debugHide.actors; k--) {
      const d = this.dying[k];
      d.t += dt;
      const sink = this.sheets.get(d.sp)?.art.clips.faint.overlay === 'sink';
      if (d.t > (sink ? 0.6 : 0.55)) { this.dying.splice(k, 1); continue; }
      push(d.sp, d.x, d.y, d.z, d.scale, d.dir, 'faint', d.t, d.t < 0.08 ? 0.8 : 0, Math.max(0, (d.t - (sink ? 0.42 : 0.25)) / 0.18), [1, 1, 1]);
    }
    // player
    const P = ctx.player;
    this.playerId = P.species.id;
    // Overgrow / Blaze / Torrent active: a rising aura in the type's colour
    if (pinchActive(ctx) && Math.random() < simDt * 14) {
      const el = P.species.elements[0];
      const fx = ELEMENT_FX[el] ?? ELEMENT_FX.plain;
      const a = Math.random() * TAU;
      this.px.spawn(fx[2], px + Math.cos(a) * 0.5, py + 0.1, pz + Math.sin(a) * 0.5, 0, rnd(1.5, 2.6), 0, 0.6, 1, 0, rnd(-3, 3));
    }
    if (this.lastHp >= 0 && P.hp < this.lastHp - 0.5 && P.hurtFlash > 0) this.pAnim = { state: 'hurt', start: this.time, until: this.time + 0.3, wind: 0, hitT: 0, postScale: 1 };
    this.lastHp = P.hp;
    const evolving = P.breakT > 0; // a Breakthrough (sim/evolution.ts): per player, the world keeps running
    const blink = P.iframes > 0 && P.dashT <= 0 && Math.floor(this.time * 20) % 2 === 0;
    let flash = P.hurtFlash > 0 ? 0.9 : 0;
    let id = P.species.id;
    let state: AnimState = P.moving || !P.grounded ? 'walk' : 'idle';
    const pset = this.sheetOf(id);
    let t = state === 'walk' ? P.animT * (pset?.walkRate ?? 0.22) : this.time;
    if (this.pAnim.until > this.time) { state = this.pAnim.state; const e = this.time - this.pAnim.start; t = state === 'hurt' ? e : this.attackClipTime(e); }
    if (ctx.state === 'over' || ctx.state === 'dead') { if (this.deadAt < 0) this.deadAt = this.time; state = 'faint'; t = this.time - this.deadAt; }
    else this.deadAt = -1;
    if (evolving) {
      const k = 1 - P.breakT / ctx.rules.evolution.breakSeconds;
      const rate = 2 + k * 18;
      id = Math.floor(this.time * rate) % 2 === 0 ? P.species.id : P.species.evolvesTo ?? P.species.id;
      flash = 0.5 + k * 0.5;
      state = 'idle';
    }
    const inGrass = ctx.world.inTallGrass(px, pz);
    this.silSheet = null;
    // third person: with the lens right at the Pokémon's back (a wall or a deck behind it) the sprite would fill the
    // screen; it fades instead (a smooth alpha since task TW2, like props near the lens): 75 % by 0.45 m, and nearly all of it as the
    // lens reaches the near plane (a Pokémon backed into a wall, the lens slid in right behind it). The x-ray silhouette
    // is not drawn then: with the sprite at the near plane it filled the screen with cyan stipple
    const gap = this.rig.lensGap;
    const near = this.rig.ownFade(gap);
    // third person: the sprite shares the rig's stair smoothing (CHASE_CONFIG.step, up to step.sprite of its own height:
    // more would sink a small sprite into the tile it has just climbed), so a tile step moves neither the world nor the Pokémon in
    // the frame in one tick. Presentation only: the shadow, the ground ring, the hurtbox, the muzzle and the shots stay
    // where the body is
    const sy = py + this.rig.spriteStep;
    const ps = this.sheets.get(id);
    // task JL (render/airfeet.ts; on with the 3D rig, `?airfeet=0` off): in the air the card rises by the drawn clip's
    // reach below its anchor, at most the feet's height over the support under them
    if (this.airFeet && ps) {
      const clip = ps.art.clips[state], dir = dirIndex(P.facing - (this.yaw - Math.PI)), row = clip.frames[dir] ? dir : 0;
      const rise = drawnRise(px - this.eye[0], sy - this.eye[1], pz - this.eye[2], this.leanFrom()), below = belowAnchor(ps.art.silhouette, state, row, ps.size.scale);
      // task TW1-R: standing on a top, it rises so its lowest drawn row ends at the top's front edge (edgeLift)
      const edge = edgeLift(this.view, [px, sy, pz], below, this.leanFrom() > 0, (qx, qz) => ctx.world.supportAt(qx, py, qz), FRAMING.airFeet.edge, sy - py);
      const ground = ctx.world.supportAt(px, py, pz), X = this.rig.x;
      // task TW3 (CAMX.fall): the smooth lift, never into the space under the crosshair
      this.airLift = this.rig.smoothFalls
        ? smoothLift(this.airLift, this.airFeetY, py, ground, below * rise, dt, { span: this.rig.liftSpan, share: X.fall.share }, edge, liftRoom(this.view, [px, sy, pz], aboveAnchor(ps.art.silhouette, state, row, ps.size.scale), rise, X.fade.below))
        : airLift(this.airLift, this.airFeetY, py, ground, below * rise, dt, FRAMING.airFeet.rate, edge);
      this.airFeetY = py;
    } else { this.airLift = 0; this.airFeetY = NaN; }
    // the keep-out around the crosshair (CHASE_CONFIG.reticle; the experiment camera's own rows): the framing keeps the sprite out of it; where it cannot
    // (a wall on the shoulder, a slab over the pivot, a frame past the fixed combat allowance), the sprite dissolves by
    // how far the frame about to be drawn reaches in: at once going in, eased out over a quarter of a second
    let box: SubjectBox | null = null;
    const sil = ps?.art.silhouette;
    if (sil && ps) {
      const clip = ps.art.clips[state], dir = dirIndex(P.facing - (this.yaw - Math.PI)), row = clip.frames[dir] ? dir : 0;
      const fb = sil.frames[state]?.[row]?.[Math.min(frameAt(clip, t), clip.frames[row].length - 1)];
      if (fb) { const ov = overlayReach(clip); box = subjectBox({ eye: this.eye, yaw: this.yaw, viewPitch: this.pitch }, [px, sy, pz], cardOf(fb, ps.size.scale, ov.x, ov.y + this.airLift), this.rig.keepOut); }
    }
    // task TW3 (CAMX.fade.zone): or only a soft circle round the crosshair does (the card shader)
    const soft = this.rig.zone() !== null, close = this.ownFade.step(box, near, this.rig.keepOut.strength, { ...this.rig.x.fade, zone: soft }, dt);
    const Z = this.rig.zone(this.ownFade.open);
    if (Z) { const T = zoneTangents(Z); this.cam3.zone = [T[0], T[1], Z.clear]; this.cam3.sil = this.rig.silhouette * (1 - close); } else delete this.cam3.zone;
    this.drawn = null;
    if (!blink && !this.debugHide.actors && !this.debugHide.player) {
      const foot = partnerFootprint(P.species, ctx.rules), tall = partnerHeight(P.species, ctx.rules);
      if (soft && ps) ps.own = ps.batch.count;
      push(id, px, sy, pz, 1, P.facing, state, t, flash, close, [1, 1, 1], inGrass ? -0.12 : 0, this.airLift, foot, tall);
      if (ps && ps.batch.count && (soft ? close < 0.99 : close <= 0)) { this.silSheet = ps; this.silData.set(ps.batch.data.subarray((ps.batch.count - 1) * 20, ps.batch.count * 20)); this.silPull = this.cardPull(foot, px, sy, pz); this.silBody = [foot, tall]; }
      // the frame just drawn, for subjectBox(): its measured outline at the drawn scale, with its procedural offset
      const fb = ps?.art.silhouette?.frames[state]?.[lastRow]?.[lastFrame];
      if (fb) this.drawn = { anchor: [px, sy, pz], card: cardOf(fb, lastScale, lastDx, lastDy), state, row: lastRow, frame: lastFrame, fade: close };
    }
  }
  /** the player's own sprite frame as drawn last frame (third person): where its anchor is, its measured outline (m),
   *  which clip / row / frame it is and the dissolve it was drawn with; null while it is not drawn */
  private drawn: { anchor: [number, number, number]; card: CardBounds; state: AnimState; row: number; frame: number; fade: number } | null = null;
  /** how see-through the player's own sprite is drawn (render/framing.ts OwnFade) */
  private ownFade = new OwnFade();
  /** task JL (render/airfeet.ts): the player's card lift in the air and the feet it was drawn at; the enemies' lifts;
   *  whether the cards rise in the air at all (the page turns it on with the 3D rig: FRAMING.airFeet.on, `?airfeet=`) */
  private airLift = 0;
  private airFeetY = NaN;
  private readonly airLifts = new AirLifts();
  airFeet = false;
  /** Third person: where the player's own sprite frame drawn last frame lies on screen, measured against the keep-out
   *  around the crosshair (render/framing.ts subjectBox, Rig3D.keepOut): bounds in degrees from the crosshair, the
   *  same as screen fractions (`screen`: 0..1 from the left / top), how far inside the keep-out it is (`depth`, deg; 0 or
   *  less: outside), and what was drawn. For captures and diagnostics (pokewatch.renderer.subjectBox()) */
  subjectBox(): (SubjectBox & { screen: { left: number; right: number; top: number; bottom: number }; state: AnimState; row: number; frame: number; fade: number }) | null {
    const d = this.drawn;
    if (!d) return null;
    const b = subjectBox({ eye: this.eye, yaw: this.yaw, viewPitch: this.pitch }, d.anchor, d.card, this.rig.keepOut);
    const tv = Math.tan(this.rig.fov / 2), th = tv * (this.width / this.height), R = Math.PI / 180;
    const sx = (a: number) => 0.5 + Math.tan(a * R) / th / 2, sy = (a: number) => 0.5 - Math.tan(a * R) / tv / 2;
    return { ...b, screen: { left: sx(b.left), right: sx(b.right), top: sy(b.top), bottom: sy(b.bottom) }, state: d.state, row: d.row, frame: d.frame, fade: d.fade };
  }
  /** drawn height of the player's own Pokémon (m), as the rig frames it */
  private subjectH = 1.1;
  /** R3: the seen elevation past which cards lean back (CHASE_CONFIG.lean; the scene's card shader,
   *  render/three/billboard.ts), 0 with the lean off */
  private leanFrom(): number { return CHASE_CONFIG.lean ? LEAN_FROM : 0; }
  /** the view the cards are drawn for (render/framing.ts cardPoint's), for edgeLift */
  private get view(): { eye: readonly number[]; yaw: number; viewPitch: number } { return { eye: this.eye, yaw: this.yaw, viewPitch: this.pitch }; }
  private silSheet: SpriteSet | null = null;
  private silData = new Float32Array(20);
  private silPull = 0;
  private silBody: [number, number] = [0, 0];
  /** how far nearer the camera a card's depth is drawn (task TW1, FRAMING.cardDepth): its footprint by `pull`, at most
   *  `most` of its distance from the eye */
  private cardPull(foot: number, x: number, y: number, z: number): number {
    const C = FRAMING.cardDepth, e = this.eye;
    return Math.min(foot * C.pull, C.most * Math.hypot(x - e[0], y - e[1], z - e[2]));
  }
  private fillDecals(ctx: SimContext, alpha: number, dt: number, simDt: number, px: number, py: number, pz: number) {
    const D = this.decals, T = this.decalsTop;
    D.begin(); T.begin();
    // the signals are the registry's, packed by render/signalfill.ts (fill3); these lists keep the effects
    const W = ctx.world;
    // layered maps: decals land on the surface at `ref` (the owner's feet: a deck above, or the ground under it)
    let ref: number | undefined;
    const put = (b: InstanceBatch, x: number, z: number, r: number, c: number[], a: number, kind: number, th = 0.2, prog = 0, rot = 0, y?: number) => {
      const o = b.push();
      b.data.set([x, (y ?? W.height(x, z, ref)) + 0.06, z, r, c[0], c[1], c[2], a, kind, th, prog, rot], o);
    };
    const hideO = this.debugHide.overlays;
    // surface states: wet puddles, fire, ice, ash, rubble, charge
    if (!hideO) { const C = ctx.world.cells, list = C.activeList();
      const vx = this.camX, vz = this.camZ, r2 = 34 * 34;
      for (let q = 0; q < list.length; q++) {
        const k = list[q];
        const x = (k % C.w) - C.half + 0.5, z = ((k / C.w) | 0) - C.half + 0.5;
        if ((x - vx) ** 2 + (z - vz) ** 2 > r2) continue;
        const st = C.state[k], tm = C.timer[k];
        const y = W.height(x, z);
        // same-state neighbours (the overlay joins them and rounds off where the patch ends)
        const same = (n: number) => n >= 0 && n < C.state.length && C.state[n] === st;
        const i0 = k % C.w;
        const nb = (i0 < C.w - 1 && same(k + 1) ? 1 : 0) | (i0 > 0 && same(k - 1) ? 2 : 0) | (same(k + C.w) ? 4 : 0) | (same(k - C.w) ? 8 : 0);
        const flick = 0.85 + 0.15 * Math.sin(this.time * 9 + k * 1.7);
        if (st === 1) put(D, x, z, 0.5, [0.32, 0.5, 0.9], Math.min(0.22, tm * 0.08), 5, nb, 0, 0, y);
        else if (st === 2) { put(D, x, z, 0.5, [1, 0.42 * flick + 0.1, 0.08], 0.7 * flick, 5, nb, 0, 0, y); if (Math.random() < simDt * 10) this.px.spawn(Math.random() < 0.65 ? 'flame' : 'ember', x + rnd(-0.4, 0.4), y + 0.25, z + rnd(-0.4, 0.4), rnd(-0.2, 0.2), rnd(1.2, 2.4), rnd(-0.2, 0.2), rnd(0.35, 0.6), 1); }
        else if (st === 3) { const crack = tm < 2 && Math.floor(this.time * 8 + k) % 3 === 0; put(D, x, z, 0.5, crack ? [0.62, 0.76, 0.86] : [0.9, 0.97, 1], 0.95, 5, nb, 0, 0, y); }
        else if (st === 4) put(D, x, z, 0.5, [0.2, 0.18, 0.17], Math.min(0.55, tm * 0.05), 5, nb, 0, 0, y);
        else if (st === 5) put(D, x, z, 0.5, [0.55, 0.45, 0.32], Math.min(0.6, tm * 0.1), 5, nb, 0, 0, y);
        else if (st === 6) put(D, x, z, 0.5, [0.3, 0.68, 0.24], Math.min(0.7, tm * 0.12), 5, nb, 0, 0, y); // Burrow's Grass patch
        if (C.charge[k] > 0) { const cn = (n: number) => n >= 0 && n < C.charge.length && C.charge[n] > 0; const cm = (i0 < C.w - 1 && cn(k + 1) ? 1 : 0) | (i0 > 0 && cn(k - 1) ? 2 : 0) | (cn(k + C.w) ? 4 : 0) | (cn(k - C.w) ? 8 : 0); put(D, x, z, 0.5, [1, 0.95, 0.3], Math.floor(this.time * 30 + k) % 2 ? 0.85 : 0.45, 5, cm, 0, 0, y + 0.02); if (Math.random() < simDt * 12) this.px.spawn('spark', x + rnd(-0.4, 0.4), y + 0.3, z + rnd(-0.4, 0.4), rnd(-1, 1), rnd(0.5, 1.5), rnd(-1, 1), 0.2, 1); }
        if (C.steam[k] > 0 && Math.random() < simDt * 6) this.px.spawn('snow', x + rnd(-0.4, 0.4), y + 0.3, z + rnd(-0.4, 0.4), rnd(-0.2, 0.2), rnd(0.8, 1.6), rnd(-0.2, 0.2), 0.7, 1);
      } }
    // shadows
    const E = ctx.enemies;
    for (let i = 0; i < E.hi; i++) {
      if (!E.alive[i]) continue;
      const x = E.px[i] + (E.x[i] - E.px[i]) * alpha, z = E.pz[i] + (E.z[i] - E.pz[i]) * alpha;
      const dx = x - this.eye[0], dz = z - this.eye[2];
      if (dx * dx + dz * dz > 90 * 90) continue;
      // its shadow on the ground under its feet on every map (SH2-R: a mesh world's sky-down read is the roof above it)
      ref = E.y[i] - E.hover[i];
      const seen = this.vis ? this.vis.body(i) : 1;
      if (seen <= 0) continue;
      put(D, x, z, E.radius[i] * 1.25, [0, 0, 0], seen, 0);
      if (hideO) continue;
      // coats show as a tint, not a ring, so a soaked crowd does not turn the ground into rings (art direction: signals
      // stay scarce; the ring went with the elite, alpha and boss roles at pivot step 10)
    }
    { const B = ctx.bodies;
      for (let b = 0; b < B.hi; b++) {
        if (!B.alive[b]) continue;
        const T = BODY_TEMPLATES[BODY_KINDS[B.kind[b]]];
        const x = B.px[b] + (B.x[b] - B.px[b]) * alpha, z = B.pz[b] + (B.z[b] - B.pz[b]) * alpha;
        ref = B.y[b];
        put(D, x, z, T.radius * 1.1, [0, 0, 0], 1, 0);
      } }
    // the rest (the zones, the rings): the highest surface
    ref = undefined;
    if (hideO) { const pArt0 = this.sheets.get(ctx.player.species.id)?.art; put(D, px, pz, [0.42, 0.55, 0.8][pArt0?.shadowSize ?? 1] ?? 0.55, [0, 0, 0], 1, 0, 0, 0, 0, W.height(px, pz, py)); return; }
    const pArt = this.sheets.get(ctx.player.species.id)?.art;
    put(D, px, pz, [0.42, 0.55, 0.8][pArt?.shadowSize ?? 1] ?? 0.55, [0, 0, 0], 1, 0, 0, 0, 0, W.height(px, pz, py));
    // the view draws no aim preview (AR) and no marker of its own under the player's Pokémon: the crosshair carries the
    // shot's feedback, and the signals mark who is who (render/signalfill.ts)
    // zones
    const Z = ctx.zones;
    for (let i = 0; i < Z.hi; i++) {
      if (!Z.alive[i]) continue;
      const c = ELC[ELEMENTS[Z.element[i]]];
      const k = Z.kind[i];
      const lifeF = Z.life[i] / Math.max(0.001, Z.maxLife[i]);
      // a meteor's and a slam's warnings are signals (render/signalfill.ts)
      if (k === ZK.meteor || k === ZK.hostileSlam || k === ZK.dashHit) continue;
      if (k === ZK.steam) {
        put(D, Z.x[i], Z.z[i], Z.radius[i], [0.92, 0.95, 1], Math.min(1, lifeF * 2) * 0.55, 4);
        if (Math.random() < simDt * 14 * Z.radius[i]) { const a = rnd(0, TAU), rr = Math.sqrt(Math.random()) * Z.radius[i]; this.px.spawn('snow', Z.x[i] + Math.cos(a) * rr, this.ground(ctx, Z.x[i], Z.z[i]) + 0.3, Z.z[i] + Math.sin(a) * rr, rnd(-0.3, 0.3), rnd(0.6, 1.4), rnd(-0.3, 0.3), 1.1, 1.6); }
        continue;
      }
      if (Z.pull[i] > 0) put(D, Z.x[i], Z.z[i], Z.radius[i], c, Math.min(1, lifeF * 3), 3, 0.2, this.time * 1.5);
      else if (k === ZK.root) put(D, Z.x[i], Z.z[i], Z.radius[i], [0.4, 0.9, 0.3], Math.min(1, lifeF * 3) * 0.8, 3, 0.2, this.time * 0.5);
      else if (Z.attach[i]) put(D, Z.x[i], Z.z[i], Z.radius[i], c, 0.85, 3, 0.2, this.time * 4, this.time * 5);
      else put(D, Z.x[i], Z.z[i], Z.radius[i], c, Math.min(1, lifeF * 2) * 0.75, 4);
    }
    // transient rings
    for (let k = this.rings.length - 1; k >= 0; k--) {
      const r = this.rings[k];
      r.life -= dt;
      if (r.life <= 0) { this.rings.splice(k, 1); continue; }
      const f = 1 - r.life / r.max;
      if (r.kind === 2) { put(T, r.x, r.z, r.r, r.c, 0.9, 2, 0.2, f); continue; }
      const rad = r.grow ? r.r * (0.3 + 0.7 * Math.sqrt(f)) : r.r;
      put(D, r.x, r.z, rad, r.c, 1 - f, 1, 0.12);
    }
    void py;
  }

  /** projectiles and item balls as crisp element sprites */
  private queuePixelFx(ctx: SimContext, alpha: number) {
    // bodies: boulders, rocks and rubble; they rock side to side as they roll
    const B = ctx.bodies;
    for (let b = 0; b < B.hi; b++) {
      if (!B.alive[b]) continue;
      const T = BODY_TEMPLATES[BODY_KINDS[B.kind[b]]];
      const x = B.px[b] + (B.x[b] - B.px[b]) * alpha, z = B.pz[b] + (B.z[b] - B.pz[b]) * alpha;
      const sp = Math.hypot(B.vx[b], B.vz[b]);
      const rot = sp > 0.3 ? Math.sin(B.roll[b] / T.radius) * 0.35 : 0;
      const hurt = B.hp[b] < B.maxHp[b] * 0.4 ? 0.15 : 0;
      const fading = T.life < 1e9 && B.age[b] > T.life - 1 ? Math.max(0.2, T.life - B.age[b]) : 1;
      // location stones: a per-location sprite when there is one; Chargestone's charged stones hover and bob
      const art = artKey(ctx), locSprite = T.sprite + '.' + art, hasLoc = this.px.fxAtlas.has(locSprite);
      const lift = hasLoc && art === 'chargestone' ? 0.35 + Math.sin(this.time * 2.1 + b * 1.7) * 0.1 : 0;
      // (the bodies keep the pixel atlas: task TW2 changes the projectiles and particles; the flat rocks are TW8's)
      this.px.sprite(hasLoc ? locSprite : T.sprite, x, ctx.world.height(x, z, B.y[b]) + T.radius * 0.95 + lift, z, T.scale, rot, fading, hurt + (B.team[b] === 2 ? 0.12 + 0.12 * Math.sin(this.time * 18) : 0), true);
      if (lift && Math.random() < 0.04) this.px.spawn('spark', x + rnd(-0.4, 0.4), ctx.world.height(x, z, B.y[b]) + 0.15, z + rnd(-0.4, 0.4), 0, rnd(0.2, 0.6), 0, 0.3, 1);
      if (sp > 4 && Math.random() < 0.35) this.px.spawn('dust', x, ctx.world.height(x, z, B.y[b]) + 0.2, z, rnd(-0.5, 0.5), rnd(0.3, 0.8), rnd(-0.5, 0.5), 0.4, 1);
    }
    const Pr = ctx.projectiles;
    for (let i = 0; i < Pr.hi; i++) {
      if (!Pr.alive[i]) continue;
      const el = ELEMENTS[Pr.element[i]];
      const fx = ELEMENT_FX[el] ?? ELEMENT_FX.plain;
      const hostile = Pr.kind[i] === PK.hostile;
      const big = hostile || Pr.radius[i] > 0.8 || Pr.kind[i] === PK.lob;
      // orient along velocity on screen for directional sprites
      const vx = Pr.vx[i], vz = Pr.vz[i];
      const sx = vx * this.right[0] + vz * this.right[2];
      const sy = -(vx * Math.sin(this.yaw) + vz * Math.cos(this.yaw)) * Math.sin(this.pitch) * 0.5;
      const dirRot = Math.atan2(-sy, sx);
      const spinKinds = fx[0] === 'leaf' || fx[0] === 'star' || fx[0] === 'shard' || fx[0] === 'metal';
      const rot = spinKinds ? this.time * 14 + i : fx[0] === 'fireball' || fx[0] === 'wind' ? dirRot + Math.PI : 0;
      const at = this.shotDraw.at(ctx, i, this.drawAt);
      this.px.sprite(fx[0], at[0], at[1], at[2], big ? 2 : 1, rot, 1, hostile ? 0.25 + 0.25 * Math.sin(this.time * 20) : 0);
      if (Math.random() < 0.25) this.px.spawn(fx[2], at[0], at[1], at[2], rnd(-0.5, 0.5), rnd(-0.2, 0.5), rnd(-0.5, 0.5), 0.25, 1, 0, rnd(-4, 4));
    }
  }

  private fillGlows(ctx: SimContext, alpha: number) {
    const G = this.glows;
    G.begin();
    const Pr = ctx.projectiles;
    for (let i = 0; i < Pr.hi; i++) {
      if (!Pr.alive[i]) continue;
      const c = ELC[ELEMENTS[Pr.element[i]]];
      const hostile = Pr.kind[i] === PK.hostile;
      const o = G.push();
      const size = hostile ? 0.75 : Math.max(0.35, Pr.radius[i] * 1.3) * (Pr.kind[i] === PK.lob ? 1.6 : 1);
      const col = hostile ? [Math.min(1, c[0] * 0.6 + 0.6), c[1] * 0.4, c[2] * 0.6 + 0.2] : c;
      // soft halo behind the pixel sprite (kept faint so the sprite stays crisp)
      const at = this.shotDraw.at(ctx, i, this.drawAt);
      G.data.set([at[0], at[1], at[2], size * 1.8, col[0], col[1], col[2], hostile ? 0.45 : 0.22], o);
    }
    const Pa = this.parts;
    for (let i = 0; i < Pa.n; i++) {
      const o = G.push();
      const f = Pa.life[i] / Pa.max[i];
      G.data.set([Pa.x[i], Pa.y[i], Pa.z[i], Pa.size[i] * (0.4 + 0.6 * f), Pa.r[i], Pa.g[i], Pa.b[i], Math.min(1, f * 1.5)], o);
    }
    void alpha;
  }

  private fillRibbons(dt: number) {
    const R = this.ribbons;
    R.begin();
    for (let k = this.rib.length - 1; k >= 0; k--) {
      const r = this.rib[k];
      r.life -= dt;
      if (r.life <= 0) { this.rib.splice(k, 1); continue; }
      const o = R.push();
      R.data.set([r.ax, r.ay, r.az, r.w, r.bx, r.by, r.bz, Math.min(1, (r.life / r.max) * 2), r.c[0], r.c[1], r.c[2], 1], o);
    }
  }

  /** biome ambience: petals / embers / snow / motes drifting around the camera */
  private ambient(ctx: SimContext, dt: number) {
    const kind = ctx.world.biome.particles;
    if (!kind) return;
    this.ambientAcc += dt * 5 * this.quality;
    const P = ctx.player;
    while (this.ambientAcc > 1) {
      this.ambientAcc--;
      const x = P.x + rnd(-16, 16), z = P.z + rnd(-12, 12);
      const y = ctx.world.height(x, z);
      switch (kind) {
        case 'petals': this.px.spawn('petal', x, y + rnd(1.5, 4), z, rnd(0.5, 1.5), -rnd(0.3, 0.6), rnd(-0.5, 0.5), 5, 1, 0, rnd(-3, 3)); break;
        case 'embers': this.px.spawn('ember', x, y + rnd(0, 2), z, rnd(-0.3, 0.3), rnd(1, 2.5), rnd(-0.3, 0.3), 3, 1); break;
        case 'snow': this.px.spawn('snow', x, y + rnd(2, 5), z, rnd(0.3, 0.8), -rnd(1, 2), rnd(-0.3, 0.3), 6, 1, 0, rnd(-2, 2)); break;
        case 'motes': this.px.spawn('wisp', x, y + rnd(0.5, 3), z, rnd(-0.3, 0.3), rnd(-0.2, 0.4), rnd(-0.3, 0.3), 4, 1); break;
      }
    }
  }

  /** world -> CSS pixel position (null if behind camera) */
  project(x: number, y: number, z: number): [number, number] | null {
    const m = this.VP;
    const cx = m[0] * x + m[4] * y + m[8] * z + m[12];
    const cy = m[1] * x + m[5] * y + m[9] * z + m[13];
    const cw = m[3] * x + m[7] * y + m[11] * z + m[15];
    if (cw <= 0.1) return null;
    return [((cx / cw) * 0.5 + 0.5) * this.width, (1 - ((cy / cw) * 0.5 + 0.5)) * this.height];
  }
}

function rnd(a: number, b: number) { return a + Math.random() * (b - a); }

export { BIOMES, SPECIES_BY_ID };
export type { Element };
