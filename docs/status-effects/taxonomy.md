# Status-effect taxonomy

This document defines how the codebase models status effects. Terms follow [CONTEXT.md](CONTEXT.md). Read that file first.

This file is general: it applies to any game. Poke Watch's own rules on it (its axes, groups, room, validation rules and
protected selectors) are in [poke-watch.md](poke-watch.md).

## 0. Evidence status

- The eleven dimensions, the boundary rules, the operators and the resolution order are a design synthesis. They are not an industry standard.
- The model was tested against documented mechanics from about 15 games across genres and about 90 League of Legends and Dota 2 effects (December 2026 patches). No tested effect needed a new dimension.
- Completeness and minimality are argued by counterexample. They are not proven. If an effect does not fit, record it in Section 12 before you change the model.

## 1. Core rule

A status effect is not a primitive. A status effect is a bundle of atoms plus one lifecycle.

- Do not branch on status-effect names in rule code. Query atoms.
- Two status effects with the same atoms get the same interactions.
- Use a tag only when two effects must behave differently and their atoms are equal.

```
StatusEffect = { id, cause[], tags[], scope, atoms[], lifecycle }
Atom         = { dimension, selector, operator, magnitude, mechanism, ...properties }
```

## 2. Levels of abstraction

| Level | Example | Fixed or open |
|---|---|---|
| Dimension | Capability | Fixed. Eleven values. |
| Domain | Move use, switching, items | Open. Defined per game. |
| Selector | `Capability.Action.Move.Status` | Open. Registered per game. |

- Write a selector as a path: `Dimension.Domain[.Subdomain...].Property`.
- A selector path is a prefix tree. A shorter path is a broader selector. `Capability.Action` includes `Capability.Action.Move.Status`.
- Register each selector once, with its value type, its valid operators, its stacking policy and whether it can be
  blocked (`blockable`, default `true`; Section 2.1).
- Give each property exactly one owning dimension. Do not register the same property in two dimensions.

### 2.1 Load-time validation

The loader checks every status-effect definition before the game starts. On a failure it refuses the data and names
the status effect, the atom and the rule that failed.

Built-in rules:

- Each atom's dimension, selector and operator are registered, and the operator is valid for the selector (Section 5).
- **Unblockable selectors.** A selector registered with `blockable: false` must stay available. Refuse:
  - a Block on the selector or on any broader selector;
  - an Allow-only on any broader selector whose list does not include the selector.
- Each `duration.unit` is a registered unit (Section 7.4).
- Each exclusivity group is consistent (Section 7.5): every class cap is at most the group size, and every ranked class
  is listed in the rank.

Game rules:

- A game registers its own validation rules as predicates over status-effect definitions. Example: which status effects
  may have an `indefinite` duration.
- Record each game rule in the game's own rules file, not in this file.

## 3. The eleven dimensions

