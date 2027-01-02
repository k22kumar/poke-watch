# HB2: Moving hit bodies for five Pokémon, and a crosshair that tells the truth

- **Type:** gameplay experiment. Stage 1 (the crosshair) is a correction that the owner ordered: it has no flag. Stage 2 (the fixed
  and the moving bodies) is behind a setting that is today's body by default.
- **Written:** 2027-01-01, `main` 40b8a75, by task HB-V, on the owner's words of that day (D80, D81).
- **Amended:** 2027-01-01, on the owner's answer after HB's fixed shapes and the moving ones were compared ("Fixed against moving" below).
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

## Fixed against moving (measured 2027-01-01)

The owner (2027-01-01), on the comparison below:

> Keep the five-Pokémon trial. Add the safety checks and use fixed hitboxes where they work just as well. Record HB's stricter scores, but wait
> until we've playtested both versions before making those scores mandatory. I want to see whether moving hitboxes reduce both shots that miss a
> visible body part and shots that hit empty air.

24 Pokémon, every standing and walking picture, eight sides. Throwaway scripts, draft fits. "Best fixed" is the control: one still shape fitted to
all the pictures together, with the drawing's tilt.

| | HB's fixed shapes (c9e18cf) | Best fixed | Moving |
|---|---|---|---|
| Body outside the shape, median | 13.8 % | 12.9 % | 8.8 % |
| Empty space inside, median | 20.0 % | 17.3 % | 12.4 % |
| Outside on the worst picture and side, median | 29.9 % | 32.0 % | 20.2 % |
| Meet the three basic marks (12, 18 and 25 %) | 5 of 24 | 6 of 24 | 15 of 24 |
| Meet HB's stricter scores too | 1 of 24 | not measured | 11 of 24 |

- **The gain comes from the movement.** The moving shape has the larger overlap on all 24. The best fixed shape is hardly better than HB's.
- **Four Pokémon do not need it.** A fixed shape meets the basic marks for Venusaur, Avalugg, Golem and Marill, and movement adds less than 0.03 of
  overlap (overlap ÷ union). Dugtrio gains as little, but its fixed shape misses a mark. The trial's five gain 0.05 to 0.14.
- **HB's own report (9 % outside, 11 % empty) used another yardstick:** one typical picture for each side, not every picture. Do not compare it with
  this table. On that yardstick 18 of the 24 meet the basic marks.
- These are fits to pictures. No shot was fired at either kind of shape, and nobody has played them.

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

### Stage 2: fixed and moving bodies for five Pokémon, behind a setting

Corviknight, Eelektrik, Azurill, Chandelure, Charmeleon; the design is docs/research/hit-shape-architecture.md.

1. **One function gives a Pokémon's hit body** for a pose and an attack's direction. Every trace of stage 1, `enemyCounts` and the aim distance
   read it. The setting picks what it gives for the five: today's cylinder (the default), the fixed shape, or the moving one. Every other Pokémon keeps
   today's cylinder.
   - The fixed shape is HB's row for the five, copied from `feat/hb-hurtboxes` as it is (`src/content/hurtboxes.ts`, `HURT_FIXES`). It is there for the
     comparison only: do no more work on it (D80).
2. **The pose belongs to the simulation:** the action and its clock. The renderer and the hit body read the same picture number. A pose never
   reads the renderer's clock or the camera.
3. **The fit,** as a script: two to four pieces of constant size; each picture fitted together with its neighbours; a piece keeps its body part;
   flames by their colours. It prints the marks and the scores below. Start from `scripts/lib/hurtfit.ts` on `feat/hb-hurtboxes`. Keep that branch until
   HB2 has merged.
   - **Fixed where it works just as well.** For each Pokémon the script fits a fixed and a moving body, and writes the fixed one when it meets the basic
     marks and the moving one adds less than 0.03 of overlap. A fixed body is a moving one with the same place in every picture, so the game has no second
     path. By the table above all five of the trial move. Print the choice and its numbers for each of them.
4. Areas without a direction use the steady body. Walking, pushing, walls, touch and ground hazards keep the movement body.
5. `facing` and the walk clock join the replay hash in a commit of their own.
6. The testing panel: the setting (today, fixed, moving), and a view that draws the pieces.
7. **The safety checks,** from HB's `tests/hurtboxes.test.ts`:
   - The generated table names the art it was made from. A test fails when the art changes, until the script runs again.
   - A correction by hand lives in its own table, replaces a whole row, and says why. The generated table is never edited.
   - A Pokémon that misses a basic mark has a written reason. The test also fails when a reason is left over for one that meets the marks.
   - A piece cannot leave the reach of the picture, and the search cannot gain by moving it there.
   - The script gives the same table on every run.
