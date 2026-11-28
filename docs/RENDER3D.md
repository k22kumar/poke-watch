# The three.js scene (I2a, I2b)

The 3D renderer's scene: the WorldModel's render chunks as lit world meshes, the light rig read from one time-of-day
value, the sky and the fog curve, the creature billboards S2 ported, and one `RenderPipeline`. Task I2a (docs/ROADMAP.md,
D11–D14); the design is docs/WORLDGEN3D.md Q16, Q18, Q20 and Q23 with the owner's confirmations, and S2's decisions
(docs/spikes/S2-renderer.md). Task I2b added the 3D camera rig, the information gate, the actors and effects, the actor
tint for local light and the prop dissolve ("The 3D rig" and "Actors and effects" below). The signal language and team
colours are I2c's (D16); the render-side mesh builders and the 3D range are G1b's; `storybook` is SB's and the running
time-of-day cycle TD's.

**Behind a flag until X1a.** `?render=three` turns it on. With the flag off the page is the game as before: the three
side file is never fetched, and the page renderer draws exactly what it drew (tests and `scripts/checksum.ts all` are
unchanged; the renderer's draw path did not change).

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
  URL parameters, `world(ctx)` (the map's WorldModel through the tile adapter, its art key and its lamp emitters, cached
  per map) and `sheet(id)` (each creature sheet's size and walk cadence, as the page renderer sized it). The side file
  never bundles a page singleton.
- **The page renderer keeps the lens.** With the flag on, `Renderer.present` is false: its `render()` still runs the
  camera rig (and the projections, aim, the HUD hooks, damage numbers) and writes the lens to `Renderer.cam3`, then
  returns before any draw; no tile stage is built. The scene draws on its own canvas (`#scene3d`, above the page's
  canvas, pointer events off), from `cam3`. *(I2b: the rig is the 3D rig, `Renderer.useRig3D`, and the page fills its
  instance lists for the scene, `Renderer.frame3`; below.)*

## Files

| | |
|---|---|
| `src/rules/styles/profiles.ts` | the closed profile registry (`lowpoly` only, D11): per-role shading, `shape`, `paint`, the pass list, ink and bloom parameters, constraints |
| `src/rules/styles/passes.ts` | the closed registry of post passes (`ink`, `bloom`) and what each reads |
| `src/rules/styles/bindings.ts` | one biome binding per art key: role → base colour, liquids, sky, fog, world and actor light, vignette, light class |
| `src/rules/styles/timeofday.ts` | keyframes, the fixed hour, the key light's path, `lightingAt` (the one path), `?tod=` |
| `src/rules/styles/resolve.ts` | `resolve(profile, artKey, { look, overlay, stagings })` → `ResolvedStyle`, with the clamp log |
| `src/render/world3d/` | no three: the top field, the bakes (sky visibility, lamps), the mesh builder (normals), the lighting uniforms; `tilelamps.ts` (page side, X1b deletes it) |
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
- Materials are `DoubleSide`: the adapter's tops are wound up, but about a fifth of its side faces fail an outward
  test (range 871 of 4,454, River Gorge 2,889 of 12,074), and back faces get the flipped normal.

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

1. the scene pass (world, actors, sky); an MRT normal target only when a built pass needs it (its alpha is the
   material's ink share, written by world materials through their own `mrtNode`);
2. the profile's registry passes in its order: `ink` (S2's edge pass: depth and normal edges darkened by weight ×
   role share, normal creases lightened by the paint block's edge light; its weight is the larger of the ink weight
   and the edge light, so edge light alone builds it; both take the fog of the surface they outline, since the
   pass runs after the scene's fog: the ink colour is fogged by the scene's own curve and colour at the pixel's view
   distance, and edge light fades by the same amount), `bloom` (three's BloomNode, added over the scene). A pass at
   weight 0 is not built;
3. `renderOutput` (no tone mapping; the sRGB transform);
4. grading (lift, gain, gamma per channel, saturation) and the vignette, in display space;
5. **the signal composite:** the signal scene's own pass, sRGB-encoded, over the graded frame.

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

## The 3D rig (I2b)

`src/render/rig3d.ts` (pure, Node-tested: `tests/rig3d.test.ts`) frames the scene on CL's law (docs/CAMERA.md
"Direction for the 3D camera"; WORLDGEN3D CL-Q4, CL-Q5, CL-Q8, CL-Q9). The page renderer swaps to it when the scene
boots (`Renderer.useRig3D`); the tile renderer keeps `ChaseRig`. It writes the same `ViewSample`, so the crosshair ray,
the aim and the HUD read it unchanged.

- **Origin:** the anatomy table's eye on the body's axis (`anatomyOf(...).eye.up`), pulled down under an overhang.
- **Lens:** at the neutral pitch, at the eye's height (no cap; the floor min(0.60, eye) never lifts it). The arm is
  D = `cameraDistance(height)` back at today's orbit (`boomElevation`: 14° at the neutral pitch, 40° at the cap, the
  overhead rise past it), measured from the hand: lens = hand + A, A = −forward × D cos e + up × D (sin e − sin 14°), so
  looking down the lens rises by D (sin e − sin 14°) (CL-Q4).
- **Shoulder:** today's rule (`render/framing.ts shoulderFor`, factored out of `idealArm` unchanged): the sprite
  outline's corner `reticle.side` (7°) left of the crosshair at the law's distance, at most 0.6 D (CL-Q7: "the shoulder
  offset and the orbit stay as today").
- **Pull-in:** the shoulder, then the arm, comes in to what the world leaves free (`render/rigworld.ts`): terrain, walls,
  deck undersides, liquid surfaces and the map edge stop it; props never do (`src/rules/lenspasses.ts`: cover, foliage,
  trunk; owner 2026-11-18). Coming in, the lens moves at most `RIG3D.in` (15 m/s) along the arm and hops only where its
  own point would clip; it goes back out over 0.45 s after 0.25 s of room (today's boomTime). Coming all the way in, the
  lens ends at the eye: it never shows more than the sight origin.
- **The clip test** is what the clearance protects: the slice of the view between the lens and its near plane, five
  rays from the lens to the near plane's centre and corners (a 16:9 frame with margin). The near plane is
  `FRAMING.lensClear` (0.30 m), down to half the eye's height for a low eye, never under 0.10 m (`RIG3D.nearFrac`,
  `nearMin`; F96).
- **Fade:** the player's own Pokémon dissolves by the lens's distance to its body, today's thresholds (from 0.95 m, 75 %
  by 0.45 m, 95 % at the near plane; `gapFade`), and by the keep-out depth as today (`fadeFor`).
- **Stairs:** today's render-only stair smoothing (CHASE_CONFIG.step); the eye and every sim query ride the feet 1:1.

**Measured** (`npx tsx scripts/rigstats.ts [filter] [--species id]`: the rig rides each replay track, looking along the
track's crosshair heading; this machine, 2026-11-27). Fade share while moving / stationary, pull-in share, hops (the arm
in use changing by over 1 m in a tick) over 3,601 ticks:

| Track (3D stack: both flags) | Body (eye) | Fade moving | Fade stationary | Pulled in | Hops |
|---|---|---|---|---|---|
| range-charmander-3d | Charmander (0.81 m) | 0.0 % | 0.0 % | 19.0 % | 3 |
| range-charmander-3d | Tynamo (0.33 m) | 2.2 % | 0.0 % | 7.7 % | 1 |
| range-charmander-3d | Hariyama (2.06 m) | 4.0 % | 0.0 % | 18.0 % | 3 |
| gorge-hold-3d | Tauros (1.33 m) | 3.8 % | 3.0 % | 97.3 % | 29 |
| gorge-hold-3d | Tynamo (0.33 m) | 56.8 % | 24.2 % | 96.7 % | 9 |
| gorge-hold-3d | Hariyama (2.06 m) | 0.0 % | 0.0 % | 10.1 % | 2 |

CL-Q9's line is 5.5 % fading while moving; its report on the 3D range waits for G1b and moves to X1a (F100). On the
adapter's River Gorge the lowest eye fades over half the time it moves (ROADMAP F121). The probe costs 13–36 µs a frame
in Node (13–32 rays).

## Camera lab (task CR, experimental)

**The 3D game starts in the lab's camera T** (owner, 2026-11-28; `src/ui/camlab.ts GAME_CAMERA`): `src/main.ts` puts
the lab's rig with T's switches on whenever the three.js scene draws the game, with no keys and no readout unless
`?camlab` is given. `?cam3=law` gives the recorded law (CL) on the plain `Rig3D`. The recorded rules are not amended
by this (docs/tasks/camera-review.md "Camera T is the 3D game's camera").

`?camlab` with `?render=three` swaps the game's rig for `src/render/lab/rig.ts LabRig`, which extends `Rig3D` through
two seams (`Rig3D.armFor`, `Rig3D.law`) and is equal to it frame for frame with its switches off (`tests/riglab.test.ts`).
`src/ui/camlab.ts` adds the keys and a readout. Without the parameter nothing of it runs. Nothing in the lab is a
recorded camera rule: the record, the owner's sequence and what each comparison holds constant are in
docs/tasks/camera-review.md.

- **Cameras** (`LAB_CAMERAS`, one key each, switched in place, eased over the rig's settle time): `Z` A, the game's
  rig; `B` camera B (`LabRig.holdLens`: the lens stays at the eye's height when the view is above the neutral pitch;
  everything else is CL's law); `C` B close and `X` B closest (`LabRig.close`, a `LabFraming`: 70 % and 50 % of B's
  distance, the body's widest frame with its attack frames 9° left of the crosshair, room for a wide silhouette, B's
  lens height and field of view); `T` B closest beside (a `LabFraming` at 60 %: the game's shoulder rule on the ordinary
  outline, 7° left, no attack-frame allowance: as far inward as a whole body stands beside a clear crosshair); `G` B
  closest revised (`LabRig.inward`, a `LabInward`: 60 %, the body's centre 37.5 % across the screen at level aim; a
  sprite that would then be inside the keep-out is lowered: the arm turns about a pivot on its drawn top, as the old
  rig's did, so its top is 3° under the crosshair). `?camlab=b|c|x|t|g` starts in one.
- **Tuning keys, camera G only** (`LAB_TUNE`, `tuneInward`; the values are the lab's copy, the camera's own are the
  reset): `,` `.` the centre left and right (1 % of the width, 15 to 48 %); `;` `'` the Pokémon higher and lower (not
  lowered, then its top 3° to 14° under the crosshair at level aim; the lens holds still for aim above that − 3° down);
  `-` `=` closer and farther (5 %, 40 to 100 % of B's); `\` the crop limit (the camera backs off until at most 10 % of
  the sprite, 15 % for the largest size class, is off the bottom of the screen); `/` reset.
- **Follow-through** (`LabRig.follow`, a `LabFollow`; key `U`, off to start, any camera): after a take-off, a hard
  landing or a shove the lens trails its locked place by about 0.1 m and closes on it in 0.4 s; walking, strafing and a
  dash start nothing; the view's direction, the distance and the side offset are never touched. The trail is added to
  the arm, so the rig's sweep keeps it out of solids. It reads `LabRig.motion`, which the lab feeds from the sim before
  each frame (`Player.kx`, `kz`, `vy`).
- **Keys:** `N` restarts the exercise (the same run and seed, the Pokémon at the start point); `H` the next start
  point (`LAB_STATIONS`: the range's spawn, its 2 m terrace edge, and a rock with the patrol target walking past it); `1` to `5` Tynamo, Charmander, Hariyama, Diglett,
  Azurill; `[` `]` down and up the size ladder (`LAB_LADDER`: seventeen bodies, every size class, 0.55 to 3.55 m, with
  the unusual shapes and the extremes).
- **Readout:** the camera, the lens height over the feet, the distance and its share of B's (and why, when a body is
  held farther), the view pitch; for G the centre's place across the screen, its setting, and what the rule did; for
  every camera but A how much of the sprite as drawn is off the bottom of the screen and whether the game is
  dissolving it; the Pokémon with its class, height and eye, the start point, the active physics and navigation engines.
- **Measured:** `npx tsx scripts/camlab.ts [--species a,b] [--physics rapier]` (each camera through one scripted
  exercise beside the range's terrace wall: clipping, shifts, pull-in, fade); `tests/riglab.test.ts` (the baseline is
  the game's rig; what each switch changes; every camera locked to the body through a jump, a landing and a shove) and
  `tests/riglab-aim.test.ts` (the crosshair on a target is a hit, in every camera and both launch modes).
  `window.pokewatchLab.camera` and `.inward()` are the camera and G's values in use; the rig is
  `pokewatch.renderer.rig` (`use`: what G's rule did for the body framed).

## Actors and effects (I2b)

**One source of truth for the effects.** With the flag on, the page renderer still runs its whole per-frame effect
logic (events to effects, the player's animation and fades, the decals, the particles) and fills the instance lists its
tile path uploads, but draws nothing (`Renderer.fill3`); the scene draws them (`ThreeFrame`, `render/threehost.ts`).
So every effect keeps today's look and timing (ROADMAP F106, closed):

- **Creature cards** from the page's lists (enemies with their status tints, hurt and spawn fades, the fainting clip,
  the player with its fades, blink and stair offset): `render/three/billboard.ts CardBatch.fill`.
- **Ground decals** (blob shadows, rings, zones, surface states, the own-Pokémon ring and pip; S2 decision 4's blob
  decals, F44 closed) in the world scene; **the decals the page draws over everything** (telegraphs, the aim marker, the
  guard ring) in the signal scene, composited after grading (today's rule until I2c gives each signal kind its own).
- **Pixel effects** (projectiles, bodies, particles, from the page's code-painted atlas), **halos** and **ribbons**
  (beams, chains): TSL transcriptions of the page shaders (`render/three/effects.ts`).
- **The x-ray** (the player's pixels hidden behind the world, today's colours) leaves out the rows under its feet: the
  ground it stands on never draws them through (F41, closed).

**The information gate** (`render/gate.ts`, `tests/gate.test.ts`; CL-Q7, owner D16): enemies in the view are tested
with CL's query (`frameEye` once a frame, then `eyeSeesEnemy`), each every 4th frame, one coming into view on its first
frame. A body the eye does not see, and its blob shadow, fade out over 0.1 s and back in (owner, D16). Other signals keep
today's rule until I2c (F122). Measured with the 240-actor crowd: p95 0.1 ms a frame (19–61 enemies tested a frame).

**Local light on actors** (Q18.9 as superseded by Q23): the lamp channel is baked at load on a 1 m grid at 0.6 m over
the top field, as a face turned to each emitter would take it (`render/world3d/bake.ts ActorLamps`,
`tests/actorlamps.test.ts`), read at each card's feet and scaled by the time-of-day lamp strength.

**Props dissolve around the lens** (props never stop it): a prop role's world material transcribes the old billboard
props' two rules (`render/three/worldmat.ts LensDissolve`): a 50 % screen door within 1.1 m of the line from the lens to
the Pokémon's sight point, on the lens's side, and an ordered dissolve near the lens out to where the Pokémon stands.
Dressing near a low lens takes the second rule (owner, D16; F97): G1b's dressing materials pass it.

**Cost** (`tools/s2perf.mjs`, 1920 × 1080, S2's 240-actor crowd, GPU ms p50 / p95, the same machine and day for both):

| Scene | `main` ee6cfd6, WebGL 2 | I2b, WebGL 2 | `main`, WebGPU | I2b, WebGPU |
|---|---|---|---|---|
| crowd frozen | 1.03 / 1.15 | 1.19 / 1.34 | 1.16 / 1.28 | 1.57 / 1.72 |
| crowd live, on the player | 1.62 / 1.93 | 1.75 / 3.32 | 2.53 / 3.13 | 3.13 / 4.18 |

The rule (≤ 4.0 ms p95 on the WebGL 2 backend at 1080p) holds. The WebGPU backend's live crowd is over it (F123, as
I2a's native-resolution figure). The rise is the effects, the signal pass now built every frame and the lower lens (the
crowd fills more of the frame). Bytes: `dist/index.html` 2,058,643 B (`main` 2,047,635), the side file 892,972 B (`main`
884,074).

## Dev parameters

With `?render=three`: `backend=webgpu|webgl|auto` (WebGL forces the WebGL 2 backend), `profile=lowpoly`, `tod=<hour>`,
`shadow=0`, `perf=1` (the overlay and GPU timestamps), `lamps=0` (no lamp channel). `cam3=law`: the recorded camera law instead of camera T. `camlab` (or `camlab=b`): the camera lab
("Camera lab" above). The dev experiment layer (Q18.4a):
`ink=<w>`, `inkshare=<every role's share>`, `edge=<l>`, `bloom=<s>`, `bloomres=<fraction>`, `facet=<t>`, `vgrad=<v>`,
`strata=<s>`, `bands=<n>`, `soft=<band edge softness, default 0.15>`, `key=<key share at the fixed hour>`,
`amb=<ambient share at the fixed hour, apart from the key; absent: 1 − key>`,
`grade=<lift>,<gamma>,<gain>,<saturation>`. Checks and benches: `signalcheck=1`, `bench3=backdrop:<n>,cards:<n>,strokes:<n>`.
`window.pokewatchThree` has `report()`, `collect(seconds)`, `lighting()`, `setHour(h)` and `probe()`.

## Measuring

- `node tools/s2perf.mjs <build>/index.html '<query>' [seconds] [warm] [--shot out.png]`: one headed real-GPU run of
  the game page with S2's 240-actor crowd frozen on its ring and the camera orbiting (`live=1` lets it walk), printing
  the scene's report.
- `node tools/s2matrix.mjs <build>/index.html <out.jsonl> [groups]`: the matrix (both backends per line).
- `node tools/three-signal.mjs <build>/index.html [--query …]`: the signal check.
- `npx tsx scripts/toplint.ts`: the top/side tone lint (Q23.3) over the look sheet's variants.
- `npx tsx tools/looksheet.ts <build>/index.html <out>`: the look sheet's frames and marks (docs/looksheet).
- `npx tsx scripts/trunktops.ts [seeds]`: the trunk tops a body can stand on, per map (docs/looksheet "Trunk").
- `node tools/three-actors.mjs <build>/index.html <out> [--backend webgpu|webgl] [--query 'k=v'] [filter]`: I2b's
  seeded scenes (idle, a fight, a crowd, looking down and up, Tynamo, Hariyama, a turn), each a capture with the scene's
  counts and the rig's numbers.
- `npx tsx scripts/rigstats.ts [filter] [--species id]`: the 3D rig's pull-in and fade on the replay tracks.
- `tools/s2perf.mjs` also prints the information gate's time per frame (`gateMs`).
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
- **Resolution:** the scene draws at the window's size with a pixel ratio of 1, the basis the budget was measured on.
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
- **F113 parked:** the dithers and the vignette stay.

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

## Decided without asking (D10)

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
    (`PropIndex`, roles in `src/rules/lenspasses.ts`) is continued past it, on both engines. Gate: `tests/rig3d.test.ts`
    (a trunk does not stop the lens, a cliff does, on tiles and Rapier).
21. **(I2b) The gate's in-view test** is the enemy's middle inside the frame with a margin (±1.25 wide, ±1.35 high in
    clip space), and an enemy coming into view starts at its answer (no fade from nothing). Gate: `tests/gate.test.ts`.
22. **(I2b) The actor tint's grid**: 1 m cells, 0.6 m over the top field, n·l = 1 toward each emitter. Alternative: the
    full lamp formula per actor per frame (up to 64 × 250 line tests a frame). Gate: `tests/actorlamps.test.ts`.
