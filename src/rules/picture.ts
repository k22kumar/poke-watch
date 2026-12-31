// The clean picture (task TW2; owner, 2026-12-17, D54; docs/RENDER3D.md "The clean picture (TW2)"): the player's
// display settings (render scale, anti-aliasing, dynamic resolution: Settings → Display) and the testing values the owner
// tunes live from the testing panel (the see-through of props between the camera and the Pokémon, the own silhouette's
// fill, the dynamic resolution's floor and hold). Drawing only: nothing here reaches the sim, collision, the aim or
// attack obstruction (D54 item 4: "Transparency must not affect physical collision or attack obstruction").
// Its own module, importing only rules/camera.ts (itself import-free: the camera's rows, TW3), so the three.js side file
// reads it without bundling the rules.

import { CAMERA_ROWS } from './camera';

/** the anti-aliasing methods (D54 item 3: "Support configurable anti-aliasing"): none, FXAA and SMAA (post passes over
 *  the finished frame), MSAA (the scene pass drawn with 4 samples a pixel) */
export const AA_MODES = ['off', 'fxaa', 'smaa', 'msaa'] as const;
export type AaMode = (typeof AA_MODES)[number];
/** the player's choice: a method, or Automatic (the default): the best smoothing that holds the release budget on the
 *  backend in use, from the measurements (docs/RENDER3D.md "Budgets", the TW2 rows): MSAA on WebGPU (its cheapest:
 *  about +0.2 ms p95 at 1080p), FXAA on WebGL 2 (MSAA there ran 3.5 to 4.2 ms p95 against the 4.0 ms budget) */
export const AA_CHOICES = ['auto', ...AA_MODES] as const;
export type AaChoice = (typeof AA_CHOICES)[number];
export const AA_LABEL: Record<AaChoice, string> = { auto: 'Automatic', off: 'Off', fxaa: 'FXAA', smaa: 'SMAA', msaa: 'MSAA 4×' };
/** the method a choice draws with on a backend */
export const aaFor = (choice: AaChoice, webgpu: boolean): AaMode => (choice === 'auto' ? (webgpu ? 'msaa' : 'fxaa') : choice);
/** MSAA's samples a pixel: 4, the count WebGPU guarantees and WebGL 2 supports everywhere */
export const MSAA_SAMPLES = 4;

/** the render scale's steps (a share of the display's own resolution; 1 is native, high-DPI included). Decided without
 *  asking (docs/RENDER3D.md "The clean picture (TW2)"): 50 % to 100 %; below 50 % the picture is a blur on a 1080p screen */
export const RENDER_SCALES = [0.5, 0.67, 0.75, 0.85, 1] as const;
/** dynamic resolution: off, or the frame rate it holds (frames a second) */
export const DYN_TARGETS = [0, 60, 120] as const;

/** the player's display choices, saved with the settings (ui/settings.ts) and applied live */
export interface DisplayChoice { scale: number; aa: AaChoice; dyn: number }
/** the shipped defaults (the owner, D54 item 3: "Use full-resolution rendering by default"); the anti-aliasing default is
 *  Automatic (AA_CHOICES) */
export const DISPLAY_DEFAULT: DisplayChoice = { scale: 1, aa: 'auto', dyn: 0 };

/** a saved or asked-for display choice brought inside the known values */
export function displayChoice(o: Partial<Record<keyof DisplayChoice, unknown>> | null | undefined): DisplayChoice {
  const scale = typeof o?.scale === 'number' && (RENDER_SCALES as readonly number[]).includes(o.scale) ? o.scale : DISPLAY_DEFAULT.scale;
  const aa = (AA_CHOICES as readonly unknown[]).includes(o?.aa) ? (o!.aa as AaChoice) : DISPLAY_DEFAULT.aa;
  const dyn = typeof o?.dyn === 'number' && (DYN_TARGETS as readonly number[]).includes(o.dyn) ? o.dyn : DISPLAY_DEFAULT.dyn;
  return { scale, aa, dyn };
}

/** the pixel ratio the 3D scene draws at: the display's own (devicePixelRatio, high-DPI included) times the render
 *  scale, never under a quarter */