8. **The measurement of the owner's question,** as a script: the same real shots against the five with each of the three settings. Use a fine grid of aims
   over the picture and the air around it, all eight sides, walking and standing, a thin and a wide shot. Judge each shot against the picture at the tick it
   arrives, flames and thin details taken out. Print for each Pokémon and setting:
   - **Missed body:** the middle of the shot meets the visible body, and the shot does not hit.
   - **Hit empty air:** the shot hits, and no part of its width touches the visible body. So the width of a shot is not counted as a fault of the shape (F375).

## Out of scope

- Water Gun's width and every other attack's size (F375). The look of the crosshair (TW7). Attack poses. The other 235 Pokémon.
- A bigger hit body to make the crosshair red more often.

## Data (docs/DATA.md)

| Value | Home |
|---|---|
| The pieces per Pokémon and picture | generated, `src/content/`, never edited by hand |
| The walk rate and the pictures' lengths | the same generated table; the renderer reads it too |
| The drawing's tilt (0.42) and the art's eight sides | one row for the sprite art: a 3D model has its own row |
| Which Pokémon are in the trial; the setting; the corrections by hand with their reasons | `src/rules/` |
| The fit's marks, the stricter scores, and the 0.03 that decides fixed or moving | the script: a generator's working |

No system names a species, and no kind of attack gets a rule of its own unless its play needs it.

## Tests

The prediction against the real attack, in one table test: every aimed kind; body centres, edges, appendages, gaps, grazes, cover, corners,
nearer enemies, hidden enemies, a moving enemy (judged where it stands at the press, against a shot at a still copy), three widths of shot, all
three settings of stage 2.

These change, because D81 changes the rule. List any other in the report before you change it.
- `tests/attackaim.test.ts` "nearer enemies: one in view that takes the hit first leaves the crosshair plain": the state becomes `target`, and the
  name follows. `hitId` and who is hurt stay.
- `tests/attackaim.test.ts` `agree`: it also covers aims beside the enemy, where it returns early today.

## Marks

- Every aim of the table test: the crosshair is `target` exactly when the attack hits an enemy that counts.
- Stage 1: every replay "as recorded". Stage 2 on today's setting: the same, except for the commit of step 5.
- The five on the moving setting: at most 12 % of the body outside, 18 % empty, 25 % outside on the worst picture and side; no piece with less than 40 % of
  the body behind it in any picture; a piece moves no farther between pictures than its body part does. Or a listed reason, with the picture.
- Two attackers in any order, and a second run, give the same hits.
- The safety checks pass.
- `perf-sim-mesh-50` passes. Report p95 and p99 against the branch point.

### HB's stricter scores: recorded, not required

Print them for the fixed and the moving shape of each of the five, and put them in the report. They fail no test and no gate. The owner decides after
playing both versions whether they become marks.

| Score | HB's limit |
|---|---|
| The largest lump of body left outside in any picture (radius, as a share of the drawn core): a head, a limb | 0.10 |
| The body that a 0.4 m shot misses, in the worst picture | 1 % |
| The least share of any one piece with the body behind it, in any picture | 60 % |

## Hypothesis, variants, flag

- **Hypothesis** (the owner): "Substantial body parts should be hittable where they appear during the animation, rather than where they usually are."
- **The owner's question:** do moving shapes reduce **both** the shots that miss a visible body part and the shots that hit empty air? Answer it from
  the measurement of stage 2 step 8 and from play. The comparison that counts is moving against fixed. If only one of the two falls, say so: it is a
  trade, and the owner judges it.
- **Variants:** today's body; the fixed shape; the moving shape. Flag: a rule with a row in the testing panel and a link parameter; the default is today's
  body.
- **The owner's comparison** (docs/tasks/HB-V.md part B, tests B1 and B2): the two private pages are the fixed and the moving shape, called 1 and 2, and
  the owner is not told which is which until both tests are answered. This replaces part B's "old" and "new". Keep the numbers of step 8 back until then too.
