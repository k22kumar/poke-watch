# TW2: The test ground walk 2: a clean picture

- **Type:** production implementation, with player settings and testing values the owner tunes live. It ends with the
  owner's look.
- **Written:** 2026-12-17, `main` 26bb151, by `/design`, before TW1 merged. **Do not start before the owner has tested
  and approved TW1** (D54 item 7). Step 0 re-reads this brief against `main` after TW1.
- **Assumes:** D53 (the order TW1–TW9; each task ends with the owner's check), D53 item 2 as corrected by D54, D54
  (the owner's answers for this task), D3 and D29 ("Pixel Pokémon stay"), D50 (the graphics setting; the release gate:
  4.0 ms GPU p95 at 1080p on WebGL 2), D16 (I2b: which props dissolve; this task changes only how they look), D11
  (`lowpoly`), the look sheet's ink pick (2026-11-27, docs/RENDER3D.md "Look values"; it stands, D54 item 1), I2c's
  signal registry. DESIGN: "The owner's play notes (2026-12-17)", row "The look"; "Systems", row "Rendering and look".

## Goal

The owner (2026-12-17): "I want the environment to look clean and smooth without this visible dot pattern." And:
"Lower rendering quality should be a performance option, not an intentional visual aesthetic. [...] I want clean, smooth
visuals without artificial pixelation, dithering, or unwanted outlines. Prioritize stable frame rates and responsive
gameplay alongside visual quality. Make these settings accessible so I can experiment with the balance during gameplay
testing."

## Scope

0. **Re-read against `main` after TW1.** TW1 changes some of the files this task changes (on its branch on
   2026-12-17: `src/render/three/view.ts`, `src/render/three/billboard.ts`, `src/render/threehost.ts`,
   `src/render/renderer.ts`, `src/rules/framing.ts` `cardDepth`). List what TW1 changed in each file this brief names.
   Adjust the plan below to match. Write the adjustments in the report. If an adjustment changes what the owner
   decided (D54), stop and ask.

1. **Full resolution.**
   - Draw the 3D scene at the display's native resolution, high-DPI displays included: the pixel ratio is the
     device's pixel ratio × the render scale. Today it is fixed at 1 (`src/render/three/backend.ts`).
   - Add the render scale as a player setting under Settings → Display. 100 % is native. Choose the range and its
     steps (D10). The setting applies live, without a reload, and is saved like the Graphics setting (D50).
   - The page UI, the HUD and the reticle are page elements. They stay sharp at every render scale. Keep them out of
     the 3D render's resolution.
   - Every size written in pixels keeps its size on screen at every pixel ratio. Express each one in CSS pixels and
     scale it by the pixel ratio in use. The known ones: the ink pass's one-pixel line, the own silhouette's keyline and
     its 4 × 4 block test (`SEEN_THROUGH`, `src/render/three/passes.ts`), and the signals' keyline and stroke widths
     (`src/render/three/signals.ts`). Search for others.
   - The environment's ink lines and crease light stay as they are today (D54 item 1). They only get sharper. Check
     their on-screen thickness in the frames (item 8).

2. **Edge smoothing (anti-aliasing).**
   - Add anti-aliasing as a player setting under Settings → Display: Off, FXAA, SMAA and MSAA (the sample counts each
     backend supports). It applies live and is saved. three 0.187 has `FXAANode` and `SMAANode`
     (`three/addons/tsl/display/`), and the scene pass takes `samples` (`PassNode`).
   - Choose the default from the measurements (D10): the best smoothing that holds the budget (item 7).
   - MSAA must work with the ink pass's normal target (MRT) and with the silhouette's depth reads. Confirm both, with
     frames.
   - The Pokémon stay pixel art (D3): their cards keep crisp pixels. If a post-process method (FXAA, SMAA) softens the
     cards' pixels, show it in the frames and report it. The owner picks at the look.

3. **Dynamic resolution (optional, off by default).**
   - Add a Settings → Display choice: dynamic resolution off, or on with a target frame rate (for example 60 or 120).
   - When on, the game lowers the render scale toward a floor while frames run over the target, and raises it back
     when they recover. Use a hold time between changes, so the picture does not pulse.
   - First find a reliable signal of frame cost on both backends. GPU timestamps are on only with `?perf=1`, and the
     frame interval is tied to vsync. If no reliable signal exists, do not build the rest. Stop and report what you
     found.

4. **Remove every dot pattern in the scene.**
   - **Props between the camera and the Pokémon** (the lens dissolve, `src/render/three/worldmat.ts` `dissolved`;
     D54 item 4):
     - Replace the 50 % screen door and the ordered near-lens dissolve with smooth partial transparency. No blur and no
       distortion. The object stays recognisable.
     - Add two testing values, both changeable live: the minimum opacity and the fade speed (how fast an object fades
       out when it comes into the way and fades back when it leaves).
     - Keep the rule of which props fade (the prop roles `FRAMING.lensPasses`, the 1.1 m line, the near-lens zone).
       TW3 revisits it.
     - The fade is drawing only. Collision, the aim and attack obstruction never read it. Every replay prints "as
       recorded", and the aim and hit tests pass unchanged.
     - The own silhouette's test today counts the screen door's holes (`SEEN_THROUGH`, F125). Rework it so the
       silhouette is not drawn over a fading prop. `three-signal` and `vis-3d` must pass.
   - **The sky:** a smooth gradient with the same colours in place of the six dithered bands
     (`src/render/three/view.ts`). If 8-bit banding is visible in the frames, report it. Do not use a dither or noise to
     hide it.
   - **The vignette:** a smooth falloff with the same strength and colour in place of the four dithered levels
     (`src/render/three/passes.ts`).
   - **Particles and ground overlays:** smooth edges and smooth fades in place of the stippled rims and the stippled
     fade-out (`src/render/three/effects.ts`).
   - **The own silhouette** (D54 item 6):
     - Replace the checker with a smooth, semi-transparent fill in the existing colours. Keep it subtle.
     - Its colour and opacity are testing values, changeable live.
     - Its edge must not be jagged. The keyline stays (TW7 decides it).
     - Change only how it looks. When it appears and whether it is needed are TW3's.
     - The registry's `own-silhouette` pattern `checker` (`src/rules/signals.ts`) changes to the smooth fill. A test
       that pins the checker follows the owner's answer (D54 item 6). Name each such test in the report and give the
       reason in the commit.
   - **The Pokémon's cast shadows:** the ordered dither in the cast mask (`src/render/three/billboard.ts`
     `maskShadowNode`) does nothing at the shipped strength 1 (every `ACTOR_LIGHT` preset). Leave it, and note it in
     the record.
   - **A sweep:** search every shader for other screen-space patterns (`screenCoordinate` with `mod`, ordered
     thresholds). List each one with its file and what it draws. Remove the ones in the scene. The signal patterns
     (dots, stripes, chevrons and dashes on markers: I2c's signal language) are TW7's. List them and do not change them.

5. **Projectiles** (D54 item 5).
   - Today every projectile and its trail particles are 16 × 16 pixel pictures painted in code
     (`src/render/pixelart.ts` `fxSprite`) with a one-texel border (`s.outline`, `#201820` by default), drawn as crisp
     cards (`src/render/three/effects.ts`).
   - The owner (2026-12-17): "I want projectile visuals to look clean and smooth rather than like enlarged,
     low-resolution pixel art." Remove the dark borders. Remove the visible pixels and blocky edges. Keep each attack's
     own look, colours and identity. Make them fit the game's look.
   - **First investigate.** Review whether the current drawing (cards from a painted atlas) can reach that quality, for
     example with larger pictures, smooth filtering and soft edges. Compare it with other ways: shapes drawn by a shader
     (an orb, a bolt, a ribbon) or small meshes. Do not assume that every projectile uses the same way. Write down,
     per projectile kind, the way you chose and why.
   - **Then build, or stop and ask.** If the result needs a substantial redesign, stop. Explain the limits and the
     proposed approach to the owner before you build it (the owner's words: "If achieving the intended visual quality
     requires a substantial redesign of the projectile system, explain the limitations and proposed approach before
     proceeding."). Substantial means any of these:
     - a new drawing system for projectiles;
     - a new tool, asset pipeline or dependency;
     - a change outside `src/render/` and its rules files;
     - more than about one day of work for this item.
   - The trail particles that a projectile leaves are part of its look. The impact sprites and the hit numbers are
     TW6's (hit feedback).

6. **One live testing panel.** Put the testing values (the see-through minimum opacity and fade speed, the silhouette's
   colour and opacity) in `src/rules/` and read them from `ctx.rules` or the render's rules. Make them changeable live
   during play from one testing panel that the owner can open. Build the panel so that later tasks can add rows (TW3's
   camera dials). The player settings (render scale, anti-aliasing, dynamic resolution) live in Settings → Display.

7. **The budget.**
   - `gpu-release` (1920 × 1080, pixel ratio 1, 50 Pokémon, WebGL 2) passes with the new defaults: GPU p95 ≤ 4.0 ms.
   - Also report, never judged, both backends on the owner's display (3456 × 2234 at pixel ratio 2): each
     anti-aliasing option, at render scale 100 %, 75 % and 50 %, with the props fading. Report the cost of the
     projectile change (`tools/s2perf.mjs`).

8. **Frames.** Build into a private directory (`node scripts/build.mjs --out <scratch>`). Capture with `tools/cap.mjs`
   at pixel ratio 2, before and after, from the gameplay camera:
   - on the test ground (`?mesh=shapeground&shapes=1`): a prop fading in front of the Pokémon, the sky, the vignette,
     the own silhouette behind a wall;
   - one projectile of each element in flight;
   - a pixel Pokémon close up with each anti-aliasing option;
   - the range (no query).
   Look at every frame before you call the work done.

9. **Records.** Update docs/RENDER3D.md: "Pass order", "Budgets" (the new rows), "Signals (I2c)" (the silhouette),
   "Actors and effects" (projectiles), "Dev parameters" and "Look values". Record the settings in the Settings docs.

## Out of scope

- The environment's ink lines and crease light (D54 item 1: they stay).
- The pixel Pokémon (D3, D29).
- Which props fade, and when the own silhouette shows and whether it is needed (TW3).
- The ground ring, its facing mark, the team colour, the keylines on markers, the white element and the signal
  patterns (TW7).
- Where shots start, how they fly, collision, hit detection and ground effects (TW4, TW5); hit sparks and numbers
  (TW6); the flat rocks (TW8).

## Records to read

- docs/playtests/2026-12-17-test-ground.md: the owner's section 10 and section 8, "The owner's answers for TW2", and
  "What the investigation found" 8 and 10.
- D53 and D54 in docs/ROADMAP.md; D50; D16.
- docs/RENDER3D.md: "Pass order", "Budgets", "Signals (I2c)" (F125: the silhouette's block test), "Actors and effects",
  "Pokémon in the world's light (EA2a)", "Shadows (VS)", "Dev parameters", "Measuring", "Look values".
- docs/VISIBILITY.md (natural hiding: what the camera draws, apart from what a Pokémon can target).
- `src/ui/settings.ts` (the Graphics setting, D50) and its tests.

## Open questions

- **Decide now:** none.
- **Can wait:** the default anti-aliasing method, the render scale's range and steps, the dynamic resolution's floor
  and hold time, and the first testing values (the minimum opacity, the fade speed, the silhouette's opacity). Ship
  first values from the measurements and the frames. The owner tunes them live.
- **Needs play (the owner's look):** play the test ground and the range at full resolution. Look for:
  - no dots, checkers or grain anywhere in the world, the sky or the screen's edges;
  - smooth edges at each anti-aliasing setting, with the Pokémon still crisp pixel art;
  - a bush or rock between the camera and the Pokémon fades smoothly and stays recognisable;
  - projectiles look clean and smooth, with no dark border, and each attack still looks like itself;
  - the game stays smooth at the default settings.

## Gate profile

`render`. This task is drawing only: every replay scenario prints "as recorded". A moved hash is a stop.

## Stop conditions

Stop and report if:
- the owner has not approved TW1;
- the projectile work is substantial (item 5);
- the defaults do not hold `gpu-release`;
- no reliable frame-cost signal exists for dynamic resolution (item 3: build the rest, then stop and report);
- a change is needed in `src/sim/`, `src/world/` or `src/physics/`;
- a replay or `gameplayHash` moves;
- a signal registry change beyond the own silhouette's fill is needed;
- anything on the docs/PROCESS.md stop list happens.

## F-number note

Take the next free F- and D-numbers across `main` and the branches in flight (docs/PROCESS.md). On 2026-12-17 TW1's
branch held F306–F310, and `main` held D54. The next free numbers were F311 and D55.

Set the row to its end state on the branch.

## Record (task TW2, 2026-12-20, `feat/tw2-clean-picture`)

The full description of what was built is docs/RENDER3D.md "The clean picture (TW2)". This record holds the step 0
check, the measurements, the frames and the choices.

### Step 0: the brief against `main` after TW1 and TW1-R

TW1 and TW1-R (approved by the owner on 2026-12-19, D57 item 1) changed five of the files this brief names:
`src/render/three/billboard.ts` (the card's depth pull toward the camera, `iL.w`, and `world0` for the card's shade and the
x-ray's rows), `src/render/three/view.ts` (the pull passed to the batches and the x-ray), `src/render/threehost.ts` (the
lists' `pull`), `src/render/renderer.ts` (the feet lift, `edgeLift`) and `src/rules/framing.ts` (`cardDepth`). None of
them touches what TW2 changes: the fading card's twin shares the solid card's vertex stage (`cardNodes`, the pull
included), and the silhouette's composite reads the x-ray card's depth as before (the pulled depth). No adjustment
changed what the owner decided (D54).

### Measurements

Machine: Apple M3 Max, Chrome for Testing 158 in the new headless mode on the real GPU, load average 2.6 to 3.7 (other
apps running). GPU ms from the backends' timestamps (`?perf=1`), p50 / p95 over 8 s after a 3 s warm-up.

**The release gate's scene** (`tools/gpugate.mjs`: 1920 × 1080, pixel ratio 1, 54 Pokémon on the range, the camera
turning 20°/s), WebGL 2 p95, three runs each (WebGPU p95 beside it, never judged, F123):

| Anti-aliasing | WebGL 2 p95 (runs) | WebGPU p95 (runs) |
|---|---|---|
| `main` (none) | 2.30 | 2.21 |
| Off | 1.93, 2.05, 1.91 | 2.20, 2.06, 2.03 |
| FXAA | 2.17, 2.27, 2.20 | 3.33, 3.09, 3.10 |
| SMAA | 2.70, 2.69, 2.71 | 6.38, 6.33, 6.46 |
| MSAA 4× | 3.57, 3.48, 3.55 (and 3.73, 4.21 in two earlier runs) | 2.28, 2.33, 2.35 |

The default, Automatic, draws MSAA on WebGPU and FXAA on WebGL 2 ("Decided without asking" 1). The `render` profile on
`0644e69`: `gpu-release` WebGL 2 p95 2.27 ms (FXAA), WebGPU 2.33 ms (MSAA).

**The owner's display** (3456 × 2234 at pixel ratio 2: a 1728 × 1117 page at device scale 2; the same crowd and turn,
the player standing in the range's tall grass at (−12, 19.2) so the grass fades in front of the lens; never judged), GPU
p50 / p95:

| Backend, anti-aliasing | 100 % (3456 × 2234) | 75 % (2592 × 1675) | 50 % (1728 × 1117) |
|---|---|---|---|
| WebGPU, Off | 5.65 / 10.70 | 3.81 / 7.94 | 2.08 / 4.58 |
| WebGPU, FXAA | 8.58 / 14.76 | 5.80 / 12.08 | 2.69 / 6.36 |
| WebGPU, SMAA | 17.57 / 30.56 | 11.22 / 23.17 | 5.08 / 12.25 |
| WebGPU, MSAA | 6.06 / 10.70 | 4.04 / 8.76 | 2.22 / 4.66 |
| WebGL 2, Off | 3.51 / 5.43 | 2.43 / 4.00 | 1.71 / 2.74 |
| WebGL 2, FXAA | 3.94 / 5.75 | 3.35 / 4.88 | 1.95 / 2.87 |
| WebGL 2, SMAA | 4.80 / 5.49 | 3.80 / 5.60 | 2.44 / 3.57 |
| WebGL 2, MSAA | 6.41 / 6.83 | 4.53 / 5.91 | 2.75 / 3.82 |

The frame interval held 16.7 ms (p95 17.4 to 17.8) in every run: headless Chrome paces at 60 Hz. Before TW2 the scene
drew this display at pixel ratio 1 (the 50 % column's size). On WebGPU, full resolution costs about 2.7 times that; on
a 120 Hz display (8.3 ms a frame) its p95 runs over, so the render scale and dynamic resolution are the owner's levers.
WebGPU's extra post passes (FXAA, SMAA) cost far more than on WebGL 2 on this GPU (F108's pattern).

**The projectile change** (`tools/s2perf.mjs`, the range with 60 actors walking onto the player, the bot playing,
`aa=off`, 1080p): WebGL 2 p95 1.41 (`main`) against 1.24 (TW2), WebGPU 1.16 against 1.16: within the noise. Draw calls
+7 to +10 (the fading twins, the smooth effect mesh).

**Dynamic resolution, live** (not capture mode; the page at device scale 2, SMAA, holding 120 fps on headless Chrome's
60 Hz): the scale went 0.8, 0.64, 0.51, then 0.5 (the floor) over 6 s and held there. A live switch of every
anti-aliasing choice at 100 % and 67 % on both backends drew with no console error.

### Frames

`node tools/tw2frames.mjs <build>/index.html <out>` on a build of `main` (87b2559) and on the branch, at pixel ratio 2,
WebGPU. Looked at: every frame. What they show:
- **range, sky:** the sky's six bands and the vignette's stippled ellipse (and its dark dots at the top of the sky) are
  gone; the gradient and the falloff keep their colours; no banding is visible.
- **prop-1.4, prop-2.2, prop-3.2:** the range's tall grass at (−12, 17.5) between the camera and Charmander: before, a
  screen door of dots; after, smooth blades at the testing opacity, each still readable. The test ground has no prop of a
  fading role (its cover boulder is `rock`), so the range stands in for it.
- **silhouette-slab:** before, a checker of the own colour and white with a hard dark edge; after, a smooth
  semi-transparent fill in the own colour with a soft dark keyline. The card's own staircase outline is the sprite's
  pixel art (D3).
- **fx-rows:** every element's projectile and trail particles: before, pixel pictures with dark borders; after, smooth,
  no border, each with its own shape and colours (Ember's flame, Bubble's sheen, the leaf's rib, Thunder's bolts, the
  shard's facets, the psychic orb, the ghost's eyes). The cobbles behind the rows stay pixel art (F321).
- **fx-ember:** the own card fading at the lens's keep-out, a smooth alpha (F310's dither gone).
- **aa-off, aa-fxaa, aa-smaa, aa-msaa:** at pixel ratio 2 the pixel Pokémon stay crisp under all four; FXAA and SMAA
  soften a card's texel edges by about one device pixel (visible only zoomed in); MSAA leaves them alone.
- **MSAA with the ink pass's normal target and the silhouette's depth reads** (brief item 2): the `aa-msaa` frames on
  both backends (`--backend webgl` and the default WebGPU) draw the ink lines and the crease light on the terraces and
  walls as `aa-off` does, with no missing or doubled line; `tools/three-signal.mjs --query aa=msaa` passes 32 of 32 on
  both backends (the silhouette behind a wall 3600 pixels, behind a fading prop 0), as Automatic does on WebGPU.
- The sprite atlas, the frames before and after, and the measurement scripts are local (scratchpad); the frames are
  not committed (the sprite licence, as the HUD mock-ups).

### Found by the review, fixed (round 1)

- Tests for the D10 choices that had none: `tests/cleanpicture.test.ts` pins the see-through's easing (one frame moves
  `1 − exp(−dt·fadeSpeed)` of the way; the first frame, a jump over 4 m and fade speed 0 land at once; the testing
  values reach the uniforms), which atlas each effect draws from (every `ELEMENT_FX` kind smooth, the hit impacts and
  the bodies pixel art), no screen-space dither, stipple or checker in `src/render/` but the shadow mask's, and the scene
  canvas's `image-rendering: auto`.
- RENDER3D "Pass order" and "Actors and effects" updated; the MSAA evidence above; a comment's heading reference.

### Found by the review, fixed (round 2)

- The pattern scan missed a two-step pattern (`const px = floor(screenCoordinate.xy)`, then `mod(px, 2.0)`): the way the
  own silhouette's checker was written. It now also flags a modulo of a name taken from `floor(screenCoordinate…)` in
  the same file; run on the shaders of `main` 87b2559 (from git) it finds the removed checker (passes.ts), the screen
  door (worldmat.ts), the stippled rim (effects.ts), the sky's bands (view.ts) and the card dissolve (billboard.ts), and
  on the branch only the shadow mask's dither. `SIGNALS['own-silhouette'].pattern` is pinned at `fill`.

### Found by the gates, fixed

- The three.js side file bundles its own copy of `src/rules/picture.ts`, so the testing panel's edits never reached the
  scene (`three-signal` set the silhouette's opacity on the page and found no change). The host now hands the page's
  object to the scene (`ThreeHost.picture`).
- FXAA and SMAA ran over the finished frame and moved two signals' stroke colours (`three-signal`, WebGL 2: the
  objective and hazard marks). They now run over the graded frame and the silhouette, before the signal composite; a
  signal smooths its own edges (Q23 point 6).

### Decided without asking (D10)

1. **The anti-aliasing default is Automatic: MSAA on WebGPU, FXAA on WebGL 2.** Alternatives: one method for both
   (MSAA ran 3.5 to 4.2 ms p95 on WebGL 2 against the 4.0 ms budget, one run in five over; FXAA on WebGPU costs +1 ms
   at 1080p and +3 ms at the owner's resolution, where MSAA costs +0.1 to +0.4). Automatic is the best smoothing that
   holds the budget on each backend, from the measurements above; it is a fifth choice beside the four methods, so the
   owner can pick any method. Pinned by `tests/picture.test.ts`; `gpu-release` judges it.
2. **The render scale's steps: 50 %, 67 %, 75 %, 85 %, 100 %.** Below 50 % the 1080p picture is a blur; above 100 % costs
   with no visible gain at pixel ratio 2. Pinned by `tests/picture.test.ts`.
3. **Dynamic resolution's controller** (`render/dynres.ts`): the frame interval as the signal (the GPU timers run only
   with `?perf=1` and miss a CPU-bound frame, F304); a 30-frame window, a cut when its 75th percentile runs 15 % over the
   budget (by the square root of the miss, at most a fifth), a probe of +0.05 while every frame holds within 5 %, the
   hold between changes (1.5 s, a testing value), and a doubled wait after a probe that misses (up to 8×). Floor 0.5 (a
   testing value). Pinned by `tests/picture.test.ts` (it cuts, holds the floor, probes back to the player's scale, ignores
   gaps, changes at most 20 times a minute on a GPU on the edge).
4. **The see-through's first values:** minimum opacity 0.4 (the old screen door kept 50 % of the pixels; a little lower
   reads as clearly see-through), near the lens 0.3 (the near-lens zone covers most of what stands between the camera
   and the Pokémon at today's close camera, so 0 would make every bush vanish, against "Keep the object recognizable";
   a prop at the lens then veils the view at 30 %), fade speed 8 a second (about 0.12 s), soft edge 0.3 m. The owner
   tunes them live (testing panel).
5. **How a prop fades: a twin mesh, not a transparent prop.** Alternatives: making every prop material transparent
   (each prop would lose its place in the opaque pass, its fading part would still write depth, so the silhouette and
   the ink would treat it as solid, and the normal target would take a blended normal), or alpha-to-coverage (smooth
   only with MSAA). The twin draws only what fades, with no depth; it costs a draw call per prop mesh near the lens, and
   on the range one per merged dressing mesh (within the noise above).
6. **The fade speed follows the line, not each prop.** The fade's inputs (the lens, the Pokémon's feet and sight point)
   follow their targets at `fadeSpeed`; a jump over 4 m is taken at once. Props are merged into chunks with no identity
   in the shader, so a fade per object would need a new system; following the line gives a fade over time where a prop
   comes into the way or leaves it. A fast turn sweeps the line across the props between, briefly.
7. **The silhouette's first values:** opacity 0.55, the own team colour; its edge smoothed over 3 × 3 device pixels; the
   keyline soft, two CSS pixels wide.
8. **The projectiles: the same cards, smooth pictures** (D54 item 5, "Investigate first"): not a substantial redesign
   (no new drawing system, tool, asset pipeline or dependency; inside `src/render/`; under a day). Brawl's projectile
   gets its own kind, `blow`, so the hit impacts keep theirs (TW6). The bodies stay on the pixel atlas (TW8, F321).
9. **Particles and ground overlays:** a pixel sprite's fade is its alpha; a joined overlay's rim fades over 0.5 to 0.72 of
   its reach (the stipple's band).
10. **The testing panel is the tuning panel's "Testing values"** (`` ` ``), its rows data in `src/rules/picture.ts`
    `TESTING_ROWS` (a number on a slider or a colour), not saved; TW3 adds its dials there.
11. **The scene's canvas is filtered up, not in pixel steps**, at a render scale under 100 % (`canvas#scene3d`
    `image-rendering: auto`; the page's rule for every other canvas stays `pixelated`).
12. **FXAA and SMAA run before the signals**, not over the finished frame: the signals keep their exact colours (the
    signal check) and smooth their own edges; the brief's "the UI and reticle sharp" holds the same way.

### Not changed, and why

- The environment's ink lines and crease light (D54 item 1): unchanged; the ink pass's neighbours are one CSS pixel
  away at every pixel ratio, so a line keeps its width on screen.
- The pixel Pokémon (D3, D29): their cards keep crisp texels (MSAA leaves an alpha-tested card's edge alone; FXAA and
  SMAA soften it slightly: "Frames").
- Which props fade, and when the own silhouette shows (TW3); the ground ring, its keyline, the team colour and the
  signal patterns (TW7); where shots start and how they fly, their collision and ground effects (TW4, TW5); the hit
  impacts and numbers (TW6, `impact` and `impactBig` keep their pixel pictures); the bodies' pixel sprites, the range's
  cobbles among them (TW8, F321).
- The Pokémon's cast-shadow mask keeps its ordered dither (`billboard.ts maskShadowNode`): it does nothing at the
  shipped cast strength 1, as the brief says.
- No test pinned the checker (`own-silhouette`'s pattern changed in `src/rules/signals.ts` with no test to follow);
  `tools/three-signal.mjs` counted the checker's colours and now sets the fill's opacity to 1 and counts the own
  colour (the same pass marks).