export const pixelRatioOf = (device: number, scale: number): number => Math.max(0.25, (device > 0 ? device : 1) * scale);

/** The testing values (live, not saved: the owner tunes them during play from the testing panel). First values chosen from
 *  the frames (docs/RENDER3D.md "The clean picture (TW2)"); the owner tunes them. */
export const PICTURE = {
  /** props between the camera and the Pokémon (D54 item 4): smooth partial transparency in place of the screen door. The
   *  rule of which props fade is I2b's (rules/camera.ts obstructionOf, the 1.1 m line, the near-lens zone) */
  seeThrough: {
    /** the opacity a prop keeps inside the 1.1 m line between the camera and the Pokémon (0 gone, 1 solid) */
    minOpacity: 0.4,
    /** the opacity a prop keeps right at the camera (the near-lens zone; today's dissolve went to nothing there, so a
     *  prop at the lens never fills the screen) */
    nearOpacity: 0.3,
    /** how fast the see-through follows the camera, per second: a prop coming into the way fades out, and one leaving it
     *  fades back, over about 1 / fadeSpeed seconds (0: at once) */
    fadeSpeed: 8,
    /** the soft band at the fade's edges (m): a prop partly inside the line fades across this band, never along a hard cut */
    edge: 0.3,
  },
  /** the own silhouette behind cover (D54 item 6): a smooth, semi-transparent fill in place of the checker. When it shows
   *  and whether it is needed are TW3's */
  silhouette: {
    /** the fill's opacity over the scene (0 to 1) */
    opacity: 0.55,
    /** the fill's colour as '#rrggbb', or '' for the own team colour (Settings → Signals) */
    colour: '',
  },
  /** the picture rule (task TW2-P; D57 item 4, the owner, 2026-12-20: "I choose option b"): a wall or cover hides a
   *  Pokémon's picture only where it would hide its body (docs/RENDER3D.md "The picture rule (task TW2-P)") */
  cardRule: {
    /** on: the rule draws; off: every card as task TW1 drew it (for comparison) */
    on: true,
    /** the rows a picture draws below its feet (the nearer feet of a three-quarter view): on, they show wherever the
     *  body's feet show; off, the ground in front of a far Pokémon cuts them (the picture before TW2-P). On: the owner's
     *  choice at TW2-P's look (2026-12-20, F323: "Show the feet (1)") */
    feet: true,
    /** a picture's part is hidden only where the world stands more than this nearer than the body behind it (m). 2 cm since
     *  the TW2-P follow-up (F326): at 5 cm a hovering Pokémon inside cover showed a strip through it; at 1 cm or less a
     *  ground body pressed against a slanted face lost a column of its picture */
    tolerance: 0.02,
    /** a part the rule shows is drawn this far in front of what stands at its pixel (m) */
    bias: 0.02,
    /** and further in front by this many pixels of the world's depth change at its pixel, at most `slopeMost` m: under
     *  MSAA a margin smaller than the ground's depth change across a pixel (ground seen at a grazing angle) let the
     *  shown feet blend half with the ground (the TW2-P follow-up) */
    slopePixels: 1,
    slopeMost: 1,
    /** the body's edge is read this many pixels inside the edge, so a wall the body stands beside is not read */
    edgePixels: 0.5,
  },
  /** dynamic resolution (Settings → Display; off by default) */
  dynamic: {
    /** the lowest render scale it goes to */
    floor: 0.5,
    /** seconds between two changes, so the picture does not pulse */
    hold: 1.5,
  },
};

/** the testing values' shape (the three.js side file reads the page's object through its host: render/threehost.ts) */
export type Picture = typeof PICTURE;

/** one row of the testing panel: a number on a slider, or a colour ('' = the default; `clear` names the button that puts
 *  it back, 'Team colour' without it) */
export type TestingRow = {
  group: string; label: string; help: string;
  /** the panel draws its rows again after this one changes (a preset that sets other rows) */
  refresh?: boolean;
} & ({ kind: 'number'; min: number; max: number; step: number; get(): number; set(v: number): void }
  | { kind: 'colour'; clear?: string; get(): string; set(v: string): void });

