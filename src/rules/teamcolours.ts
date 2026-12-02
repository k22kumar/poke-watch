// Team colours (task I2c; WORLDGEN3D Q23.4; owner 2026-12-02, docs/tasks/I2c.md "Answers" 3): a player setting, never
// a map's or a Pokémon's colour. Each side has a main colour and a second one (a Raider tag, a critical hit); every
// signal also carries its side's shape traits (rules/signals.ts TEAM_TRAITS), so no signal relies on colour alone.
// The presets keep own and hostile apart in colour, in greyscale and under simulated protanopia, deuteranopia and
// tritanopia (the lint: render/signalcolour.ts, tests/signals.test.ts). Custom takes the player's two picks; a pair
// that fails the check is allowed, with a warning in Settings.
// Presentation only: these never change what a player can see or detect.
import type { Side } from './signals';

export type Rgb = [number, number, number];
export interface TeamPalette { main: Rgb; alt: Rgb }
export interface Preset { name: string; own: TeamPalette; hostile: TeamPalette }

export const PRESET_IDS = ['standard', 'protanopia', 'deuteranopia', 'tritanopia', 'custom'] as const;
export type PresetId = (typeof PRESET_IDS)[number];

const hex = (h: string): Rgb => [parseInt(h.slice(1, 3), 16) / 255, parseInt(h.slice(3, 5), 16) / 255, parseInt(h.slice(5, 7), 16) / 255];
export const toHex = (c: Rgb): string => '#' + c.map((v) => Math.round(Math.min(1, Math.max(0, v)) * 255).toString(16).padStart(2, '0')).join('');
export const isHex = (s: unknown): s is string => typeof s === 'string' && /^#[0-9a-fA-F]{6}$/.test(s);
export const fromHex = hex;

/** the defaults of Q23.4 (own white and cyan, hostile red and orange), today's tones (render/renderer.ts OWN, the
 *  hostile telegraph and the Raider tag), and one preset per common colour-vision deficiency. Provisional: the owner sees
 *  each on the sheet (docs/looksheet/2026-12-02-signals) */
export const PRESETS: Record<Exclude<PresetId, 'custom'>, Preset> = {
  standard: { name: 'Standard', own: { main: hex('#8cf2ff'), alt: hex('#ffffff') }, hostile: { main: hex('#ff3838'), alt: hex('#ff9a26') } },
  // red-green (L cones missing): blue against orange-yellow, far apart in lightness too
  protanopia: { name: 'Red-green (protanopia)', own: { main: hex('#9fd4ff'), alt: hex('#ffffff') }, hostile: { main: hex('#c86a00'), alt: hex('#ffb000') } },
  // red-green (M cones missing): the same axis, the hostile a touch redder
  deuteranopia: { name: 'Red-green (deuteranopia)', own: { main: hex('#a6ccff'), alt: hex('#ffffff') }, hostile: { main: hex('#b85c00'), alt: hex('#f0a000') } },
  // blue-yellow (S cones missing): cyan-teal against red-magenta
  tritanopia: { name: 'Blue-yellow (tritanopia)', own: { main: hex('#8ff7ec'), alt: hex('#ffffff') }, hostile: { main: hex('#d8004e'), alt: hex('#ff6f9a') } },
};
export const PRESET_DEFAULT: Exclude<PresetId, 'custom'> = 'standard';

/** the neutral side's tone (the objective; not a team) */
export const NEUTRAL: TeamPalette = { main: hex('#ffd23a'), alt: hex('#fff3a0') };

/** a custom pick's second colour: the main one lightened toward white */
export const altOf = (c: Rgb): Rgb => c.map((v) => v + (1 - v) * 0.45) as Rgb;

/** the palettes a renderer draws with, from the saved setting (a preset id, and the custom picks) */
export function teamPalettes(preset: unknown, ownPick?: unknown, hostilePick?: unknown): Record<Side, TeamPalette> {
  if (preset === 'custom') {
    const base = PRESETS[PRESET_DEFAULT];
    const own = isHex(ownPick) ? hex(ownPick) : base.own.main, hostile = isHex(hostilePick) ? hex(hostilePick) : base.hostile.main;
    return { own: { main: own, alt: altOf(own) }, hostile: { main: hostile, alt: altOf(hostile) }, neutral: NEUTRAL };
  }
  const p = PRESETS[(PRESET_IDS as readonly unknown[]).includes(preset) ? (preset as Exclude<PresetId, 'custom'>) : PRESET_DEFAULT];
  return { own: p.own, hostile: p.hostile, neutral: NEUTRAL };
}