| Dimension | Definition | Controls | Is NOT | Pokémon examples |
|---|---|---|---|---|
| **Quantity** | Stored values that other rules read. | HP, PP, stats, stat stages, crit stage, costs, counters, caps. | An event in transit (Flow). A clock (Tempo). | Poison/burn HP loss, stat stages, paralysis Speed cut, Tailwind, Power Trick. |
| **Flow** | Change to an event while it passes into or out of the host. | Damage dealt and taken, healing received, accuracy, redirection, reflection, absorption, deferral. | Whether the event arrives (Access). | Burn's physical damage cut, Reflect, Light Screen, Heal Block (healing part), Leech Seed drain, weather damage scaling. |
| **Access** | Whether other actions and effects can reach the host. | Targetability, hittability, application of effect classes. | How much arrives (Flow). Visibility (Information). | Protect, Safeguard, Misty Terrain status block, semi-invulnerable turns, type immunities to statuses. |
| **Capability** | Which actions the host may start or continue. | Block, allow-only, grant; sequence and target constraints; switching. | Who chooses (Control). How fast (Tempo). | Sleep, freeze, flinch, full paralysis, Taunt, Disable, Encore, Torment, Imprison, trapping, Throat Chop. |
| **Control** | Which agent chooses actions and how intent maps to the performed action. | Controller, forced policy, intent substitution. | Removal of options (Capability). | Confusion self-hit, Outrage and Petal Dance random target choice. |
| **Tempo** | Rate and order of the host's clocks. | Order within a priority bracket, timer progress, turn frequency. | A stat (Quantity). Losing one action (Capability). | Trick Room, Quick Claw, Stall, Quash, After You. |
| **Position** | Where the host is and in which presence layer. | Slot, grounded or airborne, semi-invulnerable layer, on or off field, forced switch-out. | Permission to move or switch (Capability). | Fly, Dig, Phantom Force layers, Magnet Rise, Smack Down, Roar/Whirlwind, Ally Switch. |
| **Information** | What the host perceives and reveals. | Revealed moves, items, Abilities; disguise. | Targetability (Access). | Illusion, Frisk reveal, Forewarn. |
| **Identity** | Intrinsic classification and rules. | Type, form, species, Ability, held-item effect. | Attached temporary effects (Effect Set). | Transform, Soak, Roost type loss, Gastro Acid, Skill Swap, Embargo (item-effect part). |
| **Effect Set** | Operations on status effects the host already carries. | Remove, transfer, copy, extend, suppress. | Blocking new effects (Access). Scaling incoming duration (Flow). | Heal Bell, Aromatherapy, Baton Pass, Psycho Shift, Refresh. |
| **Evaluation** | Rules that assign credit, attribution, objectives or victory. | EXP attribution, kill credit, win and tie rules. | Reward amounts (Flow on a reward resource). | EXP to participants, Exp. Share attribution, simultaneous-faint tie rules. |

## 4. Classification procedure

Classify each atom with these questions, in this order. Use the first "yes".

1. Does the atom change which agent chooses the host's action, or replace a chosen action with another? → **Control**.
2. Does the atom change whether the host may start or continue an action? → **Capability**.
3. Does the atom change whether another action or effect can reach the host? → **Access**.
4. Does the atom change an event in transit (amount, hit or miss, destination, delay)? → **Flow**.
5. Does the atom change a stored value or a named stat that other rules read? → **Quantity**.
6. Does the atom change the rate, order or pause state of a clock? → **Tempo**.
7. Does the atom change where the host is, its presence layer or its collision? → **Position**.
8. Does the atom change what the host perceives or reveals? → **Information**.
9. Does the atom change type, form, species, Ability or held-item rules? → **Identity**.
10. Does the atom act on status effects the host already carries? → **Effect Set**.
11. Does the atom change credit, attribution, objectives or victory? → **Evaluation**.

If no answer is "yes", the change is not an atom. It is a lifecycle field, a mechanism, or an emergent consequence.

### 4.1 Boundary rules

| Boundary | Rule | Test case |
|---|---|---|
| Quantity vs Flow | If other rules read the value, use Quantity. If only one event changes, use Flow. | Paralysis Speed cut is Quantity (Gyro Ball reads Speed). Burn's damage cut is Flow. |
| Quantity vs Tempo | A named stat is Quantity. A clock is Tempo. Effective rate = stat (resolved first) × clock factor (resolved after). | Speed and Tailwind are Quantity. Trick Room and Quick Claw are Tempo. |
| Capability vs Control | If the host keeps its options but something else chooses or substitutes, use Control. | Encore (one allowed move) is Capability. Confusion (chosen move replaced by self-hit) is Control. |
| Capability vs Position | If the atom changes where the host may choose to go, use Capability. If it changes where the host is, use Position. | Mean Look (cannot switch) is Capability. Roar (forced out) is Position. |
| Access vs Flow | If the event does not arrive, use Access. If it arrives changed, use Flow. | Protect is Access: on-hit effects also fail. Damage ×0 is Flow: on-hit effects still run. |
| Access vs Information | Hidden does not mean untargetable. | Illusion changes Information only. |
| Position vs Access | Presence layers partition the field. Access gates interaction per host. | Fly is a Position layer. Which moves still hit is an Access rule with pierce exceptions. |
| Identity vs Effect Set | Intrinsic rules are Identity. Attached effects are Effect Set. | Gastro Acid is Identity. Heal Bell is Effect Set. |
| Effect Set vs Access vs Flow | Blocking new effects is Access. Scaling incoming duration is Flow. Acting on carried effects is Effect Set. | Safeguard is Access. Heal Bell is Effect Set. |
| Evaluation vs Flow | Reward amounts are Flow on a reward resource. Who gets credit, and what counts as a win, is Evaluation. | Lucky Egg is Flow. EXP split among participants is Evaluation. |

