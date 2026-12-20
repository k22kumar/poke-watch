# Status conditions

Status: **hypothesis** (D59, 2026-12-20, `/design`). Nothing in this file is built. It is the status design of row SC.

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

### S3. Trigger, and the meter is the clock

- The condition triggers when its meter is full.
- It lasts while its meter drains to 0.

### S4. Fading

- Build-up holds for a pause after the last stack it received, then drains away.
- The pause and the drain rate are data.
- A player who breaks contact sheds build-up. An attacker must keep the pressure on.
- Precedent: Deadlock's build-up holds 2 s, then decays at 20 % a second (deadlock.wiki, "Build-Up").

### S5. Three groups

| Group | The test | Rules that apply |
|---|---|---|
| **Major** | It takes away acting or seeing: you cannot move and act, cannot use moves, or cannot see. | S6, S7, S8 |
| **Damage** | It deals damage over time and takes away no agency. | Runs alongside a major. Grants no protection. |
| **Minor** | It changes rules, but you can still act. | Sits alongside anything. Grants no protection. |

### S6. The race, and grace

- The first major condition to trigger wins.
- When it triggers, the build-up on every other meter clears: major and damage meters alike.
- While it runs:
  - no meter fills;
  - no new condition applies.
- A damage condition that is already active continues, for example Burn (FIRE.md F3).
- A damage condition grants no protection. Reason: a self-inflicted Burn must not shield against crowd control (D58).

### S7. No extension of a major

- A major condition's meter cannot be refilled while it runs. It drains once.
- A damage condition refills while you stay in its cause. You escape it by leaving the cause.

### S8. The safe window

- After a major condition ends, your meters do not fill for a short time. The time is data, for example 2 s.
- The display shows it on yourself and on you as a target (section 3).
- It replaces today's hidden anti-lock rule (`rules.reactions.cc`, `ccApply` in `src/sim/coats.ts`).

### S9. Teammates

- A teammate's move never adds stacks to you.
- The world adds stacks to everyone, whoever caused it: burning grass a teammate lit, a cloud, heat.
- This matches VISION.md §5.3: "Forces affect everyone. Direct damage affects enemies. Environmental hazards affect
  everyone."

### S10. Removal

A cleanse or a counter empties a meter and ends its condition (M8). Burn also ends at the Cold band (FIRE.md F3).

## 2. The starter set

Type designs add their own conditions by the test of S5. Freeze belongs to the Ice design, Paralysis to the Electric
design.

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
- Sleep breaks on damage.
- Burn can run beside a major condition (D58 item 14).
- No condition comes from a random chance.

## 3. The display (direction)

The design of the review's §7. The look is the owner's to pick through mockups: icon art, colours, frames, the shield
shape and sizes. Every size below is a starting value for the playtests.

### 3.1 The control gauge under the crosshair (yourself)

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
  input.
- **Search and filters** are in the range, on the pause screen and in the faint recap.
- **The faint recap** lists the conditions that were on you when you fainted, and who added them (ELEMENTS.md M11).

### 3.5 What the display reads from the sim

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
- The player's paralysis (`paraT`) waits for the Electric design. The coat parts wait for the Water, Ice and Electric
  designs (ELEMENTS.md).

## 5. Open questions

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

| Question | Passes when |
|---|---|
| Fairness of the race | Players do not feel a stun followed by Burn as unfair. Attackers cannot sequence conditions to exploit the grace (M8). |
| Seeing a lock coming | Players foresee most losses of control from the crosshair gauge without looking away. The share is set before the playtest. |
| Reading the race | Players say which major will land, from the leader gauge, at least as accurately as from four separate entries. |
| Wasted moves | With the shield shown on a protected target, attackers spend fewer moves on it than without the shield. |
| Fading | Players break contact to shed build-up, and can say why their build-up went. |
| Burn rate | FIRE.md §5. |

The review's §8 lists the playtests in order.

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
