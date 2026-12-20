// The signal language (task I2c; docs/WORLDGEN3D.md Q23.4, owner 2026-11-24; docs/tasks/I2c.md "Answers", owner
// 2026-12-02). One typed registry is the single source of truth for every combat signal: what it is, its shape, its
// icon, its two-tone keyline, its underlay, its pattern, its pulse, the side whose colour it takes, and its one
// occlusion rule. Every renderer reads it (the 3D scene's signal pass, the page's DOM marks in the 3D view, the lint)
// and adapts the signal to its medium without changing its meaning or its traits.
//
// A signal is a mark that warns of harm to the player, or tells the player about their own Pokémon, a team or an
// objective (docs/tasks/I2c.md, the sorting test). Everything else is an effect or an environment cue: those may use at
// most one reserved trait (ENV_CUES below, the lint's "no imitation").
//
// Presentation only: the sim never reads this file, and nothing here changes what the player's Pokémon can see. The
// occlusion rule says how a renderer obeys the visibility shares (render/gate.ts; the body policy in rules/visibility.ts,
// D26); it never widens them.

/** the signal kinds (an id union: a missing implementation is a type error wherever a Record of them is kept) */
export const SIGNAL_KINDS = [
  'own-marker', 'own-silhouette', 'own-coat', 'guard', 'own-telegraph', 'own-feedback',
  'telegraph', 'incoming', 'raider', 'damage',
  'objective', 'hazard-warning',
] as const;
export type SignalKind = (typeof SIGNAL_KINDS)[number];

/** whose colour a signal takes. Own and hostile are the player's team colours (rules/teamcolours.ts); neutral is the
 *  objective's fixed tone. Teammates join with T1 and T2 (data room only: no teammate colour yet) */
export const SIDES = ['own', 'hostile', 'neutral'] as const;
export type Side = (typeof SIDES)[number];

/** Q23.4(c): each kind declares exactly one */
export type Occlusion = 'always' | 'silhouette' | 'world';

/** the closed lists of non-colour traits. Ids are stable: the shader reads their index. The `reticle` shape and the
 *  `cross` and `blocked` icons have no kind since AR removed the aim preview (2026-12-02); they keep their ids */
export const SHAPES = ['ring', 'reticle', 'area', 'strip', 'bracket', 'tag', 'silhouette', 'text', 'pointer'] as const;
export type Shape = (typeof SHAPES)[number];
/** `fill` (task TW2, D54 item 6): a smooth, semi-transparent fill, the own silhouette's since TW2 (in place of `checker`;
 *  render/three/passes.ts draws it, at the testing panel's opacity and colour) */
export const PATTERNS = ['solid', 'dash', 'chevron', 'dots', 'checker', 'stripe', 'fill'] as const;
export type Pattern = (typeof PATTERNS)[number];
export const PULSES = ['none', 'slow', 'fast', 'beat'] as const;
export type Pulse = (typeof PULSES)[number];
/** the icons are code-made (Q23.6; `iconAtlas` in render/three/signals.ts paints them): one per kind, and one per meaningful variant
 *  where the variant needs its own (the coat) */
export const ICONS = ['none', 'you', 'cross', 'blocked', 'shield', 'spark', 'burst', 'warn', 'arrow', 'flag', 'hex', 'wave', 'flame', 'drop', 'flake', 'bolt'] as const;
export type Icon = (typeof ICONS)[number];
/** a side's edge: smooth (own, neutral) or notched (hostile), and its stroke: solid, dashed or doubled. Q23.4(d): two
 *  non-colour traits that identify each team, whatever its colours */
export type Edge = 'smooth' | 'notched';
export type Stroke = 'solid' | 'dashed' | 'double';
export const TEAM_TRAITS: Record<Side, { edge: Edge; stroke: Stroke }> = {
  own: { edge: 'smooth', stroke: 'solid' },
  hostile: { edge: 'notched', stroke: 'dashed' },
  neutral: { edge: 'smooth', stroke: 'double' },
};

