// Pokémon collision (task PC; owner D27, 2026-12-02): every Pokémon's body is solid to every other's, and what a contact
// does is data. Detection (src/sim/contacts.ts) only reports contacts; this table decides the response, by the context
// the moving Pokémon is in, then by its move, then by the exceptions. Pure: no sim state, runs in Node. The records and
// the owner's answers: docs/tasks/PC.md, docs/tasks/PC-R.md, docs/tasks/PC-P.md; the how-to: docs/COLLISION.md.
//
// On by default on the 3D stack (both flags on; task PC-P, after the owner's verdict of 2026-12-03 on playing it: keep C,
// "settle on c"; D46: "Collision first"). Off the 3D stack (the tile game, frozen until X1b: D8) nothing here is read.
//
// The owner's answers of 2026-12-03:
//   1. A dash into a crowd that cannot move: "Shove front one, stop". The dash shoves the first Pokémon it meets as far as
//      that one has room, and the dasher stops there. A shoved (knocked) body blocks against the bodies behind it, so
//      nothing chains through a line.
//   2. Teammates: "Solid, pass-through as a switch". The `teammates` exception is off by default.
//
// Task PC-R (the owner's D34, 2026-12-03): "I want weight and amount of force applied to be accounted together similar to
// real life". The response is variant C, the real-life push (the `conserve` drive): the attacker's weight, its speed and
// the move's strength against the target's weight, with a bounciness; a charger bounces back off a much heavier Pokémon
// ("Bounce back"). The front one is still the only one shoved. Variants A "mass decides" and B "attacks shove" were played
// against it and removed (the owner, 2026-12-03: "Remove them"; task PC-P).

/** what the moving Pokémon is doing when it meets another (the owner's contexts: movement, attacks, knockback, other) */
export type ContactContext = 'move' | 'dash' | 'knock' | 'other';
export const CONTACT_CONTEXTS: readonly ContactContext[] = ['move', 'dash', 'knock', 'other'];

/** One response. The mover always ends at the contact, never inside the other body; `block` then slides it along the
 *  other's side, `shove` also pushes the other. Pushing reads the properties the owner named: mass, size (through the
 *  bodies' radii, which set where the contact is), speed, momentum, applied force and resistance to displacement. */
export interface CollisionResponse {
  kind: 'block' | 'shove';
  /** what drives a shove: 'conserve', momentum conserved between the two bodies (task PC-R: see `shoveSpeed` and
   *  `reboundSpeed`). The one drive since task PC-P removed variant A's and B's */
  drive: 'conserve';
  /** a shove's and a bounce's speed at most (m/s) */
  maxShove: number;
  /** the bounciness e, 0 (the two bodies move on together) to 1 (a fully elastic hit) */
  bounce: number;
  /** k, how much of the move's knockback (m/s) adds to the mover's speed in its momentum */
  forcePart: number;
  /** dash only: the charge's hit keeps its own fixed knockback on the Pokémon it touched (true), or the shove alone
   *  pushes it (false; the owner for variant C, 2026-12-03: "Weight push replaces it") */
  hitKnock: boolean;
  /** after the contact the mover's motion into the other ends: a dash or a charge stops ("Shove front one, stop") */
  stop: boolean;
  /** after the contact the mover keeps the part of its move along the other's side */
  slide: boolean;
}

/** which pair of Pokémon an exception covers */
export type ExceptionPair = 'teammates' | 'opponents' | 'any';

/** An exception: a table entry, not a code path. The first one that is on and matches the contact decides it */
export interface CollisionException {
  on: boolean;
  pair: ExceptionPair;
  /** a match only when the mover has been blocked by Pokémon of this pair for at least this many seconds in a row */
  blockedFor?: number;
  /** a match only when the two bodies already overlap (a spawn, a teleport, a landing on top of one another) */
  overlapping?: boolean;
  /** a match only when one of the two hovers and the other walks */
  flyingVsGround?: boolean;
  /** the contexts it covers (absent: all) */
  contexts?: readonly ContactContext[];
  /** 'pass': no contact at all; 'soft': no block, the soft spacing (rules.enemy.separationForce) keeps them apart */
  then: 'pass' | 'soft';
  /** for the record */
  about: string;
}

