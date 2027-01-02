# Status conditions

Status: **hypothesis** (D59, 2026-12-20; D60 and D62, 2026-12-21; all `/design`). Nothing in this file is built. It is
the status design of row SC, refined by D60. Row ST builds it.

**D60 (2026-12-21)** is section 7: agency axes, the room, Sleep, the dream view and the display on one plate. It
replaces S5, S6 and S8, the starter-set entries of Root and Sleep, the lanes (§3.2) and the target strip (§3.3). Each
replaced part keeps its text and carries a dated note. **Rest** is its own decision, D62 (section 8). This game's rules
on the status-effect taxonomy: [docs/status-effects/poke-watch.md](status-effects/poke-watch.md). From section 7 on,
this file uses the words of [docs/status-effects/CONTEXT.md](status-effects/CONTEXT.md): a status effect (D59: a
condition) is a bundle of atoms. D59's text keeps its own words.

**D84 (2027-01-01)** changes two things: one Major at a time (notes at section 7.2, R25 and section 7.9), and the meter
planned for Stun becomes the body meter (section 7.10). The combat rules: [docs/COMBAT_RULES.md](COMBAT_RULES.md).

**D86 (2027-01-02)**, with the Ice design ([docs/elements/ICE.md](elements/ICE.md)), changes three things: no Major builds while
a Major runs (section 7.2), no status effect takes its starting amount from the main games' chance (S2), and Freeze joins the
starter set (section 7.10).

This file refines the condition pattern of [docs/ELEMENTS.md](ELEMENTS.md) M8. Where they differ, this file wins, and
M8 carries a dated note that points here. A type design (`docs/elements/<TYPE>.md`) adds its own conditions by the
group test (S5). It does not change these rules silently; a conflict goes through `/design`.

The display direction is section 3. It comes from the review
[docs/research/status-hud-review.md](research/status-hud-review.md) §7. The owner chose it on 2026-12-20: "ill ggo
with your recomendations". The proposal the review examined, [docs/research/status-hud.md](research/status-hud.md) and
its wireframes [status-hud.html](research/status-hud.html), is kept as research. It is not the design.

## How to read this file

- A rule states structure: which states exist, which events change them, what each state does.
- Every number is data in `src/rules/` and on the live testing-values panel (D58 item 18). The owner (2026-12-20):
  "please ensure the architecture is module data dtiven so i can tweak everything until it feels right".
- The rules apply the same way to the player, to bots and to enemies.

## 1. The rules

### S1. A meter per condition

Each condition has its own meter on each Pokémon. The default capacity is 5 stacks. A species, ability or upgrade can
change it. The owner (2026-12-20, D58): "i am thinking maybe 5 as the global default max threshold to reach for
anything".

### S2. Filling: set stacks, no rolls

- No condition is applied by a random roll.
- A hit adds a set number of stacks to a meter. A move's stack value is data. Its default comes from the move's
  original chance to inflict the condition: a 10 % move adds few stacks, a 100 % move adds many.
- A condition with a physical cause fills only from that cause. Burn fills only from heat overflow (FIRE.md F3).
  Freeze fills only from cold (the Ice design).

*Changed by D86 (2027-01-02), for every status effect:*
- *Each source has its own stack value, written for it. It is never derived from the move's original chance, its damage, its
  strength or its type. The original chance can inform a move's identity. How often a source hits counts when the value is set.*
- *Freeze has its own meter, Frost. It fills from every source whose data gives Frost (ICE.md IC4). Being cold does not fill it.*

### S3. Trigger, and the meter is the clock

- The condition triggers when its meter is full.
- It lasts while its meter drains to 0.

### S4. Fading

- Build-up holds for a pause after the last stack it received, then drains away.
- The pause and the drain rate are data.
- A player who breaks contact sheds build-up. An attacker must keep the pressure on.
- Precedent: Deadlock's build-up holds 2 s, then decays at 20 % a second (deadlock.wiki, "Build-Up").

### S5. Three groups

*Replaced by D60 (2026-12-21): the groups come from the atoms (R5, section 7.1), and Root is Major. The text below is
kept as D59 wrote it.*

| Group | The test | Rules that apply |
|---|---|---|
| **Major** | It takes away acting or seeing: you cannot move and act, cannot use moves, or cannot see. | S6, S7, S8 |
| **Damage** | It deals damage over time and takes away no agency. | Runs alongside a major. Grants no protection. |
| **Minor** | It changes rules, but you can still act. | Sits alongside anything. Grants no protection. |

### S6. The race, and grace

*Replaced by D60 (2026-12-21): competition per axis (R7 to R14, section 7.2). No status effect clears another, except a
full lock that takes an axis clears the meters of other full locks that need it (R11). Burn and the other Damage status
effects live in the room (R19 to R25). The text below is kept as D59 wrote it.*

- The first major condition to trigger wins.
- When it triggers, the build-up on every other meter clears: major and damage meters alike.
- While it runs:
  - no meter fills;
  - no new condition applies.
- A damage condition that is already active continues, for example Burn (FIRE.md F3).
- A damage condition grants no protection. Reason: a self-inflicted Burn must not shield against crowd control (D58).

### S7. No extension of a major

*Kept by D60 (R28). The refresh of Damage and Minor status effects is R48 (section 7.6): only continuous exposure, from
the world or from a field a move created, refreshes a running status effect.*

- A major condition's meter cannot be refilled while it runs. It drains once.
- A damage condition refills while you stay in its cause. You escape it by leaving the cause.

### S8. The safe window

*Replaced by D60 (2026-12-21): the safe window is per axis (R15 to R18, section 7.3). The text below is kept as D59
wrote it.*

- After a major condition ends, your meters do not fill for a short time. The time is data, for example 2 s.
- The display shows it on yourself and on you as a target (section 3).
- It replaces today's hidden anti-lock rule (`rules.reactions.cc`, `ccApply` in `src/sim/coats.ts`).

### S9. Teammates

- A teammate's move never adds stacks to you.
- The world adds stacks to everyone, whoever caused it: burning grass a teammate lit, a cloud, heat.
- This matches VISION.md §5.3: "Forces affect everyone. Direct damage affects enemies. Environmental hazards affect
  everyone."
