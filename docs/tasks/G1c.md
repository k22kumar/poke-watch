# Task G1c: the range's concept look, render side

**Type:** production implementation (render side, behind `?mesh=range`, which defaults off until X1a), with look choices
for the owner from a sheet of frames.

**Written:** 2026-12-02, main `09082e2`, by `/design`.

**Assumes:** D3, D8, D11, D12, D16, D20, D24, D25; WORLDGEN3D Q15.7–Q15.9, Q16.7, Q17 (points 4, 5 and 8), Q18.6, Q20,
Q23 (decisions 3, 4, 6 and 7, and "Also confirmed": visual geometry stays inside the Q15.7 envelope); G1a answer 4 (the
decoration limit); G1b answers 1, 2, 3 and 5 (docs/tasks/G1b.md "Answers"); F97, F151, F152, F156, F157;
docs/RENDER3D.md "Look values"; `docs/DESIGN.md` rows "The training range" and "Rendering and look".

## Goal

The owner opens the 3D training range and sees the place of the concept art, as far as today's layout and collision
allow. Nothing on screen lies about what stops a body, a shot or sight. The owner picks the look from a sheet of frames.

Experience goal, in the owner's words (2026-12-02, docs/reference/range-concept): "It is cultivated wilderness belonging
to Pokémon." "The central visual theme is monumental nature shaped by extraordinary creatures."

## The owner's direction (2026-12-02, as given)

From the first message:

> Use it as a style reference for the shape sheet and the archetype and kit-piece builders. [...] Keep every rule in the
> G1b brief: each visual stays inside its archetype's envelope, no authored image textures, decoration in reachable
> space stays under the low-eye limit (about 0.23 m), the fixed 11:00 light, and the signal colours are untouched. Add
> one shape-sheet variant that follows the art as closely as those rules allow.

From the answer to the gap list (ROADMAP D25, workstream 1):

> Proceed with the visual variant using the existing architecture.
>
> Use the provided concept art as the visual reference. Treat human-built structures in the references as stylistic
> references only.
>
> Preserve the intended natural, Pokémon-inhabited environment. Prioritize simplified organic geometry, intentional
> polygonal faces, cohesive materials, controlled colour variation, and clear gameplay readability. not all rocks need
> cracks or claw marks few in areas where makes sense fights have happened enough. ruin pillars, arch bridge in far
> distance for this level a small handful is ok abandoned or ruin human structures is ok.
>
> Do not treat the current geometric limitations as permanent art direction requirements.

Read the last line this way: this task keeps today's limits, and it must not build them into the look. The builders
take their shapes as data, so the same look draws the shapes that G0b's work brings later (scope item 3).

## Scope

1. **The style notes.** Read every picture in docs/reference/range-concept before any builder work.
   - Write the style notes into the sheet's folder before any capture. Include: colour swatches sampled from the
     pictures (stone lit and shadowed, grass, dirt, bark, leaves, water shallow and deep), the number and size of faces
     on a rock of the rock sheet, the bevel widths, where moss and grass sit, the plant shapes, and how sparse the wear
     marks are.
   - The style notes are the criteria. Tune against them, not against taste.
