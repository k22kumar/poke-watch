# The pool basin: the joint plan

The shape system (SH tasks, D31, D32) and the environment art (EA2 tasks, D29) meet in one playable test scene, the
pool basin. This file is the coordination between the two plans: the shared target, who owns what, what waits for what,
the milestones and how each is accepted. Each task's brief (`docs/tasks/SH*.md`, `docs/tasks/EA2*.md`) holds its own
scope; this file holds only what they share. `/design` keeps it (2026-12-03).

## The shared target

The owner's words (2026-12-03, D32 G8): "The final objective is not merely functional geometry or attractive
individual assets. It is a cohesive, playable 3D Pokémon environment that achieves the intended spatial complexity and
artistic quality."

- **The vision:** docs/VISION.md; the art direction D29 ("deliberate faceted geometry, organic forms, painterly colour
  variation, natural environmental transitions and coherent lighting").
- **The references:** docs/reference/range-concept, pictures 01–10. The pool basin is pictures 04, 02, 07 and 09
  (docs/ENVIRONMENT_ART.md part 7.1); the shape system's test ground uses 01, 02, 06 and 07.
- **The scene:** docs/ENVIRONMENT_ART.md part 7: about 48 × 48 m of play space, a deep pool under a 5–6 m cliff band with
  a waterfall, a stream stepping down twice with a stick dam, the great tree's roots, den and a root arch over the path,
  a dirt path, rocks of every size, stepping stones, bushes, bamboo, a berry tree, foxgloves, a low terrace. A separate
  map with its own address; the training range does not change (EA1 answer 4).
- **Judged as:** "a playable vertical slice of the intended environment rather than a static visual demonstration"
  (EA1 answer 4, 2026-12-03): visual fidelity, composition, asset quality, Pokémon integration, movement, traversal,
  collision, cover, combat, camera, readability and performance together. Passing the technical checks is never
  success on its own; the owner's approval is.

## Who owns what

| Piece | Owner task | Reads from |
|---|---|---|
| The spatial representation, collision, navigation, sight, object identity and change | SH0–SH4 | — |
| Natural water and other volumes (shape, bed, surface, navigation) | the shape system's water step (brief from `/design`; D31 item 6) | SH0 |
| The rock, cliff and root shapes that collide (generators and parts) | SH1 (generators), SH2–SH3 (in play) | SH0 |
| How those shapes are drawn (facets, bevels, moss, strata, wear) | EA2d | SH1's generators: one shape source, drawn and collided |
| Pokémon in the world: sprite shadows, light in shade | EA2a | — |
| The art pipeline, materials, ground, light and atmosphere, the art bench | EA2b | — |
| Trees, plants and the great tree (and the AI trial) | EA2c | EA2b's pipeline |
| The look of water: pool, stream, falls, splash | EA2e | EA2b; the water step's shapes for the final form |
| The pool basin map and its evaluation | EA2f | all of the above |

A piece has one owner. A task that needs a change in another task's piece reports it; it does not make it.

## What can run now, and what waits

| Task | Can start | Waits for |
|---|---|---|
| SH0 | now | — |
| SH1 | after SH0 | — (stays outside PC's code) |
| EA2a | now | — |
| EA2b | now | — |
| EA2c | after EA2b's pipeline (the loader and the art bench) | the owner's approval before any AI download (EA1 answer 1) |
| EA2e | after EA2b's art bench | — (its final shapes come with the water step) |
| EA2d | after SH1 and EA2b's art bench | — (prototypes before SH3 are allowed: D32 refinement) |
| SH2 | after SH1 and PC (merged, technically validated) | — |
| SH3 | after SH2 | walk 1's architectural faults fixed |
| SH4 | after SH3 | walk 2's architectural faults fixed |
| The water step | after SH3 (order against SH4 is `/design`'s, on the owner's word) | — |
| EA2f | after SH3, the water step, the owner's sign-off of the shape system in the yard (D32 G4), and approved rounds of EA2a–EA2e | — |

Render lane: EA2a and EA2b may run side by side when their files do not overlap (EA2a: the Pokémon card and the shadow
pass; EA2b: the material family, the loader, the art bench). If both need one file, EA2a goes first.

## Milestones and acceptance

Each milestone is validated on its own, then together in the pool basin (D32 G8).

| # | Milestone | Accepted when |
|---|---|---|
| M1 | Pokémon stand in the world (EA2a) | the automatic checks pass and the owner approves the Pokémon's shadow and shade on a sheet of frames and in play, with the settings in data. **Accepted 2026-12-03** (the owner's verdict: `shade`, the default since EA2a-P) |
| M2 | The art bench and the material base (EA2b) | the bench opens the concept poses; ground blend, AO and colour variation hold their frame budget; the owner reviews the first contact sheet |
| M3 | Walk 1 (SH2) | the owner walks the one-level test ground |
| M4 | Trees and plants, first round (EA2c) | the owner reviews the round's contact sheet; the AI trial's report (storage, dependencies, hardware, licences, method) is answered before any download |
| M5 | Walk 2 (SH3), and the owner's sign-off of the shape system for rocks and roots (D32 G4) | the owner walks the over-and-under test ground and says keep |
| M6 | Rocks, cliffs and roots drawn on the shape system's parts (EA2d) and water looks (EA2e) | the owner reviews the rounds on the bench and on the test ground |
| M7 | The pool basin, playable (EA2f) | docs/ENVIRONMENT_ART.md part 7.3's method: pass marks fixed before capture, tuning and hold-out poses, the written discrepancy list, the performance budget; then the owner plays it. The owner's approval makes it the benchmark (EA3 waits for it) |
| M8 | Walk 3 (SH4) | the owner walks the changing objects; it can land before or after M7 |

## Shared rules

- One shape source: a rock's drawn form and its collision come from the same generator and parts (docs/ENVIRONMENT_ART.md
  part 6.6; D32 item 3). Art never adds a collider; geometry never adds a look.
- Data-driven: every art parameter that is compared (shadow, shade, materials, light) lives in data and can be switched
  for comparison (EA1 answer 2).
- Reusable, not scene-specific: asset families, materials and generators serve every future map and biome (EA1 answer
  4; D31).
- Performance: the frame budget (docs/ENVIRONMENT_ART.md part 6.8) and the shape system's benchmarks (SH0) are
  measured on every round; the pool basin is measured with a crowd.
- A restriction that blocks the intended scene is reported with why it exists and what would keep its purpose (EA1
  answer 4); it changes only through `/design`.
