# Testing strategy

How this project tests, when each check runs, and how checks stay out of the owner's way. The audit behind it is the
testing audit of 2026-12-02 (docs/ROADMAP.md F175). The commands are in CLAUDE.md "Commands"; the task loop is in
docs/PROCESS.md.

## Aim

Get the most confidence per minute of machine time, and never stop the owner from using the computer. More tests are not
the goal. A test earns its place when it guards a behaviour a player or a contract depends on, and a cheaper check does
not guard it as well.

## When each check runs

| When | Run | Why |
|---|---|---|
| While coding | `npm run typecheck` and the suites of the code you touch (`npx tsx --test tests/<name>.test.ts`); `npm run test:quick` after a broad edit | Fast feedback. `test:quick` skips the frozen tile suites (below) |
| A sim, movement or navigation change | Add `npx tsx scripts/checksum.ts <scenario>` for the scenarios the change reaches | Replays catch behaviour drift that unit tests miss |
| Before a commit | `npm test` | The deploy workflow runs it; a red test blocks the deploy |
| Before calling a task done | The brief's gate profile (`npx tsx scripts/gates.ts --profile <name>`), once per head commit | The profile includes typecheck, `npm test` and a build, so it is the done gate. Do not run `npm run check` again after it |
| Task review | The reviewer reuses a clean recorded profile result for the same commit and reruns `base` (docs/PROCESS.md "Gates") | An independent check without a second 20-minute run |
| After a merge on `main` | `npx tsx scripts/gates.ts --profile base` | The merge commit is new |
| CI on a push | `deploy.yml`: typecheck, `npm test`, build. `worldhash.yml`: the map hash rule. `nav-determinism.yml`: by hand | Nothing reaches the live site without the tests |
| Only on request or for visual work | Capture tools (`tools/cap.mjs`, `tools/range3d.mjs`, `tools/looksheet.ts`, `tools/film.mjs`), timing tools (`tools/stutter.mjs`, `tools/s2perf.mjs`, `tools/perf.mjs`, `tools/smooth.mjs`, `tools/smoothstart.mjs`) | They answer a question; they do not guard a contract |

## Browsers

- Every Chromium launch is headless. A visible window steals focus and pulls the owner's macOS Space.
- A tool that needs the real GPU (WebGPU, GPU timings) uses Chrome's new headless mode: `channel: 'chromium'` in the
  launch options. Playwright's default headless shell has no GPU. Measured on 2026-12-02 (Apple M3 Max, Chromium 1254):
  new headless reports `ANGLE Metal Renderer: Apple M3 Max`, and `tools/three-signal.mjs` passes 10 of 10 on both
  backends with no window (32 of 32 after I2c added the signal kinds and the silhouette).
- A tool may open a window only behind its own `--headed` flag. Use it only when the owner asks, or for a measurement
  that needs the display's vsync (`tools/stutter.mjs --headed`; `tools/s2perf.mjs --headed` for numbers comparable with
  the recorded S2 and D14 ones). Their JSON output says `headed`.
- `tests/headless.test.ts` enforces both rules in `npm test`.
- Tools without GPU needs (`cap.mjs`, `range.py`) use SwiftShader software rendering in the headless shell. Keep them so:
  their output is the same on every machine. `range.py` with no query checks the shipped page (the 3D range, X1a);
  `--query tiles=1` opens the frozen tile game until X1b. The GPU release gate (`tools/gpugate.mjs`, X1a) needs the real
  GPU and launches Chrome's new headless mode.
- A SwiftShader check paces capture mode: one `pokewatch.advance` call per frame, then the next animation frame
  (`range.py`'s `adv` and `fire_at`, F282). One call of many frames returns before SwiftShader has drawn them, and the
  next screenshot waits for the whole backlog. The first second of a match took 14 s idle and 34–37 s beside a loaded
  machine, past Playwright's 30 s screenshot limit. `tools/cap.mjs`, `tools/sizecap.mjs` and `tools/film.mjs` still
  take a screenshot right after a burst (F283).

## Machine load

- The gate runner leaves four cores free by default (`--jobs` overrides) and runs its parallel phase under `nice -n 10`,
  so the owner's apps come first. The perf gates run alone, one at a time, at normal priority, so their timings stay
  valid: `perf-sim-3d-50` holds the budget at the realistic crowd (50 Pokémon, D49), and `perf-sim-3d` (500) is a
  benchmark the runner reports and never judges; `perf-sim-mesh-50` and `perf-sim-mesh` are the same pair on the shipped
  3D range (X1a).
- Browser gates run one at a time (they share the GPU and broke each other's first load: F140).
- Several sessions can run gates at once. Nothing shares CPU between them; the lower priority is what keeps the computer
  usable. Do not run a heavy profile (`movement`, `nav`, `world`, `full`) when the brief does not name it.

## The frozen tile suites

`habitat`, `habaudit`, `habsanct`, `habstate`, `habtac`, `habtide`, `lagoon`, `graves` and `locations` test the tile game's
habitat and location generators, which are frozen (decision D8) until X1b deletes them. They are about half of
`npm test`'s summed test time (2026-12-02: about 220 s of 417 s). `npm run test:quick` skips them; `npm test`, every gate
profile and CI keep them. X1b deletes them with their code; update `TILE_SUITES` in `scripts/testquick.ts` then.

## Rules for tests

- **Create** a test for a behaviour a player or a contract depends on, or for a fixed bug (the test reproduces it). Prefer
  a headless sim test to a browser test. Use a browser test only for what only a browser shows: the page loads, the
  renderer draws, the menus work.
- **Update** a test only when a recorded decision changes its contract (docs/PROCESS.md "Tests").
- **Consolidate** two tests when they always fail together for the same cause. Today `scripts/checksum.ts all` and
  `tests/replays.test.ts` overlap; keep both until X1b, since the script prints a readable per-scenario diff.
- **Remove** a test only with the code it guards, never because it is slow.
- **Screenshots** use one size, 1280 × 720, unless the subject is laid out in pixels (the HUD scenes of
  `tools/camframescenes.json` add 640 × 360).
- A slow test is a cost to report, not to hide: name it in the task report when it adds more than a few seconds.
