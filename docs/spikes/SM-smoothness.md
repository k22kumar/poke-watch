# SM: why the old range felt smoother

The spike for task SM (brief: docs/tasks/SM.md). Done 2026-12-02. The measuring code and the raw output are on branch
`spike/sm-smoothness` (commit `e513cbc`, on origin, never merged): `tools/smooth.mjs`, `tools/smoothtrace.mjs`,
`tools/smoothflow.mjs` and `docs/sm/` (each file and the command that wrote it: `docs/sm/README.md`). The spike
fixes nothing and takes no decision. The fix tasks it proposes are at the end. The owner chooses.

The owner's words (2026-12-02, after playing the tile range and `?mesh=range`):

> The older version of the range felt smoother to play. It almost felt like it had a higher frame rate, but I cannot
> identify the exact difference. This is a subjective observation, not a confirmed performance regression.

## Answer

The frame pipeline does not explain it on this machine. Both pages draw every frame between sim ticks, spend about
2 ms of main-thread time on a frame (the 3D page's GPU time is 1.4 ms), present every frame, and add the same latency. The
bodies and the lens do not jitter on either page.

What differs is what moves on the screen:

1. **The 3D camera sits lower and closer.** Its lens is 0.81 m over the feet and 2.13 m behind them. The tile camera's
   was 2.22 m over and 3.43 m behind. Both use the same field of view (64°) and the same pitch (11° down). Running
   ahead, the ground in the lower part of the screen moves about 2.7 times as far per frame on the 3D page. At 144 Hz,
   the 3D page's ground moves as far per frame as the tile page's does at about 53 frames per second.
2. **The player's own Pokémon is drawn 1.9 times as large.** It is 504 px tall on a 1080 px screen on the 3D page and
   265 px on the tile page. Its walk is a 4-frame flipbook at 8.6 frames per second, whatever the display's rate. At
   that size, the flipbook steps sit in the middle of the view.
3. **The 3D ground near the player is flat colour.** The tile ground is a dithered texture over the whole lower screen.
   It gives the eye many small, even steps to follow. On the 3D page, the moving cues are the big flipbook sprite and
   the props that pass close to the low lens.

Large steps per frame and a large low-rate flipbook are the textbook cues for "a lower frame rate". That these cause
the owner's impression is a hypothesis, not a measurement: only play can confirm it (see "For the owner" below).

Two things stay unmeasured, because headless Chromium has no real display: frame pacing at this Mac's 120–144 Hz, and
whether the WebGPU canvas presents at the display's rate. The owner's check below covers both.

## How it was measured

- Build: `main` 38323e4 (`node scripts/build.mjs --out <dir>`). Machine: Apple M3 Max. This Mac drives an external
  1080p display at 144 Hz and its built-in Retina XDR display (ProMotion, up to 120 Hz).
- Chrome's new headless mode on the real GPU (`channel: 'chromium'`), viewport 1920 × 1080, device pixel ratio 1.
- Same species (Charmander), same inputs (the bot, `autoplay=1`, with a steady 1.2 rad/s camera turn applied per
  frame through `renderer.look`), same window. The two pages are different maps, so the bot's paths differ.
- Tile range: `?go=1&mode=range&autoplay=1&perf=1`. 3D range: `?mesh=range&go=1&mode=range&autoplay=1&perf=1` (WebGPU,
  the default backend here). Also `&backend=webgl` on the 3D range.
- "Capped" runs use headless Chromium's 60 Hz begin-frame clock. "Uncapped" runs turn vsync and the frame-rate limit
  off, so the frame interval is the page's own cost.
- Warm-up 4 s, then 4 to 12 s recorded. `--warm=0` runs time the match's first seconds. Runs that were repeated agreed.

## The candidates

### 1. Presentation between ticks: both pages draw between ticks

`src/main.ts` computes `alpha = acc / dt` once per frame and passes it to `renderer.render` and to the three view. The
3D path fills its instance lists with the tile path's own code (`Renderer.fill3`: `drawSprites`, `fillDecals`,
`queuePixelFx`, `fillGlows` with `alpha`), and `Rig3D.update` gets the interpolated feet. `three/view.ts` interpolates
the player itself for the sun box.