- *D82 (2027-01-01):* one exception. A teammate's direct electric attack gives static to an Electric Pokémon, which cannot be
  paralyzed (docs/elements/ELECTRIC.md E5, E7).

### S10. Removal

A cleanse or a counter empties a meter and ends its condition (M8). Burn also ends at the Cold band (FIRE.md F3).

*D79 (2027-01-01): Burn also ends when the Pokémon becomes wet (ELEMENTS.md M3 rule 7; a switch in the data). Wetness is
not a status effect and takes no place in the room. Its indicator: docs/elements/WATER.md W10.*

*D60 (2026-12-21): evolving, fainting and Rest's cleanse also end a status effect (R27; Rest is section 8).*

## 2. The starter set

Type designs add their own conditions by the test of S5. Freeze belongs to the Ice design, Paralysis to the Electric
design.

*D60 (2026-12-21): Root is Major (R5). Sleep heals the sleeper, and a tick never wakes it: only a hit does (R29 to
R32). Poison may persist (R26). The starter set under D60, with each status effect's atoms and axes, is section 7.10.
The table below is kept as D59 wrote it; its "Fills from" column still holds.*

| Condition | Group | What it does | Fills from |
|---|---|---|---|
| Stun | major | You cannot move or act. | Moves (S2) |
| Sleep | major | You cannot move or act. It lasts long. Any damage wakes you and ends it. | Moves (S2) |
| Silence | major | You cannot use moves or abilities. Your basic attack and movement still work. | Moves (S2) |
| Blind | major | The owner's concept, below. The look is designed later. | Moves (S2) |
| Burn | damage | Damage over time. It lowers physical damage (FIRE.md F3). | Heat overflow only |
| Poison | damage | Damage over time. | Moves; toxic substances in the world |
| Root | minor | You cannot move. You can still act. | Moves (S2) |
| Slow | minor | You move slower. | Moves (S2) |
| Confusion | minor | Your aim sways and your movement drifts. You can still act. | Moves (S2) |

**Blind, in the owner's words (2026-12-20):** "concept is something like the world (except the players pokemon) is
black and every x seconds brief outlines of the environment only in white briefly appear with faint red pulses
wherever enemy is in those x seconds and allied color pulses wherever they are visually pleasing aeessthietc . maybe
this needs to be more designed later"

The Blind look round must settle two points:
- The red pulses show enemies the eye cannot see. Today the signal rule hides such marks with the body (I2c). Blind
  would be a deliberate exception.
- Bots follow the same rule as players: while blinded they know only the pulse positions.

**Departures from canon:**
- Sleep breaks on damage. *D60: on a hit, never on a tick (R29).*
- Burn can run beside a major condition (D58 item 14).
- No condition comes from a random chance.

## 3. The display (direction)

The design of the review's §7. *The look was picked on 2026-12-21: R44b.* The look is the owner's to pick through
mockups: icon art, colours, frames, the shield shape and sizes. Every size below is a starting value for the playtests.

### 3.1 The control gauge under the crosshair (yourself)

*Changed by D60 (2026-12-21): the gauge shows the Majors in the room, 2 at most, and no leader or "+N" (R41). Protected
axes show as shield indicators (R42). Section 7.9.* *D84 (2027-01-01): one Major at a time (the note at section 7.9).*

- **Where.** Centred, about 4 % of the view's height under the crosshair ring. It never overlaps the ring.
  Precedent: Gears of War: E-Day moved its active-reload bar to "center screen, just below the reticle" after testing.
- **When.** Shown while any of your major meters is above 0.
- **What.** The leading major's icon and its cells. The leader is the major with the fewest missing stacks, then the
  highest fill. "+N" counts the other majors building.
- **States:**
  - building: cells fill; a cell that is draining (S4) dims first;
  - active: the frame inverts and shows a lock; the condition's word shows for under a second ("STUNNED"); the same
    cells drain to 0 (S3);
  - safe window: an outline shield drains over the window (S8).
- **Sound.** One onset sound when you lose control, on by default.
- **Not here.** Damage and minor conditions never show under the crosshair.

### 3.2 Three lanes in the console (yourself)

*Replaced by D60 (2026-12-21): one plate per Pokémon (R39 to R45, section 7.9). The text below is kept as D59 wrote
it.*

- **Where.** A strip of fixed height directly above the health and Reflex block. It replaces today's chip row.
  Weather, ability and Boost are not conditions; they move to their own place.
- **The lanes** sit in fixed positions, left to right. The position tells the group.

| Lane | Shows | Overflow |
|---|---|---|
| Control (majors) | The leader in full (icon, name, cells, count); the others as an icon with small cells, in race order. | "+N" |
| Damage | Each condition as an icon with cells. Active: an inverted frame and draining cells. | 2 shown, then "+N" |
| Minor | Icons. A minor with a meter gets small cells. | 4 shown, then "+N" |

- During a major condition the lanes show the active major and the active damage conditions only, under the lock.
- The strip never grows upward. Its width is capped, so any number of conditions fits.
- Names show by default. Settings can hide them.

### 3.3 The target strip (attacker)

*Replaced by D60 (2026-12-21): the focused target gets a full plate, other visible enemies a reduced plate (R40,
section 7.9). The "blocked" mark replaces the wasted-hit flash (R43). The text below is kept as D59 wrote it.*

- **Where.** Above the focused target: the visible Pokémon under the crosshair, under the visibility rules (D26, I2c).
- **What.** At most 3 entries, each an icon with pips. No text, no plate.
  1. The target's active major, or its safe window: a lock or a shield, with draining pips.
  2. The leading major build-up on the target.
  3. The condition your own kit fills that is closest to full, marked as yours.
- **Other visible enemies.** An enemy under an active major shows a small icon over its body (the I2c status mark).
  This shows the punish window. The icon hides with the body.
- **Wasted hits.** A hit on a locked or protected target flashes the lock or the shield at the hit spark.

### 3.4 Inspect and the faint recap