## 5. Operators

| Operator | Meaning | Typical dimensions |
|---|---|---|
| Add / Subtract | Change a value by an amount. | Quantity, Flow |
| Scale | Multiply a value or an event. | Quantity, Flow, Tempo |
| Set | Replace with a value. The magnitude can be a reference (Section 6.2). | Quantity, Position, Identity, Control |
| Cap / Floor | Bound a value. | Quantity, Flow |
| Block | Make a selector unavailable or unreachable. | Capability, Access, Flow |
| Allow-only | Block everything under the selector except listed items. | Capability |
| Grant | Add an item to a selector. | Capability, Identity |
| Suppress | Keep an element but disable its function. | Identity, Effect Set |
| Swap | Exchange two values. | Quantity, Position |
| Randomize | Replace a value with a random draw. | Quantity, Control |
| Redirect | Send an event to another entity. | Flow |
| Defer | Hold matching events in a ledger on the host. Apply one net result at a release condition. | Flow |
| Reorder | Change sequence. | Tempo |
| Displace | Move to a location or layer. | Position |
| Freeze | Stop the progress of a clock. | Tempo |
| Remove | Detach carried status effects that match a query. | Effect Set |
| Transfer | Move carried status effects to another host. | Effect Set |
| Copy | Duplicate carried status effects onto another host. | Effect Set |

Rules:

- Do not add an operator if Set with a magnitude reference can express the change. "Restore from history" is Set with `history(...)`.
- Each registered selector lists its valid operators. Reject any other operator at load time.
- **Defer** parameters: event selector, ledger rule (per-event factors), netting rule (sequential or summed), release condition, release form (one event or periodic). Defer captures events after mitigation.

## 6. Atom properties

### 6.1 Schema

```yaml
atom:
  dimension: Capability                    # required. One of the eleven.
  selector: Capability.Action.Move.Status  # required. Registered path.
  operator: Block                          # required. Valid for the selector.
  magnitude: 1                             # required. Literal or reference (6.2).
  mechanism: continuous                    # continuous | instant | periodic | triggered | delayed | aura
  probability: 1.0                         # optional. Rolled at each evaluation point.
  phase: start                             # Capability only. start | continue | both
  intent: reject                           # Capability only. queue | reject
  gatePhase: reject                        # Access Block only. reject | shadow
  pierce: []                               # gate classes this atom passes
  resistKey: none                          # resistance that scales this atom
  removalTier: inherit                     # overrides the status effect's tier
  priority: 0                              # Control Set atoms and replace triggers
  trigger:                                 # triggered and delayed mechanisms only
    event: onDamageTaken
    kind: react                            # react (after the event) | replace (instead of the event)
    count: null                            # delayed: turns or events until release
```

### 6.2 Magnitude references

