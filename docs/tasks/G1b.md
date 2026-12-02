# Task G1b: the 3D range, render side

**Type:** production implementation (render side, behind flags that default off), with look choices for the owner.

**Written:** 2026-12-01, main `6f32193`.

**Assumes:** D3, D9, D11, D12, D13, D15, D16, D20, D24; WORLDGEN3D Q15.7–Q15.9, Q16.7, Q17, Q18.6, Q20, Q22, Q23 (with
its "Confirmed by the owner" points); the owner's G1a answers 1, 2, 3 and 4 (docs/tasks/G1a.md "Answers"); F97 (D16:
dressing fades near the lens), F104, F145, F146; `docs/DESIGN.md` rows "The training range", "Rendering and look" and
"World generation"; the ROADMAP X1a row ("bet": the owner plays the 3D range before X1a).

## Goal

The owner opens the 3D training range in the browser and plays it. The world reads clearly from the game camera at
every body size, and nothing on screen lies about what stops a body, a shot or sight.

Experience goal, in the owner's words: the range is "a place to learn a Pokémon with no fail state" (DESIGN.md), and
the bet X1a rests on is "the 3D range plays better than the tile range" (ROADMAP X1a). G1b gives the owner the range to
judge that bet.

## Scope

1. **The page opens the 3D range (F147).**
   - Add one dev URL parameter that plays the range with `rules.world.source = 'mesh'` and `rules.world.map = 'range'`.
     It needs both flags (physics on Rapier, navigation on the navmesh). Either turn them on with it, or refuse with a
     console message. Choose under D10.
   - Do not reuse `?world=` or `?map=` with a new meaning: `?world=authored` and `?map=<location>` already pick the tile
     world (src/main.ts lines 290–291).
   - `ThreeHost.world(ctx)` returns the generated model, its art key and its lamp emitters. Today it always builds
     through the tile adapter (`fromArenaMap`, src/render/threeload.ts).
   - Call `dress()` (src/world/gen/dress.ts) for the range. Nothing in `src/` calls it today. Draw its instances, its
     backdrop and its emitters.
   - Check first what the page reads from the tile `World` (the camera rig, the HUD, the minimap, damage numbers, the
     fixed views). Make each read work on the mesh world, or switch it off on the mesh world and list it in the report.
   - With every flag off, the page is unchanged.
2. **The render-side mesh builders** (Q14.1, Q23 "Registries": ids in `src/rules`, a `Record` of implementations).
   - Kit pieces: floors, walls, decks and roofs, ramps and stairs with their cheeks, blocks. Terrain stays smooth.
   - Archetype visuals: rock, boulder, stump, log, tree (trunk and canopy), hedge, rail, pillar
     (src/rules/archetypes.ts). Each visual fills its proxy shrunk by the archetype's `tolerance` and stays inside the
     proxy grown by it (Q15.7). The tree's canopy stays dressing above reach.
   - Dressing: the instances `dress()` places, the backdrop ring and any atmosphere emitters. In reachable space no
     dressing is taller than the lowest eye less 0.10 m (0.23 m today; G1a answer 4). Taller dressing stays outside
     the 9.30 m camera keep-out. Dressing materials pass `LensDissolve` (F97, D16). Emitters meet the overlap bound of
     at most 4 at a vertex (Q20(c)).
   - Liquids: the pond's three tiers on I2a's liquid material. Keep opacity 0.78 and flow 0 unless the owner picks
     otherwise from the frames (scope item 7).
   - The profile's `shape` block (chamfer width, irregularity, minimum thickness, stroke density;
     src/rules/styles/profiles.ts) drives the builders. Visual geometry never moves a model vertex (Q23 "Also
     confirmed").
3. **The kit-piece skin list** (Q23 open item: "where the kit-piece list for the render-side skins travels"). The
   render chunks carry a role only. The model has no list of placed pieces, apart from `breakables`. Settle where the
   list travels in a grilling before code (open question G below).
4. **Front faces only on generated maps (F148).** `emit` winds every face outward (F104). Give world materials
   `FrontSide` and cull back faces on generated maps. Adapter maps keep `DoubleSide` until X1b
   (src/render/three/worldmat.ts line 138).
5. **"Not active yet" cues** at every station whose record has `waits` (G1a answer 2), in the form the owner picks
   (open question 2). No cue imitates the signal language (Q23.4): no keyline, signal pattern, pulse or team colour.
6. **The range's readability lints** (class F: render-side, offline, never a generator gate; Q12(d), Q15.8, Q16.7,
   Q18.6, Q23.3). Run each on the generated range at its fixed hour (11:00).
   - **Tops against sides:** extend `scripts/toplint.ts` (mark 1, ΔL\* ≥ 12) to every role the range draws,
     `endgrain` included.
   - **Affordance groups read apart:** walkable (`ground`, `path`, `floor`), blocking (`cliff`, `wall`), `soil`,
     `hazard`, each liquid, and the cue set of Q16.7(b) (climbable, concealment screens, the station cue).
   - **Roster camouflage:** the range's targets and the featured heroes against every resolved role they can stand
     before. Use today's thresholds (src/render/metrics.ts: camouflaged is ΔL\* < 12 and ΔE < 20). The fix for a
     camouflaged sprite is rim light or outline, never a change to the sprite (Q18.6(c)).
   - **Phantom cover:** rays from sampled directions hit the visual mesh and the proxy; the first hits agree within the
     archetype's tolerance (Q15.8).
   - **Phantom concealment:** what hides a body on screen matches `blocksSight` per kind. Dressing never hides a body.
   - Where a lint has no recorded threshold, set a provisional one from measurement and record it under D10.
   - Gate each lint in a test where it runs headless. Otherwise add it as a gate in `scripts/lib/gateprofiles.ts`,
     in the `render` profile.