- **Hold Inspect** (a bindable action; Tab stays unbound) to show the full list for yourself and for the focused
  target: exact counts, groups, what each condition does, and the build-up names ("Chill → Freeze"). It needs no other
  input. *D86 (2027-01-02): the meter that leads to Freeze is Frost, so the name is "Frost → Freeze". Chill is the slow from
  being cold, and it never becomes Freeze.*
- **Search and filters** are in the range, on the pause screen and in the faint recap.
- **The faint recap** lists the conditions that were on you when you fainted, and who added them (ELEMENTS.md M11).

### 3.5 What the display reads from the sim

*D60 (2026-12-21) adds the axes, the room and the marks: section 7.9, "What the display reads from the sim".*

Per Pokémon: its identity, then for each condition:
- the condition's identity, group, build-up name and outcome name;
- the count and the capacity;
- active or not, and the time left if active;
- the safe-window end;
- whether it is draining (S4) and when draining starts;
- the event that changed it (gain, trigger, clear by a major, fade, cleanse, end).

Per viewer: the conditions the viewer's kit can fill.

The sim alone decides the order of events. The display never picks a winner. Visibility filters every value before the
display ranks or counts anything.

## 4. What this replaces in the code (when it is built)

- The random rolls: `rules.damage.defaultAilmentChance`, `ailmentChanceScale`, `ailmentMin`, `ailmentMax`, the
  status roll in `src/sim/combat.ts` `damageEnemy`, and the moves' `ailmentChance` (which becomes stack values).
- The fixed timers: `rules.damage.statusTime`.
- The anti-lock rule: `rules.reactions.cc`, `ccApply` and the `ccAcc` and `ccImmune` fields (`src/sim/coats.ts`).
- The mixed status chips in `src/ui/ui.ts` (PAR, ability, Boost, weather, coat). Conditions move to the lanes.
  *D60: to the plates (R39).*
- The player's paralysis (`paraT`) waits for the Electric design. The coat parts wait for the Water, Ice and Electric
  designs (ELEMENTS.md). *D82 (2027-01-01): `paraT` is replaced by Paralysis, the same for the player and the enemies.*

## 5. Open questions

*D60 (2026-12-21) answers "Do minors have meters?" (yes, R5) and "Sleep and the world" (a one-off hit from the world
wakes; a tick does not, R29). Cleanses become cures, per type design, and Rest (R27, section 8). The open questions of
D60 are section 7.12.*

- **Do minors have meters?** M8 calls a minor a "state" (moisture). The starter set lists Root, Slow and Confusion as
  minor conditions that fill from moves. The minor lane handles both answers. The build brief must settle it.
- **Sleep and the world.** Does damage from the world (a fire, a fall) wake a sleeper, as a teammate's or an enemy's
  hit does? The proposal is yes: "any damage".
- **The numbers.** Capacities, stack values, the pause, the drain rate, the durations, the safe window. They are tuned
  in play.
- **The Blind look round** (section 2).
- **Enemy information in human matches.** The target strip follows the visibility policy that T2 picks (docs/VISIBILITY.md).
- **Cleanses.** Which moves, abilities and items cleanse. Each type design decides its own.

## 6. Hypotheses and pass marks

*D60 (2026-12-21): there is no race. Section 7.11 replaces "Fairness of the race" and "Reading the race" and adds its
counts.*

| Question | Passes when |
|---|---|
| Fairness of the race | Players do not feel a stun followed by Burn as unfair. Attackers cannot sequence conditions to exploit the grace (M8). |
| Seeing a lock coming | Players foresee most losses of control from the crosshair gauge without looking away. The share is set before the playtest. |
| Reading the race | Players say which major will land, from the leader gauge, at least as accurately as from four separate entries. |
| Wasted moves | With the shield shown on a protected target, attackers spend fewer moves on it than without the shield. |
| Fading | Players break contact to shed build-up, and can say why their build-up went. |
| Burn rate | FIRE.md §5. |

The review's §8 lists the playtests in order.

## 7. D60: agency axes, the room, Sleep and the display

Recorded by `/design` on 2026-12-21, from the grilling session of 2026-12-20 and 2026-12-21 (twelve rounds). The
proposal keeps the full record: [docs/research/status-d60.md](research/status-d60.md) (its decision record, the owner's
answers verbatim in its Appendix A, and the check against the taxonomy in its section 14). The rules keep the
proposal's numbers, R1 to R48.

- Terms follow [docs/status-effects/CONTEXT.md](status-effects/CONTEXT.md). This game's own terms (axis, taken, full
  lock, partial block, protected, Major, Damage, Minor, rank, room, building, running) are defined in
  [docs/status-effects/poke-watch.md](status-effects/poke-watch.md) section 1.
- How these rules map onto the general taxonomy ([docs/status-effects/taxonomy.md](status-effects/taxonomy.md)):
  poke-watch.md.
- D60 keeps S1 to S4, S7, S9 and S10, the gauge (§3.1, changed by R41), Inspect and the faint recap (§3.4).

### 7.1 The model

**R1. Atoms.** A status effect is a list of atoms plus one lifecycle. An atom names a dimension, a selector, an
operator and a magnitude, and has a mechanism (continuous, instant, periodic, triggered, delayed, aura). The lifecycle
holds the duration, the removal conditions, the stacking and the removal tier. Every value is data.

**R2. Cause and source.** The dimension says what kind of property changes. The cause (thermal, electric, poison,
restraint) and the source (a move, a teammate, the world) are separate fields.

**R3. Axes.** There are three axes:
- **Movement:** walking, dashing, jumping.
- **Action:** moves and the basic attack. Aiming belongs to Action.
- **Sight:** seeing the world.

A table maps each blocking atom to the axis it removes (poke-watch.md section 2). The axes and the table are data. A
new axis needs a design decision. Knockback, pulls and lifts are pushes (Position). They are not status effects and
take no axis.

**R4. Taken.** An axis is taken when the combined state of all active atoms blocks all of it. One status effect can
take an axis (Stun takes Movement and Action). Several can take it together (Silence and a "no basic attack" status
effect take Action).