| Form | Meaning | Example |
|---|---|---|
| `literal(v)` | A fixed value. | Speed ×0.5 |
| `stat(unit, path)` | A value of another unit. | Transform copies the target's stats. |
| `history(host, path, Δ)` | A value of the host at an earlier time. | Rewind effects. |
| `lastAction(unit)` | The last action of a unit. | Encore, Mimic, Copycat. |
| `accumulated(path, window)` | The sum of an event over a window. | Bide, Counter, Mirror Coat. |
| `ratioPreserve(path)` | Keep the current fraction when the maximum changes. | Form changes that change max HP. |

Each reference also has a binding time:

- `bind: application` reads the value once, when the atom attaches. Disable and Encore use this.
- `bind: live` reads the value each time the atom is evaluated. Torment uses this.

Default: `application`.

### 6.3 Property definitions

- **phase.** `start` blocks new actions. `continue` stops an action in progress, such as a charging or locked-in move. A `continue` block does not stop new actions by itself.
- **intent.** `queue` keeps the order and runs it when the block ends. `reject` refuses the order.
- **gatePhase.** A `reject` gate is checked once at application. The atom never attaches. A `shadow` gate is checked continuously. The atom attaches and has no effect while the gate is active. It takes effect if it outlasts the gate.
- **pierce.** A source-side list of gate classes this atom passes. Put pierce on the incoming atom, never on the gate. Examples: Infiltrator passes Substitute and screens. Sound moves pass Substitute (Gen VI+). Thunder passes the Fly layer.
- **resistKey.** Names the resistance that scales this atom at application. `none` means no resistance applies. Resist keys are authored. Do not derive them.
- **removalTier.** One status effect can have atoms with different tiers. Example from League of Legends: cleanses remove airborne's disable atom but not its displacement atom.
- **priority.** Control Set atoms resolve by priority, then by timestamp. Replace triggers resolve by priority.

## 7. Lifecycle

```yaml
lifecycle:
  duration: { unit: turns, value: 5 }      # turns | actionOpportunities | events | charges | seconds | meter | indefinite (7.4)
  refresh: ignore                          # ignore | reset | extend | replace
  stackingKey: default                     # default = (dimension, selector, operator, source?)
  stackingPolicy: strongest                # see 7.1
  exclusivityGroup: { id: major-status, size: 1, onConflict: reject }   # reject | replace | evict (7.5)
  removal: [ switchOut ]                   # switchOut | damageTaken | sourceLeaves | event:<name>
  removalTier: basic
  polarity: harmful                        # base polarity; resolved relationally (7.2)
```

### 7.1 Stacking policies

Choose the policy per stacking key, not per named status effect.

| Policy | Use for |
|---|---|
| additive | Independent flat values. |
| multiplicative | Independent proportional values. |
| strongest | Non-stacking restrictions or protections. |
| min / max | Caps and floors. |
| intersection | Permission restrictions (Capability, Access). |
| union | Compatible grants. |
| extend | Repeated equal effects that add duration. |
| independent | Instances with separate timers or attribution. |
| priority | Incompatible Control or Identity sets. |
| diminishing | Limits on accumulated impairment or amplification. |
| stages | Clamped integer stages with a lookup table (Pokémon stat stages). |

- Combine atoms only when selector, unit, operator and policy are compatible. A shared dimension is not enough.
- Conserving potency × duration when merging is valid only for linear effects. Do not use it for Capability blocks or threshold effects.

### 7.2 Relational polarity

Resolve polarity from the source's side, the host's side and the base polarity. Self-inflicted and ally-inflicted effects can follow different rules from opponent-inflicted effects. Example: Synchronize copies a major status only when an opponent inflicted it. Rest's sleep is self-inflicted.

### 7.3 Threshold rules

A threshold rule reads an accumulated value (a Quantity counter) and applies a status effect at a limit. Keep the counter, the threshold and the applied status effect as three separate parts. Example: Yawn is a delayed atom that applies Sleep at the end of the next turn unless the host switches out or is immune.

### 7.4 Duration units

