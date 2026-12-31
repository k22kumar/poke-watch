// The contract between the page and the three.js side file (docs/RENDER3D.md "How it loads"). Types only: the page
// bundle never imports three, and the side file (src/render/three/entry.ts → dist/three/scene.<hash>.js, S2 decision 5)
// never bundles a page singleton. What the side file needs from the page's state it gets through ThreeHost.
import type { CreatureArt } from '../assets/art';
import type { SimContext } from '../sim/types';
import type { WorldModel } from '../world/model';
import type { Outline } from './framing';
import type { LampEmitter } from './world3d/bake';
import type { Presentation } from '../world/presentation';
import type { Emitter } from '../world/gen/dress';
import type { CuePlace } from './world3d/present3d';
import type { Side, SignalLook } from '../rules/signals';
import type { TeamPalette } from '../rules/teamcolours';
import type { DisplayChoice, Picture } from '../rules/picture';

/** the lens the page's camera rig set this frame (render/renderer.ts `cam3`); the scene draws from it */
export interface ThreeCamera {
  eye: [number, number, number];
  yaw: number;
  /** the view pitch (rad, + looks down) */
  pitch: number;
  /** vertical field of view (rad) */
  fov: number;
  near: number; far: number;
  /** the sprite's stair-smoothing offset (ChaseRig.spriteStep) */
  spriteStep: number;
  /** R3 lean on (CHASE_CONFIG.lean): the seen elevation past which a card leans back, 0 = no lean */
  leanFrom: number;
  /** the Pokémon's feet as drawn and its sight point (the 3D rig's origin; the feet + 0.7 m on the old rig): the prop
   *  dissolve between the lens and the Pokémon reads them (render/three/worldmat.ts LensDissolve) */
  feet: [number, number, number];
  subject: [number, number, number];
  /** task TW3: the experiment camera (rules/camx.ts): `tac` 1 when it draws (props fade by their gameplay properties:
   *  render/three/view.ts), `conceal` its concealment row (1 fades as today, 0 never), `sil` the own silhouette's
   *  strength 0..1 (1 with the flag off). Absent: today's camera */
  tac?: number; conceal?: number; sil?: number;
  /** task TW3 (CAMX.fade.zone): the soft circle round the crosshair the own card goes see-through in, as tangents of its two
   *  radii and how see-through its middle is (render/framing.ts zoneTangents). Absent: none */
  zone?: [number, number, number];
}

/** one instance list the page filled this frame: `count` instances of the list's stride in `data` */
export interface ThreeList { data: Float32Array; count: number }

/** What the page renderer filled this frame for the scene to draw (task I2b, docs/RENDER3D.md "Actors and effects"):
 *  the same instance lists its own draw path uploads, so every effect keeps today's look and today's per-frame logic
 *  (events to effects, the player's fades and animation, the decals). Layouts are the page shaders' (render/shaders.ts,
 *  render/pixelfx.ts, render/renderer.ts CREATURE_VS) */
export interface ThreeFrame {
  /** creature cards per sheet, 20 floats each: x y z scale | w h ax ay | u0 v0 u1 v1 | flash dissolve dx bias | r g b dy;
   *  `pull`, one float per card: how far nearer the camera its depth is drawn (m; task TW1, FRAMING.cardDepth). `body`, two
   *  floats per card: its body's radius and height (m; task TW2-P, the picture rule; 0: the card keeps TW1's depth) */
  sprites: Map<string, ThreeList & { pull?: Float32Array; body?: Float32Array;
    /** the own card's place in the list, where the soft circle (ThreeCamera.zone) reaches it */ own?: number }>;
  /** the player's own card for the x-ray silhouette (null: not drawn this frame), with its pull and body */
  xray: { id: string; data: Float32Array; pull?: number; body?: [number, number] } | null;
  /** ground decals (shadows, rings, zones, surface states), 12 floats: x y z r | r g b a | kind thickness progress rot */
  decals: ThreeList;
  /** the decals drawn over everything (telegraphs, the guard ring): the same layout */
  decalsTop: ThreeList;
  /** pixel effect sprites (projectiles, bodies, particles), 12 floats: x y z size | u0 v0 u1 v1 | rot alpha flash 0 */
  fx: ThreeList;
  /** the pixel effects' atlas (code-painted, render/pixelart.ts) and a counter that moves when it changes */
  fxAtlas: HTMLCanvasElement; fxVersion: number;
  /** task TW2: the smooth effect sprites (render/fxsmooth.ts), drawn filtered with soft edges; an effect instance whose
   *  fourth float of its third vec4 is 1 reads this atlas, 0 the pixel atlas above */
  fxSmooth?: HTMLCanvasElement;
  /** additive halos (projectiles, sparks), 8 floats: x y z size | r g b a */
  glows: ThreeList;
  /** beams and chains, 12 floats: ax ay az width | bx by bz alpha | r g b a */
  ribbons: ThreeList;
  /** the signals (task I2c), rules/signals.ts SIGNAL_STRIDE floats each, packed by render/signalfill.ts from the registry */
  signals: ThreeList;
  /** how the signals look this frame: the player's team colours and pulse choice (Settings), the look block */
  signalStyle: { palettes: Record<Side, TeamPalette>; pulse: boolean; look: SignalLook };
}