**R5. Groups.** A status effect's group comes from its atoms. It does not depend on whether the status effect takes a
whole axis.
- **Major:** it has a blocking atom.
- **Damage:** it deals periodic damage and blocks nothing.
- **Minor:** it weakens or modifies behaviour.

Minor status effects have meters. The groups are this game's, not the mainline games' "Major status" (owner,
2026-12-21: "These terms are familiar, concise and already established").

**R6. Freeze.** Write Freeze as Tempo only if it stops clocks (cooldowns, status timers). If it only stops movement and
actions, write it as Capability: all actions blocked, like Stun. The Ice design owns Freeze.

### 7.2 Competition

*Changed by D84 (2027-01-01). The owner: "Allow only one major status at a time." While one Major runs, a second Major
does not start, even on a free axis. What this does to the rules below, which keep their text:*
- *R8: two Majors no longer hold different axes. In its example the Sleep does not start while the Root runs.*
- *R10 and R11: open whether another Major's meter fills while one Major runs (section 7.12).* *Answered by D86, below.*
- *R13 and R16: two running Majors were their only case in the starter set. They stay for status effects to come.*
- *R9, R12, R14 and the safe window (R15) stand. Rest stays exempt and always available (section 8).*

*Changed by D86 (2027-01-02). The question: can one major status build up while another is running? The owner: "1 a, for every
major status". Option a: nothing major builds during a lock or the 2 seconds of protection after it.*
- *While a Major runs, no other Major's meter fills, whatever axis it needs. This replaces R10's "while at least one of its axes
  is free".*
- *In the safe window after a full lock (R15), no Major's meter fills, on any axis.*
- *R11 stands: a full lock still clears the meters that need its axis. A meter that it does not clear fades as usual (S4).*
- *The rule holds for the body meter, static, Frost and every later Major. It does not hold for a Damage or a Minor status effect,
  for being cold or wet, or for static on an Electric body, which cannot lead to a lock (docs/elements/ELECTRIC.md E7).*

**R7. What competes.** Only full locks compete. Weakening atoms and partial blocks never compete. They land, combine,
and keep running underneath full locks.

**R8. Each axis on its own.** When a status effect triggers, check each of its axes on its own:
- It takes each axis that is free.
- A full-lock atom on an axis that is taken or protected is dropped (a reject gate). To lock that axis, the attacker
  needs a new application.
- The atoms that landed run for their normal time.

Example: an enemy is rooted with 2 s left. A 6 s Sleep lands. The Sleep takes Action. Its Movement atom is dropped. When
the Root ends, the sleeper can walk.

**R9. Rejected.** A full lock with no free axis is rejected. It adds no stacks. The hit shows the "blocked" mark.

**R10. Building.** A full lock's meter fills while at least one of its axes is free. A protected axis stays protected
when the meter fills.

**R11. Clearing.** When a full lock takes an axis, the meters of other full locks that need that axis clear. This is
the owner's original proposal ([docs/research/status-axes.md](research/status-axes.md)).

**R12. Expiry.** A running lock keeps its expiry. No lock is extended.
- The atoms that formed the lock set its expiry. A combined lock ends when the atoms that formed it no longer block the
  whole axis together.
- A later application cannot postpone the expiry.

**R13. Combined locks.** When partial blocks together take an axis, the result is a full lock. R7 to R12 and R15 to R18
apply to it.

**R14. Self-applied locks.** A lock that a Pokémon puts on itself (Rest, section 8) counts toward neither competition
nor protection.

### 7.3 Protection against chains

**R15. The safe window.** After a full lock on an axis ends, that axis is protected for a short time: 2 s to start, a
number on the testing panel. During the window:
- no meter toward a full lock on that axis fills;
- a new status effect whose blocking atoms would complete a full lock on that axis, together with the partial blocks
  already running, is rejected: its meter does not fill;
- the axis cannot be fully blocked.

This is S8, made per axis.

**R16. Shadowed atoms.** Shadowing applies only to partial blocks that were already running. If they would take a
protected axis, shadow the newest blocking atoms that are needed to keep the axis partly available, and no more. A
shadowed atom has no effect, and its clock keeps running. It takes effect again after the window if it has time left.

**R17. Diminishing returns.** Not in the first version. Evaluate it after the first combat playtests (section 7.11).

**R18. Finite locks.** Every full lock has a finite maximum duration.

### 7.4 Inputs and actions in progress

**R46. Inputs during a block.** For an input to an action that a Capability block stops:
- A button pressed and released during the block is discarded.
- An input still held when the block ends follows its normal control behaviour.
- A late-input buffer can let a press in the last moments of a block run when the block ends. It is a number on the
  testing panel and starts at 0. The game already buffers the jump (`jumpBuffer`, 0.12 s) and the basic attack
  (`fireBuffer`, 0.15 s) in `src/rules/defaults.ts`.

**R47. Actions in progress.** A Capability block stops new actions and actions in progress, for the capability it
blocks:

| Status effect | Interrupts |
|---|---|
| Stun | Movement and combat actions |
| Silence | Charging and channelling moves |
| Root | Voluntary movement, including a dash in progress |
| A future "no basic attack" status effect | Basic attacks |

Projectiles already launched, gravity and knockback from outside continue.

### 7.5 The room

**R19. Places.** A Pokémon has one room of 3 places. Any status effect can take any place. The number is data on the
testing panel. The owner (2026-12-21): "can we try seeing how if 3 actually should be the max where there is no
dedicated slots its just the hierarcy".

**R20. Rank and taking a place.** The rank is Major > Damage > Minor. A status effect takes a place with its first
stack. A running Major or Damage status effect keeps its place. A running Minor keeps its place, except under R23.

**R21. Eviction.** When the room is full, a new status effect evicts a building status effect of the same or lower
rank: the lowest rank first, then the least recently fed (R22). The evicted status effect loses its meter. The new one
starts with an empty meter.

**R22. Least recently fed.** The building status effect that received a stack least recently goes first. A status
effect that a teammate keeps feeding stays young. This protects a teammate's stacks from erasure.