| Unit | The status effect ends when |
|---|---|
| `turns`, `actionOpportunities`, `events`, `charges` | The count reaches its value. |
| `seconds` | The given time has passed on the game clock. Use it in real-time games with a fixed tick. |
| `meter` | An accumulated value drains to 0. Fields: `value` (the start value) and `drainRate` (units per second, or per turn). |
| `indefinite` | Only a removal ends it. |

- A threshold rule (Section 7.3) and a `meter` duration can share one counter: the counter fills to the threshold, the
  status effect applies, then the same counter drains as its duration.
- A game can restrict which status effects may be `indefinite`. Write the restriction as a game validation rule
  (Section 2.1).

### 7.5 Eviction policies

`onConflict` says what happens when a full exclusivity group receives a new status effect:

- `reject`: the new status effect does not attach.
- `replace`: the new status effect replaces the carried one.
- `evict`: an eviction policy picks the member that leaves. If the policy picks no member, the new status effect does
  not attach.

```yaml
exclusivityGroup:
  id: example
  size: 3
  onConflict: evict
  countsPending: false        # true: threshold counters that have not reached their limit are members too
  rank: [a, b, c]             # optional: member classes, highest first
  classCaps: { a: 2 }         # optional: at most this many members of a class
  eviction:                   # evict only: try each step in order; the first step with a candidate decides
    - candidates: { state: pending, rank: sameOrLower }
      order: [lowestRank, leastRecentGain]
    - candidates: { state: active, class: c }
      when: { incomingClass: [a, b] }
      order: [oldestActive]
```

- **Members.** With `countsPending: true`, a member is pending (its threshold counter is filling) or active (its status
  effect is applied). A pending member takes its place with its first gain.
- **Candidates.** A step filters members by `state` (`pending`, `active`), by `class`, and by rank compared with the
  incoming status effect (`lower`, `sameOrLower`). `when` limits a step to some incoming classes.
- **Order keys.** `lowestRank`; `leastRecentGain` (the pending member whose counter gained least recently);
  `oldestActive` (the active member that applied first); `oldest` (the member that joined first).
- **Class caps.** When a class is at its cap, a new member of that class runs the eviction steps on members of its own
  class only, even when the group has a free place.
- **Evicted members.** An evicted pending member loses its counter. An evicted active member is removed.
- Make every order key end in a total order. Break ties by timestamp, so that simultaneous applications give a
  deterministic result (Section 13, test 11).

## 8. Resolution order

### 8.1 Application (once, when a status effect is applied)

1. Check the exclusivity group. Apply `onConflict`.
2. Check reject gates against each atom, using its pierce classes. Drop blocked atoms.
3. Apply resist-key scaling to duration and magnitude.
4. Attach the surviving atoms with a timestamp.

### 8.2 Continuous value of one selector

Resolve all active atoms on the selector and its broader selectors in this order:

1. Base value and Identity-derived value.
2. Set.
3. Add.
4. Scale.
5. Cap / Floor.
6. Gates: shadow gates, Block, Allow-only.

- Inside one step, apply in timestamp order.
- Use a dependency check only when one atom changes whether another atom applies.
- Default conflict policy: Block wins over Grant on the same selector unless the Grant has a higher priority. Record any per-dimension exception as an ADR.
- Model "allowed despite the block" as Allow-only on the blocking atom, not as a Grant. Example: Sleep is Allow-only {Sleep Talk, Snore}.

### 8.3 Events

1. Targeting-event reactions fire before Access gates consume the event (reflect-type triggers).
2. Access gates.
3. Flow: mitigation Scale → Defer capture → application to Quantity → Quantity Floor.
4. A Quantity Floor does not change the incoming event. On-damage triggers still fire.
5. Lethal event: run replace triggers by priority. Then run defeat registration. Then remove the host from the field. Defeat registration and leaving the field are separate events.

### 8.4 Scope of this order

