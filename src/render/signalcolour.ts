// Colour checks for the signal language (task I2c; WORLDGEN3D Q23.4(b), (d)): the renderings a signal must survive
// (colour, greyscale, simulated protanopia, deuteranopia and tritanopia), the WCAG 2.x contrast ratio, and CIE ΔE.
// Pure and DOM-free: the lint (tests/signals.test.ts, scripts/signallint.ts) and Settings' warning (ui) use the same
// functions, so the warning a player sees is the check the presets pass. A development aid, not a substitute for
// playtesting with players who have these deficiencies (owner, 2026-12-02).
import type { Rgb, TeamPalette } from '../rules/teamcolours';

export const RENDERINGS = ['colour', 'greyscale', 'protanopia', 'deuteranopia', 'tritanopia'] as const;
export type Rendering = (typeof RENDERINGS)[number];

export const srgbToLin = (c: number) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
export const linToSrgb = (c: number) => (c <= 0.0031308 ? 12.92 * c : 1.055 * Math.max(0, c) ** (1 / 2.4) - 0.055);
const lin3 = (c: Rgb): Rgb => [srgbToLin(c[0]), srgbToLin(c[1]), srgbToLin(c[2])];
const srgb3 = (c: Rgb): Rgb => [linToSrgb(c[0]), linToSrgb(c[1]), linToSrgb(c[2])];
const clamp01 = (v: number) => Math.min(1, Math.max(0, v));

/** Machado, Oliveira and Fernandes (2009), severity 1.0, on linear RGB */
const CVD: Record<'protanopia' | 'deuteranopia' | 'tritanopia', number[]> = {
  protanopia: [0.152286, 1.052583, -0.204868, 0.114503, 0.786281, 0.099216, -0.003882, -0.048116, 1.051998],
  deuteranopia: [0.367322, 0.860646, -0.227968, 0.280085, 0.672501, 0.047413, -0.01182, 0.04294, 0.968881],
  tritanopia: [1.255528, -0.076749, -0.178779, -0.078411, 0.930809, 0.147602, 0.004733, 0.691367, 0.3039],
};

/** relative luminance of a linear RGB colour */
export const lumLin = (c: Rgb) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];

/** an sRGB colour (0..1) as a viewer of `r` sees it, in sRGB */
export function rendered(c: Rgb, r: Rendering): Rgb {
  if (r === 'colour') return c;
  const l = lin3(c);
  if (r === 'greyscale') { const y = lumLin(l); return srgb3([y, y, y]); }
  const m = CVD[r];
  return srgb3([clamp01(m[0] * l[0] + m[1] * l[1] + m[2] * l[2]), clamp01(m[3] * l[0] + m[4] * l[1] + m[5] * l[2]), clamp01(m[6] * l[0] + m[7] * l[1] + m[8] * l[2])]);
}

/** WCAG 2.x contrast ratio of two sRGB colours */
export function contrast(a: Rgb, b: Rgb): number {
  const la = lumLin(lin3(a)), lb = lumLin(lin3(b));
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

/** CIE Lab of an sRGB colour (D65) */
export function lab(c: Rgb): Rgb {
  const [R, G, B] = lin3(c);
  const X = (R * 0.4124 + G * 0.3576 + B * 0.1805) / 0.95047, Y = R * 0.2126 + G * 0.7152 + B * 0.0722, Z = (R * 0.0193 + G * 0.1192 + B * 0.9505) / 1.08883;
  const t = (v: number) => (v > 0.008856 ? Math.cbrt(v) : 7.787 * v + 16 / 116);
  return [116 * t(Y) - 16, 500 * (t(X) - t(Y)), 200 * (t(Y) - t(Z))];
}
export const deltaE = (a: Rgb, b: Rgb) => { const A = lab(a), B = lab(b); return Math.hypot(A[0] - B[0], A[1] - B[1], A[2] - B[2]); };
/** chroma (CIE Lab) of an sRGB colour: the "most saturated" ground's measure */
export const chroma = (c: Rgb) => { const L = lab(c); return Math.hypot(L[1], L[2]); };

/**
 * The provisional thresholds (D10, set from measurement: docs/RENDER3D.md "Signals (I2c)").
 * - `keyline`: at least one keyline tone reaches this contrast ratio with every ground (the WCAG 2.x non-text mark).
 * - `teams`: the own and hostile main colours stay at least this CIE ΔE apart in every rendering.
 */
export const SIGNAL_THRESHOLDS = { keyline: 3, teams: 20 };

/** how far apart own and hostile stay in each rendering (ΔE of the main colours), and whether every one passes */
export function teamsApart(own: TeamPalette, hostile: TeamPalette, min = SIGNAL_THRESHOLDS.teams) {
  const per = Object.fromEntries(RENDERINGS.map((r) => [r, +deltaE(rendered(own.main, r), rendered(hostile.main, r)).toFixed(1)])) as Record<Rendering, number>;
  const worst = RENDERINGS.reduce((a, r) => (per[r] < per[a] ? r : a), RENDERINGS[0]);
  return { per, worst, min: per[worst], pass: per[worst] >= min };
}
