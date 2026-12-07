# Verification tools

Headless-Chromium scripts used to check the build. None opens a window by default: the GPU tools (`three-signal`, `three-actors`, `range3d`, `vischeck`, `looksheet`, `signalsheet`, `endgrain-frames`, `s2perf`, `stutter`) run Chrome's new headless mode on the real GPU, and take `--headed` for a visible window (docs/TESTING.md "Browsers"). Each takes the path to `dist/index.html` (or a private build: CLAUDE.md; it needs its `art/` and `music/` beside it); they import `playwright`, which is not a project dependency: run `npm i --no-save playwright` first (the Python scripts in `tests/browser/` need Python's `playwright` package at the same version).

The page fetches its Pokémon art and music (docs/ROADMAP.md "Item 3: A1 plan"), so the scripts that open it from `file://` launch Chromium with `--allow-file-access-from-files`. `pokewatch.ready` waits for a `?go=1` match's art; `pokewatch.loading` is true while art is in flight (a match started from the menus, or a species `pokewatch.spawn` asked for), and `pokewatch.advance` steps nothing while a match's art is loading: `cap.mjs`, `sizecap.mjs` and `range.py` wait for it.

`vischeck.mjs` (task VR, docs/VISIBILITY.md) checks natural hiding on the 3D range: `node tools/vischeck.mjs <index.html> <out dir> check [--eye]` slides the range's Snorlax out from behind a wall and prints `ok`/`FAIL` lines (the `vis-3d` gate); `same --ref <other index.html>` compares the `?vis=eye` frames with another build's; `wall` captures Snorlax's card against a wall.

### Python checks

`tests/browser/*.py` need Python's `playwright` at the Node package's version, pinned in `tests/browser/requirements.txt`. Once, from the repo root:

```bash
npm i --no-save playwright                                  # the Node tools (tools/*.mjs)
python3 -m venv .venv                                       # .venv/ is gitignored
.venv/bin/pip install -r tests/browser/requirements.txt
npx playwright install chromium                             # only if the Chromium build is not downloaded yet (both share it)
```

The merge check is `.venv/bin/python -I tests/browser/range.py <html> <outdir>`: title, Training range, a featured hero, fire at a dummy and see its health drop, then Caterpie's Breakthrough on a held F, in capture mode, with screenshots; it exits 1 on any failed step or console error. With no query it checks the shipped page (task X1a): that Rapier and recast loaded at boot and the run uses them, that the run plays the generated 3D range (`authored:range`, with colliders), that the three.js scene draws it through its builders, and that shots launch from the eye. `--query` (any URL parameters) adds to the page's query: `--query tiles=1` opens the frozen tile game (until X1b), where `physics=rapier` adds the check that the run asks Rapier, `nav=navmesh` that the run built its navmeshes (task I3) and `mesh=range` the 3D range's checks. The first argument may be an `http://` address: `node tools/sitecheck.mjs <build dir> <outdir> [--python <path>]` stages the build as the deploy workflow does, serves it under `/poke-watch/` and runs the check there (gate `site-3d`). The GPU release gate is `node tools/gpugate.mjs <build dir>/index.html` (gate `gpu-release`): the shipped page at 1920 × 1080 with 50 Pokémon on the range in Chrome's new headless mode on the real GPU, WebGL 2 GPU p95 ≤ 4.0 ms, WebGPU printed beside it.

Scenes and tools from before the hero-shooter pivot were deleted at its merge check (the level-up, boss, card-tray, recruit, squad and swarm scenes, `menus.py`, `play.py`, `phase7scenes.json`, `squadscenes.json`, `traycheck.mjs`). A `go=1` query with no `loc` or `world` now starts the training range on the range arena.

In the game itself, `?perf=1` adds the dev frame-time overlay (`src/ui/perfhud.ts`): frame-interval percentiles, the worst frame of the last 5 s and its age, sim / render / HUD CPU time, sim ticks per frame, mouse-look gaps (frames with no look movement while the mouse moves), main-thread long tasks over 50 ms (PerformanceObserver `longtask`, Chrome: the last 5 s, and the session's count, longest and age of the last; a browser extension's content script counts too, which is how the Ghostery click stall shows) and heap drops. Without the query it is never built.

