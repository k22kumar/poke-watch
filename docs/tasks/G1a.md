# Task G1a: generator core and the 3D range, world side

Type: engineering, with design questions for the owner. Written: 2026-11-28, main 02291ca. Assumes: D8 to D16, the
camera review's close (CR, 2026-11-28).

## The brief (as given, 2026-11-28)

Task G1a: generator core and the 3D range, world side.

Read first:
- CLAUDE.md.
- docs/ROADMAP.md: row G1a (this is the brief), "Order (D13)", "Owner decisions",
  and follow-ups F25, F70, F74, F77, F94, F97, F99, F111, F120, F138.
- docs/WORLDGEN3D.md: Q22.6 (the task split), Q23, and "Open items"
  ("Numbers that G1 measures").
- docs/OVERHAUL_3D.md.
- docs/CAMERA.md "The game's camera".

Branch: create feat/g1a-generator-core off main (02291ca or later).
Work in a private worktree. Do not work in the shared checkout.
Save this brief as docs/tasks/G1a.md in your first commit.

Scope: the G1a row. Do not start G1b (the render side).

Changed since the row was written:
- The camera is final (owner, 2026-11-28). Size spaces from
  cameraClearance(rules), as the row says. Do not make rooms smaller for the
  closer camera. That is F138 and needs the owner's approval.
- The gate runner exists. Write scripts/worldcheck.ts so that the worldcheck
  gate in scripts/lib/gateprofiles.ts runs.

Before you write code:
- List every design question that the docs do not answer.
- Use /grilling for the ones that are costly to undo: the MODEL_VERSION bump
  for the endgrain role, the IR contract, the 64-bit hash.
- Ask the owner only what CLAUDE.md says to ask, in game terms.

Stops: as CLAUDE.md lists. Also stop and report if you need any I2a
(render) piece.

Done when:
- npm run check passes with zero reds.
- npx tsx scripts/checksum.ts all prints all 16 scenarios "as recorded".
- npx tsx scripts/gates.ts --profile world passes, with worldcheck built.
- docs/ROADMAP.md row G1a is updated.
- The report follows CLAUDE.md.

## Design questions the docs do not answer (2026-11-28, before any code)

Found by reading the brief's sources and the code on main 02291ca. Each question is filed under who settles it:
the owner in game terms (CLAUDE.md "Asking the owner"), the grilling (costly to undo), or Claude Code under D10. The
answers are recorded under "Answers" below as they arrive.

### Facts found while listing them

- **The sim cannot run on a WorldModel today.** `enterMap` (src/sim/run.ts) always builds the tile `World`, and the
  physics and navigation bridges build their worlds from the tile adapter's model of its live map
  (src/sim/physseam.ts `liveMap`). Even on the 3D stack the seam's `surfaceAt` lets the tile model pick the layer
  (src/sim/navseam.ts). The sim reads 31 tile extensions at 189 sites (cells, the prop overlay, the tide, vents, the
  habitat meta, the column reads). The row's "mesh-world seam" (D15) is therefore a new world behind the planned
  `rules.world.source = 'mesh'` flag (docs/OVERHAUL_3D.md "Migration rules"), which does not exist yet.
- **Physics and navigation ignore `when`.** A collider with `when: { feature, state }` would be built in every state.
- **Navigation does not read liquid volumes.** A real pond bed (Q3, F25 for generated maps) would be walkable navmesh
  under the water unless `emit` keeps it out of `navInput`.
- **`tests/worldmodel.test.ts` pins `MODEL_VERSION === 2` and the fifteen roles** (lines 286–287). Adding `endgrain`
  (F111) changes both figures, so that test must be amended: a test edit that needs the owner's word.
- **The render-side endgrain split** (`withEndgrain`, src/render/world3d/mesh.ts) is what draws stump and log tops on
  every adapter map today, and `tests/endgrain.test.ts` and `tests/looksheet.test.ts` pin it on adapter maps.
- **No 64-bit hash exists** in src/ (no BigInt either); `StateHasher` and `fnv1a` are 32-bit FNV-1a.
- **Q15.5 with the tilt ranges leaves few legal solid tops.** A top must not lie within 0.10 m of any body height
  (Tiny 0.55–0.65, Small 0.83–0.97, Medium 1.10–1.30, Large 1.56–1.84, Extra Large 2.21–3.57 m) nor in the step dead
  band (0.50–0.80 m). The legal tops are ≤ 0.45 m, 1.40–1.45 m, 1.95–2.10 m and ≥ 3.70 m (on the 0.05 m lattice). Today's
  range has 0.75 m cover rocks and a 1.5 m jump block, both illegal.