**R23. A running Minor as the last resort.** If no building status effect of the same or lower rank is in the room, a
new Major or Damage status effect evicts the oldest running Minor (the one that started running first). Nothing evicts a
running Major or Damage status effect. Reason: heat causes Burn (FIRE.md F3), and unrelated Slow and Confusion must not
grant immunity to Burn.

**R24. Refused.** If nothing can be evicted, the new status effect is refused. The hit shows the "blocked" mark.

**R25. At most two Majors.** Majors hold 2 of the 3 places at most, building or running. With 2 Majors in the room, a
new Major can evict only a building Major, even when a place is free. Reason: one place always stays open to the other
ranks, so locks alone never grant immunity to Burn. A room with 2 running Majors and a running Damage status effect
still refuses a new Burn (R24).
*Changed by D84 (2027-01-01): one Major runs at a time, not two. Open: whether a Major that is building counts, and
whether the body meter takes a place at all (section 7.12).*

The room written as an exclusivity group with an eviction policy: poke-watch.md section 5. The 2 + 2 room it replaced
(owner, round 5): the proposal's section 4.1.

### 7.6 Durations and endings

**R26. The meter is the clock** (S3). Each status effect drains at its own rate. A drain rate of 0 is allowed only for
a persistent status effect that blocks nothing, for example Poison. Every full lock is finite (R18).

**R27. Endings.** A status effect ends when its meter drains, or by a cure, by evolving, by fainting, or by Rest's
cleanse (section 8). Each type design adds its own cures: moves, abilities, items, places in the world.

**R28. No extension of a Major.** S7 stays: a Major's meter cannot be refilled while it runs. Damage and Minor status
effects refresh only under R48.

**R48. Refresh by exposure.** A status effect refreshes while it runs only if continuous exposure applies it, and only
while the host stays exposed. The origin does not matter, the world or a move:

| Applied by | Refreshes while running |
|---|---|
| Mud terrain | Yes |
| Fire in the world | Yes |
| A toxic cloud a Pokémon created | Yes |
| A slowing field a move created | Yes |
| One slowing projectile | No |
| One poisoning attack | No |
| Any Major status effect | No |

When the exposure ends, the status effect drains normally. Who a field affects stays S9.

### 7.7 Sleep

**R29. Waking.** Forced Sleep ends at once when a hit lands (one-off damage from any source, the world included) or
when its meter drains. A tick (periodic damage) never wakes a sleeper. The meter's drain time is Sleep's maximum
duration.

**R30. Healing.** A sleeper's health regenerates at the base healing rate that Sleep and Rest share. Whether forced
Sleep restores other resources is open, for the growth design.

**R31. No cleanse.** Sleep does not clear status effects. Poison followed by Sleep is a planned combination: the Poison
keeps ticking and eats into the healing.

**R32. Shared with Rest.** Sleep and Rest share the dream view (section 7.8), the base healing rate and the dream shop.
Opening the dream shop is optional.

### 7.8 The dream view

**R33. The concept.** When a Pokémon sleeps or rests, the player's view of the world becomes a dreamlike state: a
mostly black world drawn in faint, soft white outlines, a slow heartbeat-like pulse that makes it clearer for a moment,
and brief signs of nearby disturbances (footsteps, a bush moving, impacts). The owner's requirements are in the
proposal's Appendix A, round 6. The concept image:
[docs/research/dream-view-reference.png](research/dream-view-reference.png).

**R34. Not a wallhack.** A disturbance shows only with a valid sensory basis. The view does not give unrestricted
vision.

**R35. Sight.** The dream view is a partial Sight restriction. Sleep and Rest do not take the Sight axis. A Blind can
still apply during Sleep or Rest.

**R36. Bots.** A sleeping or resting bot receives the same sensory information as a human player.

**R37. No technique chosen yet.** Do not commit to a shader, a rendering technique, a pulse interval, a detection
radius or a sensory model before the alternatives are evaluated. The research:
[docs/research/dream-view.md](research/dream-view.md). The sleeper's sensing model would be the game's first sensing
model (docs/VISIBILITY.md F192), and bots read it: it goes through `/grilling` before it is built.

**R38. Blind.** The Blind look round (section 2) settles how Blind and the dream view combine when both run, and
whether they share one system.

### 7.9 The display

This replaces §3.2 (the lanes) and §3.3 (the target strip). §3.1 changes by R41. §3.4 stays.

*Changed by D84 (2027-01-01). The owner, on status meters: "show one only while it fills. Allow only one major status at
a time." An empty meter does not show, and R41 never shows two running Majors. Open: how a running status effect shows,
and whether a meter that is draining again still shows. Until the owner decides, the rules below stand.*

**R39. One plate.** Every Pokémon's status effects show on one plate: its health bar with one row of round badges (the
room's 3 places, sorted by rank; the shield indicators sit before them). The status effects your own kit fills stay
marked as yours.

**R40. Which plates.** Full plates for yourself, your teammates and your focused target. Every other visible enemy gets
a reduced plate: its health bar, and a badge only for a running Major. Plates hide with the body (docs/VISIBILITY.md).
*D71 (2026-12-31):* a plate also says when that Pokémon has run out of stamina ("Exhausted"). It never shows an amount.
The distances are data. Reason: the game has both competitive team fights and crowded co-op encounters.

**R41. The crosshair gauge.** The gauge under the crosshair shows the Majors in the room (2 at most, R25): icon and
cells while building; the lock and its draining time while running. Minor and Damage status effects never show there.
*2026-12-30 (F347): with the centred camera this place meets the head of about half the heroes. ST decides it with the owner.*

**R42. Shield indicators.** Each protected axis shows a compact shield indicator with the axis's icon, apart from the
places. Reason: protection can continue after a Major has left its place.

**R43. Marks.**
- "Next out": the status effect that a new status effect of its own rank would evict (R21, R25). Up to two can carry
  it at once: one for a new Major, one for the other ranks.
