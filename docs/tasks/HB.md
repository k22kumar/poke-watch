# HB: Combat hurtboxes: each Pokémon is hit on its own body

***2027-01-01: ON HOLD, and this brief is stale.** The owner did not approve the fixed shapes: "Stop further work on HB's fixed shapes". What can be
hit follows the animation (D80; docs/playtests/2027-01-01-hit-shapes.md). Do not build steps 2 to 7. The design review writes the new brief.*

*2026-12-31: the owner checks this task in HB-V (docs/tasks/HB-V.md). Its part A gives the approval of step 2, and its part B is the
playtest at the end. Read its "Two findings" before you go on. This task is done only with the owner's approval there: at the merge its
row says ready to play.*

- **Type:** production implementation (sim). It pauses once for the owner (step 2) and ends with the owner's playtest.
- **Written:** 2026-12-31, `main` 733cdd4, by `/design` with the owner's answers of that day (D70 item 1, D74).
- **Assumes:** D70, D74; D26 (drawing, sensing, targeting and obstruction are separate); D61 item 2 (the camera, sight,
  collision and attacks are independent); D66 and TW4's rules (docs/THIRD_PERSON.md "Aiming and attacks"); D72; D8; D22.
- **Before the merge:** the owner has played TW4's aiming (docs/tasks/TW4.md "Needs play"), so that one thing changes
  at a time. The build does not wait for it.

## Goal

Attacks hit what the player sees. Each Pokémon has a simple, stable body shape for being hit, apart from the body it
moves with.

The owner (2026-12-31, D70 item 1; in full in docs/tasks/TW4.md "The owner's answers"):

> Use simplified, Pokémon-specific combat hurtboxes that accurately closely approximate each Pokémon's physical body.
> Keep combat hurtboxes separate from movement collision. [...] Fit the main visible body reasonably closely, without
> making every animation change what can be hit.
>
> Use a single primitive where it provides sufficient accuracy. Use multiple primitives for Pokémon with complex body
> shapes. Do not use exact visual mesh collision or require every Pokémon to use an upright capsule.
>
> Include substantial physical body parts. Exclude decorative effects and minor details where appropriate. Minimize
> visible false hits and false misses.

The owner's answers to this brief's questions (2026-12-31, D74), as chosen:
1. The owner's own Pokémon: "True shape for all" (offered also: a minimum size for the smallest; keep today's limits on
   the player's own Pokémon).
2. Wings that move: "Where wings mostly are" (offered also: the whole swing; body only).
3. The check: "Sheet of heroes and wide ones" (offered also: only in play; a sheet of all 240).

## Measured (2026-12-31, before the task)