/** a variant inside a kind that carries meaning: it differs from its siblings by a non-colour trait (Q23.4(a)) */
export interface SignalVariant {
  /** what it tells the player (game terms) */
  means: string;
  /** the traits it changes (at least one non-colour trait differs from every sibling: the lint) */
  icon?: Icon; pattern?: Pattern; pulse?: Pulse;
  /** size against the kind's base (1) */
  scale?: number;
  /** a DOM mark's text form: `{n}` is the number */
  text?: string;
}

export interface SignalDef {
  /** what it tells the player (game terms) */
  means: string;
  side: Side;
  shape: Shape;
  icon: Icon;
  /** the two-tone keyline (a dark and a light band around the shape) */
  keyline: boolean;
  /** a dark underlay beneath a ground mark */
  underlay: boolean;
  pattern: Pattern;
  pulse: Pulse;
  occlusion: Occlusion;
  /** where it lies: flat on the ground, facing the screen, or a DOM mark over the view */
  face: 'ground' | 'screen' | 'dom';
  /** the colour it takes: its side's team colour, or its own tones (FEEDBACK_TONES: the hit numbers' colour tells how
   *  good a hit was, not whose side it is on; owner, 2026-12-02). Absent: 'team' */
  colour?: 'team' | 'feedback';
  variants?: Record<string, SignalVariant>;
}

/**
 * The registry. Occlusion rules (CL-Q7; owner 2026-12-02 answer 1): attack warnings and attacks aimed at the player,
 * the player's own marks and the objective are always visible; marks on an enemy hide with its body ("hidden by the
 * world", through the information gate); the own Pokémon draws a silhouette through cover.
 * There is no proximity threat ring (owner, 2026-12-02, answer 2): nothing reveals an enemy because it is near.
 */
export const SIGNALS: Record<SignalKind, SignalDef> = {
  'own-marker': {
    means: 'where your Pokémon stands and which way it faces', side: 'own', shape: 'ring', icon: 'you',
    keyline: true, underlay: false, pattern: 'solid', pulse: 'none', occlusion: 'always', face: 'ground',
  },
  'own-silhouette': {
    means: 'your Pokémon behind cover', side: 'own', shape: 'silhouette', icon: 'none',
    keyline: true, underlay: false, pattern: 'fill', pulse: 'none', occlusion: 'silhouette', face: 'screen',
  },
  'own-coat': {
    means: 'the coat on your Pokémon (scorched, soaked, chilled, charged)', side: 'own', shape: 'ring', icon: 'none',
    keyline: true, underlay: false, pattern: 'dots', pulse: 'none', occlusion: 'always', face: 'ground',
    variants: {
      scorched: { means: 'scorched', icon: 'flame' }, soaked: { means: 'soaked', icon: 'drop' },
      chilled: { means: 'chilled', icon: 'flake' }, charged: { means: 'charged', icon: 'bolt' },
    },
  },
  guard: {
    means: 'your Pokémon is guarding', side: 'own', shape: 'ring', icon: 'shield',
    keyline: true, underlay: false, pattern: 'stripe', pulse: 'none', occlusion: 'always', face: 'ground',
    variants: {
      brace: { means: 'bracing: hits are reduced' },
      deflect: { means: 'the deflect window: a hit now is turned away', icon: 'spark', scale: 1.3, pattern: 'solid' },
    },
  },
  'own-telegraph': {
    means: 'where your own move will land', side: 'own', shape: 'area', icon: 'burst',
    keyline: true, underlay: true, pattern: 'dots', pulse: 'none', occlusion: 'always', face: 'ground',
  },
  'own-feedback': {
    means: 'damage taken and health gained by your Pokémon', side: 'own', shape: 'text', icon: 'none',
    keyline: true, underlay: false, pattern: 'solid', pulse: 'none', occlusion: 'always', face: 'dom', colour: 'feedback',
    variants: { hurt: { means: 'damage taken', text: '-{n}' }, heal: { means: 'health gained', text: '+{n}' } },
  },
  telegraph: {
    means: 'an enemy attack will land here', side: 'hostile', shape: 'area', icon: 'warn',
    keyline: true, underlay: true, pattern: 'chevron', pulse: 'none', occlusion: 'always', face: 'ground',
    variants: {
      area: { means: 'an area attack' },
      line: { means: 'a line attack', icon: 'arrow', pattern: 'stripe' },
    },
  },
  incoming: {
    means: 'an enemy shot or a thrown object flies at you', side: 'hostile', shape: 'bracket', icon: 'arrow',
    keyline: true, underlay: false, pattern: 'solid', pulse: 'fast', occlusion: 'always', face: 'screen',
  },
  raider: {
    means: 'this enemy is a Raider: it attacks the point', side: 'hostile', shape: 'tag', icon: 'flag',
    keyline: true, underlay: false, pattern: 'dash', pulse: 'none', occlusion: 'world', face: 'ground',
  },
  damage: {
    means: 'your hit landed on an enemy, and how well', side: 'hostile', shape: 'text', icon: 'none',
    keyline: true, underlay: false, pattern: 'solid', pulse: 'none', occlusion: 'world', face: 'dom', colour: 'feedback',
    variants: {
      plain: { means: 'a hit', text: '{n}' },
      crit: { means: 'a critical hit', text: '{n}!', scale: 1.3 },
      super: { means: 'super effective', text: '{n}+', scale: 1.15 },
      resisted: { means: 'resisted', text: '({n})', scale: 0.85 },
    },
  },
  objective: {
    means: 'the objective: where to go and how far it is charged', side: 'neutral', shape: 'area', icon: 'hex',
    keyline: true, underlay: true, pattern: 'solid', pulse: 'none', occlusion: 'always', face: 'ground',
    variants: {
      offered: { means: 'step on it to start', pulse: 'slow', pattern: 'dash' },
      active: { means: 'holding: it charges' },
    },
  },
  'hazard-warning': {
    means: 'the ground here is about to turn dangerous (the tide)', side: 'neutral', shape: 'area', icon: 'wave',
    keyline: true, underlay: true, pattern: 'stripe', pulse: 'beat', occlusion: 'always', face: 'ground',
  },
};