- "Open only to a higher rank": a status effect that only a higher-ranked new one can evict (a running Minor, R23).
- "Blocked" at the hit, for a rejected lock (R9) and a refused status effect (R24).
- A shadowed atom (R16) shows dimmed, with its clock running.
- A lock that holds only some of its axes (R8) shows the axes it holds.

**R44. Names.** Status effects need readable text labels as well as icons (owner, 2026-12-20). The badges stay round.

**R44a. The picks** (owner, 2026-12-21, on [docs/tasks/status-display/layouts.html](tasks/status-display/layouts.html)):
"Layout: L2 Over your Pokémon (adaptive)", "Names: T2 Name on arrival", "Room: 3 places by rank (trial)", "Shape: Row".
- *Changed by D68 (2026-12-30):* your own plate no longer stands over your Pokémon. With the centred camera it would meet the crosshair
  for 56 of the 58 heroes. Your status effects stand in a row above the health bar at the bottom centre (docs/COMBAT_HUD.md). L2 and L1
  end as switches. T2, the room, the row and the look (R44b) stand. Teammates' and enemies' plates stay over them.
- *Changed by D71 (2026-12-31):* the health bar and the row above it stand left of your Pokémon, not at the centre.
- With T2, a status effect shows its name for about 2 s when it arrives or triggers, then only its icon.
- L1 (the console plate) stays a switch in the first playtest build.
- The layouts page records these choices from the owner's HUD answer of 2026-12-20: the console keeps a persistent HP
  number in both layouts; the crosshair gauge stays; the badges are round and labelled; empty places show subtly; label
  text is at least 18 px at 1080p.

**R44b. The look** (owner, 2026-12-21, on [docs/tasks/status-display/look.html](tasks/status-display/look.html)):
"Icon art: I2 Solid", "Colours: K4 Status colour on the icon only", "Frames: F1 One frame", "Protected axis: S1
Shield", "Size: Z2 34 px". The analysis and the evidence: [docs/research/status-look.md](research/status-look.md).
- **Icons.** Solid icons: heavy strokes, closed shapes filled, a dark keyline round each icon. The page's drawings are
  placeholders. The build draws original icons in this style (docs/ICONS.md "Rules for adding icons").
- *D73 (2026-12-31):* Poison is three bubbles: its drop was too close to Burn's flame without colour. Every ring has a dark band behind it, so
  it reads on snow. The rest of the look stands.
- **Colour.** Each status has its own colour, on its icon only. The rings, the cells, the lock chip and the marks stay
  neutral: white, grey and the amber of "one away" and "next out". A state never rests on colour alone.
- **Frames.** One round frame for every rank. A badge does not mark its rank. The order of the places (R39) and the
  crosshair gauge (R41, Majors only) tell the rank.
- **The protected axis.** The shield indicator of R42: a shield with the axis's icon and a draining bar under it.
- **Size.** The badge is 34 px across at 1080p, on your plate and on teammates' plates; the page draws the focused
  target's badge at 30 px and a reduced plate's at 20 px. Labels stay at least 18 px (R44a).
  *Changed by D77 (2026-12-31), for your own badges only: 42 px, one every 64 px, built by HC-P (docs/COMBAT_HUD.md section 0).*
- Every colour and size is data on the testing panel (D58 item 18).
- **Differences from the recommendation.** The recommendation was F3 (ring style by rank) and S3 (an open lock). The
  owner picked F1 and S1. The first playtest checks the two risks the recommendation named (section 7.11): players
  tell a building Major from a Damage or Minor status without a rank mark, and players do not read the shield as
  extra health or as the Reflex guard (the `guard` signal also shows a shield, docs/RENDER3D.md "Signals (I2c)").

**R45. The first playtest build.** Build L2 and L1 as switches. Judge them on real game states, especially overlapping
locks, protected axes and shadowed atoms. The moments to judge are the proposal's R45 (14 moments) and the layouts
page.

**What the display reads from the sim** (adds to §3.5), per Pokémon:
- each axis: taken or free, protected or not, and the end of its window;
- each place of the room: the status effect, its rank, building or running, and the time of its last stack;
- "next out" and "open only to a higher rank";
- the rejected and refused events;
- the shadowed atoms;
- the axes each lock holds.

The sim alone decides. The display never picks.

### 7.10 The starter set under D60

What fills each meter is unchanged (section 2, S2).

| Status effect | Group | Its atoms (dimension: selector, operator) | Axes it takes alone | Duration |
|---|---|---|---|---|
| Stun | Major | Capability: all combat actions, Block | Movement, Action | finite |
| Sleep | Major | Capability: all combat actions, Block; Quantity: health, Add (periodic, the base rate); Information: sight, reduced (the dream view); ends on a hit | Movement, Action | finite |
| Silence | Major | Capability: moves, Block | none alone (part of Action) | finite |
| Root | Major | Capability: walk, dash and jump, Block | Movement | finite |
| Blind | Major | Information: sight, Block (the look round is open) | Sight | finite |
| Burn | Damage | Quantity: health, Subtract (periodic); Flow: physical damage dealt, Scale | none | finite; refreshes in its cause (heat overflow, FIRE.md F3; R48) |
| Poison | Damage | Quantity: health, Subtract (periodic) | none | a drain rate of 0 is allowed (persistent) |
| Slow | Minor | Quantity: move speed, Scale | none | finite |
| Confusion | Minor | Control: aim and movement, Randomize (sway and drift) | none | finite |

Freeze (the Ice design) and Paralysis (the Electric design) come with their type designs, by R5 and R6. Rest is
section 8.

*D86 (2027-01-02):* Freeze is designed (docs/elements/ICE.md IC4 to IC6).

| Status effect | Group | Its atoms (dimension: selector, operator) | Axes it takes alone | Duration |
|---|---|---|---|---|
| Freeze | Major | Capability: all combat actions, Block (as Stun); Quantity: damage taken, Scale (the ice takes a share of each hit) | Movement, Action | finite; ends early when its ice is used up or melted |