2. **A colour and light binding for the range.**
   - Add a new art key for the range. Do not change the `meadow` binding: the tile range and other tile maps read it
     (D8).
   - Take its colours from the style notes: stone with a warm lit tone and a cool shadow tone, vivid grass, warm dirt,
     turquoise water.
   - The shadow tint per role, the ramp and the normal mode are provisional look values (docs/RENDER3D.md "Look
     values"). A variant may set them.
   - The owner picked the hour (11:00), the key share (0.65), the facet tone (±0.06, by orientation), the paint set and
     the ink. A variant may change one of these only as a named variable that the sheet shows with and without.
   - Pointing the range at the new art key must not move its fingerprint. Confirm it with `worldcheck`.
3. **The builders, in the art's shape language.** Every visual stays inside its existing envelope.
   - **Rocks** (`rock`, `boulder`): few large flat faces, a broad top plane with a slight tilt, one or two broad
     bevels, a stepped shoulder where the envelope allows, no symmetry. Two rocks of one archetype differ, from a stable
     seed per piece.
   - **Shapes as data.** Write the rock builder to draw a formation from a list of convex pieces. Today the list is the
     archetype's proxy boxes. Do not write a builder that assumes one upright box.
   - **Kit pieces** (floors, walls, roofs, blocks, cheeks, ramps, stairs): drawn as natural stone and earth by role,
     with strata on steep faces and a grass lip where a `ground` top meets a rock side. Stay within the kit tolerance
     (0.05 m). Do not change any role in the map.
   - **Wood** (`stump`, `log`, `tree`): bark facets, endgrain rings as strokes, a root flare inside the envelope. The
     tree's canopy becomes layered leaf clusters like the art's. It stays dressing above 3.70 m.
   - **Top treatments** (Q23.3): moss or grass caps on rock and cliff tops. Mark 1 must hold.
   - **Wear marks** (cracks, claw marks, impact scuffs) are strokes. Place them by a wear field, not evenly: some near
     the targets and the cover rocks of the firing field, none elsewhere. The stroke density becomes the ceiling. Keep
     the wear field as data in `src/rules/styles/`.
4. **Dressing, in the art's language.** `dress` places it on its own stream. It is never hashed and never collides.
   - **In reachable space:** broad-leaf clumps, daisies, low ferns, pebbles, twig nests, stone rings. Each stays under
     the decoration limit (0.23 m today). The keep-outs do not change.
   - **Worn ground:** dirt patches and paths drawn on walkable ground, with no role change. They must pass the
     affordance lint and must not read as `soil`. If they cannot, leave them out and report it (F151).
   - **The backdrop**, beyond the play edge and the camera keep-out (9.30 m): cliffs that enclose the basin, far
     mountains, forest, bamboo stands, berry trees, the great tree, a waterfall, clouds. Add a small handful of ruined
     human structures far away (broken pillars, one arch bridge). The backdrop has no proxies and casts no shadows.
5. **Light and water.**
   - Let the tree canopies cast shadows on the ground. Measure the cost.
   - Water: the art's turquoise, lighter shallows, a foam line at the shore, ripple rings. All code-made. Opacity 0.78
     and flow 0 are the owner's values: show the art's water as a variant.
   - Draw `mist` emitters if the range's dressing writes one (the backdrop waterfall). If built, record it at F152.
6. **The sheet**, in `docs/looksheet/<date>-concept/` (method: docs/looksheet/README.md and
   docs/looksheet/2026-12-01-shape/README.md).
   - Write the pass marks and commit them before any capture. Use G1b's four marks on the new binding: mark 1 (ΔL\* ≥
     12) for every role, the signal check reads (255, 102, 32), the frame within 4.0 ms p95, the phantom-cover lint.
     Add: the affordance lint with no new exempt pair, roster camouflage under G1b's line, phantom concealment 0,
     dressing faults 0, each triangle budget.
   - Variants, one variable at a time:

     | Id | What changes |
     |---|---|
     | a-today | nothing: `b-neutral` on `meadow`, the control |
     | b-colour | the new binding's colour and light on today's shapes |
     | c-shape | the new builders and dressing on today's colours |
     | d-concept | everything: colour, light, shapes, plants, backdrop, water, shadows, wear marks |

     `d-concept` is the variant the owner asked for. `b-colour` and `c-shape` show which change does what.
   - Frames: the game camera at 11:00 with a creature in frame. Poses: G1b's three (the cover rocks, the terrace, the
     south waiting stations), the pond, the spawn looking at the firing field, and one view toward the backdrop.
     Capture `d-concept` with Tynamo (the lowest eye), Charmander and Hariyama.
   - Make a contact sheet that puts each `d-concept` frame beside the nearest concept picture.
   - Look at every frame before the report. Fix what the style notes call wrong.
   - The owner picks. Claude never picks. Until the pick, `?mesh=range` draws what it draws today, and each variant is
     reached by dev URL parameters.
