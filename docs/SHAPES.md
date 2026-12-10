# The shape system: the architecture design (SH0)

The design record of task SH0 (D31, D32; its brief is retired with this record). It designs the one geometry system
that every environmental object uses, before any of it is built. SH1 to SH4 build it, in that order, from the refined
briefs in docs/tasks/. The record changes no code, contract, version, golden or test on `main`.

Written 2026-12-03 on `main` `06aef66`. The measurements ran on the spike branch `spike/sh0-shapes` (pushed, never
merged; head `8911f0b`), which is `main` `06aef66` plus G0b's spike (`spike/g0b-shapes` `4997c50`) plus SH0's
additions. Apple M3 Max, Node 24. Each number names its command. The raw output is in `docs/sh0/` on the spike branch.
The crowd, the build times and the fingerprints of G0b's maps were re-run on `06aef66` (every G0b map gave the same
fingerprint as on G0b's base); the per-query costs of one obstacle are G0b's (docs/NATURAL_ENVIRONMENTS.md part 6),
not re-run.

**Assumes:** D31, D32; D1, D2, D8, D9, D10, D13, D25, D27 (PC), D30; WORLDGEN3D Q1–Q23 as amended by D31 and D32;
docs/NATURAL_ENVIRONMENTS.md parts 3, 4, 6, 8 and 9.

## Contents

1. In short
2. The requirements
3. The authoritative representation (3.8: the library as built, SH1; 3.9: the integration as built, SH2; 3.10: over
   and under as built, SH3; 3.11: the joins between parts as drawn, SF; 3.12: objects that change, as built, SH4)
4. Collision fidelity: the fit measure
5. Object identity and run-time change
6. Stacked surfaces and spaces
7. Compatibility with PC
8. Dependencies
9. Benchmarks
10. The contract change
11. The test ground
12. The switches
13. The briefs
14. Findings and decisions

## 1. In short

- **One object record, one part list.** Every environmental object is a **shape object**: a stable id, a category, a
  pose (a position on the lattice and a yaw) and a list of **parts** in the object's own frame. A part is one of four
  **forms**: an axis box, a turned box, a convex part, or an exact closed mesh. The part list is the collider, the
  navmesh's solid, the sight and shot blocker, the camera's obstacle and the base of the drawn shape. Terrain stays a
  height grid. This is G0b's alternative D, with the two changes D32 asks for.
- **Rotation never forces a more complex form.** A turned box stays Rapier's cuboid with a rotation. It is deterministic
  because its pose is hashed data and every corner comes from detmath, not because its corners lie on the lattice.
  Measured: the controller climbs a turned 0.45 m step to 0.450000 m exactly as an axis box, after one controller fix
  (section 3.3).
- **Exact meshes are allowed** where convex parts cannot keep an important spatial relationship. Navigation finds a
  mesh's inside column by column, so a non-convex mesh (an arch in one piece) works. Measured on a one-piece arch:
  walkable under and on top, nothing walkable inside. Budget: at most 4 exact meshes per map and 256 triangles each;
  they cost 4–5 times a convex part per body sweep.
- **Fit by function, not one tolerance.** Each object's tolerance follows from what a body does with it (stand on, walk
  against, take cover, shoot past, see past), the smallest Pokémon that meets it, and its size. Decoration that would
  snag movement lies inside the collider's envelope by rule.
- **Objects change at run time in step.** A change replaces the object's colliders in physics on the same tick
  (0.1–0.6 ms measured). Sight and shots read the same colliders, so they follow at once. Navigation rebuilds only the
  tiles the change touches, one tile per tick from a deterministic queue (about 5–11 ms a tile on today's 12.8 m tiles).
  The renderer and the camera follow an event.
- **Stacked surfaces need no new navigation.** The navmesh already holds layers. Measured on the stack yard: both
  arches route every width group under them and onto their tops.
- **PC is compatible.** PC decides Pokémon against Pokémon in the sim and moves every body through the one world mover.
  The shape system changes only the world's colliders behind that mover. No PC contract changes.
- **No new dependency.** Own code for hulls (exact integer hulls, G0b), no convex decomposition (generators author
  parts), no mesh simplification for collision.
- **The contract change is one `MODEL_VERSION` bump (3 → 4) in SH2.** Both goldens move once, planned. Every replay
  prints "as recorded": measured on the spike, 16 of 16.

## 2. The requirements

Every item of docs/NATURAL_ENVIRONMENTS.md part 9 ("The owner's answers" 1, 3, 5, 6; "The grilling of question 1"
G1–G8 and the refinements), and where this record meets it.

| Requirement (the owner's words, short) | Where met | Built by |
|---|---|---|
| Answer 1: collision closely corresponds to visible geometry; simplified where it keeps gameplay accuracy | 4 | SH1 (the measure), SH2 |
| Answer 1: irregular, compound shapes, slopes, overhangs, arches, openings, vertically overlapping geometry | 3, 6 | SH1–SH3 |
| Answer 1: one shared spatial representation for movement, projectiles, perception and spatial queries | 3.6 | SH2 |
| Answer 1: each interaction system applies its own rules from object properties and Pokémon capabilities | 3.1 (the kind flags, materials, states) | SH2, later steps |
| Answer 1: independent object identity; future changes to geometry, position and state | 5 | SH4 |
| Answer 1: procedural generation and reusable assets | 3.5 | SH1 |
| Answer 1: determinism and acceptable performance | 3.3, 9 | SH1–SH4 |
| Answer 1: independent of biome, art style and object category | 3.5 | SH1 |
| Answer 3: size-dependent traversal as a universal rule; main routes for every size; no squeezing mechanic | 6.3 | SH2, SH3 |
| Answer 5: the camera closer where geometry blocks it; clearance on primary routes and combat areas | 6.4 | SH3 |
| Answer 6: water and other volumes as a reusable volume representation | 3.7 (room kept) | the water step |
| G1: the spatial capabilities and gameplay behaviour; the test ground | 3, 6, 11 | SH2, SH3 |
| G2: identity, lifecycle, position, orientation, shape, state, removal; in sync; deterministic | 5 | SH4 |
| G2: categories (terrain, static decoration, interactive) as optimisation | 5.2 | SH4 |
| G3: no universal tolerance; by scale, size, function, cost; exact mesh where needed | 3.4, 4 | SH1, SH2 |
| G5, G7: SH1 outside PC's code; integration after PC is merged and validated; switches apart and together | 7, 12 | SH1, SH2 |
| G6: milestone walks; the test ground stays playable | 11, 13 | SH2–SH4 |
| G8: separate, coordinated art plan | docs/POOL_BASIN.md (unchanged) | EA2 |
| Refinement: collider by complexity, need and measured fit; rotation never forces a more complex one | 3.2, 3.3 | SH1, SH2 |
| Refinement: provisional performance targets, set by benchmarks | 9 | SH0, SH2–SH4 |
| Refinement: composition into larger formations | 3.5 | SH1 |
| Refinement: movable, destructible and transformable objects later, without building those mechanics now | 5 | SH4 |
| G4: the owner walks the yard and signs off before rocks, roots and water go into the pool basin | 11, 13 (the walks); docs/POOL_BASIN.md M5 and EA2f | SH2–SH4, EA2f |
| Refinement: validate with representative Pokémon of different sizes and supported movement capabilities | 11 (the validation set) | SH2, SH3 |
| Refinement: rock and root art prototypes before SH3; final pool-basin integration after the geometry is validated | 13; docs/POOL_BASIN.md (EA2d, EA2f) | EA2d, EA2f |

No requirement is out of reach within the targets (section 9). One provisional target moves: the run-time change
target, with its measurement (section 9.3).

## 3. The authoritative representation

### 3.1 The shape object

The space IR (src/world/ir.ts) gains one vocabulary item, the shape object. It replaces G0b's spike `IRShape` and
generalises today's `IRPiece` and `IRBlock` (they stay as they are; SH2 may express them as shape objects later, with no
fingerprint move).

```ts
// src/world/ir.ts
interface IRObject {
  id: string;                       // stable: the object's identity for its whole life (hashed)
  space: SpaceId;                   // the space whose floor its heights start from
  category: 'terrain' | 'static' | 'interactive';   // an optimisation hint only (5.2)
  at: [Lat, Lat];                   // its plan origin on the lattice
  yaw: number;                      // radians; any value; corners by detmath (3.3)
  shape: ShapeSource;               // where its parts come from (3.5)
  kind: 'solid' | 'foliage' | 'grate';   // Q15.4's flags: what it stops
  roles: { top: MaterialRole; side: MaterialRole; under?: MaterialRole };
  walk?: boolean;                   // its up-facing faces within the walk slope are navmesh
  states?: Record<string, ShapeSource | null>;    // later steps (Q10f, Q21): a part list per state; null: gone
  builder?: string;                 // presentation; never hashed (G1b answer 3)
}
type ShapeSource =
  | { gen: GeneratorId; params: Record<string, number>; seed: number }   // a generator writes the parts (3.5)
  | { parts: Part[] };                                                      // parts given directly (the test ground)
// a part, in the object's own frame: lattice cells, heights above its space's floor
type Part =
  | { form: 'box'; min: [Lat, Lat, Lat]; max: [Lat, Lat, Lat]; yaw?: number }   // yaw: a turned box (3.3)
  | { form: 'convex'; pts: [Lat, Lat, Lat][] }                                   // the exact integer hull (G0b)
  | { form: 'mesh'; pts: [Lat, Lat, Lat][]; tris: number[] };                    // closed, outward (3.4)
```

The object's world placement is a pose: its plan origin on the lattice and its yaw. Its parts are exact in its own frame
(integers). The pose is applied at `emit` with detmath, so the world coordinates are the same in every engine (D2), as
G1a's yawed placement already is (src/world/gen/build.ts reads `dcos`/`dsin`).

### 3.2 The form ladder: which collider a part gets

Four forms, from the cheapest. A part takes the lowest form that keeps its gameplay function within its fit tolerance
(section 4). The generator chooses it, never the author by hand, and the validator measures it.

| Form | Rapier collider | Choose it when | Per-query cost (Rapier, µs: ray, ball cast, cylinder cast) |
|---|---|---|---|
| axis box | cuboid | the part is a box at a quarter turn | 0.646, 2.253, 2.348 |
| turned box | cuboid with a rotation | the part is a box at any other yaw | 0.722, 3.028, 3.360 |
| convex part | convex hull | the shape is convex, or a few convex parts keep its function | 1.052–1.258, 3.188–3.906, 3.441–3.790 (8–26 points) |
| exact mesh | closed trimesh (`FIX_INTERNAL_EDGES`) | convex parts cannot keep a relationship the function needs (3.4) | 0.650, 15.694, 17.028 (the 16-point rock) |

(Costs: G0b's `scripts/g0b/shapecost.ts`, one obstacle; docs/NATURAL_ENVIRONMENTS.md part 6 "Collision cost".)

The criteria, in order:
1. **Geometric complexity.** A box is a box at any yaw. A convex shape is one convex part. A non-convex shape is a list
   of convex parts (a root system, a rock cluster, an arch) unless rule 3 applies.
2. **Gameplay need.** A part's form must keep every relationship its function needs: a walkable top within the stand-on
   tolerance, an opening within the pass tolerance of every class that must pass, a cover top within the cover
   tolerance (section 4).
3. **Measured fit.** When the convex parts needed to meet rule 2 exceed the part budget (8 parts an object, 32 points a
   part; G0b part 8), or a measured relationship still fails (an opening whose convex parts leave a seam the controller
   meets), the object may use one exact mesh. The exact-mesh budget is in 3.4.

### 3.3 Turned boxes

D32 removed G0b's "anything turned is a hull". A turned box stays a cuboid.

**Determinism without lattice corners.** A turned box's record is its own-frame box (lattice integers) and the object's
pose (a lattice origin and a yaw). The hash reads the model's collider record as today: `centre`, `half` and `yaw` as
f64 (src/world/hash.ts already hashes `BoxCollider.yaw`). Every reader that needs corners computes them with detmath
(src/core/detmath.ts `dcos`, `dsin`), the one cross-engine source of sines; no reader calls `Math.cos`. The physics
build sets the cuboid's rotation to the quaternion of half the yaw, from detmath. Rapier's deterministic build then
gives the same answers in every engine (D2). The corners are irrational, so nothing may assume they lie on the lattice:
- `emit`'s floor cut subtracts rectangles only (R13). It skips turned boxes. The navmesh's inside rule (G0b's
  cross-section marking) covers them instead, as it covers hulls.
- The controller's 64-bit path (ROADMAP F70) reads a turned box through its twelve triangles in 64-bit, the path hulls
  and meshes use. Its f64 axis bounds (`meta.lo`, `meta.hi`) stay for axis boxes only.

**The roll fix (F202).** The controller's step-up (the roll, src/physics/controller.ts `roll`) leaves out of its carry
only the axis boxes whose top lies within the step. Any other solid stops the carry at its face, so no body steps onto a
turned box, a convex part or a mesh, however low. G0b saw it as a Tiny that "rolled 0.30 m up" a 0.70 m block. The
spike gives every solid part a top (its highest vertex) and leaves out of the carry every part whose top lies within the
step. Measured (`npx tsx scripts/sh0/stack.ts`, docs/sh0/stack.txt):

| Body | Onto an axis 0.45 m step | Onto a turned 0.45 m step, before the fix | After the fix | Into a turned 1.20 m box |
|---|---|---|---|---|
| Tiny (r 0.30) | top, feet 0.450000 m | stopped at the face, feet 0.143 m | top, feet 0.450000 m | stopped, feet 0.000 m |
| Medium (r 0.46) | top, 0.450000 m | stopped, 0.000 m | top, 0.450000 m | stopped, 0.000 m |
| Extra Large (r 0.88) | top, 0.450000 m | stopped, 0.000 m | top, 0.450000 m | stopped, 0.002 m |

The fix keeps terrain out (terrain is not a solid part), so it changes nothing on shipped maps: every replay scenario
printed "as recorded" with it (16 of 16, `npx tsx scripts/checksum.ts all`). SH2 builds it in `src/physics/`, after PC
merges (D32 item 5).

### 3.4 Exact meshes

D32 allows exact mesh collision "where simplified geometry cannot preserve important spatial relationships".

**When.** Only by rule 3 of 3.2: the generator records why (the relationship and the failed convex alternative), and the
validator's class C report lists every exact mesh with its reason.

**The inside.** Recast fills no solid, so navigation must mark a solid's inside as not walkable (R13, F166). G0b marks a
convex solid by its horizontal cross-sections; a non-convex mesh has non-convex sections. The spike marks a closed mesh
column by column instead: a vertical line at each navmesh cell meets the mesh an even number of times, and each (enter,
leave) pair is an inside run; a span whose floor lies in a run is not walkable, except the top surface itself. Runs that
repeat along a row merge into one mark. Measured on the stack yard's one-piece arch (a U profile 8 m wide, legs 1.5 m,
clear 5.0 × 2.8 m, top at 3.6 m; docs/sh0/stack.txt):

Every probe of docs/sh0/stack.txt: `NavWorld.locate` at the point, with the feet at the height given, within 0.05 m in
plan; the result is the height of the polygon found, read from its vertices (the same for narrow, large and XL unless
shown).

| Probe (feet height) | Wanted | Found | Reading |
|---|---|---|---|
| mesh arch: under, floor (0) | walkable | polygon at 0.02 | conclusive: walkable under |
| mesh arch: top (3.6) | walkable | polygon at 3.29 | a top polygon exists; its height reads 0.31 m low (the read error of F204) |
| mesh arch: inside a leg, floor (0) | none | none | conclusive: the column runs mark the leg's inside |
| mesh arch: inside the lintel (3.2) | none | polygon at 3.29 | not conclusive: `locate` takes the nearest floor within the layer tolerance (2 m), here the top's polygon; no polygon lies at the lintel's inside, but the probe cannot show it |
| mesh arch: top over a leg (3.6) | walkable | polygon at 3.62 (XL: none, eroded at the edge) | conclusive |
| parts arch: under, floor (0) | walkable | polygon at 0.02 | conclusive |
| parts arch: top (3.6) | walkable | polygon at 3.29 | as the mesh arch's top |
| parts arch: inside a leg, floor (0) | none | none | conclusive: the cross-sections mark it |
| turned 0.45 m step: top (0.45) | walkable | polygon at 0.02 | not conclusive: the step lies within the navmesh's climb (0.6 m), so its top and the floor round it form one region, and the polygon's vertices are on the floor |
| turned 0.45 m step: floor inside (0) | none | polygon at 0.02 | not conclusive, for the same reason |
| turned 1.2 m box: floor inside (0) | none | only the top's polygon, at 1.22 | conclusive: had a floor polygon remained, `locate` would have chosen it (0.02 from the feet against 1.22) |

So the column runs (exact meshes) and the cross-sections (convex parts) are shown to mark a leg's inside, and the
turned-box inside rule rests on the 1.2 m box alone. SH2's test that no navmesh polygon lies inside a part (its scope 5)
checks every part directly, polygon by polygon, instead of by `locate`.

**Cost and budget.** A closed mesh costs 4–5 times a convex part per body sweep and triples the resolver's p95 at 212
meshes (G0b). Navigation cost with the column marking: section 9.2. The budget: at most 4 exact meshes per map, at most
256 triangles each, and none on a required route's walkable surface unless its fit report passes. Class C enforces it.

### 3.5 Composition and generators

A **generator** is a pure function `(params, seed) → Part[]` in a registry (src/world/shapes/, new in SH1). It knows
geometry, never a biome, an art style or an object category. The first set, from the test ground's needs and G0b's yard:

| Generator | Writes | Used for |
|---|---|---|
| `box` | one axis or turned box | blocks, steps, slabs, ruins |
| `wedge` | one convex part | ramps, slopes, terrace edges |
| `rock` | one convex part of 10–30 points on rings, seeded | boulders, stepping stones, scree |
| `slab` | one convex part, a thick plate with a seeded outline | overhangs, shelves, lintels, bridges |
| `chain` | convex parts along a centreline (a curve of lattice points) with a profile | roots, root arches, logs, tunnel shells |
| `cluster` | several generators' parts, placed by a seeded pattern inside a footprint | rock clusters, root systems |
| `terrace` | convex parts for plateaus with irregular edges, steps and ramps between | terraces, worn stairs |

A **formation** is a generator whose output is other generators' parts (`cluster`, `terrace`, a root system that is a
`chain` with branches). Formations nest. Every output is lattice parts in the object's frame, so a formation is
deterministic by construction: integers in, integers out, seeds from the `cover` stream (Q19.2). Category and art never
enter a generator: a `rock` part list is the same whether the map's biome is a meadow or a cave, and EA2d draws it.