- Its meter is Frost. A wet body fills faster, and heat removes some. Frost and Freeze use one place in the room.
- It stops no clock, so it is Capability, not Tempo (R6).
- It starts only when its ice fits into the space. If not, the Frost stays and fades as usual.
- Ice Pokémon cannot be frozen.
- Being cold (Chill) is not a status effect. It takes no place, like wetness.
- Rest breaks the ice (section 8).

*D84 (2027-01-01):* Stun's meter becomes the **body meter** (docs/COMBAT_RULES.md section 4).
- Hits that shake the body fill it. A full meter leads to a stun, a hold or a throw.
- It is not an extra meter. The other status effects keep their own meters, and body hits do not fill them.
- A throw is a push (R3), not a status effect. A hold blocks movement, so by R5 it is a Major.

*D82 (2027-01-01):* Paralysis is designed (docs/elements/ELECTRIC.md E5 to E8).

| Status effect | Group | Its atoms (dimension: selector, operator) | Axes it takes alone | Duration |
|---|---|---|---|---|
| Paralysis | Major | Capability: all combat actions, Block (as Stun) | Movement, Action | finite |

- Its meter is static. Only electricity fills it, and a wet body fills faster.
- Electric and Ground Pokémon cannot be paralyzed by electricity. Ground Pokémon gain no static.
- Proposal: static on an Electric body takes no place in the room (R19).

### 7.11 Playtest counts and pass marks

These replace §6's "Fairness of the race" and "Reading the race" (there is no race). §6's other rows stay.

| Question | What to count |
|---|---|
| Agency share (owner) | The share of combat time that players spend without meaningful movement or action options. Report the time with Movement taken, with Action taken, with both, and with either. The owner: "Individual axis chains might appear balanced while their combined effects still remove too much player agency." |
| Chains | Full locks per axis inside a short time. This decides whether diminishing returns is needed (R17). |
| Teammate erasure | How often a teammate's status effect evicts another teammate's building status effect. |
| Near-full evictions | How often a status effect one stack from triggering is evicted. |
| Running Minors lost | How often a Major or Damage status effect evicts a running Minor (R23). |
| Seeing a lock coming | §6's pass mark, now with the room's Majors at the crosshair. |
| Burn refused | How often a full room refuses a Burn from heat (R25: 2 running Majors and a running Damage status effect). *D84: that case is gone, because one Major runs at a time. Keep the count.* |
| Wasted moves | With the "blocked" mark shown, attackers spend fewer moves on rejected or refused status effects than without it. |
| Fading | §6's pass mark: players break contact to shed their meters. |
| Rest | Where and when players rest, how often a resting Pokémon is hit, and how often it faints while resting. |
| Rank without a frame (R44b) | Players say whether a building status on them or on the target can lock them, before it triggers. Count the wrong answers. |
| The shield (R44b) | Players say what the shield indicator means. Count the answers "extra health" and "my guard". |

### 7.12 Open questions

- One Major at a time (D84, docs/COMBAT_RULES.md section 7):
  - ~~whether another Major's meter can fill while one Major runs;~~ *No, for every Major (D86, 2027-01-02; section 7.2);*
  - whether the body meter takes a place in the room. Most hits fill it. If it counted as the one Major while it fills,
    Sleep could rarely build;
  - how a running status effect shows.
- Whether a Block also stops what an attack builds up (D86, 2027-01-02; docs/COMBAT_RULES.md section 7).
- Rest: the input, resources other than health, the minimum duration and the base healing rate (section 8).
- Whether forced Sleep restores resources other than health (the growth design; R30).
- The dream view: the technique, the pulse, the radius and the sensory model (R37). The research lists 20 open
  questions ([docs/research/dream-view.md](research/dream-view.md) §7).
- The Blind look round, and how Blind and the dream view combine (R38).
- How Blind, Sleep and Rest meet the perception system (D83, docs/PERCEPTION.md, parked). Until that is decided, their own
  visibility rules here stand.
- The cures, per type design (R27).
- Diminishing returns, after the first combat playtests (R17).
- What the dream shop offers (the growth design).
- Break (D65, 2026-12-30, docs/COMBAT_RESOURCES.md section 6): which Breaks may start during a full lock (Rest is the
  only exemption today), and a stagger after a broken block, which is a Stun under these rules. D65's direction for
  "resources other than health": Rest does not refill stamina, the full charge or any move.
- The numbers (§5), now with the room's size, the safe window per axis and the late-input buffer.
- The icon size inside a Z2 badge (R44b): the page draws it 17 px tall. XAG 101 asks for at least 18 px at 1080p on PC
  for content inside icons. Ask the owner in the ST brief whether the icon grows to 18 px inside the same 34 px badge.
  *2026-12-31 (D77): answered for your own badges. They are 42 px, and the icon in them is 21 px. Open for the badges of teammates and enemies.*
- Status colours against the team colours (R44b): the page's placeholder colours fall under ΔE 20 from a reserved
  colour for some statuses (look.html, "Reserved colours"). The build picks the final colours with the owner and lints
  them against every team-colour preset, as the signal lint does for the teams.
- Enemy information in human matches (§5): unchanged.

## 8. Rest (D62)

Recorded by `/design` on 2026-12-21 as its own decision, in ADR form, from the D60 grilling (the proposal's section 7;
item 10 from round 12).

**Context.**
- A persistent status effect (R26) needs a sure way out. Nothing in the game cures a status effect today, except
  evolving.
- The earlier Rest ([docs/STATS_GROWTH_TARGET.md](STATS_GROWTH_TARGET.md), "Rest and the dream shop", the direction
  since 2026-12-01): "Resting is sleep: slow heal, dark screen, audio and damage cues stay, about 0.75 s to wake", with
  the dream shop.
- The taxonomy's default (§8.2): a Block wins over a Grant on the same selector, unless the Grant has a higher
  priority. "Allowed despite the block" is written as Allow-only, not as a Grant.

