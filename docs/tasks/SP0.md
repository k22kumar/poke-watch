# SP0: the first fight

- **Type:** technical investigation. The branch is `spike/sp0-first-fight`. It never merges. The record goes to `main` as a doc.
- **Written:** 2027-01-01, main df6a4b1.
- **Assumes:** D84, D85, D65, D20, D22; docs/COMBAT_RULES.md; the `docs/DESIGN.md` rows "Combat rules" and "Sparring partner".
- **Model:** Opus 5.6 at effort high.

## Goal

The owner fights one Pokémon that fights back with its own moves, in one session. The fight shows which rules are worth building, before anything is built to keep.

This is a throwaway. Take every shortcut that still gives an honest first impression.

## Scope

1. **A page on the spike branch.** The owner fights one Pokémon of their choice on flat ground. The training range stays as it is.
2. **The opponent uses its own three moves.** Start from `docs/research/prototypes/opponent.mjs`: a second `Player` with its own pools, added as one `Mod`. Take the
   turn order from `opponent-turn-order.mjs` (`ORDER=sim`): both move, then both attack, then both take the damage.
3. **The opponent uses all five actions:** Strike, Shot, Dodge, Block, Grab. It chooses by the distance and with some chance, it comes closer, keeps its distance, and misses like a
   person.
4. **What the owner sees:** the opponent's body, its health, its warnings, its shots and its areas, and when it blocks and grabs. The renderer reads one side's pools only
   (`src/render/renderer.ts`, the loops over `ctx.projectiles` and `ctx.zones`). Drawing the second side is the unproven part, so do it first.
5. **The rules of docs/COMBAT_RULES.md, as far as the settings below need them,** for both sides:
   - A Block stops attacks from the front only.
   - A Grab is a close attack with a warning of its own. It goes through a Block. A Dodge avoids it. A Strike that lands first stops it.
   - One placeholder picture shows a Grab on every body. How a Pokémon without arms grabs stays open.
6. **The settings** below on a small panel, each changed while the owner plays.
7. **One key starts the same fight again.** One control picks the opponent.
8. **A count on the page:** how often each side used each of the five actions, and the share of each that won.

## What a "won exchange" is here

docs/COMBAT_RULES.md section 6 asks this brief to say it. **Here it is damage.** One won exchange is the damage of one hit of the attacker's main attack.

| What happens | Damage |
|---|---|
| An attack hits an opponent that does not block | its own damage |
| An attack hits the front of a Block | 0 |
| An attack hits a Block from outside its front, after a dodge past it | 0.5 of its damage |
| A Grab lands | 1.25 times the damage of the grabber's main attack, and a short push |

The body meter is not part of this fight. A Grab therefore gives no stun, hold or throw. The record says so, because that is where its real value may come from.

## Settings

Every number is a starting value of this trial. None is a decision of the owner.

| Setting | Start | Steps | Source |
|---|---|---|---|
| Grab | on | on, off | COMBAT_RULES 6 |
| The better angle from dodging past a Block | 0.5 of a won exchange | free | COMBAT_RULES 6 |
| A won Grab | 1.25 times any other won exchange | free | COMBAT_RULES 6 |
| Shots cannot use the last dodge's worth of stamina | off | on, off | COMBAT_RULES 6; play both |
| The price of a shot | the task picks it, above zero. It is the same in both positions of the line above | free | COMBAT_RULES 6: no value yet |
| Warning before an attack | 0.3 s | today (0.06 to 0.14 s), 0.3 s, 0.5 s | COMBAT_RULES 6: no value yet; the steps are the strategy report's |
| One committed attack at a time | on | on, off | COMBAT_RULES 6 |
| How wide the front of a Block is | 120° | free | the task's placeholder; COMBAT_RULES 2 leaves it open |
| Stamina: at full, a dodge, starting a Block, holding it, refill | 12, 4, 4, 2 a second, 0.4 a second | free | docs/tasks/STM.md |

- Change one setting at a time. The page shows which settings differ from the start.
- **Not settings:** one strength of damage, chosen by the task so that a duel lasts long enough to read; and the 0.55 s without damage after a hit, the same for both sides. Write both values
  into the record. The owner decides them in SP (D85 item 4).

## Out of scope

Score, sound, tests, water, falls, teams, a match screen, the real status system, final pictures, a place in the menu. Any merge.

## Data

None on `main`. On the branch, the values stand together in one table in one file, so that SP can copy the ones that worked.

## Records to read

- docs/COMBAT_RULES.md (all), docs/research/combat-context.md (the paper model).
- docs/research/prototypes/README.md, then `opponent.mjs`.
- docs/research/strategy-report.md section 3 (SP) and section 8.
- docs/COMBAT_RESOURCES.md section 4; docs/tasks/STM.md scope 1.

## Open questions

- **Decide now:** none. The owner's go is D85.
- **Can wait:** the button for Grab. Use any free key and say which one.
- **Needs play:** the lines below.

## What to look for

- Do you see attacks coming?
- Does Grab make you stop blocking?
- Does getting close feel earned?

Compare the counts with the target of the owner's document: each action in 10 to 30 % of exchanges.

## Done when

1. The page runs, and one headless check shows both sides moving, attacking and losing health.
2. The owner has fought for about twenty minutes. The report gives the exact command that opens the page.
3. `docs/spikes/SP0-first-fight.md` is on `main`. It holds the owner's first impression in the owner's words, the counts, the values that were used, and **the list of what broke**: every place in the
   game that assumes one player or one side.

## Gate profile

None on the spike branch. The record on `main` is docs only.

## Stop conditions

- The second side's shots and areas cannot be drawn without rebuilding the renderer. Then show them as plain shapes and say so.
- The fight needs a change in the rules of today's range. Keep it on the branch.
- The work grows past one session before the owner can play. Cut in this order: the count, the choice of the opponent, the stamina setting. Never cut the warnings or Grab.

F- and D-numbers: take the next free ones across `main` and the branches in flight.

Set the row to its end state on `main` with the record.