/** the hit numbers' own tones, by variant (owner, 2026-12-02: they keep their colours whatever the team colours; their
 *  meaning is also in their text and size). Today's tones (render/renderer.ts) */
export const FEEDBACK_TONES: { damage: Record<'plain' | 'crit' | 'super' | 'resisted', string>; 'own-feedback': Record<'hurt' | 'heal', string> } = {
  damage: { plain: '#ffffff', crit: '#ffe14a', super: '#ff8f5a', resisted: '#b8c0cc' },
  'own-feedback': { hurt: '#ff5a5a', heal: '#7dff8a' },
};

/** the non-colour traits of a kind (or one of its variants) as a comparable record */
export function traitsOf(kind: SignalKind, variant?: string) {
  const d = SIGNALS[kind], v = variant ? d.variants?.[variant] : undefined, t = TEAM_TRAITS[d.side];
  return {
    shape: d.shape, icon: v?.icon ?? d.icon, pattern: v?.pattern ?? d.pattern, pulse: v?.pulse ?? d.pulse,
    underlay: d.underlay, keyline: d.keyline, occlusion: d.occlusion, edge: t.edge, stroke: t.stroke,
    scale: v?.scale ?? 1, text: v?.text ?? '',
  };
}
export type Traits = ReturnType<typeof traitsOf>;
/** the traits that tell kinds apart without colour (motion counts only with a static twin: Q23.4(a), so pulse is not one) */
export const STATIC_TRAITS = ['shape', 'icon', 'pattern', 'underlay', 'edge', 'stroke'] as const;

/**
 * Environment cues and effects that borrow from the language: each declares the reserved traits it uses, and the lint
 * refuses one that combines two or more (Q23.4: "environment effects never imitate the complete signal language").
 * Reserved: the keyline, the underlay, a signal pattern, a signal pulse timing, a signal kind's icon, a team colour.
 * A new cue (a G2b hazard, a later station state) joins this list.
 */