7. **Frames for the owner.**
   - **The shape sheet.** Write the pass marks before any capture: mark 1 passes for every role, the signal check
     still reads (255, 102, 32), the frame stays within 4.0 ms p95, and the phantom-cover lint passes. Capture about 4
     variants of the `shape` block (for example chamfer 0 or small × strokes off or on) from the game camera at 11:00,
     with a creature in frame. Write the frames, a table of variants and the marks to `docs/looksheet/<date>-shape/`.
     The owner picks; Claude never picks. Until the owner picks, ship neutral values marked provisional, as I2a did.
   - **The station set.** Capture each core station, the pond, the tall grass and one waiting station from the game
     camera with Tynamo (the lowest eye, 0.33 m), Charmander and Hariyama. Include the plants beyond the near-lens fade
     from Tynamo's view (G1a answer 4).
8. **The merge check with every flag on.** Add a gate `range-3d` to the `render` profile: `tests/browser/range.py`
   with physics, navigation, the mesh world and `render=three` on. Teach `range.py` to assert that the run really is on
   the mesh world, as it does for Rapier and the navmesh. Keep the existing `range-three` gate as it is.
9. **Measurements**, in the report and docs/RENDER3D.md:
   - frame time on the 3D range with `tools/s2perf.mjs`, both backends, 1920 × 1080: within `RENDER_BUDGET.frameMs`
     (4.0 ms p95; src/rules/styles/budgets.ts);
   - triangles and instances against the budgets (Q20; `RENDER_BUDGET`: strokes, backdrop, particle cards);
   - the load cost (top field, normals, bakes, builders);
   - `dist/index.html` bytes (≤ 3 MB) and the three side file's bytes, before and after.
10. **Docs.** docs/RENDER3D.md (a section on the 3D range and the builders), docs/RANGE.md "The 3D range",
    docs/WORLDGEN3D.md (the skin-list open item answered; a short "What G1b built"), the DESIGN.md rows "The training
    range" and "Rendering and look" (status text only), docs/ROADMAP.md (the G1b row; F97, F104, F105, F147, F148).
    For F105: leave the tile maps' lamp pools alone (they go at X1b); record that the range's emitters pass the bound.

## Out of scope

- The range's gameplay: its layout, colliders, `navInput`, markers, `gameplayHash`, `WORLD_VERSION` and
  `MODEL_VERSION`. The only exceptions are the ones the owner approves in open questions 1 or G.