- **The camera rig's probe can run in Node** (src/render/rig3d.ts and rigworld.ts import no three), so the Q7(b)
  camera probe needs no I2a piece.

### For the owner, in game terms

1. **The range's layout.** Q22 lists about thirty stations but not where they go.
2. **Stations for abilities that do not exist yet** (climbing, burrowing, flying, diving, the stateful feature, the
   spawn barrier, the sandbox): Q22's notes say G1 builds their geometry now; D15 accepted only three inert stations
   at the cutover. Built now, the others are also inert at X1a.
3. **The cover rocks and the jump block** must move to legal heights (Q22.4 "re-snapped"): which heights.
4. **Decoration height against the lowest eyes (F97).** The 0.50 m dressing cap was derived for eyes at 0.60 m;
   eyes now go down to 0.33 m.

### For the grilling (costly to undo)

5. **The `endgrain` role and `MODEL_VERSION` 3** (F111): where the role sits, the test amendment, what happens to the
   render-side split on adapter maps.
6. **The space IR contract** (Q1, Q5, Q22.1): units, footprint shapes, how portals, links, pieces, volumes and
   stations are written, where the types and the range data live.
7. **The 64-bit `gameplayHash`** (Q19.4): the algorithm, the canonical bytes and what they cover, where
   `WORLD_VERSION` and the golden hash live, and the CI rule for a moved golden hash (Q19.6(b), "Notes for G1").

### Decided without asking (D10), unless the answers above change them

- **D10-1 The mesh world.** A `MeshWorld` implementing `WorldQuery` from the generated model, the physics world and
  the navmesh, behind `rules.world.source = 'mesh'` (valid only with both flags on). Its tile extensions are inert
  (no surface cells, no prop overlay, no tide, no vents), which is exactly D15's inert list: the tall grass's
  burning, the breakables and the timed hazard. Liquid contact comes from the model's liquid volumes with the tile
  rule (no bed). Flag off, nothing changes. Acceptance: a run on the mesh range spawns, walks, jumps, swims in the
  pond, hits a dummy and throws a throwable, in a test; every replay scenario prints as recorded.
- **D10-2 F70 on generated models only.** The 64-bit triangle floor height, contact heights and fit test apply where
  the model is not the tile adapter's (`isAdapterModel`, the precedent of the narrow agent's 4 / 5 cells), so the
  `-3d` and `-rapier` hashes do not move. Acceptance: those scenarios as recorded; a test that a walk on a generated
  ramp returns 64-bit heights.
- **D10-3 The pond's bed is not walkable navmesh** (faces under a liquid volume's surface stay out of `navInput`),
  so enemies route as on the tile pond. Acceptance: a test that no navmesh polygon lies under the pond's surface.
- **D10-4 The feature station** is its space, its geometry in the base state and its marker; no `features[]` record
  until the feature kind registry exists (after X1c). `when` stays unwritten by G1a.
- **D10-5 The dressing interface** (Q17.4, Q17.5): the `Dressing` record type, `dress()` with its own stream, and the
  keep-out validator with its tests; the range's instance list is G1b's to fill.
- **D10-6 Where the gates run.** `scripts/worldcheck.ts` builds the range, runs the `emit` backstops, class A
  through a `Probe` (navmesh paths per width group, Rapier sweeps) and class C, then real walkers of every size class
  with the enemy clipping of F120; exit 1 on any failure.
