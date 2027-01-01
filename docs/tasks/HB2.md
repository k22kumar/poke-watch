# HB2: Moving hit bodies for five Pokémon, and a crosshair that tells the truth

- **Type:** gameplay experiment. Stage 1 (the crosshair) is a correction that the owner ordered: it has no flag. Stage 2 (the moving
  bodies) is behind a flag that is off by default.
- **Written:** 2027-01-01, `main` 40b8a75, by task HB-V, on the owner's words of that day (D80, D81).
- **Assumes:** D80, D81; D66 items 2 to 4 (item 1 as D81 amends it); D70 items 2 to 5; D74 items 1 and 3; D26; D61 item 2; D72; D22; D8.
- **Replaces** docs/tasks/HB.md (stale, on hold). Read that file only for its steps 4 and 5: who reads a hit shape, and what breaks silently.

## Goal

What looks like a hit hits, and the crosshair says so before the shot. Both follow from one shared set of rules, so a new move, Pokémon or
3D model gets the right behaviour without a fix of its own.

The owner (2027-01-01):

> I want the reticle to indicate whether the selected attack could hit a visible enemy along its actual resolved trajectory, assuming the enemy
> remains in its current position. Include valid grazing hits and hits on appendages.
>
> Use the same damage hit shapes, attack geometry, attack origin, trajectory, range, penetration and obstruction rules for the attack and its
> prediction.
>
> Keep reticle feedback separate from target acquisition requirements for moves that need an explicit target. Do not introduce aim magnetism
> or reveal hidden enemies.
>
> The goal is correctness by architecture, so future moves and Pokémon inherit the correct behaviour without requiring individual fixes.

And: "Do not enlarge the Pokémon's hitboxes merely to make the reticle turn red more often. Evaluate hit-shape accuracy, projectile forgiveness
and reticle feedback as separate systems."

## Measured (2027-01-01, before the task)

Real attacks fired with the game's own camera from Squirtle, in a fine grid over each enemy and the air around it. The scripts were throwaway: stage 1
writes them as a test and a diagnostic.

| Water Gun at 10 m | Aimed at the picture: it hits | Of these hits, the crosshair stayed white | Aimed beside the picture, and it hits: white |
|---|---|---|---|
| Corviknight | 67 % | 43 % | 54 % |
| Avalugg | 89 % | 33 % | 95 % |
| Venusaur | 93 % | 38 % | 100 % |
| Charmander | 100 % | 6 % | 90 % |
| Eelektrik | 100 % | 0 % | 76 % |

- **Every kind of attack has the fault.** On Venusaur, 32 to 38 % of the hits on the picture were white for all 13 kinds.
- **Red never lied:** 0 red aims missed, in every run.
- **Two separate faults.** White hits are the crosshair's. Misses on the picture (a third of Corviknight's) are the hit body's.
- **The cause.** `checkAttack` (`src/sim/attackcheck.ts`) asks "does the attack reach the enemy that the crosshair's centre line is on?"
  (`A.hitKind`, `A.hitId`), not "does the attack hit a visible enemy?". With the line beside the body there is no such enemy. The path then meets the
  enemy, writes `WHY.enemy`, and the state stays `plain`. So the prediction already knows, and drops it.
- **The fix holds.** For single straight shots, "the path meets a visible enemy" agreed with the real shot in 4,578 of 4,578 cases.
- **A trap.** `fire()` in `src/sim/moves.ts` lets a move that needs a target (`smite`) go only when the state is `target`. Changing the state alone
  would change that move.

## Scope

### Stage 1: one outcome, read by the attack and by the crosshair

