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