- **What to look for:** does a shot at a wing, a tail or a side do what it looks like? Does the crosshair flicker at a beating wing? Is anything too
  hard or too easy to hit?
- **Decide by:** two play sessions or 14 days. The owner's check is part B of docs/tasks/HB-V.md.

## Records to read

docs/playtests/2027-01-01-hit-shapes.md; docs/research/hit-shape-architecture.md; docs/THIRD_PERSON.md "Aiming and attacks"; docs/SIZING.md "Who
reads what"; docs/COLLISION.md; docs/DATA.md; ROADMAP D66, D70, D74, D80, D81, F354 to F357, F375.

## Open questions

- **Decide now:** none.
- **Needs play:** which of the five, if any, play as well with a fixed shape; whether HB's stricter scores become marks; whether
  red beside a Pokémon, where only the edge of a wide shot touches it, feels right.

## Gate profile

`movement,render`.

## Stop conditions

- A replay moves in stage 1, or in stage 2 on today's setting, apart from step 5.
- The attack and the prediction cannot share a trace for a kind: report it, do not copy the rule.
- More than four pieces are needed, or a rule needs a species or a move named in code.
- `perf-sim-mesh-50` fails.

Lane: sim. Not beside another sim task. Take the next free F- and D-numbers across `main` and the branches in flight. Set the row to its end state
(ready to play) on the branch.

## Record (2027-01-01)

Branch `feat/hb2-moving-hit-bodies`. Ready to play. The rules: docs/THIRD_PERSON.md "Aiming and attacks" (the crosshair), docs/SIZING.md "The hit
body" (the bodies), docs/PIPELINE.md "The hit bodies" (the fit).

### What was built

- **Stage 1, no flag.** `src/sim/attacktrace.ts` holds what each kind of attack meets, once. The attack spends it, the crosshair reads it. `target` means
  that the attack would hit an enemy you can see, grazes included. `needs.target` and the aim distance read `acquired`.
- **Stage 2, off by default.** `src/sim/hitbody.ts` gives every attack a Pokémon's hit body. `rules.hitBody.shape`: today, fixed, moving.
- **To play it:** the testing panel, Picture, "Hit bodies"; or `?hits=today|fixed|moving&hitview=1`. `?hits=1` and `?hits=2` are the two pages of HB-V
  part B. `src/rules/hittrial.ts` holds which is which. The pages have no row that tells.

### The fit: each picture on its own, in %

`npx tsx scripts/hitfit.ts` (the bodies in the game) and `--fit` (the choice between still and moving). Marks: outside 12, empty 18, worst 25, least
backing 40. HB's stricter scores, recorded and not required: lump 10, shot 1, least backing 60.

| | Body | Pieces | Outside | Empty | Worst picture and side | Least backing | Largest lump | 0.4 m shot misses |
|---|---|---|---|---|---|---|---|---|
| Corviknight | moving | 3 | 9.8 | 13.2 | 18.7 | 84.5 | 9.7 | 1.5 |
| | fixed (HB) | 2 | 23.0 | 20.5 | 41.7 | 73.5 | 18.8 | 16.6 |
| Eelektrik | moving | 4 | **12.9** | **23.2** | 22.7 | 60.6 | 14.0 | 0.5 |
| | fixed (HB) | 4 | 32.3 | 27.6 | 55.4 | 65.1 | 18.0 | 5.9 |
| Azurill | moving | 3 | 10.0 | 16.4 | 24.4 | 70.8 | 11.6 | 0.0 |
| | fixed (HB) | 2 | 9.4 | 40.3 | 27.4 | 25.7 | 11.6 | 0.0 |
| Chandelure | moving | 4 | 11.1 | **24.8** | 19.4 | 73.5 | 6.4 | 0.0 |
| | fixed (HB) | 4 | 16.9 | 39.0 | 24.5 | 40.8 | 6.4 | 0.1 |
| Charmeleon | moving | 3 | 8.4 | 11.7 | 17.6 | 79.6 | 8.7 | 0.2 |
| | fixed (HB) | 1 | 18.3 | 29.2 | 43.8 | 65.3 | 19.9 | 9.3 |

- **Still or moving, the script's choice:** moving for all five. The best still body misses the marks for each, and moving adds 0.154 (Corviknight),
  0.100 (Eelektrik), 0.145 (Azurill), 0.073 (Chandelure) and 0.145 (Charmeleon) of overlap ÷ union.
