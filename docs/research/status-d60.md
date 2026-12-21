# D60 proposal: status axes, the room, Sleep, Rest and the dream view

Status: **recorded** (2026-12-21, `/design`): D60 is [docs/STATUS.md](../STATUS.md) section 7, and Rest is D62,
section 8. This file is the grilling record: the proposal as approved, the check against the taxonomy, the decision
record and the owner's answers verbatim. Where it differs from docs/STATUS.md, docs/STATUS.md wins. Nothing is built.

The owner approved this proposal for documentation on 2026-12-20: "With these clarifications, I would approve the D60
proposal for documentation and move on to the mockups."

**Done when `/design` recorded D60 (2026-12-21):**
1. The complete taxonomy is at [docs/status-effects/taxonomy.md](../status-effects/taxonomy.md) (the owner's text,
   added 2026-12-20). Its Pokémon mapping (§12) is reference, not this game's design.
2. The check of this file against the taxonomy is section 14. Its findings V1 to V8 are settled (rounds 9 and 11). This
   game's rules on the taxonomy are in [docs/status-effects/poke-watch.md](../status-effects/poke-watch.md).
3. Recorded through `/design`: D60 in `docs/STATUS.md` section 7, `docs/ROADMAP.md` (D60, D62 and row ST), the D60
   note at M8 in `docs/ELEMENTS.md` and the "Status conditions" row in `docs/DESIGN.md`. Rest is D62, in ADR form, in
   `docs/STATUS.md` section 8. Section 11's other notes are made.

**Sources:**
- The owner's proposal, the first analysis and the evidence: [status-axes.md](status-axes.md).
- The owner's answers in the grilling session, verbatim: Appendix A.
- The taxonomy: [docs/status-effects/taxonomy.md](../status-effects/taxonomy.md). Appendix B keeps the first paste.
- The dream-view concept image: [dream-view-reference.png](dream-view-reference.png).
- The dream-view research: [dream-view.md](dream-view.md).

## Terms