const R = (r: Partial<CollisionResponse> & Pick<CollisionResponse, 'kind'>): CollisionResponse =>
  ({ drive: 'conserve', maxShove: 12, bounce: 0, forcePart: 0, hitKnock: true, stop: false, slide: true, ...r });

/** The response for each context: variant C "real-life push" (task PC-R, D34; kept by the owner, 2026-12-03). Ordinary
 *  movement and other actions block and slide, a knocked body blocks and stops. A charge's momentum (weight × (speed +
 *  forcePart × the move's knockback)) is shared with the other body by the two weights and the bounciness; the charger
 *  stops ("Shove front one, stop"), or bounces back off a body heavier than its weight ÷ bounce. Starting values
 *  (docs/tasks/PC-R.md "Record"): with Tauros' Tackle, Rattata 30 (the cap; 33 uncapped), Geodude 27.9 and Snorlax
 *  5.5 m/s; Squirtle's Tackle into Snorlax bounces Squirtle back at 4.3 m/s and shoves Snorlax at 0.7 m/s */
export const COLLISION_RESPONSES: Record<ContactContext, CollisionResponse> = {
  move: R({ kind: 'block' }),
  dash: R({ kind: 'shove', bounce: 0.2, forcePart: 0.5, maxShove: 30, hitKnock: false, stop: true, slide: false }),
  knock: R({ kind: 'block', stop: true, slide: false }),
  other: R({ kind: 'block' }),
};

/** The rule block (rules.collision). Every number is a tunable; the per-Pokémon mass and resistance come through the
 *  balance rules (src/rules/balance.ts `mass`, `resistance`) */
export const COLLISION_DEFAULT = {
  /** the response for each context */
  responses: COLLISION_RESPONSES,
  /** a move that names its own response (its key → a response); it replaces the context's for that move's dash */
  byMove: {} as Record<string, CollisionResponse>,
  /** the exceptions, checked in this order */
  exceptions: {
    teammates: { on: false, pair: 'teammates', then: 'pass', about: 'teammates pass through each other (the owner, 2026-12-03: solid by default, this is the switch)' },
    overlap: { on: true, pair: 'teammates', overlapping: true, then: 'soft', about: 'two teammates that already overlap (a spawn, a landing) are not held together: the soft spacing parts them. Opponents that overlap are never pushed deeper: a move that would is clipped where it starts, and any move apart is free' },
    queue: { on: true, pair: 'teammates', blockedFor: 0.75, contexts: ['move'], then: 'soft', about: 'a Pokémon held up by its own side for this long in a narrow place stops blocking on them and keeps a soft spacing while it stays pressed against them (the clock resets on a tick it meets none of its side), so a queue never deadlocks' },
    flyers: { on: false, pair: 'any', flyingVsGround: true, then: 'pass', about: 'a hovering Pokémon and a walking one pass each other (off: their bodies meet where their heights overlap)' },
  } as Record<string, CollisionException>,
  /** the mass (kg) of a Pokémon with no canonical weight */
  defaultMass: 30,
  /** a body counts as knocked when its knockback speed is above this (m/s) */
  knockMin: 2,
  /** a touch (contact damage, a charge's hit) still counts this far apart (m), since solid bodies stop at contact */
  touchPad: 0.12,
  /** how far before the contact a mover stops (m), so the bodies never touch within float error */
  skin: 0.005,
};

export type CollisionRules = typeof COLLISION_DEFAULT;