- **D10-7 The narrow rung 1.20 m** (D14): every derived number recomputed and listed, pinned by the neck test.
- **D10-8 The band margins** (Q6d) as derived constants in `src/rules/`, with a test pinning today's results.
- **D10-9 No new replay scenario** (the brief's "all 16"); the mesh range is covered by tests, and X1a records its
  baseline (Q22.7). Targets stay anchored to the spawn until X1a re-scripts them; the range emits a named marker at
  every target place.

## Answers

The owner's answers of 2026-11-28, in one reply, recorded as given (lightly trimmed to the decision).

1. **Layout: A.** Keep the spawn, the firing field, the terrace, the jump block, the pond, the grass and the
   throwables in their familiar areas. Group the new stations around them. 128 × 128 m is the ceiling, not a target;
   measure the actual walk times from the spawn. Keep the current `camera-clearance` dimensions (F138 unchanged).
2. **Future-ability stations: A, with guardrails.** Build the agreed geometry and named markers for future abilities
   in optional side areas, out of the normal practice route, and make their inactive status clear if players can see
   them. Each ability adds its behaviour when it lands. Normal pond swimming keeps working at the cutover. Any later
   change to collision, navigation or gameplay at those stations is a planned map change.
3. **Rocks and the jump block: A, 1.45 m.** Check that the rocks give useful cover to smaller bodies, leave larger
   bodies partly exposed, and can still be jumped onto. Recheck the firing lanes with the taller rocks in place.
4. **Decoration height: B.** In reachable space the decoration limit is the lowest supported eye height minus
   0.10 m (about 0.23 m today). Taller decoration stays outside the camera keep-out. G1b checks the result from
   Tynamo's view, including plants beyond the near-camera fade.
5. **Endgrain: yes to all four.** `endgrain` is the 16th role, `MODEL_VERSION` 3, and the version and role assertions
   of the contract test are amended to match. The legacy stump-top treatment stays on adapter maps; generated maps
   keep wood behaviour.
6. **The IR: yes, with two clarifications.** 5 cm units for authored geometry, shared clearance rungs and stable
   station ids; rectangles are enough for the first kit. For G1a the tunnel is explicitly narrow-group (it admits
   Tiny, Small and Medium); a true Tiny/Small-only tunnel is recorded for a separate clearance decision (ROADMAP F141).
   The existing version rules apply to the vocabulary, the model contract and changes to accepted maps; internal
   refactors that preserve those keep the same versions.
7. **The hash: yes, with a tighter contract.** 64-bit FNV-1a, the CI rule and the reason line. Include the map bounds
   and stable gameplay ids, including the keys used to find stations and targets. Exclude display labels and visual
   dressing. Keep the requirements stamp beside the fingerprint. Before recording the first golden, verify that the
   canonical bytes preserve the precision gameplay reads, and compare the result in Node and Chromium.

**Order of work (owner, same reply).** The mesh world stays in G1a. The first checkpoint is a small generated range
slice loaded through the normal match entry point: a player spawns, walks, jumps, swims, hits a dummy and throws a
loose object, before the full station list is built. All 16 existing replays stay as recorded; a focused mesh-range
test is added; the new range replay baseline is X1a's. Then the full range, the world checks and the measurements.
G1b keeps the render work.

### What the answers change in the plan

- **Precision (answer 7).** The canonical bytes write each value at the precision the model stores and gameplay
  reads: a plain number (box centres and half extents, levels, marker positions: f64 in the model, read as f64 since
  F70) as its 64-bit pattern, a typed array's elements as their own bits (f32 positions, u32 indices, u8 areas). This
  replaces Q19.4's "floats as 32-bit patterns", which would let two maps that differ in what the controller reads hash
  alike. A test perturbs a box top by one f64 ulp and expects a new hash.
- **Ids (answer 7).** Marker names (station and target keys), space, portal, feature and breakable ids, and the
  bounds are hashed; `meta` (display name, source label, seeds) is not.
- **Future-ability stations (answer 2)** sit in side areas off the practice route. Each station record in the range's
  data (src/rules) names the task or ability it waits for (`waits`); the model is not changed for it. G1b draws the
  "not active yet" cue from that record, keyed by the station's marker name.

## Record (2026-11-28)

### What was built

| Piece | Where | Notes |
|---|---|---|
| The space IR and the AuthoredMap | `src/world/ir.ts` | lattice cells (0.05 m); rectangles; named rungs; stable station ids; `waits` on a station |
| The envelope | `src/rules/envelope.ts`, `rules.gen` | rungs, step and slope bands, legal tops, the dressing height, the camera numbers, all derived |
| Archetypes | `src/rules/archetypes.ts` | rock, boulder, stump, log (endgrain tops), tree, hedge, rail, pillar; exaggeration 1.25 on plan extents |
| `build` | `src/world/gen/build.ts` | floors less nested spaces, rooms and pens with portals, roofs, blocks (overhead too), ramps with cheeks, terrain patches, proxies, volumes, markers |
| `emit` and its backstops | `src/world/gen/emit.ts` | boxes, wedges, terrain chunks (FIX_INTERNAL_EDGES); navInput; outward render chunks per role and 64 m cell; band, clearance (point-wise), gap and class C |
| Gates A and C, the Probe | `src/world/gen/gates.ts`, `src/world/probe.ts`, `src/nav/probe.ts`, `src/physics/probe.ts` | reach and return, refusal, jump and swim, links, no pits; budgets |
| The 64-bit hash | `src/core/hash64.ts`, `src/world/hash.ts` | FNV-1a 64 in 16-bit limbs; f64 for plain numbers |
| Dressing | `src/world/gen/dress.ts` | the record, `dress()` on its own stream, the keep-out validator |
| The mesh world | `src/sim/meshworld.ts`, `rules.world.source`, `rules.world.map` | a run plays the generated range on the 3D stack |
| The range | `src/rules/maps/range.ts` | `range` (128 × 128 m, 37 stations) and `range-slice` (the first checkpoint) |
| F70 on generated meshes | `src/physics/exactmesh.ts` | floor height, contact height and capsule fit in 64-bit |
| F120 | `rules.nav.funnelMargin` | portals shrunk 0.1 m at both ends in the funnel, generated maps only |
| Gates and tools | `scripts/worldcheck.ts`, `scripts/lib/meshwalk.ts`, `scripts/worldhash.ts`, `scripts/hashrule.ts`, `.github/workflows/worldhash.yml`, `scripts/rungcheck.ts`, `scripts/worldbench.ts`, `scripts/camprobe.ts` | |

### Decided without asking (D10)

Each can be undone without moving a recorded decision or a shipped baseline, is covered by a test or gate, and has a
measured criterion.

1. **The mesh world (D10-1)** as planned. Its tile extensions are inert; `los` is true (walls block enemy and planar
   shots on a 3D map). Alternatives: a tile World over a rasterised shadow map (rejected: it would let Fire burn the
   shadow's grass, against D15's inert list). Test: `tests/meshrange.test.ts`.
2. **F70 on generated maps only (D10-2).** Alternatives: everywhere (moves the `-3d` and `-rapier` replays).
   Measured: on 34k terrain triangles the controller costs 91–96 µs per body-tick with the 64-bit fit and 3.5 ms with
   Rapier's f32 fit. Test: `tests/exactmesh.test.ts`.
3. **No navmesh under liquids (D10-3).** A liquid space's floor is not walkable. Test: `tests/worldgen.test.ts`.
4. **The feature station (D10-4)**: geometry and marker only; `features[]` stays empty; nothing writes `when`.
5. **Dressing (D10-5)**: generic ground cover (`flowers`, at most the answer 4 limit) and a backdrop ring past the
   9.30 m keep-out; G1b owns the archetypes' looks. Test: `tests/dress.test.ts`.
6. **Where the gates run (D10-6)**: `scripts/worldcheck.ts`, about 2 minutes for both maps with walkers.
7. **Exaggeration 1.25** (Q23.7) on proxies' plan extents, rounded up to an even cell count so faces stay on the lattice;
   heights are never scaled. Alternatives: 1.0 (no chunkiness), 1.5 (rocks 2.4 m wide).
8. **A nested space is the kit's only overlap.** A child space's rectangle cuts its parent's floor; stacked spaces wait for
   G2a. Points under a parent's roof are covered by the point-wise clearance check.
9. **Ramp cheeks**: every ramp and stair flight has walls to 3.70 m along both sides, so no side of a slope meets a
   walkable floor inside the step dead band.
10. **The jump block is a nested space** (its station stands on its top).
11. **Exemptions from "no pits"**: polygons inside a kill volume (Q21.3), in a space whose only station waits for a
    future ability (answer 2), or a group's polygons in a space that refuses that group (Q7).
12. **Box tops are the model's f64 `centre + half`** (29 / 20 rounds to 1.45 exactly, but `centre + half` can land one ulp
    off, as 1.4500000000000002 for the jump block). The controller and the hash read the same value. Alternative
    searched: choosing bottoms so every sum is exact (216 of 10,232 lattice tops still missed).
