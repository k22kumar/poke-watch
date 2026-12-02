// The signal language (task I2c; WORLDGEN3D Q23.4): the registry's invariants and the class F lint (scripts/lib/
// signallint.ts). These are invariants of the language, never a feel value: the look values are the owner's pick from the
// sheet (docs/looksheet/2026-12-02-signals) and live in rules/signals.ts SIGNAL_LOOK.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ENV_CUES, FEEDBACK_TONES, SIGNALS, SIGNAL_KINDS, SIGNAL_LOOK, TEAM_TRAITS, signalLookFrom, traitsOf } from '../src/rules/signals';
import { PRESETS, PRESET_IDS, teamPalettes, toHex } from '../src/rules/teamcolours';
import { RENDERINGS, SIGNAL_THRESHOLDS, contrast, rendered, teamsApart } from '../src/render/signalcolour';
import { LINT_BINDINGS, bindingGrounds, contrastRows, imitationFindings, signalLint, teamRows, traitFindings } from '../scripts/lib/signallint';
import { BIOME_BINDINGS, DESIGNED_BINDINGS } from '../src/rules/styles/bindings';

test('every kind declares a shape, an icon and one occlusion rule; kinds and teams read apart without colour', () => {
  assert.deepEqual(traitFindings(), []);
  for (const k of SIGNAL_KINDS) assert.ok(['always', 'silhouette', 'world'].includes(SIGNALS[k].occlusion), k);
  const diff = (['edge', 'stroke'] as const).filter((t) => TEAM_TRAITS.own[t] !== TEAM_TRAITS.hostile[t]);
  assert.equal(diff.length, 2, 'own and hostile differ by two non-colour traits (Q23.4(d))');
});

test('the occlusion rules the owner answered (2026-12-02) and CL-Q7', () => {
  // marks on an enemy hide with its body (answer 1); attack warnings and attacks aimed at the player never do (CL-Q7)
  for (const k of ['raider', 'damage'] as const) assert.equal(SIGNALS[k].occlusion, 'world', k);
  for (const k of ['telegraph', 'incoming', 'own-marker', 'aim', 'guard', 'objective', 'hazard-warning'] as const) assert.equal(SIGNALS[k].occlusion, 'always', k);
  assert.equal(SIGNALS['own-silhouette'].occlusion, 'silhouette');
  // no proximity threat ring (answer 2): nothing in the language reveals an enemy because it is near
  assert.ok(!(SIGNAL_KINDS as readonly string[]).some((k) => /threat|ring-edge|proximity/.test(k)));
});

test('meaningful variants differ by a static non-colour trait, never by colour or motion alone', () => {
  for (const k of SIGNAL_KINDS) {
    const vs = Object.keys(SIGNALS[k].variants ?? {});
    for (let a = 0; a < vs.length; a++) for (let b = a + 1; b < vs.length; b++) {
      const A = traitsOf(k, vs[a]), B = traitsOf(k, vs[b]);
      assert.ok(A.icon !== B.icon || A.pattern !== B.pattern || A.scale !== B.scale || A.text !== B.text, `${k}: ${vs[a]} / ${vs[b]}`);
    }
  }
  // the lint catches a variant that differs only by colour or motion
  const saved = SIGNALS.aim.variants!.blocked;
  SIGNALS.aim.variants!.blocked = { means: 'test', pulse: 'fast' };
  try { assert.ok(traitFindings().some((f) => f.check === 'variants apart' && /motion/.test(f.detail))); } finally { SIGNALS.aim.variants!.blocked = saved; }
});

test('no environment cue imitates the signal language; the station cue uses none of it', () => {
  assert.deepEqual(imitationFindings(), []);
  assert.equal(ENV_CUES['station-inactive'].strict, true);
  ENV_CUES.__probe = { means: 'test', where: 'test', uses: ['keyline', 'pulse'] };
  try { assert.equal(imitationFindings().length, 1); } finally { delete ENV_CUES.__probe; }
});

