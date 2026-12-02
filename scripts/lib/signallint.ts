// The signal lint (task I2c; WORLDGEN3D Q23.4, Q12(d) class F: render-side, offline, a gate on a look before it ships).
// Headless: the on-screen ground colours come from the world material's own maths (render/world3d/tones.ts faceTone,
// then the output step's grading, render/three/passes.ts grade), and a signal's colour on screen is its own (the signal
// composite runs after grading and has no fog or bloom: tools/three-signal.mjs checks that in the browser).
//   1. traits: every kind declares a shape, an icon and one occlusion rule; kinds differ by ≥ 2 static non-colour traits;
//      the teams differ by ≥ 2; meaningful variants differ by a static non-colour trait (never by colour or motion alone)
//   2. no imitation: an environment cue uses at most one reserved trait (a strict one none)
//   3. contrast: a keyline tone reaches SIGNAL_THRESHOLDS.keyline against the lightest, the darkest and the most saturated
//      resolved ground of every binding at its fixed hour, in colour, greyscale and three simulated deficiencies
//   4. teams: every preset keeps own and hostile SIGNAL_THRESHOLDS.teams apart in every rendering
// and, for information only, the hero band (Q18.5 as superseded): how near each binding's grounds come to each team colour.
import { BIOME_BINDINGS, DESIGNED_BINDINGS, type StyleRole } from '../../src/rules/styles/bindings';
import { resolve, type ResolvedStyle } from '../../src/rules/styles/resolve';
import { lightAt, type LightUniforms } from '../../src/render/world3d/lighting';
import { faceTone } from '../../src/render/world3d/tones';
import { ENV_CUES, SIGNALS, SIGNAL_KINDS, SIGNAL_LOOK, STATIC_TRAITS, TEAM_TRAITS, traitsOf, type SignalKind, type SignalLook } from '../../src/rules/signals';
import { PRESETS, type Rgb } from '../../src/rules/teamcolours';
import { RENDERINGS, SIGNAL_THRESHOLDS, chroma, contrast, deltaE, lab, linToSrgb, rendered, teamsApart, type Rendering } from '../../src/render/signalcolour';

type V3 = [number, number, number];

// ---- the grounds --------------------------------------------------------------------------------------------------

/** passes.ts grade(): display-space lift, gain, gamma per channel, then saturation around luminance */
export function gradeDisplay(c: V3, L: LightUniforms): V3 {
  const x = c.map((v, i) => Math.max(0, (v + L.lift[i] * (1 - v)) * L.gain[i]) ** (1 / L.gamma[i])) as V3;
  const l = 0.2126 * x[0] + 0.7152 * x[1] + 0.0722 * x[2];
  return x.map((v) => Math.min(1, Math.max(0, l + (v - l) * L.saturation))) as V3;
}
/** a linear lit tone as the screen shows it (sRGB after the output step and grading; fog and vignette left out: near
 *  the player, where signals are read, the fog has not started) */
export const onScreen = (lin: V3, L: LightUniforms): V3 => gradeDisplay(lin.map((v) => linToSrgb(Math.min(1, v))) as V3, L);

const FACES: V3[] = [[0, 1, 0], [1, 0, 0], [-1, 0, 0], [0, 0, 1], [0, 0, -1]];

export interface Ground { binding: string; role: string; face: string; lit: boolean; rgb: V3; L: number; C: number }

/** every resolved surface a binding draws at its fixed hour: each role's top and four sides, lit and in shadow, and its
 *  liquids, as the screen shows them */