1. **One trace per kind of attack.** For each kind there is one function that gives, in order, what the attack meets: from its origin, along its real
   trajectory, with its size, range, penetration and obstruction. The attack spends the result. The prediction only reads it. Where an attack
   resolves in steps (`homing`, `boomerang`, `chain`'s jumps, `dash`), both use the same step function. No second copy of a collision rule stays.
2. **The state comes from the outcome**, never from the centre line:
   - `target`: the attack would hit at least one enemy that counts (`enemyCounts`), where it stands now. A graze counts.
   - `blocked`, `far`: as today, when it would hit no such enemy.
   - `plain`: everything else.
   An attack with a random spread is `target` when one of its possible shots hits.
3. **Two fields for two questions.** The outcome (`state`, and which enemies it would hit) is for the crosshair. The acquired target (the enemy under the
   centre line that the move reaches) is for a move that needs one, and for the aim distance. `needs.target` reads the second. No move's
   firing changes.
4. **Hidden enemies change nothing.** One that does not count is left out of the prediction; the attack still meets it.
5. **No magnetism:** the launch, the aim point and every replay stay as they are.
6. A test walks the table of kinds (`rules.aim.archetypes`), so a new kind without a trace fails.

### Stage 2: moving bodies for five Pokémon, behind the flag

Corviknight, Eelektrik, Azurill, Chandelure, Charmeleon; the design is docs/research/hit-shape-architecture.md.

1. **One function gives a Pokémon's hit body** for a pose and an attack's direction. Every trace of stage 1, `enemyCounts` and the aim distance
   read it. With the flag off, and for every other Pokémon, it gives today's cylinder.
2. **The pose belongs to the simulation:** the action and its clock. The renderer and the hit body read the same picture number. A pose never
   reads the renderer's clock or the camera.
3. **The fit,** as a script: two to four pieces of constant size; each picture fitted together with its neighbours; a piece keeps its body part;
   flames by their colours. It prints the marks below. Start from `scripts/lib/hurtfit.ts` on `feat/hb-hurtboxes`.
4. Areas without a direction use the steady body. Walking, pushing, walls, touch and ground hazards keep the movement body.
5. `facing` and the walk clock join the replay hash in a commit of their own.
6. The testing panel: the flag, and a view that draws the pieces.

## Out of scope

- Water Gun's width and every other attack's size (F375). The look of the crosshair (TW7). Attack poses. The other 235 Pokémon.
- A bigger hit body to make the crosshair red more often.

## Data (docs/DATA.md)

| Value | Home |
|---|---|
| The pieces per Pokémon and picture | generated, `src/content/`, never edited by hand |
| The walk rate and the pictures' lengths | the same generated table; the renderer reads it too |
| The drawing's tilt (0.42) and the art's eight sides | one row for the sprite art: a 3D model has its own row |
| Which Pokémon have a moving body; the flag | `src/rules/` |
| The fit's marks | the script: a generator's working |

No system names a species, and no kind of attack gets a rule of its own unless its play needs it.

## Tests

The prediction against the real attack, in one table test: every aimed kind; body centres, edges, appendages, gaps, grazes, cover, corners,
nearer enemies, hidden enemies, a moving enemy (judged where it stands at the press, against a shot at a still copy), three widths of shot, both
settings of the flag.

These change, because D81 changes the rule. List any other in the report before you change it.
- `tests/attackaim.test.ts` "nearer enemies: one in view that takes the hit first leaves the crosshair plain": the state becomes `target`, and the
  name follows. `hitId` and who is hurt stay.
- `tests/attackaim.test.ts` `agree`: it also covers aims beside the enemy, where it returns early today.

## Marks

- Every aim of the table test: the crosshair is `target` exactly when the attack hits an enemy that counts.
- Stage 1: every replay "as recorded". Stage 2 with the flag off: the same, except for the commit of step 5.
- The five with the flag on: at most 12 % of the body outside, 18 % empty, 25 % outside on the worst picture and side; no piece with less than 40 % of
  the body behind it in any picture; a piece moves no farther between pictures than its body part does. Or a listed reason, with the picture.
- Two attackers in any order, and a second run, give the same hits.
- `perf-sim-mesh-50` passes. Report p95 and p99 against the branch point.

## Hypothesis, variants, flag

- **Hypothesis** (the owner): "Substantial body parts should be hittable where they appear during the animation, rather than where they usually are."
- **Variants:** today's body; the moving body. Flag: a rule with a row in the testing panel and a link parameter, off by default.
- **What to look for:** does a shot at a wing, a tail or a side do what it looks like? Does the crosshair flicker at a beating wing? Is anything too
  hard or too easy to hit?
- **Decide by:** two play sessions or 14 days. The owner's check is part B of docs/tasks/HB-V.md.

## Records to read

docs/playtests/2027-01-01-hit-shapes.md; docs/research/hit-shape-architecture.md; docs/THIRD_PERSON.md "Aiming and attacks"; docs/SIZING.md "Who
reads what"; docs/COLLISION.md; docs/DATA.md; ROADMAP D66, D70, D74, D80, D81, F354 to F357, F375.

## Open questions

- **Decide now:** none.
- **Needs play:** whether red beside a Pokémon, where only the edge of a wide shot touches it, feels right.

## Gate profile

`movement,render`.

## Stop conditions

- A replay moves in stage 1, or in stage 2 with the flag off, apart from step 5.
- The attack and the prediction cannot share a trace for a kind: report it, do not copy the rule.
- More than four pieces are needed, or a rule needs a species or a move named in code.
- `perf-sim-mesh-50` fails.

Lane: sim. Not beside another sim task. Take the next free F- and D-numbers across `main` and the branches in flight. Set the row to its end state
(ready to play) on the branch.
