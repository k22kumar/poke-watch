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