export function groundsOf(S: ResolvedStyle, L: LightUniforms): Ground[] {
  const out: Ground[] = [];
  const dark = { ...L, sun: [0, 0, 0] as V3 };
  for (const role of Object.keys(S.roles) as StyleRole[]) {
    FACES.forEach((n, fi) => {
      for (const [lit, Lx] of [[true, L], [false, dark]] as const) {
        const rgb = onScreen(faceTone(S, Lx, role, n), L);
        const [l] = lab(rgb);
        out.push({ binding: S.binding, role, face: fi === 0 ? 'top' : 'side', lit, rgb, L: l, C: chroma(rgb) });
      }
    });
  }
  for (const [id, liq] of Object.entries(S.liquids)) {
    const h = liq.colour, rgb = onScreen([1, 3, 5].map((k) => (parseInt(h.slice(k, k + 2), 16) / 255)).map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)) as V3, L);
    out.push({ binding: S.binding, role: `liquid:${id}`, face: 'top', lit: true, rgb, L: lab(rgb)[0], C: chroma(rgb) });
  }
  return out;
}

/** the three grounds Q23.4(b) names: the lightest, the darkest and the most saturated */
export function extremes(g: Ground[]) {
  const by = (f: (x: Ground) => number, max: boolean) => g.reduce((a, b) => ((max ? f(b) > f(a) : f(b) < f(a)) ? b : a));
  return { lightest: by((x) => x.L, true), darkest: by((x) => x.L, false), saturated: by((x) => x.C, true) };
}

/** every binding the 3D view can draw: today's biome bindings and the designed ones (G1c's `basin`, F158) */
export const LINT_BINDINGS = [...Object.keys(BIOME_BINDINGS), ...Object.keys(DESIGNED_BINDINGS)];

export function bindingGrounds(binding: string) {
  const S = resolve('lowpoly', binding), L = lightAt(S.time, S.time.hour);
  const all = groundsOf(S, L);
  return { binding, hour: S.time.hour, all, ...extremes(all) };
}

// ---- 1. traits ----------------------------------------------------------------------------------------------------

export interface Finding { check: string; subject: string; detail: string }

export function traitFindings(): Finding[] {
  const f: Finding[] = [];
  const kinds = SIGNAL_KINDS as readonly SignalKind[];
  for (const k of kinds) {
    const d = SIGNALS[k];
    if (!d.shape || !d.occlusion) f.push({ check: 'declares', subject: k, detail: 'a shape and an occlusion rule' });
    // an icon on the kind, or on every variant; a text or a silhouette is identified by its shape (decided without
    // asking, docs/RENDER3D.md "Signals (I2c)")
    const iconed = d.icon !== 'none' || (!!d.variants && Object.values(d.variants).every((v) => v.icon && v.icon !== 'none'));
    if (!iconed && d.shape !== 'text' && d.shape !== 'silhouette') f.push({ check: 'declares', subject: k, detail: 'an icon' });
  }
  for (let a = 0; a < kinds.length; a++) for (let b = a + 1; b < kinds.length; b++) {
    const A = traitsOf(kinds[a]), B = traitsOf(kinds[b]);
    const diff = STATIC_TRAITS.filter((t) => A[t] !== B[t]);
    if (diff.length < 2) f.push({ check: 'kinds apart', subject: `${kinds[a]} / ${kinds[b]}`, detail: `${diff.length} static non-colour trait(s) differ (${diff.join(', ') || 'none'})` });
  }
  const tdiff = (['edge', 'stroke'] as const).filter((t) => TEAM_TRAITS.own[t] !== TEAM_TRAITS.hostile[t]);
  if (tdiff.length < 2) f.push({ check: 'teams apart', subject: 'own / hostile', detail: `${tdiff.length} non-colour trait(s) differ` });
  for (const k of kinds) {
    const vs = Object.keys(SIGNALS[k].variants ?? {});
    for (let a = 0; a < vs.length; a++) for (let b = a + 1; b < vs.length; b++) {
      const A = traitsOf(k, vs[a]), B = traitsOf(k, vs[b]);
      const diff = (['icon', 'pattern', 'scale', 'text'] as const).filter((t) => A[t] !== B[t]);
      if (!diff.length) f.push({ check: 'variants apart', subject: `${k}: ${vs[a]} / ${vs[b]}`, detail: A.pulse !== B.pulse ? 'only motion differs' : 'only colour differs' });
    }
  }
  return f;
}

// ---- 2. no imitation ----------------------------------------------------------------------------------------------