**Decision.**
1. Every Pokémon can always start a Rest, during every Capability block. Rest is a universal emergency cleanse, paid
   for through mandatory vulnerability. Rest has its own action selector, `Capability.Action.Rest`, registered as
   unblockable. The load-time check refuses any status effect that would block Rest, also through a broader selector
   such as `Capability.Action` (the owner: "Validation should cover broader selectors that could indirectly block
   Rest"). Full locks block the combat selectors. No exception to "Block wins over Grant" is needed.
2. **Entry.** Rest removes harmful status effects once, on entry, whatever their removal tier. Helpful status effects
   stay. *D86 (2027-01-02): this ends Freeze too. The ice breaks, and the sleeper lies there without its protection.*
3. **The recovery phase.**
   - Rest sets the healing amount and the duration on entry: the missing resources, restored at the shared base
     healing rate, and never shorter than the minimum duration.
   - The minimum duration applies even at full health.
   - The Pokémon cannot wake.
   - Damage does not end the recovery and does not extend it. Damage lowers the health the Pokémon ends with. Damage
     cannot increase the healing amount set on entry.
   - New status effects can land. They run on their own clocks. Harmful status effects acquired during Rest remain
     after waking.
4. **The dream phase.** After the recovery, the player may wake. The Pokémon can stay asleep or wake. Waking takes
   0.75 s.
5. Movement and combat actions stay blocked through the recovery phase, the dream phase and the wake-up.
6. The dream shop is available throughout. Opening it is optional.
7. A Rest cannot start again while the Pokémon is already resting.
8. Rest's lock counts toward neither competition nor protection (R14).
9. The presentation is the dream view, shared with Sleep (section 7.8).
10. **Control** (owner, 2026-12-21: "Rest and the decision to wake remain under the original controller's exclusive
    control, including during hostile Control takeovers. Existing mandatory recovery and wake-up rules still apply.
    Future takeover mechanics must respect these guarantees.") A takeover never chooses Rest or the wake, and never
    stops the original controller's Rest or wake input. The load-time check refuses a Control atom that breaks this
    (poke-watch.md sections 7 and 9).

**Consequences.**
- A persistent Poison always has a way out.
- A locked player can trade the lock for a vulnerable recovery that ends clean.
- A safe place to rest, and teammates' cover, matter on every hit.
- The decisions the owner named: "Where is a safe place to rest? Can my teammates protect me? Should I spend my Candy
  now? Can I afford to disengage during this fight? Should I wake immediately after recovering?"
- It replaces the earlier Rest's "wake at will" during the recovery. It keeps the earlier Rest's slow heal, its dark
  presentation (now the dream view) and the dream shop.

**Alternatives considered.**
- Wake at any time, with the reset and the cleanse only at the end.
- Two actions, a quick Rest and a deep Rest.
- The recovery always ends at full health; damage lengthens the recovery.
- Rest as a Grant with a priority above every Block, or as an explicit exception to "Block wins over Grant".

**Open.** The input. Resources other than health (stamina). The numbers: the minimum duration and the base healing
rate. What the dream shop offers (the growth design).

## Decision record (D59)

Asked in three rounds on 2026-12-20 through `/design`. Each answer as given (the owner picked the option shown, or
wrote their own), then what it decided.

| # | Question | Answer | Decided |
|---|---|---|---|
| 1 | How does a hit fill a condition's meter? | "No rolls; set stacks (Recommended)" | S2. |
| 2 | Which conditions does this design define now? | "Starter set + type designs (Recommended)" | Section 2; S5 is the test. |
| 3 | While you are under a major, can more hits keep you in it longer? | "Majors can't extend (Recommended)" | S7. |
| 4 | Is "can't move but can still attack" (root, slow) major? | "Minor (Recommended)" | S5. |
| 5 | What happens to build-up when you get away? | "Fade after a pause (Recommended)" | S4. |
| 6 | After a major ends, can the attacker start again straight away? | "Short safe window (Recommended)" | S8. |
| 7 | How do you see build-up on screen? | "Mockups first (Recommended)" | Then answer 13. |
| 8 | Can your own team fill your meters? | "World yes, moves no (Recommended)" | S9. |
| 9 | Does damage wake a sleeping Pokémon? | "Damage wakes it (Recommended)" | Section 2, Sleep. |
| 10 | What does Blind look like for the blinded player? | The owner's concept (section 2, verbatim) | Blind is major; its look is designed later. |
| 11 | What does Silence stop? | "Moves, not basic attack (Recommended)" | Section 2, Silence. |
| 12 | Is Confusion major or minor? | "Minor (Recommended)" | Section 2, Confusion. |
| 13 | The display: another AI's proposal, and the independent review of it | "ill ggo with your recomendations" | Section 3: the review's §7. The look is still picked through mockups. |

**Changes to M8 (ELEMENTS.md):**
- M8 says input of the same kind refills a meter (the refresh). For a major condition this no longer holds (S7).
- M8 has two groups. This design has three; damage conditions are their own group (S5).
- M8 has no fading and no safe window. This design adds both (S4, S8).
- The "refresh limit" and "immunity after a condition" that M8 left open are answered by S7 and S8.

## Decision record (D60 and D62)

Asked in twelve rounds of `/grilling` on 2026-12-20 and 2026-12-21, then recorded by `/design` on 2026-12-21 (the
owner: "Record this rule and proceed with finalizing D60"). The questions, the recommendations, the answers and the
rules they became: the decision record of [docs/research/status-d60.md](research/status-d60.md). The owner's answers
verbatim: its Appendix A.

**What D60 changes in D59:**
- S5 (the groups): replaced by R5. Root becomes Major.
- S6 (the race and grace): replaced by R7 to R14 and the room (R19 to R25).
- S7: kept (R28). Refresh by exposure (R48).
- S8: per axis (R15 to R18).
- Section 2: Root is Major; Sleep heals and does not wake on ticks; Poison may persist.
- Section 3: the lanes and the target strip are replaced by one plate (R39 to R45); the gauge shows the room's Majors.
- Section 5: two open questions answered. Section 6: the race rows replaced.

**Changes to M8 (ELEMENTS.md):**
- M8's "Exclusivity and grace" (refined by S6) is replaced: only full locks compete, per axis (R7 to R14).
- M8 has two groups; D60 keeps three, derived from the atoms (R5).
- M8's cleanse gains Rest (D62) and the endings of R27.
