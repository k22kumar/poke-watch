# SH0: Shape system: the architecture design

**Type:** technical investigation. The measuring code lives on a spike branch (`spike/sh0-shapes`), pushed, never
merged. The record, docs/SHAPES.md, goes to `main` as a doc, with the refined briefs SH1 to SH4.

**Written:** 2026-12-03, main 57c7f22.

**Assumes:** D31 (one shared shape system; the owner's answers to G0b's questions), D32 (the first step's scope, order,
walks and switches); D1, D2, D8, D9, D10, D13, D25, D27 (PC), D30; WORLDGEN3D Q1–Q23 as amended; `docs/DESIGN.md` rows
World generation, Traversal in 3D, Camera, Hazards, Pokémon collision.

## Goal

Design the one geometry system every environmental object uses, before any of it is built. The owner's words
(2026-12-03, D31 item 1):

> Establish a reusable, extensible 3D spatial geometry system for environmental objects rather than implementing
> object-specific collision systems.

and (D32, the grilling):

> The first playable step should establish a general-purpose 3D spatial geometry system that can support the
> environmental structures shown in the attached concept art. [...] Implement these capabilities through shared spatial
> representations and reusable gameplay queries. Do not hardcode separate gameplay behaviour for rocks, arches, tree
> roots, caves or bridges.

The full requirement lists are in docs/NATURAL_ENVIRONMENTS.md part 9 ("The owner's answers" 1, 3, 5, 6 and "The
grilling of question 1" G1–G8 with the refinements). The design must meet every item there, or name the item it cannot
meet and why (a stop).

## Scope

The record docs/SHAPES.md decides, each with alternatives, measurements and the reason:

1. **The authoritative spatial representation.** One form that movement, collision, shots, line of sight, navigation,
   camera probes and later environmental interactions all read. Start from G0b part 8's alternative D (convex parts,
   the height grid for ground, regions as prisms, stacked polygon spaces) and change it where D32 asks:
   - rotation alone never forces a more complex collider (a turned box stays a box collider): design how a turned box
     stays deterministic and hashable without lattice-exact corners (G0b measured a yawed cuboid 2–31 % cheaper per
     query than its hull);
   - exact mesh collision is allowed where simpler parts cannot keep an important spatial relationship: when it is
     chosen, how navigation finds its inside, and its budget;
   - collider choice by geometric complexity, gameplay need and measured fit;
   - composition: reusable pieces combine into larger irregular formations (a root system, a rock cluster, a terrace
     flight), and stay independent of biome, art style and object category.
2. **Collision fidelity without a universal tolerance** (D32 item 3). Define the fit measure per gameplay function
   (stand on, walk against, take cover, shoot past, see past) and per Pokémon size class, and how each object's
   tolerance follows from its scale and function. Decorative detail that would snag movement is excluded by rule, not
   by hand.
3. **Object identity and run-time change** (D32 item 2). An object record with a stable id and a lifecycle; how a
   change of position, orientation, shape or state (removed included) reaches physics, navigation (per-tile rebuilds
   and obstacles exist: `src/nav/world.ts`), sight and shots, the renderer and the map's hash, inside the deterministic
   tick. Categories (immutable terrain, static decoration, interactive objects) as optimisation hints that never limit
   what an object may do.
4. **Stacked surfaces and spaces.** Several walkable surfaces over the same ground point; overhangs, ceilings,
   tunnels, hollows; navigation with overlapping upper and lower routes; the camera under ceilings and in confined
   spaces (D31 item 5).
5. **Compatibility with PC.** Read the PC branch as it stands (`feat/pc-body-collision`, worktree
   `../poke-watch-pc`) and its brief. Name the shared contracts (body volumes, contact queries, movement resolution)
   and how the shape system uses them. Do not edit PC's branch. List what SH2 must re-check once PC merges.
6. **Dependencies.** Evaluate approaches before choosing a new dependency (D32 G1): own code against libraries for hull
   building, decomposition and mesh simplification. A dependency that is not already in `package.json` needs the
   owner's approval (D29's rule on paid or external tools applies to downloads).
7. **Benchmarks** (D32 item 4). Define representative benchmarks and measure on the spike: `perf-sim` crowd on a
   natural test map against the same map in boxes, navmesh build time, one object change's rebuild time, memory, and
   the renderer's frame cost. Provisional targets to test against: the tick's p95 at most 10 % above boxes; navmesh
   build at most 1.5 × boxes; one object change rebuilds only the tiles it touches within one frame's budget. A target
   the measurements say must move is proposed with its numbers.
