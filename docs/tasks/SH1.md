# SH1: Shape system: isolated geometry pieces

**Type:** production implementation (a library no game path calls yet; every replay and golden prints "as recorded").

**Written:** 2026-12-03, main 06aef66 (refined by SH0 from docs/SHAPES.md; first written at 57c7f22).

**Assumes:** D31, D32 (item 5: beside PC, outside shared movement and collision code); SH0's record docs/SHAPES.md
sections 3, 4 and 8.

## Goal

Build the parts of the shape system that stand alone, so the playable steps start on tested ground. The owner's words
(2026-12-03, D32 G5): "Implement isolated geometry components and tests where they do not interfere with the ongoing
Pokémon body collision work. [...] Avoid temporary implementations that will require replacement during integration."

## Scope

All in new files. Nothing in the game calls them yet.

1. **The part forms** (docs/SHAPES.md 3.1, 3.2): `src/world/shapes/parts.ts` with the `Part` union (`box` with an
   optional yaw, `convex`, `mesh`), in the object's own frame on the lattice. A pose (`at`, `yaw`) applied with detmath
   (`dcos`, `dsin`), never `Math.cos`. Each form's world triangles, outward, as the readers will need them (the
   collider's, the controller's 64-bit triangles, the navmesh's solids).
2. **The exact hull** (3.2; G0b's `src/world/gen/hull.ts` on `spike/g0b-shapes`): integers only, a typed failure for
   fewer than four points off one plane or a point off the lattice, faces wound outward, the part budget (8 parts an
   object, 32 points a part).
3. **The closed mesh check** (3.4): a mesh part is closed and outward (every edge shared by exactly two triangles in
   opposite directions), with the exact-mesh budget (4 a map, 256 triangles each) as a check the validator will call.
4. **The inside runs** (3.4) as a pure function: for a closed mesh and a column (x, z), its sorted (enter, leave) runs.
   SH2 calls it from navigation; SH1 tests it on a U-shaped arch (the spike's `uArch`, `src/rules/maps/shapeyard.ts` on
   `spike/sh0-shapes`) and on a convex rock against the hull's cross-section.
5. **The generators** (3.5) in a registry `src/world/shapes/generators.ts`: `box`, `wedge`, `rock`, `slab`, `chain`,
   `cluster`, `terrace`; each `(params, seed) → Part[]`, lattice integers out, seeded from the stream the caller passes.
   A formation (`cluster`, `terrace`, a branching `chain`) is a generator that calls others. No generator reads a biome,
   a style, a role or a category.
6. **The form choice** (3.2): a function that gives each generated part its lowest form (an axis box stays `box`; a box
   at another yaw stays `box` with its yaw; anything else is `convex`; `mesh` only when the caller names the reason),
   and reports the parts and points against the budget.
7. **The fit measure** (section 4): `src/world/shapes/fit.ts`, a pure function over an object's parts and a drawn mesh
   (or the parts' own faces with an offset) that returns, per gameplay function (stand on, walk against, take cover,
   shoot past, see past), the signed distances at the sample points and the object's tolerance from the size, scale
   and ceiling terms. The tunables live in `src/rules/shapes.ts` (new), exported as one defaults object; the fit
   functions take it as a parameter. SH1 does not edit `src/rules/defaults.ts` (PC's branch changes it): SH2 wires the
   object into `defaultRules`. The small-part rule of 4.3 as a function that marks parts to drop.
8. **Tests** (new files only):
   - determinism: the same params and seed give the same parts, byte for byte, twice in one process and in a second
     process; `tests/determinism.test.ts` gains no allow-list entry (the hull is integer arithmetic; poses use detmath);
   - the hull: known solids (a cube, a wedge, a tetrahedron, a rock), coplanar and degenerate inputs refused;
   - the mesh check: the U arch is closed; a mesh with one triangle removed is refused;
   - the inside runs: the U arch's legs, lintel and the clear space under it; a rock's runs equal its hull's sections;
   - every generator: output on the lattice, within the budget, the same across two seeds' structure (counts), different
     in its points;
   - the fit measure on known shapes: a part against itself reads 0 for every function; a part drawn 0.06 m larger reads
     −0.06 m on walk against;
   - the tolerance formula with a test-local rules object (its own shares and ceilings, not the tunables' values): the
     smallest of the size, scale and ceiling terms is chosen, and the floor applies. No test pins a value derived from
     `src/rules/shapes.ts` (D22).
9. **Docs:** docs/SHAPES.md updated where the build differs from the design.

## Out of scope

- Shared movement, collision and navigation code: `src/physics/`, `src/sim/`, `src/nav/`, and any file PC's branch
  changes. If a piece needs one of them, stop: it belongs to SH2.
- `src/world/model.ts`, `src/world/ir.ts`, `src/world/hash.ts`, `MODEL_VERSION`, `WORLD_VERSION` (SH2), `src/world/gen/`
  (SH2 wires the library into `build` and `emit`), the renderer, any map.

## Records to read

docs/SHAPES.md (all); docs/NATURAL_ENVIRONMENTS.md parts 3, 8 and 9; docs/WORLDGEN3D.md Q3, Q15.2, Q15.7, Q17.3, Q19;
`tests/determinism.test.ts`; the spikes: `spike/g0b-shapes` (`src/world/gen/hull.ts`, the yard's `rock()`) and
`spike/sh0-shapes` (`uArch`, `markRuns` in `src/nav/build.ts`, `tboxCorners` in `src/world/gen/emit.ts`). Read the
spikes for method only; their code carries "SPIKE" markers and no tests.

## Open questions

- **Decide now:** none beyond SH0's design.
- **Can wait:** generator parameters for the test ground's objects (SH2 and SH3 tune them on the map); the tunables'
  values (the owner's walks).

## Gate profile

`base`. Every scenario prints "as recorded" and every golden holds.

## Stop conditions

- A piece needs a change to shared movement, collision or navigation code (SH2's), or to PC's files.
- A test that looks wrong; a replay or golden that moves.
- The design cannot be built as SH0 wrote it: report the difference.

## F-number note

Take the next free F- and D-numbers across `main` and the branches in flight (docs/PROCESS.md). At SH0's writing,
F202–F205 were SH0's and PC held F199–F201.

Set the row to its end state on the branch.