The **one shape source** rule (docs/POOL_BASIN.md "Shared rules"): the drawn form starts from the same parts. Art adds
detail inside the fit envelope only (section 4.3).

### 3.6 Who reads it

| Reader | What it reads | What changes from today |
|---|---|---|
| Physics (src/physics/world.ts) | one collider per part: cuboid, rotated cuboid, convex hull or closed trimesh; the kind flags | yawed cuboids built (today refused); hulls; closed meshes |
| The controller (src/physics/controller.ts) | 64-bit triangles for every non-axis solid; each solid part's top | the roll reads any solid's top (F202) |
| Navigation (src/nav/build.ts) | the parts as solids; the walkable faces as navInput; the inside rule (cross-sections for convex parts and turned boxes, column runs for meshes) | the inside rule (new); per-object tile invalidation (5) |
| Sight and shots (src/world/sight.ts through physics) | the colliders, `blocksShots`, `blocksSight` | nothing: the same Rapier queries |
| The camera (src/render/rigworld.ts) | the lens probe casts against the colliders; `PropIndex` for the roles the lens passes | `PropIndex` reads parts, not boxes only (F165); its turned boxes already work |
| The renderer (src/render/world3d/) | the builders draw from the part list; `cutBetween` cuts between any two convex point sets | builders per form; an object node per interactive object (5.2) |
| The hash (src/world/hash.ts) | the objects (id, category, pose) and their colliders | objects added; hulls and meshes hashed as positions and indices |
| The sim | object ids in events; the kind and material per collider | the run-time change command (5) |

### 3.7 Room kept for later steps

- **Volumes (D31 item 6).** A volume is a list of convex prisms (a convex plan polygon between two heights: a convex part
  extruded), with a rule. Liquids keep one flat level; the bed is the terrain or parts under it. The water step designs
  it on the same `Part` type; SH0 reserves `IRObject.kind` values `volume:liquid`, `volume:screen` and the rest for it
  and changes nothing now.
- **States (Q10f, Q21).** `IRObject.states` holds a part list per state. SH4's "change shape" uses the same path as a
  state change.
- **Fit, cover and access reports.** The map checker's reports (D31 items 2 and 3) read the fit measure of section 4
  and the judges of C4. Nothing here closes them off.

### 3.8 The library as built (SH1)

SH1 (2026-12-03) built the parts of sections 3 and 4 that stand alone, in new files. Nothing in the game calls them
yet; SH2 wires them into `build`, `emit`, physics and navigation. Tests: `tests/shapes.test.ts`,
`tests/shapefit.test.ts` (fixture `tests/fixtures/shapecases.ts`).

| File | What it holds |
|---|---|
| src/world/shapes/parts.ts | the `Part` union, `Pose`, a part's own-frame triangles, its world triangles (f64, metres) and the controller's 64-bit triangle soup |
| src/world/shapes/hull.ts | the exact integer hull, its typed failures, the hull's column section |
| src/world/shapes/mesh.ts | the closed-mesh check, the exact-mesh budget, the inside runs |
| src/world/shapes/forms.ts | the form choice, the budget report, a part's planes, the small-part rule |
| src/world/shapes/generators.ts | the registry: `box`, `wedge`, `rock`, `slab`, `chain`, `cluster`, `terrace` |
| src/world/shapes/fit.ts | the fit measure and the tolerance formula |
| src/rules/worldshapes.ts | `SHAPE_RULES`: the budgets, the fit measure's terms and sampling, the small-part rule |

Where the build differs from, or settles, the design above:
1. **The tunables file is `src/rules/worldshapes.ts`**, not `src/rules/shapes.ts`: that file already holds the
   species body shapes (the measurement axis, docs/SIZING.md). The budgets (3.2, 3.4) live there too, beside the fit
   terms. SH2 wires `SHAPE_RULES` into `defaultRules` as `rules.shapes`.
2. **A mesh part carries its reason:** `{ form: 'mesh'; pts; tris; why }`. The form choice refuses a mesh without one
   (3.2 rule 3), so class C can list every exact mesh with its reason. The other forms are as in 3.1. A turned box turns
   about its own plan centre.
3. **The hull's range:** every coordinate within ±65,536 cells (3.3 km). Inside it every product is an exact integer
   (a face offset is at most 24 × 65,536³ < 2^53). A point outside it is refused (`out-of-range`), beside
   `off-lattice`, `too-few` and `coplanar`.
4. **Quarter turns:** the form choice turns a box at a quarter turn into an axis box when its new corners stay on the
   lattice (its plan extents have the same parity), and keeps the yaw otherwise. Points whose hull is an axis box
   become a `box`.
5. **Generator parameters are in lattice cells** (any number; outputs are rounded), angles in radians. Every random
   choice comes from `new Rng(seed)` with the seed the caller draws from its own stream; a formation draws its
   sub-generators' seeds from its own Rng. `chain` takes a straight line with a sideways bend, an upward arch, a seeded
   wobble and seeded branches (each branch a two-segment chain to the ground); `cluster` places rocks; `terrace` steps
   up along +z, with an optional ramp.
6. **The inside runs** count a line through an edge or a vertex once: the plan point is taken as moved by (ε, ε²) and
   each edge is read in one canonical vertex order, so both triangles of an edge agree bit for bit. An open mesh
   throws. On a convex hull the runs equal the hull's column section (`hullColumn`, from its planes); tested on rocks.
7. **The fit measure takes the bodies' numbers from the caller** (`FitBodies`: the smallest standing height, the
   smallest radius that reaches the faces, the cover room = the keep-away less the class's eye-to-top margin, the reach,
   the combat heights, the walkable normal), so it duplicates no envelope tunable; SH2 fills it from the envelope.
   `shootPast`'s size term is the cover room, as `takeCover`'s (4.2 names none for it). `seePast`'s tolerance is the
   share alone. A shot only one shape stops reads ±Infinity; a face whose drawn surface is beyond `fit.reach` reads
   +Infinity. Faces inside another part are not sampled. The drawn shape is a closed mesh or the parts grown by an
   offset (an exact mesh cannot be grown: give its drawn mesh).
8. **The small-part rule's support** is the box or convex part with the highest top under the part's plan centre that
   is below the part's own top (a part may sit buried in it). A part with no support part (on the ground) is never
   dropped: the ground is not a part. "Inside the envelope" is every vertex inside the support's planes moved out by
   the object's tolerance.

**Decided without asking in SH1 (D10).** Each can be undone without moving a recorded decision, a contract or a shipped
baseline (nothing in the game reads the library yet), and each has a test.
1. **The tunables file `src/rules/worldshapes.ts`.** Alternative: append to `src/rules/shapes.ts` (mixes the species
   body shapes with world geometry). Criterion: no import of the species shapes file changes; typecheck. Covered by
   `npm run typecheck`.
2. **The budgets in `SHAPE_RULES.budget`** beside the fit terms. Alternative: constants in the library (tunables belong
   in src/rules/, CLAUDE.md). Criterion: every budget check reads the rules object. Covered by the budget tests of
   `tests/shapes.test.ts`, on a test-local rules object.
3. **`MeshPart.why`, required.** Alternative: the reason only in the form choice's report (lost once the part is
   stored). Criterion: a mesh without a reason is refused. Covered by "form choice: the lowest form ...". SH2 decides
   whether it is hashed.
4. **The hull's range, ±65,536 cells.** Alternative: no range (the spike's): a far point could overflow 2^53 silently.
   Number: a face offset is at most 24 × 65,536³ ≈ 6.8e15 < 2^53 ≈ 9.0e15. Covered by the `out-of-range` case of
   "hull: coplanar, collinear, ...".
5. **Generator parameters in lattice cells, seeded by `new Rng(seed)`.** Alternative: metres, with the lattice passed
   to every generator (a conversion and a rounding per parameter). Criterion: integers out, byte-identical across two
   runs and two processes. Covered by "generators: every one gives lattice parts ..." and "generators: the same params
   and seed ...".