This order covers continuous values and single events. Turn-structure order (end-of-turn residual order, switch order) stays game-specific. Keep it in the game's event engine.

## 9. Dominance and redundancy

- A Block on a selector shadows all partial atoms (Scale, probabilistic Block) on the same selector and on narrower selectors. Narrower means a longer path with the same prefix.
- For permission sets combined by intersection: if A ⊆ B, then A ∩ B = A, and B adds no restriction while A is active.
- For numeric atoms, dominance depends on the stacking policy. A strong slow does not dominate a weak slow under multiplicative stacking.
- Shadow atoms. Do not delete them. A shadowed atom can matter again because of:
  - a different duration (the dominating atom ends first);
  - a different removal tier;
  - different side atoms on the same status effect;
  - triggers that read the status effect's presence.
- Evaluate dominance per atom, never per status effect.
- Mark shadowed atoms for UI and AI. Apply a redundant status effect normally unless the game rules reject it (Pokémon major-status exclusivity rejects it).

## 10. Immunity, resistance and protection stages

| Protection stage | Atom form |
|---|---|
| Exposure resistance | Flow Scale on the incoming stimulus. |
| Accumulation resistance | Flow Scale on gain of the threshold counter. |
| Activation tolerance | A parameter of the threshold rule. |
| Application immunity | Access Block, `gatePhase: reject`. |
| Contribution suppression | Access Block, `gatePhase: shadow`, or Effect Set Suppress. |
| Potency resistance | Resist key on magnitude. |
| Duration resistance | Resist key on duration. |
| Recovery enhancement | Tempo Scale on carried timers, or Effect Set Remove. |
| Outcome resistance | Flow Scale on the resulting event. |

- Write immunities as atom queries by default. Example: "Access Block (reject) on incoming atoms with `dimension = Capability` and `polarity = harmful`".
- Keep a small authored exception list for balance.
- Write derived immunities as explicit dependency rules. Do not hide them in effect code:
  - Identity → Access: Electric → paralysis (Gen VI+); Fire → burn; Ice → freeze; Poison and Steel → poison; Grass → Leech Seed and powder moves; Ghost → trapping (Gen VI+).
  - Position → Access: Misty Terrain and Electric Terrain protect only grounded hosts.
  - Position → Access: airborne hosts are not hit by Ground moves. This is a consequence of the layer, not an atom on Magnet Rise.

## 11. Derived queries

Compute these from atoms. Do not store them as flags.

```
isX(host)            = atoms(X) ⊆ activeAtoms(host)            # condition inclusion
HardCC_state(host)   = Capability blocks every action start the controller could choose
                       OR Control.controller ≠ owner
HardCC_hostile(host) = HardCC_state over atoms with resolved polarity = harmful
ActionDenial(host)   = Capability blocks attacks, abilities and items while movement stays allowed
                       (MOBA Hex and Polymorph; rarely needed in Pokémon)
Trapped(host)        = Capability Block on Capability.Action.Switch
Grounded(host)       = Position layer = ground
```

These cannot be derived. Store them as authored lifecycle or atom fields:

- resist-key applicability;
- removal tier;
- pierce classes;
- authored immunity tag sets.

### 11.1 Game-registered queries

The queries above are general defaults. A game registers its own derived queries for its rules, UI, AI and metrics.

- Compute every query from the resolved state (Section 8.2) of all active atoms on the host, never from one status
  effect. Atoms from several status effects can satisfy a query together.
- A query can name a **selector set**: a named list of selectors, possibly from several dimensions. Example: an agency
  axis that groups the locomotion selectors.
- `blocked(host, set)` is true when the resolved state blocks every selector in the set.
- A query can filter atoms by resolved polarity, like `HardCC_hostile`.
- `HardCC_state` assumes that every action start can be blocked. In a game with an unblockable selector (Section 2.1),
  it is never true. Such a game defines hard control with selector sets.