Measured: the drawn sim clock, `(time − dt) + alpha × dt`, advances by exactly one frame interval per frame on both
pages (ratio 1.00 at p05, p50 and p95; 0 repeated frames in about 480 frames capped and 5,800 to 6,200 frames
uncapped). While the player moved, its previous-tick position never equalled the current one (0 of 480 frames, both
pages), so the interpolation is never a no-op on the physics path.

Not a cause.

### 2. Frame time and pacing: equal, and far inside a 144 Hz budget

| | Tile range | 3D range (WebGPU) | 3D range (WebGL 2) |
|---|---|---|---|
| Frame interval, capped, p50 / p95 / p99 / max (ms) | 16.7 / 16.7 / 16.8 / 16.8 | 16.7 / 16.8 / 16.8 / 16.8 | 16.7 / 16.8 / 16.8 / 66.6 |
| Main-loop JS, capped, p50 / p95 / p99 (ms) | 1.6 / 2.7 / 3.3 | 1.8 / 3.3 / 4.5 | 1.5 / 2.5 / 6.2 |
| of it the tile renderer (p50 ms) | 0.6 | 0.2 (camera and instance fill only) | 0.1 |
| of it the three render (p50 / p95 ms) | — | 0.7 / 1.7 | 0.7 / 1.2 |
| GPU time, capped, p50 / p95 (ms) | not timed | 1.35 / 2.0 | 1.62 / 1.94 |
| Uncapped frames per second | 727 | 775 | 605 |
| Uncapped frame interval p50 / p95 / p99 (ms) | 1.1 / 2.4 / 2.8 | 1.1 / 2.1 / 2.6 | 1.5 / 2.6 / 3.2 |
| Compositor: frames presented / dropped (6 s) | 360 / 0 | 360 / 0 | 360 / 0 |
| Compositor: begin frame to presentation, p50 (ms) | 34.3 | 34.5 | 34.6 |
| Ticks per frame, capped | 1 in every frame | 1 in every frame | 1, except 3 or more in the frame after the stall |
| Long tasks over 50 ms while playing | 0 | 0 | 1 per run (the stall below) |

A 144 Hz display gives 6.9 ms per frame. Both pages need about 1 to 2 ms. The compositor numbers come from the Chrome
trace's `PipelineReporter` frames (`tools/smoothtrace.mjs`); every main frame was presented on all three.

Found on the way (not a cause of the steady feel):
- **The 3D page drops one or two frames at the start of a match.** Every `--warm=0` run on the 3D page (six runs,
  both backends) had one 33 to 50 ms frame. In the two runs that logged its time (`mesh-start-bot`,
  `mesh-start-nobot`), it was at 0.03 s with the bot and 0.05 s without it, with 2.8 and 3.3 ms of main-loop JS in it.
  The tile page's three runs had none. It looks like first-use GPU pipeline work
  (F186).
- **On the WebGL 2 backend, the three render stalled once per run: 81 ms (capped run) and 159 ms (uncapped run)**,
  each a long task, after the warm-up. This also looks like first-use shader compilation (F186).
  *(SM-D, 2026-12-07: confirmed, and on both backends. It shows only on a cold shader cache: macOS keeps a compiled-
  shader cache for the test browser's GPU process outside its profile, which every later run warmed, so on 2026-12-07
  neither this build (38323e4) nor `main` stalled in play under this tool. With that cache moved aside
  (`tools/smoothstart.mjs --cold`) every effect's first draw stalls 50–133 ms on both backends. SM-D fixed it: see the
  note at the end.)*
- Both pages make about 12 to 15 MB of garbage per second (tile 101 MB in 8 s, 3D 122 MB in 8 s). It caused no long
  task here.

Not a cause at 60 Hz on this machine. At 120–144 Hz on the real display: unmeasured (F187).