6. **The inside runs' rule for lines through edges and vertices:** the (ε, ε²) move and canonical edge order.
   Alternative: the spike's 1e-7 offsets (an offset can still land on an edge of a mesh posed off the lattice).
   Criterion: every line through the arch's edges and vertices pairs its crossings; a rock's runs equal its hull's
   column within 1e-9. Covered by the two "inside runs" tests.
7. **The fit measure's bodies from the caller (`FitBodies`).** Alternative: duplicate the envelope's numbers in
   `SHAPE_RULES` (two sources for one number). Shoot past's size term is the cover room (4.2 names none). Criterion: the
   tolerance is the smallest term, under the cap, over the floor. Covered by "fit: the tolerance is the smallest ...".
8. **The small-part rule's support and envelope** (item 8 above). Alternative: plan bounding boxes (they overstate a
   rock's envelope and would drop parts outside it). Criterion: a low part inside the grown support drops; on the
   ground, or outside the envelope, it stays. Covered by "small parts: ...".

### 3.9 The integration as built (SH2)

SH2 (2026-12-03) wired the library into the game, behind the shape switch (section 12), and built the test ground's west
half (section 11). Tests: `tests/shapeworld.test.ts` (build, emit, hash, the backstops over parts, the skins, the
switch's map test), `tests/shapeground.test.ts` (physics, F202, navigation's inside rule, the lens, the switch with PC's,
the validation set). Reports: `scripts/shapebench.ts`, `scripts/shapejudges.ts`, `scripts/shapefit.ts`; the watch
`npx tsx scripts/stuckwatch.ts mesh:shapeground 3` (the gate `stuckwatch-shapes`; its `--physics` and `--nav` went at X1b-3).

| Reader | Where | What it does now |
|---|---|---|
| The IR | src/world/ir.ts | `IRObject` (3.1) and `ShapeSource`; `SpaceIR.objects`; a marker or station `on` an object stands on its top |
| `build` | src/world/gen/build.ts | an object's parts from its generator or as given; the form budgets, a closed mesh with its reason, the map's mesh budget; the small-part rule's drops; one `part` piece per part |
| `emit` | src/world/gen/emit.ts | one collider per part by form, naming its object; walkable faces as navInput; render faces by role; `WorldModel.objects` (pose, collider run, nav tiles); the step band and the point-wise clearance over parts |
| The model | src/world/model.ts | `HullCollider`, `TrimeshCollider.closed`, `BoxCollider.yaw` honoured, `Collider.object`, `WorldModel.objects`; `MODEL_VERSION` 4 |
| The hash | src/world/hash.ts | a collider's object, the closed flag, hulls as positions and indices, the objects after the breakables |
| Physics | src/physics/world.ts | turned cuboids, hulls, closed meshes; 64-bit triangles for every non-axis solid; each solid part's top for the roll; no ground-ray reuse over a part |
| The controller | src/physics/controller.ts | F202: the roll leaves out every solid part whose top lies within the step |
| Navigation | src/nav/build.ts | the inside rule: cross-sections for convex parts and turned boxes, column runs for closed meshes |
| The camera | src/render/rigworld.ts | `PropIndex` reads hulls and closed meshes (F165); a turned box tested in its own frame |
| The renderer | src/render/world3d/builders.ts | the `part` skin and its builder `part-solid` (`SHAPE_BUILDERS`): any form drawn from its own faces, today's plain look |
| The switch | src/sim/run.ts, src/main.ts | `rules.world.shapes` (`?shapes=1`); `needsShapes` (src/world/gen/index.ts) refuses a map with any part other than an axis box where a run or the page loads it |
| The tunables | src/rules/defaults.ts | `rules.shapes` from `SHAPE_RULES` |

Where the build differs from, or settles, the design above:
1. **Rapier turns a box the other way from the model unless told.** The model's yaw turns +x toward +z (a corner is
   centre + (lx cos − lz sin, lx sin + lz cos)); that is a right-handed turn about +y by −yaw, so the cuboid's quaternion
   is (0, sin(−yaw/2), 0, cos(yaw/2)). The spike used +yaw/2: its cuboids were turned against the model's corners, which
   the straight step of 3.3 did not show. Found on the test ground's worn stair (a body stopped 4.6 cm short of a
   turned step's model edge); `tests/shapeground.test.ts` pins the agreement at the four corners.
2. **The enemies' ground-ray reuse** (sim/enemy3d.ts, the owner's ray budget of 2026-11-27) reuses a box's exact top while
   a walker stays on the same flat polygon over that box's plan. A part standing on the floor box broke that: a walker
   crossing the 0.45 m ledge kept the floor's height and clipped 0.45 m into it. `boxPlanHas` now answers false over the
   plan bounds of any part that overlaps the box, so the walker casts again there. No shipped map has parts: every replay
   as recorded.
3. **The backstops over parts.** The step band at every walkable part region's rim compares the rim with the walkable
   surface a body would step to beyond it (5 cm out in plan, the nearest in height that no solid buries); a rim under
   another solid, or a steep side whose floor lies inside the rock, is no contact. The point-wise clearance runs under
   every overhead part (one whose lowest point is above its floor) on a 0.25 m grid. The top ladder and the gap rungs
   are not applied to parts (D31 answers 2 and 3). One consequence: a slope or a stair between two levels sweeps every
   rise up to its height along an open side, so it needs walls beside it, as a ramp has cheeks (F213).
4. **The test ground's numbers** (section 11) that the backstops refuse were changed: the 0.70 m ledge is 0.80 m (a wall
   to every walker, a jump: still), the overhang is 2.0 m clear (the `large` rung), not 2.4 m, and its slab is level; the
   slope and the stair have walls beside them. The boulder's flattened top is the `rock` generator's own top cap: the
   player stands on it (every hero of the validation set), but after erosion it is under Recast's smallest region, so
   no group's navmesh reaches it (F211). The hollow under the drop (1.2 m below the ground, so the drop from the top
   terrace is 3.6 m) has a ramp back up between cheeks.
5. **`WorldModel.objects` is optional** (absent: none), so the tile adapter and the test fixtures that build a model by
   hand need no change; every reader takes absent as empty.
6. **The validation set's glider** is Charizard (the hero pick's first glider, `glider` from its legacy flying flag).
7. **`cutBetween` is not called for parts.** The brief's scope 7 names it; today's plain look draws each part's own faces
   (the fit measure reads 0.000 on every object, 9.4), so nothing is cut. `cutBetween` (src/render/world3d/solid.ts)
   already cuts any convex point set, so the concept builders can cut a part's faces when the art needs it (EA2d), with
   no change to it.

**PC (section 7), read on `main` at `094eb07`:**
1. `moveBodyBy` passes `stepUp` to the mover, and a shove becomes the other body's knockback, which its next ordinary
   move carries through the mover: a shoved body steps onto a low part as a walking body does (F202 measured on turned
   boxes, axis boxes and hulls alike).
2. A shove or a jump under an overhang: the controller's ceiling cut stops the body at the part's underside (tested
   under a slab 2.0 m up).