- Register each query once, with its name and its definition. Record a game's queries in the game's own rules file.

## 12. Pokémon mapping

### 12.1 Structural mapping

| Pokémon concept | Model |
|---|---|
| Major status | Exclusivity group `major-status`, size 1, `onConflict: reject`. Persists through switching. Legends: Arceus uses `onConflict: replace`. |
| Volatile status | Lifecycle `removal: [switchOut]`. |
| Side condition | `scope.host = side`. |
| Field condition (weather, terrain, Trick Room) | `scope.host = field`. Host predicates such as "grounded" go in `scope.predicate`. |
| Type immunity to a status | Identity → Access dependency rule (Section 10). |
| Generation differences | Parameter changes on atoms. Do not fork status effects. |
| Stat stages | Quantity selectors with the `stages` stacking policy. |

### 12.2 Pokémon Showdown hook mapping

| Showdown hook | Model |
|---|---|
| `onModifySpe`, `onModifyAtk` and similar | Quantity |
| `onBeforeMove` returning false | Capability Block, `phase: start` |
| `onTrapPokemon` | Capability Block on `Capability.Action.Switch` |
| `onDisableMove` | Capability Block on a move selector |
| `onResidual` | Periodic mechanism |
| `onTryHit` returning false | Access Block |
| `onDamage`, `onSourceModifyDamage` | Flow |

Keep event hooks for triggered payloads and true exceptions only.

### 12.3 Decompositions

Values are examples. Read exact values from the generation's parameters.

| Status effect | Atoms | Lifecycle |
|---|---|---|
| Paralysis | Quantity Scale `Stat.Speed` 0.5 (0.25 before Gen VII). Capability Block `Action` p=0.25 per action. | Major status. |
| Burn | Quantity Subtract `HP` 1/16 max, periodic (1/8 before Gen VII). Flow Scale `Out.Damage.Physical` 0.5. | Major status. Guts suppresses the Flow atom: write it as an Identity dependency rule. |
| Poison / Toxic | Quantity Subtract `HP`, periodic. Toxic uses an escalating counter. | Major status. Toxic counter is lifecycle state. |
| Sleep | Capability Allow-only `Action.Move` {Sleep Talk, Snore}. | Major status. Duration counter. |
| Freeze | Capability Allow-only `Action.Move` {moves with the thaw flag}. | Major status. Thaw chance per turn. Removed by a Fire-type hit. |
| Confusion | Control: substitute the chosen action with a self-hit, p per action. | Volatile. Turn counter. |
| Flinch | Capability Block `Action`, one action opportunity. | Volatile. Ends at end of turn. |
| Infatuation | Capability Block `Action` p=0.5. | Volatile. `removal: [sourceLeaves]`. |
| Taunt | Capability Block `Action.Move.Status`. | Volatile. |
| Disable | Capability Block `Action.Move` = `lastAction(host)`. | Volatile. |
| Encore | Capability Allow-only `Action.Move` {`lastAction(host)`}. | Volatile. |
| Torment | Capability Block `Action.Move` = `lastAction(host)`, `bind: live`. | Volatile. |
| Heal Block | Flow Block `In.Healing`. Capability Block `Action.Move.Healing`. | Volatile. |
| Embargo | Capability Block `Action.Item`. Identity Suppress `HeldItem`. | Volatile. |
| Mean Look / Block | Capability Block `Action.Switch`. | Volatile. `removal: [sourceLeaves]`. |
| Bind / Wrap | Quantity Subtract `HP`, periodic. Capability Block `Action.Switch`. | Volatile. |
| Leech Seed | Flow Redirect: periodic HP drain to the source's slot. | Volatile. |
| Substitute | Access Block (reject) incoming status moves, pierce exceptions for sound and Infiltrator. Flow Redirect incoming damage to the substitute's HP pool. | Volatile. Ends when its HP pool reaches 0. |
| Protect | Access Block (reject) most moves this turn. | Ends at end of turn. Consecutive-use failure chance is lifecycle. |
| Fly / Dig / Phantom Force (charge turn) | Position Set layer. Access Block moves that do not pierce the layer. | Ends on the release turn. |
| Magnet Rise | Position Set layer = airborne. | Volatile. Ground immunity is a Position → Access rule. |
| Smack Down | Position Set layer = ground. | Volatile. |
| Trick Room | Tempo Reorder: reverse order within each priority bracket. | Field. 5 turns. |
| Tailwind | Quantity Scale `Stat.Speed` 2. | Side. |
| Safeguard | Access Block (reject) major status and confusion from opponents. | Side. Pierced by Infiltrator. |
| Misty Terrain | Access Block (reject) major status and confusion. Flow Scale incoming Dragon damage 0.5. | Field. `scope.predicate: grounded`. |
| Yawn | Delayed: apply Sleep at end of next turn. | Volatile. Cancelled by switch-out. |
| Perish Song | Delayed (3 turns): Quantity Set `HP` 0. | Volatile. Cancelled by switch-out. |
| Endure | Quantity Floor `HP` 1. | One turn. |
| Focus Sash | Trigger, kind `replace`, on lethal damage at full HP: Quantity Floor `HP` 1. | Consumed. |
| Bide | Capability Allow-only {Bide continuation}. Delayed payload: Flow Out damage = 2 × `accumulated(In.Damage, window)`. | Not Defer: the host still takes the damage. |
| Transform | Identity Set `Form` = `stat(target, Form)`. Quantity Set stats and stat stages from the target. | Volatile. |
| Illusion | Information outbound disguise as the last party member. | Ends on a damaging hit. |
| Baton Pass | Effect Set Transfer {passable volatile statuses} to the incoming host. Quantity Set stat stages = `stat(previous host, StatStages)`. | Instant. |
| Heal Bell / Aromatherapy | Effect Set Remove major status, side scope. | Instant. |
| Psycho Shift | Effect Set Transfer major status to the target. | Instant. |