8. **The contract change.** What changes in `src/world/model.ts` and `src/world/ir.ts`; the `MODEL_VERSION` and
   `WORLD_VERSION` plan; which goldens move (planned, with `gameplayHash:` lines) and which replays must print "as
   recorded".
9. **The test ground.** The compact map of D32 item 1 (the boulder, the root arch, the overhang, the hollow or
   tunnel, the terraces, the drop), modelled on docs/reference/range-concept (pictures 01, 02, 06, 07), split into
   SH2's one-level part and SH3's over-and-under part. Its page parameter, its targets (range dummies and walkers), the
   Pokémon set for validation (one per size class, plus the movement capabilities that exist: jump, dash, ledge rule
   D30), and its look (today's plain look, not final art). It is authored through the generator's pipeline so
   procedural maps stay possible; the range stays unchanged.
10. **The switches.** The shape system's switch and its default (off), how it plays with PC's switch (apart and
    together, D32 item 7).
11. **The briefs.** Refine docs/tasks/SH1.md to SH4.md from the design: scope, files, tests, gates, what to look for on
    each walk. Each refined brief gets a new "Written" line.

## Out of scope

- Any change on `main` outside docs: no game code, no test change.
- Water volumes, tall grass hiding, the map checker's reports (later steps; SH0 only keeps room for them).
- The range's layout (G1d), the pool basin (EA2), destruction mechanics, elemental reactions, general physics.
- Editing PC's branch or worktree.

## Records to read

- docs/NATURAL_ENVIRONMENTS.md: part 3 (the capabilities), part 4 (the restrictions), part 6 (the measurements), part 8
  (the proposal, the migration, the sequence), part 9 (the owner's answers and the grilling).
- The spike `spike/g0b-shapes` (`4997c50`): the shape yard, the hull code, the raw output in `docs/g0b/`.
- docs/WORLDGEN3D.md Q1, Q3, Q5.3, Q6.5, Q7, Q9, Q12, Q15 (Q15.2, Q15.5, Q15.7), Q17.3, Q19, Q20.
- docs/OVERHAUL_3D.md "WorldModel", "Physics (I1a)", "Movement (I1b)", "Navigation (I3)", "Actors (I1c)".
- docs/LOCOMOTION.md "Resolvers", "Capabilities"; docs/SIZING.md; docs/CAMERA.md; docs/RENDER3D.md "Tight places";
  docs/VISIBILITY.md.
- docs/tasks/PC.md and the PC branch.
- docs/POOL_BASIN.md (the joint plan with the environment art: who owns what, the milestones) and
  docs/ENVIRONMENT_ART.md parts 6.5, 6.6 and 7 (what the pool basin needs from the shapes).
- `src/world/model.ts`, `src/world/ir.ts`, `src/world/hash.ts`, `src/world/gen/`, `src/physics/world.ts`,
  `src/physics/controller.ts`, `src/nav/build.ts`, `src/nav/world.ts`, `src/render/rig3d.ts`.

## Open questions

- **Decide now:** none. The design choices are the record's (D10); each is recorded with alternatives and numbers.
- **Can wait:** cover heights in fight areas (D31 item 2) and size-only passages (D31 item 3) are the map checker's
  later step; the design keeps room for both.
- **Needs the owner:** anything a player would notice that D31 and D32 do not settle, asked in one batch in game terms
  (docs/PROCESS.md "Asking the owner").

## Gate profile

`base` for the record's commit on `main`. The spike's measurements are not gates; each quoted number has its raw output
on the spike branch.

## Stop conditions

- A requirement of D31 or D32 that the design cannot meet within the provisional targets: stop and report with the
  measurements.
- A design that needs PC's contract changed: stop and report; PC's chat owns it.
- A new dependency, a large download or a paid tool: stop and ask.
- A brief (SH1 to SH4, EA2) contradicted by the design: refine the SH briefs; report EA2 conflicts to `/design`.

## F-number note

Take the next free F- and D-numbers across `main` and the branches in flight (docs/PROCESS.md "F-numbers and
D-numbers"); at writing, F199 and D33 are free.

Set the row to its end state on the branch.