13. **`rules.nav.funnelMargin` 0.1 m, generated maps only.** Measured on the range: the deepest enemy clip falls from
    0.090 m to 0.025 m. Tried first and not kept: a tighter contour simplification (1.3 → 0.3 cells: no change, the cut
    is Recast's chamfer erosion at convex corners).
14. **FIX_INTERNAL_EDGES on generated trimeshes**, as Q3 asks; adapter meshes unchanged. Cost: build 33 ms for 82k
    triangles (the Rapier build target is 50 ms). Test: `tests/seams.test.ts`.
15. **The golden records both maps** (`range`, `range-slice`) with `requirementsHash: null` (an authored map has no
    `compile`).
16. **`scripts/lib/crowd.ts`** asks the seam where the world has no tile grid, so `perf-sim` runs on the mesh range;
    tile runs are unchanged.

### Measurements

**Generation** (Node, the owner's M3 Max): the range 12.5–17 ms median of 5; the slice 0.7 ms. The range is 162
colliders (159 boxes, 3 trimeshes of 952 triangles), 1,092 walkable and 2,868 render triangles, 49 markers, 161 KB.

**Fingerprints**: `range` 5606a414c3f10255, `range-slice` 4e894c7b698404fb at WORLD_VERSION 1; 6170447a390f2134 and
c2dcd2c4864ab720 at WORLD_VERSION 2 (the 1.60 m Large rung). Node 24.21.0 and HeadlessChrome 158.0.8127.18 give the same
values each time.

**Controller cost** (`scripts/worldbench.ts`, the game's resolver, 6 bodies, 1,200 ticks; µs per body-tick):

| World | Trimesh triangles | Controller | Ray | Sweep | Rapier build |
|---|---|---|---|---|---|
| one floor box | 0 | 13.6 | 0.75 | 1.0 | |
| terrain 64 × 64 m | 8,704 | 100.7 | 1.64 | 15.8 | 9.9 ms |
| terrain 128 × 128 m | 33,792 | 95.7 | 1.80 | 17.0 | 15.5 ms |
| the same, Rapier's f32 fit (no F70) | 33,792 | 3,531 | 1.21 | 14.8 | |
| terrain 200 × 200 m | 81,600 | 95.6 | 1.65 | 15.5 | 32.9 ms |
| the range (boxes and trimeshes) | 952 | 15.0 | 0.92 | 1.7 | 1.2 ms |
| the range, every box merged into trimesh | 2,860 | 29.0 | 1.37 | 2.7 | 2.8 ms |

- The cost does not grow with the triangle count (the controller meets only nearby triangles), so the 80,000 cap is not
  set by controller cost. The cap can stand.
- The hybrid wins (Q3's tie-break): structures stay boxes.
- At 6 controllers on terrain the partners cost about 0.57 ms a tick.

**Proxies** (Rapier per call, µs: a ray and a ball cast): a rock as a box 0.65 / 2.2, as a cylinder 2.6 / 3.5, as a
16-point hull 1.1 / 3.3; a ramp as a trimesh 0.55 / 5.2, as a hull 0.88 / 2.5. Boxes stay the rock proxy. A hull would
halve a ramp's sweeps, but ramps are few and a hull adds a collider shape to the model (Q3d's condition): not proposed.

**The crowd on the mesh range** (`PERF_RULES='{"world":{"source":"mesh"}}' npx tsx scripts/perf-sim.ts 500 --repeat 3
--physics rapier --nav navmesh`): min of 3 p95 1.375 ms, p99 1.560 ms (gate 2 / 3 ms: PASS). Physics is 42.1 % of the
mean tick and 51.3 % at the p95 ticks; navigation 7.4 %; enemy moves 27.8 %. Navmesh build at entry: 307–353 ms.

**The rungs at every plan offset** (`scripts/rungcheck.ts`; 0..9 cm against the 0.1 m cells):

| Gap | Narrow (5 cells) | Large (7 cells) | Extra Large (9 cells) |
|---|---|---|---|
| 1.10 m | shut | shut | shut |
| 1.20 m (narrow rung, D14) | open at all 10 | shut | shut |
| 1.30–1.50 m | open | shut at all 10 | shut |
| 1.50 m (Q7's Large rung) | open | **shut at all 10** | shut |
| 1.60 m (the Large rung since F145) | open | open at all 10, there and back | shut |
| 1.90 m | open | open | shut |
| 2.00 m (any rung) | open | open | open at all 10 |

Every number derived from the narrow rung (F77): it admits Tiny, Small and Medium and refuses Large; it keeps 0.12 m
under Large's 1.32 m footprint and 0.28 m over Medium's 0.92 m; it leaves the narrow agent a 0.20 m strip of navmesh
(two cells); Medium's overhang on the 5-cell agent is none (the agent is wider than the body).

**Walk times from the spawn** (the Medium trainer; every size class within 1 s of it): the throwables 0.5 s, the cover
rocks 1.6 s, the firing field 2.3 s, the tall grass 2.6 s, the terrace 7.2 s, the south stations 6.5–10.4 s, the west
stations 9.9–13.0 s, the north stations 11.8–15.0 s (the camera corridor is the farthest).

**Enemy clipping (F120)**: 86 pursuits on the range, the deepest 0.025 m (the limit is 0.06 m).

**The camera probe (Q7b)** in the camera room (10.40 × 12.00 m, ceiling 3.70 m; `scripts/camprobe.ts`):

| Body | Eye | Under the ceiling | Follow distance fits | Far bound fits |
|---|---|---|---|---|
| Large, 1.84 m | 1.65 m | 2.05 m | 3.86 m in 72.5 % of poses | 6.43 m in 46.1 % |
| Extra Large class, 2.40 m | 2.16 m | 1.54 m | 5.04 m in 61.3 % | 8.40 m in 25.6 % |
| giant at the cap, 3.57 m | 3.21 m | 0.49 m | 5.40 m in 54.7 % | 9.00 m in 22.5 % |

Every lens keeps the 0.45 m deck clearance under 3.70 m. The poses where the arm does not fit are bodies backed
against a wall, where the rig pulls in.

### Owner questions raised by the first run, and their answers (2026-11-28)

1. **The Large rung (1.50 m) did not admit Large on the navmesh** (ROADMAP F145): shut at every offset; 1.60 m is open
   at every offset and still refuses Extra Large (0.16 m from its footprint). D14's question for the Large rung.
   **Answer 1A:** "Set the shared Large doorway width to 1.60 m for generated maps and keep the current navigation
   clearance. Add the same alignment test we use for the narrow doorway. Large should be able to get through and back,
   and Extra Large should stay blocked. I approve the planned generator-version bump and Range fingerprint update."
   Done: `rules.gen.widths.large` 1.60, `tests/rungs.test.ts` (open there and back at all ten offsets, Extra Large
   refused), `WORLD_VERSION` 2, the goldens re-recorded with the reason line (`720b740`).
2. **Q22.4's 0.50 m step and 0.80 m wall are illegal under Q15.5 with the tilt ranges** (ROADMAP F146). 0.50 m is
   within 0.10 m of the shortest Tiny (0.552 m) and 0.80 m of the shortest Small (0.828 m). **Answer 2A:** "Keep the
   0.45 m walk-up step and the 1.40 m jump wall. Update the station descriptions to match what players encounter. Keep
   exact threshold tests in automated fixtures." Done: the stations read "a 0.45 m step every Pokémon walks up" and "a
   1.40 m wall no Pokémon walks up; a jump clears it"; `tests/thresholds.test.ts` builds the 0.50 m and 0.80 m edges in
   kit fixtures that never ship (every size class walks up 0.50 m and the navmesh joins it; 0.80 m is refused by both;
   the shipped rules refuse both heights). The controller's own 0.60 / 0.62 m thresholds stay `tests/stepping.test.ts`'s.

After the answers: worldcheck passes on both maps; the fingerprints are `range` 6170447a390f2134 and `range-slice`
c2dcd2c4864ab720 (WORLD_VERSION 2; the same in Node 24 and headless Chromium 158).

### Closing gates (2026-11-28, `0e0ee75`, rebased onto `main` `4f95974`)

- `npm run check`: 818 tests, 817 pass, 0 fail, 1 todo; `dist/index.html` 2,082 KB.
- `npx tsx scripts/checksum.ts all`: 16 of 16 as recorded.
- `npx tsx scripts/gates.ts --profile world`: 9 pass, 0 fail (`.gates/0e0ee75bf3d9-world.json`): worldcheck every map
  passes; navwalk-3d 2 known, 0 new or different; stuckwatch-3d 0 TRAPPED; navhash 6 of 6 as recorded; perf-sim-3d min of
  3 p95 1.577 ms, p99 1.920 ms (the flags-off reference 0.692 / 0.952 ms).
- `npx tsx scripts/worldhash.ts --check`: the same fingerprints in Node 24.21.0 and HeadlessChrome 158, equal to the
  golden (`range` 6170447a390f2134, `range-slice` c2dcd2c4864ab720).
- `npx tsx scripts/hashrule.ts main HEAD`: 16 commits checked; the two that record or move a golden carry their reason.