## 13. Required tests

Write automated tests that prove:

1. Equal atoms give equal results, whatever the status-effect name.
2. Compatible atoms combine without interference.
3. Reapplying a non-stacking atom is idempotent.
4. A shadowed atom resumes when the dominating atom ends.
5. Removing a status effect removes only its own remaining atoms.
6. Expiry of a continuous atom does not reverse an earlier instant write.
7. A gate affects only its own selector and phase.
8. Reject gates drop atoms at application. Shadow gates hold atoms and release them if the atoms outlast the gate.
9. Pierce classes pass only the named gate classes.
10. Threshold rules apply and clear at the defined limits.
11. Simultaneous applications give a deterministic result.
12. Trigger chains terminate.
13. Generation parameter sets change values only, not atom structure.
14. A `meter` duration ends when its value drains to 0. A `seconds` duration ends at its time.
15. An `evict` group removes the member its policy names, and refuses the new status effect when no step has a
    candidate.
16. A class at its cap evicts only within its own class.
17. The loader refuses each definition that a validation rule fails, including a Block or Allow-only on a broader
    selector that covers an unblockable selector.

## 14. Open questions

- **Atoms that change other atoms.** Guts cancels burn's Flow atom. The current model writes this as an Identity dependency rule. A general "Effect Set Suppress by atom query" may be cleaner. Decide before you implement Abilities.
- **Block vs Grant default.** Section 8.2 uses Block wins. Confirm this against every Grant source in scope.
- **Field-wide clock freeze.** It is not confirmed whether a Tempo Freeze should stop all carried timers or only named ones. No Pokémon mechanic needs this yet.
- **Evaluation scope.** Evaluation is kept narrow (attribution, objectives, victory). Reward amounts stay in Flow. Revisit if a mechanic needs both.
- **Unproven completeness.** Record any effect that does not fit here, with the game and the source.
