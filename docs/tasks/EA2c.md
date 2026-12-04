# EA2c: Environment art: trees, plants and the great tree

**Type:** production implementation (assets and their placement rules, shown on the art bench). It ends with the
owner's review of the round (docs/POOL_BASIN.md M4).

**Written:** 2026-12-03, main b9dffe5.

**Assumes:** D29; EA1's record (docs/ENVIRONMENT_ART.md parts 4.4, 4.5, 6.2) and the owner's answer 1 (2026-12-03);
EA2b merged (the pipeline, the loader, the bench); docs/POOL_BASIN.md. *Amended 2026-12-03 (main bf55b9f) by D33 and D35:*
EA2b-R merged (round 2 of the base, the field, the light as data: docs/RENDER3D.md "Environment art (EA2b-R)").

## Added by D35 (owner, 2026-12-03)

The owner's words are D35 in docs/ROADMAP.md. What they add to this task:

1. **The bench's starting light: the concept sun with neutral-coloured Pokémon.**
   - Make the concept preset start with the cards neutral (`envcard=neutral`'s behaviour).
   - Make "the strength of environmental colour influence" on the Pokémon a value of its own. It runs from 0 (the key
     light's brightness only, today's `cardNeutral`) to 1 (the key light's full colour). Give it a dev parameter beside
     `envcard`.
   - The Pokémon "become darker in shade and brighter in sunlight" and "retain their recognizable colours". Keep EA2a's
     shade within the camouflage lint (F208). Brighter in sun means more than today's lit card: measure it with the lint
     in sun and report any failure. Do not offer a failure as acceptable.
   - Keep the training range's light unchanged (`?envart=1` elsewhere keeps today's light).
2. **Every lighting, shadow and material value stays data and adjustable on its own.**
3. **Contact occlusion, damp bands, Pokémon shadows and pond banks stay open (F224, F233).** Do not let them block this
   task. Plants at a wall's foot and at a bank are this task's ("where two things meet").
4. **The evaluation.**
   - Judge the result on the bench at the gameplay cameras of a small, a medium and a large Pokémon (EA2b-R's
     `BENCH_SPECIES`).
   - Use numbers as supporting evidence, not as the verdict. Look at the frames, and report an effect that cannot be seen
     in play as incomplete.
   - Prioritise, in this order: a natural look, the Pokémon's readability, competitive clarity, performance.
   - The integrated test scene (the pool basin) is EA2f's.

## Goal

The concept's vegetation as reusable asset families. The owner's words on AI (2026-12-03, EA1 answer 1): "Investigate
AI-assisted generation where it could provide meaningful advantages over procedural or scripted Blender workflows,
particularly for complex organic assets such as the great tree and its root system. Before making large downloads,
provide the expected storage requirements, dependencies, hardware requirements, licensing conditions and proposed
evaluation method. Select the production method for each asset family based on comparative results."

## Scope

1. **Families** (part 6.2): trees with flared trunks and leaf-cluster canopies, berry tree and bushes, bamboo, low
   plants (tufts, broad-leaf clumps, ferns, daisies, foxgloves, reeds), logs and stumps; Blender scripts, seeded
   variants, triangle budgets, baked AO; placement rules in data ("where two things meet", part 6.5).
2. **The great tree:** its trunk and canopy as a hero piece by Blender script. Its roots, den and root arch are drawn
   on the shape system's parts (EA2d); this task makes the trunk meet them.
3. **The AI trial:** first a written report for the owner (storage, dependencies, hardware, licences, the evaluation
   method). Only on the owner's approval, the comparative test on the great tree against the Blender version on the
   game camera. The method per family is chosen by the comparison.
4. **A round on the bench:** contact sheet beside the concept, the frame cost, the triangle budgets.

## Out of scope

Collision for plants (visual-only plants have none; tall grass hiding is the shape system's later step, D31 item 4),
roots and the den's shapes (EA2d), the pool basin map (EA2f).

## Open questions

- **Needs the owner:** the AI report (before any download); the round's contact sheet.

## Gate profile

`render`.

## Stop conditions

Any download before the owner's approval; a licence that restricts use; a frame or triangle budget exceeded without
measurement.

## F-number note

Take the next free F- and D-numbers across `main` and the branches in flight (docs/PROCESS.md).

Set the row to its end state on the branch.