### 3. Mouse-look latency and smoothing: the same code on both pages

Both pages read the mouse once per frame in `lookInput` (`src/main.ts`) and turn the rig at once with
`renderer.look`. `Rig3D.look` recomposes the lens immediately. The tile `ChaseRig` runs its arm on a fixed 120 Hz clock
but turns it to the current frame's yaw ("look input has no added latency", `render/camera.ts`). Neither page smooths
the yaw or resamples the mouse. F14's look gaps (frames with no mouse movement while the mouse moves) reach both pages
in the same way. The compositor latency is equal (table above).

A turn moves every point on the screen by the same angle whatever the lens height, so turning alone should feel the
same on both pages. This gives the owner a test that needs no code (below).

Not a difference in code. The mouse's own cadence on the real display is part of F187.

### 4. Render resolution and backend

- The tile page draws 640 × 360 and scales it up 3 times with nearest filtering (`Renderer.resize`: `cam.lines`). The
  3D page draws 1920 × 1080 at pixel ratio 1 (`three/backend.ts` `setPixelRatio(1)`), with no antialiasing and the
  `ink` pass. On a pixel ratio 2 screen, the 3D canvas is drawn at half the device resolution and scaled up.
- Backend: WebGPU by default here; WebGL 2 with `?backend=webgl`. Both cost about the same (table above).
- Not a cost cause. A look difference stays: sharp full-resolution edges with no antialiasing crawl when the camera
  moves, and the tile page's big pixels do not show that. It is not measured; it can add to the impression.

### 5. What else the measurements show: the camera framing

The drawn body and lens are steady on both pages. The second difference of the drawn feet and of the lens over three
equal frames is under 5 mm vertically on both (0 frames over 5 mm), and about 2 to 4 cm horizontally at p95–p99 on both (the bot's
steering). There are no lens pops (0 frames with the arm changing by more than 5 cm) and no ground-flag flicker.

The lens geometry, measured while the bot ran (p50 over the run, Charmander):

| | Tile range | 3D range |
|---|---|---|
| Lens height over the feet | 2.22 m | 0.81 m |
| Lens distance behind the feet (horizontal) | 3.43 m | 2.13 m |
| Vertical field of view | 64° | 64° |
| View pitch | 11° down | 11° down |
| Own Pokémon's drawn height on a 1080 px screen | 265 px | 504 px |
| Own Pokémon's walk flipbook | 4 frames, 8.6 frames/s | 4 frames, 8.6 frames/s |

The ground's movement on screen per frame while the Pokémon runs at 5.88 m/s (flat ground, `tools/smoothflow.mjs`):

| Screen row (from the top) | Tile: ground ahead | Tile px per frame at 60 / 120 / 144 Hz | 3D: ground ahead | 3D px per frame at 60 / 120 / 144 Hz |
|---|---|---|---|---|
| 60 % | 6.8 m | 4 / 2 / 2 | 2.5 m | 10 / 5 / 4 |
| 75 % | 4.1 m | 9 / 5 / 4 | 1.5 m | 26 / 13 / 11 |
| 90 % | 2.9 m | 18 / 9 / 7 | 1.1 m | 49 / 24 / 20 |
| 100 % | 2.4 m | 25 / 12 / 10 | 0.9 m | 68 / 34 / 28 |

The 3D lens is where the camera law puts it: at the eye's height for views at or above the neutral pitch (CL-Q4 as
amended), at the law's follow distance (CL-Q8 as amended), so that the camera never shows more than the eye sees
(WORLDGEN3D Q15c). Owner, 2026-11-28: "no lag, no follow-through" (`render/rig3d.ts`). A different lens is therefore a
design question, not an engineering fix.

Screens of the two pages at the same moment of the run (on the spike: `docs/sm/tile.png`, `docs/sm/mesh.png`): on the 3D
page, the own Charmander fills a large part of the left half of the view, and the ground around it is one flat green.

## For the owner: two checks

Both checks use the pages as they are on `main`. Use the 144 Hz display, with the browser window as large as you
normally play.