7. **Measure. Do not assume headroom** (owner, 2026-12-02: "Do not assume the existing estimates or performance headroom
   are sufficient without validation").
   - Frame time with `tools/s2perf.mjs`, S2's 240-actor crowd, both backends, at 1920 × 1080 and 2560 × 1440, for
     `a-today` and `d-concept`.
   - Triangles and instances by layer against `RENDER_BUDGET`. Draw calls.
   - Load cost: the builders, the normals, the bakes.
   - `dist/index.html` bytes (≤ 3 MB) and the three side file's bytes, before and after.
   - Report each number against its budget and against G1b's number (docs/tasks/G1b.md "Measurements").
8. **Docs.** docs/RENDER3D.md ("The 3D range", "Look values": new values marked provisional), the sheet's README,
   `docs/DESIGN.md` row "Rendering and look" (status text only), docs/ROADMAP.md (the G1c row; F151, F152, F156).

## Out of scope

- The range's layout, colliders, proxies, archetype dimensions, `navInput`, markers, roles in the model,
  `gameplayHash`, `WORLD_VERSION` and `MODEL_VERSION`. The owner allowed these changes for the layout work (G1d), not
  for this task.
- Decoration taller than the decoration limit in reachable space. Tall plants inside the camera keep-out.
- The geometric restrictions themselves. G0b reviews them.
- The signal language and team colours (I2c). The station cue's design (G1b answer 2).
- The sim. All 16 replay scenarios stay as recorded.
- The tile game with every flag off (D8). The `meadow` binding.
- The time-of-day cycle (TD), `storybook` (SB).
- Changing the default look before the owner picks.

## Records to read

- CLAUDE.md; docs/PROCESS.md.
- docs/reference/range-concept/README.md and every picture in the folder.
- docs/ROADMAP.md: D25; the G1b, G1c, I2c and X1a rows; F97, F151, F152, F154, F156, F157.
- docs/tasks/G1b.md: "Answers" (1, 2, 3, 5), "Decided without asking", "Measurements".
- docs/RENDER3D.md: "The material family", "World meshes", "The 3D range (G1b)", "Dev parameters", "Measuring", "Look
  values", "Budgets".
- docs/looksheet/README.md; docs/looksheet/2026-12-01-shape/README.md.
- docs/WORLDGEN3D.md: Q15 (items 7–9), Q16.7, Q17, Q18.6, Q20, Q23.
- Code: src/rules/styles/{bindings,profiles,builders,budgets,resolve}.ts, src/rules/archetypes.ts,
  src/rules/maps/range.ts (the `style` key only), src/world/gen/dress.ts, src/world/presentation.ts,
  src/render/world3d/{builders,solid,mesh,devlayer,present3d}.ts, src/render/three/{view,worldmat}.ts,
  scripts/lib/rangelint.ts, scripts/toplint.ts, tools/range3d.mjs, tools/s2perf.mjs, tests/dress.test.ts,
  tests/presentation.test.ts, tests/rangelint.test.ts.

## Open questions

### Decide now

None. The owner's direction of 2026-12-02 answers them.

### Can wait (the work keeps both answers open)

- The pick itself. Every variant stays reachable by URL parameters until then.
- Ink on the concept look, the water's opacity and flow, and whether worn ground ships: each is a named variable on the
  sheet.

### Needs play (the owner, after the merge; "what to look for")

- Do the pixel Pokémon read against the new colours? Look at Charmander on warm dirt and a purple Pokémon before the
  mauve stone.
- From Tynamo's low camera, do the ground plants hide anything that matters?
- Does the range now read as a place that belongs to Pokémon, even with today's blocks under it?

## Gate profile

- `npm run check` (zero reds).
- `npx tsx scripts/gates.ts --profile render`. Every gate passes. No gate may be skipped or "not built yet".
- `npx tsx scripts/worldcheck.ts`: every map passes and the goldens are unchanged (`range` 6170447a390f2134,
  `range-slice` c2dcd2c4864ab720).
- `npx tsx scripts/worldhash.ts --check`.
- `npx tsx scripts/checksum.ts all`: all 16 scenarios as recorded.
- The page with every flag off, the tile `render=three` page and `?mesh=range` without variant parameters draw the same
  frames as `main`.

## Stop conditions

Stop and report for anything on the stop list in docs/PROCESS.md, and also when:
- the look needs a change to a collider, a proxy, the layout, a role in the model or a version;
- a golden map hash or a replay scenario moves;
- a piece of decoration must be taller than the decoration limit to read;
- a lint fails and the fix would change a look value the owner chose;
- the signal check fails, or the work needs any piece of I2c;
- the frame passes 4.0 ms p95 on the WebGL 2 backend, a triangle budget is passed, or `dist/index.html` would pass
  3 MB, and no builder change brings it back.

**Parallel work.** I2c also touches src/render/three, and its contrast lint reads the range's ground colours. If I2c
runs at the same time, preview conflicts with `git merge-tree --write-tree --name-only <your-branch> <other-branch>`
and compare the Assumes lines. Tell the owner that I2c's lint must run again on the binding the owner picks. G0b writes
docs and a spike only.

## F-number note

On main `09082e2` plus the `/design` commit of 2026-12-02, the last numbers are F157 and D25. Take F158 and up, and D26
and up. Check again at the time of writing (docs/PROCESS.md "F-numbers and D-numbers"); G0b may run at the same time.

## For the report

Add a `## For you to do` section: the command that serves the build, the exact page address of each variant with every
parameter, and the path of the sheet and of the contact sheet, each with a command that opens it.

Set the row to its end state on the branch.

## Record (2026-12-02)

Branch `feat/g1c-concept-look`, from `main` `89df470`. No owner question was open before code: the brief's direction
of 2026-12-02 answered them. The sheet, its marks and its numbers: docs/looksheet/2026-12-02-concept. The renderer's
side: docs/RENDER3D.md "The range's concept look (G1c)". This file stays as the task's record, as G1b's does.

### What was built

| Piece | Where |
|---|---|
| the style notes and the pass marks (committed before any capture, `ce4abc7`) | docs/looksheet/2026-12-02-concept/STYLE_NOTES.md, README.md |
| the designed binding `basin`, top treatments, the leaning side fill, the shallow-water colour | src/rules/styles/bindings.ts, timeofday.ts (`keysFor`) |
| a designed binding's look layer (shadow tints), the look preset | src/rules/styles/looks.ts, resolve.ts |
| the shape language on the shape block; the concept language's numbers and the wear field | src/rules/styles/profiles.ts, concept.ts |
| the concept builders' registry | src/rules/styles/builders.ts (`CONCEPT_BUILDERS`) |
| the concept builders: formation, stone kit, bark, canopy, wear marks | src/render/world3d/concept.ts, solid.ts (`ConvexPiece`, `cutBetween`, `pieceOfBox`, `prismSolid`) |
| the dressing, water and backdrop builders | src/render/world3d/conceptdress.ts |
| the concept dressing set | src/world/gen/dressconcept.ts; `dress` and `presentAuthored` take the set |
| the scene: decals, the canopy's shadow, the liquid's shallows, `art=`, `shapes=`, `look=`, `wopacity=`, `worn=`, `canopyshadow=` | src/render/three/view.ts, worldmat.ts, src/render/threeload.ts, src/render/world3d/devlayer.ts, mesh.ts, src/main.ts |
| the lints and tools on the sheet's variants | scripts/lib/rangelint.ts, scripts/rangelint.ts, toplint.ts, rangebuild.ts, tools/range3d.mjs (`concept`, `pose`), tools/conceptsheet.mjs |
| invariant tests | tests/conceptlook.test.ts (11 tests) |

### Deviations from the brief

- **Rocks (scope 3).** Built as the brief lists them. From play distance they still read as blocks with cut edges: the
  envelope gives 0.20 m of relief on a 2.0 m block, and a whole top can tilt about 2° inside it (the rock sheet's tops
  tilt 5° to 15°). ROADMAP F157.
- **Worn ground (scope 4).** Patches and chains of patches, not continuous paths: worn ground keeps 2 m clear of every
  target, station and throwable (the zero-density keep-outs). On `basin` it reads apart from soil (ΔL\* 15.3, ΔE 21.6,
  in a lint row of its own, none exempt). **On `meadow` it is left out, as the brief says** (F151): a dirt tone there
  is camouflaged against soil (ΔL\* 4.8, ΔE 7.5), so `c-shape` draws none. Review round 1 found that the first build
  drew it on `c-shape` and passed only under the known pair walkable against soil; worn ground is now a top treatment
  the binding chooses, and the lint gives it rows of its own.
- **Mist (scope 5).** No `mist` emitter is written, so none is drawn: the waterfall's splash is solid shapes, as the
  art draws it. F152 is unchanged.
- **Canopy shadows (scope 5).** Built and measured (no measurable cost). The range has one tree, so the art's dappled
  shade is not on the field. F162.
- **The contact sheet (scope 6)** is a page with linked frames and a picture of it; three more sheets show the
  variants, the three sizes and the named variables.
- **Light (scope 2).** Beyond the shadow tint the binding sets one new value: how far the side fill leans toward the
  key light. Without it every side facet away from the sun took one tone and a faceted rock read as a slab.
- **The pond pose** shows the player's own Pokémon partly in its behind-the-world stipple in every variant, the control
  included. F160.

### Decided without asking (D10)

Each can be undone without moving a recorded decision, a contract or a shipped baseline; a test or gate covers it; it
has a measured criterion.

1. **`basin` stands in its own list** (`DESIGNED_BINDINGS`), beside the transcribed bindings. tests/styles.test.ts
   holds the transcribed list to the old art keys. Alternative: add it to that list (a test edit). Test: conceptlook
   "basin is a designed binding".
2. **A second builder list and a `language` on the shape block**, not new entries in G1b's list.
   tests/presentation.test.ts holds that every registered G1b builder runs on the default range. Alternatives: branch
   inside G1b's builders (hidden), or replace them now (changes the default before the pick). Test: every concept
   builder runs on the range; G1b's rock, wood, tree, tuft and backdrop builders do not run in the concept language.
3. **`dress` takes the set as a parameter**, the block set by default (tests/dress.test.ts holds its 48 backdrop
   trees). Test: the default is the block set.
4. **Dev parameters** `art`, `shapes`, `look` (a preset that adds only the keys the address leaves out), `wopacity`,
   `worn`, `canopyshadow`. Test: conceptlook "the dev parameters".
5. **Shadow tints as a look layer of the binding** (`BINDING_LOOKS`), applied by `resolve` between the binding and a
   map's look. Alternative: a field on the binding (a second place for per-role shading). Test: `meadow` has none.
6. **The side fill's lean** ([0.24 toward the key light, 0.1 across]) as binding data read by `keysFor`. A transcribed
   binding multiplies by 1 and is unchanged; an open top still takes its base colour. Measured: the rock's side tones
   run L\* 42 to 61 with it, 47 to 57 without. Test: four side tones on `basin`, one on `meadow`; the open-top rule.
7. **Moss and worn ground are top treatments the binding chooses** (WORLDGEN3D Q23.3: "chosen per biome and role").
   On `meadow` a moss cap fails mark 1 against its pale rock (gap 4.0) and worn ground reads as soil, so `c-shape` draws
   neither. Test: no moss on a world surface and no worn ground without the choice; mark 1 and the affordance lint on
   every variant.
8. **`basin`'s soil is the art's middle dirt tone** (`#dc9462`). A dark soil failed mark 1 against the stone beside it
   (−6.2). **Its station plate is a pale blue-grey** (`#bccbe0`): G1b's slate was camouflaged against the mauve stone's
   sides (ΔL\* 0.2, ΔE 9.2). Both are provisional; F151 stays the owner's. Gate: the affordance lint, no pair exempt.
9. **A formation is a list of convex pieces** (`ConvexPiece`: an outer hull and the points to contain), each cut only
   between the two. A side's lean and turn are clamped inside the envelope's depth, and the top's tilt is as steep as
   lets it lie under the whole hull top; otherwise a strip of the hull's own face stays and two such strips are
   parallel. Test: the envelope at irregularity 0, 0.5 and 1; no two parallel sides; no level top.
10. **A ledge is clad by the stretches that show**, sampled on the top field every half metre, and a stretch that does
    not show is drawn as it collides. Alternative: G1b's all-or-nothing test per side (no lip on a pond's bank). Gate:
    the phantom-cover lint, 153 pieces.