export function imitationFindings(): Finding[] {
  const f: Finding[] = [];
  for (const [id, c] of Object.entries(ENV_CUES)) {
    if (c.strict && c.uses.length) f.push({ check: 'no imitation', subject: id, detail: `uses ${c.uses.join(', ')} (allowed: none)` });
    else if (c.uses.length >= 2) f.push({ check: 'no imitation', subject: id, detail: `combines ${c.uses.join(', ')}` });
  }
  return f;
}

// ---- 3. contrast --------------------------------------------------------------------------------------------------

export interface ContrastRow { binding: string; ground: 'lightest' | 'darkest' | 'saturated'; role: string; rendering: Rendering; dark: number; light: number; best: number; pass: boolean }

/** the keyline tones against the grounds; a signal's keyline is the same for every kind, so one row per ground and
 *  rendering covers every kind that has one (each does: the traits check) */
export function contrastRows(look: SignalLook = SIGNAL_LOOK, bindings = LINT_BINDINGS): ContrastRow[] {
  const rows: ContrastRow[] = [];
  for (const b of bindings) {
    const G = bindingGrounds(b);
    for (const which of ['lightest', 'darkest', 'saturated'] as const) {
      const g = G[which];
      for (const r of RENDERINGS) {
        const gr = rendered(g.rgb, r), dark = contrast(rendered(look.keyDark, r), gr), light = contrast(rendered(look.keyLight, r), gr);
        const best = Math.max(dark, light);
        rows.push({ binding: b, ground: which, role: `${g.role} ${g.face}${g.lit ? '' : ' (shadow)'}`, rendering: r, dark: +dark.toFixed(2), light: +light.toFixed(2), best: +best.toFixed(2), pass: best >= SIGNAL_THRESHOLDS.keyline });
      }
    }
  }
  return rows;
}

/** for information: each kind's fill (its side's main colour) against the same grounds, the lowest ratio per binding */
export function fillContrast(bindings = LINT_BINDINGS) {
  const P = PRESETS.standard, NEU: Rgb = [1, 0.82, 0.23];
  const side = { own: P.own.main, hostile: P.hostile.main, neutral: NEU };
  return bindings.map((b) => {
    const G = bindingGrounds(b);
    const per = Object.fromEntries((Object.keys(side) as (keyof typeof side)[]).map((s) => [s, +Math.min(...(['lightest', 'darkest', 'saturated'] as const).map((w) => contrast(side[s], G[w].rgb))).toFixed(2)]));
    return { binding: b, ...per };
  });
}

// ---- 4. teams -----------------------------------------------------------------------------------------------------

export function teamRows() {
  return Object.entries(PRESETS).map(([id, p]) => ({ preset: id, ...teamsApart(p.own, p.hostile) }));
}

// ---- the hero band (information) ----------------------------------------------------------------------------------

/** how near each binding's surfaces come to each team's main colour (the lowest ΔE), standard preset */
export function heroBand(bindings = LINT_BINDINGS) {
  const P = PRESETS.standard;
  return bindings.map((b) => {
    const all = bindingGrounds(b).all;
    const near = (c: Rgb) => all.reduce((a, g) => { const d = deltaE(c, g.rgb); return d < a.d ? { d, role: `${g.role} ${g.face}${g.lit ? '' : ' (shadow)'}` } : a; }, { d: Infinity, role: '' });
    const o = near(P.own.main), h = near(P.hostile.main);
    return { binding: b, own: { dE: +o.d.toFixed(1), role: o.role }, hostile: { dE: +h.d.toFixed(1), role: h.role } };
  });
}

export function signalLint(look: SignalLook = SIGNAL_LOOK) {
  const traits = traitFindings(), imitation = imitationFindings(), contrast = contrastRows(look), teams = teamRows();
  const pass = !traits.length && !imitation.length && contrast.every((r) => r.pass) && teams.every((t) => t.pass);
  return { pass, traits, imitation, contrast, teams, thresholds: SIGNAL_THRESHOLDS };
}