test('the contrast lint covers every binding the 3D view can draw at its fixed hour, in five renderings', () => {
  assert.deepEqual([...LINT_BINDINGS].sort(), [...Object.keys(BIOME_BINDINGS), ...Object.keys(DESIGNED_BINDINGS)].sort());
  assert.ok(LINT_BINDINGS.includes('basin'), 'F158: the concept binding is linted before the pick');
  const rows = contrastRows();
  assert.equal(rows.length, LINT_BINDINGS.length * 3 * RENDERINGS.length);
  const bad = rows.filter((r) => !r.pass);
  assert.deepEqual(bad, [], 'a keyline tone reaches the threshold against every lightest, darkest and most saturated ground');
  // the grounds are real extremes: the darkest is darker than the lightest on every binding
  for (const b of LINT_BINDINGS) { const g = bindingGrounds(b); assert.ok(g.darkest.L < g.lightest.L, b); }
});

test('the lint fails a keyline that cannot reach the threshold (the check bites)', () => {
  const grey = { ...SIGNAL_LOOK, keyDark: [0.5, 0.5, 0.5] as [number, number, number], keyLight: [0.55, 0.55, 0.55] as [number, number, number] };
  assert.ok(contrastRows(grey).some((r) => !r.pass));
  assert.equal(signalLint(grey).pass, false);
});

test('every preset keeps own and hostile apart in colour, greyscale and three simulated deficiencies', () => {
  for (const t of teamRows()) assert.ok(t.pass, `${t.preset}: ${JSON.stringify(t.per)}`);
  assert.deepEqual([...PRESET_IDS].filter((p) => p !== 'custom').sort(), Object.keys(PRESETS).sort());
  // a custom pair the player picks can fail: Settings warns, the game allows it (owner, 2026-12-02)
  const P = teamPalettes('custom', '#ff3030', '#ff3a2a');
  assert.equal(teamsApart(P.own, P.hostile).pass, false);
});

test('the simulations behave: greyscale removes hue; a red-green deficiency merges red and green', () => {
  const red: [number, number, number] = [1, 0, 0], green: [number, number, number] = [0, 0.55, 0];
  const g = rendered(red, 'greyscale');
  assert.ok(Math.abs(g[0] - g[1]) < 1e-9 && Math.abs(g[1] - g[2]) < 1e-9);
  assert.ok(contrast([0, 0, 0], [1, 1, 1]) > 20.9);
  const d0 = Math.hypot(...red.map((v, i) => v - green[i]));
  const dr = rendered(red, 'deuteranopia'), dg = rendered(green, 'deuteranopia');
  assert.ok(Math.hypot(...dr.map((v, i) => v - dg[i])) < d0 / 2);
});

test('the dev look parameters are clamped and the defaults pass the lint', () => {
  assert.equal(signalLint().pass, true);
  const v = signalLookFrom(new URLSearchParams('sigkey=9&sigunder=-1&sigpat=chevron'));
  assert.equal(v.look.keyline, 0.2); assert.equal(v.look.underlay, 0); assert.equal(v.telegraphPattern, 'chevron');
  assert.equal(signalLookFrom(new URLSearchParams('sigpat=nope')).telegraphPattern, undefined);
  assert.equal(SIGNAL_THRESHOLDS.keyline, 3);
  assert.equal(toHex([1, 0, 0.5]), '#ff0080');
});

test('the hit numbers keep their own tones (owner, 2026-12-02); every other kind takes its side\'s team colour', () => {
  for (const k of SIGNAL_KINDS) assert.equal(SIGNALS[k].colour ?? 'team', k === 'damage' || k === 'own-feedback' ? 'feedback' : 'team', k);
  assert.deepEqual(Object.keys(FEEDBACK_TONES.damage).sort(), Object.keys(SIGNALS.damage.variants!).sort());
  assert.deepEqual(Object.keys(FEEDBACK_TONES['own-feedback']).sort(), Object.keys(SIGNALS['own-feedback'].variants!).sort());
});