This file uses **status** for what D59 calls a condition. The project terminology is
[docs/status-effects/CONTEXT.md](../status-effects/CONTEXT.md) (the owner's, added 2026-12-20). This file's words map
to it as follows; `/design` uses the CONTEXT words when it records D60:

| This file | CONTEXT.md |
|---|---|
| status | status effect |
| part | atom |
| paused part (R16) | shadowed atom, held by a shadow gate |
| dropped part (R8) | an atom a reject gate drops at application |
| room, place | exclusivity group with an eviction policy (taxonomy §7.5; poke-watch.md section 5) |
| push out | evict |
| building, running | pending member, active member (taxonomy §7.5) |
| rank | this game's term: the order Major > Damage > Minor (poke-watch.md section 4) |
| meter, build-up | the accumulated value of a threshold rule; as a duration, `unit: meter` (taxonomy §7.4) |
| Major, Minor, Damage | this game's groups (poke-watch.md section 4). CONTEXT.md's "Major status" is a mainline-game term (round 11, V8) |


| Term | Meaning |
|---|---|
| Part | One modification that a status makes. The taxonomy calls it an atom. |
| Dimension | The kind of property a part changes (taxonomy §3: Quantity, Flow, Access, Capability, Control, Tempo, Position, Information, Identity, Effect Set, Evaluation). |
| Cause | The in-fiction origin of a status: thermal, electric, poison, restraint. Heat overflow is thermal. A separate field, not a dimension. |
| Source | The entity or rule that applied a status: a move, a teammate, the world. |
| Axis | One kind of player agency: **Movement**, **Action** or **Sight**. |
| Blocking part | A part that removes something: Block, Allow-only, a rate set to 0, or a Control takeover. |
| Weakening part | A part that reduces or distorts something but removes nothing: Scale, Add, Randomize. |
| Taken | An axis is taken when the combined state of all running parts blocks all of it. |
| Full lock | The parts that take an axis. One status can form it, or several together (a combined lock). |
| Partial block | A blocking part that blocks only some of an axis. Silence blocks moves, which are part of Action. |
| Protected | An axis is protected during its safe window after a full lock on it ends. |
| Building | A status whose meter is filling and has not triggered. |
| Running | A status that has triggered and whose meter is draining. |
| Room, place | The capacity: one room of 3 places that any status can take (R19). |
| Rank | Major > Damage > Minor. It decides what a new status can push out (R20, R21). |
| Push out | Remove a status from its place to make room for a new one. The pushed-out status loses its build-up. |
| Least recently fed | The status that received a stack least recently. |
| Rejected | A full lock with no free axis does not land. |
| Refused | A status that finds no free place and nothing it can push out does not enter. |
| Hit (Sleep) | A one-off damage event, from any source. |
| Tick | Periodic damage. A tick is not a hit. |

## 1. The model

**R1. Parts.** Each status is a list of parts. A part names a dimension, a selector, an operator and a magnitude. Each
part has a mechanism (continuous, instant, periodic, triggered, delayed, aura). The status has a lifecycle: duration,
removal conditions, stacking, dispel tier. Every value is data.

**R2. Cause.** The dimension says what kind of property changes. The cause is a separate field, and so is the
source.

**R3. Axes.** There are three axes:
- **Movement:** walking, dashing, jumping.
- **Action:** moves and the basic attack. Aiming belongs to Action.
- **Sight:** seeing the world.

A table maps each blocking part to the axis it removes. The axes and the table are data. A new axis needs a design
decision. Knockback, pulls and lifts are pushes (Position). They are not statuses and take no axis.

**R4. Taken.** An axis is taken when the combined state of all running parts blocks all of it. One status can take an
axis (Stun takes Movement and Action). Several statuses can take it together (Silence and a "no basic attack" status
take Action).

**R5. Groups.** A status's group comes from the kind of its parts. It does not depend on whether the status takes a
whole axis.
- **Major:** it prevents a capability (it has a blocking part).
- **Damage:** it deals periodic damage and blocks nothing.
- **Minor:** it weakens or modifies behaviour.

Minor statuses have meters. This answers D59's open question "Do minors have meters?".

**R6. Freeze.** Write Freeze as Tempo only if it stops clocks (cooldowns, status timers). If it only stops movement and
actions, write it as Capability: all actions blocked, the same as Stun. The Ice design owns Freeze.

## 2. Competition

**R7. What competes.** Only full locks compete. Weakening parts and partial blocks never compete. They land, combine,
and keep running underneath full locks.

**R8. Each axis on its own.** When a status triggers, check each of its axes on its own:
- The status takes each axis that is free.
- A full-lock part on an axis that is taken or protected is dropped. To lock that axis, the attacker needs a new
  application.
- The parts that landed run for their normal time.

Example: an enemy is rooted with 2 s left. A 6 s Sleep lands. The Sleep takes Action. Its Movement part is dropped.
When the Root ends, the sleeper can walk.

**R9. Rejected.** A full lock with no free axis is rejected. It adds no stacks. The hit shows the "blocked" mark.

**R10. Building.** A full lock's meter fills while at least one of its axes is free. A protected axis stays protected
when the meter fills.

**R11. Clearing.** When a full lock takes an axis, the build-up of other full locks that need that axis clears. This is
the owner's original proposal.

**R12. Expiry.** A running lock keeps its expiry. No lock is extended.
- The parts that formed the lock set its expiry. A combined lock ends when the parts that formed it no longer block the
  whole axis together.
- A later application cannot postpone the expiry.

**R13. Combined locks.** When partial blocks together take an axis, the result is a full lock. The competition rules
(R7 to R12) and the protection rules (R15 to R18) apply to it.

**R14. Self-applied locks.** A lock a Pokémon puts on itself (Rest) counts toward neither competition nor protection.

## 3. Protection against chains

**R15. The safe window.** After a full lock on an axis ends, that axis is protected for a short time: 2 s to start, a
number on the testing panel. During the window:
- no build-up toward a full lock on that axis fills;
- a new status whose blocking parts would complete a full lock on that axis, together with the partial blocks already
  running, is rejected: its build-up does not fill;
- the axis cannot be fully blocked.

This is D59's S8, made per axis.

**R16. Paused parts.** Pausing applies only to partial blocks that were already running. If they would take a
protected axis, pause the newest blocking parts that are needed to keep the axis partly available. Pause no more than
that. A paused part has no effect, and its clock keeps running. It resumes after the window if it has time left.

**R17. Diminishing returns.** Not in the first version. Evaluate it after the first combat playtests (section 10).

**R18. Finite locks.** Every full lock has a finite maximum duration.

## 3a. Inputs and actions in progress (round 9)

**R46. Inputs during a block.** For an input to an action that a Capability block stops:
- A button pressed and released during the block is discarded (`intent: reject`).
- An input still held when the block ends follows its normal control behaviour.
- A late-input buffer can let a press in the last moments of a block run when the block ends. It is a number on the
  testing panel and starts at 0. The game already buffers the jump (`jumpBuffer`, 0.12 s) and the basic attack
  (`fireBuffer`, 0.15 s) in `src/rules/defaults.ts`.

**R47. Actions in progress.** A Capability block stops new actions and actions in progress (`phase: both`), for the
capability it blocks:

| Status | Interrupts |
|---|---|
| Stun | Movement and combat actions |
| Silence | Charging and channelling moves |
| Root | Voluntary movement, including a dash in progress |
| A future "no basic attack" status | Basic attacks |

Projectiles already launched, gravity and knockback from outside continue.

## 4. The room

**R19. Places.** A Pokémon has one room of 3 places. Any status can take any place. The number is data on the testing
panel. The owner started from 5 places, chose 4 (2 Major and 2 shared), then chose 3 with no dedicated places
(2026-12-21): "can we try seeing how if 3 actually should be the max where there is no dedicated slots its just the
hierarcy".

**R20. Rank and taking a place.** The rank is Major > Damage > Minor. A status takes a place with its first stack. A
running Major or Damage status keeps its place. A running Minor keeps its place, except under R23.

**R21. Push out.** When the room is full, a new status pushes out a building status of the same or lower rank: the
lowest rank first, then the least recently fed (R22). The pushed-out status loses its build-up. The new status starts
with fresh build-up.

**R22. Least recently fed.** The status that received a stack least recently goes first. A status that a teammate keeps
feeding stays young. This protects build-up from erasure by teammates.

**R23. A running Minor as the last resort.** If no building status of the same or lower rank is in the room, a new Major
or Damage status pushes out the oldest running Minor (the one that started running first). Nothing pushes out a running
Major or Damage status. Reason, kept from the 2 + 2 room: heat causes Burn (FIRE.md F3), and unrelated Slow and
Confusion must not grant immunity to Burn.

**R24. Refused.** If nothing can be pushed out, the new status is refused. The hit shows the "blocked" mark.

**R25. At most two Majors.** Majors hold 2 of the 3 places at most, building or running. A new Major that arrives when 2
Majors are in the room can push out only a building Major, even when a place is free. Reason: one place always stays
open to the other ranks, so locks alone never grant immunity to Burn. A room with 2 running Majors and a running Damage
status still refuses a new Burn (R24).

### 4.1 Replaced on 2026-12-21: the 2 + 2 room

The owner's room of round 5, kept as the record. The layouts page keeps it as a switch.

> **R19. Places.** A Pokémon has four places:
> - 2 Major places;
> - 2 shared places for Minor and Damage statuses.
>
> Both numbers are data on the testing panel. The owner started from 5 places, chose 4, and may try 3: "I dont want too
> much".
>
> **R20. Taking a place.** A status takes a place with its first stack. A running status keeps its place, except under
> R23. A Damage status keeps its place.
>
> **R21. Push out.** When a room is full, a new status pushes out the least recently fed building status of that room. A
> new Major can push out only a Major. A new Minor can push out only a building Minor. The pushed-out status loses its
> build-up. The new status starts with fresh build-up.
>
> **R22. Least recently fed.** The status that received a stack least recently goes first. A status that a teammate keeps
> feeding stays young. This protects build-up from erasure by teammates.
>
> **R23. Damage priority.** Damage outranks Minor. A new Damage status pushes out:
> 1. the least recently fed building Minor;
> 2. if no Minor is building, the oldest running Minor (the one that started running first).
>
> It never pushes out a Damage status or a Major status. This is a deliberate exception to R20. Reason: heat causes Burn
> (FIRE.md F3). Unrelated Slow and Confusion must not grant immunity to Burn.
>
> **R24. Refused.** If nothing can be pushed out, the new status is refused. The hit shows the "blocked" mark.
>
> **R25. At most two Majors.** With 2 Major places, a Pokémon never carries more than 2 Major statuses, building or
> running.

## 5. Durations and endings

**R26. The meter is the clock.** Each status drains at its own rate (D59 S3). A drain rate of 0 is allowed only for a
persistent status that blocks nothing, for example Poison. Every full lock is finite (R18).

**R27. Endings.** A status ends when its meter drains, or by a cure, by evolving, by fainting, or by Rest's cleanse
(section 7). Each type design adds its own cures: moves, abilities, items, places in the world.

**R28. No extension of a Major.** D59 S7 stays: a Major's meter cannot be refilled while it runs. Damage and Minor
statuses refresh only under R48.

**R48. Refresh by exposure** (round 9). A status refreshes while it runs only if continuous exposure applies it, and
only while the host stays exposed (`refresh: reset`). The origin does not matter, the world or a move:

| Applied by | Refreshes while running |
|---|---|
| Mud terrain | Yes |
| Fire in the world | Yes |
| A toxic cloud a Pokémon created | Yes |
| A slowing field a move created | Yes |
| One slowing projectile | No |
| One poisoning attack | No |
| Any Major status | No |

When the exposure ends, the status drains normally. Who a field affects stays D59 S9.

## 6. Sleep

**R29. Waking.** Forced Sleep ends at once when a hit lands (one-off damage from any source) or when its meter drains.
A tick never wakes a sleeper. The meter's drain time is Sleep's maximum duration.

**R30. Healing.** A sleeper's health regenerates at the base healing rate that Sleep and Rest share. Whether forced
Sleep restores other resources is open, for the growth design.

**R31. No cleanse.** Sleep does not clear statuses. Poison followed by Sleep is a planned combination: the Poison keeps
ticking and eats into the healing.

**R32. Shared with Rest.** Sleep and Rest share their presentation (the dream view, section 8), the base healing rate
and the dream shop. Opening the dream shop is optional.

## 7. Rest (proposed as its own numbered decision, in ADR form)

**Context.**
- A persistent status (R26) needs a sure way out. Nothing in the game cures a status today, except evolving.
- The earlier Rest (`docs/STATS_GROWTH_TARGET.md`, "Rest and the dream shop", direction since 2026-12-01): "Resting is
  sleep: slow heal, dark screen, audio and damage cues stay, about 0.75 s to wake", with the dream shop.
- The taxonomy's default (§8.2): a Block wins over a Grant on the same selector, unless the Grant has a higher
  priority. "Allowed despite the block" is written as Allow-only, not as a Grant.

**Decision.**
1. Every Pokémon can always start a Rest, during every Capability block. Rest is a universal emergency cleanse, paid
   for through mandatory vulnerability. How it is written (round 9, V1 A): Rest has its own action selector,
   `Capability.Action.Rest`. Its registration lists no Block operator. The load-time check refuses any status that
   would block Rest, also through a broader selector such as `Capability.Action`. Full locks block the combat
   selectors (locomotion, moves, basic attack). No exception to "Block wins over Grant" (taxonomy §8.2) is needed.
2. **Entry.** Rest clears harmful statuses once, on entry. Helpful statuses stay.
3. **The recovery phase.**
   - Rest calculates the healing amount and the duration on entry: the missing resources, restored at the shared base
     healing rate, and never shorter than the minimum duration.
   - The minimum duration applies even at full health.
   - The Pokémon cannot wake.
   - Damage does not end the recovery and does not extend it. Damage lowers the health the Pokémon ends with. Damage
     cannot increase the healing amount allocated on entry.
   - New statuses can land. They run on their own clocks. Harmful statuses acquired during Rest remain after waking.
4. **The dream phase.** After the mandatory recovery, the player gains permission to wake. The Pokémon can stay
   asleep or wake. Waking takes 0.75 s.
5. Movement and combat actions stay blocked throughout the recovery phase, the dream phase and the wake-up.
6. The dream shop is available throughout, and opening it is optional.
7. A Rest cannot start again while the Pokémon is already resting.
8. Rest's lock counts toward neither competition nor protection (R14).
9. The presentation is the dream view, shared with Sleep (section 8).
10. **Control** (round 12, Q34 A). Rest and the decision to wake stay under the original controller's exclusive
    control, also during a hostile Control takeover. A takeover never chooses Rest or the wake, and never stops the
    original controller's Rest or wake input. The mandatory recovery and the wake-up rules (items 3 to 5) still apply.
    Future takeover mechanics must keep these guarantees. The load-time check refuses a Control atom that breaks them
    (poke-watch.md sections 7 and 9).

**Consequences.**
- A persistent Poison always has a way out.
- A locked player can trade the lock for a vulnerable recovery that ends clean.
- A safe place to rest, and teammates' cover, matter on every hit.
- The decisions the owner named: "Where is a safe place to rest? Can my teammates protect me? Should I spend my Candy
  now? Can I afford to disengage during this fight? Should I wake immediately after recovering?"
- It replaces the earlier Rest's "wake at will" during recovery. It keeps the earlier Rest's slow heal, its dark
  presentation and the dream shop. `docs/STATS_GROWTH_TARGET.md` needs a note when D60 is recorded.

**Alternatives considered.**
- Wake at any time, with the reset and the cleanse only at the end (round 3, Q10 B).
- Two actions, a quick Rest and a deep Rest (Q10 C).
- Recovery always ends at full health (Q13 B); damage lengthens the recovery (Q13 C).
- Rest as a Grant with a priority above every Block, or as an explicit exception to "Block wins over Grant" (V1 b
  and c).

**Open.** The input. Resources other than health (stamina). The numbers: the minimum duration and the base healing
rate. What the dream shop offers (the growth design).

## 8. The dream view

**R33. The concept.** When a Pokémon sleeps or rests, the player's view of the world becomes a dreamlike state: a mostly
black world drawn in faint, soft white outlines, a slow heartbeat-like pulse that makes it clearer for a moment, and
brief signs of nearby disturbances (footsteps, a bush moving, impacts). The owner's full requirements are in Appendix A,
round 6, and the concept image is [dream-view-reference.png](dream-view-reference.png).

**R34. Not a wallhack.** A disturbance shows only with a valid sensory basis. The view does not give unrestricted vision.

**R35. Sight.** The dream view counts as a partial Sight restriction if it limits the information a Pokémon can
perceive. Sleep and Rest therefore do not take the Sight axis. A Blind can still apply during Sleep or Rest.

**R36. Bots.** A sleeping or resting bot receives the same sensory information as a human player.

**R37. No technique chosen yet.** Do not commit to a shader, a rendering technique, a pulse interval, a detection radius
or a sensory model before the alternatives are evaluated. The research: [dream-view.md](dream-view.md).

**R38. Blind.** The Blind look round (D59, section 2) settles how Blind and the dream view combine when both run, and
whether they share one system.

## 9. The display

**R39. One plate.** Every Pokémon's status shows on one plate: its health bar with one row of round badges (the 3
places of the room, sorted by rank, R19 to R25; the shield indicators sit before them). It replaces D59's three console lanes (§3.2) and its target strip (§3.3). The statuses
your own kit fills stay marked as yours.

**R40. Which plates.** Full plates for yourself, your teammates and your focused target. Every other visible enemy gets a
reduced plate: its health bar, and a badge only for a running Major. Plates hide with the body (`docs/VISIBILITY.md`).
The distances are data. Reason: the game has both competitive team fights and crowded co-op encounters.

