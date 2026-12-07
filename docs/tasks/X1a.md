# X1a: the cutover, the 3D range becomes the game

**Type:** production implementation. A player feels the change, so the report carries a feel check.

**Written:** 2026-12-07, main facfa7e (`/design`). The code facts below were read on facfa7e.

**Assumes:**
- D46 (2026-12-06): the owner's go for the cutover ("yep confirmed 3d is better"); answer 1 "Today's look for now";
  answer 2 "Collision first" (PC-P merged at facfa7e).
- D50 (2026-12-07, this brief's owner answers): the graphics setting; the start hitch fixed by SM-D, after X1a; the order
  X1a → SM-D → X1b.
- D1, D2 (determinism), D4 (the fixed views retire at X1a), D8 (the tile game is frozen test ground until X1b), D9 (the
  cutover is the training range; Hold leaves `MODES` until G2b), D10, D11 (`lowpoly`), D12 (one fixed time of day), D15
  (the range's inert stations; the pond keeps swimming), D26 (natural hiding by default), D31 item 7 (the cutover does
  not wait for the natural range; the range's replays are re-recorded again when G1d lands), D32 (the shape switch stays
  off until the owner signs off the shape yard), D47 (Chrome only), D49 (the collision budget at a realistic crowd).
- docs/WORLDGEN3D.md Q22.4 (targets and tests anchor to markers), Q22.7 (the range scenarios are re-scripted against the
  markers and re-recorded at X1a), Q19 (the stop on a moved `gameplayHash`), CL-Q10 and CL-Q11 (shots from the eye: F51).
- docs/tasks/G1a.md "D10-9" (the range emits a named marker at every target place; X1a re-scripts the targets).
- `docs/DESIGN.md` Systems rows: The training range, Aim and shooting, Camera, Hold, Rendering and look, Pokémon
  collision.

## Goal

Open the site with no parameter, and the game is the 3D range on the 3D stack: Rapier physics, the navmesh, the
generated range (`authored:range`), the three.js scene, Pokémon collision, and shots launched from the eye. The range has
a new replay baseline, and the mesh world has its own perf and stuck baselines.

The owner's words: "yep confirmed 3d is better" (2026-12-06). "Today's look for now". "Collision first".

## Today

On main facfa7e:
- The page turns the 3D stack on only by URL. `?mesh=range` forces Rapier, the navmesh and the three scene
  (`src/main.ts:65-81`), injected as rule overrides in `startRun` (`:357`). Boot fetches Rapier, recast and the three
  side file only when their flag is on (`:658-707`).
- `src/rules/defaults.ts` holds the tile defaults: `world.source 'tiles'`, `physics.engine 'tiles'`, `nav.engine 'flow'`,
  `aim.viewSight false`. The page sets no `aim.viewSight`, even on `?mesh=range`.
- 51 test files that call `createRun` rely on those defaults. If the defaults flipped, the 10 base scenarios would move,
  the single-flag runs (`-rapier`, `-navmesh`, the perf-sim flags-off reference) would throw (a mesh world needs both
  flags, `src/sim/run.ts`), and the stuckwatch and navwalk "flag-off" runs would become 3D runs.
- The title makes a pre-paint run and an `attract` backdrop run with `createRun` and no overrides, never disposed, and
  `paintNext` makes another every 250 ms (`main.ts:764-792`). The attract orbit writes only x and z (`main.ts:543`). The
  roster grades heroes with `defaultRules` (`main.ts:223`).
- The fixed views: Settings → Display → Camera offers Chase, Classic, Steep and Wide (`src/render/camera.ts:16-24`,
  `src/ui/ui.ts`), `?cam=` picks one (`main.ts:672`), and "Screen shake (fixed views)" is a setting. On the three scene the
  fixed views still drive the lens (F106).
- Settings → World (Regions, Map, Map seed) and a saved `settings.map` choose tile maps. A saved map loads the habitat
  target set, whose anchors fall back to the spawn on a mesh world (`src/sim/targets.ts:27-30`).
- `MODES` is `[RANGE, HOLD]` (`src/mods/index.ts:71`). On a mesh world Hold never opens (`MeshWorld.hab` is null).
- No Settings entry for the renderer exists (F107). The backend is WebGPU where the browser has it, WebGL 2 elsewhere;
  `?backend=webgl|webgpu` forces one (`src/render/three/backend.ts`).
- No replay scenario and no perf or stuck gate runs on the generated range. The 16 scenarios run the tile range, the
  habitats and the locations; the `-3d` pair runs tile maps through the adapter on both flags. Tracks are scripted in
  tile coordinates with helpers that read `W.map`, which is an inert stub on the mesh world. Targets anchor only to
  `spawn`, `contest`, `stageA` and `stageB` (`src/rules/targets.ts`). The range writes `target-1` to `target-4` at
  `RANGE_TARGETS`' spawn offsets (`src/rules/maps/range.ts:27`).
- perf-sim plays the tile meadow arena (`perf-sim-3d-50` is judged there). stuckwatch has `mesh:<map>` (it forces
  `shapes: true`); no gate runs `mesh:range`.
- `tests/browser/range.py` checks the 3D range only with `--query mesh=range` (gate `range-3d`). `range-three` and
  `three-signal` open the tile range on the three scene.

## Scope

1. **The shipped rules.** Add one constant in `src/rules/` that holds the shipped game's rule overrides: Rapier, the
   navmesh, `world.source = 'mesh'`, `world.map = 'range'`, `aim.viewSight` on. Add a pure function from URL parameters
   to rule overrides, with a Node test: no query gives the shipped rules; `?tiles=1` gives today's page (the tile game).
   The page, the new scenarios, the new gates and the roster grading read the constant.
   - Keep `src/rules/defaults.ts` as it is. X1b deletes the flags and their off paths, and the defaults become the 3D
     stack then (D8: no churn in tile-only code). Record this as a D10 choice, and add a dated note to
     docs/OVERHAUL_3D.md "Migration rules": the flags are on at the page at X1a; the rule defaults change with the flags
     at X1b.
   - `?tiles=1` is a dev parameter only. It opens the frozen tile game for the tile browser gates until X1b deletes it.
     The old URL flags (`?mesh=`, `?physics=`, `?nav=`, `?render=`) keep working.
2. **Boot.** Fetch Rapier, recast and the three side file in parallel, under the loading bar, before the first
   `createRun`. If the browser has no WebGL 2, or a fetch fails, show a plain message on the page. Never fall back to the
   tile game (D8).
3. **The graphics setting (D50).** The owner's words: "Add Automatic (default) and Compatibility mode (WebGL 2) under
   Settings → Display. Remember the choice and apply it on page reload. Keep ?backend=webgl as a recovery option that
   overrides the saved preference if the player can't reach Settings."
   - Automatic is today's pick (WebGPU where the browser has it). Compatibility forces the WebGL 2 backend.
   - Save the choice with the other settings. Apply it at the next page load, and say so beside the setting.
   - `?backend=` overrides the saved choice.
   - Tests pin the load, the save, the default and the override order.
4. **The title.** The attract backdrop plays on the 3D range, on a fixed path or at a landmark marker, with heights from
   the world (not an x and z orbit). Keep one backdrop run, and dispose it when it is replaced or a match starts. On the
   3D page make no pre-paint run and no `paintNext` (tile stage painting does nothing on the three scene). Add a Node
   test: a run made after another run on the same map hashes the same as a fresh run (watch the generator cache in
   `src/world/gen/` and the navigation clocks).
5. **The fixed views retire (D4).** Remove the Camera choices (Classic, Steep, Wide) and the "Screen shake (fixed views)"
   setting. Ignore `?cam=` (a console warning). A saved fixed view migrates to the 3D camera. The 3D lens no longer reads
   them. Leave the tile renderer's fixed-view code in place: X1b deletes it.
6. **Hold leaves `MODES` (D9).** `MODES` becomes `[RANGE]`; `?mode=hold` opens the range. Tests keep importing `HOLD`
   directly until X1b.
7. **Settings → World goes from the 3D page.** It only chooses tile maps, which stop shipping (D9). Hide the section and
   ignore a saved map on the 3D page. Without `?tiles=1`, the tile-only parameters (`loc`, `map`, `world`, `stage`,
   `stageTime`, `tp`, `cam`) print a console warning and change nothing.
8. **Targets on markers (Q22.4).** Add a `marker` anchor kind (by name) and `MESH_TARGETS.range`, with patrol paths
   relative to their marker. A missing marker name throws at `createRun`. A test pins that the resolved places equal
   `RANGE_TARGETS`' spawn offsets. The tile range does not change.
9. **F137, first and in its own commit.** Move the replay aim bot's lens to `followDistance` (`scripts/lib/aimbot.ts`).
   Re-record `range-mewtwo-viewsight`, `range-charmander-3d` and `gorge-hold-3d` once, named in the commit.
10. **The new range baseline (Q22.7).** Add `range-charmander-mesh`, `range-caterpie-mesh`, `range-tauros-mesh`,
    `range-mewtwo-mesh` and `range-swap-mesh` on the shipped rules and `MESH_TARGETS.range`.
    - Script each track as a chain of named markers and stations (stair foot, stair top, station). A track never reads
      `W.map`, `W.half` or `W.hab`, and makes no navmesh query at run time. Station names survive G1d's re-record.
    - Coverage: keep each tile twin's needs, except `cells` and `tileBurn` on `range-charmander-mesh` (the grass's
      burning is inert until I4, D15; name this in the commit). Add `contacts`, `eyeCasts` and, on one track, `swimTicks`
      (the pond's swimming ships, D15).
    - If swap fails on the mesh world for a reason outside X1a, open an F-row and keep `range-swap` until X1b.
    - The 16 existing scenarios stay as recorded, apart from item 9. The `-mesh` ids may be renamed at X1b: the hash does
      not read the id.
11. **The mesh-world perf and stuck baselines.**
    - perf-sim takes `mesh:<map>` as an argument (as stuckwatch does). A new judged gate runs `mesh:range` at
      `REALISTIC_CROWD` (50) with `--aim` and viewSight on, min of 3: p95 ≤ 2 ms, p99 ≤ 3 ms. The 500 run on the mesh is
      a reported benchmark, never judged. `perf-sim-3d-50` stays on the meadow until X1b.
    - A new stuckwatch gate runs `mesh:range` on both flags: seeds 1–3, both partners, an empty known list, on the
      shipped `shapes` setting (or show that `shapes: true` gives the same range hash). Record one run on seeds 1–5 as the
      baseline.
    - Add both gates to the `world`, `movement` and `nav` profiles. Write their numbers into CLAUDE.md "Commands".
12. **The browser gates.**
    - `range-3d` runs `range.py` with no query: the shipped page. With no query, `range.py` asserts that Rapier loaded
      and the physics engine is `rapier`; recast loaded and the navigation engine is `navmesh`; the world source is
      `mesh` and the model is `authored:range`, with colliders; and the three scene draws the range's builders. Its
      other checks stay (title, hero pick, fire at a dummy, a Breakthrough, no console errors).
    - A new site gate stages `site/` as `.github/workflows/deploy.yml` does, serves it over HTTP under a Pages-style
      subpath (for example `http://127.0.0.1:<port>/poke-watch/`), and runs the same no-query checks there.
    - `range-three` and `three-signal` add `tiles=1` and stay as they are until X1b.
    - **The GPU release gate.** On the shipped page at 1920 × 1080 with 50 Pokémon on the range, the WebGL 2 backend's
      GPU p95 is ≤ 4.0 ms (the rule of docs/RENDER3D.md, on its baseline backend). It runs in Chrome's new headless mode
      on the real GPU (`channel: 'chromium'`). It prints the WebGPU number beside it, never judged (F123). Add it to the
      `render` profile (and so `full`).
13. **F153.** The page's height reads without a reference height take the ground, so a damage number or a particle over
    a covered space stands on the ground, not on the roof.
14. **F100.** Report CL-Q9's fade rate on the 3D range (the 5.5 % line while moving), split as CL-Q9 says.
15. **Node against Chromium.** Extend `scripts/worldhash.ts` to compare one mesh scenario's end hash in Node and headless
    Chromium if that takes under half a day. Otherwise open an F-row.
16. **Docs.** Fix only the sentences that become false: CLAUDE.md (the overview's "flags that default off", the perf
    baselines, the merge check, the Hold URL), README, docs/RANGE.md, docs/RENDER3D.md (the flag sections, the dev
    parameters with `tiles=1`, the graphics setting), docs/CAMERA.md, docs/CONTROLS.md, docs/TESTING.md, tools/README.md,
    and the dated note in docs/OVERHAUL_3D.md "Migration rules". DESIGN rows get facts only: no status changes without the
    owner's word. Add to the X1b row: delete `?tiles=1` and fold the shipped constant into the defaults. Broad rewrites are
    X1c's (F33, F101).

## Commit order

1. F137 (item 9), with its named re-record.
2. The shipped rules, the URL function and their test (item 1).
3. The page: boot, the graphics setting, the title, the fixed views, Hold, Settings → World (items 2–7).
4. Targets on markers (item 8).
5. The new scenarios and their recording (item 10).
6. The gates (items 11, 12), then F153, F100, the Node-against-Chromium check (items 13–15).
7. Docs and records (item 16).

## Named test changes

These assertions change by recorded decisions (docs/PROCESS.md "Tests"):
- `tests/sim.test.ts:94-95`: `MODES` is `['range']` (D9); the `TITLE_MODES` message no longer names the Hold URL.
- `tests/settings.test.ts:30-31`: a fixed view the player saved (`classic`, `wide`, `steep`) migrates to the 3D camera
  (D4); `chase` is kept.

Every other test change is additive.

## Out of scope

- Deleting tile code (X1b).
- I4's inert stations (the grass's burning, the breakable and timed-hazard stations; D15).
- The shape switch (D32).
- The look picks F156 and F171 (D46: today's look as stand-ins).
- The natural range (G1d).
- The lens (F184, SM-A to SM-C).
- The match-start hitch (F186): SM-D, directly after X1a (D50).
- F185 and F187: listed as known gaps in the report.
- Changing which backend Automatic picks (the renderer is on the stop list).
- Charged moves (CM), F270, F91.
- Broad doc rewrites (X1c: F33, F101).

## Records to read

- docs/ROADMAP.md: rows X1a, SM-D, X1b; D8, D9, D15, D46, D49, D50; F51, F100, F107, F123, F137, F153, F184–F187.
- docs/OVERHAUL_3D.md: "Migration rules", "World (G1a)", "Actors (I1c)".
- docs/WORLDGEN3D.md: Q22 (items 4 and 7).
- docs/tasks/G1a.md: "D10-9".
- docs/RENDER3D.md: "The 3D range (G1b)", "Dev parameters", the budget rule.
- docs/RANGE.md: "The 3D range".
- docs/CAMERA.md; docs/COLLISION.md "Cost".
- docs/PROCESS.md; docs/TESTING.md.

## Open questions

- Decide now: none. D50 answered the two that blocked.
- Can wait: none.
- Needs play (the feel check's "what to look for"):
  - Shots leave from the Pokémon's eyes. A Pokémon whose eyes are below a wall's top cannot shoot over it, even when
    the crosshair sees the target (F51).
  - The title backdrop on the 3D range.
  - The graphics setting: Compatibility after a reload, and `?backend=webgl` over a saved Automatic.
  - Solid Pokémon on the range (D46 answer 2).
  - The known hitch at every match start, until SM-D (F186).

## Feel check (in the report)

Under `## For you to do`: open the built site with no parameter (served, since it fetches `art/`, `music/` and the side
files), pick Charmander, and play the range. Give the "what to look for" lines above.

## Gate profile

`full`. `holdplay` may be "not built yet" (G2b writes it). Nothing else may be skipped: the browser gates and the GPU
release gate are required. The new gates (items 11 and 12) are X1a's to build.

## Stop conditions

Stop and report if:
- a scenario hash moves, apart from item 9's named re-record;
- `MESH_TARGETS.range` moves a mesh-range test or the worldcheck golden;
- a `-mesh` scenario misses a coverage need other than the two D15 removes;
- the mesh range at 50 Pokémon fails the perf bar;
- stuckwatch finds a TRAPPED on `mesh:range` (adding a known site needs the owner);
- the GPU release gate fails (WebGL 2 at 1080p with 50 Pokémon over 4.0 ms p95);
- a browser gate or the subpath site gate fails;
- the work needs tile-only code beyond the page switch and `?tiles=1`;
- Node and Chromium hashes differ (if measured);
- `dist/index.html` exceeds 3 MB;
- anything on the docs/PROCESS.md stop list.

## Lanes

Sim and render: `src/main.ts`, `src/ui/`, the scenarios, the targets, the gates. Never run it beside another sim task.
Before starting, preview conflicts with any running render task (`git merge-tree --write-tree --name-only`). SM-D starts
after X1a merges (D50).

## F-number note

At writing time the next free numbers are F272 and D51 (D50 is this brief's). Check again across `main` and the
branches in flight when the task writes rows (docs/PROCESS.md "F-numbers and D-numbers").

Set the row to its end state on the branch.


## Record (2026-12-07)

Branch `feat/x1a-cutover`, from main `be64132`. Commits in the brief's order: F137 (`e7f91dc`), the shipped rules
(`70cedbd`), the page (`0a393c6`), targets on markers (`5081470`), the mesh scenarios (`24ee7ea`), the gates
(`5a2847c`), F153 (`2bb5034`), F100 (`d7a730a`), Node against Chromium (`053c5ec`), the docs and records (`908f7dd`,
`ee4adea`), then review round 1's fixes.

### Deviations from the brief

1. **F137 moved one scenario, not three.** `range-mewtwo-viewsight` moved (its end hash) and was re-recorded.
   `range-charmander-3d` and `gorge-hold-3d` run without `rules.aim.viewSight`, so the aim bot keeps its fixed 4.5 m lens
   there and they print as recorded.
2. **`eyeCasts` is on three of the five mesh tracks.** Caterpie's and Tauros' kits are melee and launch nothing from the
   eye; the Charmander, Mewtwo and swap tracks carry it.
3. **`swimTicks` needed a swimmer.** None of the four heroes swims (no Water type, no Surf), so `range-swap-mesh` takes
   Totodile in its twin's Tauros slot (F273).
4. **The mesh range's stuck gate uses the shared known list** (`tests/fixtures/stuckwatch-known.json`), not a new empty
   file: `tests/gates.test.ts` holds every stuckwatch gate to that file. It lists no site on the range, so for
   `mesh:range` it is empty, and adding one still needs the owner.
5. **`gpu-release` runs in the parallel phase's browser group**, one browser gate at a time, not alone after it:
   `tests/gates.test.ts` holds every browser gate there. It measures GPU time from the backend's timestamps.

### Decided without asking (D10)

1. **The shipped rules' home:** `src/rules/shipped.ts` (`SHIPPED_RULES`, `shippedRules()`, `pageSetup`). `pageSetup`
   takes the authored maps as a small catalogue (`has`, `needsShapes`, `ids`), so `src/rules` imports nothing from
   `src/world/gen`. Covered by `tests/shipped.test.ts`.
2. **The 3D page's run gets no worldgen overrides** (none applies to a mesh world), so the page's run, the `-mesh`
   scenarios and the gates build the same run. The tile page keeps its code path unchanged.
3. **Boot:** the tile `Renderer` is made first; Rapier, recast and the three side file then load with `Promise.all`,
   together filling the loading bar's first fifth (each engine a third of it). WebGL 2 is tested with a throwaway canvas.
   A failure throws a `BootFailure`, which the page shows as a plain box with a sentence per cause; any other error keeps
   the old stack box. Covered by the gate `boot-3d` (`tools/bootcheck.mjs`, review round 1): with Rapier's wasm, recast's
   wasm or the three side file refused, and with WebGL off, the box shows its sentence and no run, no title and no tile
   game starts; with nothing refused the page boots.
4. **The graphics setting's plumbing:** `settings.graphics` (`auto` | `compat`); the page sets `backend` on a copy of its
   URL parameters for the three view, so the page/side contract (`src/render/threehost.ts`) does not change. Covered by
   `tests/settings.test.ts`.
5. **The title's backdrop** (the brief's "at a landmark marker"): the Pokémon at the map's landmark marker (the range's
   `landmark-target-field`, in the firing field; the spawn marker on a map without one), its height from the world,
   never stepped, the camera turning 0.08 rad/s round it (about 80 s a turn). Freed when a match starts, made again on
   quit. The alternative was the brief's fixed path (it needs stepping, or writes x and z only, as before). Review round
   1: the first build stood it at the spawn marker, which is not a landmark. Covered by `tests/runreuse.test.ts` (a run
   after a backdrop and an earlier match hashes as the fresh one); its look is a needs-play line.
6. **Hold:** `MODES` is `[RANGE]` on every page, the tile game's too; `?mode=<not a mode>` opens the range with a
   console warning.
7. **The marker anchor's shape:** `from: 'marker'` with a `marker` name field (the anchor kinds stay strings).
   `RANGE_MESH_TARGETS` has the id `range-mesh`. Covered by `tests/meshtargets.test.ts` (the places, and 600 ticks with the
   same hash as the offset set).
8. **F137's outline:** the size class's assumed outline (`classOutline`, as `scripts/rigstats.ts` does in Node), the
   Pokémon's law row; the shoulder stays 1.25 m. Decoding every sprite's atlas in `npm test` was the alternative.
9. **The mesh tracks:** chains of stations and named markers; the terrace stairs' foot and top are offsets from the
   terrace station (the model names no point on a link). The swap track brings Totodile in by holding Tag and pressing
   its reserve's fire button with no fire held (`tagIn`). Timings were set by running each track and reading its path
   and coverage.
10. **perf-sim `mesh:<map>`** merges `SHIPPED_RULES` with the map; it needs `--physics rapier --nav navmesh`.
11. **stuckwatch `mesh:<map>`** turns the shape switch on only for a map with shape objects, so the range plays the
    shipped setting and the shape test ground plays as before.
12. **The site gate's server:** a Node HTTP server serving the staged copy under `/poke-watch/`, 404 outside it; any
    request it cannot serve fails the gate.
13. **F153's rule:** a page effect with no height of its own takes the surface at or below the player's feet on a mesh
    world, and the highest surface where the ground there stands above the feet. The probe that chose it: with the feet as
    reference a raised block or the terrace read 0.60 m (the ray starts inside the solid), so the highest surface takes
    over there. Covered by `tests/ground.test.ts`. Where it applies: the renderer's event effects (a reaction's label and
    snow, a smite, a strike's burst, a chain, a shove's word, a move's name), a steam zone's snow, and the signal marks
    that pass no reference (the objective, the hazard warning, area and transient telegraphs); a fast body's dust takes
    the body's own height, as its sprite does (review round 1). Left on the highest surface on purpose: the aim's ground
    point (`chaseAim`, the sim's aim input), the rain and the ambient particles (they fall from above every roof). Tile
    only, unchanged: the cell overlays and the tide sheet.
14. **rigstats on a mesh world** builds its probe's prop index from the model, as the page's rig does.
15. **Node against Chromium:** `scripts/worldhash.ts` bundles the scenario module with Rapier and recast loaded as the
    page loads them and the Node test setups stubbed; the default scenario is `range-charmander-mesh`. It is run by hand,
    as before (no workflow runs it).

### Numbers

- Replays: 21 scenarios; the 16 old ones as recorded apart from `range-mewtwo-viewsight` (end `8fb800ac`).
- `perf-sim-mesh-50`: min of 3, p95 0.197 ms, p99 0.258 ms. `perf-sim-mesh` (500, reported): p95 1.686, p99 1.899 ms.
- `stuckwatch-mesh`, seeds 1–5 (the baseline): 0 TRAPPED; 15 player episodes, all Feraligatr pinned in a crowd of about
  100 with every heading free (F270); 0 enemy episodes over 9,389 enemy-seconds.
- `gpu-release`: WebGL 2 GPU p95 1.90 ms at 1920 × 1080 with 54 Pokémon on the range (50 spawned, the 4 targets);
  WebGPU 2.03 ms, reported. The number moves between runs: in the gate runner's parallel phase, beside CPU-heavy gates,
  the implementer's runs gave 1.77 / 1.93 and 1.74 / 2.03 (WebGL 2 / WebGPU), the reviewer's 2.65 / 4.55; every one
  under the 4.0 ms bar on WebGL 2.
- F100: fade while moving 4.4 %, stationary 0.1 % (F272).
- Node v24.21.0 against HeadlessChrome/158.0.8127.18: `range-charmander-mesh` equal at every checkpoint and the end.