Method, so step 1 can repeat it. The scripts were throwaway.
- **The picture:** for each of the eight sides, the texels that are opaque in at least half of the standing and walking
  frames, at the drawn size. An opening by a 0.07 m disc removes thin details. Only the part above the ground counts
  (under the feet lie 4 % of the median hero's picture).
- **The shape:** 1 to 3 capsules in the Pokémon's own frame (side, up, forward), each on the middle plane or a mirrored
  pair, seen level from each side. A seeded random search maximises overlap ÷ union.
- **Missed:** the share of the picture outside the shape. **Empty:** the share of the shape with no picture behind it.

| Median (worst tenth) of the 58 heroes | Missed | Empty |
|---|---|---|
| Today's upright cylinder | 19.8 % (36.2) | 24.1 % (41.4) |
| 1 capsule | 10.0 % (19.8) | 12.1 % (21.6) |
| 2 capsules | 8.4 % (16.5) | 10.3 % (18.4) |
| 3 capsules | 8.4 % (17.1) | 10.8 % (18.6) |

- An earlier run on the standing pictures alone: a fitted upright cylinder missed 13.9 % with 17.2 % empty, an upright
  oval 12.0 % and 17.3 %. A fourth capsule gave nothing.
- The fewest parts with at most 12 % missed and 18 % empty. Heroes: 33 need one, 13 two, 2 three; 10 miss the mark
  (Mewtwo, Magnezone, Tynamo, Eelektrik, Eelektross, Dugtrio, Diglett, Lampent, Chandelure, Salamence). All 240: 129, 46,
  15 and 50.
- **A pass on average is not enough.** Avalugg passes with one capsule (10.8 % missed, 43.2 % today), but the ends of its
  head and tail stay outside. Two capsules miss 7.6 %.
- **Enemies are always drawn in the walk clip,** also when they stand (`src/render/renderer.ts`, `state`). A fit to the
  standing frames alone is wrong for them.
- **How big a target becomes** (seen area with a 0.4 m shot around it, two capsules against today; median): Tiny 0.80,
  Small 0.88, Medium 1.07, Large 1.08, Extra Large 1.32. Heroes run from 0.69 (Eelektrik) to 1.47 (Venusaur).

## Scope

1. **The fit.** A script (`scripts/`) reads the pictures and writes the generated table. It uses the method above, takes
   the fewest parts that meet the marks, three at most, and is deterministic. It prints missed, empty and the worst side per
   Pokémon, today against new. It records a fingerprint of the art, so a test fails when the art changes and the table
   does not. The sim never reads the art.
2. **The corrections, then the owner's sheet. Stop here for the owner.**
   - Check every hero, and each of the 30 other Pokémon whose picture a 0.4 m shot misses by more than 5 % today, on its
     own. Correct a shape that misses a mark, leaves a head, a thick tail or a limb outside, or has a
     stray part (the first fit of Dugtrio had one).
   - Substantial parts count: heads, bodies, limbs, thick tails, wings where they are in at least half of the frames.
     Flames, whiskers, antennae, thin tail tips and dust do not. The fit cannot tell a flame from a body: check each
     Pokémon with a flame.
   - Make one page with today's body and the new shape on the pictures, from the front, three-quarter and side: the 58
     heroes and about 25 of the widest others. It holds game sprites, so it stays out of the repository. Give the owner
     its path. Go on when the owner has approved it.
3. **One function that gives a Pokémon's hit shape** in metres, cached per species and rules. Each tick it turns with
   `facing` and moves with the feet. The same shape serves an enemy and the player's own Pokémon (D74 item 1).
   - A species with no art, and the four with an authored scale, get one part from today's body.
   - Rocks and other loose bodies keep their upright cylinder.
4. **What reads the new shape, and what does not.**

   | The hit shape | Today's body (`E.radius`, `E.tall`, `partnerRadius`, the footprint) |
   |---|---|
   | Shots, beams, volleys, strikes, cones, dashes, chains, vortexes, areas, and thrown rocks, against an enemy | Walking, walls, headroom, routes, placement |
   | Enemy shots, area attacks and thrown rocks against the player's Pokémon; the Guard's deflect reach is measured from it | Pokémon that block and push each other, crowd spacing |
   | The crosshair: what is under it, the attack check, the aim distance, which enemies count | Touch damage (`src/sim/enemies.ts` "contact damage") |
   | The point that homing shots, chains and drains fly to: a point inside the shape | Carry and hold distances, the camera's fade, where numbers and labels appear |

   The aimed attacks and the bots' planar attacks use the same shape.
5. **Details that break silently:**
   - **The search margins.** `enemyBroad` uses the largest `E.radius`; the grid queries add fixed margins of 2 to 3.5 m.
     The widest picture reaches 3.7 m to a side (Guzzlord). Use the shape's own reach everywhere.
   - **`facing` decides hits now.** Add it to `replayHash` and `stateHash`, for enemies and players. Do this in its own
     commit and show that the old hashes do not move there.
   - **A dash that a body stops still hits** (`dashContactHit`). A small Pokémon's hit shape can lie inside its body.
   - **The aim distance** (`passBy`, `gapAt` in `src/sim/aim.ts`) needs the gap to the new shape, with no step where the
     crosshair comes onto it or passes from one part to the next.
   - **The sight points** (`rules.aim.sight`) must lie on the shape.
   - **A hit counts once** when an attack meets two parts of one Pokémon.
   - **Turns** use `src/core/detmath.ts`.
6. **The testing panel:** a view that draws the hit shapes, and a switch between old and new. The switch goes, with the
   old path, after the owner's verdict. Say so in the row.
7. **Records:** docs/SIZING.md (three sizes become four; "Who reads what"; "Partners"), docs/THIRD_PERSON.md,
   docs/DATA.md section 3, docs/PIPELINE.md (when to run the fit), the ROADMAP and DESIGN rows. The replays are recorded again once, and the commit says why (D8).

## Out of scope

- Critical spots, weak points and damage by body part.
- The size of shots against bodies (`radius` in `rules.archetypes`), and any change of health or speed that makes up for a
  bigger or smaller target. The owner judges this in play.
- The movement body, the size classes, the drawn size, the pictures.
- How the picture meets walls (docs/research/sprite-body-mismatch.md stage 1; TW2-P built its rule).
- The room a shot needs at corners (D70 item 2).

## Data

| Value | Home |
|---|---|
| The fitted parts per Pokémon, as shares of the drawn core (`visualM`), so a size change carries them | generated: `src/content/hurtboxes.ts`, never edited by hand |
| The corrections: whole rows by species id, each with its reason | `src/rules/hurtboxes.ts`, which also reads both tables |
| The old/new switch, until the verdict | `rules`, with a trial row like `src/rules/aimtrial.ts` |
| The fit's marks and search settings | the script: a generator's working |

Use JSON-compatible values only. No system names a species.

## Records to read

docs/tasks/TW4.md ("The owner's answers", "Record"); docs/THIRD_PERSON.md "Aiming and attacks"; docs/SIZING.md "Who reads
what", "Partners"; docs/COLLISION.md; docs/DATA.md; docs/research/sprite-body-mismatch.md (stage 2, "W2"); docs/WORLDGEN3D.md
Q15c; ROADMAP D57, D66, D70, D74, F317, F354 to F357. Code: `src/sim/spatial.ts`, `aim.ts`, `attackcheck.ts`, `effects.ts`,
`moves.ts`, `bodies.ts`, `src/rules/anatomy.ts`, `scripts/lib/silhouette.ts`, `scripts/aimmiss.ts` (`width`).

## Open questions

- **Decide now:** none. The owner approves the sheet in step 2.
- **Can wait:** whether the smallest Pokémon need a minimum target size (D74 item 1 says no for now). The data keeps it
  possible: a correction can enlarge a row.
- **Needs play (what to look for):**
  - Shoot at the edges you can see: Avalugg's head, Hariyama's hands, Venusaur's leaves. Does a shot that looks like a hit
    hit?
  - Shoot just beside Charmander, Marill and Eelektrik. Does a shot that looks like a miss miss?
  - Shoot at Corviknight's raised wing tips. Is it fine that they do not count?
  - Are small Pokémon now too hard to hit, or big ones too easy?
  - Play a small and a big Pokémon. Do enemy shots hit you where you expect?

## Pass marks (proposed; the owner confirms them with the sheet)

- Every hero and each of the 30 checked others: at most 12 % missed, 18 % empty and 25 % missed on the worst side, or a
  listed reason.
- A 0.4 m shot misses at most 1 % of any hero's picture (18.5 % of Avalugg's today).
- The crosshair and the attack agree on every shot of `tests/attackaim.test.ts`, with wide, winged and small targets added,
  each turned to eight directions.