- **The two that miss a mark (bold),** with the reason (`REASONS`, `scripts/lib/hitfit.ts`):
  - Eelektrik: the sides of its stretched pictures disagree (walk 2 to 5, idle 2). From the front its raised tail is drawn higher than any other side
    shows it. No one body is both.
  - Chandelure: between its body and the cups of its arms there is open air once the flames are out, in every picture from the front or the back.
- No piece moves farther than its body part in any picture.

### The owner's question

`npx tsx scripts/hitshots.ts` fires the same real shots at the five in each setting and prints **missed body** and **hit empty air**. **Its numbers are held
back here on purpose:** the owner plays pages 1 and 2 first (HB-V part B, B1 and B2). Whoever runs part B runs the script afterwards (about a minute).

### Checks

- The crosshair against the attack: every aimed kind, 16 scenes, 14 aims on each enemy, three widths, three settings. 45,360 aims at the five: none wrong.
  To run them again: `npx tsx scripts/aimtruth.ts charmander all <0.5 | 1 | 2> <today | fixed | moving>`, nine runs of 5,040 aims, under a minute in parallel.
  The suite runs a part: at the plain stand-ins a fifth of the aims (`tests/attacktrace.test.ts`), at the five a fifth of the aims at one of the three
  widths, so a fifteenth (`tests/hitbodyaims.test.ts`).
- The share of an attack that is blocked (`ctx.aim.share`; TW7 will draw it). The review found that a clear volley said 0.4 to 0.8 blocked: a later shot at an
  enemy that an earlier one had met counted as a stop. A volley's search for a stray that hits counted too, up to 23 stops for 5 paths. Both are fixed, with a
  test. Who is hit and when an attack fires did not change.
  The crosshair can change: a volley that hits nobody and has under half of its five paths stopped now shows the
  plain ring, where the extra search stops could make it show blocked. That is the documented rule, and the rule on `main`.
- Every replay as recorded through stage 1 and stage 2. Then facing and the walk clock joined the hash in a commit of their own, and all seven were recorded
  again for that reason alone.
- Speed (`perf-sim-mesh-50`, min of 3, both on the same machine within minutes): branch point p50 0.28, p95 0.40, p99 0.46 ms; now p50 0.305, p95 1.004, p99
  1.862 ms. Limits 2 and 3 ms. The growth is one thing, the charge's prediction (F378). The benchmark with 500 Pokémon, which no gate judges, reads p95 4.324
  and p99 5.176 ms (1.778 and 2.089 on 2026-12-17).

### Tests that changed

- The two that the brief names, in `tests/attackaim.test.ts`.
- **Beyond the brief:** `tests/aimdistance.test.ts` "the enemy under the crosshair decides" reads `acquired` where it read `state === 'target'`. Its question
  is the enemy under the crosshair, and `target` no longer means that one alone.
- **Beyond the brief:** `tests/fixtures/aimscene.ts` `again()` also clears the knock and the volley that the last shot left.
- **Beyond the brief:** a new test in `tests/attackaim.test.ts`, "the share that is blocked".
- `tests/fixtures/replays.json`, by step 5.

### Decided without asking (D10)

- **The charge is predicted by walking a copy of the Pokémon's body** with the same step function. A swept line was the alternative: it was wrong at walls, rocks
  and ledges. Cost: F378.
- **A volley's stray shots are searched over the plane they lie in,** 0.01 rad apart where an enemy stands. A few fixed tries were wrong in 2 of 45,360 aims.
- **The fit counts a straying piece as over a mark** when it picks between its fits. Before, three pieces of two Pokémon jumped.
- **HB's fixed rows play and are measured as solid bodies,** without the art's tilt, because they were fitted so.
- **A homing shot and a chain fly to the largest piece at rest,** so they do not flap with a wing.
- **Only the replay hash took facing and the walk clock,** not `stateHash`, which compares two runs inside one test.
- **An enemy's picture is the walking one in `hitshots.ts`, standing or not,** as in the game. The standing pictures of your own Pokémon are in the fit's numbers.

### Limits

docs/SIZING.md "The hit body" and docs/THIRD_PERSON.md "One trace per kind" list them. The ones to remember: an attack, hurt or sleep pose keeps the walking
body, and a hovering or jumping Pokémon's picture is lifted while its hit body is not (F379).
