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
| While coding | `npm run typecheck` and the suites of the code you touch (`npx tsx --test tests/<name>.test.ts`); `npm test` after a broad edit | Fast feedback |
| A sim, movement or navigation change | Add `npx tsx scripts/checksum.ts <scenario>` for the scenarios the change reaches | Replays catch behaviour drift that unit tests miss |
| Before a commit | `npm test` | The deploy workflow runs it; a red test blocks the deploy |
| Before calling a task done | The brief's gate profile (`npx tsx scripts/gates.ts --profile <name>`), once per head commit; it reuses a recorded run with identical inputs (D75) | The profile includes typecheck, `npm test` and a build, so it is the done gate. Do not run `npm run check` again after it |
| Before a task review | `npx tsx scripts/prereview.ts <ID>` in the task's worktree (docs/PROCESS.md "Review") | A script finds what a script can find (main moved, no gate result for the head, an owner's path, a row not set) before a review round is spent on it |
| Task review | The reviewer verifies the recorded result with the pre-review check: complete, valid, for the head's exact inputs (docs/PROCESS.md "Gates", D75). It runs more when the evidence is insufficient or a risk asks for it, and always a fresh `base` for a change to the runner or a gate | The result is checked, not made twice |
| After a merge on `main` | `npx tsx scripts/gates.ts --profile base` in the task's worktree, on the merge commit | The same content reuses the branch head's result; other content runs where no other task's file can reach it |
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
  their output is the same on every machine. `range.py --short` stops before the first shot (the page opened from the disk, gate `range-3d`);
  the complete play is on the staged site (`site-3d`; D75). `range.py` checks the shipped page (the 3D range, X1a; the page has no
  tile game since X1b-1). The GPU release gate (`tools/gpugate.mjs`, X1a) needs the real GPU and launches Chrome's new
  headless mode.
