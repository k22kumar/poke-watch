# Status Effects

The language for what a status effect changes. A status effect is a bundle of atoms, and each atom changes one property in one dimension. The full rules are in `docs/status-effects/taxonomy.md`.

## Language

### Structure

**Host**:
The entity that carries a status effect: a battler, a side, or the field.
_Avoid_: target, owner, bearer

**Source**:
The entity or rule that applied a status effect.
_Avoid_: caster, applier, origin

**Status effect**:
A package of atoms attached to a host, with one lifecycle.
_Avoid_: condition, buff, debuff, ailment, modifier

**Atom**:
One change to one property: a dimension, a selector, an operator and a magnitude. The smallest unit of modification.
_Avoid_: modifier, component, sub-effect

**Dimension**:
One of the eleven kinds of gameplay property that an atom can change.
_Avoid_: category, type, domain

**Domain**:
A gameplay area, such as movement, items or switching, that spans several dimensions. A domain is never a dimension.
_Avoid_: dimension, category

**Selector**:
The exact property that an atom changes, written as a path inside a dimension (for example `Capability.Action.Move.Status`).
_Avoid_: property, key, target

**Selector set**:
A named list of selectors, possibly from several dimensions, that a derived query reads as one unit (taxonomy §11.1). Example: an agency axis.
_Avoid_: selector group, category

**Operator**:
The kind of change that an atom makes (for example Block, Scale, Set, Defer).
_Avoid_: modifier type, op

**Magnitude**:
The size of an atom's change: a literal value or a reference to another value.
_Avoid_: potency, strength, power

**Mechanism**:
When an atom acts: continuous, instant, periodic, triggered, delayed, or aura.
_Avoid_: delivery, timing

**Lifecycle**:
The rules for a status effect's application, duration, refresh, stacking, exclusivity and removal.
_Avoid_: duration (too narrow)

**Scope**:
The kind of host a status effect attaches to (battler, side, field), plus any condition the host must meet.
_Avoid_: range, area

**Cause**:
The in-fiction origin of a status effect (thermal, electric, poison, restraint). Cause is separate from what the effect changes.
_Avoid_: element, school

### Dimensions

**Quantity**:
Stored values of the host and its actions that other rules read: HP, PP, stats, stat stages, costs, counters.
_Avoid_: attribute, stat (as a dimension name)

**Flow**:
The change made to an event while it passes into or out of the host: damage, healing, accuracy, redirection, deferral.
_Avoid_: damage modifier, resolution

**Access**:
Whether other actions and effects can reach the host at all: targetability, hittability, immunity to effect classes.
_Avoid_: eligibility, protection

**Capability**:
Which actions the host may start or continue.
_Avoid_: eligibility, permission, ability (collides with Pokémon Abilities)

**Control**:
Which agent chooses the host's actions, and how a chosen action maps to the action performed.
_Avoid_: behaviour, AI override

**Tempo**:
The rate and order of the host's clocks: turn order within a priority bracket, timer progress, cooldown progress.
_Avoid_: speed (Speed is a Quantity stat), timing

**Position**:
Where the host is and in which presence layer: slot, grounded or airborne, semi-invulnerable layer, on or off the field.
_Avoid_: location, movement

**Information**:
What the host perceives and what it reveals to others.
_Avoid_: visibility, perception

**Identity**:
The host's intrinsic classification and rules: type, form, species, Ability.
_Avoid_: traits, tags (tags are labels, not a dimension)

**Effect Set**:
Operations on status effects that the host already carries: remove, transfer, copy, extend, suppress.
_Avoid_: status list, buff bar

**Evaluation**:
Rules that assign credit, attribution, objectives or victory to outcomes.
_Avoid_: rewards, scoring (reward amounts are Flow on a reward resource)

### Interaction

**Gate**:
A Block atom in Access or Capability that decides whether something happens at all.
_Avoid_: check, filter

**Reject gate**:
A gate checked once when an effect is applied. The blocked atom never attaches.
_Avoid_: hard immunity

**Shadow gate**:
A gate checked continuously. The blocked atom attaches but has no effect while the gate is active.
_Avoid_: soft immunity, suppression immunity

**Shadowed atom**:
An attached atom with no current effect because a dominating atom on the same or a broader selector is active.
_Avoid_: overridden, redundant, cancelled

**Pierce class**:
The set of gate classes that an atom passes through.
_Avoid_: bypass, ignore-immunity flag

**Polarity**:
Whether an atom helps or harms its host, resolved from the relation between source and host.
_Avoid_: buff/debuff flag

**Resist key**:
The resistance that scales an atom's duration or magnitude, if any.
_Avoid_: tenacity (one specific resist key)

**Removal tier**:
The strength of removal needed to remove an atom or status effect.
_Avoid_: dispel level, cleanse type

**Exclusivity group**:
A set of status effects of which a host can carry at most a fixed number at one time.
_Avoid_: status slot

**Eviction policy**:
The ordered steps that pick which member leaves a full exclusivity group when a new status effect arrives (taxonomy §7.5).
_Avoid_: replacement policy

**Pending member**:
A threshold counter that holds a place in an exclusivity group before it reaches its limit. An **active member** is an applied status effect.
_Avoid_: queued status

**Unblockable selector**:
A selector registered with `blockable: false`. No Block, and no Allow-only that leaves it out, may cover it (taxonomy §2.1).
_Avoid_: immune action

**Validation rule**:
A check that the loader runs on every status-effect definition before the game starts (taxonomy §2.1).
_Avoid_: lint, sanity check

**Major status**:
A status effect in the major-status exclusivity group (size 1). It persists through switching.
Mainline-game term (taxonomy §12, reference only). Poke Watch's Major group is a different concept: see [poke-watch.md](poke-watch.md).
_Avoid_: non-volatile status, primary status

**Volatile status**:
A status effect that is removed when its host switches out.
Mainline-game term (taxonomy §12, reference only).
_Avoid_: secondary status, temporary status

**Threshold rule**:
A rule that applies a status effect when an accumulated value reaches a limit.
_Avoid_: buildup, proc

**Emergent consequence**:
A result that the game rules produce from changed state. It is not an atom and is never authored on a status effect.
_Avoid_: side effect, implied effect

**Defeat registration**:
The event that records a host as defeated (credit, counters). It is separate from the host leaving the field.
_Avoid_: death, faint (as a single combined event)
