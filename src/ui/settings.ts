// Saved settings: the defaults and how a browser's saved copy is brought up to date. Pure (no DOM), so tests/settings.test.ts
// can pin the camera default down. main.ts reads and writes localStorage around it.
import { CAMERA_DEFAULT } from '../render/camera';
import { DEFAULT_KEYS, DEFAULT_PAD, restoreUnbound, sanitizeKeyOverrides, sanitizePadOverrides, type KeyBindings, type PadBindings } from '../input/bindings';
import { PRESETS, PRESET_DEFAULT, PRESET_IDS, isHex, toHex, type PresetId } from '../rules/teamcolours';
import { DISPLAY_DEFAULT, displayChoice, type AaChoice } from '../rules/picture';

export const SETTINGS_DEFAULT = { volume: 0.8, music: 0.55, master: 0.8, cries: 0.85, muted: false, quality: 1, numbers: true, camera: CAMERA_DEFAULT, shake: 1, combat: 'aimed' as 'aimed' | 'assist' | 'auto', sens: 1, invertY: false, fov: 0, camV: 2,
  /** Settings → Controls → Bindings (R6c, input/bindings.ts): only the actions the player changed, as keyboard codes and
   *  gamepad button indices. Defaults stay out of the save, so a default added later reaches an old save */
  keys: {} as KeyBindings, pad: {} as PadBindings,
  /** Settings → Signals (task I2c; owner 2026-12-02): the team colour preset, the two custom picks (used when the preset
   *  is 'custom'), and whether signals pulse ('auto' follows the system's reduced-motion setting). Presentation only:
   *  none of them changes what a player can see or detect */
  teamColours: PRESET_DEFAULT as PresetId, ownColour: toHex(PRESETS[PRESET_DEFAULT].own.main), hostileColour: toHex(PRESETS[PRESET_DEFAULT].hostile.main),
  signalPulse: 'auto' as 'auto' | 'on' | 'off',
  /** Settings → Display → Graphics (task X1a; owner, 2026-12-07, D50): 'auto' is the browser's best backend (WebGPU where
   *  it has it, else WebGL 2), 'compat' the WebGL 2 backend. Read once at page load (graphicsBackend) */
  graphics: 'auto' as 'auto' | 'compat',
  /** Settings → Display (task TW2; owner, 2026-12-17, D54 item 3: "Use full-resolution rendering by default, but make
   *  rendering quality configurable"): the render scale (1 is the display's own resolution, high-DPI included), the
   *  anti-aliasing, and dynamic resolution's target frame rate (0 off). Applied live (rules/picture.ts) */
  renderScale: DISPLAY_DEFAULT.scale as number, aa: DISPLAY_DEFAULT.aa as AaChoice, dynRes: DISPLAY_DEFAULT.dyn as number,
  /** Settings → Display → Show FPS (task FPS; owner, 2026-12-20: "make permeant option for players to turn on fps count
   *  so i can see as i gameplay? (keep on by default)"): the frame-rate counter in the top-right corner (ui/fpscounter.ts) */
  showFps: true };
type Settings = typeof SETTINGS_DEFAULT;
/** fields of a saved copy that went with the tile game (Settings → World: the regions, the map and its seed; X1b-2) */
const RETIRED = ['world', 'worldV', 'map', 'mapSeed'];

/** The settings to use given what the browser saved (anything, or nothing). A new player gets the defaults. The camera
 *  is the third-person one: the fixed views (Classic, Overhead, Wide) retired at the cutover (task X1a, D4), so a saved
 *  one moves to it, with the copy's other choices kept. */
export function loadSettings(saved: unknown): Settings {
  const s: Settings = { ...SETTINGS_DEFAULT };
  const o = saved && typeof saved === 'object' ? (saved as Record<string, unknown>) : {};
  Object.assign(s, o);
  for (const k of RETIRED) delete (s as Record<string, unknown>)[k];
  s.camera = CAMERA_DEFAULT; s.camV = 2;
  // bindings: whatever was saved is cut down to known actions and valid codes (a fresh object, never the default's), and
  // an action left with no code gets its free defaults back (restoreUnbound)
  s.keys = restoreUnbound(DEFAULT_KEYS, sanitizeKeyOverrides(o.keys));
  s.pad = restoreUnbound(DEFAULT_PAD, sanitizePadOverrides(o.pad));
  // signals (I2c): a preset that is not known falls back to the default, a pick that is not a colour to the default's
  if (!(PRESET_IDS as readonly unknown[]).includes(o.teamColours)) s.teamColours = SETTINGS_DEFAULT.teamColours;
  if (!isHex(o.ownColour)) s.ownColour = SETTINGS_DEFAULT.ownColour;
  if (!isHex(o.hostileColour)) s.hostileColour = SETTINGS_DEFAULT.hostileColour;
  if (!['auto', 'on', 'off'].includes(o.signalPulse as string)) s.signalPulse = 'auto';
  // the graphics choice (X1a): anything but the compatibility mode is Automatic
  s.graphics = o.graphics === 'compat' ? 'compat' : 'auto';
  // the display choices (TW2): a value that is not one of the steps falls back to the default
  const d = displayChoice({ scale: o.renderScale, aa: o.aa, dyn: o.dynRes });
  s.renderScale = d.scale; s.aa = d.aa; s.dynRes = d.dyn;
  // the frame-rate counter (task FPS): On unless the save turned it off (an older save has no field, so it gets On)
  s.showFps = o.showFps !== false;
  return s;
}

/** The three.js backend the page asks for (task X1a; owner, 2026-12-07, D50: "Keep ?backend=webgl as a recovery option
 *  that overrides the saved preference if the player can't reach Settings"): a `?backend=` value the renderer knows
 *  (auto, webgl, webgpu) wins; else the saved choice, Compatibility being the WebGL 2 backend. The page reads it once,
 *  at load (render/three/backend.ts backendPick) */
export function graphicsBackend(saved: 'auto' | 'compat', query: string | null): 'auto' | 'webgl' | 'webgpu' {
  if (query === 'auto' || query === 'webgl' || query === 'webgpu') return query;
  return saved === 'compat' ? 'webgl' : 'auto';
}

/** whether signals pulse: the player's choice, or with 'auto' the system's reduced-motion setting (owner, 2026-12-02) */
export function signalsPulse(choice: 'auto' | 'on' | 'off', systemReducedMotion: boolean): boolean {
  return choice === 'on' || (choice === 'auto' && !systemReducedMotion);
}