**Check A: does turning alone feel the same?** Turning moves the picture by the same amount on both pages, and running
does not. If turning in place feels the same on both pages and running feels rougher on the 3D page, the camera's
height and distance are the cause, not the frame rate.

**Check B: what the frame-time overlay says.** The overlay shows the display's real rate and any dropped frames. Read
the block that starts with "fps". On the 3D page a second block sits under it; ignore that one (F185).

Steps:
1. In the repository folder, start the game server: `npm run dev`. Leave it running.
2. Open the tile range in Chrome: `http://localhost:5173/?go=1&mode=range&perf=1`.
3. Click the game. Play for 30 seconds: run around, then stand still and only turn with the mouse.
4. Note the overlay's first line ("fps … (display ~N Hz)"), the "frame ms" line and "hitches".
5. Open the 3D range: `http://localhost:5173/?mesh=range&go=1&mode=range&perf=1`. Do steps 3 and 4 again.
6. Open the 3D range on the other drawing backend:
   `http://localhost:5173/?mesh=range&go=1&mode=range&perf=1&backend=webgl`. Do steps 3 and 4 again.
7. Stop the server with Ctrl+C.

The 3D page holds the display's rate when "fps" is close to the display's rate (144 on the external display) and the
"frame ms" p95 stays near 6.9.

## Proposed fix tasks

The owner chooses. Costs are rough. None of these is started.

| Id (proposed) | What | Type | Cost | Needs |
|---|---|---|---|---|
| SM-A | A dev switch for the 3D lens's height and distance (for example the tile camera's 2.2 m and 3.4 m), so the owner can play both and compare | gameplay experiment, render only | about half a day | `/design` first: the camera law (CL-Q4, CL-Q8, Q15c) sets the lens. A higher lens shows more than the eye sees, and the crosshair ray starts at the lens |
| SM-B | The own Pokémon's motion between flipbook steps: a small per-frame sway or bob on the drawn sprite, or a smaller own sprite (which SM-A also gives) | gameplay experiment, render only | about 1 day | `/design`: a look and feel question. More drawn walk frames is an art question (the source sheets have 4) |
| SM-C | Fine ground detail near the lens on the 3D range (dither, tufts, wear) so the ground gives even motion cues | an input to the environment art work (D29: EA1 to EA3) | inside EA1 to EA3 | EA1's proposal and the owner's approval of EA2's benchmark, which is judged in motion with the game's camera |
| SM-D | Prepare the 3D pipelines before the match starts, so the first frame and the first use of an effect do not stall | production implementation | about half a day; gate profile `render` | nothing (F186) |
| SM-E | Move the three view's `?perf=1` block so it does not sit under the page's overlay | production implementation | under an hour | nothing (F185) |
| SM-F | Frame pacing on the real display (backend, the two stacked canvases) | technical investigation | about half a day | only if check B shows the 3D page below the display's rate (F187) |

Recommended order: the owner's checks A and B first (no code). If check A points at the camera, take SM-A to `/design`.
SM-D and SM-E can run any time.

## Records this touches

- docs/ROADMAP.md: the SM row, F184–F187.
- F14 (mouse-look gaps, parked): unchanged; it applies to both pages equally.
- F172 (signal marks sized in metres fill the frame under a close camera): the same close lens.
- docs/CAMERA.md, docs/WORLDGEN3D.md Q15c, CL-Q4, CL-Q8: unchanged; SM-A would put them in question.

## SM-D done (2026-12-07)

Task SM-D (docs/tasks/SM-D.md) fixed candidate 2's "Found on the way": a match on the 3D page starts only when its scene
has built its world and compiled and drawn every pipeline its frames can draw (docs/RENDER3D.md "Preparing the
pipelines"). Its harness is `tools/smoothstart.mjs` (from the title through the hero pick and Start into play), and
`tools/smooth.mjs` is ported to `main`. The numbers are in docs/RENDER3D.md and the SM-D report; F186 is closed.
