# SH2: Shape system: the test ground, one level (walk 1)

**Type:** production implementation behind a default-off switch (D32 item 7). It ends "ready to play" for the owner's
walk 1; the switch stays off by default until the owner approves after play.

**Written:** 2026-12-03, main 06aef66 (refined by SH0 from docs/SHAPES.md; first written at 57c7f22).

**Assumes:** D31, D32; SH0 (docs/SHAPES.md); SH1 merged; PC built, reviewed, merged and technically validated (D32 item
5; the owner's play verdict on PC is not required); D27, D30.

## Goal

The first playable test ground, as early as possible. The owner's words (2026-12-03, D32 G1): "Demonstrate movement,
collision, navigation, combat, line of sight and camera behaviour within this environment." and (G3): "Players must be
able to reliably infer where they can move, stand, climb, fall, take cover and aim based on the visible environment."

## Scope

1. **Review PC first** (docs/SHAPES.md section 7). Read PC's merged code. Check the five items of section 7's list
   (the mover's `stepUp` for shoved bodies, a shove under an overhang, the crowd cost with both switches, PC's soft
   spacing in narrow places, any PC change in `src/physics/`). Record what the shape system uses and any fault found.
2. **The contract change** (section 10): `HullCollider`, `TrimeshCollider.closed`, `BoxCollider.yaw` honoured,
   `Collider.object`, `WorldModel.objects`, `MODEL_VERSION` 3 → 4; `IRObject` and the part forms in the IR; the hash.
   The goldens move once (`range`, `range-slice`), planned, with `gameplayHash:` lines; `shapeground` joins
   `AUTHORED_MAPS` and its golden is recorded once, an additive key in tests/fixtures/worldhashes.json, checked in Node
   and Chromium (`scripts/worldhash.ts`); every replay prints "as recorded".
   The tests named in section 10 item 7 change as it says, and only those. (Amended 2026-12-03 by the conductor after
   review round 1: the two copies of the range golden in tests/presentation.test.ts (the fingerprint after building every
   part) and tests/conceptlook.test.ts (the fingerprint with and without the concept art key) take the range's new value
   with the bump, as tests/fixtures/worldhashes.json does; their subject, that presentation never moves the fingerprint,
   is unchanged. The chunk-ownership test of tests/presentation.test.ts needed no change: the range has no parts.)
   Wire SH1's shape tunables (`SHAPE_RULES` in `src/rules/worldshapes.ts`; docs/SHAPES.md 3.8) into `defaultRules` as `rules.shapes`.
3. **`build` and `emit` over objects:** SH1's generators and parts; one collider per part by form; walkable faces as
   navInput; render faces by role; the objects and their collider runs and tiles; the class C budgets (parts, points,
   exact meshes); `emit`'s backstops over parts (the band, the point-wise clearance under overhead parts).
4. **Physics:** rotated cuboids (the rotation from detmath), hulls, closed meshes; the controller's 64-bit triangles for
   every non-axis solid; **the roll fix F202** (every solid part's top in the step-up's carry, terrain excluded),
   measured as on the spike (`scripts/sh0/stack.ts`: a turned 0.45 m step climbed to the axis step's height within
   1e-6 m by Tiny, Medium and XL).
5. **Navigation:** the inside rule: convex parts and turned boxes by cross-sections, closed meshes by SH1's inside runs
   (section 3.4). A test that no navmesh polygon lies inside a part.
6. **The camera:** `PropIndex` reads parts (F165); the lens probe over the colliders (no change).
7. **The renderer:** builders draw each form from its parts in today's plain look; `cutBetween` for parts.
8. **The test ground, the west half** (section 11): `shapeground`, opened by `?mesh=shapeground`: the boulder, the
   turned cover boulder, the overhang, the three terraces with slope, stair and ledges, the drop; two dummies and a
   walker; the range unchanged.
9. **The switch** (section 12): `rules.world.shapes`, off by default, `?shapes=1`. Off: a run or page refuses to load a
   map that has any part other than an axis box (a turned box, a convex part or an exact mesh); the refusal sits where a
   run or the page loads a map, never in the generator, so worldhash and worldcheck build every map. Test that all four
   combinations with PC's switch load and run.
10. **Tests and checks:** a test that proves the switched path ran (the test ground loads with the switch on, refuses
    with it off); the fit measure on the test ground's objects, reported per object and function (report only; no
    pass mark is pinned); navwalk and stuckwatch on the test ground for every size class, both flags on; the judges
    (C4) on its openings; the benchmarks of section 9: the crowd at 500 on the test ground against the same layout as
    axis boxes (tick p95 at most 10 % above), navmesh build (at most 1.5 × the boxes' layout), the renderer's frame
    cost headless (`channel: 'chromium'`) with the range's crowd against the 4.0 ms GPU budget; frames of each feature,
    looked at (docs/TESTING.md, headless).
11. **The validation set** (section 11): Pichu, Totodile, Croconaw, Tauros, Feraligatr, and one hero with glide (the
    only traversal kind a hero can have today; name it from the species table and src/rules/traversal.ts).

## Out of scope

Stacked surfaces and overlapping routes (SH3), objects that change (SH4), water, tall grass hiding, the map checker's
reports, the range's layout, the pool basin, final art.

## Records to read

docs/SHAPES.md (all); docs/tasks/PC.md and PC's merged record; docs/NATURAL_ENVIRONMENTS.md part 6; docs/OVERHAUL_3D.md
"WorldModel", "Physics (I1a)", "Movement (I1b)", "Navigation (I3)"; docs/LOCOMOTION.md "Resolvers"; docs/CAMERA.md;
docs/RENDER3D.md; the spike `spike/sh0-shapes` (`src/physics/world.ts`, `src/physics/controller.ts`, `src/nav/build.ts`,
`scripts/sh0/`).

## Open questions

- **Decide now:** none.
- **Can wait:** generator parameters (tuned on the map); the fit tunables (the walk).
- **Needs play (walk 1):** the "what to look for" lines below.

## What to look for (walk 1)

- Do you ever get stopped by air, or sink into a rock, or float above it?
- Can you stand on the boulder, walk the terraces' slopes and ledges, and fall off the drop where it looks possible?
- Does the overhang block shots and sight where it looks like it should?
- Do enemies walk around and over the shapes sensibly?
- Does the camera behave next to and under the rocks?

## Gate profile

`full`. The walkers and the watch run on the test ground as well as the listed maps.

Allowed missing gate (amended 2026-12-03 by the conductor after review round 1): `holdplay` is "not built yet"; G2b
writes it. Every other gate of `full` must pass.

## Stop conditions

- A fault in PC's shared contracts: stop and report before building on it.
- A replay that moves, or a golden that moves for a reason other than the planned bump.
- A benchmark past its target with no measured justification.
- An architectural problem: stop and report (D32 item 7).

## F-number note

Take the next free F- and D-numbers across `main` and the branches in flight (docs/PROCESS.md).

Set the row to its end state on the branch.
