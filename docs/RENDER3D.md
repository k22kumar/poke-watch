# The three.js scene (I2a, I2b)

The 3D renderer's scene: the WorldModel's render chunks as lit world meshes, the light rig read from one time-of-day
value, the sky and the fog curve, the creature billboards S2 ported, and one `RenderPipeline`. Task I2a (docs/ROADMAP.md,
D11–D14); the design is docs/WORLDGEN3D.md Q16, Q18, Q20 and Q23 with the owner's confirmations, and S2's decisions
(docs/spikes/S2-renderer.md). Task I2b added the 3D camera rig, the information gate, the actors and effects, the actor
tint for local light and the prop dissolve ("The 3D rig" and "Actors and effects" below). The signal language and team
colours are I2c's (D16); the render-side mesh builders and the 3D range are G1b's; `storybook` is SB's and the running
time-of-day cycle TD's.

**The game's renderer since X1a.** The page with no query draws with it (the shipped game, `src/rules/shipped.ts`
pageSetup): the side file loads at boot beside Rapier and recast, under the loading bar, and a browser without WebGL 2, or
a side file that does not load, gets a plain message on the page, never the tile game (gate `boot-3d`,
`tools/bootcheck.mjs`). The tile game left the page at X1b-1, and its page renderer (the tile stage, the fixed views,
the tile chase rig) at X1b-2 (D52).

**The graphics setting (X1a; owner, 2026-12-07, D50).** "Add Automatic (default) and Compatibility mode (WebGL 2) under
Settings → Display. Remember the choice and apply it on page reload. Keep ?backend=webgl as a recovery option that
overrides the saved preference if the player can't reach Settings." Settings → Display → Graphics: Automatic is the
backend pick below (WebGPU where the browser has it, else WebGL 2), Compatibility mode the WebGL 2 backend; the choice
is saved with the settings and read once at page load (`src/ui/settings.ts` graphicsBackend), and the row says so. A
`?backend=` value the renderer knows (`auto`, `webgl`, `webgpu`) wins over the saved choice (`tests/settings.test.ts`).

## How it loads

- three 0.187.0 and `@types/three` 0.187.0, pinned exactly (S2 decision 6). Upgrades are their own task, with
  `tools/s2matrix.mjs` re-run.
- **A side file** (S2 decision 5): `scripts/lib/threebundle.mjs` bundles `src/render/three/entry.ts` alone into
  `dist/three/scene.<hash>.js`, a classic script (it runs from `file://` too, where module scripts do not). `'three'`
  resolves to `three.webgpu.js`, so WebGLRenderer never enters it. The page is built with the file's name
  (`__THREE_URL__`); `src/render/threeload.ts` loads it only with `?render=three`, and the file registers its factory
  on `window.__pokewatchThree`. The build fails if the page bundle takes in three or `src/render/three`
  (`assertNoThree`). `scripts/dev.mjs` builds the side file once at start (restart it after editing `src/render/three`).