/** a creature sheet's draw facts as the page's renderer sized them (render/renderer.ts `sheetInfo`) */
export interface ThreeSheet { scale: number; walkRate: number; outline?: Outline }

/** one map, as the scene builds it */
export interface ThreeWorld {
  /** the map's WorldModel (the tile adapter until X1b) */
  model: WorldModel;
  /** the biome art key (the stage biome's id): its binding (rules/styles) */
  artKey: string;
  lamps: LampEmitter[];
  /** a generated map's presentation record (task G1b: skins, dressing, station states); absent on a tile adapter map */
  presentation?: Presentation;
  /** the atmosphere emitters other than halos (mist, steam, shaft), drawn as soft cards */
  atmosphere?: Emitter[];
  /** where each inactive station's plate stands (the page's station message reads them) */
  cues?: CuePlace[];
  /** EA2c: the decoration limit and the camera keep-out (m; rules/envelope.ts), which the vegetation's placement obeys */
  limits?: { dressing: number; keepOut: number };
}

export interface ThreeHost {
  /** the canvas the scene draws on (inserted above the page's own, pointer events off) */
  canvas: HTMLCanvasElement;
  params: URLSearchParams;
  /** the run's map as a ThreeWorld; the page caches it per map */
  world(ctx: SimContext): ThreeWorld;
  sheet(id: string): ThreeSheet | undefined;
  /** task TW2: the page's testing values (rules/picture.ts PICTURE), by reference: the side file bundles its own copy of
   *  the module, so it reads the page's object, which the testing panel edits live */
  picture?: Picture;
  /** task TW3: the page's experiment camera flag (rules/camx.ts CAMX), by reference: the pipelines' preparation builds the
   *  experiment's materials when it is on, so they compile before the first frame */
  camx?: { readonly on: boolean };
}

export interface ThreeReport { [k: string]: unknown }

export interface ThreeView {
  /** what actually runs: 'WebGPU' or 'WebGL 2 (WebGPURenderer fallback)' */
  readonly backend: string;
  addArt(id: string, art: CreatureArt): void;
  /** build the run's world and compile every pipeline its frames can draw (task SM-D): the page waits for it before a
   *  match's first frame, under the loading line. `frame`: the page's instance lists (the effects' atlas), when it has them */
  prepare(ctx: SimContext, frame: ThreeFrame | null): Promise<void>;
  /** CSS pixels */
  resize(w: number, h: number): void;
  /** task TW2: the player's display choices (Settings → Display: render scale, anti-aliasing, dynamic resolution),
   *  applied live */
  display?(choice: DisplayChoice): void;
  /** draw one frame of `ctx` from the page's lens, with the page's instance lists (null: the world and creatures only) */
  render(ctx: SimContext, alpha: number, cam: ThreeCamera, dt: number, frame?: ThreeFrame | null): void;
  /** the page held frames back (a pause, the tab hidden, the title without the focus): the time since the last drawn
   *  frame is not a frame's time, so neither the statistics nor dynamic resolution takes it (QM8) */
  gap?(): void;
  /** measurements: the last frames' percentiles, draw calls, triangles, the world build's stats */
  report(): ThreeReport;
  /** clear the samples, wait `seconds`, report */
  collect(seconds: number): Promise<ThreeReport>;
}

export type CreateThreeView = (host: ThreeHost) => Promise<ThreeView>;

/** what the side file puts on the window when it has loaded */
export const THREE_GLOBAL = '__pokewatchThree';