export type Reserved = 'keyline' | 'underlay' | 'pattern' | 'pulse' | 'icon' | 'team-colour';
export interface EnvCue { means: string; where: string; uses: Reserved[]; strict?: boolean }
export const ENV_CUES: Record<string, EnvCue> = {
  // G1b's "not active yet" station cue (owner, G1b answer 2): a ground plate with the ability's icon and a hatched rim.
  // Its icons are the station glyphs (render/world3d/glyphs.ts), none of which is a signal icon. G1b's brief is
  // stricter: no keyline, signal pattern, pulse or team colour at all
  'station-inactive': { means: 'this station waits for an ability', where: 'render/world3d (G1b plates)', uses: [], strict: true },
  'element-ring': { means: 'a move\'s element landed here', where: 'render/renderer.ts ring events', uses: [] },
  'zone-pull': { means: 'a pull or vortex zone', where: 'render/renderer.ts zones', uses: [] },
  'zone-root': { means: 'a root zone', where: 'render/renderer.ts zones', uses: [] },
  'zone-attached': { means: 'a zone that follows its owner', where: 'render/renderer.ts zones', uses: [] },
  'zone-plain': { means: 'an element\'s ground zone', where: 'render/renderer.ts zones', uses: [] },
  'surface-state': { means: 'wet, burning, frozen, ash, rubble, grass, charged ground', where: 'render/renderer.ts cells', uses: [] },
  steam: { means: 'a steam zone (Q23 confirmed point 4)', where: 'render/renderer.ts ZK.steam', uses: [] },
  'enemy-coat': { means: 'an enemy\'s coat, a tint on its body (hidden with the body)', where: 'render/renderer.ts sprites', uses: [] },
  'thrown-own': { means: 'a body your Pokémon threw', where: 'render/renderer.ts bodies', uses: [] },
};

/** the look of the treatments (provisional, neutral: the owner picks from the sheet, docs/looksheet/2026-12-02-signals).
 *  Widths are shares of a mark's radius, with a floor in screen pixels */
export interface SignalLook {
  /** keyline: the dark outer band and the light inner band, each this share of the radius, at least `keyPx` pixels */
  keyline: number; keyPx: number;
  /** the two keyline tones (sRGB 0..1): dark and light */
  keyDark: [number, number, number]; keyLight: [number, number, number];
  /** the underlay's opacity under a ground mark */
  underlay: number;
  /** the stroke (the coloured band) as a share of the radius, at least `strokePx` pixels */
  stroke: number; strokePx: number;
  /** the area pattern's opacity, and the pattern's period in metres */
  fill: number; period: number;
  /** pulse periods (s) */
  slow: number; fast: number; beat: number;
  /** a ground icon's size as a share of the radius (max `iconMax` m) */
  icon: number; iconMax: number;
}
export const SIGNAL_LOOK: SignalLook = {
  keyline: 0.035, keyPx: 1, keyDark: [0.04, 0.05, 0.09], keyLight: [0.96, 0.97, 1],
  underlay: 0.35, stroke: 0.06, strokePx: 1.5, fill: 0.22, period: 0.6,
  slow: 1.25, fast: 0.3, beat: 0.8,
  icon: 0.3, iconMax: 0.45,
};

/** the dev look parameters of the sheet's variants (docs/looksheet/2026-12-02-signals): `sigkey` keyline share,
 *  `sigunder` underlay opacity, `sigpat` the telegraph's pattern. Pure: the page and the lint read the same */
export function signalLookFrom(p: { get(k: string): string | null }): { look: SignalLook; telegraphPattern?: Pattern } {
  const n = (k: string, lo: number, hi: number) => { const v = Number(p.get(k)); return p.get(k) !== null && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : undefined; };
  const look = { ...SIGNAL_LOOK };
  const k = n('sigkey', 0, 0.2); if (k !== undefined) look.keyline = k;
  const u = n('sigunder', 0, 1); if (u !== undefined) look.underlay = u;
  const pat = p.get('sigpat');
  return { look, telegraphPattern: pat && (PATTERNS as readonly string[]).includes(pat) ? (pat as Pattern) : undefined };
}

/** floats per instance in the 3D signal list (render/signalfill.ts packs, render/three/signals.ts reads):
 *  x y z r | shape pattern icon prog | rot len vis side | edge stroke underlay pulse | part alt face scale */
export const SIGNAL_STRIDE = 20;

/** the index of a trait value in its closed list (the shader's id) */
export const idOf = <T extends string>(list: readonly T[], v: T): number => list.indexOf(v);