- The hidden-enemy tests and the sweeps of `tests/aimdistance.test.ts` hold with their present limits.
- No body moves differently: each replay track is identical, tick by tick, until its first attack that meets a Pokémon.
- `perf-sim-mesh-50` passes. Report p95 and p99 against the branch point on the same machine.

## Tests that change

The contract moves for hits only (D70, D74). These read `E.radius` or `E.tall` as the hit body: `tests/spatial.test.ts`,
`tests/beam3d.test.ts` (the width, end and entry checks), `tests/rig3d-aim.test.ts`, `tests/viewsight.test.ts`,
`tests/attackaim.test.ts`, `tests/aimdistance.test.ts`. Their geometry follows the new shape. What they prove stays. List any
other in the report before you change it. `tests/sizing.test.ts`, `tests/collision.test.ts` and the contact test of
`tests/combat.test.ts` are about the moving body: they do not change.

## Gate profile

`movement,render`.

## Stop conditions

- The owner has not approved the sheet (step 2).
- A replay moves for a reason other than what attacks hit, or `facing` joining the hash.
- A body moves, routes or pushes differently.
- A rule needs a species named in code.
- More than three parts are needed for a hero: ask, with the picture.
- `perf-sim-mesh-50` fails.

Lane: sim. Not beside another sim task. HC (the HUD) and DA1 may run beside it; preview conflicts with HC in the testing
panel.

Take the next free F- and D-numbers across `main` and the branches in flight. Set the row to its end state on the branch.
