# EA2f: The pool basin: the playable test scene (the visual benchmark)

*2027-01-01 (D85): **stale, and the row is on hold.** Environment art waits until the fight is proven.*

**Type:** production implementation of a separate dev map; the owner's approval after play makes it the benchmark
(docs/POOL_BASIN.md M7). It ends "ready to play".

**Written:** 2026-12-03, main b9dffe5. `/design` checks this brief against the state of SH3, the water step and EA2a to
EA2e before it starts (D24).

**Assumes:** D29, D31, D32; SH3 merged and the owner's sign-off of the shape system (D32 G4); the shape system's water
step merged; approved rounds of EA2a to EA2e; docs/ENVIRONMENT_ART.md part 7; docs/POOL_BASIN.md.

## Goal

The owner's words (2026-12-03, EA1 answer 4): "Build the pool basin as the test scene. Treat it as a playable vertical
slice of the intended environment rather than a static visual demonstration. [...] Do not consider the test scene
successful solely because its technical checks pass. It must also satisfy the intended visual direction and gameplay
experience."

## Scope

1. **The map** (part 7.1, 7.2): about 48 × 48 m of play space, the pool under the cliff band and waterfall, the stepped
   stream and stick dam, the great tree's roots, den and root arch, the path, rocks, stepping stones, plants, the
   terrace; its own address; built through the generator's pipeline from the shape system's pieces and the art
   families; range targets for fights.
2. **Validation of each system, then together:** movement, traversal, collision, cover, combat, camera, readability,
   performance with a crowd; the shape system's gates and walkers on the map.
3. **The evaluation** (part 7.3): pass marks before capture, four tuning poses and two hold-out poses, contact sheets
   beside the pictures, the written discrepancy list by the ten areas, the frame budget.
4. **Restrictions:** each restriction that blocks the intended scene is reported with why it exists and what would
   keep its purpose (EA1 answer 4), to `/design`.

## Out of scope

The training range (unchanged), new traversal or hazard mechanics, final standards (EA3).

## What to look for (play)

- Does it feel like the concept, while you move and fight?
- Can you tell from the look where you can walk, stand, take cover and shoot?
- Do the Pokémon belong in the scene and stay easy to pick out?
- Is it smooth?

## Gate profile

`full`.

## Stop conditions

A missing capability in the shape system or an art family: report to its owner task (docs/POOL_BASIN.md "Who owns
what"), do not build a scene-specific substitute.

## F-number note

Take the next free F- and D-numbers across `main` and the branches in flight (docs/PROCESS.md).

Set the row to its end state on the branch.