/** The testing panel's rows (task TW2: "one live testing panel later tasks extend"; TW3 adds the camera's dials here).
 *  The panel (ui/ui.ts, the tuning panel's "Testing values") draws one control per row, grouped by `group`, in order */
export const TESTING_ROWS: TestingRow[] = [
  { group: 'See-through props', label: 'Minimum opacity', help: 'how solid a bush or rock between the camera and your Pokémon stays', kind: 'number', min: 0, max: 1, step: 0.05,
    get: () => PICTURE.seeThrough.minOpacity, set: (v) => { PICTURE.seeThrough.minOpacity = v; } },
  { group: 'See-through props', label: 'At the camera', help: 'how solid a prop right at the camera stays', kind: 'number', min: 0, max: 1, step: 0.05,
    get: () => PICTURE.seeThrough.nearOpacity, set: (v) => { PICTURE.seeThrough.nearOpacity = v; } },
  { group: 'See-through props', label: 'Fade speed', help: 'how fast a prop fades out and back (per second; 0 = at once)', kind: 'number', min: 0, max: 30, step: 0.5,
    get: () => PICTURE.seeThrough.fadeSpeed, set: (v) => { PICTURE.seeThrough.fadeSpeed = v; } },
  { group: 'See-through props', label: 'Soft edge (m)', help: 'the width of the fade where a prop is only partly in the way', kind: 'number', min: 0.02, max: 1, step: 0.02,
    get: () => PICTURE.seeThrough.edge, set: (v) => { PICTURE.seeThrough.edge = v; } },
  { group: 'Own silhouette', label: 'Opacity', help: 'how strong your Pokémon\'s outline fill shows through walls', kind: 'number', min: 0, max: 1, step: 0.05,
    get: () => PICTURE.silhouette.opacity, set: (v) => { PICTURE.silhouette.opacity = v; } },
  { group: 'Own silhouette', label: 'Colour', help: 'the fill colour (Reset: your team colour)', kind: 'colour',
    get: () => PICTURE.silhouette.colour, set: (v) => { PICTURE.silhouette.colour = v; } },
  { group: 'Picture rule', label: 'On (1) / off (0)', help: 'a wall hides a Pokémon\'s picture only where it hides its body (0: as before, to compare)', kind: 'number', min: 0, max: 1, step: 1,
    get: () => (PICTURE.cardRule.on ? 1 : 0), set: (v) => { PICTURE.cardRule.on = v >= 0.5; } },
  { group: 'Picture rule', label: 'Feet show (1) / ground cuts (0)', help: 'the lowest rows of a far Pokémon\'s picture: shown wherever its feet show (1), or cut by the ground in front as before (0)', kind: 'number', min: 0, max: 1, step: 1,
    get: () => (PICTURE.cardRule.feet ? 1 : 0), set: (v) => { PICTURE.cardRule.feet = v >= 0.5; } },
  { group: 'Picture rule', label: 'Edge inset (px)', help: 'how far inside the body\'s edge a wall beside it is looked for', kind: 'number', min: 0, max: 3, step: 0.25,
    get: () => PICTURE.cardRule.edgePixels, set: (v) => { PICTURE.cardRule.edgePixels = v; } },
  { group: 'Picture rule', label: 'Tolerance (m)', help: 'how much nearer than the body a wall must stand to hide the picture', kind: 'number', min: 0, max: 0.3, step: 0.01,
    get: () => PICTURE.cardRule.tolerance, set: (v) => { PICTURE.cardRule.tolerance = v; } },
  { group: 'Dynamic resolution', label: 'Lowest scale', help: 'the lowest render scale dynamic resolution goes to', kind: 'number', min: 0.25, max: 1, step: 0.05,
    get: () => PICTURE.dynamic.floor, set: (v) => { PICTURE.dynamic.floor = v; } },
  { group: 'Dynamic resolution', label: 'Hold (s)', help: 'seconds between two changes of the scale', kind: 'number', min: 0.25, max: 5, step: 0.25,
    get: () => PICTURE.dynamic.hold, set: (v) => { PICTURE.dynamic.hold = v; } },
  // the camera's values (rules/camera.ts)
  ...CAMERA_ROWS,
];