11. **A log's cut ends are drawn as endgrain** with ring strokes (the model's side role there is `trunk`; no model
    role changes). Mark 1 lints the pair.
12. **The canopy is 4.4 m by 2.5 m** (G1b's is 2.6 by 2.2) and casts a shadow through a `cast` flag on its part. F154
    (a canopy can hide a body from a lens above 3.75 m) grows with it; the concealment lint's lenses stay below.
13. **Beside a drop a plant is lower**: the limit less the drop, eased back over 5 m. Reason and status: F161. Gate:
    the concealment lint (dressing covers 0; before the rule it covered three points of one body, in the channel, seen
    from the bank).
14. **Past the play edge the ground lies at the bounds' floor**, 5 m down, not at the field's level. Reason: F159.
15. **Worn ground, foam, caps and the far ground are in the world layer**, drawn with a depth offset (`decal`). The
    dressing layer dissolves near the lens (F97), and the ground under a lens would vanish.
16. **The waterfall stands on the west cliffs.** Their faces look toward the key light at 11:00; on the east side the
    fall was in shadow and read as a dark wall. Seen in frames.
17. **The world build skips two things** whose results it did not use: the corner table (read only by the crease and
    smooth normal modes) and the horizon search for a vertex more than 15.3 m past the field's edge (the search gives
    exactly 1 there). Today's look builds in 105 ms (131 in a probe of `main`); the concept look in 224 ms. The build
    now times the builders on their own (`stats.ms.parts`); before, their time was in none of its figures, and
    scripts/rangebuild.ts printed a negative time for the normals. Tests: tests/world3d.test.ts
    (unchanged), conceptlook "the build skips the horizon search".