- Bytes (I2a, minified): `dist/index.html` 2,035,549 B (2,033,372 B on `main` 267cffe: +2,177 B for the loader, the
  tile lamps and the renderer's switch); the side file 881,852 B, of which three is 824 KB.
- **The page/side contract** is `src/render/threehost.ts` (types only). The page passes a `ThreeHost`: the canvas, the
  URL parameters, `world(ctx)` (the map's generated WorldModel, its art key, its presentation record and its lamp
  emitters, cached per map; the tile adapter's path went at X1b-2) and `sheet(id)` (each creature sheet's size and walk cadence, as the page renderer sized it). The side file
  never bundles a page singleton.
- **The page renderer keeps the lens.** Its `render()` runs the camera rig (and the projections, aim, the HUD hooks,
  damage numbers) and writes the lens to `Renderer.cam3`; it draws nothing and holds no WebGL context (X1b-2: its tile
  drawing and `Renderer.present` went). The scene draws on its own canvas (`#scene3d`, above the page's canvas, pointer
  events off), from `cam3`. *(I2b: the rig is the 3D rig, which reads the scene's map through `Renderer.useModel`, and
  the page fills its instance lists for the scene, `Renderer.frame3`; below.)*

## Preparing the pipelines (task SM-D)

A match on the 3D page starts only when its scene is ready (docs/tasks/SM-D.md; the owner, 2026-12-07, D50: "Separate
fix, right after"; ROADMAP F186). Before SM-D the first frame of a match built the world and compiled its pipelines, and
each mesh fed from an instance list compiled at its first draw (the list's mesh is hidden while the list is empty, so
nothing compiled it earlier): one long frame at the start of every match and a stall at each effect's first use.

- **Where.** `src/main.ts` `prepareScene`: when a match's run is made (`matchStarted`, the 3D page only; the frozen tile
  game draws as before), the match's wait (`artWait`: no tick, no draw, the loading line up) covers the match's art and
  then the scene's `prepare(ctx, frame)` (`src/render/three/view.ts`, the contract in `src/render/threehost.ts`). Tools
  that wait for `pokewatch.loading` to be false wait for it too.
- **What `prepare` does**, in order: builds the run's world if the scene does not hold it yet, and waits for its placed
  props (they arrive after the world); makes the creature cards of every sheet whose art has arrived, the own silhouette
  and the effects' quads for the page's atlas (`Renderer.threeFrame()`); makes every object visible and unculled and
  compiles the scene passes with three's `PassNode.compileAsync` (each pass in its own target and MRT, so the pipelines
  are the ones the frame draws with; asynchronous, with WebGL 2's parallel compile where the browser has it); draws one
  frame with everything still in and every empty list at one instance, which compiles what the scene passes do not hold
  (the shadow map's materials for every caster, also those outside the sun's shadow box, and the pipeline's own quads)
  and makes every pipeline draw once (the GPU finishes a pipeline's state at its first real draw, which a zero-instance
  draw skips); then restores and draws the frame as the scene stands, in the same task, so only that one is shown (the
  same world the title showed).
- **Still frames** (`src/main.ts` `drawStill`, `STILL_FRAMES` 3): after `prepare`, still under the loading line, the
  page draws three frames of the match as a gameplay frame draws them (the scene, the HUD's content, the overlay's
  marks and numbers), with no tick. The browser rasterises the page's own new content then (the HUD's content appears
  at the match's first HUD update), not in the match's first frames: without them a cold shader cache gave a 330–350 ms
  frame 0.4 s into the match on WebGPU, and a warm one a 33 ms frame at its start.
- **The HUD's pixel icons** (`src/ui/pixicons.ts` `paint`) are painted on a canvas kept in memory
  (`willReadFrequently`): a glyph is painted at its first use and read back as a PNG, and a GPU canvas's read back waits
  for the GPU (160 ms of the match's first frame on a cold shader cache, the HUD's first `update`). The pixels are the
  same.
- **Every instance-list mesh starts empty** (`Quads`, `SignalQuads`: instance count 0, hidden until the first fill).
  three's default instance count is infinite, and a frame drawn before the page fills a list (the preparation on the
  `?go=1` path, with no title backdrop before it) would throw mid-pass (`tests/prepare3d.test.ts`).
- **The report** (`pokewatchThree.report()`): `prepare` (the last preparation: `ms`, `compileMs`, `warmMs`, `pipelines`
  made) and `pipelines` (the pipelines three holds now; a count that moves in play is a first use). `tests/browser/range.py`
  (gate `range-3d`) checks that the match was prepared and that firing at the dummy made no new pipeline.
- **What it does not cover:** art that arrives during a match (a species spawned later, `pokewatch.spawn`) makes its
  sheet's card at its first draw. It does not happen on the range: its targets are the match's art.

**Measured** with `tools/smoothstart.mjs` ("Measuring"), 2026-12-07, Apple M3 Max, Chrome's new headless mode on the real
GPU, 1920 × 1080, Charmander, the hero playing itself, six runs per row; before = `main` 4878540, after = SM-D. "Warm" is a
fresh browser profile on a machine whose test browser has run before; "cold" (`--cold`) also empties the macOS shader
cache, a first visit. The window is the first 2 s from the first gameplay frame; play the 10 s after it.

| | Window: worst frame | Window: frames over 25 ms | Play: frames over 25 ms | Pipelines made after the first frame | Start to first frame |
|---|---|---|---|---|---|
| before, warm, WebGPU | 483–500 ms | 1–2 | 0 | 8–9 | 497–522 ms |
| before, warm, WebGL 2 | 567–583 ms | 1–2 | 0 | 8–9 | 579–593 ms |
| before, cold, WebGPU | 483–500 ms | 5–6 | 3–5 (up to 133 ms) | 8–9 | 497–507 ms |
| before, cold, WebGL 2 | 633–650 ms | 5–6 | 3–7 (up to 100 ms) | 7–9 | 657–667 ms |
| after, warm, WebGPU | 16.8 ms | 0 | 0 | 0 | 611–614 ms |
| after, warm, WebGL 2 | 16.8 ms | 0 | 0 | 0 | 678–696 ms |
| after, cold, WebGPU | 133–150 ms | 1 | 0–1 (100–133 ms, 3 runs of 6) | 0 | 1,299–1,361 ms |
| after, cold, WebGL 2 | 133 ms | 1 | 0–1 (133 ms, 2 runs of 6) | 0 | 1,456–1,496 ms |

Before, the long frame followed the match's first frame, which rebuilt the world the title had drawn and compiled it
(161–176 ms of main-thread work on WebGPU, 236–247 ms on WebGL 2, most of it the three render), and on a cold cache each effect's first draw compiled a
pipeline in play. After, the preparation takes 206–221 ms (WebGPU) and 285–295 ms (WebGL 2) warm, 571–594 ms and
871–905 ms cold, under the loading line. What is left on a cold cache is not the scene's: the frame at the first shot
(0.42–0.45 s) and the rare one later have 0.7–1.6 ms of main-thread work and no pipeline made; a trace shows the browser's
own raster of the page (`RasterDecoderImpl::DoEndRasterCHROMIUM` waiting on Dawn's `CreatePipelineAsyncEvent`) compiling
for page content that first appears then (ROADMAP F276). The owner accepted it as an explicit exception to the
brief's 25 ms line, with the occasional second frame and the longer first-visit loading line, to be picked up with the
next HUD pass, and sooner if it shows on repeat visits or players report that it gets in the way of aiming or firing
(2026-12-08).

## Files

| | |
|---|---|
| `src/rules/styles/profiles.ts` | the closed profile registry (`lowpoly` only, D11): per-role shading, `shape`, `paint`, the pass list, ink and bloom parameters, constraints |
| `src/rules/styles/passes.ts` | the closed registry of post passes (`ink`, `bloom`) and what each reads |
| `src/rules/styles/bindings.ts` | one biome binding per art key: role → base colour, liquids, sky, fog, world and actor light, vignette, light class |
| `src/rules/styles/timeofday.ts` | keyframes, the fixed hour, the key light's path, `lightingAt` (the one path), `?tod=` |
| `src/rules/styles/resolve.ts` | `resolve(profile, artKey, { look, overlay, stagings })` → `ResolvedStyle`, with the clamp log |
| `src/render/world3d/` | no three: the top field, the bakes (sky visibility, lamps), the mesh builder (normals), the lighting uniforms (`tilelamps.ts` went at X1b-2) |
| `src/render/three/` | the side file: `entry`, `view` (the scene), `backend`, `worldmat` (the material family), `passes` (the pipeline), `billboard` (S2's port) |
| `src/render/threehost.ts`, `threeload.ts` | the contract and the page's loader |
| `tools/s2perf.mjs`, `tools/s2matrix.mjs` | measurement (ported from the spike), `tools/three-signal.mjs` (the signal check) |
| `tests/styles.test.ts`, `tests/timeofday.test.ts`, `tests/world3d.test.ts` | the gates |

## Style data

Four layers and one resolver (Q18.1): profile defaults ← biome binding ← map `look` ← theme overlay, then clamped by
the profile's constraints, each clamp logged. `look` (a recipe's section, G1a) and overlays (Q14g) have no producer
yet; their shape is `LookLayer`. The dev experiment layer (Q18.4a) is an overlay built from URL parameters.

**Transcribed, not designed.** Every binding colour is today's, read off the tables the bindings replace (Q18.1): role
bases from ART_DIRECTION and BIOME_ART ground and cliff palettes and the tile-art prop ramps; liquids from BIOME_ART
water and its `waterGlow`; sky and fog from `render/sky.ts`; world and actor light from ART_DIRECTION or BIOME_ART
tint; the vignette from ART_DIRECTION. Roles the adapter never writes (F54) take the nearest written role's colour.
`tests/styles.test.ts` checks the transcription against the old tables. The old tables go at X1b.

**Picked from frames, or neutral.** The low-poly profile's paint terms and ink are the owner's look-sheet pick
(2026-11-27, "Look values"): the facet tone locked to orientation, the moderate paint set, thin ink at a 0.35 share;
bloom stays at weight 0 (not built). Flat normals, the continuous ramp and the white shadow tint are still neutral
placeholders.

## The material family

One TSL node material for every opaque world surface (Q18.2 as superseded by Q23; `worldmat.ts`), with a custom
`LightingModel`:

- **Key light:** one `DirectionalLight` with S2's shadow (2048², PCF, radius 2, a ±40 m box following the player),
  through the role's ramp (continuous at `bands` 0, else banded with soft edges).
- **Ambient rig:** two sets of six colours, one per axis direction (open sky, enclosed), read by the world normal as an
  ambient cube and blended by the vertex's baked sky visibility, times the role's shadow tint.
- **Lamp channel:** the vertex's baked local light × the time-of-day lamp strength.
- **Paint:** facet tone (per plane), the vertical gradient below the local top, strata on steep faces; edge light is
  drawn by the ink pass. Terms at zero build no nodes.
- **Liquids:** the same family, transparent (the profile's opacity), self-lit by the binding's `emissive` share (lava,
  today's glowing water). Flow is a profile number, 0 today.
- **No image textures.** Nothing samples an authored texture; only the creature atlases (sprite art is exempt, Q23.6).
- Materials are `DoubleSide` on adapter maps: the adapter's tops are wound up, but about a fifth of its side faces fail
  an outward test (range 871 of 4,454, River Gorge 2,889 of 12,074), and back faces get the flipped normal. Generated
  maps take `FrontSide` (G1b, F148): `emit` and the builders wind every face outward.

## World meshes

`render/world3d/mesh.ts` builds each chunk's geometry: positions, **normals computed here** (render chunks carry none,
Q16.4 / Q23), and four per-vertex channels.

- **Normals across chunk borders.** Corners are matched by position (1 mm) across every terrain chunk. A vertex's
  normal is the corner-angle-weighted mean of the faces it keeps: in `flat` mode its own face (coplanar faces share
  vertices), in `crease` mode the faces within the profile's crease angle of its own, in `smooth` mode all. Angle
  weighting makes the result independent of how a surface was split into triangles or chunks (`tests/world3d.test.ts`).
- **The top field** (`topfield.ts`): the highest drawn surface over each 0.5 m cell, rasterised from the chunks.
- **Sky visibility** (`bake.ts`): per vertex, the horizon the top field raises in 8 azimuths out to 15 m, weighted to
  the directions the face sees, cut to a quarter under anything drawn overhead. 1 on open ground, under 0.3 below a
  deck.
- **Lamp channel:** each emitter's colour × intensity × (1 − d/r)² × a wrapped n·l, where the straight line from the
  emitter clears the top field (its own body, 1.5 m, excepted). On generated maps the confinement is the model's
  spaces and portals (Q18.9); the adapter maps have none.
- **Facet tone** (a hash of the plane) and **depth below the local top** (the column behind a steep face).
- Liquids are level: normal up, sky and lamp baked, no paint.
- Cost at load (this machine, Chrome, WebGPU): range 29,534 triangles in 2.7 + 12 + 20 ms (field, normals, bakes);
  River Gorge 45,506 in 3.5 + 19 + 41 ms; Chargestone Cave (54 emitters) 3.6 + 15 + 56 ms. Node is 2–4× slower.

## Time of day (D12)

Every map ships one fixed time. All lighting — the key light, the two sets of six ambient colours, the sky, fog,
grading and the lamp channel's strength — is read from one time-of-day value through the map's keyframes:

- **Keyframes** (`timeofday.ts keysFor`): four per binding. The anchor, at the map's fixed hour, is the transcription
  (an open-sky top facing up gets exactly its base colour: key light × n·l + the open +y ambient = luminance 1). **One
  exception, an owner decision of 2026-11-27:** Chargestone Cave's binding (`chargestone`) takes key 0.85 over ambient
  0.45, so an open top there gets 1.30 of its base colour (`BINDING_SPLIT`, timeofday.ts; docs/looksheet "The
  Chargestone key sweep"); every other cave binding keeps the cave split. The
  others (night, dawn, dusk, or day for a night map) are derived from it by one rule so `?tod=` can show other times.
  Provisional until TD.
- **The fixed hour** by light class: day maps 11:00, the night biome (Duskwood Hollow) 23:00, caves 11:00 (owner,
  2026-11-27, "Look values").
- **The key share** by light class: day 0.65, night 0.55, caves 0.40, each with ambient 1 − key; Chargestone's binding
  is the exception above.
- **The key light's path** (Q18.8): a plane perpendicular to the team axis (A → B staging markers; z on the range),
  up at 6:00, overhead at noon, down at 18:00; by night the moon takes the antipode on the same path. It never stands
  exactly overhead (2° off, toward neither team).
- **The one path:** `lightingAt(time, hour)` (rules) → `lightAt` / `lightUniforms` (`render/world3d/lighting.ts`) →
  the scene's `apply`, which alone writes every light, fog, sky and grading uniform. `tests/timeofday.test.ts` pins
  that the value changes each part of the lighting, that the scene reads lighting from nowhere else, and that `apply`
  is the only writer.
- **The dev parameter:** `?tod=<hour>` (`17.5` or `17:30`). The preview controls and the running cycle are TD's.

## Pass order

One `RenderPipeline` (S2 decision 2; `passes.ts`):

0. the world's depth pre-pass (task TW2-P, "The picture rule (task TW2-P)"): the world's solid meshes, depth only, read
   by the cards;
1. the scene pass (world, actors, sky); an MRT normal target only when a built pass needs it (its alpha is the
   material's ink share, written by world materials through their own `mrtNode`); with MSAA (TW2) it is drawn with 4
   samples a pixel, the normal target and depth included;
2. the profile's registry passes in its order: `ink` (S2's edge pass: depth and normal edges darkened by weight ×
   role share, normal creases lightened by the paint block's edge light; its weight is the larger of the ink weight
   and the edge light, so edge light alone builds it; both take the fog of the surface they outline, since the
   pass runs after the scene's fog: the ink colour is fogged by the scene's own curve and colour at the pixel's view
   distance, and edge light fades by the same amount), `bloom` (three's BloomNode, added over the scene). A pass at
   weight 0 is not built;
3. `renderOutput` (no tone mapping; the sRGB transform);
4. grading (lift, gain, gamma per channel, saturation) and the vignette (smooth since TW2), in display space;
5. the own silhouette's composite (I2c; a smooth fill since TW2: "Signals (I2c)");
6. FXAA or SMAA when the display choice asks (TW2: "The clean picture (TW2)");
7. **the signal composite:** the signal scene's own pass, sRGB-encoded, over the graded frame.

Signals never see the map's fog (their scene has none), bloom (scene pass only) or grading (after it), so a signal's
colour and luminance on screen are the map's grade-, fog- and bloom-free value (Q23 confirmed point 6). The signal pass
is built only when the signal scene has content (today only `?signalcheck=1`; I2b adds the signal kinds and their
occlusion rules). **Check:** `node tools/three-signal.mjs <build>/index.html` draws signal and world cards of one
colour 3 m and 100 m ahead under five variants (plain, a strong grade, night with its fog, bloom 2.5, all at once) on
both backends; the signal cards read sRGB (255, 102, 32) in all ten runs while the world cards move (100 m by day
234,177,150; by night 180,89,60; graded 160,137,123). Result recorded 2026-11-27.

## Local light

The technique is the baked lamp channel (Q18.9 as superseded by Q23): emitters are data, baked per vertex at load,
scaled by the time-of-day lamp strength. On the tile maps the emitters are today's light pools (`TERRAIN_STYLE` glow:
a colour and a radius per prop kind), placed at each pool prop's centre 0.8 m over its ground, reach 1.5 × the
pool's radius, intensity 1.2 (provisional). Generated maps take them from `Dressing` (G1a).

**What the Q20(c) numbers bound under baking** (restated by I2a, as the owner asked): the frame does not pay per
emitter. The bake loops emitters per vertex at load and the shader reads one baked colour per vertex, so frame cost
is the same with 0 or 54 emitters (measured below). So:

- **≤ 64 emitters per map** bounds the bake: load time and nothing else. Chargestone Cave's 54 bake in about 56 ms of
  the 75 ms world build here.
- **≤ 4 overlapping** no longer bounds a screen region's shading cost. It bounds the **lamp channel at any one
  vertex**: at most 4 emitters reach the same vertex (a contribution over 0.02 counts). What it protects is
  readability and range, not time: more overlapping pools saturate the channel and wash a surface flat, and the
  per-side fairness lint (Q17.6a) compares light levels the channel can still tell apart. `buildWorld` reports
  `maxLampOverlap`; the tile maps measure Chargestone 2, Mt. Moon 1 and Cinder Crater **7** (its vent pools, F105).
- Both stay checked at the darkest sampled times inside a map's range (the night samples), on the WebGL 2 backend.

## Budgets (Q20, recalibrated by I2a)

Measured with `tools/s2matrix.mjs` (52 runs, `matrix` groups main, gorge, shadow, passes, bloom, backdrop, cards,
strokes, live, lamps) on this machine, F39 being waived (D14): Apple M3 Max (Metal 3, timestamp queries on), headed
Chrome for Testing, vsync, pixel ratio 1; S2's scene (the range, 240 crowd actors frozen on their ring, the camera
orbiting at 20°/s) unless stated; GPU time from the backend's timestamps, ms p50 / p95. The frame interval is vsync
(8.3 ms at 120 Hz) in every run.

| Scene (1920 × 1080 unless stated) | WebGPU | WebGL 2 backend | Calls, triangles |
|---|---|---|---|
| range, 1280 × 720 | 0.58 / 0.62 | 0.71–0.84 / 0.92–0.99 | 47, 53,331 |
| range | 0.79–0.83 / 0.94–0.96 | 0.85 / 1.01–1.07 | 47, 53,331 |
| River Gorge seed 1 | 0.84 / 1.04 | 0.90 / 1.12 | 55, 56,123 |
| shadows off | 0.40 / 0.54 | 0.62 / 0.90 | 28, 24,097 |
| ink (0.8) | 1.00 / 1.13 | 1.01 / 1.21 | 47 |
| bloom (0.5), its first target at 0.25 / 0.5 / 1 of the frame | 3.71 / 5.06, 4.90 / 6.39, 9.41 / 11.03 | 1.63 / 2.30, 1.96 / 2.62, 2.93 / 5.23 | 59 |
| ink + bloom (0.5) | 6.27 / 7.68 | 2.36 / 2.94 | 59 |
| live crowd (the sim runs, 240 actors close on the player) | 2.06 / 2.68 | 1.37 / 2.80 | 49, 60,237 |
| backdrop 500 / 2,000 / 8,000 hulls (40k / 160k / 640k triangles) | 0.99 / 1.06, 1.27 / 1.35, 2.20 / 3.52 | 0.89 / 1.00, 1.13 / 1.30, 2.21 / 3.93 | 48 |
| particle cards 250 / 1,000 / 4,000 | 0.97 / 1.09, 1.36 / 1.55, 2.51 / 3.64 | 0.89 / 1.07, 1.12 / 1.29, 1.97 / 4.06 | 48 |
| strokes 5k / 20k / 80k (60k / 240k / 960k triangles) | 0.96 / 1.05, 1.30 / 1.35, 2.11 / 2.50 | 0.92 / 1.09, 1.22 / 1.40, 2.40 / 4.26 | 48 |
| Chargestone Cave, 54 lamps / lamps off | 1.01 / 1.18, 1.04 / 1.18 | 1.05 / 1.38, 1.02 / 1.32 | 46, 77,551 |

CPU render (the pipeline's `render` call) is p50 0.4–0.7 ms, p95 0.6–0.9 ms in every run (S2's proposal: 2 ms).
Load: the side file's script and `renderer.init()` take about 100 ms over `file://` on WebGPU; the world build is in
"World meshes".

**The rule** (decided without asking, D10; `src/rules/styles/budgets.ts`): on this reference machine, on the WebGL 2
backend (Q20(c)'s baseline) at 1080p, the frame's GPU time stays **≤ 4.0 ms p95**: a quarter of a 60 Hz frame, so a GPU
four times slower still holds 60 Hz. S2's proposed split keeps its shares, scaled from 12.5 ms to 4.0: terrain 1.28,
actors 0.96, effects 0.64, shadows 0.64, post 0.48 ms. Today's frame is 1.0–1.1 ms p95 (2.8 with the live crowd on the
player), shadows +0.16–0.24, ink +0.15.

**The three new rows of Q20's table**, from the slopes above (WebGL 2, p95 over the 1.0–1.1 ms frame):

| Budget | Number | Basis |
|---|---|---|
| Backdrop | ≤ 150,000 triangles | +0.26 ms at 160,000 (instanced, no shadow pass); its share 0.25 ms of terrain |
| Particle cards | ≤ 1,000 cards (about 1.2 m across, within 12 m of the lens) | +0.25 ms at 1,000 (+0.5 on WebGPU); its share 0.32 ms of effects. Overdraw, not count, is the cost: larger cards or cards nearer the lens count more |
| Strokes | ≤ 120,000 triangles | +0.07 ms p50 at 60,000, +0.37 at 240,000; its share 0.2 ms of terrain |

**Bloom's default:** off. Its quality when a profile turns it on is a quarter-resolution first target (`bloom.resolution`
0.25), the cheapest measured, and it is still over the post budget there (+0.8 ms p50 / +1.3 p95 on WebGL 2), and 2–3×
that on WebGPU (F108). Glow never depends on it (Q23.5).

These numbers bind the shipped profile; dev-only experiment layers are exempt (Q20.5).

**The clean picture's rows (TW2, 2026-12-20; the method and every run: docs/tasks/TW2.md "Record").** The release gate's
scene (1080p, pixel ratio 1, 54 Pokémon, WebGL 2 p95, three runs): Off 1.9 to 2.1 ms, FXAA 2.2 to 2.3, SMAA 2.7, MSAA
3.5 to 3.6 (4.2 in one earlier run: too close to the 4.0 ms rule to ship on WebGL 2). WebGPU p95 (never judged): Off
2.0 to 2.2, FXAA 3.1 to 3.3, SMAA 6.3 to 6.5, MSAA 2.3. Automatic (MSAA on WebGPU, FXAA on WebGL 2) holds the rule on
both. At the owner's display (3456 × 2234 at pixel ratio 2), full resolution on WebGPU is 5.7 / 10.7 ms p50 / p95 with
MSAA 6.1 / 10.7, about 2.7 times the pixel-ratio-1 frame the scene drew before TW2; WebGL 2 is 3.5 / 5.4 (FXAA 3.9 /
5.8). The see-through's twins and the smooth effect sprites cost nothing measurable (+7 to +10 draw calls).

**The picture rule's rows (TW2-P, 2026-12-20; docs/tasks/TW2-P.md "Record").** The release gate's scene, p95 against
`main` (Automatic anti-aliasing): WebGL 2 2.20 → 2.38 ms, WebGPU 2.31 → 2.60. At the owner's display (3456 × 2234):
WebGL 2 5.03 → 5.74, WebGPU 6.90 → 7.19. The page's CPU render time p95 at 1080p: WebGL 2 +0.2 ms, WebGPU +1.0 ms
(the pre-pass's draw calls).

## The 3D rig (I2b)

`src/render/rig3d.ts` (pure, Node-tested) frames the scene with the game's camera. **Since task TW3-P (2026-12-30, D69) it
is the camera the owner chose in TW3**: the rule, its numbers and the tests that hold it are in docs/CAMERA.md "The game's
camera". It is the page renderer's rig from construction (`Renderer.rig`), and `Renderer.useModel` gives it the scene's
map when the scene boots. It writes the `ViewSample`, so the crosshair ray, the aim and the HUD read it.

What the rig does each frame, in order:

- **Origin:** the anatomy table's eye on the body's axis (`anatomyOf(...).eye.up`), pulled down under an overhang. Every
  probe starts from the feet as the sim has them (task CT).
- **Arm:** `armFor`: behind the body at the distance its size asks for, over its typical head. It orbits that head as the
  view turns up and down.
- **The world's cut:** the look ahead ("Tight spaces (task TW3-P)" below), then what the arm leaves free
  (`render/rigworld.ts`). What stops a shot stops the lens; the rest fades (`src/rules/camera.ts obstructionOf`). Liquid
  surfaces and the map edge stop it too.
- **The move** (`LensShare`): the lens moves as one point, at most `obstacle.in` (15 m/s), faster only for a cut the look
  ahead saw late (`RUSH`, 20 m/s). It hops only where its point is blocked or hidden from the eye, to the nearest good
  point ("Enclosed places" below). It goes back out over 0.45 s after 0.25 s of room.
- **Offsets**, applied last and each cut so it never takes the lens into a solid or behind one: the stair smoothing, the
  rise in the air and the landing, the rise that keeps the body in view.
- **The clip test** is what the clearance protects: the slice of the view between the lens and its near plane, five rays
  from the lens to the near plane's centre and corners (a 16:9 frame with margin). The near plane is
  `CAMERA.clearance` (0.30 m), down to half the eye's height for a low eye, never under 0.10 m (`RIG3D.nearFrac`, `nearMin`;
  F96).
- **See-through:** the whole own card, by how far its typical head reaches into the space under the crosshair (`fadeCard`, `fadeFor`)
  and by the lens's distance to the body (`ownFade`), eased (`OwnFade`). The outline behind walls eases out with it.

The rest of this section, "Tight places" and "Enclosed places" are the records of the camera before TW3-P (the right
shoulder at the eye's height). Their numbers are that camera's. Their fixes still hold, but for the shoulder's own.

**Measured** (`npx tsx scripts/rigstats.ts [filter] [--species id]`: the rig rides each replay track, looking along the
track's crosshair heading; this machine, 2026-12-02, after task CT). Fade share while moving / stationary, pull-in
share, hops (the arm in use changing by over 1 m in a tick), and the ticks the lens rests within its clearance of a
solid, over 3,601 ticks. In brackets: the game's camera before CT, measured 2026-11-28.

| Track (3D stack: both flags) | Body (eye) | Fade moving | Fade stationary | Pulled in | Hops | Within the clearance |
|---|---|---|---|---|---|---|
| range-charmander-3d | Charmander (0.81 m) | 0.0 % (1.2) | 0.0 % (0.0) | 10.2 % (14.9) | 0 (1) | 0 |
| range-charmander-3d | Tynamo (0.33 m) | 2.4 % (2.6) | 0.0 % (0.0) | 5.1 % (4.8) | 0 (0) | 0 |
| range-charmander-3d | Hariyama (2.06 m) | 0.0 % (3.2) | 0.0 % (0.0) | 17.3 % (17.4) | 1 (2) | 0 |
| gorge-hold-3d | Tauros (1.33 m) | 1.4 % (5.1) | 0.0 % (3.4) | 91.7 % (93.3) | 24 (22) | 0 |
| gorge-hold-3d | Tynamo (0.33 m) | 52.7 % (63.5) | 14.9 % (37.1) | 96.1 % (97.1) | 6 (4) | 0 |
| gorge-hold-3d | Hariyama (2.06 m) | 0.0 % (0.0) | 0.0 % (0.0) | 9.4 % (9.3) | 2 (1) | 0 |

All sixteen replay tracks (their own bodies): fading while moving 1.8 % (11.8 % before CT), stationary 7.7 % (10.4 %),
pulled in 40.5 % (43.2 %), hops 132 (163).

All sixteen replay tracks: the lens rests within its clearance on 0 of 57,616 ticks (the first law, before F130's
fix: 2 on each River Gorge and Cinder Crater track, 35 on Shoal Grotto). `--gate` exits 1 on any.

CL-Q9's line is 5.5 % fading while moving; its report on the 3D range is X1a's (F100): `npx tsx scripts/rigstats.ts
-mesh`, the range's five replay tracks on the shipped rules, fade while moving 4.4 %, stationary 0.1 % (pulled in 20.7 %,
0 clip, 5 hops over 18,005 frames); by track, moving: Charmander 3.7 %, Caterpie 10.8 %, Tauros 0.0 %, Mewtwo 0.0 %, the
swap squad 7.9 %. On the
adapter's River Gorge the lowest eye fades over half the time it moves (ROADMAP F121). The probe costs 12–53 µs a frame
in Node on Rapier (15–66 rays; 2–8 µs on tiles; 15–31 µs before CT, which tries more shoulders on frames
with the arm pulled in).

*(TW3-P, 2026-12-30, the camera of D69 on the seven replay tracks of today, `rigstats --gate`: pulled in 15.9 %, fading while
moving 1.1 % (Caterpie's track 9.1 %, the others at most 1.7 %), stationary 0.1 %, 7 hops, 0 frames within the clearance
over 24,007. Before its tight spaces: 14.1 %, 1.2 %, 0.1 %, 13 hops. The probe costs 64–110 µs a frame in Node, 79–124
rays.)*

### Tight places (task CT)

The owner played the 3D range on 2026-12-02 and saw the camera go to a first-person view on the stairs between walls
(walking and dashing), sink into the Pokémon or the ground, jolt at rock edges and break when going into the water
(docs/tasks/CT.md). `npx tsx scripts/camtight.ts [case,…] [--species …] [--sweep] [--trace]` rides the rig on scripted
tracks of those places (`scripts/lib/tightcases.ts`: the page's frame and probe on a real mesh-range run) and
`tests/rig3d-tight.test.ts` pins them. Causes, found headless before any change:

1. **The stair offset started the probes inside the ground.** The stair smoothing lets the lens lag up to `step.max`
   (0.6 m) behind a fast climb. The rig composed from the offset feet, so on a dash up the stairs (12 m/s up the slope)
   or out of the pond onto its bank the overhang probe started under the surface, read the ground as a ceiling and
   pulled the origin down into it; the shoulder and the arm, probed from there, came all the way in. The lens sat at
   the eye, under the ground, for 20–25 frames, then took about half a second to ease out. Every body; the owner's
   cases 1 (dashing), 2 and 4. *Fix:* every probe starts from the feet as the sim has them; the offset is applied to
   the composed lens last, never under the feet (`RIG3D.minOrigin`) and cut to what keeps the lens out of the
   clearance of a solid (the sprite's offset is cut with it).
2. **The shoulder first, then the arm.** The stairs' cheeks are walls 3.70 m tall, 2.00 m apart. At the top and the
   foot of the flight the shoulder sprang back to its full width where the wall beside it ended, and the arm, now
   running along the wall, came all the way in to the hand: the lens 0.66 m from Charmander's head, the body faded
   57 % (case 1, walking). And `RigWorld.free` stopped looking for a clear point after 1 m of arm and gave 0, so an arm
   running along a slope or a wall for its last metre came all the way in however much of it was clear. *Fix:* the
   shoulders `RIG3D.sideTries` (1, 0.75, 0.5, 0.25, 0 of what the eye reaches) are tried and the one that leaves the
   lens farthest from the eye is wanted, the full one first (in the open, one probe as before); a shoulder still on
   its way in whose arm is shorter than the wanted one's takes the jump instead of the arm; `free` searches the whole
   arm (5 cm steps for the first metre, then 0.25 m).
3. **The shoulder hopped on its hand's clearance.** The shoulder's hand had to keep the lens clearance (0.30 m), though
   the lens is metres behind it, so walking past a rock's corner within 0.3 m of the shoulder's line snapped the lens up
   to 1.8 m sideways in a frame, and back out (case 3). *Fix:* the hand needs only what the eye reaches along the
   shoulder (`RigWorld.reach`, 0.1 m short of a solid); only the lens keeps the clearance, and a hop stops at the
   farthest share the eye reaches.
4. **Water.** The sim floats a body at the surface (D15): nothing goes down into the pond on the 3D range today. The
   abrupt moment was climbing out: cause 1 on the bank. The surface still stops the lens as before.

| Case (scripts/camtight.ts, Charmander, Tynamo, Tauros, Hariyama: 52 runs) | Before | After |
|---|---|---|
| Frames with the body faded over half (the lens within about 0.6 m of it) | 224 | 0 |
| Frames with the lens under the ground | 83 | 0 |
| Frames with the lens behind a solid seen from the eye | 2 | 0 |
| The largest move of the lens in one frame | 5.75 m | 1.75 m |
| Rock-1 from 8 headings × 3 jump times, Charmander, Tynamo, Tauros (72 runs): runs with a move over 0.5 m in a frame; the largest | 51; 1.79 m | 33; 1.19 m |

What is left is recorded hops: a shoulder that must come in because the eye cannot reach its hand (a rock's corner
crossing its line; a giant's 2.38 m shoulder entering the 2.00 m flight), up to the shoulder's width, and the lowest
eyes over water (ROADMAP F188, F189). Where there is truly no room behind, the camera keeps CL's fallback: it comes in
toward the eye and the body fades (the owner, 2026-12-02: "Keep the current fallback behavior so I can evaluate the
remaining genuine camera obstruction cases").

### Enclosed places (task CE)

The owner walked the shape test ground on 2026-12-04 (walk 2): "When moving through enclosed spaces, the camera
occasionally appears to jerk or move abruptly. I cannot identify the exact conditions that trigger this behaviour.
Investigate these camera movements. The camera should remain smooth and stable when navigating confined spaces."
(docs/tasks/CE.md.)

**The measure.** `npx tsx scripts/camtight.ts --enclosed [case,…] [--species …] [--trace] [--json file] [--set k=v,…]`
rides the game's rig on ten enclosed places (`scripts/lib/tightcases.ts enclosedCases`: the test ground's tunnel,
under the root arch, under the root bridge, the crest, the overhang and the stair between walls; the range's terrace
stairs up and down, and rock-1 from the side and along its edge). Each is walked five ways (`CE_VARIANTS`): along the
walk; with the view swept left and right (±1.2 rad over 2.5 s) and up and down; with fast flicks (2 rad in 8 frames);
with dashes; with jumps. The view is turned between frames as the page turns it (`Rig3D.look`). Six bodies
(`CE_SPECIES`): Tynamo, Charmander, Croconaw, Tauros, Hariyama, and Wailord as a giant. 300 runs. Per frame it records
the lens's move against the same rig with nothing in the way, in the view's own frame (`rel`): the body's own move, the
view's turn and the stair smoothing are not counted, so what is left is what the world made the camera do. A move over
`JERK` (0.5 m in one frame, CT's threshold) is abrupt. It also records the frames with a solid that stops the lens
between the origin and the lens (props excepted), the fade, and the rig's own account of each frame (`Rig3D.moves`,
`RIG_MOVE`: glide, hop, out, ahead, held, look, stepCut, originDown).

**Causes**, found headless, confirmed or ruled out by the trace:

1. **The shoulder hopped where a wall's face began beside the body** (F188's cause, CE's commonest walking jerk). The
   shoulder's hand had to stay within the eye's reach along the shoulder. Where a wall's end crossed the shoulder's
   line (the tunnel's mouth, the foot and the top of stairs between walls, a rock's corner), the reach dropped at once
   and the shoulder hopped in by up to its width: Croconaw 0.69 m at the tunnel's mouth (SH3's recorded move), Hariyama
   1.28 m on the test ground's stair, 1.43 m up the range's flight.
2. **A shoulder on its way in "took the jump"** (task CT's rule): whenever its arm was shorter than the wanted
   shoulder's, the shoulder snapped to the wanted place, up to its width, together with the arm's change. Turning the
   view sets it off almost every time.
3. **The lens glided along behind a solid.** Coming in, the lens tested only its own point's clearance. Where a corner
   cut the arm between the hand and the lens (turning into a wall, dashing past a rock), the lens's own point stayed
   clear on the far side, so it glided in at 15 m/s with the solid between it and the eye: 329 frames over the 300
   runs, 216 of them dashing. It snapped when its point finally met the solid.
4. **The wanted lens itself could be hidden from the eye.** The hand was in reach and the arm was free from it, but
   the straight line from the eye to the lens cut a wall's end (the foot of the range's flight, Hariyama: 27 frames).
   The stair smoothing could also move the eye and the lens down together until a wall's top hid the lens.
5. **Turning and moving cut the arm faster than the glide follows.** The free arm is not continuous in the view's
   yaw or the body's position: a corner crossing a 4–5 m arm takes metres off it in one frame. At 15 m/s the lens
   follows 0.25 m a frame; the rest was a hop. Going down stairs a level arm passes over the terrace and then meets the
   top step. A giant's wanted lens can flip from the full shoulder with a short arm to no shoulder with the full arm
   (3.2 m apart); the old search went straight across, through the wall that cut the arm (4.3 m in a frame).
6. **Ruled out:** frame pacing (every move above is in the rig's own composed lens, frame by frame, in Node); the
   origin's pull-down under a ceiling (no abrupt frame carries `originDown` alone); the tunnel's pull-in at its mouth
   as a separate cause (it is cause 1).

**Fixes** (`src/render/rig3d.ts`, `src/render/rigworld.ts`; every number in `RIG3D`):

- **One point** (`LensShare`, causes 1 and 2): the shoulder share and the arm share move together, as one point of
  lens. Coming in, the point travels straight toward its target at most `RIG3D.in` (15 m/s, unchanged). It hops only
  where that point is not good, to the nearest good point. A point is good when its near plane is clear (as before) and
  the eye sees it (`RigProbe.sees`, new: no solid but props between the origin and the lens). So the hand may pass a
  wall's end while the eye still sees the lens (F188's proposal: judge the lens, not its hand). Going out is unchanged:
  each share eases out after `hold` over `out`, and F130's walk on out past a corner stays.
- **Never behind a solid** (causes 3 and 4): hidden points are not good, so the lens hops in front of a solid that
  cuts its arm instead of gliding behind it. The wanted lens is cut back to the last point the eye sees (`seeSteps`
  halvings). The stair offset is cut where it would hide the lens.
- **The nearest good point** (cause 5): a hop searches both on the way to the wanted lens and straight in toward the
  eye (CL's fallback direction), and takes the nearer good point. The inward one counts only where it leaves the lens no
  nearer the body than the wanted lens, or than `fadeFrom` if that is nearer, so it never adds a first-person moment.
  A lens whose own resting point went bad (the view turned or the body moved) searches both ways; a lens that eased
  out into a corner walks on out (F130).
- **The look ahead** (cause 5): the rig measures the view's turn rate and the feet's speed (smoothed over
  `aheadSmooth` 0.05 s; the up-and-down speed in the air too, `aheadAir` 1). It finds the lens wanted where they will
  have taken the arm in `ahead` (0.08 s), with the turn capped at `aheadTurn` (0.3 rad). It comes in toward the lesser
  of the two at its capped speed, so a corner is met by a lens already on its way in. The predicted eye must stand where
  a lens could: in the eye's reach along the move, clear, and seen (else it is cut back by halving, else not used). A
  look-ahead step that would leave the lens blocked holds it in place. The target is never nearer the body than the
  wanted lens or `fadeFrom`.

**Measured** (this machine, 2026-12-06; the base commit 47b437a against the fix). The per-case report, every run's
line before and after, is `docs/camaudit/2026-12-06-ce-before.txt` and `docs/camaudit/2026-12-06-ce-after.txt`. The
before file is the base rig's: it was made on this branch before any change to the rig's behaviour, with only the
diagnostic flags of that time added (they name the old rig's moves: sideHop, sideSnap, backHop, backOut, sideGlide,
backGlide). To make it again: extract 47b437a with `git archive`, copy this branch's `scripts/lib/tightcases.ts` and
`scripts/camtight.ts` into it, replace their `RIG_MOVE` import with an empty stub, link `node_modules`, and run
`npx tsx scripts/camtight.ts --enclosed`.

| `camtight --enclosed` (300 runs) | Before | After |
|---|---|---|
| Runs with a move over 0.5 m against the unblocked camera | 126 | 67 |
| Frames with such a move | 304 | 140 |
| The largest move in one frame | 3.93 m (Wailord up the range's flight) | 3.30 m (Wailord dashing on the crest) |
| Frames with the lens behind a solid (props excepted; with props, the same) | 329 | 0 |
| Frames with the body faded over half | 857 | 876 |

| By way of walking: runs with a move over 0.5 m; frames; the largest; frames behind a solid; frames faded over half | Before | After |
|---|---|---|
| walk | 15; 23; 3.93 m; 0; 0 | 3; 3; 1.55 m; 0; 0 |
| turn | 24; 44; 2.86 m; 26; 52 | 9; 9; 2.25 m; 0; 165 |
| flick | 28; 94; 2.35 m; 73; 54 | 23; 71; 3.00 m; 0; 78 |
| dash | 37; 94; 2.38 m; 216; 662 | 23; 41; 3.30 m; 0; 515 |
| jump | 22; 49; 3.13 m; 14; 89 | 9; 16; 2.92 m; 0; 118 |

| Other measures | Before | After |
|---|---|---|
| CT's cases with rock-1's sweep (`camtight --sweep`, 148 runs): runs with a move over 0.5 m; the largest; faded, behind, under | 44; 1.75 m; 0, 0, 0 | 8; 1.37 m; 0, 0, 0 |
| Rock-1 from 8 headings × 3 jump times, Charmander, Tynamo, Tauros (72 runs; F188) | 27 runs over 0.5 m; 1.19 m | 0; 0.33 m |
| SH3's walks (`scripts/shapecam.ts`): the largest move; frames over 0.5 m | 0.69 m (Croconaw, the tunnel's mouth); 1 | 0.27 m; 0 |
| The wall exercise (`scripts/camlab.ts`, F133), Hariyama: the largest shift; hops (tiles / Rapier) | 2.38 m; 3 / 2.38 m; 3 | 1.09 m; 1 / 0.70 m; 0 |
| The wall exercise, Wailord (tiles / Rapier) | 3.19 m; 4 / 3.19 m; 4 | 1.32 m; 1 / 1.30 m; 1 |
| All sixteen replay tracks (`scripts/rigstats.ts --gate`): hops; fading while moving; the lens within its clearance | 122; 1.8 %; 0 | 63; 2.7 %; 0 |
| Fading while moving, per replay track that changed by over 0.5 points: gorge-hold (Tauros, the adapter's River Gorge on tile physics); gorge-hold-navmesh; grotto-totodile (the adapter's Shoal Grotto) | 1.5 %; 0.0 %; 25.9 % | 7.9 %; 3.0 %; 27.4 % |
| Fading while moving on the 3D stack's own Hold track, gorge-hold-3d | 1.3 % | 1.5 % |
| The probe's cost in Node on Rapier and on both flags (replay tracks, µs a frame; rays a frame) | 12–53; 15–48 | 28–92; 33–86 |

`tests/rig3d-enclosed.test.ts` pins it: twelve runs that each broke an invariant before (a move over 0.5 m against the
unblocked camera, or a frame behind a solid) hold them now, the walking ones with the body never faded over half, and a
synthetic probe shows a lens its eye cannot see hopping in front of the wall instead of gliding behind it. Every test
of it fails on the base commit. CT's tests (`tests/rig3d-tight.test.ts`) and the rig's (`tests/rig3d.test.ts`, the
15 m/s glide and F130's walk among them) pass unchanged.

**Frames looked at** (`node tools/range3d.mjs <build>/index.html <out> pose`, headless, WebGPU, both builds): the
tunnel's mouth (Croconaw), inside the tunnel facing its side wall (Croconaw), the test ground's stair (Hariyama), the
range's flight up (Hariyama) and down (Tauros), and round rock-1 (Croconaw), at the tick of each case's worst move
before. A pose composes the lens from rest, and at rest the two rigs choose the same lens, so the frames match: the
fix is in the motion between frames, which the measure above shows. No frame shows the inside of a solid.

**Decided without asking** (D10; the first two reversible in code, the last two by a number in `RIG3D`; each covered by
the tests above and measured here):

- The lens as one point instead of two shares. Alternatives: keep the two shares and only add the visibility test
  (measured: cause 1 stays); a lens that slides along the geometry (the owner's "sliding along obstructing geometry",
  to explore later, CT row: not this task). Acceptance: the pinned walking and turning runs move under 0.5 m a frame;
  met.
- Visibility from the eye as part of "good" (`RigProbe.sees`; absent in a synthetic probe, so the rig tests that model
  no line of sight keep their meaning). Acceptance: 0 frames behind a solid over 300 runs; met.
- The look ahead at 0.08 s, turn cap 0.3 rad, in the air too. Compared over the 300 runs on the final code (runs with a
  jerk; frames; the largest; faded): off 86; 198; 3.79 m; 815. 0.08 s and 0.3 rad 67; 140; 3.30 m; 876 (chosen).
  0.12 s and 0.3 rad 68; 141; 3.29 m; 908. 0.15 s and 0.4 rad 59; 132; 4.13 m; 935. 0.3 s and 0.8 rad 59; 117;
  3.30 m; 1463. 0.12 s without the air term 68; 145; 3.79 m (Wailord falling off the bridge); 888. The longer it looks,
  the earlier the lens comes in, so the body fades more.
- `RIG3D.in` kept at 15 m/s. Compared (look ahead 0.12 s): 22 m/s gives 56 runs with a jerk, 133 frames, 976 faded;
  at 30 m/s every glide frame is itself a 0.5 m move (124 runs, 502 frames). How fast a forced move may be is the owner's question (the brief's "can
  wait").

**What is left.** 67 runs still move the lens more than 0.5 m in a frame. Most are the Extra Large bodies (Hariyama,
Wailord, Tauros at the edge) with 4–5 m arms, and fast flicks and dashes. A flick at 15 rad/s sweeps a 2 m arm sideways
at 30 m/s, faster than the lens may move. Where the arm is cut faster than the lens may follow and the eye would not
see it there, the lens takes the nearest good point at once: a smaller hop than before, but a hop (ROADMAP F263).
Fading rose with the view turning (52 to 165 frames), where lenses that used to hide behind a wall now stand in front
of it. Two replay tracks on the frozen test ground (D8) are over CL-Q9's per-map line of 5.5 % fading while moving:
gorge-hold on tile physics now (1.5 % to 7.9 %), and grotto-totodile further than before (25.9 % to 27.4 %); the 3D
stack's gorge-hold-3d stays at 1.5 % (F265), and the probe costs about twice what it did (F264).

### Tight spaces (task TW3-P)

The camera the owner chose in TW3 stands straight behind the Pokémon and farther back than the shoulder camera did. In
tight spaces it jumped: 3.97 m in one frame walking into the test ground's tunnel (Croconaw), 3.39 m turning on the range's stairs. The
owner (2026-12-30) approved a change of how it meets obstructions; the words are in docs/tasks/TW3-P.md.

**The rules** (`Rig3D.tight`, `bestArm`; the values are `CAMERA.ahead`, `aheadTime`, `aheadTurn`, `under`):

1. **It looks along the way.** The body's move and the view's turn are carried 0.4 s on, in steps of 0.05 s. The view's
   turn counts for at most 1.2 rad. The lens is asked to be where the arm will be free, along a smooth curve, 0.05 s before the
   cut. A wall that will stop the body ends the look, and so does a drop it will fall off (more than 0.3 m, or steeper than
   0.9 m down for each metre on). In the air the fall's own look ahead answers for the body's move, and this one for the
   view's turn.
2. **A corner that will pass through the lens** sends the lens in before it comes, not back out round it. A lens that meets a
   corner on its way in goes on past it where that is at most 0.42 m.
3. **Under a roof the arm goes down**, as far as leaves the crosshair's line over the body, and keeps its distance. A lens over a roof goes
   in first and then down, so it never passes through the roof's edge. It comes up again after 0.25 s of room, over 0.45 s.
4. **It does not come so close that the body fades**, unless the cut is at most 0.1 s away.
5. **The view is not touched**: no turn, no tilt, no zoom (`tests/rig3d-enclosed.test.ts`).

**Measured** (`scripts/camtight.ts --enclosed`; before: preset 9 as chosen; after: with these rules). A jump: a move of the
lens over 0.5 m in one frame against the same rig with nothing in the way.

| 300 runs: 10 places × 6 bodies × 5 ways of moving | Before | After |
|---|---|---|
| Runs with a jump | 133 | 52 |
| walking; turning; flicking; dashing; jumping (60 runs each) | 5; 27; 34; 45; 22 | 0; 3; 16; 24; 9 |
| Frames with a jump | 321 | 99 |
| The largest | 7.55 m | 4.04 m (Wailord dashing on the crest) |
| Frames with the lens behind a solid | 18 | 1 |
| Frames with the body faded over half | 1,077 | 1,195 |
| walking; turning; flicking; dashing; jumping | 67; 129; 136; 618; 127 | 0; 165; 183; 707; 140 |

No run without a jump before has one after.

| 60 runs with the crosshair kept on a moving target (`track`) | Before | After |
|---|---|---|
| Runs with a jump; the largest | 15; 9.32 m | 5; 2.25 m |
| The most the camera's own move takes the target off the crosshair in a frame | 32.8° | 7.8° |
| Frames with the body faded over half | 78 | 0 |
| Frames with the target hidden from the lens while the eye sees it | 509 | 528 |
| Frames with the target seen by the lens and not by the eye | 2,119 | 2,088 |

| The two places the owner named, with a moving target | Before | After |
|---|---|---|
| Tunnel, Croconaw: largest move; target off the crosshair; frames faded; frames hidden | 4.25 m; 12.3°; 59; 13 | 0.41 m; 1.4°; 0; 20 |
| Tunnel, Charmander | 2.23 m; 4.2°; 0; 20 | 0.33 m; 1.8°; 0; 20 |
| Stairs down, Croconaw | 2.26 m; 2.0°; 0; 0 | 0.27 m; 0.3°; 0; 0 |
| Stairs down, Charmander | 1.65 m; 0.9°; 0; 0 | 0.25 m; 0.4°; 0; 0 |

**What is left** (ROADMAP F348): the arch, the bridge and the crest with Tauros, Hariyama and Wailord, and fast flicks, dashes
and jumps. At the tunnel's mouth the lintel hides the target for about a third of a second.

## Camera lab (task CR)

`?camlab` adds `src/ui/camlab.ts`: a readout of the game's camera and keys that restart the same
exercise as another Pokémon or from another start point. It changes nothing about the camera, and without the parameter
nothing of it runs. The cameras it once compared, their tuning keys and the follow-through are gone: the owner chose one
(2026-11-28) and it is the game's camera ("The 3D rig" above; the record is docs/tasks/camera-review.md).

- **Keys:** `N` restarts the exercise (the same run and seed, the Pokémon at the start point); `H` the next start
  point (`LAB_STATIONS`: the range's spawn, its 2 m terrace edge, and a rock with the patrol target walking past it);
  `1` to `5` Tynamo, Charmander, Hariyama, Diglett, Azurill; `[` `]` down and up the size ladder (`LAB_LADDER`:
  seventeen bodies, every size class, 0.55 to 3.55 m, with the unusual shapes and the extremes).
- **Readout:** the lens height over the feet, the distance and its share of the body's far bound (over 60 %: a wide
  body), whether the arm is pulled in, the view pitch; how much of the sprite as drawn is off the bottom of the screen
  and whether the game is dissolving it; the Pokémon with its class, height and eye, the start point, the active
  physics and navigation engines.
- **Measured:** `npx tsx scripts/camlab.ts` (the wall exercise) and `scripts/rigstats.ts` ("Measuring" below);
  `tests/camlab.test.ts` (the ladder and the keys).

## Actors and effects (I2b)

**One source of truth for the effects.** With the flag on, the page renderer still runs its whole per-frame effect
logic (events to effects, the player's animation and fades, the decals, the particles) and fills the instance lists the
tile path uploaded until X1b-2, drawing nothing (`Renderer.fill3`); the scene draws them (`ThreeFrame`,
`render/threehost.ts`).
So every effect keeps today's look and timing (ROADMAP F106, closed):

- **Creature cards** from the page's lists (enemies with their status tints, hurt and spawn fades, the fainting clip,
  the player with its fades, blink and stair offset): `render/three/billboard.ts CardBatch.fill`.
- **Ground decals** (blob shadows, rings, zones, surface states, the own-Pokémon ring and pip; S2 decision 4's blob
  decals, F44 closed) in the world scene; **the decals the page draws over everything** (telegraphs, the aim marker until AR
  removed it, the guard ring) in the signal scene, composited after grading (today's rule until I2c gives each signal kind its own).
- **Effect sprites** (projectiles, bodies, particles), **halos** and **ribbons** (beams, chains): TSL transcriptions of
  the page shaders (`render/three/effects.ts`). Since TW2 the projectiles and particles come from the smooth atlas
  (`render/fxsmooth.ts`), and the bodies and the hit impacts stay on the page's code-painted pixel atlas ("The clean
  picture (TW2)").
- **The x-ray** (the player's pixels hidden behind the world, today's colours) leaves out the rows under its feet: the
  ground it stands on never draws them through (F41, closed).

**The information gate** (`render/gate.ts`, `tests/gate.test.ts`; CL-Q7, owner D16). *Since task VR (D26, 2026-12-02)
it is the optional `eye` policy (`?vis=eye`), its rays, rate and fade in `src/rules/visibility.ts`; the default is
natural hiding, where the depth buffer hides a body and `CameraGate` decides its marks (docs/VISIBILITY.md).* Enemies in the view are tested
with CL's query (`frameEye` once a frame, then `eyeSeesEnemy`), each every 4th frame, one coming into view on its first
frame. A body the eye does not see, and its blob shadow, fade out over 0.1 s and back in (owner, D16). Other signals keep
today's rule until I2c (F122). Measured with the 240-actor crowd: p95 0.1 ms a frame (19–61 enemies tested a frame).

**Local light on actors** (Q18.9 as superseded by Q23): the lamp channel is baked at load on a 1 m grid at 0.6 m over
the top field, as a face turned to each emitter would take it (`render/world3d/bake.ts ActorLamps`,
`tests/actorlamps.test.ts`), read at each card's feet and scaled by the time-of-day lamp strength.

**Props fade around the lens** (props never stop it): a prop role's world material keeps the old billboard props' two
rules of where a prop gives way (`render/three/worldmat.ts LensDissolve`): within 1.1 m of the line from the lens to
the Pokémon's sight point, on the lens's side, and near the lens out to where the Pokémon stands. Dressing near a low
lens takes the second rule (owner, D16; F97): G1b's dressing materials pass it. How it looks: a 50 % screen door and an
ordered dissolve until task TW2; smooth partial transparency since ("The clean picture (TW2)").

### The drawn shot (task AC)

Under D51 (`rules.aim.crosshairLine`, the shipped game) the player's aimed attacks fly along the crosshair's line, which
passes the Pokémon at the camera's side offset (about 1.3 m for Charmander, 3.4 to 4.6 m for the giants: ROADMAP F132).
They are drawn from the Pokémon's mouth (the anatomy table's `mouth`: the feet + its `up`, + its `fwd` along the line's
heading) and ease onto the sim's path (`render/shotdraw.ts`, `tests/crosshairline.test.ts`):

- **Shots.** A line cast's event (`o.line`) records its launch point and the mouth on that tick. The first frame that
  sees a new player shot whose launch point is a recorded one draws it at the mouth, and the offset from the sim's point
  shrinks by a smoothstep over the next `SHOT_LOOK.blend` m of its flight (`src/rules/shotlook.ts`, 1 m to start). Past
  that the drawn shot is where the sim's is. Sprites and halos both read it; every other shot is drawn where the sim has
  it.
- **Beams.** A spatial beam on the line is drawn from the mouth as `SHOT_LOOK.beamPieces` short ribbons that ease onto
  the sim's line over the same distance, then one ribbon along the line to where the sim's beam ended.
- **The launch flash** of a line cast is at the mouth.
- **Corners.** The eased part can cross a wall's edge beside the Pokémon (the owner accepted it, D51). A shot the sim
  stopped on a solid before the eye's plane eases from the mouth toward that solid.

Presentation only: nothing here feeds the sim, and no replay reads it.

**Cost** (`tools/s2perf.mjs`, 1920 × 1080, S2's 240-actor crowd, GPU ms p50 / p95, the same machine and day for both):

| Scene | `main` ee6cfd6, WebGL 2 | I2b, WebGL 2 | `main`, WebGPU | I2b, WebGPU |
|---|---|---|---|---|
| crowd frozen | 1.03 / 1.15 | 1.19 / 1.34 | 1.16 / 1.28 | 1.57 / 1.72 |
| crowd live, on the player | 1.62 / 1.93 | 1.75 / 3.32 | 2.53 / 3.13 | 3.13 / 4.18 |

The rule (≤ 4.0 ms p95 on the WebGL 2 backend at 1080p) holds. The WebGPU backend's live crowd is over it (F123, as
I2a's native-resolution figure). The rise is the effects, the signal pass now built every frame and the lower lens (the
crowd fills more of the frame). Bytes: `dist/index.html` 2,058,643 B (`main` 2,047,635), the side file 892,972 B (`main`
884,074).

### Pokémon in the air (task JL)

A PMD sprite's anchor is the middle of its ground footprint, and its three-quarter view draws the nearer feet below the
anchor (the outline's `drop`, render/framing.ts: Pichu 0.21 m, Totodile 0.35 m, Croconaw 0.32 m, Tauros 0.57 m,
Feraligatr 0.59 m before the stretch; the most of any frame and row). Standing, those rows meet the ground in front of
the anchor (JL's side frames: Tauros' hooves on the ring), so the anchor is the right ground-contact point: the sim's
feet. In the air they hung below the body: in JL's frames Tauros' jump frame hung 0.33 m below its feet, so a jump at a
wall looked lower than the body was.

*(The game's camera, since TW3-P, fades the whole own card. With the testing panel's "Soft circle" on, only a circle round the
crosshair is see-through on it: the card's texels inside it are drawn by the fading twin and the others, with their depth, by the solid one: `CreatureUniforms.zone`,
`ThreeCamera.zone`, docs/tasks/TW3.md "Lower, and a soft circle".)*

*(Since TW3-P the player's own card is drawn by another rule, `smoothLift`: docs/tasks/TW3.md "Edges, falls and
landings".)*

**The rule (the owner's pick, 2026-12-07, D45: "Use the air-feet variant"; render/airfeet.ts).** Every card on the 3D
view, the player's and the enemies', rises by its drawn clip's reach below its anchor (the most of any frame of the
clip in its direction row, so an animation never moves the card) times the card's vertical drawn factor (`drawnRise`:
the billboard stretch and the lean, as the card shader draws the rows; so the lowest row is on the feet at every camera
angle), at most its feet's height over the support under them (`supportAt`: the mesh world's physics support; a liquid's surface counts, so a swimmer is not lifted), never
below 0. The lift moves as fast as the feet do plus `FRAMING.airFeet.rate` (8 m/s), so it follows a take-off, reaches
0 on the tick the feet touch down on flat ground, and eases only where the support under the feet jumps (an axis
crossing onto a top). One rule with no airborne state: on the ground it is today's anchoring. A walker on the ground
(no fall speed, no hover, no lift left to ease) asks no support (`enemyLift`); since TW1-R it asks one for the top's
edge ("Feet on the surface (task TW1-R)" below). A hovering wild Pokémon's lowest drawn row
is at its hover height: flyers whose art reaches below its anchor sit higher by that reach than before JL. Presentation only: the body, its ring and shadow, the
shots and the camera rig stay where they are; the crosshair keep-out counts the lift. The tile game keeps its cards
(D8). `?airfeet=0` draws today's anchoring for comparison.

Measured in JL's frames (Tauros, docs/looksheet/2026-12-06-jumps): a jump on open ground matches today's card on the
landing tick; a landing onto the boulder from its step matches it from the tick after the landing; at the 2.0 m wall the
hooves track the feet in the air.

**The unified anchor, evaluated (the owner: "Prefer a unified sprite anchoring solution over state-specific offsets if
it can achieve better spatial accuracy without unnecessary complexity").** A card always standing on its lowest drawn
row (the reach applied on the ground too) raises every standing Pokémon by its reach: on JL's side frames Tauros' back
legs float above the ground (`stand-tauros-unified.jpg` against `stand-tauros-final.jpg` in the look sheet). The rule
above is that anchor wherever the feet are its reach above the support, and today's on the ground.

## The 3D range (G1b)

The page with no query plays the generated 3D training range (`rules.world.source = 'mesh'`, `rules.world.map = 'range'`)
since X1a, with everything it needs: physics on Rapier, navigation on the navmesh and this scene. `?mesh=<map>` plays
another authored map (the shape test ground with `?shapes=1`). (The tile game, where `?mesh=range` turned the 3D stack
on, left the page at X1b-1 and X1b-2.)

**What the page reads off the mesh world.** The page renderer and the HUD read the run's world as a tile `World`
(`height`, `support`, `map`, `biome`, `half`, `hazards`, `cells`, `propField`, `hab`, `inTallGrass`). The mesh world
answers each (src/sim/meshworld.ts "the page's reads"): heights and support from Rapier, tall grass from the model's
concealment volumes, the rest inert (no surface states, no prop overlay, no habitat). No sim system calls them. One
difference: `height(x, z)` without a reference height reads the highest surface, so a damage number over a covered
camera room stands on its roof (ROADMAP F153).

**The presentation record** (src/world/presentation.ts; the owner's answer 3, docs/tasks/G1b.md): cosmetic data beside
the WorldModel, never hashed, one interface for authored and generated maps, with its own `PRESENTATION_VERSION`.

- **Skins:** `emit` writes one per box and ramp piece: its kind (floor, wall, roof, block, cheek, ramp, stairs,
  archetype), its space, its archetype and quarter turn, its box, its top and side roles, and the render-chunk triangles
  it wrote (`faces`). The renderer draws the builder's mesh in place of exactly those triangles; the chunks stay the
  collision-true surface the bakes and the lints read. On the range every triangle but the hill patch (928) and the
  liquids (12) belongs to a skin (`npx tsx scripts/skinreport.ts`).
- **Dressing:** `dress`'s instances, backdrop and emitters.
- **Stations:** each station's presentation state (src/rules/stationcues.ts): a station whose record carries a `cue`
  (beside its free-text `waits`) is inactive until its ability is in `CUES_LIVE`; then it turns active with no other
  change.

**The builders** (src/render/world3d/builders.ts; ids and mappings in src/rules/styles/builders.ts, Q23 "Registries"):

| Builder | Skins | What it draws |
|---|---|---|
| `kit-box` | floors, walls, roofs, blocks, cheeks | the box from where its sides show, a 45° chamfer of the shape block's width (at most the kit tolerance, 0.05 m) on each top edge with a drop beside it and on each vertical edge between two such sides |
| `kit-ramp`, `kit-stairs` | ramps, stair flights | the slope as it collides; stairs as treads of 0.10 m about the slope (no point more than 0.05 m off it) |
| `facet-rock` | rock, boulder | a box cut by planes: the vertical corners, some top edges and top corners, slightly tilted sides and top; each cut between the proxy grown and shrunk by the tolerance, its depth from the shape block's irregularity (solid.ts `envelopeCut`) |
| `facet-wood` | stump, log | an octagon across the long axis, the cut tops `endgrain` |
| `tree` | tree | the trunk an octagon filling its 3.70 m proxy; the canopy three faceted blobs above everything's clear height (dressing above reach, drawn as dressing) |
| `hedge`, `pillar` | (none on the range) | a rounder faceted block; a chamfered column |
| `rail` | rail | posts every 1.5 m and two bars, open as a grate reads |
| `tuft` | `dress`'s `flowers` | three chunky blades and an 8-triangle blossom, never taller than the instance's height |
| `backdrop-tree` | the backdrop | a trunk and a faceted crown, 8–12 m, no shadows |
| `tall-grass` | concealment volumes | crossed blades inside the volume's box, to its top (Q15.4 `screen`) |
| `part-solid` | a shape object's part (SH2; none on the range, `?mesh=shapeground&shapes=1`) | the part's own faces, the collider's geometry: an axis or turned box, a convex hull or an exact mesh, tops in the top role, the rest in the side role, an overhead part's underside shown; the kit's strokes on steep faces (today's plain look; docs/SHAPES.md 3.9); where two parts overlap or touch, only the faces outside every other part are drawn, and a face shared facing the same way is drawn once, the larger part's (SF, `PART_JOINS`; docs/SHAPES.md 3.11) |
| `station-plate` | inactive stations | a hexagonal slab 1.1 m across, 0.05 m thick, a hatched rim and the ability's icon in 0.03 m raised strokes (src/render/world3d/glyphs.ts) |

The rocks' faceted blocks are temporary development geometry (owner, 2026-12-02): the next task redesigns them as
natural formations with collision to match (ROADMAP F157). Faces are planar (a convex solid cut by half-spaces), so
flat shading gives one tone per face: "a small number of
large, intentionally shaped polygonal faces" (the owner's answer 1). Strokes (`strokeDensity` per m²) are cracks on rock,
cliff and wall sides and grain on trunk sides: short two-segment strips on their face's plane, 3 cm in from its edges,
drawn with a polygon offset.

**Layers and variants.** Each part is drawn as the world (casts and receives shadows), dressing and cues (receive only)
or the backdrop (neither). A part's colour variant is its role's (`base`), a waiting station's own space desaturated by
0.4 and lifted 0.06 (`muted`), or darkened to 0.62 (`stroke`). Props and dressing pass the lens dissolve (F97, D16).

**Front faces only** on generated maps (F148): `emit` and the builders wind every face outward, so world materials take
`FrontSide`. Adapter maps keep `DoubleSide` until X1b (F104).

**Inactive stations** (the owner's answer 2): a plate on the station's marker, or, for a station a walker cannot reach
or one under a liquid, on the walkable ground just outside it toward the spawn; the station's own space muted; and,
within `CUE_MESSAGE_RADIUS` (4 m) of the plate or inside that space, a message at the top of the screen: "<station> ·
not active yet" and the reason (`STATION_CUES`). The icon, the hatched rim and the message tell it, never colour alone.
Nothing is a collider; the plate stands 0.08 m, under the 0.23 m decoration limit.

**Emitters.** A `halo` emitter bakes into the lamp channel (`HALO`, provisional); `mist`, `steam` and `shaft` reach the
scene (`ThreeWorld.atmosphere`) but are not drawn yet: no map writes one (F152). The range writes none: 0 emitters, the
overlap bound (≤ 4 at a vertex) holds trivially (F105).

**The readability lints** (class F; scripts/lib/rangelint.ts; gated in tests/rangelint.test.ts; `npx tsx
scripts/rangelint.ts`), on the range at 11:00:

| Lint | Rule | Result (2026-12-01) |
|---|---|---|
| tops against sides | every exposed top/side pair drawn, muted ones too: ΔL\* ≥ 12 (mark 1); `toplint.ts --range` | pass; the lowest is trunk on trunk, 12.8 |
| affordance groups | walkable, blocking, soil, the concealment screens, the station cue and water: no two camouflaged (ΔL\* < 12 and ΔE < 20) | pass but the known pair walkable / soil (ΔE 7.8: the meadow binding's soil against its path and floor, F151); `hazard` and the `climbable` cue are not drawn on the range (F155) |
| roster camouflage | the range's targets and the featured heroes against every role they stand before: under half of a sprite's opaque pixels camouflaged (provisional) | pass; the worst is Snorlax against rock sides, 29 % |
| phantom cover | rays aimed into each piece's shrunk proxy hit its drawn mesh within its tolerance of the proxy; ramps against their slope; grates not compared (drawn open by kind) | pass, 153 pieces, at every shape variant |
| phantom concealment | a body the drawn world hides (4 of 5 points) is one the sim's sight is blocked from (a sight-blocking collider or a concealment volume), outside a 0.1 m band; dressing covers no point; a grate's bars and posts (at most a fifth of its face) never hide a body | pass: 12,252 lens and body pairs, 0 phantom, 20 in the band, 0 covered by dressing |

**The numbers** (the reference machine, 2026-12-01):

- Frame, `tools/s2perf.mjs` with S2's 240-actor crowd, 1920 × 1080: GPU p95 **1.41 ms** on the WebGL 2 backend, **1.84
  ms** on WebGPU (budget 4.0); CPU render p95 0.7 ms; 56 draw calls, about 43,600 triangles with the crowd.
- Triangles by layer: world 4,535 (budget 150,000), dressing 18,124 (250,000), backdrop 8,660 (150,000), cues 4,516,
  strokes 0 shipped (52,076 at 1.5 per m², budget 120,000).
- Load in Chrome: field 3.7 ms, builders and normals 26 ms, bakes 64 ms; the world build 168 ms in all. In Node
  (`npx tsx scripts/rangebuild.ts`): 157 ms. *(G1c, 2026-12-02: the 26 ms holds no builder time. The build's
  `normals` clock started after the builders, the face normals and the corner table had run, so their time was in none
  of the three figures: it is the rest of the 168 ms. Since G1c the build times the builders on their own,
  `stats.ms.parts`, `normals` starts when they end, and the four figures add up to the build: "The range's concept look
  (G1c)" below.)*
- Bytes: `dist/index.html` 2,132,149 → 2,144,097 B (+11,948); the side file 894,948 → 914,807 B (+19,859).

**The shape sheet**: docs/looksheet/2026-12-01-shape (four variants, all passing their marks; b-neutral ships,
provisional). **The station set**: docs/looksheet/2026-12-01-stations.

## The range's concept look (G1c)

The owner's concept art (docs/reference/range-concept) as the range's style reference, on today's layout and collision
(ROADMAP D25, workstream 1). It is reached by dev parameters and changes nothing a player gets without them: the range
still names `meadow`, the shape language defaults to `block`, and the page with no variant parameter draws the same
frames as before (checked byte for byte: the page with every flag off, the tile `render=three` page, `?mesh=range`).
The criteria are docs/looksheet/2026-12-02-concept/STYLE_NOTES.md; the sheet, its marks and its numbers are that
folder's README. The owner picks from the sheet (ROADMAP F156).

**Two switches, one preset.**

| Parameter | What it does |
|---|---|
| `art=<key>` | draws a generated map on another binding. `basin` is the concept look's |
| `shapes=concept` | the `concept` shape language: its builders and its dressing set (`shapes=block` is today's) |
| `look=concept` | stands for `art=basin&shapes=concept&irr=1&strokes=0.55` (`LOOK_PRESETS`, src/rules/styles/looks.ts); a key the address gives wins |

**The `basin` binding** (src/rules/styles/bindings.ts `DESIGNED_BINDINGS`). A designed binding stands beside the
transcribed ones (`BIOME_BINDINGS` holds one per old art key). Every colour is the tone a lit, open top shows in the
art. What it sets beyond colours:

- **Shadow tints** (src/rules/styles/looks.ts `BINDING_LOOKS`: a look layer between the binding and a map's look):
  stone turns violet in shadow, plants a deep green, earth and wood stay warm. No shadow is grey.
- **A side fill that leans** (`ambientLean`, read by `keysFor`): a side facing the key light's bearing takes 1.24 of
  the side fill, one facing away 0.76, the two across it 1.1 and 0.9. Facets at different bearings take different
  tones. The up colour is untouched, so an open top still shows its base colour.
- **Water:** a shallow colour and the depth at which it reaches the deep colour (`LiquidLook.shallow`). The world build
  bakes each liquid vertex's depth from the model's liquid volumes; a binding with no shallow colour never reads it.
- **Top treatments** (`topTreatment`, WORLDGEN3D Q23.3: "chosen per biome and role, from a closed list that includes
  `none`"): `moss` on `rock` and `cliff`, and `worn` (worn ground) on `ground`. `meadow` chooses none: no green clears
  mark 1 against its pale rock, and a dirt tone reads as its soft soil (F151). The concept builders draw a moss cap, a
  moss lip or worn ground only where the binding chooses it.
- **Sky and haze:** a clear blue sky; far things fade to the horizon's blue (fog from 70 m to 240 m, amount 0.5).

The owner's values are untouched on it: 11:00, key share 0.65, facet tone ±0.06 by orientation, the paint set, the ink,
the liquids' opacity 0.78.

**The `concept` shape language** (`ShapeBlock.language`; numbers in src/rules/styles/concept.ts; builders in
src/render/world3d/concept.ts and conceptdress.ts; ids in `CONCEPT_BUILDERS`, a second list beside G1b's until the
pick). Every rule of G1b's builders holds, by construction:

| Builder | Skins or instances | What it draws |
|---|---|---|
| `formation` | rock, boulder | a formation from a list of convex pieces (`ConvexPiece`, solid.ts; today one proxy box each): upright corners cut, sides that lean and turn so no two are parallel, bevels on three or four sides, top corners, an undercut foot, a top tilted as far as the envelope lets it (about 2°), and a stepped shoulder cut out of the outer hull. Every cut lies between the proxy grown and shrunk by the tolerance |
| `stone-kit` | floors, walls, roofs, blocks, cheeks | each stretch of a side that shows is a row of stone blocks in one to three bands, each block's front turned and leaned within the kit tolerance; a `ground` top hangs a lip of pointed lobes over it, a stone top a moss lip where the binding chooses moss. A stretch that does not show is drawn as it collides. The top keeps the collider's height |
| `bark-wood` | stump, log | bark facets round the axis, a root flare cut out of the outer hull, ring strokes on cut ends |
| `leaf-tree` | tree | the same trunk, and a canopy of layered leaf pads above everything's clear height; the canopy casts a shadow (`?canopyshadow=0` turns it off) |
| `leaf-clump`, `grass-tuft`, `daisies`, `fern`, `pebbles`, `nest`, `stone-ring` | dressing in reach | low forms, never taller than their instance |
| `worn-patch`, `shore-foam`, `ripple` | dressing in reach | flat on the surface under them, drawn with a depth offset |
| `basin-floor` | one instance | the ground past the play edge at the bounds' floor, with a stream |
| `cliff`, `forest-tree`, `bamboo`, `berry-tree`, `great-tree`, `waterfall`, `far-peak`, `cloud`, `ruin-pillar`, `ruin-arch` | the backdrop | beyond the camera keep-out, no shadows |

The ramp, the stair flight, the rail, the tall grass and the station plate are G1b's in both languages.

- **Wear marks** (cracks and claw marks, as strokes on their face) follow a wear field (`WEAR`, `wearAt`): 1 at a
  target, 0 at 9 m. The shape block's stroke density is the ceiling (0.55 on the sheet). On the range the marks stand
  on the four cover rocks and nowhere else.
- **Variants and layers.** `decal`: a role's own colour drawn on the face under it with a depth offset (a moss cap,
  worn ground, foam). A part marked `cast` casts shadows outside the world layer (the canopy). Worn ground, foam, caps
  and the far ground are in the world layer, because the dressing layer dissolves near the lens (F97).
- **Dressing** (src/world/gen/dressconcept.ts, on the `dress` stream): plants gather at the foot of rocks and ledges
  and along shores; the open ground carries few. Worn ground lies round the wear field's sources and in chains from
  the spawn toward them, clear of every keep-out. **Beside a drop the limit is lower:** within 5 m of a lower standable
  surface (a liquid, a pit) a plant is at most the decoration limit less the drop, eased back to the whole limit at
  5 m. The concealment lint found the reason: a plant on a bank covered the low points of a body in the water from an
  eye on the bank (ROADMAP F161).
- **Beyond the play edge.** The ground lies at the bounds' floor (5 m under the field), so the edge stays today's
  ledge. Cliffs in two rows stand at least 9.8 m beyond it. The waterfall stands on the west cliffs, whose faces look
  toward the key light at 11:00. Its splash is solid shapes, as the art draws it: no `mist` emitter is written (F152).

**Lints.** `scripts/lib/rangelint.ts` takes the sheet's variants (`CONCEPT_VARIANTS`; `npx tsx scripts/rangelint.ts
--variant d-concept`, `npx tsx scripts/toplint.ts --range --variant d-concept`). Mark 1 adds the top treatments' pairs
(a top over its own lip, moss over stone, a log's cut end). Worn ground is walkable, so it is compared with every
group but walkable, in rows of its own that are never exempt: it cannot pass under walkable's known pair
(`AFFORDANCE_MEMBERS`). On a binding other than the map's own no affordance pair is exempt. `tests/conceptlook.test.ts` gates the variants and the builders' rules.

**The numbers** (the reference machine, 2026-12-02; `d-concept` against today's look):

- Frame, `tools/s2perf.mjs` with S2's 240-actor crowd, GPU p95, two runs (the sheet's perf-run1.jsonl and
  perf-run2.jsonl). Run 1, a quiet machine, the build of `876964a` (before the rocks' tops, the lighter world build
  and `c-shape`'s worn ground changed): **1.66 ms** on WebGL 2 and 2.04 ms
  on WebGPU at 1920 × 1080 (today's look 1.49 and 1.86); 2.35 ms and 3.57 ms at 2560 × 1440 (today 2.38 and 3.25). Run
  2, the build of `ec147df` (it draws what the branch's last commit draws), on a machine that was not quiet (its
  screen saver was drawing on the same GPU): 2.33 and 2.70 ms
  at 1080p (today 2.28 and 2.62); 3.00 and 4.24 ms at 1440p (today 3.04 and 4.11). Budget 4.0 ms on WebGL 2 at 1080p:
  held in both runs. The concept look costs 0.05 to 0.17 ms over today's there. 74 draw calls (today 58), about 135,100
  triangles with the crowd (today 43,600).
- Triangles by layer: world 35,067 (budget 150,000), dressing 19,806 (250,000; 578 instances of 6,000), backdrop
  39,724 (150,000), cues 4,516, strokes 214 (120,000).
- Load in Chrome, the world build (the sheet's report.json): 224 ms: top field 3.3, builders 60.1, normals 51.6, bakes
  103.3. Today's look: 105 ms: 3.6, 19.5, 20.8, 56.5; a probe of `main` (`89df470`) on the same day gave 131. The
  builders are timed on their own since this task (`stats.ms.parts`: the skins' chunk triangles removed and the
  builders' parts made), and `normals` is everything after them but the bakes. The build no longer makes the corner
  table that only the crease and smooth normal modes read, and it skips the horizon search for a vertex more than
  15.3 m past the field's edge (the search gives exactly 1 there).
- Bytes: `dist/index.html` 2,144,097 → 2,166,863 B (+22,766); the side file 914,807 → 945,967 B (+31,160).
- The lints on `d-concept`: mark 1 lowest 13.8 (muted soil on cliff); no affordance pair camouflaged, none exempt
  (worn ground against soil ΔL\* 15.3, ΔE 21.6); camouflage worst 36 % (Charmander on soil); phantom cover 153 pieces pass; phantom concealment 12,252 pairs, 0
  phantom, 0 covered by dressing.

## Signals (I2c)

Task I2c (docs/tasks/I2c.md, with the owner's answers of 2026-12-02; WORLDGEN3D Q23.4). Behind `?render=three`, so the
page without it draws exactly what it drew.

**One registry** (`src/rules/signals.ts`; owner, answer 4): the signal kinds as an id union and a `Record` of
declarations, read by every renderer (the scene's signal pass, the page's DOM marks in the 3D view, the lint). A kind
declares what it tells the player, its side (own, hostile, neutral), its shape, its icon, the keyline, the underlay,
its pattern, its pulse, its one occlusion rule and where it lies (the ground, facing the screen, or a DOM mark); a
variant that carries meaning changes a non-colour trait. The sim never reads it. A signal is a mark that warns of harm
to the player, or tells the player about their own Pokémon, a team or an objective; anything else is an effect or an
environment cue, listed in `ENV_CUES` with the reserved traits it uses.

| Kind | Side | Shape | Icon | Pattern | Pulse | Occlusion | Was (I2b, today's rule) |
|---|---|---|---|---|---|---|---|
| `own-marker` | own | ring + facing pip | you (the pip) | solid | none | always | a cyan ring and pip, world scene |
| `own-silhouette` | own | silhouette | none (its shape) | fill (checker until TW2) | none | silhouette | the x-ray, world scene, `GreaterDepth` |
| `own-coat` | own | ring | flame, drop, flake, bolt (per coat) | dots | none | always | a ring by colour per coat |
| `guard` | own | ring | shield; deflect: spark, larger, solid | stripe | none | always | bright white, cyan while bracing |
| `own-telegraph` | own | area | burst | dots | none | always | yellow |
| `own-feedback` | own | text | none (its sign) | | none | always | red "−N", green "+N" |
| `telegraph` | hostile | area; line: strip | warn; line: arrow, stripes | chevron | none | always | red, a red ribbon for a line |
| `incoming` | hostile | bracket (screen) | arrow | solid | fast | always | the sprite's red flash; a red ring under a body |
| `raider` | hostile | tag | flag | dash | none | world | an orange ring |
| `damage` | hostile | text | none (its text) | | none | world | colour only (crit, super, resisted) |
| `objective` | neutral | area | hex | solid; offered: dashed | offered: slow | always | yellow, pulsing |
| `hazard-warning` | neutral | area | wave | stripe | beat | always | the tide's blue pulse |

**Where a ground mark lies** (task SH2-R; the owner's walk 1 of the shape test ground, 2026-12-03). A mark under a
body reads the ground down from that body's feet on every map: the own marker, its facing pip, its coat and its guard
ring from the player's drawn feet, an enemy's tag from its feet (`y − hover`), and the blob shadows of the player, the
enemies and the bodies the same way (`src/render/signalfill.ts`, `src/render/renderer.ts` `fillDecals`). A mesh world
has no deck table, and a height read with no reference comes from the sky down, so under the test ground's overhang
and the range's roofs (the camera room, the kiosk) the marks lay on the top above the body. The tile World reads the
reference only where it has decks, so the tile maps pack what they packed before. A mark with no body under it (the
objective, the tide's warning, a meteor's landing, a telegraph or a line attack's warning) still reads from the sky
down: ROADMAP F230. Tests: `tests/signalground.test.ts` (the signals); the shadows, headless:
`node tools/range3d.mjs <build>/index.html <out> ground --map shapeground` (the player's and an enemy's oval under
the overhang, ovals kept by `alblob=keep`; exits 1 on a miss); frames: `docs/looksheet/2026-12-03-sh2r/`.

**No aim preview** (task AR; owner, 2026-12-02: "I expect aiming to behave like a conventional third-person
shooter. Remove the ground targeting indicator"). I2c's `aim` kind is gone from the registry: a reticle at the aim
point, red and crossed where cover stops the shot, with three dots along the shot's line; for a primary that is not a
direct shot, a ring at the crosshair's ground point and three dots toward it. The 3D view packs nothing for the aim
(`tests/signalfill.test.ts`). The crosshair alone shows the shot: clear, blocked, or past the shot's reach (dimmed)
(`ReticleState`, `src/ui/reticle.ts`). The `reticle` shape and the `cross` and `blocked` icons keep their ids with no
kind. The tile view keeps its ground reticle until X1b (F176).

The sides carry two non-colour traits each (`TEAM_TRAITS`): own a smooth edge and a solid stroke, hostile a notched
edge and a dashed stroke, neutral a smooth edge and a doubled stroke. The damage numbers' variants are text: crit
`12!` larger, super effective `12+`, resisted `(12)` smaller; their colours stay today's whatever the team colours
(owner, 2026-12-02: "Keep their own colours"; the registry's `colour: 'feedback'` and `FEEDBACK_TONES`).

**No proximity threat ring** (owner, answer 2). The 3D view draws no arrows for nearby enemies, seen or not
(`src/main.ts drawAwareness`). Enemy detection, incoming attack warnings, directional damage feedback and sound
visualization are separate systems; an indicator is added only for a demonstrated readability, fairness or
accessibility problem. The tile game keeps its ring until X1b (D8). The ring's history: docs/tasks/I2c.md "Answers".

**The treatments** (`src/render/three/signals.ts`): every kind in one instanced draw in the signal scene, no depth test,
composited after grading (Pass order, step 5). The radial coordinate is 1 at a mark's edge (a strip measures to its
rectangle, a bracket to its square); from outside in: the dark keyline band, the coloured stroke (dashed or doubled by
side), the light keyline band, then an area's pattern laid in metres and its progress fill, the dark underlay under it
all; the icon from a code-made atlas (11 × 11 masks with a one-pixel dark outline, painted once at load, Q23.6) at the
centre, turned to face the lens, or off the centre for the rings around the own Pokémon so nothing covers its feet.
Widths are shares of the radius with a floor in pixels. The pulse is a share of the opacity on the kind's own period
and never carries meaning alone (Q23.4(a)); the player's pulse choice turns it off.

**The occlusion rules.** "Always visible" and "hidden by the world" marks draw over everything; the second takes its
enemy's mark share (`render/gate.ts`: `InfoGate.vis` under the `eye` policy; under natural hiding, the default since VR,
`CameraGate.vis`, seen while any part of the body is clear from the lens; docs/VISIBILITY.md): under `eye` it fades with the body over the gate's 0.1 s, under natural hiding it eases over
its own 0.1 s share while the body stays whole, and it is not packed at all at zero (`render/signalfill.ts`). The page applies the same gate to its DOM marks and effects: a hit on
an enemy the eye does not see shows no sparks and no number, a number follows its enemy's share while the enemy lives
and keeps the last one after a faint (so the killing blow's number stays), and a faint, an ability callout, a reaction
(steam, freeze, shatter and the rest) or an element ring (a healer's pulse) on enemies the eye does not see shows
nothing (`Renderer.numsShown`, `hitFeedbackShown`, `latchShare`, `reactionShown`; `tests/signalfill.test.ts`). A
reaction or ring near the player, or on ground with no enemy in it, always shows. A hostile shot's muzzle puff stays: the shot it starts is an attack
aimed at the player, never gated (CL-Q7), and shows where it came from in any case.
"Silhouette through cover" is the own Pokémon: its card is drawn first in the signal scene, depth only (ordinary depth
test, no colour), and the composite lays a smooth semi-transparent fill of the own colour over the graded frame where
the scene's depth is nearer than the card's (passes.ts; task TW2, D54 item 6: in place of I2c's checker of the own
colour and the light keyline tone; its opacity and colour are testing values, "The clean picture (TW2)"). A fading
prop writes no depth where it fades (TW2), so the silhouette never draws over one; I2c's 4 × 4 block test (F125: "seen
through" at 4 or more of 16 pixels the scene does not hide) went with the screen door. A soft dark keyline two CSS
pixels wide rings the drawn silhouette; the sprite's own outline pixels are no longer drawn inside it (the card writes
depth only). Atmosphere and dressing never hide a signal.

**Team colours** (`src/rules/teamcolours.ts`; owner, answer 3): presets Standard (own `#8cf2ff` / white, hostile
`#ff3838` / `#ff9a26`), red-green protanopia and deuteranopia (light blue against dark orange), blue-yellow tritanopia
(light teal against crimson), and Custom (the player's two picks; the second colour is the pick lightened). Settings →
Signals (`src/ui/signalsettings.ts`, shown in the 3D view only): the preset, the two pickers, a live preview in the five
renderings, a warning when the pair fails the team check (the player may keep it), Reset colours, and Signal pulsing:
Auto (follows the system's reduced-motion setting), On, Off. `loadSettings` drops an unknown preset or a bad pick to the
default (`tests/settings.test.ts`). The neutral side keeps its own tone (`NEUTRAL`).

**The lint** (class F, `scripts/lib/signallint.ts`, `npx tsx scripts/signallint.ts [--info] [--grounds]`, gated in
`npm test` by `tests/signals.test.ts`): traits (each kind declares a shape, an icon and one occlusion rule; kinds differ
by two or more static non-colour traits, the teams by two, meaningful variants by one); no imitation (an environment
cue combines at most one reserved trait; G1b's station cue none); contrast (a keyline tone reaches **3:1** against the
lightest, the darkest and the most saturated on-screen ground of every binding, colour, greyscale and three simulated
deficiencies; Machado et al. 2009, severity 1); teams (every preset keeps own and hostile **ΔE ≥ 20** apart in all five).
Measured 2026-12-02: every binding passes; the lowest keyline ratio is 5.12:1 (lava, protanopia); the presets' lowest
team gap is 28.1 (protanopia preset, greyscale; standard 33.5). For information (`--info`): the standard fills reach
only 1.21–1.45:1 on the worst ground, which is why the keyline carries contrast; the hero band (Q18.5 as superseded): the
nearest surface to the standard hostile red is ΔE 11.6 (volcano, a berry top), to the own cyan ΔE 14.0 (chargestone,
foliage).

**The browser check** (`node tools/three-signal.mjs`): beside I2a's cards, one mark of every scene kind 5 m ahead
(`?signalcheck`); each one's stroke reads its side's colour within ±6 in the plain run and that value within ±2 under a
strong grade, night fog, bloom 2.5 and all at once, on both backends. The own silhouette too: with a wall between the
lens and the Pokémon (`?sigwall=wall`) the 60 × 60 px box at its sight point holds at least 300 pixels of the
silhouette's two tones in every variant (within 20 % of the plain run), and with a dissolving prop (`?sigwall=prop`)
fewer than 30 (2026-12-02: 3,600 and 0 on both backends; 32 of 32 lines ok). Not in it: the two DOM kinds
(`damage`, `own-feedback`): they are drawn on the page's 2D overlay after the 3D frame, so no grade, fog or bloom reaches
them by construction, and their meaning is in their text (`tests/signalfill.test.ts`).

**Cost** (`tools/s2perf.mjs`, 1920 × 1080, S2's crowd live on the player, GPU ms p50 / p95, this machine, 2026-12-02,
`main` at `fe3eb86` and this branch run alternately; the machine was shared with other work, so single runs moved by up
to 1 ms):

| Run | `main`, WebGL 2 | I2c, WebGL 2 | `main`, WebGPU | I2c, WebGPU |
|---|---|---|---|---|
| 1 | 1.98 / 2.54 | 2.15 / 2.73 | 3.64 / 4.94 | 4.06 / 5.47 |
| 2 | 1.72 / 2.36 | 2.14 / 2.67 | 3.62 / 4.87 | 3.64 / 5.00 |
| 3 (two-pixel keyline) | | 1.95 / 3.60 | | 3.89 / 5.10 |
| 4 (two-pixel keyline) | | 1.95 / 2.76 | | 3.96 / 5.48 |

The crowd frozen (the same tool without `live=1`; the final build, `main` and the branch alternately):

| Run | `main`, WebGL 2 | I2c, WebGL 2 | `main`, WebGPU | I2c, WebGPU |
|---|---|---|---|---|
| 1 | 1.27 / 1.55 | 1.61 / 1.96 | 1.63 / 1.88 | 1.83 / 2.06 |
| 2 | 1.22 / 1.54 | 1.59 / 1.95 | 1.60 / 1.86 | 1.72 / 2.01 |

At p50: +0.2 to +0.4 ms on WebGL 2 (live +0.17 and +0.42, frozen +0.34 and +0.37), +0.0 to +0.4 on WebGPU (live
+0.42 and +0.02, frozen +0.20 and +0.12). The first build put the silhouette's block test on every
pixel (+1.0 ms at p50 frozen, WebGL 2), then gave the silhouette a pass of its own (+1.2 ms at p50 on WebGPU); the test
now runs only on and near the card, and the card writes depth into the signal pass. The rule (≤ 4.0 ms p95 on WebGL 2) holds; the sheet's results.json has the
per-variant numbers on both backends (WebGPU listed, F123). Bytes (the build at `6eee212`): `dist/index.html` 2,185,648 B (`main`
2,167,045), the side file 957,303 B (`main` 945,967).

**Flag off:** with `?render=three` off the game canvas is byte-identical to `main`'s on the range, River Gorge's Hold
and a numbers scene (`tools/cap.mjs`, one scene per browser run, F163); the page screenshot with its DOM overlays does
not repeat on `main` itself (two runs of `main` differ), and the branch's matches one of `main`'s runs in each scene.

**The sheet:** docs/looksheet/2026-12-02-signals (the owner picks; until then `SIGNAL_LOOK` and the presets ship as
provisional, F171).

### Cards at the body's front (task TW1)

The owner (2026-12-17, the shape test ground): "A Pokémon appeared to clip through a wall corner, making the corner look
as though it was splitting the Pokémon in half" and "Larger Pokémon sometimes do not appear to stand correctly on smaller
environmental objects, such as the log. Parts of their bodies appear to intersect with the object." A card is a flat
picture through the body's axis, facing the camera, and usually wider than the body (Feraligatr's drawn half-width
1.77 m against its 0.88 m footprint). A wall the body stands beside meets that picture about one footprint to the side of
the axis when the camera looks along the wall, and everything past it was hidden; a log under the body cut the rows a
PMD sprite draws below its anchor (Feraligatr's 0.59 m), so the feet looked sunk into it.

**The rule (`FRAMING.cardDepth`, render/three/billboard.ts `cardNodes`):** each corner of a card moves along its own
line of sight toward the camera by the same share of its distance: the body's footprint (`pull` × `partnerFootprint` or
`footprintOf`) over the anchor's distance to the eye, the pull at most `most` (0.5) of that distance (the page's
`Renderer.cardPull`; the shader clamps the share at 0.9). Every pixel stays where it was on the screen; its depth is the
front of the body's, so a solid hides the card only where it stands in front of the body. The pull travels in the
fourth lane of the local-light attribute (`iL.w`, which was 0), in the frame's `ThreeFrame.sprites[].pull` and
`xray.pull`; a list without pulls draws every card at its axis (the look sheets and benches). The card's shade sample
reads from where the card stands (`world0`), so shade is unchanged; fog reads a footprint nearer. The x-ray and the own
silhouette take the same depth. The cast shadow is unchanged (its own position node). A fainting card has no pull. The
tall grass's sink (`bias` −0.12 m along the camera's forward) is unchanged.

Frames (tools/tw1frames.mjs, a `main` build against the branch's): Tauros 2 cm clear of the slope's south wall, the
camera looking along the wall: before, the wall's edge cut the card; after, the card's side draws over the wall's face.
Feraligatr on the log: before, the log's top edge hid its feet; after, the feet draw over the log's near side. On the
25° slope the ramp rising in front of a body no longer cuts its card's lowest rows (a change a player sees on every
slope). The player's own card still dissolves when the lens is near a wall (the keep-out fade), which these frames
could not avoid for the player's card: the same scene with the lens clear needs TW3's camera.

### Feet on the surface (task TW1-R)

The owner (2026-12-17, after TW1, D55): "The Pokémon should look naturally grounded on the surface it stands on,
regardless of its elevation. Preserve the original sprite proportions and pixel art. The feet should appear to rest on
the supporting surface rather than clip through it or hang down its side when the Pokémon is standing fully on top of
it. If the Pokémon is genuinely standing near an edge, some visual overhang is acceptable." The rows a PMD sprite draws
below its anchor (JL above) meet the ground in front of the body; on a raised top nothing is in front past its edge, so
those rows were drawn over the top's side, and since TW1's card pull over its face.

**The rule (render/airfeet.ts `edgeLift`, `FRAMING.airFeet.edge`).** The view ray through the card's lowest drawn row
(no lift) crosses the feet's level, less `tol` (0.03 m), at a point in front of the anchor. Where the support there is
that high, the row is seen against the top: no lift (open ground: one support asked). Where it is lower, the top's
front edge between the anchor and that point is bisected (`halvings` 8), and the card rises until the ray through its
lowest row meets the feet's level at the edge, less `overhang` (0 m: the owner's to tune). The lift is at most the
clip's reach below the anchor (the lowest row at the feet) and at most the feet's height over the support past the edge
(a small step down needs a small lift). The supports are read in the drawn frame: after a step down the stair smoothing
draws the sprite above the body for a moment (`drawnAbove`, the sprite step), and level ground lifts nothing. It joins JL's lift (the larger of the two) and moves with JL's easing
(`airLift`'s rate). The player's card and every enemy's take it; a hovering enemy keeps JL's rule alone. Presentation
only: the body, its ring and shadow, the shots and the camera rig stay where they are. The pixels and the card's size
are unchanged: the card moves up, nothing else.

**Pass marks (written before the frames, the brief's item 3):** (1) with the footprint wholly on a top, no opaque card
pixel lies below that top's front edge on the screen; (2) on open ground every frame equals today's; (3) near an edge
the lowest row ends at the edge's line; (4) the art's size and proportions are unchanged. Marks 1 and 3 are probed on
the card shader's CPU twin in `tests/feetsurface.test.ts`; mark 2 by `tools/framecheck.mjs` against a `main` build;
the frames: `node tools/tw1frames.mjs <build>/index.html <out> --set feet` (docs/tasks/TW1-R.md "Record").

### The picture rule (task TW2-P)

The owner (2026-12-19, walking TW1 and TW1-R) reported "widespread clipping issues": a wall beside a Pokémon cut off the
parts of its picture that reach past its body. Every roster Pokémon's picture is wider than its body (median 2.04×, up
to 3.80×; ROADMAP F317). Asked to choose between bodies as wide as their pictures and a drawing rule, the owner chose the
drawing rule (2026-12-20, D57 item 4: "I choose option b"). The research behind it: docs/research/sprite-body-mismatch.md
(its W1). Drawing only: bodies, movement, navigation, the maps, hit areas and the replays are unchanged.

**The rule (render/three/billboard.ts `pictureRule`).** A texel of a card is hidden by the world exactly when the world
hides the body point behind it:
- inside the body's rectangle (within its footprint radius of the axis, from the feet to its class height): the front
  of the body's cylinder on the texel's own line of sight (the card pulled by √(r² − s²), s the texel's offset);
- outside it: the body's edge or top at the texel's height and offset (both clamped to the body's), read
  `edgePixels` inside the edge so a wall the body stands beside is not read at the edge's own pixel.

A texel is hidden only where the world stands more than `tolerance` nearer than that point (2 cm since the TW2-P
follow-up, F326: over it a hovering Pokémon inside cover, which has no wall test, shows through it; under it a ground body
pressed against a slanted face loses a column of its picture). A shown texel is drawn at
TW1's depth ("Cards at the body's front (task TW1)"), or in front of the world at its pixel where that is nearer, by
`bias` plus the margin of "The margin in front of the world" below: a wall beside a body never cuts a wing, and a wall
that hides the body's edge hides the wing beyond it. On open ground the rows over the feet draw as before: TW1's depth
is already in front of the ground (the `framecheck` scenes, the rule on against off with the feet off: 10 of 10 frames
identical on both backends). The rows below the feet change: "The rows below the feet" below. The rule runs in the lit card's own depth
step (`LitCardMaterial.setupDepth`), which three's shadow pass never runs (TW1's reason for no fragment depth: the
shadow pass copies a material's `depthNode`). Every card with a body takes it: the player's, every enemy, target and
Raid party member; a fainting card (no body) keeps TW1's depth. The own silhouette's card takes the same depth without
discarding, so the composite shows the fill exactly where the rule hides the card.

**The rows below the feet** (the nearer feet of a three-quarter view, "Pokémon in the air (task JL)"): with
`PICTURE.cardRule.feet` on (the default since the owner's choice at TW2-P's look, 2026-12-20, F323) they take the rule:
they show wherever the body's feet show, so the ground in front of a far Pokémon no longer cuts them. Off, they keep
TW1's depth, so the ground cuts them as it did before this task (Quilava's lowest rows at 10 m), and they are also
hidden wherever the rule hides the feet (behind cover).

**The margin in front of the world.** A shown texel is drawn `bias` (2 cm) plus `slopePixels` (1) pixels of the world's
own depth change at its pixel (at most `slopeMost`, 1 m) in front of the world there. The depth change is read from the
pre-pass at the four neighbouring pixels: on each axis the smaller of the two sides, so the edge of a solid does not
count, then the larger axis. Without it, under MSAA (the Automatic choice) the shown feet drew half blended with the
ground: each sample tests the one depth the texel writes, and on ground seen at a grazing angle the ground's depth
changes across a pixel by more than 2 cm, so only some samples passed (Quilava, Dugtrio and Feraligatr at 10 m, both
backends; solid with anti-aliasing off or FXAA).

**The world's depth.** A depth-only pre-pass of the world's solid meshes into the drawing buffer's size, before the
scene pass (render/three/view.ts `worldDepth`): the cards, anything transparent or writing no depth (water, effects, the
fading twins) and a prop whose fading twin shows are left out, so a prop fading near the lens never hides a picture by
the rule (its solid part still hides it by depth in the scene pass). A copy of the scene pass's own depth, taken as the
first card draws (three's viewport depth), was tried first: it breaks the scene pass, and with MSAA it stores and
reloads every sample (WebGPU p95 +1.6 ms at 1080p, +6.4 ms at the owner's display).

**The data:** `PICTURE.cardRule` (src/rules/picture.ts; the testing panel's "Picture rule" rows: on/off for comparison,
the feet, the edge inset, the tolerance). The per-card body (radius, class height) travels in the lists' `body` and the
card's seventh instance attribute `iP`; the quad's position and normal share one buffer, so the card stays within
WebGPU's eight vertex buffers.

**Measured** (the card shader's CPU twin with the physics world's segment query, `npx tsx scripts/cardclip.ts --roster`:
58 heroes, the shape test ground's slope wall, the range's wall corner nearest the spawn, open ground, cover 0.15, 0.3
and 0.6 m thick, ceilings at 1.45, 2.05 and 3.70 m; the own camera and a second viewer 8, 10 and 15 m away, a full turn
in 15° steps, all eight facing rows). Slice (hidden while the body point behind is visible) above the feet: p99 0.0 %
at every site and distance (max 1.3 %), against TW1's p99 up to 14.4 % (21.1 % looking along a wall). Leak (shown while
the body point is hidden) behind cover: 0 at every thickness, against TW1's p99 up to 24.9 %. The pass marks are
`tests/picturerule.test.ts`; the frames: `node tools/tw1frames.mjs <build>/index.html <out> --set tw2p`
(docs/tasks/TW2-P.md "Record").

**Known limits.** A thin pole in front of a wing but not of the body does not hide the wing (the research's known gap).
Looking along a wall the body stands beside, the picture past the body draws over the wall's face (the rule's look; the
owner's check). The rule reads what the world's colliders and meshes hide; a mesh with no depth (water) never hides a
picture by it.

## Pokémon in the world's light (EA2a)

Task EA2a (the owner's EA1 answer 2, 2026-12-03, docs/ENVIRONMENT_ART.md part 11; ROADMAP F190), made the default by
task EA2a-P. **The default (2026-12-03):** every 3D view draws the `shade` treatment with no parameter. The owner, asked
which treatment: "the recommended shade one"; asked whether every player sees it by default: "Make it the default".
EA2a-P removed EA2a's switch and its control `today` (the unlit card with the oval everywhere): no page draws the unlit
card in the 3D world now. `?actorlight=<preset>` picks a dev comparison, and a name that is no preset draws the
default. The sprite art is never changed: pixels, outline, colours, resolution and nearest filtering stay as drawn.

- **The data:** `src/rules/actorlight.ts`: one record per treatment (`cast`, `castStrength`, `softness`, `blob`, `shade`, `ambient`,
  `contact`, `contactSize`), the default `ACTOR_LIGHT.default` (`shade`), and the dev comparison presets `cast` and
  `world`. The parameters `alshade`, `alambient`, `alcontact`, `alcast` (cast strength), `alsoft` (softness), `alcsize`
  (contact size) and `alblob=keep|outside` move one value of the picked preset, or of the default with no
  `actorlight`, for a comparison.
- **The cast shadow:** the card material (`render/three/billboard.ts litCreatureMaterial`) casts from a second position
  node (`castShadowPositionNode`): the card upright, facing the sun, same anchor and size, no camera stretch or lean, so
  the shadow keeps its shape when the camera turns. Only opaque texels cast (`maskShadowNode`); under strength 1 an
  ordered dither in the shadow map thins it. `softness` is the sun shadow's filter radius: one shadow map serves the
  world and the cards, so it softens every shadow (every preset keeps 2, the radius before EA2a).
- **The oval** (the blob decal, the only shadow before EA2a) stays only where the shadow map does not reach: farther than `ACTOR_LIGHT.shadowReach` (38 m) from the
  player (the sun's box is ±40 m about the player), or with `?shadow=0` (`render/world3d/actorlists.ts blobsFiltered`).
- **Light in shade:** the card's lighting model reads the sun's direct light, shadow map applied, through the lights
  system; its luminance over the sun's own is the card's sun visibility. In sun the card takes exactly the unlit card's
  light (before EA2a); in full shadow `(1 − shade) × tint` of it, the tint the sky's ambient colour at luminance 1,
  mixed from white by `ambient` (`rules/actorlight.ts cardLight`, `shadeTint`). The lamp channel, the clamp and the hurt
  flash are as the unlit card's. With `?shadow=0` the card has no shadow map to read and is lit as in sun. The shade
  sample moves toward the sun by the card's half-width plus 0.15 m, so a card never reads its own cast shadow; an
  occluder closer than that on the sun's side is missed.
- **The contact darkening:** a soft disc (squared falloff, `contactSize` of the card's width) under each card the oval no
  longer marks, fading with the card (`render/three/actorlight.ts`, `render/world3d/actorlists.ts contactList`).
- **Readability:** the roster camouflage lint takes the lit sprite colours and the world's light
  (`scripts/lib/rangelint.ts camouflage(C, { light, L, species })`). `tests/actorlight.test.ts` gates the default
  preset in sun and in full shade on `meadow` and `basin`, for the range's roster and for Tynamo, Hariyama and
  Eternatus. In full shade the lint passes up to `shade` 0.25 on both bindings; at 0.30 Snorlax on a shaded station
  plate is 53.5 % camouflaged (line 50 %), so `world` (0.65, the ground's own shade share) is a dev comparison only.
- **The sheet:** docs/looksheet/2026-12-03-actorlight (pass marks before capture; `tools/range3d.mjs … actorlight`,
  then `tools/actorsheet.ts`, which since EA2a-P takes its control frames from a build from before EA2a-P; the sheet's
  section "EA2a-P" holds the promotion's frame check).

## Environment art (EA2b)

The base every asset family stands on (docs/ENVIRONMENT_ART.md 6.1, 6.3, 6.4; docs/POOL_BASIN.md M2). Presentation only,
never hashed. Off unless the page asks: `?envart=1`, or the art bench, which asks for itself (`?envart=0` turns it off
there). The range and every frame without the parameter are byte-identical to before (sheet mark 0). The data is
`src/rules/envart.ts`; the sheet is docs/looksheet/2026-12-03-envbase.

- **The pipeline.** An asset family is a record (`ASSET_FAMILIES`: generator, pinned tool, seeds, triangle budget, palette
  roles, placement, states, file). A Blender script (`tools/blender/ea2b_marker.py`, Blender 5.3.0, stops on any other
  version unless `--allow-version`) writes one file per family with every variant: `blender -b --python
  tools/blender/ea2b_marker.py -- --out content/env/bench-marker.eam`. The same seeds and version give the same bytes. The
  build (`scripts/lib/envfiles.mjs`, after the Pokémon art, which replaces `dist/art/`) copies each `content/env/*.eam` to
  `dist/art/env/<family>.<hash>.eam` and builds the side file with the manifest (`__ENV_ART__`); the page fetches a file
  only when the map places a prop of that family (`src/render/three/envassets.ts`). Never inside `dist/index.html`.
- **The format, EAM1** (`src/render/world3d/eam.ts`, pure): header JSON, then per vertex 16-bit positions over the file's
  bounds, 8-bit normals, an 8-bit baked occlusion (10 bytes), 16-bit indices. **Decided without asking (D10): our own
  format, not glTF.** The same three markers: 6,956 B as EAM with the occlusion baked in, 15,608 B as an unquantized
  `.glb` with none; three's glTF loader adds 47,870 B to the side file, ours about 1 KB. Alternative kept: glTF, if a
  later family needs animation or materials the format cannot carry. Records the first family's flat faces: 540 vertices
  for 180 triangles, no welding.
- **The material base** (`worldmat.ts`, the same one family; terms at zero build no node): `aAO` scales the ambient, and
  by `aoDirect` the key light's diffuse too; the ground's blend of four colours (grass = the binding's `ground`, dirt =
  `path`, bank = `soil`, moss = a data colour) from `aBlend`; world-space colour variation (two value-noise fields, value
  and hue); the lit-top tint (up-facing faces lean to a warm lit colour). The strengths and reaches are `ENV_TERMS`, each
  overridden by a dev parameter: `envao`, `envaodirect`, `envreach`, `envlit`, `envvar`, `envhue`, `envblend`, `envedge`.
- **The bakes** (`src/render/world3d/envbake.ts`, pure, at load beside the sky bake): contact occlusion from the top field
  (8 azimuths × 5 radii out to `aoReach`), and on ground chunks the blend weights: dirt along the map's polylines
  (`ENV_PATHS`), bank soil round the model's liquid volumes near the water's level, moss at a wall's foot, every edge broken
  by a hash value noise. **Decided without asking (D10): baked in the browser at load, not in Node at build.** The note in
  6.3 (4.3–5.8 s in the browser) was for a heavier occlusion; this one costs 87 ms for 56,000 vertices on the bench, and
  needs no build step to keep in step with a map. Alternative kept: a Node bake written to a file, if a map grows past
  about 10× the bench.
- **The ground is refined to carry the bakes** (`refine`): a ground chunk is cut along the world's grid lines every
  `groundCell` m (0.75, welded within the chunk, heights from the triangle's own plane), so the count follows the area, not
  the triangulation's slivers. The first try (a triangle-sized grid) made 180,000 triangles from 7,000 m² of ground.
  **Decided without asking (D10): 0.75 m, by the sheet's mark 4:** at 0.5 m the base costs +0.47 ms at the median (fail,
  limit +0.35), at 0.75 m +0.29 ms; triangles 22,127 → 86,153 on the bench. The shadow pass draws the refined ground too.
- **Atmosphere as data** (`ATMOSPHERE`, `envhour`, `envfog`): the map's fixed hour and a multiple of the binding's fog
  distances, applied through the one lighting path. This is less than 6.4 lists (the sun's height, the sky gradient, aerial
  perspective as data): the sun's height is still the time-of-day table's (F206 stays open, F219).
- **The art bench** (`?mesh=artbench`, `src/rules/maps/artbench.ts`): a 96 × 80 m dev map on the `basin` binding with an
  open meadow, two worn paths, a pond, a terrace with its stairs and four rocks (the range's plain proxies); six 1 m
  markers beside the places the sheet reads; the four poses `BENCH_POSES` (after concept pictures 04, 07 and 09). It is
  reached by name through `src/rules/maps/index.ts` `mapById` and is **not in `AUTHORED_MAPS`**, so the world gates, the
  golden fingerprints and the replay baseline do not see it (D10: the bench is not a map to ship); `scripts/worldcheck.ts
  artbench` passes it (reach, links, pits, budgets, five trainer walks, three pursuits; 0.060 m deepest clip, the F120
  limit), and its fingerprint is not recorded.
- **Tools.** `node tools/range3d.mjs <build>/index.html <out> pose --map artbench --at x,z --look x,z [--pitch rad]
  [--query …]` (new `--map`, `--pitch`); `npx tsx tools/benchsheet.ts frames|identity …` (the sheet and mark 0).
- **Not built here, by the brief's own edge:** rocks, cliffs and roots (EA2d), trees and plants (EA2c), water (EA2e), the
  moss on up-facing parts of rocks, the leaf wrap, the liquid's foam rings and ripple arcs (6.3). The bench marker is the
  pipeline's proof, not a rock.

## Environment art (EA2b-R)

Round 2 of the environment base: the owner's review of round 1, "too subtle compared with the concept art" (D33). It is
still presentation only, on the art bench and behind `?envart=1`, and the range's frames are unchanged. The bench now draws
round 2 under the concept light by default. `envround=1&envlight=today` draws round 1 exactly as EA2b did (byte-identical
frames). Data: `src/rules/envart.ts` (`ENV_TERMS_R2`, `ENV_LIGHTS`). The sheet: docs/looksheet/2026-12-03-envbase2, with its
marks, set against the concept pictures' measured values before any frame.

- **The causes, by layer.**
  - The paths were gradients because round 1's blend was per vertex, 0.75 m apart, interpolated. This was distribution,
    not colour.
  - The grass varied by two random fields unrelated to the world: distribution.
  - The light had the sun 75° up and no cool shade: lighting.
  - The wall foot's occlusion was faint, and its moss was a ground colour only: lighting and materials.
  - The bank was a soft tint: distribution. The bank's shape is geometry (the water step).
  - Most of the remaining gap is composition: plants (EA2c), rocks and roots (EA2d), water (EA2e).
- **The ground field** (`src/render/world3d/envfield.ts`, pure, baked at load).
  - One grid over the map at `field` m (0.25), with these channels:
    - the signed distance to the nearest path's edge;
    - the distance to the nearest liquid's footprint;
    - the distance to the foot of the nearest wall on the same level;
    - broad contact occlusion;
    - the lowest surface's height.
  - A wall's foot is the bottom edge of a steep face that rises at least 0.4 m over the ground on one side. The low side is
    read off the top field, so the faces' winding does not matter, and a cliff's skirt below the ground still counts.
  - It is uploaded as two half-float textures, filtered linearly.
- **The ground painted per pixel** (`worldmat.ts` `fieldGround`). In order:
  - grass leaning lush toward water, a wall's foot and closed-in ground, drier on higher ground, with a slow break-up;
  - moss in patches with a sharp, ragged edge at a wall's foot;
  - the damp over it;
  - a bank's exposed soil;
  - the path;
  - a bank's wet edge.

  Every edge is a threshold on a distance broken by noise at three scales, so it is sharp and ragged at the pixel. Each
  path widens and narrows at two scales, leaning wider than its own width. The soil varies toward a worn colour in
  patches, with sparse sharp flecks.
- **A steep face's base** (`fieldWall`): moss up to `wallMossHeight` over the ground at its foot, with a sharp ragged top.
  Below that comes the damp, and the contact darkening at the meeting line. The contact also darkens the ground beside it
  (`occlusion`).
- **The light as data** (`LightOverride` in `src/rules/styles/timeofday.ts`, D33 answer 1).
  - These values are each independent:
    - the sun's height and turn;
    - its colour (luminance 1) and a multiple of its strength;
    - a colour and a multiple for the ambient fill, which is the shade's light.
  - `lightingAt` applies them after the keyframes, so D12's one path holds (`tests/timeofday.test.ts`).
  - A lower sun keeps an open top's key light (the intensity follows the height), so the height moves the shadows and not
    the brightness.
  - The presets are `today` (no override) and `concept`: 40° up, turned −35° (backlit at the meadow and pond poses), warm,
    over a cool fill, ×1.2.
  - Each value is a dev parameter. `envcard=neutral` makes the cards take the key light's brightness but not its colour.
- **The noise tile** (`envbake.ts` `noiseTile`): code-made, deterministic, 256² RGBA (four independent value-noise
  channels), repeating, mipmapped. A round-2 material samples it once per noise call, where the hash cost four sines.
  Round 1 keeps the hash.

**Decided without asking (D10):**
- **The field is baked in the browser at load, as round 1's bakes were.** 130 to 138 ms on the bench, the field included
  (budget 1.0 s). Alternative kept: a Node bake written to a file, for a map ten times the bench.
- **Half-float textures.** WebGL 2 filters them linearly without an extension; float32 would need
  `OES_texture_float_linear`.
- **A noise tile, not hash noise.** With hash noise the base cost +0.81 ms at the median and failed mark 9; with the tile
  it costs +0.22 ms (limit +0.35). Alternative kept: hash noise, which never repeats, if the tile's 16-cell period shows.
- **The ground is no longer refined in round 2.** It has 23,301 triangles against round 1's 86,153 (F220).
- **Round 1 is kept as `envround=1`** for the before-and-after comparison the owner asked for, until the owner rules on
  round 2 (F227).
- **The concept light's fill is 1.2.** The camouflage lint flips for Geodude against rock sides in full shade at fills
  1.05 to 1.15 and 1.25 to 1.3 (50.8 %, the line 50 %), and passes at 1.0 and 1.2 (F226).
- **The concept sun's turn is −35°, chosen from the bench's geometry before any frame.** It backlights the meadow and
  pond poses (shadows toward the camera, as in concept 09), and puts the terrace's south face and its foot in shade for the
  wall-foot read. Alternatives: +35° (the first value; front-lit meadow, the wall foot in sun) and 215° (the wall foot in
  shade, but the meadow and pond front-lit). It is a dev parameter (`envsunturn`) and a preset value, and the owner picks
  the light from sheet D.
- **The concept light is the bench's default only.** Any other map with the base asked for (`?envart=1`) takes today's
  light unless `envlight` asks, so the range keeps its light (D33 answer 1; `tests/envart.test.ts`).

## Environment art (EA2c)

Trees, plants and the great tree (docs/POOL_BASIN.md M4; D35), and the Pokémon's light in sun. Presentation only, on the
art bench and behind `?envart=1`; the range's frames are unchanged (the sheet's mark 0). Data: `src/rules/envart.ts`
(`VEG_FAMILIES`, `ENV_SLOTS`, `ENV_PLANTING`, `ENV_PIECE_FAMILY`, `ENV_LIGHTS`); the sheet: docs/looksheet/2026-12-03-plants,
its marks written before any of its frames.

- **The families.** One Blender script, `tools/blender/ea2c_vegetation.py` (Blender 5.3.0, pinned; seeded; the same
  seeds give the same bytes), writes 14 families, one file each: broadleaf trees (6 variants), the berry tree, berry and
  broad-leaf bushes, bamboo (3 each), tufts, broad-leaf clumps, ferns, daisies, foxgloves, reeds (4 each), stumps, logs
  (2 each) and the great tree's trunk and canopy (1). The geometry is plain Python (faceted, flat faces: crowns are
  clusters of jittered icospheres whose facets read as large leaves, on the shell of an ellipsoid round the crown's
  centre); Blender gives the ray tree for the occlusion bake. Every variant is inside its family's triangle budget
  (`tests/envplants.test.ts`); the files are 715 KB in all, fetched only by a map that places them.
- **The file, EAM2** (`src/render/world3d/eam.ts`): EAM1 plus a painted shade per vertex (a colour multiplier 0.5 to 1.5:
  lighter outer leaves, darker inner ones) and per variant its parts, each drawn in one colour slot. EAM1 still reads.
- **The colour slots** (`ENV_SLOTS`): a role to shade as (its ramp, shadow tint and ink), a colour of its own, the shade's
  strength, the leaf wrap (light round a crown's far side) and whether the slot reads the ground field (moss and damp at
  a trunk's foot). The colours are provisional, picked from concept 02 by eye (D10). The world material builds the two new
  terms only when a slot asks (`worldmat.ts` `VegMaterial`); every plant part dissolves near the lens as props do.
- **The fits.** A tree on the bench is a gameplay piece of the `tree` archetype (its trunk solid to 3.70 m in a 0.80 m
  box); the drawn trunk is a 7-sided column of circumradius 0.45 m (inside the box and its 0.10 m tolerance above the
  flare), the flare under the decoration limit, no leaf under 3.75 m. A stump is the `stump` archetype: a flat endgrain
  top at 0.45 m. The pieces keep their proxies; the family draws them in place of the builder (`ENV_PIECE_FAMILY`).
- **The placement** (`src/render/world3d/envplace.ts`, pure, at load, from the ground field): low plants gather where two
  things meet (a steep face's foot: walls, rocks, trunks, stumps; a path's edge; a bank) and in sparse clumps of a slow
  noise on open ground. Everything in reach is at most the decoration limit (0.231 m) tall, less the drop beside it (G1c's
  eased rule). The tall families stand only beyond the play edge, past the camera keep-out (9.30 m). A planted map drops
  the generator's dressing and backdrop (the plain tufts, the blocky backdrop trees). The decoration limit and the
  keep-out come to the scene through the host (`ThreeWorld.limits`), so the side file does not bundle the rules.
- **The great tree** stands beyond the east edge, seen over the pond. Its trunk ends in six buttresses with mossy tops;
  their feet are recorded in the file's header (`sockets`: position, direction, width) for the roots EA2d draws on the
  shape system's parts.
- **The cards' light in sun (D35 item 1).** Before EA2c the card in sun took the binding's actor light alone, whatever the
  key light's colour, so EA2b-R's `envcard=neutral` and `world` drew the same card (F242). Now a sun tint
  (`rules/actorlight.ts cardSunTint`) multiplies it: the gain in sun (`cardSun`) times the key light's colour at luminance
  1, mixed from white by the environment's colour influence (`cardColour`, 0 to 1). Without the base it is exactly
  (1, 1, 1). The concept light ships neutral (influence 0) and 1.1 brighter in sun; the shade is EA2a's.
- **Measured** (docs/looksheet/2026-12-03-plants): the bench with S2's crowd, WebGL 2, 1920 × 1080, three paired runs:
  GPU p95 3.03 to 3.05 ms (budget 4.0); the vegetation's cost +0.49 to +0.63 ms at the median (+0.64 to +0.79 before the
  four low families stopped casting shadows: `castShadow` in `VEG_FAMILIES`); 3,579 instances, 213k triangles drawn
  once, 330k with the shadow pass (25k without the vegetation), 201 draw calls (59). Placement and the field together
  stay inside the load's 1.0 s. No distance culling yet (F248). *Corrected 2026-12-04 (D42): these were capped-frame
  runs; the capped GPU p50 swings by up to ±1 ms between runs of one setup, so the "+0.6 ms" mark was not shown met.
  Measured uncapped (GT round 5), the vegetation costs 1.85 ms, 1.54 of it the shadow pass: the mark is not met (F253,
  F255; task VS).* *Corrected again by VS (2026-12-10): the cost was three's uniform path for the batches' matrices,
  paid in the view and in the shadow map. With the fix the vegetation costs +0.52 ms (orbit) and +0.75 (walk)
  ("Shadows (VS)").*

**Decided without asking (D10):**
- **The sun gain 1.1.** The camouflage lint passes in sun at every gain from 1.0 to 1.4 under the concept light; sprite
  pixels newly clipped to white are 0.8 % of the roster's at 1.1 and 2.6 % from 1.15 (Metapod 11.8 %). A dev parameter
  (`envcardsun`); the sheet shows 1.0, 1.1 and 1.3.
- **Our own geometry in Python, Blender for the bake and the pin**, not Blender's modifiers: the faceted shapes need
  control per facet, and plain Python streams are deterministic across runs (checked: a second bake is byte-identical).
- **EAM2, not glTF**: the same reasons as EAM1 (size, a 1 KB loader); the parts and the shade fit in its header and one
  byte a vertex.
- **The tall families beyond the keep-out.** Today's restrictions stand until the shape system's steps land (D32): a plant
  taller than the decoration limit in reach would hide a body the game does not hide (Q15.8), and tall grass hiding is
  N6's. So the bench's foxgloves, reeds, bushes and bamboo are a far fringe (F244).
- **The great tree as a backdrop piece** until its roots and den exist on the shape system (EA2d) and the pool basin
  places it (EA2f): in reach it would need a collider the drawn trunk does not have (D33 answer 3).

### The great tree (GT)

The great tree redrawn by the same script in four rounds (2 to 5), toward the concept (02, 03, 07) and the owner's design
reference (docs/reference/great-tree, D38: a canopy 30–40 m high, the main crown at 15–20 m, buttresses rising 6–8 m up
the trunk, three variation options). The sheet is docs/looksheet/2026-12-03-great-tree. The AI trial was dropped on the
owner's word (F249, docs/environment-art/AI_TRIAL.md); the script is this piece's method.

- **Three independent pieces.**
  - The tree: three families, one per preset of the reference (`great-tree` balanced, `great-tree-wide`,
    `great-tree-tall`; `GT_PRESETS` and `GT_SEEDS` in the script). One file would overflow 16-bit indices, and a map
    fetches only the one it places.
  - The knoll (`gt-knoll`, `KNOLL`) and the boulders (`gt-boulder`): families of their own.
  - The bench places them as one group: `GREAT_TREE` in src/rules/envart.ts, its plan point, the tree's base height,
    and each rock's offset, height, turn and scale. Nothing in the tree depends on the knoll. The knoll is temporary
    context: the pool basin's terrain replaces it (owner, 2026-12-03).
- **The tree's parts**, each a function with its own parameters:
  - `gt_trunk`: a lobed, fluted, leaning column. It flares hard at the foot, swells at the crotch and rounds off into
    the limbs. It is closed under the ground.
  - `gt_root`: a buttress. Its ridge leaves the trunk 6.0–7.8 m up, falls steeply, then runs out low (`GT_RUN`, 1.5 m)
    and sinks 12.5–14.5 m from the axis. Its section is a bell flaring to `GT_ROOT_DEPTH` (0.8 m) under the ground, so
    a root always meets the ground and never arches. It throws two smaller roots off its sides.
  - `gt_limb`: a tapering Catmull–Rom limb.
  - `gt_crown` (round 4, D39): the limbs and the crown as a hierarchy. Each limb carries one crown volume, and a top
    volume sits over the crotch. A volume's foliage clusters sit at the limb's tip, at its side branches' tips and above
    the limb, with an upper layer set back and higher. Gaps between the volumes show the limbs.
  - `gt_puff`: a foliage cluster, a closed faceted dome: a cap, two half-step shoulders, the rim, a hem of long and
    short leaf tips under it, and an underside drawn up inside. It is longer along its branch, leans out along it, and
    its outline wanders by a slow wave.
  - `gt_union`: the clusters merged into one closed shell by Blender's boolean union (the manifold solver). Nothing cuts
    through anything; slivers under `GT_MIN_PIECE` (40) triangles go. Round 3's crown was 1,060 loose leaf plates
    cutting through each other and through their cores: the cause of its noise (the sheet's README, "The cause").
- **New helpers:** `loft` (rings joined into faces wound outward, ends capped), `catmull`, and `mossy` (moss on faces
  that face up, the limit moved by a slow field, so the moss lies in patches).
- **The foliage system** (round 5, D41: "a reusable improvement to the vegetation generation system"). The crown is the
  shared system's, in a style. The parts:
  - `FOLIAGE`: the styles, as data. A style holds the cluster's shape and lobes, the secondary forms, the leaf's
    outline, size and fold, each zone's density, arrangement and angles, and the tones.
  - `foliage_cluster`: a closed cluster with a lobed outline and a short lip, no scalloped hem.
  - `foliage_secondaries`: smaller forms on each cluster's shoulders.
  - `shell_union`: round 4's union.
  - `leaf_sprays`: folded pointed-oval leaves rooted on the shell by zone (tops, outer edges, undersides). On a rim they
    run in shingled rows; their bases are snapped onto the shell.
  - `foliage_crown`: puts them together.

  A family supplies only its anchors from its own branching. `demo-broadleaf` (`DEMOS`, not baked) is a second family's
  look through the same code. The leaves take their own slot, `gt-leaves`. The great tree's limbs: three heavy leaders,
  S-bends, the mass kept out along the limb, a central leader under the top volume.
- **EAM index32** (round 5): a file over 65,535 vertices says `index32: true` and stores u32 indices
  (src/render/world3d/eam.ts; the writer in the vegetation script). Every other file is byte-identical. The balanced
  tree is 66,156 vertices.
- **The crown's tests** (round 4): every preset's crown is whole, at most 3 foliage pieces and none under 40 triangles.
  Round 5 adds: every leaf starts within 0.35 m of the shell, 8 triangles each, 150–900 per tree (mutation-checked).
  Round 3's file fails this test.
- **The comparison tools:** `tools/blender/gt_preview.py` renders a family from fixed cameras (front, side, elevated,
  under, close) under fixed light at a fixed scale, in colour, neutral grey and wireframe, and prints the crown's
  diagnostics. `tools/gtcompare.ts` sets two versions side by side.
- **The sockets** are where each buttress's ridge meets the ground: 12.68, 13.24, 13.36, 13.48, 14.27 and 14.45 m from
  the axis on the balanced tree. The shape system's solid roots (EA2d) fit to them (D38).
- **Colours** from the design reference: `gt-bark`, `gt-leaf`, `gt-moss`. The knoll's `gt-turf` and `gt-soil` and the
  rocks' `gt-rock` are the basin's ground, soil and stone.
- **The bench's group** stands at (81, 14). Below any camera on the bench (its highest floor plus the camera's ceiling
  and a metre), every piece stays past the play edge and the camera keep-out. Only ground at or under the edge's height
  comes nearer, and only the crown, above 9 m, overhangs. The band beyond the edge keeps 24 m off the group: the
  planting's points kept clear now hold beyond the edge too (`envplace.ts` `placeBeyond`).
- **`tests/envplants.test.ts` asserts:**
  - the keep-out, for the whole group;
  - no gap under any root: every 1 m column through any preset under 4 m reaches under the ground;
  - on the knoll: every root's bottom buried at least 0.2 m, every socket within 0.35 m of the knoll's surface, and the
    tree's base on the knoll's top within 2 cm;
  - every rock's foot under the knoll and most of it over it.
- **Triangles** (round 5): 22,052, 26,909 and 16,529 (budget 28,000); knoll 1,512 (2,000); boulder 80 (120). Crown
  tops 32.4, 31.1 and 38.8 m; the shell starts at 16.1, 15.9 and 20.4 m (lowest hanging leaves 15.1, 14.8, 19.0); the
  buttresses leave the trunk at 6.0–7.8, 6.0–7.5 and 6.0–8.0 m. The sheet's README names the two figures just outside
  the reference's approximate 15–20 m band.
- **Measured** (round 5; the sheet's README, "Frame time: the investigation", and `perf/`).
  - **The method.** A frame capped at 60 fps leaves the GPU to pick its clock each run, so a capped run's GPU median
    moves by up to ±1 ms between runs of the same setup. The method that holds is `tools/s2perf.mjs --uncapped`,
    interleaved rounds, the first discarded, medians with bootstrap intervals (`perf/runs.sh`,
    `perf/perfstats.py`).
  - **The numbers** (1920 × 1080, WebGL 2, S2's crowd):
    - round 5 against round 4: +0.02 ms (90 %: −0.03 to +0.05);
    - the great tree's group: 0.135 ms;
    - all the vegetation: 1.85 ms, of it the shadow pass 1.54 ms (F255);
    - frame p95 3.29 ms at the median (budget 4.0); 2 of 21 runs with everything reached 4.14 and 4.19 ms under load,
      so the tail's margin is not established.
  - **Dev parameter `envskip=<family,…>`** leaves families out, for attributing cost.
  - **The report's GPU stats** now carry `p25`, `p75`, `mean` and a 0.25 ms histogram (`gpuHist`).

**Decided without asking (D10):**
- **The group at (81, 14), 9 m east of round 2's point.** At the old point, the knoll's shoulder would stand above the
  bench's ground inside the keep-out. The alternative, a smaller knoll, would leave the roots' 14 m reach on its fall.
  The test pins the margin.
- **The band's tall families kept 24 m off the group** by the existing points kept clear: the same mechanism as round
  2, with a radius equal to the knoll's level reach (one bamboo clump and the band's pieces in front of the knoll go).
- **The knoll's top at 1.0 m over the bench**, lowered from a first try at 1.6 m. From the play edge, the higher crest
  hid the roots from the gameplay cameras.
- **The presets as separate files**, not variants in one file: one file would need 32-bit indices, and the bench
  fetches only the one it places.
- **The three presets' numbers**, all inside the reference's ranges (round 4: crown tops 32.1, 31.1, 38.0 m; crowns
  starting at 16.0, 15.3, 20.0 m; buttresses 6.0–8.0 m). Crown radii have no range in the reference: picked so the crown
  is wider than the tree is tall, as its silhouette shows. The owner judges the presets on `presets.jpg`.
- **The crown as one shell by boolean union** (round 4), not clusters left overlapping. Overlapping closed clusters
  would cut through each other wherever they meet (D39: "avoid ... visible geometric intersections"). A voxel remesh
  would triangulate the shell at random (D39: "do not interpret low-poly as randomly triangulated"). The union keeps
  each cluster's facets and makes the meeting lines real edges. It is deterministic (two bakes, the same bytes) and is
  pinned by the crown test.
- **`GT_MIN_PIECE` 40 triangles**: a real cluster has about 110, a union's slivers 4–16.
- **Round 5's leaves as geometry and vertex colour**, not textures or a shader. A leaf's outline at the crown's edge is
  what makes the crown read as foliage, and only geometry changes an outline. The pipeline has no UVs (EAM). A shader
  pattern on the domes was the alternative; it would read as a pattern on a smooth dome. Budget: 28,000 triangles for a
  great tree, measured +0.02 ms against round 4.
- **32-bit indices only where needed** (`index32`), not a new format for every file: every other file and its loader
  path stay as they were. The alternative, the leaves as a separate family, would tie two files to one seed.
- **The uncapped GPU measure as the method** for any frame-cost claim, replacing the capped p50 in GT's records. The
  capped instrument's spread (±1 ms) exceeds the marks it was asked to judge.
- **The budget 20,000 for a great tree** (EA2c's was 15,000). Measured: +0.05 ms at 1080p against round 1.

## Environment art (EA2e)

The look of water, round 1 (docs/tasks/EA2e.md; docs/POOL_BASIN.md M6). Presentation only, never hashed, drawn where the
environment base is on (the art bench, or `?envart=1`) unless `envwater=0`, which draws today's water. The range and
every page without the base are unchanged (the sheet's mark 8: the range's frame is pixel-identical to `main`'s). The data
is `src/rules/envwater.ts` (`WATER_LOOK`); the sheet is docs/looksheet/2026-12-04-water, its marks written before its
frames, the concept's colours measured first.

- **Real water, stepped (D43).** The bench gains a 5 m cliff east of the pond with a head pool whose spill is a waterfall
  (5.25 m) into the pond, and a stream of two level pools on ledges north of it, stepping down 1.55 m and 0.7 m. Every pool
  is a liquid space that swims as the pond does; each surface is level with the rock it spills over. The pond's bed is a
  bowl on a terrain patch (0.2 m deep at the bank, 1.4 m in the middle), and two of the range's rocks stand in it (the
  generator makes a rock in a liquid space a stepping stone 5 cm proud). `scripts/worldcheck.ts artbench` passes it.
- **The water is read, not authored** (`src/render/world3d/water.ts`, pure, Node-tested):
  - *bodies*: one per liquid volume of `water` (other liquids draw as before), with an outline of any simple polygon,
    so the water step's natural volumes need no change here (D43: "keep the water representation modular and
    replaceable"; `tests/envwater.test.ts` runs a hexagon into an irregular pool);
  - *falls*: each body's edges sampled every 0.25 m and marched outward across a rim level with the water to where the
    ground drops, then to a lower body within `reach` (1.2 m) and at least `minDrop` (0.3 m) down. A run of samples that
    land in one body is one fall. The bench has three, found, not placed;
  - *the field*, per body on a 0.125 m grid, a half-float texture: the distance to the nearest shore (land outside the
    body, or a surface in it at or above the water: a bank, a stepping stone), exact on its grid (a squared distance
    transform); the depth to the highest solid surface beneath (no bed: twice `deepDepth`); the flow toward each lip and
    away from each landing, easing to nothing at the shore.
- **The surface** (`src/render/three/watermat.ts`, TSL on both backends): colour by depth, shallow to deep; the bed's flat
  stones through shallow water (a jittered cell pattern with a sine-free hash, lighter toward each stone's middle,
  darker seams); a ragged foam line at the shore and round anything standing out of it; three ripple rings moving out
  from it; streaks and white water as thin lines carried by the flow (a two-phase flow map over the noise tile, read in
  the flow's own frame, stretched along it); small sun glints on the key light only (so a canopy's shadow puts them
  out); the sky's horizon colour at a grazing view. 45 % of its colour is self-lit, the rest takes the world's light;
  the world's shadows fall on it.
- **The falls**: a sheet per fall over the rim's film and down a thrown curve (`throwSpeed`, a parabola), streaks falling
  at `fallSpeed`, white over the lip and at the foot, thinner at the run's ends. **The splash**: solid faceted puffs
  along the landing (an icosahedron split once, squashed and turned per puff), sized by the drop, swelling out of step
  (STYLE_NOTES §10). **The mist** (F152's first emitter): soft cards over a fall from 2 m up, turned to the camera,
  rising and fading over 4 s. The falls and the splash are 80 % self-lit: thin falling water glows in the concept.
- **The frame cost** (mark 9, WebGL 2, 1920 × 1080, S2's crowd, uncapped, interleaved, on `main` f53ad69 with EA2c's
  vegetation and GT's great tree): the bench's GPU p95 3.315 ms with the water at the crowd's orbit (budget 4.0); the
  water's own cost +0.06 ms at the median with the waterfall filling the view (+8 draw calls, +5,160 triangles), within
  noise at the orbit, where the water is mostly out of view.
- **One clock**: the sim's time (`ctx.time`), so capture mode draws the same frame for the same tick (mark 7).
- **The hook for water reactions (WR, D43 item 2).** The surface's whites are summed in one place, which takes an
  optional `SurfaceTerm` (the fragment's shore distance, depth, flow, speed, time and plan position in, a foam amount
  out). WR adds its splashes, wakes and ripples there, on every body, without rebuilding the surface. This round passes
  none.
- **Readability**: the camouflage lint passes for the range's targets, the featured heroes, Tynamo, Hariyama, Eternatus,
  Squirtle and Totodile against the deep and shallow water, the foam, the bed's light stone, the sheet and the splash,
  under the concept light and today's, in sun and in full shade (`tests/envwater.test.ts`).
- **Tools.** `npx tsx tools/watersheet.ts <build>/index.html <out> frames [--holdout] [--ref <main build>/index.html]`
  (the sheet and marks 1 to 5, 7, 8) and `… perf [rounds]` (mark 9: S2's crowd and orbit, and the camera held at
  `w-fall`, each with the look and with today's water, interleaved and uncapped).

**Decided without asking (D10):**
- **A field per body, not one per map.** Each body's texture covers its own outline and 0.25 m round it (the pond's is
  132 × 116 cells). A map-wide field would cost texels for the land between distant pools and could not hold stacked
  water. Alternative kept: an atlas, if a map has many small bodies.
- **Falls are found from the drops**, not authored, so any map's water and the water step's volumes get them. The two
  numbers (`minDrop` 0.3 m, `reach` 1.2 m) are data; the bench's three falls are pinned by `tests/envwater.test.ts`.
- **The look keys on the liquid id `water`.** Lava and other liquids keep today's material until their own look.
- **Water has its own lighting model** (the key light on n·l, the open sky's ambient cube, glints on the key light) over
  the world's shared uniforms, rather than exporting the world material's (EA2c's branch was editing the adjacent
  lines). The ambient cube is duplicated (twelve lines).
- **The deep colour is the concept's mid pool among the colours the lint passes.** The greener `#009196` flips the lint
  for Snorlax in full shade under today's light (53.5 %, the line 50 %); `#0a96a8` passes (28.2 %) and renders at L\* 61,
  a\* −21, b\* −23 (the concept's mid pool: 56.8, −25.2, −20.2).
- **The bench's new heights avoid the rung bands**: ledges at 2.0 m and 0.45 m and the cliff at 5 m (1.8 m and 0.9 m fall
  within 0.1 m of a size class's rung; 0.6 m between ledges is in the step's dead band). The cliff stops at z = 24 so
  EA2c's tree at (34, 26) keeps its clearance.

## Shadows (VS)

Task VS (docs/tasks/VS.md; D42 item 4, D44; the owner's answers of 2026-12-10 in the ROADMAP row). The sheet, its marks
and every cost file: docs/looksheet/2026-12-04-vegshadow. The data: `src/rules/shadows.ts`.

**The cause.** The vegetation draws one `InstancedMesh` per family, variant and colour slot (`src/render/three/envassets.ts`),
each under 1024 instances. three 0.187 keeps such a batch's matrices in a uniform buffer (they fit the 64 KB limit) and
compares the whole array, value by value, at every draw of the batch in every pass. Casting into the sun's shadow map
adds a second pass, so the cost looked like the shadows'. It was mostly CPU: the GPU timer queries of this tile-based
GPU showed a fraction of it (F304).

**The fix.** Each batch gets room for one matrix more than the renderer's uniform buffer holds (`attributeRoom`,
`src/render/world3d/envbatch.ts`; the limit from the backend at build time), and draws its own count. three then reads the
matrices as an instanced vertex attribute, uploaded once. The same matrices give the same pixels: at the sheet's seven
poses the frames equal the build before VS outside the map's name banner, and the motions' instability shares are
equal (the sheet's mark 1).
`vegmatrices=uniform` keeps the old path for comparisons. Other instanced batches are not covered (F303).

**The cost**, uncapped, 1920 × 1080, WebGL 2, interleaved rounds on a loaded machine (the sheet's README):

| | before VS (the setup) | VS |
|---|---|---|
| the frame interval, orbit, median | 7.0 ms (main) | 3.2 ms |
| the vegetation against none, GPU p50, orbit | +1.35 ms (`vegmatrices=uniform`; main +1.46) | +0.52 ms |
| the same, walk | +1.65 ms (`vegmatrices=uniform`) | +0.75 ms (F305) |
| the frame's GPU p95, worst run | 3.31 ms (`vegmatrices=uniform`) | 2.98 ms (orbit) |
| the frame's GPU maximum, worst run | 3.47 ms (`vegmatrices=uniform`) | 4.45 ms (a walk round of the cascades' file, load 4.4) |
| the 3D range, GPU p50 | — | +0.03 ms against main (the same) |

**The instruments**, kept: the class switches `nocast`, `norecv` (`low`, `tall`, `gt`, `world`, `cards`); the shadow
pass's renders, draw calls and triangles in the report; the GPU p99 and maximum and the frame's maximum; `tools/s2perf.mjs`
`walk=bench` (the representative run) with the load average; `tools/vsperf.mjs`; `tools/vssheet.ts`; `shadowtype`,
`shadowsize`; `passes=1` (per-pass WebGPU times). Read the frame interval and `cpuRenderMs` beside the GPU time (F304).

**The cascades** (D44), evaluated against the fixed baseline with three's `CSMShadowNode`, `shadowmode=csm`: two, three and
four cascades cost +0.34 to +0.56, +0.44 to +0.46 and +0.65 to +0.81 ms of GPU p50; three and four take the frame's p95
over 4.0 ms on the walk (4.11, 4.67), and four on the orbit too (4.29). None flickers more than the box (instability within 0.4 points of it). What they
change: the Pokémon's own shadow near the camera is crisper, far shadows a little softer (2 to 6 % of the pixels). The
owner kept the box (2026-12-10: "Keep today's shadow"). The cascades stay a dev switch, two by default, for the first map
larger than the box: the oval's reach follows the shadow's reach (`shadowReachOf`: the box's extent less 2 m about the
player; the cascades' depth less 2 m about the eye).

**Tried and removed** (no gain, the attribution files): batches in cells culled to each view's frustum (−0.05 ms, inside
the noise); the batches' draw order (nothing). **Not built** (the owner, 2026-12-10): shadow-only caster proxies per
family; the class switches put their ceiling at about 0.17 ms.

## A screen that stands still (QM8)

Task QM8 (docs/tasks/QM8.md; docs/LOAD_AUDIT.md findings 13 and 14). The page's loop runs at the display's rate on every
screen: the gamepad is polled, the music fades and the banner counts down on it. Drawing the scene is what costs.
`src/render/stillgate.ts` decides for each frame of a run (`src/main.ts` `frame`):

| Frame | When | What it does |
|---|---|---|
| live | play; the first 3 s after a run ends (`END_SETTLE`); a pause with the testing panel or the camera lab open | draws, and time passes |
| still | a pause's first frame, and each frame the picture owes | draws the same moment again: no time passes |
| skip | every other frame of a pause or an ended run | draws nothing; the canvas keeps its picture |

- **What owes a frame** (`StillGate.owe`): a resize, a setting, the signals' look, art that arrived, the balance rules,
  the tab shown again, and any key, click or control of a menu (a pad's press is a click). From the console:
  `pokewatch.redraw()`. New code that changes a standing picture from anywhere else must call `still.owe()`.
- **A still frame passes no time.** The camera, the effects, the rings, the damage numbers and the creatures' idle
  movement stand in a pause and go on after it. `tests/stillgate.test.ts` plays two runs, one with pauses, and compares
  them frame by frame.
- **A frame without sim time makes no particle.** Particles age on the sim's clock, so in a pause they would pile up.
  `PixelLayer.held` refuses every one that a frame makes. A tick's own effects are always made. In play the sources run on
  the frame's own time. `tests/particleclock.test.ts` runs each source alone: add a new source to its list.
- **The time away is no frame's time.** `ThreeView.gap()` tells the scene that frames were held back, so neither the
  statistics nor dynamic resolution takes the interval. The tab shown again restarts the page's own frame clock. The first
  4 frames of play after a standing screen pass at most 33 ms each (`RESUME_FRAMES`, `RESUME_STEP`), so a slow first draw
  is not a jump.
- **The title** and its menus draw at most 60 frames a second (`TITLE_FPS`), 30 without the window's focus
  (`UNFOCUSED_TITLE_FPS`), on a faster display
  too; the turn is as fast (`TitlePacer`). A frame up to 1 ms early counts as on time, so a few rates draw a little more
  (62.5 at 125 Hz). A resize is drawn on the next
  frame. Play has no limit. In play a lost focus with the mouse is a pause (`Input.onLockLost`).
- The banner and the balance rules' "why" text (`?balance=why`) are updated on every frame of the loop, drawn or not.
- The HUD's looping CSS animations stand with the screen (`#ui.stands`, `src/ui/style.css`): one that runs makes the
  browser composite the page at the display's rate.

**The shadow map is not kept between live frames.** three can keep it (`shadow.autoUpdate`), but nothing would be saved:
what it reads changed on every one of 899 frames of play and on every one of 899 standing still (the range's targets
walk). A prop also leaves the shadow map where it fades near the lens (read in code: its material's discard runs in the
shadow pass), so the map depends on the lens, which turns on the title. A still or skipped frame needs no such rule.

**The check:** `node tools/stillcheck.mjs <build dir>` (gate `still-3d`) plays it in headless Chrome.

## The clean picture (TW2)

Task TW2 (docs/tasks/TW2.md; D53 item 2 as corrected by D54; the owner's answers: docs/playtests/2026-12-17-test-ground.md
"The owner's answers for TW2"). The owner (2026-12-17): "I want the environment to look clean and smooth without this
visible dot pattern." The data: `src/rules/picture.ts`. Drawing only: nothing here reaches the sim, collision, the aim or
attack obstruction (`tests/picture.test.ts` checks that no sim, world, physics or navigation file reads it).

**The testing values reach the scene through its host** (`ThreeHost.picture`): the side file bundles its own copy of
`src/rules/picture.ts`, so it reads the page's object, the one the testing panel edits.

**Full resolution.** The scene draws at the device's pixel ratio times the render scale (`pixelRatioOf`; it drew at 1
before, half resolution on a Retina display). The page UI, the HUD and the reticle are page elements, apart from the
scene's canvas, so they stay sharp at every scale. A scale under 100 % is filtered up to the screen (`canvas#scene3d`:
the page's `image-rendering: pixelated` rule for canvases would have drawn it in pixel steps). Every size the passes give
in pixels is in CSS pixels times the pixel ratio (`PixelScale`): the ink pass's neighbours, the silhouette's keyline,
and the signals' keyline and stroke minimums (`keyPx`, `strokePx`). The ink lines and the crease light are unchanged
(D54 item 1); they are sharper.

**Settings → Display** (saved with the settings, applied live: `ThreeView.display`):
- **Render scale:** 50 %, 67 %, 75 %, 85 %, 100 % (`RENDER_SCALES`; 100 % is native).
- **Anti-aliasing:** Automatic (the default), Off, FXAA, SMAA (three's `FXAANode`, `SMAANode`, over the graded frame
  and the own silhouette, before the signals are laid over it: a signal smooths its own edges and keeps its colours
  exactly, Q23 point 6), MSAA (the scene pass with 4 samples). Automatic draws MSAA on WebGPU and FXAA on WebGL 2:
  the best smoothing that holds the budget on each ("Budgets", the TW2 rows). Changing it builds the pipeline again (a
  short stall in the menu).
- **Dynamic resolution:** Off (the default), or hold 60 or 120 frames a second (`render/dynres.ts`). The signal is the
  frame interval, the one both backends give at no cost (GPU timestamps run only with `?perf=1`, and miss a CPU-bound
  frame, F304). It tells a miss reliably and cannot tell the room left under the target (vsync holds the interval at the
  refresh), so the controller cuts the scale on a window of 30 frames whose 75th percentile runs 15 % over the budget (by
  the square root of the miss, at most a fifth), and probes back up by 0.05 while every frame of the window is within
  5 % of it, with `PICTURE.dynamic.hold` seconds between changes; a probe that misses within two holds doubles the wait
  before the next probe (up to 8×). Floor: `PICTURE.dynamic.floor`.
- **Show FPS:** On (the default) or Off (task FPS; owner, 2026-12-20: "keep on by default"; "FPS only", "Top-right
  corner"). A small counter in the top-right corner, under the map name plaque, shows the frames drawn per second as a
  whole number (`60 fps`): the intervals between the page's animation frames, averaged over 0.5 s windows
  (`ui/fpscounter.ts`; an interval over 1 s is a paused page and is dropped). It shows during a run only: never on the
  title, over a menu, or in capture mode. It is a page element, not part of the 3D scene. The `?perf=1` graph is
  separate.

**Props between the camera and the Pokémon** (D54 item 4; `worldmat.ts LensDissolve`). I2b's rules of where a prop gives
way stay (the 1.1 m line, the near-lens zone; which geometry gives way is "The fade between the lens and the Pokémon" below). In place of the 50 % screen door and
the ordered dissolve, smooth partial transparency: inside the line a prop keeps `minOpacity`, near the lens
`nearOpacity` (the near-lens zone reaches out to where the Pokémon stands, so at today's close camera it covers most of
what stands between them), across a soft band of `edge` metres at the rules' edges. The line follows the lens and the
Pokémon at `fadeSpeed` a second (a jump over 4 m is taken at once), so a prop coming into the way fades out over about
1 / `fadeSpeed` seconds and fades back the same way. Each prop mesh is drawn twice: its own material draws what is
solid, with depth, and discards what fades; a twin on the same geometry (the `fade` part) draws only what fades,
blended, with no depth, and leaves the normal target as it is (its normal output has alpha 0 under its own blending). So
what is behind a fading prop shows through it, the ink pass outlines that and not the prop, and the own silhouette
never draws over it. The scene shows a twin only while its mesh's bounds reach the near-lens zone or the line
(`showTwins`); the range's dressing is merged into map-wide meshes, so its twins are always shown (their fragments are
discarded at once where nothing fades; the cost is in "Budgets").

**Pokémon that fade** (spawning, fainting, the eye policy, the own card at the lens and at the crosshair's keep-out:
F310's dither): a card whose dissolve is over 0 is drawn by its batch's twin (`CardBatch.fadeMesh`,
`litCreatureMaterial(…, 'fade')`), blended by its share, with no depth; the twin is shown only on a frame where one of
its cards fades. Fading cards still cast their shadow as before (the shadow mask reads no fade).

**The sky and the vignette:** smooth, with the same colours, curve and strength (the six dithered bands and the four
dithered levels went; F113's subject). No banding was visible in the frames.

**Particles and ground overlays:** a joined ground overlay's rim fades over 0.5 to 0.72 of its reach (no stipple); a
pixel sprite's fade is its alpha (no stippled fade-out).

**The own silhouette** (D54 item 6; "Signals (I2c)"): a smooth fill of the own colour (or the testing colour) at the
testing opacity, its edge smoothed over the 3 × 3 pixels around each pixel, and a soft dark keyline two CSS pixels wide
(the keyline stays until TW7). The registry's pattern is `fill`. The 4 × 4 block test of F125 went with the screen door:
a fading prop writes no depth where it fades. When it shows and whether it is needed are TW3's.

**Projectiles (D54 item 5).** Investigated first, per kind. Every projectile and trail particle was a 16 × 16 picture
painted in code with a one-texel dark border, drawn as a crisp card. Kept: the cards and their instance list, the
sizes, the trails and the timing; changed: the pictures. `render/fxsmooth.ts` redraws each kind with Canvas 2D paths at
64 × 64 (the same 1 m quad): the same shapes, positions and colour ramps, shaded by smooth gradients from the same
top-left light, with no border; the energy kinds (fire, lightning, psychic, ghost) take a soft glow of their own colour.
The atlas is filtered, mipmapped and uploaded premultiplied; the smooth sprites blend over the scene and write no depth
(`fxMaterial(…, 'smooth')`). Shader-drawn shapes and small meshes were weighed and not needed: every kind is an orb, a
burst, a ribbon or a flat shape, which a filtered picture draws as well at this size, at no new cost; a kind that
needs motion of its own (a crackling bolt) is a later choice. Brawl's projectile drew the hit impact's burst; it has
its own kind (`blow`) so the hit impacts (`impact`, `impactBig`: TW6's) keep their pictures. The bodies (boulders,
rocks, rubble and the range's cobbles: `rockChunk` at 1.4×) keep the pixel atlas: they are TW8's flat rocks (F321).

**The sweep** (every screen-space pattern left): the Pokémon's cast-shadow mask (`billboard.ts maskShadowNode`), an
ordered dither in the shadow map's pixels that does nothing at the shipped cast strength 1 (every `ACTOR_LIGHT`
preset): left as it is. The signal patterns (`signals.ts`: dots, stripes, chevrons, dashes and the checker on marks;
I2c's signal language) are in a mark's own space, not the screen's, and are TW7's. The water's streaks and rings
(`watermat.ts`) and the world's noise are in world space. Nothing else.

## The fade between the lens and the Pokémon

What fades between the lens and the own Pokémon follows what the geometry does in play, not its material (D61 item 2; built
by TW3, the only rule since TW3-P).

- **The class of each drawn vertex** (`src/render/world3d/tactical.ts` `ObstructionIndex`): the collider of its own role
  that holds it (within 5 cm) gives it `obstructionOf(blocksShots, blocksSight)` (`src/rules/camera.ts`): retract (stops
  shots), conceal (stops sight only), clear (stops neither); a role with an open triangle collider (terrain) is retract;
  a role drawn only (a cut trunk's top) takes the collider it is part of; a face with no collider (dressing, a part the
  small-part rule dropped) is conceal inside a concealment volume, else clear. It is written once per mesh as the attribute
  `aTac` when the world is built, so the materials compile with the rest (F329).
- **An object that moves or changes** is classed by its colliders as they are now (`ObstructionIndex.sync`, at each new
  revision; F332).
- **The fade** (`worldmat.ts` `TacFade`): clear fades by "The clean picture (TW2)"'s rule and values. Retract never fades: the
  camera moves instead. Conceal fades by the same rule times the row "Leaves and grass fade (1) / never (0)", where its role is one
  that may fade (`src/rules/lenspasses.ts`, dressing). On the range the cover rungs and the trunks stop shots, so they never fade; the
  railings by the lethal edge (role `trim`) fade where they stand in the way; the tall grass is concealment and fades. A
  mesh whose vertices are all retract has no fading twin. The art bench's placed art (`?envart=1`) has no collider record and
  fades by its role.
- **The check** (`node tools/vischeck.mjs <build>/index.html <out> check`, gate `vis-3d`): with Snorlax behind the cover rungs, no pixel
  shows with the see-through on that it hides with the see-through off. The tall grass near the lens does show what
  stands in it: the tool prints it and does not judge it (F328).
- **Drawn at the frame's moment** (the row "Draw at the frame's moment"): the renderer draws the own Pokémon (its picture,
  shadow, ring and signals) and the camera at the latest sim tick carried forward by its velocity, instead of between the last two
  ticks. A fall carried forward never goes under the ground. Every other body stays interpolated (F333).
- **The own silhouette** (D61 item 3) is drawn where the world hides the own card. Its strength eases in and out
  (`Rig3D.silhouette`): on once more than the row's threshold of the body's sample points stay hidden after the camera has
  moved, off once no more than the threshold less the margin is. Its fill and its dark edge take the same strength (F335).

## Dev parameters

`tiles=1`, `render=three`, `physics=rapier`, `nav=navmesh` and the tile-only parameters (`loc`, `map`, `world`,
`stage`, `stageTime`, `tp`) print a warning and change nothing (X1b-1; the tile page went at X1b-2).
On the page: `backend=webgpu|webgl|auto` (WebGL forces the WebGL 2 backend; it overrides the
saved graphics choice), `profile=lowpoly`, `tod=<hour>`,
`shadow=0`, `perf=1` (the overlay and GPU timestamps), `lamps=0` (no lamp channel). `camlab`: the camera lab
("Camera lab" above). The dev experiment layer (Q18.4a):
`ink=<w>`, `inkshare=<every role's share>`, `edge=<l>`, `bloom=<s>`, `bloomres=<fraction>`, `facet=<t>`, `vgrad=<v>`,
`strata=<s>`, `bands=<n>`, `soft=<band edge softness, default 0.15>`, `key=<key share at the fixed hour>`,
`amb=<ambient share at the fixed hour, apart from the key; absent: 1 − key>`,
`grade=<lift>,<gamma>,<gain>,<saturation>`. Checks and benches: `signalcheck=1`, `bench3=backdrop:<n>,cards:<n>,strokes:<n>`.
Signals (I2c): `sigkey=<keyline share>`, `sigunder=<underlay opacity>`, `sigpat=<a pattern>` (the hostile telegraph's
area), `team=<preset>`, `sigkinds=1` (one mark of every scene kind, no pulse), `sigbg=rrggbb` (a flat ground behind
the signals), `sigwall=wall|prop` (a slab between the lens and the Pokémon; it has
no collider, so the outline is drawn at full strength with it).
The clean picture (TW2): `aa=off|fxaa|smaa|msaa` and `rscale=<a render scale step>` win over the saved Display choice
(for measuring); `window.pokewatch.picture` holds the testing values live (`src/rules/picture.ts PICTURE`), and the
report's `display` field gives the pixel ratio, the scale as drawn, the anti-aliasing and the see-through twins shown.
With `?mesh=range` (G1b): `chamfer=<m>`, `irr=<0..1>`, `strokes=<per m²>` (the shape block, through the dev layer).
With `?mesh=range` (G1c): `art=<binding>`, `shapes=<block|concept>`, `look=concept` (a preset), `wopacity=<0..1>` (the
liquids' opacity), `worn=0` (no worn ground), `canopyshadow=0` ("The range's concept look" above).
Pokémon in the world's light (EA2a; `shade` is the default since EA2a-P): `actorlight=cast|shade|world` (dev comparisons),
and `alshade`, `alambient`, `alcontact`, `alcast`, `alsoft`, `alcsize`, `alblob=keep|outside`, which move one value of
the picked preset or of the default ("Pokémon in the world's light" above).
The environment base (EA2b): `envart=0|1` (on by default on `?mesh=artbench`), `envao`, `envaodirect`, `envreach`, `envlit`,
`envvar`, `envhue`, `envblend`, `envedge`, `envfog`, `envhour` ("Environment art (EA2b)" above). Round 2 (EA2b-R): `envround=1|2`, `envlight=today|concept`, `envfield`, `envpath`, `envwidth`, `envpathedge`, `envgrass`, `envcontact`, `envwallmoss`, `envdamp`, `envbank`, `envsunh`, `envsunturn`, `envsunk`, `envamb`, `envsun=rrggbb`, `envshade=rrggbb`, `envcard=neutral|world` ("Environment art (EA2b-R)" above). EA2c: `envplants=0` (no vegetation), `envcardk=<0..1>` (the cards' colour influence), `envcardsun=<gain>` ("Environment art (EA2c)" above). EA2e: `envwater=0` (today's water), and multiples of one term: `envwfoam`, `envwring`, `envwbed`, `envwstreak` (streaks and white water), `envwglint`, `envwsplash` (the puffs' size), `envwmist` (the mist's count) ("Environment art (EA2e)" above).
Pokémon in the air (task JL): on by default; `airfeet=0` draws today's anchoring, `airfeet=1` forces the rule on ("Pokémon in the air (task JL)" above).
The sun's shadows (task VS; `src/rules/shadows.ts`; "Shadows (VS)" below): `nocast=<class,…>` and `norecv=<class,…>` (the
classes `low`, `tall`, `gt`, `world`, `cards` stop casting into, or reading, the sun's shadow map), `vegmatrices=uniform`
(the vegetation's batches keep their matrices in a uniform buffer: the draw before VS), `shadowtype=pcf|basic`, `shadowsize=<texels>`, and the cascades, off by default: `shadowmode=box|csm`, `cascades=<1..4>`,
`shadowfar=<m>`, `csmsplit=practical|uniform|logarithmic`, `csmfade=0|1`. `passes=1` reports per-pass GPU times on the
WebGPU backend.
The game's camera: `cam=<path>:<value>,…` changes its values (docs/CAMERA.md "Changing it");
`window.pokewatch.renderer.rig.x` holds them live (`src/rules/camera.ts CAMERA`). `camx` and `campreset` are retired: they
print a warning and change nothing.
`window.pokewatchThree` has `report()` (its `mesh` field: the map's source, the builders' triangles, the layers), `collect(seconds)`, `lighting()`, `setHour(h)` and `probe()`.

## Measuring

- `node tools/s2perf.mjs <build>/index.html '<query>' [seconds] [warm] [--shot out.png]`: one headed real-GPU run of
  the game page with S2's 240-actor crowd frozen on its ring and the camera orbiting (`live=1` lets it walk), printing
  the scene's report.
- `node tools/s2matrix.mjs <build>/index.html <out.jsonl> [groups]`: the matrix (both backends per line).
- `node tools/three-signal.mjs <build>/index.html [--query …]`: the signal check (I2a's cards and, since I2c, every
  scene kind).
- `npx tsx scripts/signallint.ts`: the signal lint (I2c); `npx tsx tools/signalsheet.ts`: the signal sheet's frames,
  contact sheets and marks.
- `npx tsx scripts/toplint.ts`: the top/side tone lint (Q23.3) over the look sheet's variants.
- `npx tsx tools/looksheet.ts <build>/index.html <out>`: the look sheet's frames and marks (docs/looksheet).
- `npx tsx scripts/trunktops.ts [seeds]`: the trunk tops a body can stand on, per map (docs/looksheet "Trunk").
- `node tools/three-actors.mjs <build>/index.html <out> [--backend webgpu|webgl] [--query 'k=v'] [filter]`: I2b's
  seeded scenes (idle, a fight, a crowd, looking down and up, Tynamo, Hariyama, a turn), each a capture with the scene's
  counts and the rig's numbers.
- `npx tsx scripts/rigstats.ts [filter] [--species id] [--approach habitat:seed] [--gate]`: the 3D rig's pull-in,
  fade and lens clearance on the replay tracks, or on the walk to a habitat's Hold point.
- `npx tsx scripts/camlab.ts [--species a,b|ladder] [--physics rapier] [--gate]`: the rig through one scripted
  exercise beside the range's terrace wall (clipping, shifts, pull-in, fade).
- `tools/s2perf.mjs` also prints the information gate's time per frame (`gateMs`).
- `node tools/range3d.mjs <build>/index.html <out> <probe|stations|shape>`: the 3D range (G1b): a probe, the station set
  and the shape sheet's frames.
- `npx tsx scripts/rangelint.ts [lint] [--shape c,i,s]`: the 3D range's readability lints; `npx tsx scripts/toplint.ts
  --range`: mark 1 on the range; `npx tsx scripts/rangebuild.ts`: the range's builders, triangles and load cost in
  Node; `npx tsx scripts/skinreport.ts`: the skin list's coverage.
- `node tools/range3d.mjs <build>/index.html <out> concept`: the concept sheet's frames (G1c); `… pose --at x,z --look
  x,z [--species id] [--query …]`: one frame from anywhere. `node tools/conceptsheet.mjs <sheet dir>`: its contact
  sheets. `npx tsx scripts/rangelint.ts --variant <id>`, `npx tsx scripts/toplint.ts --range --variant <id>`, `npx tsx
  scripts/rangebuild.ts --shapes concept`: the lints and the build on a variant.
- `node tools/smoothstart.mjs <build>/index.html [--runs=6] [--backend=auto|webgl] [--cold]` (task SM-D): a match's start
  as a player starts one, from the title through the hero pick and Start into 12 s of play, the hero playing itself;
  frames over 25 ms in the first 2 s and after, Start to the first gameplay frame, the pipelines made after the first
  frame. `--cold` makes each run a first visit (it moves the test browser's macOS Metal shader cache aside and puts it
  back): without it the cache earlier runs warmed hides the compile stalls ("Preparing the pipelines"). That cache is
  shared by every Playwright Chrome on the machine: never run `--cold` while another session runs a browser tool or
  gate (it would make that run cold and throw away what it compiles).
  `node tools/smooth.mjs` is the SM spike's steady-play timing (docs/spikes/SM-smoothness.md).
- `node tools/s2perf.mjs … 'walk=bench'` (task VS): the representative gameplay run, a scripted walk on the art bench
  through the trees, the meadow and the great tree's side, with the live crowd; the line carries the load average.
  `node tools/vsperf.mjs <rounds> orbit|walk <name>=<build>/index.html[?query] … [--map id]`: interleaved rounds of it,
  uncapped, 1080p, WebGL 2, one JSON line a run (the GPU percentiles, the frame interval, the shadow pass). Read them
  with `python3 docs/looksheet/2026-12-03-great-tree/perf/perfstats.py <file> --drop 1`. Read the frame interval beside
  the GPU time: on this machine's tile-based GPU the timer queries miss CPU-bound work ("Shadows (VS)").
- `npx tsx tools/vssheet.ts <out> <name>=<build>/index.html[?query] … [--ui-off]` (task VS): the shadow sheet's fixed
  poses and camera motions on the art bench, each setup against the first (`changed`, `unstable`). `--ui-off` captures
  the 3D canvas alone: the page's panels run on the wall clock and differ between runs of one build.
- Build privately for any of them: `node scripts/build.mjs --out <dir>`.

## Look values

**Owner decisions (2026-11-27)**, in the review of I2a:

- **Bloom:** off at the cutover (Q23.5: glow never depends on it; over budget, F108). It stays a dev profile option
  at quarter resolution (`?bloom=`, `bloom.resolution` 0.25).
- **Fixed hours:** accepted: 10:00 for day maps, 22:00 for Duskwood Hollow, 10:00 for caves. 10:00 also stays clear of
  the low-sun stripes (F110). The key-to-ambient splits (0.65 day, 0.45 night, 0.4 caves) and the enclosed set's share
  of the open set (0.45) stay provisional.
- **Derived keyframes** (night, dawn, dusk): accepted as provisional until TD.
- **Liquids:** opacity 0.78 and flow 0 until G1b.
- **Lamps on the tile maps:** intensity 1.2 and reach 1.5 × the pool radius, accepted; they go at X1b, so no tuning.
- **Resolution:** *superseded by TW2 (D54 item 3): the scene draws at the device's pixel ratio times the player's
  render scale ("The clean picture (TW2)"); the budget's basis stays 1080p at pixel ratio 1.* Was: the scene draws at
  the window's size with a pixel ratio of 1, the basis the budget was measured on.
  The pixel-step upscale belongs to the sprite and tile look. Measured at native 2560 × 1440 (2026-11-27, same
  scene and method as "Budgets"): the range 1.22 / 1.34 ms (WebGL 2) and 1.39 / 1.64 (WebGPU), River Gorge 1.26 / 1.42
  and 1.35 / 1.65, all inside 4.0. The live crowd on the player is 1.92 / 2.59 on WebGL 2, the budget's baseline, but
  2.17 / **4.90** p95 on WebGPU: the one figure over 4.0 ms (240 actors' sprite overdraw filling the lower screen).
- **Merged as provisional:** the neutral values below ship flag-off with I2a.

**Owner decisions (2026-11-27, after the look sheet's round-2 sweep):**

- **The fixed hour moves to 11:00** (the sun 75° up), for day maps and caves; Duskwood Hollow keeps 22:00. With the
  key share 0.65 it lets tops read apart from sides (Q23.3) for every written role, the dark ones included, without
  crushing the ambient (docs/looksheet "Round 2"). It supersedes 10:00 above.
- **Facet tone locked to orientation:** +0.06 on tops (a normal within 60° of up), −0.06 on every other face
  (`paint.facetMode: 'oriented'`, built in the shader and the lint). The per-plane hash stays as `facetMode: 'plane'`.
- **`scripts/toplint.ts` is the gate** for mark 1 (`tests/looksheet.test.ts`, on the tuning maps' bindings).
- **Caves at 11:00 confirmed.**
- **The pick (look sheet p1i1):** the moderate paint set on the locked facet tone (vertical gradient 0.25, edge light
  0.12, strata 0.08 on steep faces) and thin dark ink (weight 1, every role's share 0.35, colour sRGB 0.08, 0.07,
  0.10). The ramp (continuous), the normal mode (flat) and the shadow tint (white) stay provisional; bands return later
  as a feel question.

**Owner decisions (2026-11-27, after the hold-outs):**

- **Night maps move to 23:00** (from 22:00), so the moon stands where the sun does at 11:00 (75° up). On the dusk
  lagoon mark 1 goes from 5.1 to 7.8 (trunk).
- **Caves and night are fixed by a sweep** the owner picks from (docs/looksheet "The cave and night sweep"): key share
  0.50 / 0.55 / 0.65, then facet tone ±0.10 against ±0.06 at the best uncrushed share, and on Chargestone a random
  side tone (`paint.facetJitter`, 0.03) on top of the locked facet tone. Mark 1 keeps its line (ΔL\* ≥ 12); confirmed on
  Chargestone Cave and the dusk lagoon only. No variant is applied until the owner picks. The cave (0.4) and night
  (0.45) splits stay as they are until then.
- **F113 parked:** the dithers and the vignette stay. *Closed by TW2 (D53 item 2): the sky and the vignette are smooth.*

**Owner decisions (2026-11-27, after the cave and night sweep):**

- **Night: key share 0.55 and facet tone ±0.10, applied** (`KEY_SHARE.night`; the dusk lagoon's mark 1 10.6 on
  trunk, every other role 13.1 or more, shadowed tops 21.7). Provisional until the owner confirms it by eye from the
  frames (docs/looksheet "After the cave and night sweep").
- **Facet tone ±0.10 for dim scenes only**, caves and night (`STYLE_PROFILES.lowpoly.paintByLight`, over `paint` by
  the binding's light class); day maps keep ±0.06. The range and River Gorge do not move (the lint's day output is
  byte-identical).
- **Trunk:** before any change to its colour, count the trunk tops a body can stand on. Counted: stumps and logs
  (low props) are standable on 8 of the 14 maps, none on the training range; wall-prop trunks (trees, fences, signs,
  cabins) are not standable today; the 3D range is not built. Trunk stays in mark 1 and its colour is unchanged until
  the owner answers.
- **Chargestone: a stronger key light with the ambient held**, never taken from it: ambient at the lowest share that
  keeps shadowed tops at L\* ≥ 20 (0.45), the key raised from 0.55 by 0.10 a step until every role reaches 12 or a top
  clips, at facet ±0.10, framed on the two hold-out poses (the `amb` dev parameter, `LookLayer.ambientShare`). No cave
  variant is applied: the cave split stays 0.40 / 0.60.
- **The side jitter is dropped** (`paint.facetJitter` removed). Cave colours are not changed.

**Owner decisions (2026-11-27, after the key sweep and the trunk count):**

- **Night confirmed** as applied: key share 0.55, facet tone ±0.10 (no Duskwood Hollow frame needed). No longer
  provisional.
- **Caves: key 0.85 over ambient 0.45** (an open top at 1.30; shadowed tops 20.1 and cliff 12.4 on Chargestone,
  margins accepted). **Not applied yet:** `tests/timeofday.test.ts` holds every binding's open top at luminance 1 ± 0.03
  ("lit to its base colour"), which the split breaks by design, so it waits on the owner's ruling on that test. The
  mechanism is in (`AMBIENT_SHARE`, `LookLayer.ambientShare`). Under the split wooden floor tops clip on the `moon`
  binding (1.19: Mt. Moon, Shoal Grotto).
- **Endgrain:** stump and log tops take their own role, `endgrain`, a pale cut-wood colour, assigned on the render side
  only (`withEndgrain`, src/render/world3d/mesh.ts; `RENDER_ROLES`, src/rules/styles/bindings.ts): the up-facing faces
  on a raised trunk box. Their sides and every other trunk face stay `trunk`. Proposed colour `#d8c09a` on every
  binding, for the owner's check by eye (docs/looksheet "Endgrain"). **G1a's 3D stumps and logs must carry this role**
  (as a model role: adding it to `MATERIAL_ROLES` bumps `MODEL_VERSION`, Q16.9).
- **Mark 1 reads endgrain in place of trunk** (`MARK1_ROLES`): an endgrain top against the trunk sides it sits on
  (52.2 day, 58.3 night, 49.9 cave as shipped, 59.5 under the owner's cave split). Trunk's own tops (trees, fences,
  signs, cabins: none standable today) are out of mark 1.
- **Hold-outs gated:** `tests/looksheet.test.ts` gates mark 1 and the crushing line on the dusk lagoon; Chargestone
  Cave joins with the cave split.
- **F113 stays parked.**

**Owner rulings (2026-11-27, closing the look sheet):**

- **The cave split is Chargestone's binding's alone** (key 0.85 over ambient 0.45, `BINDING_SPLIT`); every other cave
  binding, `moon` included, keeps 0.40. "Time of day" states the exception; `tests/timeofday.test.ts` expects 1.30 on
  `chargestone`, 1.0 elsewhere. Shoal Grotto's `glimmer` variant (the `chargestone` binding) takes it too.
- **Gated:** `tests/looksheet.test.ts` gates mark 1 and the crushing line on Chargestone Cave and the dusk lagoon.
- **Recorded, not tuned:** the `moon` binding (Mt. Moon, Shoal Grotto) at 0.40 fails mark 1 (9.3, ground; shadowed
  tops 31.1); Cinder Crater (`volcano`) fails mark 1 (9.9, cliff) and crushes (15.6): ROADMAP F114, fixed before any
  `volcano` map ships in 3D.
- **Endgrain catches only stumps and logs** on every current map (docs/looksheet "Rulings and closing checks").

**Chosen from a look sheet** (ROADMAP F111; the owner picks from frames, never Claude): the paint terms and ink were
picked on 2026-11-27 (below). Still open: the ramp (bands return later as a feel question), the normal mode per role
(flat today) and the shadow tint per role (white today).

**Provisional since G1b (2026-12-01), for the owner's check by eye** (docs/looksheet/2026-12-01-shape and -stations):

- The shape block: chamfer 0.05 m, irregularity 0.5, minimum thickness 0.1 m, no strokes (the sheet's b-neutral). The
  owner picks from the shape sheet.
- The render-side roles' colours on every binding: `blossom` #f0d070, `plate` #7d8590 (a cool slate: it reads apart
  from the ground, the paths and the muted soil), `glyph` #34323a; `grass` takes the binding's foliage.
- A waiting station's muted surfaces: 40 % desaturated, lifted 0.06 (a stronger mute merged soil and ground into one
  grey, so the affordance groups stopped reading apart).
- The halo emitter's lamp: sRGB (1, 0.82, 0.55), intensity 1.2 (no map writes a halo yet).
- The pond: opacity 0.78 and flow 0, unchanged (the frames show it).

**Provisional since G1c (2026-12-02), for the owner's pick from the concept sheet**
(docs/looksheet/2026-12-02-concept; none of these is drawn without a dev parameter):

- Every colour of the `basin` binding, its sky and haze, its shadow tints, its leaning side fill ([0.24, 0.1]), its
  shallow-water colour and its top treatments (moss on stone, worn ground).
- On `basin`: soft soil is the art's middle dirt tone, `#dc9462` (a darker soil failed mark 1 against the stone beside
  it; F151 stays the owner's at burrowing), and the station plate is a pale blue-grey, `#bccbe0` (G1b's slate sits
  inside the mauve stone's side tones).
- The `concept` language's numbers (src/rules/styles/concept.ts): the rocks' cuts, the ledges' blocks and lips, the
  canopy's size (4.4 m by 2.5 m; G1b's is 2.6 by 2.2), the wear field, the plant density, the backdrop.
- The sheet's named variables are shown and not applied: no ink, the water at opacity 0.62, no worn ground, key share
  0.72, no canopy shadow.

## Decided without asking (D10)

G1b's choices are in docs/tasks/G1b.md "Decided without asking". G1c's are in docs/tasks/G1c.md "Decided without
asking".


Each is undoable without moving a recorded decision or a shipped baseline, covered by a test or gate, and measurable.

1. **The page renderer keeps the lens under the flag** (`Renderer.present`, `cam3`) instead of a second camera rig:
   alternatives were porting the rig into the side file (I2b's work) or drawing both canvases. Gate: `npm test`,
   `checksum all` as recorded, the draw path unchanged with the flag off.
2. **The side file is a classic script that registers on the window**, not an ES module: module scripts do not load
   from `file://`, which the tools use. Gate: the build's `assertNoThree`, the captures.
3. **Normals by corner-angle weighting**, not area weighting: area weighting tilted a ridge's normal by how its quads
   were split (0.059 off vertical). Gate: `tests/world3d.test.ts`.
4. **Sky visibility from a 0.5 m top field** (8 azimuths to 15 m, a quarter under anything overhead) rather than ray
   casts against the triangles: 20–60 ms at load in the browser against seconds. Gate: `tests/world3d.test.ts`.
5. **Lamp confinement by the top-field line test** on the adapter maps (they have no spaces or portals), skipping
   1.5 m around the emitter (its own prop). Gate: `tests/world3d.test.ts`.
6. **`DoubleSide` world materials** (F104) and a shadow normal bias of 0.08 m (S2's 0.03 left acne; back-face casting
   lost real shadows): the captures, F110.
7. **The budget rule**: 4.0 ms GPU p95 on the reference's WebGL 2 backend at 1080p, S2's shares scaled to it, and the
   three new rows from the measured slopes ("Budgets"). Gate: `tools/s2matrix.mjs`; `tests/styles.test.ts` pins the
   shares and bloom's default.
8. **The PassNode frame advance** (F103): one `nodeFrame.update()` per drawn frame, so capture mode draws what it steps.
   Gate: the captures, `tools/three-signal.mjs`.
9. **Transcriptions I chose the source for**: role colours from ART_DIRECTION first, then BIOME_ART, then the default
   palettes; prop roles from the tile-art ramps' second shade; today's dithered sky bands and vignette kept. Gate:
   `tests/styles.test.ts`. (Every new look value is in "Look values", not here.)
10. **`scripts/dev.mjs` gained `navWasm`** (F109) beside the side file, since the dev server could not bundle without it.
11. **Ink and edge light take the fog, from the scene camera** (F112): the ink colour is fogged with the scene's curve
    and colour; the pass reads the scene camera's projection and near/far explicitly. Gate: `tools/three-signal.mjs`,
    the look sheet's frames.
12. **The ink pass is built for edge light alone** (look sheet, F111): edge light is drawn by the ink pass, so the pass's
    weight is max(ink weight, edge light). Gate: `tests/styles.test.ts`.
13. **A face is a top when its normal is within 60° of up** (`normalWorld.y > 0.5`; the facet tone's orientation lock,
    `worldmat.ts`, `tones.ts`). The alternative considered: **50°**, the upper edge of Q6's slope dead band (generated
    slopes are ≤ 40° or ≥ 50°; the controller climbs to 46°, the navmesh to 45.5°), which would make "a top" mean "a
    face a body can stand on" and give every unwalkable steep face the side tone. Kept at 60° because on today's maps
    the two agree face for face (measured 2026-11-27: the range has 25,080 level faces, 4,446 vertical and 8 stair
    faces at 45–50°; River Gorge 33,432 level and 12,074 vertical; none between 50° and 60°), and a cutoff at 45°
    would sit on the range's 45° stair ramps. Revisit at G1a, whose terrain can hold 50–60° faces: there 50° is the
    better line. Gate: `tests/looksheet.test.ts`.
14. **Endgrain as a render-side role** (owner's decision, its form mine): a `RENDER_ROLES` entry in the style data
    rather than a new `MaterialRole`, because the model's union is contract (a `MODEL_VERSION` bump) and the owner
    asked for the render side only; it takes trunk's shading and the normals of the trunk chunk it is split from, and
    its mark 1 compares its top with trunk sides (its own sides, for information: 16.3–26.5). Alternatives: a model
    role now (a contract change), or a per-face colour attribute on trunk (no role to gate). Gate: `tests/endgrain.test.ts`,
    `tests/looksheet.test.ts`.

15. **(I2b) The page fills, the scene draws.** The effects are drawn from the page renderer's own instance lists
    (`ThreeFrame`) rather than ported into the side file: one source of the per-frame effect logic until X1b deletes the
    tile path, so the effects match today by construction. Alternative: move the event-to-effect logic into the side
    file now (two copies until X1b). Gate: `tools/three-actors.mjs` captures, `range.py --query render=three`.
16. **(I2b) Colour of the transcribed effects:** the page blends in display space, the scene in linear light; instance
    colours are linearised and a blended decal's alpha is mapped to 1 − (1 − a)^2.2, so a dark decal darkens the ground
    exactly as on the page; coloured overlaps differ slightly. Effect materials are double-sided (the page draws with no
    face culling). Gate: the captures.
17. **(I2b) The signal composite unpremultiplies** the signal pass before its colour transform (it is drawn over a clear
    target). Gate: `tools/three-signal.mjs` 10 of 10.
18. **(I2b) The rig's clip test is the near-plane slice** (five rays) instead of the old rig's six axis rays, and **the
    near plane scales with a low eye** (half the eye's height, 0.10–0.30 m). Measured on the River Gorge 3D track for
    Tynamo (eye 0.33 m): the six-axis test faded it 74.1 % of the time it moved, the near-plane slice 72.0 %, with the
    near plane scaled 56.8 %; Charmander, Tauros and Hariyama moved by 1.2 points at most. Alternatives: keep the
    axis test (CL-Q9's starting value), or lift a low lens over the ground behind it (it would rise above the eye,
    against CL-Q5). Gate: `tests/rig3d.test.ts`, `scripts/rigstats.ts`.
19. **(I2b) Pull-in at a capped speed** (today's boomTime, 15 m/s, hop only where the lens would clip) instead of at
    once: instant pull-in changed the arm by over 1 m in a tick 117 times a minute on the River Gorge 3D track, the
    capped rule 29. Gate: `tests/rig3d.test.ts`, `scripts/rigstats.ts` (hops).
20. **(I2b) Props are told apart by the model**, not by the engine: a ray that meets a solid inside a prop collider's box
    (`PropIndex`, roles in `src/rules/lenspasses.ts`; since SH2 also a shape object's hull or closed mesh, tested by its
    inside runs, and a turned box in its own frame: ROADMAP F165) is continued past it, on both engines. Gate: `tests/rig3d.test.ts`
    (a trunk does not stop the lens, a cliff does, on tiles and Rapier).
21. **(I2b) The gate's in-view test** is the enemy's middle inside the frame with a margin (±1.25 wide, ±1.35 high in
    clip space), and an enemy coming into view starts at its answer (no fade from nothing). Gate: `tests/gate.test.ts`.
22. **(I2b) The actor tint's grid**: 1 m cells, 0.6 m over the top field, n·l = 1 toward each emitter. Alternative: the
    full lamp formula per actor per frame (up to 64 × 250 line tests a frame). Gate: `tests/actorlamps.test.ts`.
23. **(I2c) The registry's shape**: one `Record` of kind declarations in `src/rules/signals.ts` (the owner's answer 4
    asked for one typed registry), with the trait lists as closed `as const` arrays whose index is the shader's id, and
    a separate `ENV_CUES` list for the lint. Alternative: per-renderer tables, rejected by the owner's answer.
24. **(I2c) The thresholds**: the keyline's 3:1 is the brief's provisional WCAG 2.x non-text mark, kept; the team gap is
    ΔE 20, the repo's camouflage line (`rangelint` `camoE`; `render/metrics.ts` until X1b-2), chosen against the measured standard
    preset (33.5 in greyscale, its worst rendering) and the retuned deficiency presets (28.1 at worst). Alternatives:
    ΔE 10 (passes a red against an orange in greyscale, too close) or 30 (fails the protanopia preset's greyscale).
    Undone by a number in `SIGNAL_THRESHOLDS`; pinned by `tests/signals.test.ts`.
25. **(I2c) The lint's grounds are every role and liquid a binding resolves**, top and four sides, lit and in full
    shadow, open sky, before fog and vignette, after grading; a superset of what one map draws, so a binding passes for
    any map that names it. Fog is left out because signals are read near the player, inside the fog's start.
26. **(I2c) Icons**: a kind with a text or a silhouette shape is identified by its shape, so the lint requires an icon on
    every other kind (or on every variant of it: the coat). The own marker's icon is its facing pip.
27. **(I2c) The enemy's coat tint is an effect, not a signal**: it tells nothing about harm to the player, the player's
    side or an objective (the brief's sorting test), and it is drawn on the body, so it hides with the body.
28. **(I2c) The silhouette's depth in the signal pass and the 4-of-16 "seen through" block** (F125): a pass of its own
    was built first and cost about 1.2 ms at p50 on WebGPU at 1080p (WebGL 2 0.2 ms), so the card writes depth only in the
    signal pass instead and the silhouette shows its shape and keyline, not the sprite's inner outline. Alternatives were
    a stencil bit written by props (cannot tell a dissolving prop from a far one) and a per-pixel depth write by
    dissolving props (moves the prop dissolve's look). The count: any threshold from 1 to 8 tells a 50 % screen door (8
    seen pixels in a block) from a solid wall (0). A low one also turns the silhouette off in every block a wall's edge
    crosses with only a pixel or two of the Pokémon showing beside it, which frays the silhouette's edge; a high one lets
    a weak near-lens dissolve (under 50 % of a block) draw the stipple again. 4 of 16 (a quarter) sits between: a block at
    a wall's edge keeps its silhouette with up to 3 seen pixels, and a dissolve of 25 % or more turns it off. Covered by
    `tools/three-signal.mjs` (the `three-signal` gate): a wall shows the silhouette, a dissolving prop does not. The block
    test runs only on and near the card (measured cost above). *Superseded by TW2: a fading prop writes no depth where it fades, so no
    block test is needed ("The clean picture (TW2)").*
29. **(I2c) Settings → Signals shows only in the 3D view**, so the page without `?render=three` is unchanged (the brief's
    stop). The preset switch to Custom starts from the colours on screen.
30. **(I2c) "Always visible" marks are not dimmed behind cover**: dimming would let dressing weaken a signal (Q23.4(c):
    atmosphere and dressing never hide one); an objective seen through a cliff is the rule as recorded.
31. **(I2c) A kill names no slot**: the page finds the fainted enemy's slot by its last position (a freed slot keeps it
    until reused) to apply the gate to the fainting clip (`faintShare`, `tests/signalfill.test.ts`); with no dead slot
    there it shows the faint, as before I2c. Ability callouts and hits use their event's slot.
32. **(I2c) The signal check's marks** are drawn facing the lens 5 m ahead and read at a point on the stroke chosen per
    side (a notched rim's tooth, a doubled stroke's outer half, a bracket's corner).
33. **(CT) Probes from the feet as the sim has them; the stair offset applied last**, cut by four bisections of
    `near()` and never under the feet: alternatives were dropping the smoothing on slopes (the mesh stairs collide as a
    slope) or clamping the offset to a fixed fraction of the eye. The recorded smoothing (`CHASE_CONFIG.step`) stays as
    it is; only where it would show the inside of a solid is it cut. Gate: `tests/rig3d-tight.test.ts` (stairs-dash,
    pond-dash), `scripts/rigstats.ts --gate`.
34. **(CT) Shoulder and arm chosen together** from `RIG3D.sideTries` (five shares of what the eye reaches; the longest
    lens wins, the full shoulder first and alone when its arm is free), rather than a finer search (more probes) or
    keeping the shoulder-then-arm order and slowing the arm instead. Gate: `tests/rig3d-tight.test.ts` (stairs-up,
    stairs-down), the F130 test, `rigstats --gate` (0 clips); the probe costs 12–53 µs a frame on Rapier (15–31 before).
35. **(CT) The shoulder's hand needs only the eye's reach** (`RigWorld.reach`, 0.1 m short of a solid), not the lens
    clearance; a hop stops at the farthest share the eye reaches. Judging the lens by the line from the eye to the lens
    instead (which would also remove the hops at a rock's corner) is F188. Gate: `tests/rig3d-tight.test.ts` (the rock
    sweep and rock-side).
36. **(CT) `RigWorld.free` searches the whole arm** (5 cm steps for the first metre, then `FAR_STEP` 0.25 m, then four
    bisections) instead of giving 0 after 1 m. Gate: `tests/rig3d-tight.test.ts`, `rigstats --gate`.
37. **(CT) The acceptance per case** (`tests/rig3d-tight.test.ts`): no frame faded over half (`gapFade` > 0.5, the lens
    within about 0.6 m of the body) where the world leaves room, which is the fade's own 75 % threshold and above; no
    lens under the ground or behind a solid from the origin; the origin's drop under the eye at most the eye less
    `RIG3D.minOrigin`; no move of the lens in a frame over the law's shoulder for the body (the largest a recorded
    shoulder hop can be). Numbers before and after: "Tight places" above.
38. **(EA2a) The card reads its shade through the lights system**: its lighting model takes the sun's direct light with
    the shadow map applied and divides its luminance by the sun's own. Alternatives: a second `ShadowNode` on the same
    light (a second shadow map render each frame), or a CPU ray per card to the sun (one value per card, no partial
    shade). Criterion: the sheet's mark 3 (within 0.05 of the preset's share on the cards fully in shade: 0.751 and
    0.703 for 0.75). Gates: `tests/actorlight.test.ts` (the formula), the sheet.
39. **(EA2a) The cast comes from the same card material** (`castShadowPositionNode`, `maskShadowNode`), not from a
    second shadow-only batch facing the sun as EA1's sample did (one more instance upload per atlas a frame).
    Criterion: the sheet's low-sun frames show the sprite's own silhouette; mark 1 holds. Gate: the sheet.
40. **(EA2a) The shade sample moves toward the sun by the card's half-width plus 0.15 m** so a card never reads its own
    cast. Alternative: a depth bias on the shadow lookup (cannot tell the card's own cast from a wall's). Criterion: no
    self-shadow on any sheet frame in sun (mark 2: median difference 0). The cost is F207.
41. **(EA2a) Shadow strength is an ordered dither of the casting texels; softness is one value for every shadow.** One
    shadow map serves the world and the cards, so the treatment's `softness` sets the sun shadow's filter radius
    (`sun.shadow.radius`, texels) for the whole scene (since EA2a-P on every 3D view); every preset keeps 2, so the
    sheet's frames are unchanged by it, and `alsoft` moves it for a comparison (0 to 8). Alternatives: a softer shadow
    for Pokémon alone (a second shadow map or coloured, transmitted shadows through three's `castShadowNode`, a colour
    target every receiver samples: frame time). Criterion: mark 1 and mark 2 hold with the presets as shipped; the
    override is clamped. Gate: `tests/actorlight.test.ts` (the clamps, and the view applies it).
42. **(EA2a) The oval stays beyond 38 m** (`ACTOR_LIGHT.shadowReach`): a sphere of 40 m about the player fits the sun's
    ±40 m box; 2 m kept for the largest oval. Gate: `tests/actorlight.test.ts` (the reach under the box, read from
    `view.ts`).
43. **(EA2a) The presets' values** (`src/rules/actorlight.ts`): `shade` 0.25 is the highest share at which the
    camouflage lint passes in full shade on `meadow` and `basin` (0.30 fails); `world` 0.65 is the ground's own share
    in shade (0.35 of its light left); `ambient` 0.5 and 1; the contact disc's opacity 0.3, radius 0.4 of the card's
    width, squared falloff, near-black. They are feel values for the owner's pick after play (the brief's "needs play"),
    in data, overridable on the URL. The owner picked `shade` as it is (2026-12-03; the default since EA2a-P). Gate:
    `tests/actorlight.test.ts` (the default preset's readability).
44. **(EA2a) The sheet's card mask is the card flashed white** (the renderer's hurt flash, set in capture mode with no
    sim time), not a colour key or a frame without the player (which also removes its shadows). Criterion: every mask
    covers the card alone (13,802 to 74,723 pixels; the sheet's crops are cut from its box).
45. **(EA2a-P) The control `today` goes; `cast`, `world` and the overrides stay as dev parameters** (decided in the
    brief, docs/PROCESS.md "Experiments": the off path goes). Alternative: drop every comparison preset (the overrides
    reach the same values). They build nothing beyond the default without their parameter, and EA2f's rounds and F208's
    study compare against them. Criterion: the sheet's EA2a-P mark 1 (each preset's frames equal those of `main`
    7570199). Gate: `tests/actorlight.test.ts` (test 3 runs over the three presets).
46. **(EA2a-P) An override with no `actorlight` moves one value of the default; a name that is no preset draws the
    default.** Alternative: ignore overrides without a preset, or draw the unlit card for an unknown name (an off path).
    A name is a preset only if it is one of the table's own keys (`Object.keys(ACTOR_LIGHT_PRESETS).includes`), not by
    `in`, which accepts names the object prototype gives every object (`toString`, `constructor`): `in` would return a
    treatment with no values, so the view would read an undefined shade and softness. Criterion: no page draws the
    unlit card in the 3D world, and every name that is no preset draws the default. Gate: `tests/actorlight.test.ts`
    (test 1: no parameter, `today`, `nope`, an override alone, and `toString`, `constructor`, `__proto__`,
    `hasOwnProperty`).
47. **(EA2a-P) The sheet's control frames and card mask come from a reference build** (`tools/actorsheet.ts <frames>
    <reference frames>`, the reference from before EA2a-P), since no build after it draws the unlit card. Alternative:
    the mask from this build's frames (a lit card's mask in shade takes more of its darker pixels: Charmander 32,664
    against 19,858, its ratio 0.715 against 0.703). `--tag` keeps EA2a's results and sheets beside a later run's.
    Criterion: marks 2 and 3 measure as EA2a's did; every row equals EA2a's (the sheet's EA2a-P section).
48. **(SM-D) `tools/smoothstart.mjs --cold` moves the test browser's macOS Metal cache aside and puts it back** (the
    Chrome for Testing GPU helper's `com.apple.metal`, never the owner's Chrome). Alternatives: no cold mode (the
    spike's WebGL 2 stall in play did not show in 12 plain runs, nor with the spike's own tool and build), or a nonce in
    every shader (invasive, and the driver may strip it). Criterion: with it, before the fix, every run has 3–7 frames
    over 25 ms in play, each after a new pipeline; restored at the end, on Ctrl+C and on exit.
49. **(SM-D) `prepare` rebuilds the world at a match's start** rather than reusing the title backdrop's. Alternative:
    key the scene's world on the WorldModel and keep it (about 100 ms less under the loading line); rejected because the
    presentation is made from another run's rules, which could differ. Covered by the gates' frame checks (three-signal,
    vis-3d, range-3d) and smoothstart's "Start to first frame".
50. **(SM-D) `STILL_FRAMES` = 3** still frames under the loading line. Measured: the 33 ms frame at a warm WebGPU
    match's start went from 5 of 6 runs to 0 of 9; the cold 330–350 ms frame at 0.4 s moved under the loading line.
    Covered by smoothstart and `range-3d`.
51. **(SM-D) The HUD's glyph canvas is `willReadFrequently`.** Alternative: paint every glyph before play (the cost
    stays, under the loading line). Same pixels (a PNG of the same `putImageData`); the profile's 160 ms `toDataURL`
    in the first frame went to nothing. Covered by the HUD's screenshots in the browser gates.
52. **(SM-D) Every instance-list mesh starts empty** (`Quads`, `SignalQuads`: instance count 0, hidden). Alternative:
    fill every list before `prepare` draws. Fixes a throw on the `?go=1` path. Test: `tests/prepare3d.test.ts`.
53. **(SM-D) The hidden frame draws every empty list at one instance.** Alternative: compile only (the cold run then
    kept a 133 ms frame at the first glow on both backends, with no pipeline made). Never shown: the shown frame follows
    in the same task. Covered by `range-3d` (no pipeline made by firing) and smoothstart.
54. **(SM-D) The harness's first gameplay frame is the first frame that draws the match**, not the first that steps
    the sim: the stepped-frame definition put the start after the long frame in 3 of 12 runs, hiding it.
55. **(SM-D) Compatibility is measured with `?backend=webgl`**, the same backend the saved setting picks (D50 keeps the
    query as an override of it). Alternative: write the saved setting before load.
56. **(SM-D) Only the 3D page prepares its scene**; the frozen tile game (`?tiles=1`, D8) draws as before. Covered by
    `range-three` (the tile page under `render=three`), which passes unchanged.
57. **(VS) The batches' matrices as an attribute by giving each batch more room than the uniform buffer holds.**
    Alternatives: override the backend's uniform buffer limit for the whole renderer (an internal of three's backend,
    and it moves every instanced mesh); a mesh with our own instanced attributes and transform in the material (a shader
    change, a risk to the pixels); shadow-only twins of the batches (measured: no gain). Criterion: the sheet's mark 1
    (the frames equal at seven poses, the motions equal) and the cost table above. Tests: `tests/shadows.test.ts`.
58. **(VS) At most 16,384 matrices of room** (1 MB a batch): a renderer whose uniform buffers hold more keeps the old
    path rather than allocate more. On today's backends the room is 1,025 matrices (64 KB of limit), about 5 MB over the
    bench's batches. Test: `tests/shadows.test.ts`.
59. **(VS) The cascades' dev default is two**: three and four went over the frame's 4.0 ms p95 on the walk, four on the
    orbit too. Criterion: the cascade cost files (`perf/csm-orbit.jsonl`, `perf/csm-walk.jsonl`). Test:
    `tests/shadows.test.ts` ("the cascades' dev default is two").
60. **(VS) `tools/vssheet.ts --ui-off`** hides the page's panels and keeps the 3D canvas. Alternative: mask the panels'
    regions by hand. The map's name banner is drawn inside the canvas and can still differ between runs (its top-right
    region, 1.6 % of the frame): read a pose's difference map before calling it a change. Criterion: before and after
    the fix, 0.000 % at all seven poses.