**R41. The crosshair gauge.** The gauge under the crosshair shows the Major statuses in the room (2 at most, R25): icon
and cells while building; the lock and its draining time while running. Minor and Damage statuses never show there.

**R42. Shield indicators.** Each protected axis shows a compact shield indicator with the axis's icon, separate from the
places. Reason: protection can continue after a Major status has left its place.

**R43. Marks.**
- "Next out": the status that a new status of its own rank would push out (R21, R25). Up to two statuses can carry it
  at once: one for a new Major, one for the other ranks.
- "Open only to a higher rank": a status that only a higher-ranked new status can push out (a running Minor, R23). It
  replaces the 2 + 2 room's Damage-only mark, which the owner asked for in round 7.
- "Blocked" at the hit, for a rejected lock (R9) and a refused status (R24).
- A paused part (R16) shows dimmed, with its clock running.
- A lock that holds only some of its axes (R8) shows the axes it holds.

**R44. Names.** Statuses need readable text labels as well as icons (owner, 2026-12-20). The round badges stay. Which
naming option is used is picked on the mockups.

**R44a. The picks (owner, 2026-12-21).** From the layouts page, first: "Layout: L2 Over your Pokémon (adaptive)",
"Names: T3 Tags + name on arrival". Then: "Layout: L2 Over your Pokémon (adaptive)", "Names: T2 Name on arrival", "Room:
3 places by rank (trial)", "Shape: Row". Asked whether T2 meets R44 (with T2, a status shows its name for about 2 s when
it arrives or triggers, then only its icon), the owner chose T2. L1 stays a switch in the first playtest build (R45).
The 3-place room is R19 to R25; the places show as a row, sorted by rank.

**R45. Mockups first.** Update `docs/tasks/status-display/layouts.html` to the D60 rules before any layout is chosen.
Build the owner's two preferred layouts as switches in the first playtest build. Judge them on real game states,
especially overlapping locks, protected axes and paused parts. The moments:
1. Calm.
2. Building in a full room, with "next out".
3. Two Majors in the room: a new Major pushes out the least recently fed building Major.
4. Damage pushes out a building Minor. Then the room holds only running and Damage statuses, and a new Minor is refused
   ("blocked" at the hit).
5. Damage pushes out a running Minor, with the "open only to a higher rank" mark shown before it happens.

(Moments 2 to 5 were first written for the 2 + 2 room; reworded on 2026-12-21 for the 3-place room.)
6. Overlapping locks: rooted, then a Sleep that lands on Action only.
7. The Root ends: a shield on Movement, while the Sleep still holds Action and the sleeper walks.
8. A paused part: Silence plus a placeholder "no basic attack" status during an Action window. The newest part is
   dimmed, its clock running. (No such status exists yet. The placeholder stands in for a later type design.)
9. A Rest: the cleanse on entry, the recovery fill, the optional shop, then the dream phase.
10. Damage during Rest: the recovery ends with lower health.
11. A forced Sleep with Poison ticking into the healing.
12. A forced Sleep ended by a direct hit, while the Poison keeps ticking.
13. A crowd: the focused target with a full plate, other enemies with reduced plates.
14. The attacker's view: a lock lands only partly on a rooted target, and a rejected lock shows "blocked".

Each moment works with both layout switches and every naming option. The Sleep and Rest moments use a rough outline
version of the capture as a stand-in for the dream view.

## 10. The starter set under D60

| Status | Group | Its parts (dimension: selector, operator) | Axes it takes alone | Drain |
|---|---|---|---|---|
| Stun | Major | Capability: all actions, Block | Movement, Action | finite |
| Sleep | Major | Capability: all actions, Block; Quantity: health, Add (periodic, base rate); Information: sight, reduced (dream view); ends on a hit | Movement, Action | finite |
| Silence | Major | Capability: moves, Block | none alone (part of Action) | finite |
| Root | Major | Capability: walk, dash and jump, Block | Movement | finite |
| Blind | Major | Information: sight, Block (the look round is open) | Sight | finite |
| Burn | Damage | Quantity: health, Subtract (periodic); Flow: physical damage dealt, Scale | none | finite; refills in its cause (heat overflow, FIRE.md F3) |
| Poison | Damage | Quantity: health, Subtract (periodic) | none | 0 allowed (persistent) |
| Slow | Minor | Quantity: move speed, Scale | none | finite |
| Confusion | Minor | Control: aim and movement, Randomize (sway and drift) | none | finite |
| Rest (self-applied) | not a group | Effect Set: harmful statuses, Remove (on entry); Capability: movement and combat actions, Block (recovery, dream phase and wake-up); waking allowed only after the recovery; Quantity: resources, Add (recovery); Information: sight, reduced (dream view) | not counted (R14) | the recovery (no waking), then the dream phase until the player wakes, then the 0.75 s wake-up |

Freeze (the Ice design) and Paralysis (the Electric design) come with their type designs, by R5 and R6.

## 11. What D60 changes

**In `docs/STATUS.md` (D59):**
- S5, the groups: replaced by R5. Root becomes Major.
- S6, the race and grace ("first major wins, all others clear"): replaced by sections 2 and 3.
- S7: kept (R28). Full locks are never extended (R12).
- S8, the safe window: per axis (R15).
- Section 2: Root is Major; Sleep heals and does not wake on ticks; Poison may persist; the parts and axes of each status
  (section 10).
- Section 3, the display: the lanes and the target strip are replaced (R39, R40); the gauge shows the room's Majors
  (R41); the shield indicators and marks (R42, R43). The data contract (§3.5) adds the axes, the room and its places, the
  rank, the least-recently-fed order, "next out", the "open only to a higher rank" mark, rejected and refused, paused
  parts and the axes a lock holds.
- Section 5, the open questions: "Do minors have meters?" (yes, R5) and "Sleep and the world" (a one-off hit from the
  world wakes; a tick does not, R29) are answered.
- Section 6, the pass marks: see section 12.

**Elsewhere:**
- `docs/ELEMENTS.md` M8: the D59 note points to D60.
- `docs/DESIGN.md`, the "Status conditions" row.
- `docs/ROADMAP.md`: the D60 entry, the Rest decision, and row ST (it builds D60, not D59).
- `docs/STATS_GROWTH_TARGET.md`, "Rest and the dream shop": a note that D60 changes the wake rule.
- `docs/tasks/hud-redesign.md`, layout 2 "Right console": the health and status plate may move over the Pokémon,
  depending on the layout picks.
- `docs/VISIBILITY.md`: plates and badges hide with the body (R40); the dream view's disturbances need a sensory basis
  (R34).

**Not affected:** code and tests (nothing is built). No task is running on the status system.

## 12. Playtest counts and pass marks

| Question | What to count |
|---|---|
| Agency share (owner) | The percentage of combat time players spend without meaningful movement or action options. Report the time with Movement taken, with Action taken, with both, and with either. Reason (owner): "Individual axis chains might appear balanced while their combined effects still remove too much player agency." |
| Chains | Full locks per axis inside a short time. This decides whether diminishing returns is needed (R17). |
| Teammate erasure | How often a teammate's status pushes out another teammate's build-up. |
| Near-full push-outs | How often a status one stack from triggering is pushed out. |
| Running Minors lost | How often a Major or Damage status pushes out a running Minor (R23). |
| Seeing a lock coming | D59's pass mark, now with the room's Majors at the crosshair. |
| Burn refused | How often a full room refuses a Burn from heat (R25: 2 running Majors and a running Damage status). |
| Wasted moves | With the "blocked" mark shown, attackers spend fewer moves on rejected or refused statuses than without it. |
| Fading | D59's pass mark: players break contact to shed build-up. |
| Rest | Where and when players rest, how often a resting Pokémon is hit, and how often it faints while resting. |

## 13. Open questions

- Rest: the input, resources other than health, the minimum duration and the base healing rate.
- Whether forced Sleep restores resources other than health (the growth design; R30).
- The dream view: the technique, the pulse, the radius and the sensory model (R37). The research lists 20 open
  questions ([dream-view.md](dream-view.md) §7). The sleeper's sensing model would be the game's first sensing model
  (F192), and bots read it too: it is a contract other systems read, so it goes through `/grilling` before it is built.
- The Blind look round, and how Blind and the dream view combine (R38).
- The cures, per type design (R27).
- Diminishing returns, after the first combat playtests (R17).
- What the dream shop offers (the growth design).
- Enemy information in human matches (D59 §5): unchanged.

## 14. Check against the taxonomy (2026-12-20)

Checked against the complete file. Section numbers below are the file's. It has eleven dimensions: Evaluation is new
since the first paste (Appendix B).

**Missing at first:** the taxonomy says "Terms follow `CONTEXT.md`. Read that file first." The owner supplied it in
round 9.

### 14.1 Where D60 agrees

