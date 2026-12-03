# EA2c: Environment art: trees, plants and the great tree

**Type:** production implementation (assets and their placement rules, shown on the art bench). It ends with the
owner's review of the round (docs/POOL_BASIN.md M4).

**Written:** 2026-12-03, main b9dffe5.

**Assumes:** D29; EA1's record (docs/ENVIRONMENT_ART.md parts 4.4, 4.5, 6.2) and the owner's answer 1 (2026-12-03);
EA2b merged (the pipeline, the loader, the bench); docs/POOL_BASIN.md.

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