/** a Pokémon's mass (kg) before its balance rules: its canonical weight, else `defaultMass` */
export function baseMass(sp: { readonly canon?: { readonly weightKg?: number } }, C: Pick<CollisionRules, 'defaultMass'>): number {
  const w = sp.canon?.weightKg;
  return w !== undefined && w > 0 ? w : C.defaultMass;
}

/** the response for a contact in this context (a move's own entry first) */
export function responseFor(C: CollisionRules, context: ContactContext, moveKey?: string): CollisionResponse {
  if (moveKey && context === 'dash') { const m = C.byMove[moveKey]; if (m) return m; }
  return C.responses[context];
}

/** what a contact needs to pick its exception */
export interface ContactFacts {
  teammates: boolean;
  overlapping: boolean;
  flyingVsGround: boolean;
  context: ContactContext;
  /** seconds the mover has been blocked by teammates in a row */
  blockedByTeam: number;
  /** seconds the mover has been blocked by opponents in a row */
  blockedByFoe: number;
}

/** the exceptions that are on, in order, per exceptions table (a run's rules are fixed once it starts) */
const ON = new WeakMap<object, CollisionException[]>();

/** the first exception that is on and matches, or null (the response table decides) */
export function exceptionFor(C: CollisionRules, f: ContactFacts): CollisionException | null {
  let list = ON.get(C.exceptions);
  if (!list) { list = Object.values(C.exceptions).filter((x) => x.on); ON.set(C.exceptions, list); }
  for (let k = 0; k < list.length; k++) {
    const x = list[k];
    if (x.pair === 'teammates' && !f.teammates) continue;
    if (x.pair === 'opponents' && f.teammates) continue;
    if (x.overlapping && !f.overlapping) continue;
    if (x.flyingVsGround && !f.flyingVsGround) continue;
    if (x.contexts && !x.contexts.includes(f.context)) continue;
    if (x.blockedFor !== undefined && (f.teammates ? f.blockedByTeam : f.blockedByFoe) < x.blockedFor) continue;
    return x;
  }
  return null;
}

/** The shove's speed (m/s) for a response, or 0 when it blocks. `speedIn` is the mover's speed into the contact (m/s),
 *  `force` the move's knockback (m/s; 0 when the move has none). The mover's momentum p = moverMass × (speedIn +
 *  forcePart × force); the shove is (1 + bounce) × p ÷ (moverMass + otherMass) ÷ the other's resistance, at most
 *  maxShove (task PC-R) */
export function shoveSpeed(r: CollisionResponse, moverMass: number, otherMass: number, otherResistance: number, speedIn: number, force: number): number {
  if (r.kind !== 'shove' || !(moverMass + otherMass > 0)) return 0; // no weight on either side (a balance rule's 0 kg): nothing to share
  const p = moverMass * (speedIn + r.forcePart * Math.max(0, force));
  const v = (1 + r.bounce) * p / (moverMass + otherMass) / Math.max(0.05, otherResistance);
  return Math.min(r.maxShove, Math.max(0, v));
}

/** The mover's speed along the contact after a shove (task PC-R): speedIn × (moverMass − bounce × otherMass) ÷
 *  (moverMass + otherMass). Negative: the mover bounces back at that speed (the owner, 2026-12-03: "Bounce back"). 0 for
 *  a response that does not shove */
export function afterSpeed(r: CollisionResponse, moverMass: number, otherMass: number, speedIn: number): number {
  if (r.kind !== 'shove' || !(moverMass + otherMass > 0)) return 0;
  return speedIn * (moverMass - r.bounce * otherMass) / (moverMass + otherMass);
}

/** The bounce-back speed (m/s, ≥ 0) of a mover after a shove: the negative part of `afterSpeed`, at most maxShove */
export function reboundSpeed(r: CollisionResponse, moverMass: number, otherMass: number, speedIn: number): number {
  return Math.min(r.maxShove, Math.max(0, -afterSpeed(r, moverMass, otherMass, speedIn)));
}