| Script | What it checks |
|---|---|
| `cap.mjs <html> <scenes.json> <outdir> [filter]` | Deterministic screenshots of seeded scenes (`scenes.json` environment, `camscenes.json` camera presets, `uiscenes.json` menus, `anim.json` attack and faint strips) |
| `cap.mjs … chasescenes.json` | Third-person captures: explore (turned), combat (see docs/THIRD_PERSON.md) |
| `cap.mjs … chasecheck.json` | Third-person camera regression set: idle stability, turning, walking, sizes, combat, damage, cave, terraces, snow, under a deck; `stress-*` scenes measure elevation, frame steps and zoom over long fights, turns and cave walks in the page |
| `cap.mjs … camframescenes.json` | Third-person composition (docs/THIRD_PERSON.md "Composition"; written by `node tools/camframescenes.gen.mjs`): ten species on open ground idle, strafing, reversing, firing, hurt and looking up and down; four at 1280 × 720 with the move bar's box (the HUD is laid out in pixels: judge it there, not in the 640 × 360 scenes); a wall behind, beside and in a corner; a deck; forest and cave walks; frame strips across a 0.5 m step both ways; a target fired at. Every shot is followed by `pokewatch.renderer.subjectBox()`: the drawn frame's box on screen, its depth in the keep-out around the crosshair and its dissolve. A scene's `input` is in world axes, not the camera's |
| `cap.mjs … habplayscenes.json` | Habitat playtest frames (docs/HABITAT_PLAYTEST.md): third-person frames on wall-hugging ramps, causeways and tunnels (`cam-*`) and the vent warning from 3 and 8 tiles through dormant, warning and eruption (`vent-*`) |
| `cap.mjs … habscenes.json` | Habitat maps (docs/HABITATS.md): overview at the contest, third person at the shrine and the altar, spawns, the snow variant |
| `cap.mjs … cemeteryscenes.json` | Memorial Ridge (docs/HABITATS.md "Cemetery"): overview at the point, a headstone seen from the court side, a gate, the memorial, the spawn, the hollow variant |
| `cap.mjs … tidescenes.json` | Shoal Grotto's tide (docs/HABITATS.md "Tide"): overview at low and high water, a non-swimmer in the hall during the warning and at the flood, a Water type swimming the flooded hall |
| `cap.mjs … lagoonscenes.json` | Cascade Lagoon (docs/HABITATS.md "Lagoon"): the islet from above at seeds 1 and 3 (wide), the trainer on the raised bank and on the canopy path, the shore spawn, the dusk variant |
| `cap.mjs … sanctscenes.json` | Spear Sanctuary (docs/HABITATS.md "Sanctuary"): the court from above and from behind the trainer (plinth, landmark, columns), the foothill spawn, the platform stair, inside the gallery, on the balcony, the snow variant |
| `cap.mjs … sizescenes.json` | Visible size (docs/ART_BIBLE.md §4 "Visible size"): Rattata, Charmander, Charmeleon and Venusaur at one fixed camera, a wild row, and an authored-scale body (Sudowoodo). The `eval` steps print `pokewatch.renderer.sizes()` |
| `film.mjs <html> <outdir>` | Frame sequences for footage (combat, moving cast, a Breakthrough); assemble with ffmpeg |
| `navcheck.mjs <html>` | Keyboard and virtual-gamepad navigation through every screen (28 steps) |
| `audiocheck.mjs <html> <outdir> <phase>` | Records the mixer output: `cries`, `cryfix`, `music`, `play` (no synthesised effects: every music state is the adaptive score) |
| `musiccheck.mjs <html>` | Actual adaptive stem decoding, loop configuration, melody continuity through intensity changes, mixer, defeat and restart |
| `perf.mjs <html>` | Frame, render and sim-step timings. Its query still asks for the survivor's dense boss fight, so on hero-core it times the range; it needs a crowd before it measures anything again |
| `stutter.mjs <html> <label> "<query>" [s] [turn]` | Real-time frame pacing on this machine's GPU and display (docs/ROADMAP.md item 2): with `--headed`, a visible window (the real measurement: headless has no vsync; without it the run is a no-window smoke run), lets the game run its own loop under `?autoplay` with a steady camera turn, and times it from outside (rAF interval, main-loop JS, `renderer.render`, ticks per frame, long tasks, heap drops as GCs). Works on any build, so the same check runs on `survivor-final`. `--pos=x,y` pins the window to one display, `--warm=0` times the first seconds, `--heap` adds the top allocating functions (use a `--dev` build for names) |