| D60 | Taxonomy |
|---|---|
| R1, R2: a status is parts plus a lifecycle; the cause is a separate field | §1: `StatusEffect = { id, cause[], tags[], scope, atoms[], lifecycle }` |
| R4, R5: "taken" and the groups come from the parts | §11: derived queries are computed from atoms, never stored as flags |
| R6: Freeze | §3: Tempo is a clock. §12.3 writes Pokémon's Freeze as Capability |
| The meters (D59 S1 to S4) | §7.3: a threshold rule keeps the counter, the threshold and the applied status apart |
| R7, R16: partial blocks run underneath locks; paused parts resume | §9: a Block shadows partial atoms, and shadowed atoms are kept and can matter again. §6.3: a shadow gate holds an atom and releases it if the atom outlasts the gate |
| R8: a part on a taken or protected axis is dropped | §8.1 step 2: reject gates drop blocked atoms at application, atom by atom. §9: dominance is per atom |
| R9: a full lock with no free axis is rejected | §9: apply a redundant status normally unless the game rules reject it |
| R14 and D59 S9: self-applied locks; teammates' moves | §7.2: polarity is resolved from the source's side ("Rest's sleep is self-inflicted") |
| R15: the safe window | §10: application immunity is an Access Block with `gatePhase: reject`. "Would complete a full lock" is a dependency check (§8.2) |
| R27 and Rest's cleanse | §3: Effect Set Remove. Rest's cleanse removes harmful statuses of every removal tier (§6.3) |
| R29: Sleep ends on a hit, not on a tick | §7: `removal: [event:hit]`, where a hit is a damage event whose mechanism is not periodic |
| R33 to R36: the dream view; bots get the same information | Information atoms. §1: rules query atoms, so a bot and a player with the same atoms perceive the same |
| R43: paused parts are marked | §9: "Mark shadowed atoms for UI and AI" |
| Rest as its own decision in ADR form | §8.2: "Record any per-dimension exception as an ADR" |
| D59 S2: no status is applied by a random roll | §6.1 allows a probability on an atom. D60 uses it only inside a status's effect (Confusion's sway), never for whether a status applies |

### 14.2 Findings