18. **The lints**: `covers` lists what covered a body point; the known affordance pair applies on the map's own binding
    only; mark 1 adds the top treatments' pairs; worn ground is compared with every group but walkable in rows of its
    own, never exempt (`AFFORDANCE_MEMBERS`), so nothing new can pass under the known pair. Test: conceptlook "worn
    ground reads apart from soil, by its own row", "worn ground is linted where it is drawn".

### Measurements

docs/looksheet/2026-12-02-concept/README.md "Results" holds the table per variant. Against the budgets and G1b's
numbers (docs/tasks/G1b.md "Measurements"):

| | G1b (2026-12-01) | a-today (this task) | d-concept | Budget |
|---|---|---|---|---|
| GPU p95, WebGL 2, 1920 × 1080: run 2 (run 1) | 1.41 ms | 2.28 ms (1.49) | 2.33 ms (1.66) | 4.0 ms |
| GPU p95, WebGPU, 1920 × 1080: run 2 (run 1) | 1.84 ms | 2.62 ms (1.86) | 2.70 ms (2.04) | listed |
| GPU p95, WebGL 2, 2560 × 1440: run 2 (run 1) | not measured | 3.04 ms (2.38) | 3.00 ms (2.35) | listed |
| GPU p95, WebGPU, 2560 × 1440: run 2 (run 1) | not measured | 4.11 ms (3.25) | 4.24 ms (3.57) | listed |
| Draw calls (with the crowd, run 2) | 56 | 58 | 74 | none |
| World triangles | 4,535 | 4,535 | 35,067 | 150,000 |
| Dressing triangles (instances) | 18,124 (865) | 18,124 (865) | 19,806 (578) | 250,000 (6,000) |
| Backdrop triangles | 8,660 | 8,660 | 39,724 | 150,000 |
| Stroke triangles | 0 | 0 | 214 | 120,000 |
| World build in Chrome | 168 ms | 105 ms | 224 ms | none |
| of which the builders | not timed | 19.5 ms | 60.1 ms | none |
| of which the normals | 26 ms | 20.8 ms | 51.6 ms | none |
| of which the bakes | 64 ms | 56.5 ms | 103.3 ms | none |
| `dist/index.html` | 2,144,097 B | 2,166,863 B | the same file | 3 MB |
| The three side file | 914,807 B | 945,967 B | the same file | none |

Sources: the frame times are the sheet's perf-run1.jsonl and perf-run2.jsonl. Run 2 is the build of `ec147df` (it
draws what the branch's last commit draws; `4ae914d` changes only how the world build times itself) on a machine
that was not quiet (its screen saver was drawing on the same GPU when the run ended), so every figure is higher than
run 1's, today's look included; run 1 is a quiet machine and the build of `876964a` (before `e16901a`'s rock top and
lighter world build, and before `ec147df` took worn ground off `c-shape`). The triangles and the world build are the
sheet's report.json. Of the 214 stroke triangles 90 are wear marks and 124 are ring strokes on cut wood. G1b's 168 ms was its own run; a probe of `main` (`89df470`) on the day of this task
gave 131 ms.