- A SwiftShader check paces capture mode: one `pokewatch.advance` call per frame, then the next animation frame
  (`range.py`'s `adv` and `fire_at`, F282). One call of many frames returns before SwiftShader has drawn them, and the
  next screenshot waits for the whole backlog. The first second of a match took 14 s idle and 34–37 s beside a loaded
  machine, past Playwright's 30 s screenshot limit. `tools/cap.mjs` and `tools/film.mjs` still take a screenshot right
  after a burst (F283). `tools/framecheck.mjs` (X1b-2) paces one frame per call, as `range.py` does.

## Machine load

- The gate runner leaves four slots free by default (`--jobs` overrides). A gate takes about its slots in cores (QM4),
  with one exception: `npm test` starts its own processes (cores minus one) at any `--jobs`, so a whole-suite run fills
  every core (docs/LOAD_AUDIT.md finding 1; the owner keeps the suite fast, D64). Where another path of the run is longer
  than the tests (the browser gates of `render` and `full`), the runner gives the suite four workers, and says so.
  `TEST_WORKERS=<n> npm test` does the same by hand. The parallel phase runs under `nice -n 10`, so the owner's apps come first. The perf
  gates run alone, one at a time, at normal priority, so their timings stay valid: `perf-sim-mesh-50` holds the budget
  at the realistic crowd on the shipped 3D range (50 Pokémon, D49), and `perf-sim-mesh` (500) is a benchmark the
  runner reports and never judges (X1a; X1b-1 retired the tile meadow's pair). The benchmark is one raw run of about
  66 s (LE, D56); with three repeats it took 203.5 s of a 299.5 s `movement` run.
- The queue starts the longest path first: a gate's own time (`est`) plus the time of what waits on it. Update `est` and
  `slots` in `scripts/lib/gateprofiles.ts` when a gate's recorded wall time or CPU-seconds move far from them (QM4).
- To stop a run, interrupt or terminate the runner. Every gate and all that the gates started end within about 3 seconds,
  also when the runner itself is killed; the run writes no summary. A run stops also when its terminal closes, under
  `nohup` too (QM4).
- A gate over its time limit (15 minutes, or ten times its `est`) is stopped and fails, and its note says so. The limit is
  for a gate that hangs. Do not raise it to pass a slow gate (QM4).
- Never ask the owner to close the game for a check (D76). The speed checks (`gpu-release`, `perf-sim-mesh-50`, `shapechange`) read what
  other programs do while they measure (`scripts/lib/machineload.mjs`; the limits and the waiting time are its tables `LIMITS` and `REPEAT`). Over a limit, in low power
  mode or under thermal pressure, a check is **disturbed**: it prints its number and the reason, and gives no verdict, also when
  the number is within the budget: beside other work the number proves nothing (docs/tasks/QM7.md "Measured").
- The runner repeats a disturbed check by itself: after the other gates, on a quiet machine, alone. It waits up to 30 minutes
  (`--wait <minutes>`; 0 turns the repeats off). Start a run in the background when a game is open. A paused game leaves the
  checks alone; the title and a match disturb `gpu-release`. The run that ends "GATES DISTURBED" is not a pass: run the profile
  again later. Do not lift a limit to get a verdict.
- `gpu-release` says FAIL only when other programs held the graphics chip for no second over 3 %. Any other number over the budget is
  disturbed, and the runner reads it again (QM7).
- A speed check over its budget is read three more times at the end of the run, alone: this version, `main`'s, this version (D75;
  `scripts/lib/speedretry.ts` has the table; docs/PROCESS.md "Gates" says what to do with each result). `retry.margin` in
  `scripts/lib/gateprofiles.ts` is how much slower than `main` a retry may be: the spread of quiet readings of one version. Every reading stays in
  the summary and in the run log. Use `--again` to read it again: the runner refuses any other run on
  the same files while the result stands.
- By hand, a speed check with `--gate` (`gpugate.mjs` always) exits with 75 when it was disturbed.
- Browser gates run one at a time (they share the GPU and broke each other's first load: F140).
- Several sessions can run gates at once. Nothing shares CPU between them; the lower priority is what keeps the computer
  usable. Do not run a heavy profile (`movement`, `nav`, `world`, `full`) when the brief does not name it.
- A session does not start a heavy run (a gate profile, `npm test`, `npm run check`) beside its own heavy run (D63).
- Change no file in the worktree while a run goes. A run whose checkout was not clean at its end is never reused (D75).
- To see a gate's output, read its log under `.gates/<commit>-<profile>/logs/`. Do not run the gate again to see it
  (D63).
- Each summary holds every gate's CPU-seconds (`cpuSec`: user plus sys of every process the gate started) and the peak
  memory of its largest process (`peakMemMB`), and what the run ran on (`context`). Every run adds a line to
  `gate-runs.jsonl` in the shared git folder; `node tools/loopstats.mjs` prints the repeats from it, how many runs were reused, and each
  gate with a pass and a fail on identical inputs (a check that fails now and then, or an input that the reuse rule misses). Prove a saving with
  `cpuSec`, not with wall time (QM2).
- "note: the test gate took ... over the median" is a note, not a failure. Say it in the task report when the task
  caused it.

## Rules for tests

- **A check that reads a file under `docs/`** breaks the reuse rule, because a changed document does not run the gates again (D75).
  `tests/reuse.test.ts` fails on such a place. Read the data from another folder, or make the file an input (`treeHashes` in
  `scripts/lib/runcost.ts`). An environment variable that changes a gate goes in `GATE_ENV` there; a file of `src/` that fetches goes in
  `PAGE_FILES`.
- **Create** a test for a behaviour a player or a contract depends on, or for a fixed bug (the test reproduces it). Prefer
  a headless sim test to a browser test. Use a browser test only for what only a browser shows: the page loads, the
  renderer draws, the menus work.
- **Update** a test only when a recorded decision changes its contract (docs/PROCESS.md "Tests").
- **Consolidate** two tests when they always fail together for the same cause. `scripts/checksum.ts all` and
  `tests/replays.test.ts` overlap, and both stay (CX, 2026-12-19): the test is the assertion that `npm test` and CI run;
  the script is the replay baseline's only writer (`--update`) and prints a readable per-scenario diff in the `checksum`
  gate's log. The gate costs no wall time: it took 8 to 12 s beside `npm test`'s 39 to 77 s in the last eight `base`
  runs, so it is never the critical path.
- **Remove** a test only with the code it guards, never because it is slow.
- **Screenshots** use one size, 1280 × 720, unless the subject is laid out in pixels (a HUD scene may add 640 × 360).
- A slow test is a cost to report, not to hide: name it in the task report when it adds more than a few seconds.