3. The crowd with both switches on: section 9.4.
4. PC's soft spacing in narrow passages, with the crowd of 120 (`npx tsx scripts/stuckwatch.ts mesh:shapeground 3
   --physics rapier --nav navmesh`, and again with `--collide mass`): PC off, no stuck player or enemy; PC on, no stuck
   enemy over 9,053 enemy-seconds and no TRAPPED, but 8 player episodes pinned by the crowd (5 s with under 2 m walked,
   every one with a way out): solid bodies hold the player in a crowd, which is PC's own question for the owner ("Do
   crowds jam?"), not the shapes'.
5. PC changed no file in `src/physics/`.
No fault in PC's shared contracts.

**Decided without asking in SH2 (D10).** Each can be undone without moving a recorded decision, a contract other
systems read, or a shipped baseline (no shipped map has a part; every replay as recorded), and each has a test or gate.
1. **The test ground's changed numbers** (item 4): 0.80 m for the 0.70 m ledge, 2.0 m for the 2.4 m overhang, walls
   beside the slope and the stair, the hollow at −1.2 m with a ramp. Alternative: the brief's numbers, refused by the
   backstops it asks for (scope 3). Criterion: every map passes `emit`, worldcheck and the watch. Covered by
   `tests/shapeworld.test.ts` ("the test ground ...") and the `worldcheck` gate.
2. **The band over parts against the surface 5 cm beyond the rim** (item 3). Alternatives: at the rim itself (an open
   ambiguity at every boundary), or rectangles only (misses every part). Criterion: a 0.70 m ledge and an open-sided
   slope are refused, 0.45 m, 0.80 m and a slope between walls pass. Covered by "shape objects: emit's backstops ...".
3. **An overhead part is one whose lowest point is above its floor**, clearance on a 0.25 m grid. Alternative: every
   part's column (a rock's 2 % bulge at its base would read a clearance a few centimetres high). Criterion: a slab 2.4 m
   up is refused, 2.0 m passes. Covered by the same test.
4. **The small-part rule's envelope is the walk-against ceiling** (`rules.shapes.fit.ceiling.walkAgainst`, 0.05 m).
   Alternative: the object's own tolerance from the fit measure (needs the bodies at build). Criterion: a thin part inside
   its support's grown envelope is dropped (drawn, no collider, counted); on the ground, or outside the envelope, it
   stays; no part of the test ground drops (on the lattice only the thinness term can drop one: F214). Covered by "shape objects: the small-part rule ..." in
   `tests/shapeworld.test.ts`.
5. **`WorldModel.objects` optional** (item 5). Alternative: required, which edits a test fixture outside section 10's
   list. Covered by typecheck and `tests/shapeworld.test.ts`.
6. **Stations `on` objects** (the IR's `on`): the top over the station's plan point, rounded up to the lattice.
   Alternative: stations only on space floors (no station on a terrace). Covered by "a marker or station `on` ...".
7. **The part builder in its own list `SHAPE_BUILDERS`.** Alternative: in `MESH_BUILDERS`, whose test asks that the range
   uses every entry. Covered by "presentation: the part skins ...".
8. **The ground-ray reuse fix** (item 2). Alternative: no reuse on maps with parts (more rays everywhere). Criterion:
   F120's 6 cm clipping limit on every pursuit of the test ground. Covered by the `worldcheck` gate and "physics: the
   enemies' ground-ray reuse ...".
9. **The watch on mesh maps** (`mesh:<map>` in scripts/stuckwatch.ts) and its gate `stuckwatch-shapes` in the `world`
   profile. Alternative: worldcheck's walkers alone (no live crowd). Criterion: 0 TRAPPED.
10. **No navmesh polygon inside a part, within the climb.** The polygon-by-polygon test of scope 5 refuses a polygon
   point inside a part more than the navmesh's climb (0.6 m) under the part's top there. Alternative: no tolerance, which
   3.4 found inconclusive for a part within the climb (a 0.45 m step joins the floor round it in one region, whose
   polygon reads its height from vertices on either). Criterion: with the inside rule off the test fails on a turned
   1.2 m box and a hull (checked); with it on, every polygon of every group passes on a yard of every form and on the
   test ground. Covered by "navigation: no navmesh polygon lies inside a part ..." in `tests/shapeground.test.ts`.

The switch's page parameter `?shapes=1` shares its name with G1c's dev parameter `shapes=<language>`; `1` is no
language, so the two never meet, but one page cannot take both: F212, not a decision.

### 3.10 Over and under as built (SH3)

SH3 (2026-12-03) built the test ground's east half (section 11) and stacked spaces in the IR (6.2), behind the same
switch. Tests: `tests/shapestack.test.ts` (polygons, formed spaces and the minimum solid, F204, routes on both levels,
size-dependent passage, sight and shots between levels, the bridge's dummies). Reports: `scripts/shapejudges.ts` (the
east half's openings added), `scripts/shapecam.ts` (the camera's clearance and pull-in, 6.4), `scripts/shapebench.ts`
(unchanged). Measurements: 9.5.

| Reader | Where | What it does now |
|---|---|---|
| The IR | src/world/ir.ts | `IRSpace.formed` (a space whose floor and ceiling are shape objects' surfaces) and `IRSpace.poly` (a formed space's footprint polygon inside its rectangle) |
| `build` | src/world/gen/build.ts | a formed space builds no floor, roof or wall and takes no part in nesting; its polygon is simple, on the lattice and spans its rectangle; it lies in a space that is not formed; two formed spaces whose footprints overlap have disjoint [floor, ceiling] intervals; no portal, link, block, archetype piece, terrain or enclosure in one; a station in one lies inside its footprint |
| Polygons | src/world/gen/poly.ts (new) | exact simple-polygon tests on lattice integers: inside (strict on edges), overlap, the fault of a polygon |
| `emit` | src/world/gen/emit.ts | a formed space's polygon is its model footprint; it has no surface cells and cuts none; `stackSolid`: for every two formed spaces whose footprints overlap, on a 0.25 m grid over the overlap, the solid run under the upper floor is at least `rules.gen.slab` (0.6 m, Q5.3's slab read as the minimum solid, G0b C2) and lies over the lower floor |
| The model | src/world/model.ts | `footprintBox` (a footprint's bounds); `dress.ts`, `present3d.ts` and `envplace.ts` (EA2c's, after the rebase) read it instead of the rectangle's corners 0 and 2 |
| The gates | src/world/gen/gates.ts | a size-gated formed space exempts only the polygons between its floor and its ceiling from "no pits" (one layer) |
| Navigation | src/nav/world.ts | `layerOf`: locate's floor tolerance on a map with stacked air spaces is at most the least floor-to-floor gap less `rules.nav.layerStack` (0.61 m); every shipped map keeps `rules.nav.layer` (2 m). The owner's answer: "Keep the fix" (2026-12-03, F234) |
| Targets | src/rules/targets.ts, src/sim/targets.ts, src/sim/enemies.ts | a target's optional `y`: the height it is put down from (the surface at or under it), so a dummy stands under the bridge; `spawnEnemy`'s optional `ref`, absent as before |
| The hash | src/world/hash.ts | `requirementsStamp`: an authored map's requirements stamp, the hash of its stations' checked fields (Q19(d)); `scripts/worldhash.ts` records it beside every golden, `tests/worldhash.test.ts` checks it |

Where the build differs from, or settles, the design and the brief:
1. **The arch is 3.70 m clear, not 3.0 m, and the tunnel 1.45 m, not 1.6 m.** The point-wise clearance (3.9 item 3)
   refuses a clearance within the keep-away of a body: 3.0 m lies inside Extra Large's 2.21–3.57 m, 1.6 m inside
   Large's 1.56–1.84 m. 3.70 m keeps "room under it for every class"; 1.45 m keeps "Tiny to Medium pass". The crest
   is 0.6 m thick (the minimum solid), so its top is 4.30 m.
2. **The crest is a slab on two tapered root legs, and the tunnel two walls and a roof, not `chain` profiles.** A
   chain's profile is a regular polygon of `sides` points: its underside sweeps every height from the floor to the
   top, which the point-wise clearance refuses over walkable ground, and a flat walkable top 1.6 m wide needs a hexagon
   2.8 m thick. A chain profile parameter (a flat top and underside) would let roots be crests (F238).
3. **The arch and its roots take the `rock` roles.** The lens passes `trunk`, `cover` and `foliage` props (F165), so a
   root drawn as a trunk would let the camera through the arch and the bridge.
4. **The bridge's underside is 1.40 m clear.** Its top is 2.0 m over the lower path (F204's case) and its solid is the
   0.6 m minimum, so only the narrow group passes under it; Large and Extra Large cross it or go round.
5. **The west terrace runs from z 6.5 m, not 3 m.** From 3 m (or 6 m) the navmesh joins a 7 m strip of the flat top
   and the slope into one polygon across the tile seam at z 5.6 m, and that polygon's vertex average lies inside the
   slope's wedge, which `tests/shapeground.test.ts` refuses (F235).
6. **No `refuse` on the tunnel's station.** Class A's refusal routes to the goal snapped up to `rules.nav.goalSnap`
   (4 m); a Large polygon 2 m outside the tunnel's wall meets it. The refusal is checked by the judges and by
   `tests/shapestack.test.ts` (no floor polygon of Large or Extra Large in the tunnel or under the bridge) (F236).
7. **The judges' corridor.** `scripts/shapejudges.ts` reads a group as routed through an opening also when its navmesh
   has a polygon within the climb of the ground at every 0.25 m of the straight line: the field's distance over the open
   field's large polygons read the straight walks under the arch and through the tunnel as 8 m longer than they are
   (F239).
8. **F204 found a swap, off the navmesh.** On every point where the narrow group has its own polygon, `locate` keeps
   the agent on its level, on the bridge, under it, on the crest and under it (tested). Where the polygon is eroded
   (0.5 m beside each wall under the bridge), feet found the deck 2.0 m over them, with the 2 m layer tolerance: 361 of
   2,301 samples (the narrow group, feet at the ground, every 0.05 m under the bridge: x 16.05–18.95 by z 7.05–8.95);
   1,083 of 6,903 with feet also 0.3 and 0.6 m up. With `layerOf` (1.39 m on the test ground): none. On the slopes the
   worst floor read is 0.668 m (a polygon reads its floor from its vertices, F78): own level, half the least gap away
   at most (tested), but a slope directly under a deck 2.0 m up could still swap (F234).

**Decided without asking in SH3 (D10).** Each can be undone without moving a recorded decision, a contract other
systems read, or a shipped baseline (every replay prints as recorded; the range's fingerprints hold), and each has a
test or gate.
1. **Formed spaces as two optional IR fields** (`formed`, `poly`). Alternatives: stacked spaces in the kit with their
   own slabs (G2a's design, F149; every stack a 0.6 m box, no root or rock between), or no spaces for the east half (the
   brief's scope 2 asks for them). Criterion: the stacked pairs build and measure 0.6 m of solid; overlapping intervals
   and a thin solid are refused. Covered by the formed-space tests of `tests/shapestack.test.ts`.
2. **The minimum solid on a 0.25 m grid, the run under the upper floor.** Alternative: the nominal interval only (no
   check that the solid exists). Criterion: a 0.45 m deck fails at 0.450 m; a top space past the deck is measured only
   over the overlap. Covered by "formed spaces: the solid between two stacked spaces ...".
3. **Formed spaces have no surface cells.** Alternative: cells at the formed floor (stacked cells over the field's;
   the parts' surfaces carry no cells yet, I4 decides). Criterion: the field keeps all 576 of its cells under a deck.
   Covered by "formed spaces: two stacked by interval ...".
4. **The test ground's numbers** (items 1, 4, 5 and the layout of section 11's east half). Alternative: the brief's,
   refused by the backstops the brief keeps. Criterion: `emit`, worldcheck and the watch pass. Covered by the
   `worldcheck` gate and `tests/shapestack.test.ts`.
5. **A target's `y`.** Alternative: a second marker kind for lower targets. Criterion: the two dummies stand at 0 and
   2.0 m at one plan point; every replay as recorded. Covered by "the test ground's targets ...".
6. **The authored map's requirements stamp** (`requirementsStamp`). The test ground's golden moves with its new half,
   and the version rule (scripts/hashrule.ts, Q19.6(b) as adjusted by (d)) accepts a moved golden with a version bump
   or a changed stamp. Alternatives: bump `WORLD_VERSION` (moves the range's goldens for a map the range does not
   contain), or edit the rule (an owner rule). The stamp hashes what the gates check (the stations' ids, spaces, plan
   points, objects, reach, refuse, needs, waits), so it changes exactly when the map's requirements change. Criterion:
   every golden record's stamp equals the map's (the range's two stamps recorded with unchanged fingerprints, which the
   rule calls no map change). Covered by the two stamp tests of `tests/worldhash.test.ts`. *Not a D10 choice after all
   (review round 1: it redefines the stamp that WORLDGEN3D Q19(d) defined for generated maps, to meet the owner's CI
   rule), so it was asked: the owner's answer (2026-12-04): "Keep the spot record (Recommended)". A planned edit that
   changes which spots must be reached or refused counts as justified; moving walls with no spot changed still needs a
   version bump.*
7. **`layerOf` from the model's spaces** (owner's answer to F204 above: keep). Alternatives: the detail mesh (the wasm
   fails, F78), an asymmetric tolerance for every map (moves the navmesh replays). Criterion: no feet under the deck
   reach it; the range and range-slice keep 2 m. Covered by the F204 test.
8. **The judges' corridor** (item 7). Alternative: a larger detour allowance (would hide real round routes). Criterion:
   the tunnel reads narrow through and Large and Extra Large round; the overhang's reading unchanged. Covered by the
   size-passage and route tests of `tests/shapestack.test.ts`, which pin the same navmesh facts the corridor reads (the
   narrow group's floor polygons through the tunnel and under the arch, none of Large or Extra Large in the tunnel or
   under the bridge); the judges themselves are a report.

### 3.11 The joins between parts as drawn (SF)

SF (2026-12-06) fixed the flicker of the owner's walk 2 (2026-12-04): "When I rotate the camera, the areas where the
bridge connects to other surfaces appear to flicker or change colour." Brief: docs/tasks/SF.md. Tests:
`tests/partjoins.test.ts`. Code: `src/render/world3d/joins.ts` (`partJoins`), read by `presentationParts`
(src/render/world3d/present3d.ts) and drawn by `part-solid` (src/render/world3d/builders.ts). The rule's data:
`PART_JOINS` (src/rules/styles/builders.ts).

**The cause.** Two parts that overlap or touch were each drawn as their whole closed solid. Where a face of one lies on a
face of the other, facing the same way, both are drawn at one depth, and the depth test picks either from frame to frame
as the camera moves. On the test ground (SH2's and SH3's halves) four joins put two colours at one depth:

| Join | The two parts | The shared top |
|---|---|---|
| the root bridge's west end | `bridge` (path) on `west-terrace` (ground), the deck running 0.5 m into it | 1.0 m² at 2.0 m |
| the root bridge's east end | `bridge` (path) on `east-terrace` (ground) | 1.0 m² at 2.0 m |
| the arch's crest | `arch` part 2 (rock) on `arch-terrace` (ground) | 0.8 m² at 4.30 m |
| the worn stair's top step | `stair` part 3 (path) on `terraces` part 1 (ground) | 3.45 m² at 2.4 m |

Further same-colour faces were drawn twice (cliff on cliff: the terraces' two levels, the slope walls against the east
terrace): no colour change, the same fault. Faces inside another part (the deck's ends inside the terraces, the legs' tops
under the crest) were drawn too, hidden. No cause outside the world's builders: the depth buffer and the shaders are not
involved (the frames below change only where two parts meet).

**The rule**, for every two parts P and Q whose solids are convex (every form but a closed exact mesh):
1. The piece of a face of P that lies inside Q, or on Q's boundary, is not drawn (a closed solid: two parts pressed face
   to face hide both faces).
2. Where a face of P lies on a face of Q that faces the same way, exactly one is drawn: the **larger solid's**
   (`PART_JOINS.winner = 'larger'`; ties go to the lower skin id). A smaller part reads as set into the larger one: the
   bridge's path ends at its terrace's edge, the terrace's ground covers the 0.5 m the deck runs in, the crest's rock
   ends at its terrace, the stair's top step shows the terrace's ground. `'smaller'` draws the smaller part's face
   instead (the bridge's path runs 0.5 m onto the terrace). The brief left the choice open ("can wait"); the owner sees
   it in the frames.
3. The cuts leave vertices on the winner's edges (T-junctions, where the rasteriser can leave single-pixel cracks). Every
   part's face with such a vertex inside an edge takes it and is drawn as a fan about its centre: 348 vertices on the
   test ground.

The cut is `subtractConvex` (half-spaces in turn; the pieces outside are kept, the rest is inside). `cutBetween`
(solid.ts) cuts a solid by one plane between two envelopes, which is not this; it stays for the concept builders.
Only the drawn form changes: colliders, navigation, every golden and every replay read the model, which the joins never
touch (tested: the test ground's `gameplayHash` before and after building its parts). The range has no parts, so the
joins never run there: its drawn parts are main's byte for byte (measured against main 5e3676a: 34,899 triangles, the
same parts' hash). The pass costs about 6 ms once per map load on the test ground (32 parts change).

**What it does not cover** (ROADMAP): a closed exact mesh is not convex, so no part is cut by one (F266; none on the test
ground or the range); a kit piece and a part are not joined (F267: one 0.50 m² sliver on the test ground, the field
floor's edge at the hollow against the terraces' base, both cliff, 5 cm tall at the ground).

**The frames** (`node tools/range3d.mjs <index.html> <out> turn --map shapeground ...`, Chrome's new headless mode on the
real GPU, 1280 × 720, Pichu, 24 frames over a 3° turn with the sim frozen, a box over each join; a pixel counts as
changed when R + G + B moves by more than 48 between two frames). main 5e3676a against this task's build, same poses:

| Join (pose) | Box | Changed per frame, main | This build |
|---|---|---|---|
| bridge, east end (at 18.6, 8; look 13, 8; pitch 0.3) | 0,520 940×200 | 25.69 % | 0.31 % |
| bridge, west end (the same pose) | 380,150 440×90 | 4.17 % | 2.70 % (the dummy's pixel edges in the box, as in main) |
| arch crest (at 19.6, −9.6; look 13, −10; pitch 0.35) | 400,165 360×80 | 12.72 % | 0.58 % |
| stair's top step (at −16.8, 13.2; look −11, 12.8; pitch 0.35) | 470,165 540×70 | 25.67 % | 0.40 % |

The contact sheets (eight frames of each box through the turn): docs/looksheet/2026-12-06-sf-joins/, `before-*.png`
(main) and `after-*.png` (this build). Before, the path and the ground swap in patches from frame to frame; after, each
join keeps one colour.

**Decided without asking in SF (D10).** Each can be undone without moving a recorded decision, a contract other systems
read, or a shipped baseline (the drawn form only; every hash as recorded; the range unchanged), and each has a test.
1. **The larger solid wins a same-facing join** (rule 2). Alternatives: the smaller (the path runs onto the terrace);
   by role (path over ground: needs a role order for every pair); by object order (arbitrary to the reader). Criterion:
   one part draws each shared point, for either winner. Covered by "part joins: the winner is data ..." and the
   invariants run for both winners. It is a look choice the brief deferred to the frames; the switch is
   `PART_JOINS.winner`.
2. **Every drawn part cuts, not only collide parts.** The brief says "inside another collide part"; a part the
   small-part rule drops (drawn, no collider) hides what lies inside it all the same. Alternative: colliders only (a face
   inside a dropped part stays drawn, hidden, and can double at a flush face). Covered by the invariants (every part).
3. **Closing the T-junctions** (rule 3). Alternative: leave them (possible single-pixel cracks along each cut, showing the
   floor under the part). Criterion: no vertex of a cut lies inside another part's edge. Covered by "part joins: on the
   test ground ...", which fails with the step removed (checked).
4. **`PART_JOINS.eps` 1e-5 m and `minArea` 1e-8 m².** The lattice is 5 cm and a cut's rounding is under 1e-12 m.
   Alternative: 1e-6 m (the same results here). Covered by the invariants.

### 3.12 Objects that change, as built (SH4)

SH4 (2026-12-09) built section 5 behind the shape switch: the run-time state, the change command, physics, sight and
shots on the change's tick, navigation from a queue, the event, the renderer's node per object and the camera's
re-index, and the test ground's change yard (section 11). Tests: `tests/shapechange.test.ts`. The scenario
`shapes-change` (tests/fixtures/scenarios.ts), a planned addition to the replay baseline. The change benchmark
`scripts/shapechange.ts` (the gate `shapechange`) and the page's frames `tools/shapechange.mjs` (the gate `shapes-3d`).

| Reader | Where | What it does now |
|---|---|---|
| The run-time state | src/sim/objects.ts | `ctx.objects`: per object its pose (lattice cells, yaw), state, shape source, existence, revision, collider ids and its geometry now; the queued commands; the navigation queue. Null with the switch off |
| The command | src/sim/objects.ts | `objectChange(ctx, id, change)`: a new plan position (m, rounded to the lattice), yaw, shape source, state (`''` the base) or removal; applied by `step()` at the next tick boundary in id order |
| The parts | src/world/gen/objectgeom.ts, src/world/gen/build.ts `objectParts` | an object's parts, colliders, walkable faces and skins at any pose or shape, by the rules `build` and `emit` use at the map's start (one function for both); a change `build` would refuse is refused (`objectChanged` with `refused`) |
| Physics | src/physics/world.ts `replaceColliders` | the object's Rapier colliders removed and made again as the build makes them, ids reused in order; the 64-bit meshes, the part tops (F202) and the part index over axis boxes follow; the broad phase refreshed with `World.step()` (Rapier 0.21 has no separate scene-query update) |
| The carry and the push | src/sim/objects.ts | a Pokémon whose support is one of the object's colliders moves and turns with it about the object's origin (its facing does not turn); a Pokémon the new shape overlaps goes the shortest way out: onto the shape's top over its axis, or the nearest place on a ring of 16 headings at 0.1 m steps out to 8 m where it fits on ground within a step (`rules.objects`) |
| Navigation | src/nav/build.ts, src/nav/world.ts, src/sim/navseam.ts | F203: the map's soup leaves the object's start faces out (`NavSoup.kill`, by its navInput run, `GenReport.objectNav`, and its start colliders) and a small soup of every changed object's faces now is read beside it; the queue rebuilds one width group's polygons on one tile a tick, then that group's graph (`rereadGroup`); a drop check's answer is kept until a change reaches it (`invalidateDrops`) |
| emit | src/world/gen/emit.ts | an interactive object's parts cut no floor and its axis-box tops are whole; navigation's inside rule marks its axis boxes as it marks every other part form. No shipped map has an interactive object |
| The hash | src/sim/checksum.ts `replayHash` | the changed objects (revision, existence, pose, state, shape source) and the queue, once one changed: a run with no change hashes as before |
| The renderer | src/render/three/view.ts, src/render/world3d/mesh.ts, present3d.ts | every interactive object and every object that changed in its own node, left out of the world's parts; a frame whose run shows a newer revision draws that object again (`partsOnly`, `skinParts`); a static object that changes rebuilds the world once without it |
| The camera | src/render/rigworld.ts | a run whose objects can change has its own `PropIndex`; `sync` re-indexes an object whose revision moved |
| The dev page | src/ui/objectpanel.ts, src/main.ts | the change yard's keys with `?shapes=1`: T next object, G move 2 m east and back, Y turn 30°, U shape ×0.7 and back, B cycle the state, X remove or restore, Z reset; `pokewatch.object(id, change)` |

Where the build differs from, or settles, the design and the brief:
1. **The queue is one width group a step, not one tile with every group** (the brief's scope 4: "then one group per
   tick"; its measurements below). A change's steps, from the tick after the change: per group (narrow, large, xl) its
   polygons on each tile in the union of the old and new footprints, then that group's graph read again. A change on one
   tile is whole after 6 steps, on two tiles after 9, so 7 to 10 ticks with the change's own (a tick that applies a
   change takes no step). Scope 8's "opens within as many ticks as tiles its footprint touches" becomes "within its
   group's tile steps and its re-read": `tests/shapechange.test.ts` pins that count for the narrow group and that the
   graph keeps its old polygons until the re-read. A graph reads Detour only when it is extracted, so a group's routes
   never see half a change.
2. **The graph's re-read, not the tile, is the floor of a step's cost.** SHAPES 5.4 counted the tile build only. A
   group's graph reads every tile again and makes every drop link again at each re-read (src/nav/graph.ts `extract`):
   about 2.2 ms a group on the test ground, 1.5 ms of it drop links even with every Rapier check kept (F300).
3. **A change takes the whole tick it lands on**; its navigation starts on the next. The change's own cost (the parts,
   Rapier, the carry and the push, the small soup) is 0.9–1.6 ms (p50–p95), 3.4 ms at worst.
4. **Interactive objects cut no floor** (emit). Without it a moved axis box would leave a hole in the floor's walkable
   faces and its drawn face where it stood. A static object keeps its build-time cut: when one with an axis-box part on a
   floor changes (the test ground's walls, terraces' boxes, the stair), the floor under its old place stays cut (F299).
   No yard object is static.
5. **The yard box starts unturned** (an axis box: the interactive axis-box path) and a turn makes it a turned box: the
   map's own turned-step count (`tests/shapeworld.test.ts`, the worn stair's 4) stays the stair's.
6. **Loose bodies are neither carried nor pushed** (thrown objects, `ctx.bodies`); players and enemies are (F301).

**Measured** (Apple M3 Max, Node 24; each line names its command):

| What | Number | Command |
|---|---|---|
| One tile, every group, all at once (SHAPES 5.4's design) on the test ground: build | 3.4 ms median, 5.9 max | `.gates` probe over `NavTiles.buildTile` (16 tiles × 3) |
| The three graphs read again after it | 6.1 ms median, 11.8 max; drop links 5.4 of it (841 Rapier checks) | the same |
| 6.4 m tiles (the brief's first fallback): build | 1.1 ms median, 3.5 max; the re-read unchanged (5.8 ms) | the same with `nav.tileSize` 64 |
| One group's tile, one group's re-read (as built, checks kept) | 1.9 ms p50, 2.6 p95, 3.3 max (first pass, no min) | `npx tsx scripts/shapechange.ts 50 --repeat 3 --gate` |
| The tick with a crowd of 50 and a change every 2 s (min of 3) | p50 0.27, p95 1.09, p99 2.56, max 3.19 ms; with no change p95 0.35, p99 0.40 | the same (gate `shapechange`: p95 ≤ 2, p99 ≤ 3 ms) |
| A change's own tick | p50 0.90, p95 1.59, max 3.42 ms | the same |
| Ticks until a change is whole in every group's navmesh | p50 10, max 16 (two changes queued together) | the same |
| The page: an object's node drawn again | 0.1–1.0 ms; a static object's promotion rebuilds the world once | `node tools/shapechange.mjs <build>/index.html <out>` (gate `shapes-3d`) |

**Frames, looked at** (`node tools/shapechange.mjs`, headless WebGPU, Tynamo): the yard before; the slab moved 2.5 m
toward the spawn; the box turned; the boulder lowered to its 0.45 m state; the root gone, then back; the slab widened;
the boulder step (a static object) moved 1 m east with the floor whole where it stood. Each change was drawn on the
next frame, nothing floated, no console error.

**Decided without asking in SH4 (D10).** Each can be undone without moving a recorded decision, a contract other
systems read, or a shipped baseline (every scenario prints as recorded; only the test ground's golden, its nav hash and
the new scenario are recorded), and each has a test or gate.
1. **One width group a step, the re-read its own step, no step on a change's tick** (item 1). Alternatives: the brief's
   one tile with every group a tick (measured 3.4 + 6.1 ms: over the 3 ms p99), 6.4 m tiles (the build alone reaches
   3.5 ms; the re-read unchanged; moves the test ground's navmesh). Criterion: the crowd gate's p95 ≤ 2 ms and p99 ≤ 3
   ms with a change every 2 s. Covered by the gate `shapechange` and "a removed object's ground opens ...".
2. **The drop checks' answers kept until a change reaches them** (`NavBridge.invalidateDrops`: a check's plan box, its
   sweeps' reach, against the change's old and new bounds). Alternative: every check again at every re-read (841 a
   re-read on the test ground). A check is a pure function of its arguments and the colliders, so a kept answer equals a
   new one; at map entry nothing is kept, so every map builds as before (the replays and the nav hashes as recorded).
   Covered by `navhash`, the replays and "a group's tile built alone ...".
3. **An interactive object cuts no floor** (item 4). Alternative: a restore list from emit for every object's cut
   (more model-side records), or no cut for any part (moves the test ground's model for its static objects: a
   `WORLD_VERSION` bump). Criterion: the yard's objects at their start pose equal their run-time geometry; a removed
   object's ground opens. Covered by "an interactive object's run-time geometry ...", "a removed object's ground opens".
4. **The carry and the push** (`rules.objects`): carried about the object's origin with the facing kept; out the
   shortest way, up or sideways. Alternatives: no carry (a body slides off a moving slab), a push straight away from the
   object's centre. Criterion: the body ends on the moved slab's top; out of a new shape, clear of it. Covered by "a
   moved support carries ..." and "... goes the shortest way out"; the owner's walk 3 judges the feel.
5. **The renderer redraws by revision** (the event's revision read off the run each frame, so a frame that skipped
   ticks still redraws). Alternative: the events list (only the last tick's survives to a frame). Covered by
   `shapes-3d`.
6. **The change yard's layout and keys** (section 11; the brief's "can wait"). Clear of the large and extra-large route
   to the east slopes and of CE's stair track (`tests/rig3d-enclosed.test.ts`). Covered by `worldcheck` and the CE
   tests.
7. **The change's tunables in their own rules group** (`rules.objects`, `OBJECT_RULES` in src/rules/worldshapes.ts: the
   queue's steps a tick, the push's reach, step and headings, the carry). Alternative: widen `ShapeRules`
   (`rules.shapes`), which every test that builds a whole `ShapeRules` object would have to follow
   (`tests/shapes.test.ts`, `tests/shapefit.test.ts`). Criterion: the typecheck and every existing test unchanged; the
   values read from `ctx.rules.objects` only. Covered by the typecheck, `tests/shapechange.test.ts` and the gate
   `shapechange`.

## 4. Collision fidelity: the fit measure

D32 item 3: no universal tolerance; tolerances by object scale, Pokémon size, gameplay function and cost.

### 4.1 What is measured

The drawn shape and the colliders are compared at sample points, per gameplay function. Each function has its own
sample set, its own signed distance and its own tolerance. Positive means the collider stands outside the drawn shape
(invisible obstruction); negative means the drawn shape stands outside the collider (visible mass that stops nothing).

| Function | Where it samples | The distance | Why the sign matters |
|---|---|---|---|
| stand on | walkable faces, on a 0.1 m grid | vertical: collider top minus drawn top | + floats a body over the drawing; − sinks it in |
| walk against | the faces bodies touch, from the floor to the tallest class that reaches them, every 0.1 m of height | horizontal, along the face normal | + an invisible wall; − a body clips into the drawing |
| take cover | faces in combat spaces, at the heights of every class's body and eye | horizontal | + a shot stops in visible air; − a shot passes through visible rock |
| shoot past | edges of openings and silhouettes, from the combat heights | the first-hit distance of a ray, drawn against collider (Q15.8 phantom cover) | as take cover |
| see past | body sample points of each class behind the object | the share of points whose answer (seen or hidden) differs between drawn and collider (Q15.8 phantom concealment) | either way misleads |

### 4.2 The tolerance of one object

An object's tolerance per function is the smallest of three terms:
1. **By Pokémon size:** a share of the smallest body that meets the object. `stand on`: 5 % of the smallest standing
   body's height. `walk against`: 10 % of the smallest footprint radius that reaches the face. `take cover`: the cover
   keep-away (0.10 m, Q15.5) less the class's eye-to-top margin. `see past`: at most 5 % of a body's sample points.
2. **By object scale:** 2 % of the object's largest dimension, so a 0.5 m stone is held tighter than a 6 m cliff.
3. **A ceiling per function:** `stand on` 0.03 m, `walk against` 0.05 m, `take cover` and `shoot past` 0.05 m. Today's
   envelope ceiling (Q15.7(b), 0.10 m) stays the hard cap for every function.

And one floor: no tolerance is below 0.005 m, the measure's resolution. The lattice sets where parts may lie, not how
far the drawn shape may stray from them, so it is not a floor.

The numbers are tunables in `src/rules/worldshapes.ts` (new in SH1; SH2 wires them into `defaultRules`), never in a test
(D22). SH1's tests pin the measure on
known shapes (a box against itself measures 0; a box drawn 0.06 m larger reads −0.06 m on `walk against`), not the
tunables (the tests read them from a rules object). Example, with the values above: a 1.6 m boulder that a Tiny (r 0.30, height 0.6) can reach has `walk against` = min(0.10 × 0.30,
0.02 × 1.6, 0.05) = 0.03 m; a 6 m cliff that only the XL class meets has min(0.10 × 0.88, 0.12, 0.05) = 0.05 m.

### 4.3 Decoration that would snag

Decoration is excluded from collision by rule, not by hand:
- The art (EA2d) adds detail only inside the object's fit envelope: the colliders grown and shrunk by the object's own
  tolerances (4.2). Detail outside the grown envelope fails the phantom-cover lint.
- A drawn protrusion that a body meets and that stands outside the envelope must become a part (it then collides) or
  shrink. The generator decides, by the measure, not the artist.
- Small parts that would snag: a part lower than 0.05 m above the walkable face it stands on (a tunable; under the
  sizes the controller's step-up and rest absorb), or thinner in plan than 0.10 m, is dropped from the collider list and kept as drawn detail only, when it lies inside the
  envelope of the part it sits on. Class C reports the dropped parts.

### 4.4 Who runs it

SH1 builds the measure as a pure function over a model and a drawn mesh (or, before EA2d, the parts' own faces with the
art's offsets). SH2 runs it on the test ground's objects and reports per object and function. The map checker's later
step makes it a class F gate.

## 5. Object identity and run-time change

### 5.1 The object record and its lifecycle

The WorldModel gains `objects: WorldObject[]`, sorted by id, and each collider gains `object?: ObjectId`.

```ts
interface WorldObject {
  id: ObjectId;                         // the IR object's id
  category: 'terrain' | 'static' | 'interactive';
  pose: { x: number; z: number; y: number; yaw: number };   // as emitted (metres, detmath)
  colliders: [number, number];          // its run of colliders: first index and count
  navTiles: [number, number][];         // the navmesh tiles its colliders touch (I3's tiling), sorted
  state: number;                        // 0: the base state
}
```

The model is the map at its start: the hash reads objects with the rest. The **run-time state** lives in the sim
(`ctx.objects`, new in SH4): per object its pose, its state, whether it exists, and a revision counter. The sim's own
snapshot and replay checkpoints hash it, so a scenario with changes reproduces exactly.

The lifecycle: **created** at map build (from the IR) or by the sim (later: a spawned feature); **changed** (pose,
shape, state); **removed** (its colliders gone, its id kept as removed, never reused within a run).

### 5.2 Categories

Categories choose optimisations. They never decide what an object may do: any object may move, turn, change shape or
state, or be removed.

| Category | Optimised for | When it changes anyway |
|---|---|---|
| terrain | the height grid: one trimesh per patch, merged render chunks, never in the object queue | a later deform step rebuilds its patch's tiles; not in SH4 |
| static | merged into the render chunks; colliders built once; no per-object render node | its chunk is rebuilt, and it becomes interactive from then on (promoted, never demoted within a run) |
| interactive | its own render node and collider run; its tiles precomputed per state | the normal path |

### 5.3 One change, step by step

A change is a sim command `objectChange(id, change)` applied at a tick boundary, in id order when several land on one
tick. Inside the tick:
1. **The parts.** The object's parts for the new pose, shape or state come from its shape source, as at build: integers
   in its own frame, the pose by detmath. Its colliders are re-emitted with the same order and count rules as `emit`
   (an object never changes its collider count within a state; a removal empties its run).
2. **Physics.** The physics world replaces the object's colliders: remove, create, refresh the broad phase. Measured
   0.10–0.22 ms per collider (median; 0.59 ms worst) on the rockfield and the range (docs/sh0/change-*.txt).
3. **Sight and shots.** Nothing more: they query the same Rapier world.
4. **Navigation.** The union of the object's old and new tiles is queued (5.4).
5. **Events.** The sim emits `objectChanged { id, revision }`. The renderer rebuilds that object's node from its parts;
   the camera's `PropIndex` re-indexes the object's cells. Neither feeds back into the sim.

### 5.4 Navigation's tile queue

Measured (`npx tsx scripts/sh0/change.ts <map>`; docs/sh0/change-rockfield.txt, change-range.txt):

| Map | One object's change | Tiles touched | Navmesh rebuild, 3 groups (median, max) |
|---|---|---|---|
| rockfield (212 hulls) | a rock inside a tile, moved 1.5 m / turned 30° / reshaped ×0.7 / removed | 1 | 8.9–10.7 ms, max 20.8 ms |
| rockfield | a rock on a tile corner | 4 | 20.9–21.8 ms, max 23.0 ms |
| range | a wall box over the tunnel's mouth (collider 101: 1.2 × 0.4 m, 1.7 m tall, 2.0–3.7 m up) | 2 | 9.5–10.8 ms, max 14.3 ms |
| rockfield | the whole map | 100 | 432 ms |

`NavWorld.replace` rebuilds the whole triangle soup each call (1.1–2.1 ms) and then only the touched tiles. One tile
costs about 5–11 ms for the three width groups, so a change on a tile corner (4 tiles) costs about 21–22 ms in one go:
over one frame (16.7 ms) and ten times the crowd's tick gate (2 ms p95).

The design: **a deterministic tile queue.** Changed tiles enter a queue in tile-index order. Each tick rebuilds at most
one tile (all groups), so a change is fully in the navmesh after as many ticks as tiles in the union of its old and new
footprints (with the tile border): 1–4 ticks (17–67 ms) for an object whose footprints span less than a tile less its
border (about 11 m on 12.8 m tiles); a larger object, or several changes on one tick, queue longer, in tile order. The
count is in ticks, never milliseconds, so every engine applies the same tiles on the same tick. While a tile waits, its
old navmesh stays and the physics already stops bodies at the new shape: an enemy that routes into a moved rock slides
along it until the tile is rebuilt. SH4 measures the tick cost of the queue against the perf gate (p99 3 ms); if one tile per tick breaks p99, the
tested alternatives are, in order: 6.4 m tiles for the shape maps only (a per-map navigation setting, so no shipped
replay moves: measured 3.0–3.6 ms a tile and 11.9–12.7 ms for a corner change, but a whole-map build 38 % slower, 598
against 432 ms; docs/sh0/change-rockfield-tile64.txt), then one group per tick (three ticks a tile).

*As built (SH4, 3.12 items 1–3): one width group's tile a step, then its graph read again as a step of its own, from
the tick after the change; the graph's re-read (every tile and every drop link, about 2.2 ms a group on the test ground)
turned out to cost more than a tile (F300); with the crowd of 50 and a change every 2 s the tick holds p95 1.09 and p99
2.56 ms.*

The existing obstacle path (`addObstacle` and `update`, I3) costs 5.4 ms (the range) to 8.8 ms (the rockfield) for its
tile (median). It stays for short-lived
blockers (a body, a spell wall); a shape object uses the tile queue, because its inside and its walkable top need the
real rebuild.

## 6. Stacked surfaces and spaces

### 6.1 Navigation

The navmesh holds several walkable layers over one ground point already (Recast's heightfield). Two conditions make it
work for the shape system, both measured on the stack yard (`npx tsx scripts/sh0/stack.ts`, docs/sh0/stack.txt; a 40 m
yard with an arch as one exact mesh, the same arch as three convex parts, ramps to both tops, and turned boxes):
- **The inside rule** (R13, 3.4): without it the floor under a solid part is walkable to a body shorter than the part.
  With it, nothing inside a leg is walkable, every group walks under both arches, and every group walks on both tops
  (the probes and their limits are in 3.4).
- **Routes on both levels:** from the spawn, every width group reaches the ground under each arch and its top. Route
  lengths (m), narrow / large / XL: under the mesh arch 25.7 / 25.7 / 25.7, its top 26.3 / 26.2 / 27.6; under the parts
  arch 34.3 / 34.5 / 35.7, its top 40.6 / 40.9 / 38.6.

One limit to watch (SH3): `NavGraph.locate` reads a polygon's height from its own vertices (no detail mesh) and picks
the floor nearest the feet within the layer tolerance (2 m). On the stack yard both arch tops (3.6 m) read 3.29 m: a
0.31 m read error (not traced; the likely cause is a top polygon that runs onto the ramp, whose vertices lie lower). Two layers closer than such an error plus the
tolerance could swap (F204). On the stack yard the layers are 3.6 m apart and nothing swapped; SH3's test ground must
include an upper route no more than 2.0 m over a lower one and check `locate` on both. *(SH3, 3.10 item 8: on its own
polygon an agent keeps its level; off it, beside a wall under the 2.0 m bridge, feet found the deck until `layerOf`,
F234.)*

### 6.2 Spaces

Spaces stay the IR's description of a map's places (WORLDGEN3D Q2, Q5.3): a polygon footprint, a floor and a ceiling,
stacked by interval. Physics and navigation never read them. The camera's clearance and the class A reach per layer
read them. The solid between two stacked spaces may be any parts (G0b amendment 3): the minimum solid is measured point
by point through the parts.

### 6.3 Size-dependent passage (D31 answer 3)

One rule for every gap, tunnel, hollow and overhang: a body passes where its own capsule fits, and navigation routes a
group only where every class of the group fits (C4's fit agreement). No squeezing mechanic. G0b's judges measured 0 of
198 gaps where navigation routed a group through a gap one of its classes could not pass. The test ground's gates
(SH2, SH3) run the judges on its openings.

### 6.4 The camera under ceilings (D31 answer 5)

The lens probe already casts against the colliders, so parts stop it as boxes do. Two changes: `PropIndex` reads parts
(F165), and the camera's clearance report per enclosed space (G0b's probe: the share of poses where the follow distance
fits, per class) runs on the test ground. Camera behaviour itself (closer when blocked, smooth in and out) is the
camera's existing pull-in (docs/CAMERA.md); SH3 measures it in the tunnel and under the arch and reports, and only an
owner's walk judges it.

## 7. Compatibility with PC

Read from PC's branch `feat/pc-body-collision` at `93ca166` (2026-12-03; first read as uncommitted work in
`../poke-watch-pc`, then committed as `2313167`, `7894df9`, `93ca166`; its row reads "ready to play" there, not merged).
Not edited.

| Shared contract | PC's side | The shape system's side |
|---|---|---|
| Body volumes | an upright cylinder per Pokémon from `rules.size` (`partnerRadius`, `partnerHeight`, enemy equivalents); never derived in the sim | the same bodies: the controller's capsule and the fit measure's classes read `rules.size` |
| Contact queries | Pokémon against Pokémon in the sim (`firstContact`, src/sim/contacts.ts): a swept circle against standing circles, on a grid; no Rapier | the world's colliders only, through physics; no actor in Rapier (owner O2) |
| Movement resolution | every clipped or shoved move goes through the world mover (`moveBodyBy`, src/sim/locomotion.ts → `W.mover.move` → the controller) | the controller resolves bodies against parts; F202 changes its step-up only |

So a shove carries a body through the shape system's geometry as any move does, and the shape system needs no PC
change. What SH2 must re-check once PC merges:
1. `moveBodyBy`'s call into the mover passes `stepUp`: a shoved body must step onto a low turned box or part as a
   walking body does (F202).
2. A shove into a part's overhang: the controller's ceiling cut stops it, as under a deck.
3. PC's crowd cost (F199) and the shape system's cost on the same map, together: the crowd at 500 with both switches on.
4. PC's soft spacing in narrow passages (its exceptions table) in the test ground's gaps and tunnel.
5. PC changes no file in `src/physics/` (checked on 2026-12-03); if its merged form does, SH2 reads that change against
   turned boxes and parts first.

## 8. Dependencies

| Need | Own code | Libraries considered | Choice |
|---|---|---|---|
| Convex hulls | G0b's exact integer hull (src/world/gen/hull.ts on the spike): brute force over point triples, every product under 2^53 | quickhull3d, convex-hull (floats: not exact, not engine-independent); Rapier's own `convexHull` (builds from our points already) | own code: exact and small (97 lines); a part has at most 32 points |
| Convex decomposition | none needed: generators write convex parts; non-convex needs go to one exact mesh | V-HACD and CoACD (wasm builds, megabytes, float, slow; built for arbitrary meshes we do not have) | none |
| Mesh simplification | none needed for collision: parts are already the simple form | meshoptimizer (render LOD; EA2's concern if ever) | none for SH |
| Inside marking | the column runs (3.4), about 60 lines over Recast's existing `markBoxArea` | Recast's own convex marking (used for convex parts) | own code |

No new dependency. Nothing to download.

## 9. Benchmarks

### 9.1 The crowd

`PERF_RULES='{"world":{"source":"mesh","map":"<map>"}}' npx tsx scripts/perf-sim.ts 500 --repeat 3 --physics rapier
--nav navmesh` (the crowd of scripts/lib/crowd.ts at 500, both flags on, min of 3), via `sh scripts/sh0/crowd.sh`:

| Map (212 rocks on 128 m unless named) | Tick p95 | Against boxes | Tick p99 | Physics' share | Resolver per partner move, p95 | Gate (2 / 3 ms) |
|---|---|---|---|---|---|---|
| rockfield-box (axis bounding boxes) | 1.280 ms | — | 1.516 ms | 33.2 % | 35.5 µs | pass |
| rockfield-tbox (turned boxes) | 1.339 ms | +4.6 % | 1.584 ms | 32.6 % | 34.9 µs | pass |
| rockfield (convex parts) | 1.325 ms | +3.5 % | 1.567 ms | 33.1 % | 37.2 µs | pass |
| rockfield-mesh (closed meshes) | 1.374 ms | +7.3 % | 1.611 ms | 33.9 % | 126.0 µs | pass |
| range (as shipped) | 1.243 ms | (reference) | 1.501 ms | 39.7 % | 43.9 µs | pass |

Raw: docs/sh0/crowd-<map>.txt. G0b measured rockfield-box at 1.223 ms and the hulls at 1.274 ms (+4 %); the same order.
Turned boxes cost about what convex parts do in a crowd, though one turned box is 2–31 % cheaper per query than its
hull: the crowd's cost is dominated by moves that meet nothing. Closed meshes keep their 3.4 × resolver p95.

### 9.2 Build time and memory

`npx tsx scripts/g0b/budget.ts <map>` (one map per process):

| Map | Rapier build, memory | Navmesh build (3 groups, median of 3) | Against boxes | Render triangles | Model |
|---|---|---|---|---|---|
| rockfield-box | 29.3 ms, +0.19 MB | 323 ms | — | 3,634 | 144 KB |
| rockfield-tbox | 31.2 ms, +0.19 MB | 399 ms | 1.24 × | 2,568 | 65 KB |
| rockfield (convex parts) | 35.9 ms, +1.13 MB | 435 ms | 1.35 × | 7,226 | 278 KB |
| rockfield-mesh (column runs) | 41.7 ms, +1.19 MB | 603 ms | 1.87 × | 7,226 | 278 KB |
| stackyard | 31.0 ms, +0.06 MB | 47 ms | — | 130 | 6 KB |
| range (as shipped) | 33.5 ms, +0.31 MB | 327 ms | — | 2,864 | 158 KB |

Raw: docs/sh0/budget.txt (each Rapier build includes Rapier's start-up in a fresh process, about 25 ms). The column-run
marking costs about 0.8 ms of navmesh build per mesh more than a convex part's sections ((603 − 435) / 212); at the
exact-mesh budget (4 a map) that is about 3 ms a map.

**The renderer** (`node tools/g0b-yard.mjs <build>/index.html <out> --map <map> --species charmander overview`, made
headless with `channel: 'chromium'` on the spike; WebGPU, 1280 × 720, one Pokémon, no crowd; docs/sh0/frames.txt):
the rockfield as convex parts draws 36,344 world triangles in 29 calls, CPU frame p95 2.0 ms; as turned boxes 31,686
triangles, p95 2.4 ms. The GPU timer reads nothing in headless mode, so the GPU cost is not measured here. The
rockfield-box and stack-yard maps stop with "builders: no builder for shape": the renderer's builders key on piece ids
and have none for the spike's box and mesh shape pieces. That is SH2's builder work (scope 7), not a fault of the
design.

### 9.3 The targets

| Target (provisional, SH0 brief) | Measured | Verdict |
|---|---|---|
| tick p95 at most 10 % above boxes | turned boxes +4.6 %, convex parts +3.5 %, closed meshes +7.3 % (212 of each) | **holds** for every form |
| navmesh build at most 1.5 × boxes | turned boxes 1.24 ×, convex parts 1.35 ×; 212 closed meshes 1.87 × | **holds** for every map within the exact-mesh budget (4 meshes add about 3 ms); a map of meshes only would not, which the budget forbids |
| one object change rebuilds only the tiles it touches, within one frame | physics 0.1–0.6 ms on the change's tick; navigation 1–4 tiles at 5–11 ms each (a corner change 21–22 ms in one go). *SH4 (3.12): a change's own tick 0.9 ms p50, 3.4 ms at worst; then a step a tick, one group's tile or graph (1.9 ms p50, 3.3 ms max); the crowd's tick p95 1.09, p99 2.56 ms with a change every 2 s: **holds** the 2 / 3 ms gate* | **moves**: physics, sight and shots on the change's tick; navigation from a deterministic queue, one tile per tick, complete in as many ticks as tiles touched (1–4 for an object under about 11 m); each tick's added cost under one frame (16.7 ms) and judged by SH4 against the crowd gate's p99 |
| (new) the renderer's frame cost | CPU frame p95 2.0–2.4 ms with 31–36 k world triangles (headless, no crowd); no GPU timer headless; G0b's headed yard read 0.71–1.09 ms GPU p95 | no target set yet: SH2 measures the test ground with the range's crowd against the 4.0 ms GPU budget (I2a), with a GPU timer that works headless or the owner's headed run on request |

### 9.4 The test ground (SH2)

Measured on the branch (Apple M3 Max, Node 24), 2026-12-03; each line names its command.

| What | The test ground | The same layout as axis boxes | Target | Verdict |
|---|---|---|---|---|
| Crowd at 500, both flags, tick p95 / p99, min of 3 (`PERF_RULES='{"world":{"source":"mesh","map":"<map>","shapes":true}}' npx tsx scripts/shapebench.ts crowd 500 --repeat 3 --physics rapier --nav navmesh`) | 1.268 / 1.566 ms | 1.186 / 1.373 ms | p95 at most 10 % above the boxes | **holds**: +6.9 %; both pass the 2 / 3 ms gate |
| Physics' share per tick, mean | 0.400 ms (37.3 %) | 0.353 ms (36.0 %) | | |
| Crowd at 500 with PC's switch on too (`--collide mass`, hazards off: F199's command) | 3.682 / 4.877 ms | 3.844 / 4.573 ms | | the shapes add nothing measurable (−4 %); both maps are over the 2 / 3 ms gate with PC on, as F199 found on the range (1.2 ms of detection in a packed jam), more so on a 48 × 40 m map |
| Navmesh build, 3 groups, median of 5 (`npx tsx scripts/shapebench.ts nav`) | 44.5 ms | 40.2 ms | at most 1.5 × the boxes | **holds**: 1.11 × |
| Renderer, Chrome's new headless mode on the real GPU, 1280 × 720, S2's 240-actor crowd frozen, the camera turning, on `main` with EA2a-P's shade as the default look (`node tools/s2perf.mjs <build>/index.html 'mesh=shapeground&shapes=1&backend=webgpu'`, then `backend=webgl`) | GPU p95 1.28 ms on WebGPU, 1.32 ms on WebGL 2; CPU render p95 1.3–1.4 ms; 41–44 calls, 15,821 triangles (before the rebase, unlit cards: GPU p95 1.01–1.42 ms) | the range, the same command on WebGPU: GPU p95 1.52 ms, 71 calls, 44,135 triangles | 4.0 ms GPU p95 (I2a) | **holds** |

The box layout is `shapeground-box` (scripts/shapebench.ts): every part replaced by its world bounding box on the lattice.
SH0 found no GPU timer headless with tools/g0b-yard.mjs; tools/s2perf.mjs turns on the page's `perf=1`, and its timer
reads in Chrome's new headless mode.

**Frames, looked at** (`node tools/range3d.mjs <build>/index.html <out> pose --map shapeground --at x,z --look x,z
[--species id] --name <feature>`, headless, WebGPU; a private build of the integration commit, 38cacb1 on the branch, before the rebase onto
EA2a-P, so the cards are unlit; the boulder again after it, with shade, drew the same): the boulder and its step from the
south-east (a faceted grey rock, its step touching it, a target behind); the turned cover boulder; the overhang from the
east (the slab resting on its rock, a dummy under it); "under the overhang" with Tauros, which the pose tool sets on the
highest surface there, so the frame shows Tauros standing on the slab's top (the walkers reach the floor under it:
worldcheck's `overhang` station); the terraces and the slope from the east (the slope between its walls, the stair
beyond, the strafing walker on the first terrace); the stair from the first terrace (the camera close, the Pokémon
faded as the subject rule does); the drop from the top terrace; the hollow between the ramp's cheek and the terraces'
3.6 m back face; the boulder's top with Charmander on it; the 0.45 m ledge; an overview with Feraligatr. Every feature
drew in today's plain look from its parts, with no console error; in these frames nothing floated or showed a gap at a
part's base.

**Walkers, the watch and the judges.** `npx tsx scripts/worldcheck.ts shapeground`: class A (every station reached and
left by every group it names; the 0.80 m ledge's jump; the hollow's ramp both ways; no pits) and class C pass; the trainer
of every size class (Pichu, Totodile, Croconaw, Tauros, Feraligatr) arrives at every station its group must reach, and an
enemy of every width group pursues to each with at most F120's 6 cm of clipping (deepest 0.000 m). `npx tsx
scripts/stuckwatch.ts mesh:shapeground 3 --physics rapier --nav navmesh`: no stuck player or enemy, no TRAPPED, over
18,229 enemy-seconds. `npx tsx scripts/shapejudges.ts`: the slope, the stair and the ramp let every group and every
class through; under the overhang every class but Extra Large passes and no group's navmesh but Extra Large's is
missing there: no dangerous disagreement.

**The fit measure** (`npx tsx scripts/shapefit.ts`): every object reads 0.000 m on every function, against tolerances of
0.028–0.030 m (stand on, walk against) and the 0.005 m floor (take cover, shoot past: the lowest class's cover room is
0): today's plain look draws the parts themselves. It reads more once EA2d draws its own meshes.

### 9.5 The test ground with SH3's east half

Measured on the branch (Apple M3 Max, Node 24), 2026-12-03; each line names its command.

| What | The test ground | The same layout as axis boxes | Target | Verdict |
|---|---|---|---|---|
| Crowd at 500, both flags, min of 3, tick p95 / p99 (`PERF_RULES='{"world":{"source":"mesh","map":"<map>","shapes":true}}' npx tsx scripts/shapebench.ts crowd 500 --repeat 3 --physics rapier --nav navmesh`) | 1.486 / 1.708 ms | 1.379 / 1.584 ms | p95 at most 10 % above the boxes | **holds**: +7.8 %; both pass the 2 / 3 ms gate |
| Physics' share per tick, mean | 0.479 ms (38.8 %) | 0.411 ms (36.7 %) | | |
| Navmesh build, 3 groups, median of 5 (`npx tsx scripts/shapebench.ts nav`) | 51.2 ms | 44.2 ms | at most 1.5 × the boxes | **holds**: 1.16 × |
| Renderer, Chrome's new headless mode on the real GPU, 1280 × 720, S2's 240-actor crowd (`node tools/s2perf.mjs <build>/index.html 'mesh=shapeground&shapes=1&backend=webgpu'`) | GPU p95 1.32 ms; CPU render p95 0.6 ms; 41 calls, 16,193 triangles | | 4.0 ms GPU p95 (I2a) | **holds** |

**Walkers, the watch and the judges.** `npx tsx scripts/worldcheck.ts shapeground`: class A and C pass (the hash line
apart, re-recorded once: section 10's rule, the commit's reason line); every trainer arrives at every station its group
must reach, the arch's crest and the bridge's top for Large too, and an enemy of every width group pursues to each with
at most F120's 6 cm of clipping (deepest 0.000 m). `npx tsx scripts/stuckwatch.ts mesh:shapeground 3 --physics rapier
--nav navmesh`: no TRAPPED (the gate); 7 player episodes, all Feraligatr (Extra Large) walking back and forth in the
south-east corner beside the east slope's wall with 91–118 enemies within 2.5 m, and one enemy stuck at the east
slope's foot in the same crowd, over 9,499 enemy-seconds (F237; SH2's half alone had none). Those numbers were taken
before the west terrace moved to z 6.5 m (3.10 item 5). The gate run on SH3's work commit, and again on the branch's rebased head (`stuckwatch-shapes`):
no TRAPPED; 3 player episodes walking back and forth among 60–112 enemies (two in the same south-east corner, one at
(−6.6, 18.4) by the west terraces), and the same Sentret stuck at the east slope's foot (20.1, 17.1), over 11,496
enemy-seconds. `npx tsx
scripts/shapejudges.ts`: no dangerous disagreement; the tunnel lets Tiny to Medium through, the narrow navmesh routes
through it and Large and Extra Large go round; under the arch every class and every group; under the bridge Tiny to
Medium and the narrow group; along the crest every class, the narrow and the Large navmesh (Extra Large's navmesh has no
polygon on it: safe); over the bridge and up the three slopes every class and every group.

**The camera** (`npx tsx scripts/shapecam.ts`; G0b's probe and the rig riding walks in and out; a report, the owner's
walk judges):

| Place | Tiny (eye 0.33) | Small | Medium | Large | Extra Large | Giant |
|---|---|---|---|---|---|---|
| tunnel, inside (1.45 m clear) | 25 % (overhead 1.02 m) | 25 % (0.63 m) | 25 % (0.39 m) | does not fit | does not fit | does not fit |
| under the root arch (3.70 m) | 95 % | 95 % | 80 % | 70 % | 70 % | 70 % (overhead 0.39 m) |
| under the root bridge (1.40 m) | 85 % (overhead 0.97 m) | 35 % (0.58 m) | 25 % (0.34 m) | does not fit | does not fit | does not fit |
| on the bridge's top, on the crest | 100 % | 100 % | 100 % | 100 % | 100 % | 100 % |
| open field (reference) | 100 % | 100 % | 100 % | 100 % | 96 % | 100 % |

(The share of poses where the follow distance fits.) In the tunnel the follow distance fits only along its length
for Tiny to Medium (25 %: 2 of 8 headings), and under the bridge 25 % for Medium, 35 % for Small and 85 % for Tiny:
the camera pulls in on most turns there, as G0b's 2.6 m tunnel did. Walking in and out (Tynamo, Charmander, Croconaw, Tauros, Hariyama; the rig at the page's frame): the lens
never behind or inside a solid (0 frames), the player's own Pokémon never faded over half (0 frames), the lens never
under 0.5 m from the eye (least 1.21 m, Tynamo in the tunnel); one frame of a lens move over 0.5 m (0.69 m, Croconaw at
the tunnel's mouth: the pull-in in one step; *task CE, 2026-12-06: the shoulder hopping where the tunnel wall's face
began beside the body, now 0.27 m at most, docs/RENDER3D.md "Enclosed places"*). Frames looked at (`node tools/range3d.mjs <build>/index.html <out> pose
--map shapeground ...`, headless, WebGPU): the arch from the south-west, under it with Tauros, its crest with
Charmander, the tunnel's mouth and inside it, the bridge from the south (both dummies, one on it and one under it), under
it, its top with Tauros, and an overview with Feraligatr. Every feature drew in today's plain look, with no console
error; nothing floated or showed a gap at a part's base.

## 10. The contract change

All in SH2 (the first task allowed into shared code, after PC):

1. **src/world/model.ts:** `HullCollider` (positions, indices) joins `Collider`; `TrimeshCollider` gains `closed?: true`
   (an exact solid mesh, its inside marked); `BoxCollider.yaw` becomes honoured (its comment changes; physics stops
   refusing it); `Collider.object?: ObjectId`; `WorldModel.objects: WorldObject[]`. `MODEL_VERSION` 3 → 4.
2. **src/world/ir.ts:** `IRObject` and the `Part` forms (3.1); `SpaceIR.objects`. Additive: the range has none.
3. **src/world/hash.ts:** hulls as positions and indices (as trimeshes), the `closed` flag, the object id per collider,
   and the objects (id, category, pose, collider run, tiles, state) after the breakables.
4. **`WORLD_VERSION` stays 2:** the IR's vocabulary widens but no accepted map changes (G1a answer 6).
5. **The goldens:** `range` and `range-slice` move once, at the `MODEL_VERSION` bump, because the version is the first
   value hashed. Planned, re-recorded once with a `gameplayHash:` reason line (scripts/hashrule.ts). One golden is new:
   `shapeground` joins `AUTHORED_MAPS` (`?mesh=` reads it there), so tests/worldhash.test.ts and scripts/worldcheck.ts
   build it; its fingerprint is recorded once at SH2 as an additive key in tests/fixtures/worldhashes.json, compared
   in Node and Chromium (`scripts/worldhash.ts`), as G1a did. Every other fingerprint holds.
6. **The replays:** all print "as recorded". The spike ran every new reader path (hulls, turned boxes, meshes, the
   inside rule, the roll fix) with the shipped maps: 16 of 16 as recorded.
7. **Tests whose assertions change** (structural follows the new shape; behavioural stays; docs/PROCESS.md "Tests"):
   tests/worldmodel.test.ts's "version 3" (becomes 4); tests/fixtures/worldhashes.json (re-recorded at the bump);
   tests/presentation.test.ts's chunk-ownership test (parts join boxes and ramps). No test asserts physics' refusal of
   a yawed box (checked: no test names it). All other changes are additive. *(As built, SH2: the chunk-ownership test
   needed no change, the range having no parts; a new test checks the part skins on the test ground. Two more copies of
   the range golden take its new value with the bump: tests/presentation.test.ts (the fingerprint after building every
   part) and tests/conceptlook.test.ts (with and without the concept art key).)*

## 11. The test ground

One map, `shapeground`, opened by a dev page parameter (`?mesh=shapeground`, as `?mesh=range`), under the shape switch
(section 12). It is authored as space IR through the generator's pipeline (`build`, `emit`, `validate`), so a
procedural map can write the same objects. The range does not change. Today's plain look (the G1c look as shipped).
Modelled on docs/reference/range-concept pictures 01, 02, 06 and 07.

About 48 × 40 m, in two halves joined at the spawn:

**SH2's half, one level (walk 1), the west:**
- **The boulder:** a faceted `rock` 2.2 m high, 3.5 × 3.0 m, its top flattened enough to stand on (a walkable face
  under 38°), reached by a low `rock` step (0.45 m) and a jump; a second, turned boulder 1.45 m high as cover.
- **The overhang:** a leaning `slab` whose top overhangs walkable ground by 1.6 m at 2.4 m clear, against a `rock`
  base: cover from above and from one side.
- **The terraces:** three `terrace` levels (0, 1.2 and 2.4 m) with irregular edges, joined by a 25° slope and a worn
  stair; one 0.70 m ledge (a wall to every walker; a jump) and one 0.45 m ledge (a step).
- **The drop:** the top terrace ends in a 3.6 m drop to the floor, open (no rail).
- **Targets:** two range dummies (one behind the boulder, one under the overhang) and one strafing walker on the
  terraces; walkers of each width group route around and over the shapes.

**SH3's half, over and under (walk 2), the east:**
- **The root arch:** a `chain` root rising from the ground, arching 3.0 m clear over a path and back down; its top a
  walkable 1.6 m wide crest reached from a terrace; room under it for every class.
- **The hollow:** a short tunnel (a `chain` shell, 6 m long, 1.4 m wide, 1.6 m clear): Tiny to Medium pass, Large and XL
  go round.
- **Upper and lower routes that overlap:** a root bridge 2.0 m over a lower path (the case of 6.1), each end on its own
  terrace.
- **Targets:** a dummy on the bridge and one under it; enemies that choose either route.
- *As built (SH3, 3.10):* the arch 3.70 m clear with its crest at 4.30 m on two tapered root legs, reached from the arch
  terrace (4.30 m), which a slope joins to the east terrace; the tunnel 1.45 m clear; the bridge's top 2.0 m over the
  lower path (1.40 m clear under it) between the west and east terraces (2.0 m), each reached from the ground by a slope
  between walls.

**SH4's change yard (walk 3), south of the spawn** (*as built, 3.12*): four interactive objects that move, turn, change
shape or state and go away at run time: a boulder (a `rock`, 1.4 m) with a second state `low` (0.45 m), a slab 0.45 m
high (a step that carries what stands on it), a root segment (a `chain`, 0.9 m: a wall to walkers) and a box (2.4 ×
0.8 m, 1.2 m) that starts unturned; the stations `yard` and `yard-slab`. The page's keys (`?mesh=shapeground&shapes=1`)
change them while you play.

**The validation set** (D32 "representative Pokémon of different sizes and supported movement capabilities"): one hero
per size class from the hero pick, G0b's trainer set: Pichu (Tiny), Totodile (Small), Croconaw (Medium), Tauros
(Large), Feraligatr (Extra Large); and by movement, the capabilities that exist today: jump and dash for all, the
ledge rule D30 per Pokémon, and glide (the `glider` template of src/rules/traversal.ts) for one hero that has it, which
SH2 names from the species table. Fly and levitate are reserved kinds (R6d, R6e; `validateTraversal` rejects them), so
no hero has them and nothing tests them now; hover is wild-only and swim is water-only. The walkers and the watch use
the size classes; the owner's walk uses the heroes.

## 12. The switches

- **The shape switch:** `rules.world.shapes`, off by default, and the dev URL parameter `?shapes=1`. Off: a run or page
  refuses to load a map that has any part other than an axis box (a turned box, a convex part or an exact mesh), so the
  test ground cannot open, and SH4's change command is inert. The refusal sits where a run or the page loads a map
  (src/sim/run.ts, the page's loader), never in the generator: `generateAuthored`, tests/worldhash.test.ts and
  scripts/worldcheck.ts build every map whatever the switch.
  On: the test ground opens and objects may change. The readers' new paths (hulls, turned boxes, meshes, the inside
  rule, F202) carry no switch of their own: they act only where parts exist, and no shipped map has parts, so the
  replays stay as recorded either way (measured).
- **PC's switch:** `rules.collision.actors` (PC's), independent.
- **Together:** the four combinations all load. PC on with the shape switch off is PC as merged. The shape switch on
  with PC off is the test ground with Pokémon passing through each other. Both on is the case SH2 re-checks (section
  7). Neither is on by default without the owner's approval after play (D32 item 7).

## 13. The briefs

Refined from this design, each with a new "Written" line: docs/tasks/SH1.md (the pure library: forms, the hull,
generators, composition, the fit measure, in new files under src/world/shapes/ and src/rules/worldshapes.ts, as built: 3.8), SH2.md (PC
review, the contract change, physics, the controller fix, navigation's inside rule, the camera, the renderer, the
west half of the test ground, the switch), SH3.md (stacked routes, the root arch, the hollow, the bridge, the camera
report), SH4.md (identity, the change command, the tile queue, the scenario).

**One conflict with EA2, reported to `/design` (F205).** EA2d reads SH1's generators as its one shape source, as
docs/POOL_BASIN.md says. But EA2d assumes docs/ENVIRONMENT_ART.md 6.6, whose fit envelope is one tolerance (0.10 m; kit
0.05 m). Section 4 replaces it, for gameplay-relevant surfaces, with per-function tolerances that follow size and scale
(0.03–0.05 m ceilings; 0.10 m stays the hard cap). Art that fits 6.6 may fail section 4 on a small rock a Tiny reaches.
The briefs here do not change EA2d; `/design` decides whether 6.6 adopts section 4 before EA2d starts.

## 14. Findings and decisions

### Found, not fixed (ROADMAP)

- **F202** The controller's step-up leaves only axis boxes out of its carry (src/physics/controller.ts `roll`): a body
  never steps onto a turned box, a convex part or a closed mesh, however low. Measured and fixed on the spike (3.3);
  SH2 builds the fix.
- **F203** `NavWorld.replace` rebuilds the whole triangle soup on every geometry change (1.1–2.1 ms on the range and the
  rockfield) before it rebuilds the touched tiles. SH4 replaces only the changed object's triangles.
- **F204** `NavGraph.locate` reads a polygon's floor from its vertices and picks the nearest floor within the layer
  tolerance; two walkable layers closer than its read error could swap. On the stack yard both 3.6 m tops read 3.29 m
  (0.31 m low). SH3 tests an upper route 2.0 m over a lower one.
- **F205** EA2d's fit envelope (docs/ENVIRONMENT_ART.md 6.6: 0.10 m, kit 0.05 m) is wider than section 4's per-function
  tolerances. For `/design`, before EA2d (section 13).

### Decided without asking (D10)

Each can be undone without moving a recorded decision, a contract or a shipped baseline (nothing here merges code), and
each has a measured criterion. Items 1 and 2 are covered by the spike's measurements; items 3–6 by the test or gate
the building task adds, named with each item.
1. **The turned box's determinism by detmath and the hashed pose,** not by lattice corners. Alternative: G0b's "turned
   is a hull" (exact, but D32 forbids the forced form). Criterion: the controller's turned step equals the axis step to
   1e-6 m (measured: 0.450000 and 0.450000).
2. **The inside of an exact mesh by column runs.** Alternatives: horizontal sections (convex only; wrong for an arch in
   one piece), a convex decomposition (a dependency). Criterion: the stack yard's conclusive probes (3.4: inside the
   legs not walkable, under and on top walkable, every group); SH2's polygon-by-polygon test that no navmesh polygon
   lies inside a part.
3. **The tile queue: one tile per tick, in tile-index order.** Alternatives: the whole rebuild in the change's tick
   (21–22 ms at a corner: over a frame), a worker that applies at a fixed tick (deterministic only if the sim waits for a
   late worker; more machinery), smaller tiles for every map (moves the shipped navmesh replays). Criterion: a change
   complete in as many ticks as tiles in its old and new footprints (1–4 for an object under about 11 m); each tick's
   added cost against the crowd gate's p99. Covered by SH4's scope 8 test (a path through a removed object opens within
   that many ticks) and its tick-cost measurement (scope 4); the spike measured only the per-tile cost.
4. **The tolerance formula of 4.2** (size, scale and ceiling terms; the numbers as tunables). Alternative: one tolerance
   per archetype (Q15.7(b)), which D32 replaces. Covered by SH1's fit tests (the measure reads 0 on identical shapes and
   the signed offset on a known offset; the formula picks the smallest term, with a test-local rules object).
5. **The exact-mesh budget** (4 a map, 256 triangles each). Alternative: none (unbounded). Criterion: class C refuses a
   fifth mesh. Covered by SH2's class C budget check (its scope 3) and its crowd benchmark on the test ground (scope 10).
6. **The test ground's layout and the validation set** (section 11). Alternative: the G0b yard as is (it has no walkable
   boulder top, no terraces, no overlapping routes). Criterion: every D32 G1 feature is present, and every class
   reaches every feature it fits. Covered by navwalk on `shapeground` in SH2 and SH3 (their scope 10 and 7).

### For the owner

No question: D31 and D32 settle every choice a player would notice in this design. What to look for comes at each walk
(SH2, SH3, SH4).
