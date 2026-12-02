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