- The sim. All 16 replay scenarios stay as recorded.
- The signal language and team colours (I2c, D16).
- Turning any flag on by default, the Settings entry for the renderer (F107), the re-scripted range replays and the
  fade-rate report (F100): X1a.
- The camera: F133 (big bodies' lens jumps beside walls), F138 (room sizes).
- The time-of-day cycle and the grazing-sun stripes (TD; F110), `storybook` (SB), the cave station (F102).
- I4's behaviours: the tall grass's burning, the breakables and the timed hazard stay inert (D15).
- The tile game with every flag off (D8).

## Records to read

- CLAUDE.md; docs/PROCESS.md.
- docs/ROADMAP.md: the G1b and X1a rows; "Order (D13)"; D9, D11–D16, D20; F97, F104, F105, F107, F110, F111, F138,
  F145–F149.
- docs/tasks/G1a.md: "Answers" (1–4 bind this task), "Decided without asking" 5, 7, 11, and "Measurements"
  ("Proxies").
- docs/WORLDGEN3D.md: Q15 (items 7–9), Q16.7, Q17, Q18.6, Q20, Q22, Q23, "What G1a built and settled", "Open items".
- docs/RENDER3D.md: "How it loads", "The material family", "World meshes", "Dev parameters", "Measuring", "Look
  values", "Budgets".
- docs/RANGE.md: "The 3D range".
- docs/DESIGN.md: "Systems", the rows named on the Assumes line.
- Code: src/rules/archetypes.ts, src/rules/maps/range.ts, src/rules/styles/profiles.ts, src/rules/styles/budgets.ts,
  src/world/gen/dress.ts, src/world/gen/emit.ts (`Emitted`, the render sink), src/world/model.ts, src/render/threehost.ts,
  src/render/threeload.ts, src/render/world3d/mesh.ts, src/render/three/view.ts, src/render/three/worldmat.ts,
  src/main.ts (the URL parameters), tests/browser/range.py, scripts/lib/gateprofiles.ts.

## Open questions

### Decide now (the owner, in one batch, in game terms)

1. **The rocks' shape.** The cover rocks stop bodies and shots as a box (1.6 × 1.2 m, 1.45 m tall). Their drawn shape
   must stay within 10 cm of that box, so a shot never stops in clear air. In play, a Charmander behind a rock sees a
   chunky faceted block, not a round boulder.
   - **A (recommended): faceted blocks inside the box.** No map change; what you see is exactly what stops a shot.
   - **B: rounder rocks whose collision follows their shape.** A new collision shape and a planned map change (the
     range's fingerprint is re-recorded); about a day more; each shot or movement test against a rock costs about 1.5 to 1.7
     times as much (measured in G1a); the range has few rocks, so the effect on game speed
     should be small.
   - **C: rounder drawn rocks with the same box.** Shots stop up to 25 cm in visible air, or pass through visible rock
     edges. Not recommended.

   *For the record:* WORLDGEN3D Q15.7–Q15.8; G1a "Measurements" ("Proxies": a ray and a ball cast, box 0.65 / 2.2 µs, 16-point hull
   1.1 / 3.3 µs); the art
   assessment recommended hull proxies "unless the measurement says no"; the row's "hull-proxy visuals". B adds a
   collider shape to the model: `MODEL_VERSION` 4 and `WORLD_VERSION` 3, a moved golden with a reason line.
2. **How a "not active yet" station looks.** Some practice stations wait for abilities that are not in the game yet
   (the flight course, the climbing wall, the burrow exit). The owner asked that players can tell they are inactive.
   - **A (recommended): a small signpost with the ability's icon, and the station's surfaces in a muted tone.** Clear
     at a glance from a distance; a few hours.
   - **B: the muted tone only, no signpost.** Cheaper; a new player may still walk in and wonder why nothing happens.
   - **C: a message on screen when you step in.** Nothing in the world changes; needs HUD work.

   *For the record:* G1a answer 2; the station's `waits` record; Q16.7(b) (the cue reads apart); Q23.4 (no cue
   imitates the signal language).

### Decide before code (the grilling: costly to undo)

- **G. Where the kit-piece skin list travels.** Recommended: beside the model, as plain data that is never hashed,
  like `Dressing` (for example a `skins` list on `Emitted`, one entry per placed piece: its archetype or kit-piece id,
  its box and its quarter turn). No `MODEL_VERSION` change and no golden move. Alternatives: a model field (a contract
  change and a `MODEL_VERSION` bump), or the render side re-deriving it from the `AuthoredMap` (this fails for G2a's
  generated maps unless they keep their IR). G2a reads the answer.

### Can wait (the work keeps both answers open)

- The `shape` block's values: the owner picks from the shape sheet (scope item 7). Ship neutral values until then.
- The pond's look (opacity 0.78, flow 0 since I2a): the frames show it; change it only on the owner's word.
- Provisional thresholds for the lints with no recorded number (scope item 6).

### Needs play (the owner, after the merge; "what to look for")

- Low eyes: does decoration near Tynamo's lens hide anything that matters (F97)?
- Scale: at the low camera, do the large flat faces give a sense of size?
- Sprites in the low-poly world: do the pixel Pokémon read against the ground?
- The inactive stations: can you tell at a glance what is not active yet?

## Gate profile

- `npm run check` (zero reds).
- `npx tsx scripts/gates.ts --profile render`, with the new `range-3d` gate in it. Every gate passes. No gate may be
  skipped or "not built yet". "GATES PASS, INCOMPLETE" is not a pass.
- `npx tsx scripts/worldcheck.ts`: every map passes, and the goldens are unchanged (`range` 6170447a390f2134,
  `range-slice` c2dcd2c4864ab720), unless the owner chose option B in question 1.
- `npx tsx scripts/worldhash.ts --check`: the same fingerprints in Node and headless Chromium.
- `npx tsx scripts/checksum.ts all`: all 16 scenarios as recorded (it runs inside the profile too).

## Stop conditions

Stop and report for anything on the stop list in docs/PROCESS.md, and also when:
- the work needs a change to the model's gameplay content, a new collider shape, or a `WORLD_VERSION` or
  `MODEL_VERSION` bump that the owner has not approved;
- a replay scenario or a golden map hash moves;
- the page with every flag off draws anything different;
- a dressing piece or a station cue must be taller than the limits in scope item 2 to read;
- a lint fails and the fix would change a look value the owner chose (docs/RENDER3D.md "Look values");
- the signal check fails, or the work needs any piece of I2c;
- `dist/index.html` would pass 3 MB, or the frame passes 4.0 ms p95 and no builder change brings it back.

If I2c runs at the same time, both tasks touch src/render/three. Preview conflicts with
`git merge-tree $(git merge-base main <other-branch>) main <other-branch>` before merging, and compare the two briefs'
Assumes lines (docs/PROCESS.md).

## F-number note

On main `6f32193` the last numbers are F150 and D24, and no other task branch is in flight. Take F151 and up, and D25
and up. Check again at the time of writing (docs/PROCESS.md "F-numbers and D-numbers").

## For the report

Add a `## For you to do` section that lets the owner play the 3D range: the command that serves the build, then the
exact page address with every parameter. Give the path to the shape sheet and the station frames, each with a command
that opens it.

Set the row to its end state on the branch.

## Answers (owner, 2026-12-01, before code)

Recorded as given, lightly trimmed. The questions were put in game terms; question 2 was revised before asking: a
signpost taller than the decoration limit (G1a answer 4: about 0.23 m in reachable space) would break that rule, so the
options were a ground plate, a solid signpost (a map change) or a muted tone only.

1. **The rocks' shape** (open question 1). The owner answered with an art direction, not a letter: "Chunky, stylized
   low-poly 3D fantasy game art with painterly faceted shading. Use bold, solid forms, simplified natural geometry,
   balanced asymmetry and a small number of large, intentionally shaped polygonal faces. Maintain crisp edges with
   selective broad bevels. Use predominantly flat-color surfaces with subtle hand-painted tonal variation. Clearly
   distinguish adjacent faces through controlled shading. Use restrained warm highlights, cool-tinted shadows and
   harmonious colors. Prioritize strong silhouettes, natural-looking forms, material readability and visual simplicity.
   Avoid fine geometric details, excessive surface fragmentation, realistic textures, visible texture noise, heavy
   outlines and excessive geometric regularity. Achieve a balance between geometric simplicity and natural
   irregularity." The owner offered an asset sheet for style cues.
   - **Read as option A** (faceted forms inside the box's 10 cm envelope; no collider change, no golden move), with
     answer 3's "visual geometry accurately communicates the underlying gameplay geometry". The faceted look applies
     to every archetype visual, not only the rocks. Look values the direction touches (the shadow tint, warm and cool)
     stay the owner's to pick from frames (docs/RENDER3D.md "Look values").
2. **The "not active yet" cue** (open question 2): "Use the ground plate and muted-colour approach with contextual
   feedback. Use a consistent visual language to communicate inactive practice stations. Place a low-profile,
   non-collidable ground marker with an icon that represents the required ability. Use restrained, desaturated colours
   to distinguish inactive stations from active stations. When a player approaches an inactive station, display a
   subtle contextual message that identifies the station and explains why it is unavailable. Do not rely on colour
   alone to communicate availability. Do not introduce physical obstacles, cover, or projectile collision solely to
   communicate a station's availability. Implement this as a reusable station-state presentation system rather than a
   station-specific solution. Ensure that stations can transition to their active presentation when their
   corresponding abilities become available. Preserve the existing environmental art direction and decoration height
   constraints."
3. **Where the kit-piece skin list travels** (open question G): "Option 1. Keep the placed-piece presentation data
   separate from the authoritative gameplay map definition. Apply separation of concerns based on gameplay
   consequences. The authoritative map definition must contain all properties that affect collision, traversal,
   navigation, elevation, line of sight, combat, environmental interactions, and other gameplay outcomes. The
   presentation layer must contain purely cosmetic properties, including visual meshes, materials, textures, colour
   variations, decorative geometry, and cosmetic bevels. Changes to purely cosmetic properties must not alter the
   gameplay map fingerprint or invalidate gameplay replays. Changes that affect gameplay must update the authoritative
   map definition and its fingerprint. Ensure that visual geometry accurately communicates the underlying gameplay
   geometry. Use a standardized presentation interface that supports both hand-authored and procedurally generated
   maps. Avoid renderer-specific reconstruction logic that depends on a particular map layout or generation method.
   Preserve deterministic presentation generation where practical. Support independent visual versioning if exact
   historical visual reproduction becomes necessary."

### Answers after review round 1 (owner, 2026-12-02)

4. **Soft soil against the path (F151): decide at burrowing.** Soil does nothing until burrowing is built; the
   affordance lint keeps the pair listed by identity until then.
5. **The rocks' shape, confirming answer 1:** "Yes, but I want the rocks to look like natural geological formations
   rather than geometric blocks disguised as rocks. Prioritize consistency between the visible geometry and collision
   geometry so players can reliably judge cover, movement, and line of sight. Use irregular, faceted shapes with natural
   variation in proportions, angles, slopes, fractures, and surface contours. Avoid excessive rounding, artificial
   symmetry, and uniformly box-shaped silhouettes. The rocks should feel like they formed naturally within the
   environment while remaining mechanically readable and reliable during combat. If necessary, adapt the collision
   geometry to the natural shape rather than forcing every rock to conform to a rectangular collision box."
6. **When (asked because answer 5 needs the collision reshaped, a map change):** "Merge the current 3D training range so
   I can evaluate the gameplay, movement, camera, combat, and spatial layout first. Treat the existing faceted blocks as
   temporary development geometry, not final environmental assets. In the next task, redesign the rocks using natural
   geological formations and corresponding collision geometry. Prioritize: natural, irregular shapes and silhouettes;
   consistency between visual and collision geometry; reliable cover, traversal, climbing, and line of sight; meaningful
   variation in height, slopes, size, and orientation; opportunities for creative movement and tactical environmental
   use. Do not treat the existing rectangular collision boundaries as permanent design constraints. Allow the
   environment and collision geometry to evolve together based on gameplay testing and natural environmental design."
   Recorded as ROADMAP F157. G1b merges with the faceted blocks as temporary development geometry.

## Record (2026-12-01)

Branch `feat/g1b-range-render`, from `main` `9adfc7b`. Owner's frames: docs/looksheet/2026-12-01-shape and
docs/looksheet/2026-12-01-stations. The renderer's side: docs/RENDER3D.md "The 3D range (G1b)".

### What was built

| Piece | Where |
|---|---|
| `?mesh=<map>` (all flags on with it) | src/main.ts |
| the mesh world's page reads | src/sim/meshworld.ts ("the page's reads") |
| the presentation record and the skin list | src/world/presentation.ts, src/world/gen/emit.ts (`skinsOf`), src/world/gen/present.ts |
| station states and messages | src/rules/stationcues.ts, `cue` on the range's 16 waiting stations (src/rules/maps/range.ts), src/ui/ui.ts `stationCue`, src/ui/style.css |
| the builders and their registry | src/render/world3d/{solid,builders,glyphs,present3d}.ts, src/rules/styles/builders.ts |
| the scene on a generated map | src/render/threeload.ts, src/render/threehost.ts, src/render/three/view.ts, src/render/three/worldmat.ts (`FrontSide`), src/render/world3d/mesh.ts (`unskinned`, layers, variants) |
| render-side roles `blossom`, `grass`, `plate`, `glyph`; the shape block in the resolved style and the dev layer | src/rules/styles/{bindings,profiles,resolve}.ts, src/render/world3d/devlayer.ts |
| the readability lints | scripts/lib/rangelint.ts, scripts/lib/png.ts, scripts/rangelint.ts, `scripts/toplint.ts --range`; tests/rangelint.test.ts |
| invariant tests | tests/presentation.test.ts |
| the `range-3d` gate; range.py's mesh assertions | scripts/lib/gateprofiles.ts, tests/browser/range.py |
| tools | tools/range3d.mjs, scripts/rangebuild.ts, scripts/skinreport.ts |

### Deviations from the brief

- **Emitters (scope 2):** halos bake into the lamp channel; `mist`, `steam` and `shaft` are passed to the scene but not
  drawn, because no map writes one (F152).
- **Mark 1 (scope 6):** `scripts/toplint.ts` gained `--range` (every pair the range draws) instead of changing its
  default output, which gates the tile maps' look sheet.
- **The station message (answer 2)** adds one small element to the HUD (`#stationcue`, top centre). The HUD's layout is
  unchanged.

### Decided without asking (D10)

Each can be undone without moving a recorded decision, a contract or a shipped baseline; a test or gate covers it; it
has a measured criterion.

1. **`?mesh=<map>` turns on physics, navigation and the three.js scene with it.** Alternative: refuse with a console
   message unless the other flags are given. One parameter is what the owner types. Gate: `range-3d` (range.py asserts the
   mesh world, Rapier, the navmesh and the builders).
2. **The mesh world answers the page's tile reads itself** (`height`, `support`, `map`, `biome`, `inTallGrass`; the rest
   inert). Alternative: a page-side facade at each of about 40 call sites in the page renderer and the HUD. No sim system
   calls them. Gates: `range-3d`; the flag-off, tile `render=three` and tile physics frames byte-identical to `main`'s.
3. **A skin names its chunk triangles by range** (`faces`: chunk, first triangle, count), recorded as `emit` writes them.
   Alternatives: a centroid test against the pieces' boxes (fragile at shared faces), a model field (a contract change).
   Test: every chunk triangle is named once, but the 928 of the hill patch and the 12 of the liquids.
4. **A skin's space, archetype and turn come from the ids `build` writes** (`floor:<space>:<i>`, `piece:<id>:<i>`, …)
   instead of new fields on the build pieces. Same test.
5. **Archetype visuals are convex solids cut between the grown and the shrunk proxy** (solid.ts `envelopeCut`), so
   Q15.7 holds by construction at any irregularity. Alternative: a hull of jittered points (needs a hull algorithm and a
   separate check). Tests: the envelope test at irregularity 0, 0.5 and 1; the phantom-cover lint.
6. **The kit tolerance is 0.05 m** (the archetypes' smallest, the rail's), and a kit chamfer only on an exposed edge (the
   top field 0.3 m out lower than the top by 0.1 m). Test: every kit vertex within it; the phantom-cover lint.
7. **Stairs are drawn as 0.10 m treads about the slope** they collide as (no point more than 0.05 m off). Same lint.
8. **A grate (the rail) is drawn open** (posts and two bars), not filling its proxy, and the lints do not compare it:
   its kind lets shots and sight through, and its bars and posts cover at most about a fifth of its face.
9. **A station's cue is a typed field (`cue`) beside `waits`**, with `CUES_LIVE` deciding its state. Alternative: parse
   the free-text `waits`. Test: `waits` and `cue` go together; the state follows `CUES_LIVE`.
10. **A plate for a station a walker cannot reach, or one under a liquid, stands on the walkable ground just outside it
    toward the spawn.** Test: every plate on walkable ground, none in a liquid.
11. **The message shows within 4 m of the plate or inside the station's own space** (`CUE_MESSAGE_RADIUS`), at the top
    centre. Captured: the pond and the soil pen show their messages; the core stations show none.
12. **The muted variant is 40 % desaturation and a 0.06 lift.** First built at 80 % and 0.12; the affordance lint
    measured muted soil against muted ground at ΔE 6.9 (camouflaged), so muting must not erase the groups. Gate: the
    affordance lint.
13. **The lints' provisional numbers** (no recorded threshold): a sprite is camouflaged against a role when half its
    opaque pixels are (measured worst: Snorlax against rock sides, 29 %); a body is hidden on screen when 4 of 5 sample
    points are covered; a 0.1 m band round sight-blocking proxies (the largest tolerance); lenses at 0.33 and 1.6 m over
    walkable ground, 3 and 7 m off, in 8 directions; bodies 0.55, 1.2 and 1.84 m tall at every marker and 1.4 m off every
    piece. Gate: tests/rangelint.test.ts.
14. **Mark 1 lints exposed tops only:** a liquid space's floor (its bed, under the liquid) is left out.
15. **Strokes lie on their face's plane**, 3 cm in from its edges, drawn with a polygon offset: lifted 4 mm, they crossed
    the grown envelope on the boldest facets (0.104 m against 0.10). Gate: the phantom-cover lint at d-bold-strokes.
16. **The frames are JPEG at quality 82** (about 130 KB each; the earlier sheets average 147 KB as PNG).

### Measurements

- **Frame** (`tools/s2perf.mjs`, S2's 240-actor crowd, 1920 × 1080, the reference machine): GPU p95 1.41 ms on the WebGL 2
  backend, 1.84 ms on WebGPU (budget 4.0 ms); CPU render p95 0.7 ms; 56 draw calls.
- **Triangles by layer:** world 4,535, dressing 18,124, backdrop 8,660 (budget 150,000), cues 4,516; strokes 0 as shipped
  (52,076 at 1.5 per m²: budget 120,000). By builder (as shipped): kit-box 2,719, kit-stairs 88, kit-ramp 8, facet-rock
  198, facet-wood 52, tree 174, rail 512, tuft 17,300, backdrop-tree 8,660, tall-grass 672, station-plate 4,516.
- **Load** (Chrome, WebGPU): the top field 3.7 ms, the builders and normals 26 ms, the bakes 64 ms; the world build
  168 ms. In Node, 157 ms.
- **Bytes:** `dist/index.html` 2,132,149 → 2,144,097 B (+11,948); the side file 894,948 → 914,807 B (+19,859).
- **The lints:** mark 1 lowest 12.8 (trunk on trunk); the affordance groups pass but the known pair (F151); camouflage
  worst 29 %; phantom cover 153 pieces pass at every shape variant; phantom concealment 12,252 pairs, 0 phantom, 20 in the
  band, 0 covered by dressing.
- **Emitters:** none on the range; the overlap bound holds (F105).