Settled in round 9: V1 (A: Rest's own selector, section 7), V3 (R46), V4 (R47), V5 (R48). `CONTEXT.md` now exists
([docs/status-effects/CONTEXT.md](../status-effects/CONTEXT.md)), and the taxonomy links to it. Settled in round 11
(2026-12-21): V2, V6 and V7 (modified A) and V8 (A). Section 14.3 says where each rule went.

**V1. Rest and "Block wins over Grant" (§8.2).** Rest passes every Capability block. The taxonomy allows three ways to
write this:
- (a) Rest has its own selector, `Capability.Action.Rest`. Its registration lists no Block operator, so the load-time
  check (§5) refuses any status that tries to block it. Full locks block the combat selectors (locomotion, moves, basic
  attack), never the whole `Capability.Action`. No exception to §8.2 is needed.
- (b) Rest is a Grant with a priority above every Block. This is inside §8.2's default ("unless the Grant has a higher
  priority").
- (c) An explicit per-dimension exception, recorded as an ADR (the owner's first framing).

§8.2 also says: "Model 'allowed despite the block' as Allow-only on the blocking atom, not as a Grant." Under (b) and
(c), Rest is a Grant, against this advice.

**V2. Hard control (§11).** `HardCC_state` is true when "Capability blocks every action start the controller could
choose". Rest is always available, so it is never true. D60 defines hard control by the axes instead: hard control is
Movement and Action both taken; `ActionDenial` is Action taken while Movement is free. The agency share (section 12)
uses the same definitions.

**V3. Orders given during a block (§6.1 `intent`).** Each Capability atom says what happens to an order given while it
blocks: `queue` (the order runs when the block ends) or `reject` (the order is dropped). D60 does not say.

**V4. Actions in progress (§6.1 `phase`).** Each Capability atom says whether it stops new actions (`start`), actions in
progress (`continue`) or both. D60 does not say whether a Stun or a Silence stops a move that is charging or
channelling.

**V5. Refresh (§7).** Each status needs a refresh policy: `ignore`, `reset`, `extend` or `replace`. Majors never refill
(R28) and full locks are finite (R18), so Majors use `ignore`. A Damage status refills while its target stays in its
cause (`reset`). Minors are open (section 13).

**V6. Duration units (§7).** The taxonomy's units are `turns`, `actionOpportunities`, `events`, `charges` and
`indefinite`. D60 needs `seconds` and `meter` (the duration is the meter draining at a rate, D59 S3). A drain rate of 0
maps to `indefinite`, which a load-time check allows only for a status with no harmful Capability block (R18, R26).

**V7. The rooms (§7 `exclusivityGroup`).** `onConflict` is `reject` or `replace`. D60's room needs an eviction order:
a building status of the same or lower rank, the lowest rank first, then the least recently fed (R21, R22); then, for a
new Major or Damage status, the oldest running Minor (R23); then refusal (R24); with at most 2 Majors (R25). The per-axis competition is not an exclusivity group. It is a dependency check
on the derived "taken" state (§8.2).

V2, V6 and V7 change the owner's taxonomy file (§7, §11) and need the owner's approval for that file. The owner approved
them in round 11.

**V8. "Major" in two meanings.** CONTEXT.md defines "Major status" as the mainline games' major-status exclusivity
group (size 1, it persists through switching). D60's Major is a group by kind of atom (R5) with 2 places (R19). The
same word means two things.

**For the build brief (no owner decision):** register the axis table as selector prefixes, for example
`Capability.Action.Locomotion` (Movement), `Capability.Action.Move` and `Capability.Action.Attack` (Action) and
`Information.In.Sight` (Sight). The dream shop is a Grant on `Capability.Action.DreamShop` that Sleep and Rest both
carry, so no rule branches on a status's name (§1). The taxonomy's required tests (§13) become part of row ST's gates.
poke-watch.md sections 2 and 7 now hold these.

### 14.3 Round 11: where each rule went

The owner's split (round 11, modified A): the taxonomy stays general, and this game's rules go in
[docs/status-effects/poke-watch.md](../status-effects/poke-watch.md).

| Finding | General, in taxonomy.md | This game, in poke-watch.md |
|---|---|---|
| V2, hard control | §11.1: game-registered derived queries, selector sets, `blocked(host, set)`; `HardCC_state` is never true with an unblockable selector | Sections 2, 3: the three axes; HardCC is Movement and Action both taken; ActionDenial is Action taken with Movement free |
| V6, durations | §7.4: the `seconds` and `meter` units; a game may restrict `indefinite` | Section 6: only a status with no blocking atom may be indefinite, except a self-applied one its host ends at will (Rest's dream phase) |
| V7, the room | §7.5: `onConflict: evict`, pending and active members, ordered eviction steps, class caps | Sections 4, 5: the rank Major > Damage > Minor; the room of 3 places (R19 to R25) as an `evict` group |
| V1, Rest (round 9) | §2.1: load-time validation; `blockable: false`; the check covers broader selectors | Section 7: `Capability.Action.Rest` is unblockable |
| V8, "Major" | CONTEXT.md marks "Major status" and "Volatile status" as mainline-game terms | Section 4: Major, Damage and Minor keep their names, with this game's definitions |

The owner on the indefinite limit: "The restriction on indefinite blocking statuses belongs in the Poke Watch rules.
Your general taxonomy already models mainline Pokémon's persistent Paralysis, which contains a probabilistic Block
atom."

## Decision record (the grilling session, 2026-12-20)

Twelve rounds. Each row gives the question, the recommendation offered, the owner's answer in short, and the rule it
became. Appendix A has the answers verbatim.

| Round | Question | Offered | Answer | Rule |
|---|---|---|---|---|
| 1 | How many axes, and what each covers | Three: Movement, Action, Sight | The owner's ten-dimension taxonomy (Appendix B) | Asked again in round 2 |
| 1 | What ends a status that never wears off | A cure, evolving or fainting | Agreed; type designs add cures; the Rest idea | R27, section 7 |
| 1 | Do Burn and Poison ticks wake a sleeper | No; any hit does | Sleep heals the sleeper (a trade-off) | Asked again in round 2 |
| 2 | Ten dimensions describe; three axes decide competition | Yes | A, with six changes: axes from the combined state; Freeze is Tempo only if it stops clocks; options for "compete"; a rule after a lock ends; Rest is exempt; cause is a separate field | R1 to R4, R6, R14 |
| 2 | Sleep heals: do ticks wake the sleeper | No; ticks eat into the healing | A; a hit is a damage event; Sleep needs a maximum duration | R29 to R31 |
| 2 | Rest: its core here, details later | Yes | A; open questions recorded; keep the earlier Rest's slow heal, dark screen, 0.75 s wake and shop | Section 7 |
| 3 | A new full lock on a taken axis | A broader lock replaces; others rejected | No answer | Asked again in round 4 |
| 3 | Weakening parts and partial blocks never compete | Yes | A, with a safeguard: they cannot extend or form a lock during a window | R7, R16 |
| 3 | The rule after a lock ends | Window on, diminishing returns built but off | B: a 2 s window per axis; diminishing returns after the playtests | R15, R17 |
| 3 | The groups follow from the parts | Yes | A; Root is Major; group is independent of axes | R5 |
| 3 | Does a one-off hit from the world wake a sleeper | Yes | A | R29 |
| 3 | Rest: wake when you like | Two parts | A, refined: recovery phase, then dream phase; length from what is missing, with a minimum | Section 7 |
| 3 | Where the Rest exception is recorded | A numbered decision in ADR form | A | Section 7 |
| 4 | A new full lock on a taken axis (again) | A broader lock replaces | Modified A: each axis on its own; take free axes; keep expiry; never extend | R8, R12 |
| 4 | How the safeguard works | The newest part waits | A | R16 |
| 4 | Damage during the recovery phase | Fixed rate; damage stays | A | Section 7 |
| 4 | The room | 3 Major and 2 Minor, separate | 2 Major and 2 Minor, both adjustable; Damage wording unclear | Asked again in round 5 |
| 4 | Push-out rules | Confirm | Confirmed | R20 to R22 |
| 4 | Does forced Sleep open the dream shop | No | Yes, shared and optional | R32 |
| 5 | The part of a lock that could not land | It waits | Dropped; a new application is needed | R8 |
| 5 | Damage and the total | Three separate rooms | The owner's design: 2 Major places, 2 shared Minor and Damage places; Damage outranks Minor | R19 to R24 |
| 5 | Which rules Sleep and Rest share | Sleep does not cleanse | A: shared presentation, healing and shop; only Rest cleanses | R31, R32 |
| 5 | How the looks are picked | Update the page first | A; two layouts as switches; judge on real states | R45 |
| 6 | The derived rules (building, recovery, waking, two Majors) | Confirm | Confirmed, with clarifications on the base rate and waking | R10, R25, R29, R30, section 7 |
| 6 | Edge cases in the shared places | Refuse Burn when the places hold running Minors | Revised: Damage can push out a running Minor | R23 |
| 6 | Sleep's dark screen and Sight | Dimmed; no Sight taken | The dream view concept; research requested | R33 to R37 |
| 6 | One plate, full and reduced | Yes | A | R39, R40 |
| 6 | The gauge shows both Major places | Yes | A; shields get their own indicators | R41, R42 |
| 6 | The mockup moments | 11 moments | Agreed, plus three | R45 |
| 7 | "Until the minimum sleep time" | Ticks never wake | Ticks never wake | R29 |
| 7 | Write D60 without taxonomy sections 5 to 11 | Yes, check later | Write now; validate before recording | The top of this file |
| 7 | Where the proposal goes | This file, with the image and the research | Write it now with the image and the research | This file |
| 7 | The summary | Confirm | Approved, with clarifications: building with one free axis; protection holds when a meter fills; combined locks; expiry from the forming parts; zero drain only for non-blocking statuses; finite locks; Rest details; the Damage-only mark; the agency share | R10, R12, R13, R15, R18, R26, section 7, R43, section 12 |
| 8 | Three corrections | none | R15: reject new build-up that would complete a full lock on a protected axis; R16: pausing applies only to partial blocks already running; R30: health only, other resources open; Rest: movement and combat actions blocked through the recovery, the dream phase and the wake-up, with permission to wake after the recovery | R15, R16, R30, section 7, section 10 |
| 8 | The complete taxonomy | none | Added at `docs/status-effects/taxonomy.md` | Section 14 |
| 9 | V1: how Rest is written | A: its own selector | A; the check covers broader selectors | Section 7 |
| 9 | Buttons pressed during a block | Dropped; late-press number at 0 | A; a held input follows normal control | R46 |
| 9 | Actions in progress | Blocks stop them | A, by the capability blocked | R47 |
| 9 | Refresh of running Minor and Damage statuses | Only in a world cause | Modified A: by continuous exposure, world or move; never Majors | R28, R48 |
| 9 | Taxonomy changes and CONTEXT.md | A | The owner supplied CONTEXT.md; the taxonomy links to it. V2, V6, V7 not answered | Section 14 |
| 10 | The layouts page | L2, T3, the 2 + 2 room | L2 and T3; then a 3-place room by rank, mocked as a row and a triangle | R44a |
| 10 | The 3-place room: what a new status pushes out | Building first; a running Minor last | As recommended | R20, R21, R23 |
| 10 | The 3-place room: how many Majors | 2 at most | As recommended | R25 |
| 10 | L1 in the first playtest build | none | Keep L1 as a switch | R44a, R45 |
| 10 | The second picks: L2, T2, 3 places by rank, a row | Replace 2 + 2 | Replace 2 + 2 | R19 to R25, section 4.1 |
| 10 | Which building status goes first | Lowest rank first | Lowest rank first | R21 |
| 10 | T2 against R44 | none | T2 | R44a |
| 11 | V2, V6, V7: changes to the taxonomy file | A: general parts in the taxonomy, this game's parts in a new file | Modified A: the limit on indefinite statuses goes in this game's file | Section 14.3; poke-watch.md |
| 11 | V8: "Major" in two meanings | A: keep Major, Damage, Minor; mark the mainline terms | A | Section 14.3; poke-watch.md section 4 |
| 11 | The game file and the room | none | Capture the room of 6d14d18: 3 shared places, 2 Majors at most, Major > Damage > Minor | poke-watch.md section 5 |
| 12 | Q34: a Control takeover and Rest | A: the player keeps the Rest choice; the check refuses a takeover that takes it | A: Rest and the wake decision stay with the original controller; the recovery and wake-up rules still apply; future takeovers must respect this | Section 7, item 10; poke-watch.md sections 7, 9 |

## Appendix A. The owner's answers, verbatim

As given in the grilling session on 2026-12-20. Where a whole message was pasted text, it is kept whole.

### Round 1

On Q1 (the owner's line; the pasted taxonomy is Appendix B):

> A 10-Dimension Composable Taxonomy
>
> The proposed answer is ten gameplay dimensions that a status effect can change: Quantity, Flow, Access, Capability,
> Control, Tempo, Position, Information, Identity, and Effect Set. Every status effect I tested fits as a bundle of
> atomic modifications. Each modification names a dimension, a selector, an operator and a magnitude, and a separate
> mechanism and lifecycle sit on top.

On Q2:

> there is a mechanic I have in mind where every pokemon always has access to rest no matter what (i havent determined
> the what should be the input yet thats probably something I need to figure out later). You can rest anytime however
> you cannot wake up for x seconds but any basic resources your pokemon needs for basic functionality (hp, stamina, etc
> anything else end up putting) will get reset (full or empty whatever makes sense for the resoource) and resting
> always clear all conditions the caveat is enemies get a free hit on you and the more  resources you have (high hp /
> stamina or other etc) the longer you need to rest up to reset it (small hp pokemon dont need to rest much or low
> stamina etc for example). so there is risk of getting damaged which players must go find safe place to rest hope they
> dont get caught out. a cure, evolving or fainting ends it, and type designs work too.

On Q3:

> I think the trade off of putting a pokemon to sleep should be that its resouces (hp /stamina ) start to
> automatically fill back up so they need to be careful to stragecially use.

### Round 2

> Q1: A, with these changes.
> 1. Derive axes from the resolved state of all active parts, not from each status alone. Example: Silence plus a "no
>    basic attack" status together take Action.
> 2. Freeze is Tempo only if it stops clocks (cooldowns, status timers). If it only stops movement and actions, write
>    it as Capability: all actions blocked, the same as Stun.
> 3. Define what "compete" does when a new status takes an axis that is already taken: reject, replace, extend, or
>    shorten. Give me options.
> 4. Competition does not stop sequential chains (Freeze ends, then Stun, then Fear). Give me options for a per-axis
>    rule after a lock ends: diminishing returns or a short immunity window.
> 5. Self-applied locks (Rest) do not count toward competition or chain rules.
> 6. Dimensions describe what kind of property changes. Cause is a separate field.
>
> Q3: A. Define a "hit" as a damage event from an action. Periodic ticks are not hits. Give Sleep a maximum duration,
> because ticks do not end it.
>
> Q4: A. Also record these as open questions:
> 1. Rest passes every Capability block. This is an explicit exception to the default rule "Block wins over Grant".
>    Record it as an ADR.
> 2. Does Rest clear statuses at its start, at its end, or both? Can enemies apply statuses during Rest?
> 3. Does Rest clear helpful statuses too, or only harmful ones?

Pasted with it (a critique of round 2, with the owner's leanings on Rest at its end):

> What's wrong or missing in Q1
> * Competing doesn't stop chains. Its own example is a chain: frozen, then stunned as the Freeze ends, then feared.
>   Those statuses never overlap, so a rule about competing never triggers. Stopping chains needs a rule about what
>   happens after a lock ends: per-axis diminishing returns, or a short immunity window. That's the real decision, and
>   it isn't on the table yet. Axes should come from the combined state, not from each status alone. Silence plus a "no
>   basic attack" status together block all actions, so together they take Action. If axes are looked up per status,
>   two partial locks add up to a full lock that no rule sees. The agent spotted this under option C but didn't fix it
>   under A.
> * Freeze isn't automatically Tempo. Under the taxonomy's rule, Freeze is Tempo only if it also stops clocks
>   (cooldowns, status timers). If your Freeze just stops movement and actions, it's a Capability block on all actions,
>   exactly like Stun. So the "three dimensions" argument is weaker than stated.
> * Minor: dimensions name what kind of property changes, not the cause. Cause is a separate field. Also, Slow and
>   Poison would never compete even under option B: the stacking key includes the selector (move speed vs. health), so
>   B was a bit of a straw man.
>
> Q3: A is fine. "Hit" just needs a precise definition so that ticks are excluded. Since ticks won't wake a sleeper,
> Sleep also needs a maximum duration.
> Q4: A is fine, with three decisions still to make:
> * Rest has to get through every lock. The spec's default is that a block beats a grant, so Rest needs an explicit,
>   recorded exception. Rest should clear status at the start, maybe certain lower statuses can be applied (nightmares
>   or maybe confusion etc something lower). rest only clears harmful statuses

Also, in the owner's own words:

> q4 a (i still wan tthis resting is sleep with a slow heal and a dark screen, you can wake in about 0.75 s, and while
> resting you shop for growth (the "dream shop").)
> Note: Section 12 of docs/status-effects/taxonomy.md maps the mainline turn-based games. It is reference, not our
> design. Use sections 1 to 11 for our rules.

### Round 3

> Weakening and partial blocks — A, with a safeguard. Allow weakening effects and partial blocks to coexist, combine
> and continue running underneath full locks. However, their combination must respect the anti-chain rules. They
> cannot extend an existing full lock or create one during a protected window. This creates interesting team
> compositions and emergent interactions. Anti-chain protection — B Start with a configurable two-second safe window
> per axis after a full lock ends. Reject new full-lock buildup on that axis during the window. Evaluate diminishing
> returns after the first combat playtests. Status classification — A A. Major conditions prevent a capability,
> Damage conditions cause periodic damage without blocking capabilities, and Minor conditions weaken or modify
> behavior. Root is Major. A status's classification is independent of whether it takes an entire axis. This is
> intuitive and scales well as you introduce more Pokémon and status effects.
> Status	Group
> Stun	Major
> Sleep	Major
> Root	Major
> Silence	Major
> Blind	Major
> Burn	Damage
> Poison	Damage
> Slow	Minor
> Confusion	Minor
> Root deserves Major classification because positioning is extremely important in a real-time combat game.
> Preventing movement can be devastating even when attacking remains possible.
>
> The distinction between status classification and axis competition gives you flexibility when designing future
> conditions. Environmental damage and Sleep — A A. Any one-off damage event wakes a Pokémon affected by Sleep,
> regardless of its source. Periodic damage ticks do not. This produces consistent and intuitive environmental
> interactions. It also creates interesting tactical decisions. Players can leave a poisoned opponent asleep to
> temporarily remove them from the fight, or attack them to capitalize on their vulnerability.
> - Recovery phase. Clear harmful statuses at the beginning. The Pokémon sleeps, gradually restores resources, and
>   cannot voluntarily wake until its required recovery time ends. The dream shop is available throughout.
> - Dream phase. The Pokémon can remain asleep to browse the shop and wake whenever desired, with a 0.75-second
>   wake-up animation.
> Recovery duration should depend on the resources that need restoring, with a configurable minimum duration. The
> Pokémon remains vulnerable to damage and newly applied statuses. Rest's voluntary locks are excluded from
> crowd-control competition and protection. I think Rest could become one of Poke Watch's most distinctive mechanics.
> It combines healing, resource recovery, cleansing and character progression into a conscious tactical commitment. t
> creates meaningful decisions.
> - Where is a safe place to rest?
> - Can my teammates protect me?
> - Should I spend my Candy now?
> - Can I afford to disengage during this fight?
> - Should I wake immediately after recovering?
> I would also establish that incoming damage cannot prematurely end the mandatory recovery phase. Otherwise, players
> could exploit environmental damage to bypass the commitment after receiving the initial cleanse.
>
> Any harmful statuses acquired during Rest should continue independently and potentially affect the Pokémon after
> waking. Rest decision record — A A. Record Rest as a numbered architectural decision in the roadmap, using the ADR
> structure, and reference it in the status design. This fits your existing documentation structure and keeps the
> relationship between gameplay rules and architectural decisions traceable. strongest aspect of your proposed status
> system is that it separates individual effects from their combined impact. This gives you room to design Pokémon
> with highly specialized abilities, meaningful elemental interactions and synergistic team compositions, while
> maintaining consistent rules around player agency.
>
> I would prioritize predictable rules, systemic interactions and data-driven tuning for the first playable version.
> Add complexity as playtesting demonstrates a need for it.

### Round 4

> Competing full locks — Modified A. Evaluate each affected axis independently. A broader status can lock additional
> available axes. Existing locks retain their original expiry times, and their durations cannot be extended.
> Partial-block safeguard — A A. Suspend the newest blocking parts necessary to keep the protected axis partially
> available. Their duration continues draining, and their effects resume if they have time remaining after the
> protection window. Damage during recovery — A A. Calculate the recovery rate and duration when Rest begins.
> Incoming damage reduces the final health achieved without extending the recovery period. Start with two Major and
> two Minor slots. Make both capacities independently configurable. lets try Damage conditions occupy rank in highest
> cannot be pushed out.at first i wanted 5 but maybe lets try 4 i might try 3 later because I dont want too much.
> Push-out rules — Confirm all three Confirm all three. Active statuses retain their place. Evicted buildup is lost.
> Among building statuses, the least recently fed meter is evicted first. Yes. Sleep and Rest share the shop (should
> be consistent rules so status clear whether its forced or voluntary etc) the shop is something that player can
> choose to access while asleep they dont need to.

### Round 5

> Drop any full-lock part that is rejected when the status triggers. Successfully applied parts continue for their
> normal duration.
> Once a player regains movement, they should be able to trust that recovery. Automatically losing movement again when
> a protection window expires could feel frustrating. I'd distinguish between two situations.
> - Accepted partial blocks can temporarily pause and resume under Q12.
> - Rejected full-lock parts require a new application.
> This makes crowd-control transitions more predictable.
> Forced Sleep and voluntary Rest share their presentation, slow health regeneration and optional dream shop.
> Voluntary Rest additionally cleanses harmful statuses upon entry.
> Sleep should enable strategic combinations like Poison followed by Sleep.
>
> I'd recommend four total slots, arranged like this.
> - 2 dedicated Major slots
> - 2 shared Minor and Damage slots
> The shared slots could contain any of these combinations.
> Slot 3	Slot 4
> Slow	Confusion
> Burn	Slow
> Poison	Confusion
> Burn	Poison
> Damage has higher priority and can push out a building Minor. Running statuses and Damage statuses retain their
> places. Major buildup remains protected from Damage applications.
>
> This would be my preferred design. It preserves interesting status combinations, limits crowd control and keeps the
> maximum number of statuses at four.
>
> Voluntary Rest earns its cleanse through the player's decision to commit to a vulnerable recovery period.
> Update the mockups to reflect the settled mechanics before choosing the layouts. Test the two preferred layouts as
> configurable options.
> The interface should be judged using actual gameplay states, particularly overlapping locks, protected axes and
> suspended effects.
>
> That's where readability will matter most.

### Round 6

> Most of the derived rules are correct. I would make two clarifications around recovery and waking, and revise one
> part of Q19.
> Rule	Decision
> 1. Full-lock buildup	Confirmed
> 2. Rest recovery duration	Confirmed, with clarification
> 3. Waking	Confirmed, with clarification
> 4. Maximum two Major statuses	Confirmed
> For recovery, Sleep and Rest should share the same base healing rate. Rest's recovery amount and duration are
> calculated on entry, accounting for missing resources and the minimum duration.
>
> For waking:
> - Voluntary Rest allows the 0.75-second wake-up after mandatory recovery.
> - Forced Sleep ends immediately upon a qualifying hit or when its meter expires.
> - Periodic damage continues without waking the sleeper until the minimum sleep time.
> I see a gameplay problem with Slow and Confusion preventing Burn. Your Fire design specifically makes sustained heat
> responsible for causing Burn. Unrelated movement and accuracy conditions would effectively grant temporary Burn
> immunity.
> Damage has priority over Minor statuses. A new Damage status can push out:
> 1. The least recently fed building Minor.
> 2. The oldest running Minor, if required.
> Damage cannot push out another Damage status or a Major status.
> This introduces a deliberate exception to the protection of running statuses while maintaining the four-status
> limit.
>
> The cost is that an active Minor can be lost. I think that is an acceptable trade-off for consistent elemental
> interactions.
>
> Q20  Players should retain environmental awareness during Rest and Sleep, particularly when deciding whether to open
> the dream shop or wake up but its just outlined version of the world  When a Pokémon rests or sleeps, transition the
> player's perception of the world into a dreamlike state that represents reduced consciousness and subconscious
> environmental awareness.
> - Render the world against a predominantly black background.
> - Represent environmental geometry using faint, soft white outlines rather than conventional colours, textures, and
>   lighting.
> - Preserve the spatial structure of the environment while reducing visual detail.
> - Use subtle glow, softness, and fading effects to create an ethereal, dreamlike aesthetic.
> - Make the world feel perceived rather than directly seen.
> The environment should periodically become more perceptible through a slow, heartbeat-like rhythm.
> - Between pulses, environmental outlines remain barely visible.
> - During each pulse, environmental outlines temporarily become brighter and clearer.
> - After each pulse, the outlines gradually fade back to their resting intensity.
> - The transition should feel organic and calming rather than resemble a flashing screen or mechanical radar scan.
> The sleeping Pokémon should retain limited awareness of meaningful nearby environmental disturbances.
> Events such as footsteps, movement through vegetation, nearby impacts, vibrations, or other perceptible disturbances
> can produce temporary visual manifestations.
> For example, when another Pokémon walks through a nearby bush, the bush's outline could briefly become brighter. The
> disturbance could also produce a subtle ripple or fading motion trail.
> The visibility, clarity, intensity, and duration of these manifestations should depend on the nature of the
> disturbance and the sleeping Pokémon's ability to perceive it.
> This awareness should not provide unrestricted vision, reveal hidden entities without a valid sensory basis, or
> function as a conventional wallhack.
> The player should feel disconnected from ordinary visual perception without becoming completely disconnected from
> the world.
> Resting should feel peaceful, vulnerable, immersive, and distinctly different from being awake. Nearby activity
> should occasionally intrude upon this dreamlike state, giving the player an impression of subconscious awareness.
> The effect should serve both an aesthetic and a gameplay purpose.
> Research suitable rendering and gameplay techniques to achieve this experience efficiently.  i atached a screenshot
> as a concept reference just to give rough idea what i want. Preserve the intended aesthetic and sensory behaviour
> without unnecessarily committing to a particular shader, rendering technique, pulse interval, detection radius, or
> sensory model before evaluating the alternatives.
> Full plates for yourself, teammates and your focused target. Reduced plates for other enemies.
>
> This is especially important because Poke Watch supports both competitive team fights and crowded PvE encounters.
> With only two Major slots, players should see both emerging threats near their crosshair.
>
> Axis protection shields should have their own compact indicators because protection can continue after a Major slot
> becomes empty.
> I would add three examples to the mockups.
> - Damage displacing a running Minor.
> - Forced Sleep ending from a direct hit while Poison continues ticking.
> - Taking damage during Rest and finishing recovery with reduced health.
> These will help validate some of the more distinctive mechanics before implementation.

### Round 7

> Periodic damage never wakes a sleeper. Forced Sleep ends when its meter expires or qualifying one-off damage occurs.
> Write D60 as a research proposal now, alongside the concept image and dream-view research. Validate it against the
> complete taxonomy before recording the final decision.
> I agree with the overall design, with the following clarifications.
> Confirmed. The dream view counts as a partial Sight restriction if it limits the information a Pokémon can perceive.
>
> Blind can still apply during Sleep or Rest. Bots should receive equivalent sensory information to human players.
> A multi-axis status can continue building when at least one of its affected axes is available. On triggering, it
> acquires only the available axes.
>
> Protected axes remain protected even when the status's meter fills.
> When multiple partial blocks combine to take an entire axis, they should trigger the same competition and protection
> rules as a normal full lock.
>
> Determine the lock's expiry from the parts that originally formed it. Subsequent applications cannot postpone that
> expiry.
> A zero drain rate should be reserved for explicitly persistent, non-blocking conditions, such as Poison.
>
> Every full agency lock must have a finite maximum duration.
> Confirm the exception that allows Rest during Capability blocks. This effectively makes Rest a universal emergency
> cleanse, paid for through mandatory vulnerability.
>
> I would specify that:
> - The minimum recovery duration applies even at full health.
> - Cleansing happens once, on entry.
> - Rest cannot restart while already resting.
> - Newly acquired harmful statuses remain after waking.
> - Damage received during recovery cannot increase the healing amount originally allocated.
> Because Damage can displace a running Minor, the shared room's next-out indicator needs to communicate when an
> occupied slot is vulnerable specifically to Damage.
> Include the percentage of combat time players spend without meaningful movement or action options. Individual axis
> chains might appear balanced while their combined effects still remove too much player agency.
>
> With these clarifications, I would approve the D60 proposal for documentation and move on to the mockups.

### Round 8

> I would make three small corrections before finalizing it.
> - R15–R16 — Partial blocks. Explicitly reject new buildup that would complete a full lock on a protected axis.
>   Pausing and resuming applies to partial blocks that were already running.
> - R30 — Sleep recovery. Confirm health regeneration. Whether forced Sleep restores other resources should remain an
>   open question for the growth design.
> - Section 10 — Rest. Movement and combat actions remain blocked throughout the recovery phase, dream phase and
>   wake-up animation. After mandatory recovery, the player gains permission to wake.
> Everything else looks good, including the four-slot capacity, Damage priority, per-axis protection and fourteen
> mockup scenarios.

The owner then wrote "here is taxonomy" and pasted the complete file, now at `docs/status-effects/taxonomy.md`.

### Round 9

The owner pasted a terminology file, now [docs/status-effects/CONTEXT.md](../status-effects/CONTEXT.md), then wrote:

> recommend Option A for all four decisions, with a clarification to Q30.
>
> These choices are consistent with your goals for player agency, environmental interaction and intentional
> counterplay.
> Decision	Recommendation	Reason
> V1 – Rest	A	Cleaner and more maintainable architecture
> Q28 – Blocked inputs	A	Predictable player control
> Q29 – Action interruption	A	Meaningful combat counterplay
> Q30 – Status refresh	Modified A	Consistent environmental interactions
> V1 — Rest
> Choose A.
>
> Rest should have its own action selector that remains available during crowd control.
>
> This preserves its intended function as a universal emergency cleanse and allows the taxonomy's normal resolution
> rules to remain consistent. Validation should cover broader selectors that could indirectly block Rest.
> Q28 — Buttons pressed during a block
> Choose A, with a configurable late-input buffer initially set to zero.
>
> Your game already supports input buffering for jumps (120 ms) and basic attacks (150 ms). Extending that concept to
> the end of crowd control would be worth testing.
>
> Distinguish between two cases.
> - A button pressed and released during Stun is discarded.
> - An input still being held when Stun ends follows its normal control behavior.
> This avoids unexpected attacks while preserving responsive movement and controls.
> Q29 — Actions already in progress
> Choose A. Interrupt actions according to which capability the status blocks.
> Status	Interrupts
> Stun	Movement and combat actions
> Silence	Charging and channelling moves
> Root	Voluntary movement, including ongoing dashes
> Disarm (future)	Basic attacks
> Already launched projectiles, gravity and externally applied knockback continue independently.
>
> This creates tactical opportunities to interrupt powerful moves. League of Legends employs similar
> capability-specific channel interruption rules. Channel interruption mechanics
> Q30 — Refreshing statuses
> Choose A, refined around continuous exposure.
>
> I would base refresh behavior on how the effect is delivered, regardless of whether its origin is the environment
> or a Pokémon's move.
> Cause	Refresh while running?
> Mud terrain	Yes
> Environmental fire	Yes
> Toxic cloud created by a Pokémon	Yes
> Slowing field created by a move	Yes
> Individual slowing projectile	No
> Individual poisoning attack	No
> Major status	No
> This maintains the importance of positioning and area denial. Valorant's Slow Orb is an example of a move creating
> an ongoing environmental restriction. Riot developer notes
>
> Once continuous exposure ends, the status drains normally.V1: A.
> Q28: A. Start the configurable late-input buffer at zero.
> Q29: A. Interrupt ongoing actions according to their blocked capabilities.
> Q30: Modified A. Determine refresh eligibility through continuous exposure, including persistent fields created by
> moves. Discrete applications and all Major statuses cannot refresh while running.
>
> Update the taxonomy's missing CONTEXT.md reference to point to the applicable project terminology documentation.
> Record these decisions in D60.

### Round 10 (2026-12-21, on the layouts page)

The first picks box:

> Status layout picks (2026-12-21):
> - Layout: L2 Over your Pokémon (adaptive)
> - Names: T3 Tags + name on arrival
> - Notes:

With it:

> can we try seeing how if 3 actually should be the max where there is no dedicated slots its just the hierarcy. not
> sure if should be triangle layout or linear 3 need mock to judge?

The answers chosen: "Building first (Rec.)" (what a new status pushes out), "2 at most (Rec.)" (Majors), "Keep L1
switch" (the first playtest build). The second picks box:

> Status layout picks (2026-12-21):
> - Layout: L2 Over your Pokémon (adaptive)
> - Names: T2 Name on arrival
> - Room: 3 places by rank (trial)
> - Shape: Row
> - Notes:

The answers chosen: "Replace 2 + 2 (Rec.)", "Lowest rank first (Rec.)", "T2".

### Round 11 (2026-12-21)

The owner's message, pasted whole:

> I recommend modified A for V2/V6/V7, and A for Q33.
> V2, V6, V7 — Taxonomy architecture
> Keep the taxonomy general-purpose and put Poke Watch's specific rules in poke-watch.md.
>
> However, I would make one adjustment to Option A.
> General taxonomy	Poke Watch-specific rules
> Seconds and meter-based durations	Restrictions on indefinite statuses
> Configurable eviction policies	Major > Damage > Minor priority
> Derived-query framework	Movement, Action and Sight axes
> Validation mechanisms	Rest's protected action selector
> The restriction on indefinite blocking statuses belongs in the Poke Watch rules. Your general taxonomy already models
> mainline Pokémon's persistent Paralysis, which contains a probabilistic Block atom.
>
> This preserves the taxonomy's applicability across different games.
> Q33 — Status terminology
> Choose A. Keep Major, Minor and Damage.
>
> These terms are familiar, concise and already established throughout your design discussions. Document their Poke
> Watch-specific definitions separately.
> Important update
> I checked the repository. Main has since advanced to 6d14d18, which replaces the four-slot arrangement with:
> - Three shared status slots.
> - Maximum two Major statuses.
> - Priority order of Major > Damage > Minor.
> The new game-specific specification should capture these latest decisions.

### Round 12 (2026-12-21)

> Q34: A. Rest and the decision to wake remain under the original controller's exclusive control, including during
> hostile Control takeovers. Existing mandatory recovery and wake-up rules still apply. Future takeover mechanics must
> respect these guarantees.
>
> Record this rule and proceed with finalizing D60.

## Appendix B. The taxonomy, sections 1 to 4, as pasted

Pasted by the owner in round 1 (2026-12-20). The sources it names are not checked. Superseded by the complete file,
[docs/status-effects/taxonomy.md](../status-effects/taxonomy.md), which has eleven dimensions. Kept as the record of
round 1.

```text
Terminology and Definitions

The style below follows simplified technical English. One term means one concept throughout.

Term	Definition
Host	The entity that carries the status effect. A host can be a unit, a player, a side of the field, or the whole field.
Source	The entity or rule that applied the status effect.
Status effect	A persistent or delayed package of modifications attached to a host. It has a lifecycle. An instant change with no persistence (for example, one hit of damage) is not a status effect. It can still be the payload of one.
Dimension	A gameplay property of the host that a modification can change. There are ten.
Selector	The part of a dimension that the modification addresses. Examples: "Speed", "status moves", "item actives", "incoming healing", "effects tagged Harmful".
Operator	The kind of change. See the operator list in Section 4.
Magnitude	The size of the change: a number, a factor, a probability, or a full value (100% block).
Atom	One tuple (Dimension, Selector, Operator, Magnitude). An atom is the smallest unit of modification.
Mechanism	How an atom takes effect: a continuous modifier, an instant write, a periodic tick, a triggered or delayed payload, or an aura.
Lifecycle	Rules for application, duration, refresh, stacking, removal and dispel tier.
Direct consequence	A change that an atom states explicitly.
Emergent consequence	A change that results from the game rules acting on the modified state. The status does not state it.
Shadowed atom	An atom with no current effect because another atom on the same selector dominates it. A shadowed atom stays active.
2. The Ten Dimensions

The dimensions are derived from one model of an agent in a game state:

An agent holds values (Quantity).
Effects flow into and out of it (Flow).
Others can or cannot reach it (Access).
It has actions (Capability).
Something decides which actions to take (Control).
It acts in time (Tempo).
It exists somewhere (Position).
It knows and is known (Information).
It is a kind of thing with built-in rules (Identity).
It carries other effects (Effect Set).

This matches the Game Ontology Project's definition of entity manipulation as "altering the attributes or abilities of game world entities". soe.ucsc.edu It also fits Sicart's definition of mechanics as "methods invoked by agents, designed for interaction with the game state". quantumgames.aalto.fi fredericseraphine This taxonomy splits "attributes or abilities" into finer, independently modifiable parts.

2.1 Quantity
Definition: The stored numeric values of the host and of the host's actions.
Controls: Resources (HP, mana, PP, energy, cards in hand as a count), stats (Attack, Speed, Armor), bounds on those values (max HP, caps), and action parameters (cost, cooldown length, range, power).
Boundary: Use Quantity when other rules read the value. In Pokémon, Power Trick swaps Attack and Defense, and other moves read those stats. bulbapedia.bulbagarden.net If a change only applies to one effect while it passes to or from the host, use Flow.
2.2 Flow
Definition: The transformation of effects while they pass into or out of the host.
Controls: Damage taken and dealt, healing received, resource gain (draw, Block, energy), hit chance and miss chance, redirection and reflection, and absorption.
Boundary: Flow changes the event, not the stored value. Slay the Spire's Intangible "reduce[s] ALL damage taken and HP loss to 1". Its Frail reduces Block gained by 25%. Overwatch's anti-heal is "Set Healing Received" with a percentage of 0, per Blizzard staffer DanReed-11233's 2019 Workshop forum reply. Path of Exile's Shock gives increased damage taken. All of these are Flow.
2.3 Access
Definition: Whether actions and effects can select or reach the host at all.
Controls: Targetability, hittability (semi-invulnerable states), and whether whole classes of incoming effects can be applied. Status immunity is Access with an effect-class selector.
Boundary: Access decides whether an effect arrives. Flow decides how much arrives. Protect "blocks most moves" (Access). vgc Invulnerability that sets damage to zero is Flow. Safeguard prevents non-volatile statuses and confusion (Access, selector = status classes). bulbapedia.bulbagarden.net
2.4 Capability
Definition: Which actions the host may start.
Controls: Full blocks, category blocks, single-action blocks, allow-lists, history or sequence constraints, and target-scope constraints. Granting new actions also belongs here.
Boundary: Capability answers "may this action be started?". It does not decide which action gets chosen (Control). It does not set how fast the action runs (Tempo, Quantity). Examples:
Category blocks: Silence, Disarm, Mute, Ground, Hinder, Taunt (Pokémon), Entangled. bulbapedia.bulbagarden.net + 4
Single-action blocks: Disable. bulbapedia.bulbagarden.net
Sequence constraints: Torment, which "prevents the target from using the same move twice in a row". bulbapedia.bulbagarden.net
Target-scope constraints: the D&D charmed creature "can't attack the charmer". thievesguild
2.5 Control
Definition: Which agent selects the host's actions, which side it acts for, and how intent maps to the action actually performed.
Controls:
The controller (player, AI, opponent).
Allegiance.
Forced policies (attack nearest, flee, approach source).
Intent substitution or distortion (Pokémon confusion sometimes damages the user "instead of executing a move"; bulbapedia.bulbagarden.net reversed inputs).
Boundary: Control never removes an action from availability. If the host can still use all its actions but does not choose them, the change is Control.
2.6 Tempo
Definition: The rate and order at which the host's time passes.
Controls: Action speed, turn order and turn frequency, the fill rate of the action gauge, cooldown progress rate, and the tick rate of the host's own effect timers.
Boundary: Tempo changes when, not whether. Examples:
Path of Exile's Chill reduces action speed. Freeze sets action speed to 0%. mobalytics myrtana
FF Haste and Slow change gauge fill and status timer speed. finalfantasy.fandom.com vorxu
Trick Room reverses order within a priority bracket.
Losing one turn (Flinch) is a Capability block for one action opportunity, not Tempo.
2.7 Position
Definition: The host's spatial and presence state.
Controls:
Location and forced displacement (knockback, pull).
Elevation layer (airborne, grounded, floating).
Collision.
Presence in the active play space (banished, concealed, off-field, defeated).
Boundary: Position covers the state of being somewhere, not the right to move. Locomotion is an action: Root is a Capability block on Move, and Slow is a Quantity change on move speed. StarCraft II's Suppress Collision is Position. sc2mapster.fandom.com Magnet Rise and Telekinesis (ungrounding) are Position, and their Ground-move immunity is emergent. bulbapedia.bulbagarden.net
2.8 Information
Definition: What the host perceives, and what the host reveals to others.
Controls:
Inbound: sight radius, aura reading, warnings. Dead by Daylight's Blindness disables aura reading. Oblivious stops the survivor hearing the Terror Radius. steamcommunity steamcommunity
Outbound: visibility, reveal, disguise, false identity. Pokémon's Illusion is an example. pokedb
Boundary: Information does not decide targetability. A D&D invisible creature can still be attacked. That makes Information and Access separate.
2.9 Identity
Definition: The host's classification and the built-in rules it carries.
Controls:
Type and tags.
Form and species (Transform, Polymorph as an identity swap).
Passive abilities and keywords. Their suppression covers Dota 2's Break, which "disables ability passives", and Pokémon's Ability Suppressed. pokedb dotafire
Boundary: Identity covers intrinsic rules. Temporary modifications attached from outside belong to Effect Set. Hearthstone's Silence touches both: it removes "card text" (Identity) and "enchantments" (Effect Set). It does not remove damage or minion type. hearthstone.wiki.gg
2.10 Effect Set
Definition: The collection of status effects that the host currently carries, and their lifecycle state.
Controls: Removal (cleanse, dispel), transfer (Baton Pass), copy, extension or reduction of duration, and suppression of specific carried effects.
Boundary:
Blocking new effects is Access (effect-class selector).
Scaling incoming duration (tenacity) is Flow on the duration parameter.
Changing how fast carried timers tick is Tempo.
Effect Set covers operations on effects the host already carries.
3. Reference Table
Dimension	Definition (short)	What it controls	Boundaries (is NOT)	Representative effects
Quantity	Stored values of host and its actions	HP, resources, stats, caps, action costs	Not one-off event scaling (Flow)	Poison/Burn DoT, Regen, stat stages, DBD Broken (HP cap), StS Confused (random costs 0–3), Power Trick (swap)
Flow	Transform of effects in or out	Damage taken/dealt, healing received, resource gain, accuracy, reflect, absorb	Not targetability (Access)	Shock, Vulnerable, Weak, Frail, Intangible, anti-heal, Heal Block, No Draw, LoL Blind (attacks miss), Magic Coat, FF Reflect
Access	Can the host be selected or reached	Targetability, hittability, application of effect classes	Not damage reduction	Untargetable, Protect, Fly/Dig semi-invulnerable, Safeguard, Misty Terrain, Artifact (negates debuffs), status immunity
Capability	Which actions may start	Block, allow-only, grant, sequence or target constraints	Not who chooses (Control); not speed (Tempo)	Stun, Silence, Disarm, Mute, Root, Ground, Hinder, Taunt (Pokémon), Disable, Torment, Encore, Imprison, Entangled, Embargo, Bind (no switch)
Control	Who chooses and how intent maps to action	Controller, allegiance, forced policy, intent substitution	Not unavailability	Berserk, Charm, Fear, Taunt (MOBA), mind control, Pokémon Confusion, reversed controls
Tempo	Rate and order of host time	Action speed, turn order, gauge fill, cooldown and timer tick rate	Not skipping one action (Capability)	Haste, Slow (ATB), Chill, Freeze (action speed 0), FF Stop, Trick Room
Position	Spatial and presence state	Location, displacement, elevation, collision, in-play presence	Not permission to move (Capability)	Knockback, Airborne displacement, Magnet Rise, Suppress Collision, Banish, Shadow Force concealment, Doom/Perish Song payload (defeat)
Information	Perception in and out	Sight, auras, warnings, visibility, reveal, disguise	Not targetability	DBD Blindness, Oblivious, Nearsight, Invisible, reveal marks, Illusion
Identity	Classification and intrinsic rules	Type, tags, form, passives, keywords	Not attached temporary effects	Transform, Type Change, Break, Ability Suppressed, Polymorph (identity part), Petrified (D&D)
Effect Set	Carried effects and their lifecycle state	Remove, transfer, copy, extend, suppress carried effects	Not blocking new effects (Access)	Periodic self-cleanse, Baton Pass, Hearthstone Silence (enchantment part), "debuffs last longer" auras
4. Compositional Framework
4.1 The status-effect specification

A status effect has five parts. Each part is independent of the others.

Atoms — a list of (Dimension, Selector, Operator, Magnitude).
Mechanism per atom:
Continuous (a modifier on read while active).
Instant (a write at application or removal).
Periodic (a write on each tick).
Triggered (a write when an event occurs).
Delayed (a write after a count).
Aura (atoms applied to other hosts from this host).
Probability per atom — optional. Paralysis's full-paralysis atom has a 25% chance on each move attempt. bulbapedia.bulbagarden.net
Lifecycle:
Duration unit (seconds, turns, ticks, action opportunities, charges).
Removal conditions (switch-out, taking damage, a counter-element).
Exclusivity group, stacking key and stacking policy.
Dispel tier and polarity.
Scope — the host type (unit, side, field) and any condition on the host. Misty Terrain applies only to grounded Pokémon. pokemon-uranium.fandom.com
4.2 Operator vocabulary
Operator	Meaning	Typical dimension
Add / Subtract	Change a value by an amount	Quantity, Flow
Scale	Multiply a value or a flow	Quantity, Flow, Tempo
Set	Replace with a fixed value	Quantity (Hex fixed move speed), Tempo (Freeze = 0), Control
Cap / Floor	Bound a value	Quantity (DBD Broken), Flow (Intangible: damage cap 1)
Block	Make a selector unavailable	Capability, Access, Flow
Allow-only	Block everything except the selector	Capability (Encore; Sleep except Sleep Talk)
Grant	Add a selector	Capability, Identity
Suppress	Keep an element but disable its function	Identity (Break), Effect Set
Swap	Exchange two values	Quantity (Power Trick)
Randomize	Replace a value with a random draw	Quantity (StS Confused), Control (confusion)
Redirect	Send a flow to another entity	Flow (Reflect, Magic Coat), Control (forced target)
Reorder	Change sequence	Tempo (Trick Room)
Displace	Move to a location or layer	Position
Freeze	Stop progression of a timer or value	Tempo (FF Stop), Effect Set
4.3 Resolution order

When several atoms address the same (Dimension, Selector), resolve them in a fixed order:

Base and identity values.
Set.
Add.
Scale.
Cap / Floor.
Block / Allow-only gates.
```
