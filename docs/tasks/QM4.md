# QM4: the runner's limits are real, and a killed run stops

**Type:** engineering refactor of the tools. No game code. Every gate gives the same verdict before and after.
**Written:** 2026-12-31, main 05c4d17, by the task itself: the ROADMAP row says to write it from docs/LOAD_AUDIT.md
finding 9 and QM2's numbers.
**Assumes:** D63 (no check dropped or weakened; nothing personal in a commit), D64 (the suite stays fast, no quiet mode),
D10, D17, D49, D50, D56. Finding 1 of docs/LOAD_AUDIT.md: QM4 may limit the suite's workers only where the tests are not
a run's longest path.

## Goal

A gate takes about the number of cores that the runner counts for it. The run starts first what the rest waits on. A run
that is stopped leaves nothing behind, and a gate that hangs ends.

## Scope

1. The `test` gate starts as many test processes as it has slots when another path of the run is longer than the tests
   at that number. In every other run it starts what Node chooses, as today. The gate stays `npm test`: the same tests.
2. A gate that draws in software takes the number of slots that its measured CPU-seconds need (`range-3d`, `site-3d`).
3. The queue starts first the gate with the longest path: its own time plus the time of what waits on it. The browser
   gates run one at a time, so together they are one path. The `est` values are measured ones.
4. An interrupt, a termination or a hang-up signal to the runner stops every process that its gates started, also one that
   ignores the signal or has a process group of its own (a browser). The runner writes no summary then.
5. Each gate has a time limit. A gate over its limit is stopped the same way and fails, and the note says so. The other
   gates go on.
6. The Python of the browser checks: `--python`, else `$GATES_PYTHON`, else the checkout's `.venv`, else the shared
   checkout's `.venv`.
7. The copy of the build under `<run>/site-3d/site` goes with the run's `build/`. A stopped run's build is pruned too.
8. docs/TESTING.md "Machine load", docs/LOAD_AUDIT.md findings 1 and 9, `tools/README.md`.

Accept when: one `full` run before and one after give the same verdict for every gate; a `base` run takes no longer; a
stopped run leaves no process; `gpu-release` and the `perf-sim` gates keep their budgets and their commands.

## Out of scope

What a gate checks, a profile's gates, the reuse rule and the summary's schema. When a check runs (QM6). A disturbed speed
check (QM7). The suite's own work (QM5). `CLAUDE.md`. The guard files.

## Data

The gates' own table, `scripts/lib/gateprofiles.ts`: `slots`, `est`, the limited `test` run, the time limits. No game data.

## Records to read

docs/LOAD_AUDIT.md findings 1, 3 and 9 and "QM1's table". docs/tasks/QM2.md. docs/tasks/GR.md. docs/TESTING.md.
`scripts/gates.ts`, `scripts/lib/gaterun.ts`, `scripts/lib/gateprofiles.ts`, `scripts/lib/runcost.ts`,
`tests/gates.test.ts`, `tests/runcost.test.ts`.

## Open questions

- Decide now (D10): how the limit reaches `npm test`; how a stopped gate's processes are found.
- Can wait: whether an explicit `--jobs` should also limit the suite when it is the longest path. D64 and finding 1 say
  no today. Waiting costs nothing.

## Gate profile

`full`, once before the change and once after. `holdplay` may be not built yet.

## Stop conditions

A gate's verdict differs between the two `full` runs for a reason other than a disturbed speed gate. `checkSummary`
refuses a summary. A gate's command must change to fit the runner. An existing test must change.

Take the next free F- and D-numbers across `main` and the branches in flight. Set the row to its end state on the branch.

## Record (2026-12-31, `chore/qm4-runner-limits`)

### What was built

1. `scripts/lib/gaterun.ts`: `pathLengths` (the queue's order), `limitWorkers` (when the suite is held to its slots), a job
   that is next keeps its slots free, the time limit, the stop signals, `venvPython`, `BUILD_COPIES`.
2. `scripts/lib/proctree.ts`: stops a gate with everything it started.
3. `scripts/lib/gateprofiles.ts`: measured `est` values, `slots` 6 for `range-3d` and `site-3d` and 2 for four other
   browser gates, `limited` on `test`, `limitOf`.
4. `package.json`: the `test` script reads `TEST_WORKERS`. Without it the command is the same as before.
5. `tests/gatestop.test.ts` (6 tests) and four tests in `tests/gates.test.ts`. No existing test changed.
6. docs/TESTING.md "Machine load", docs/LOAD_AUDIT.md findings 1 and 9, `tools/README.md`.

### Measured

`full` before (024f9ab) and after (2e03015): 21 pass and `holdplay` not built yet in both. Every gate has the same verdict and
exit code. The notes differ in timings, in the run's own folder, and in the tests that main and this branch added (1071 and 1084).

| | Before | After |
|---|---|---|
| The run | 559 s | 491 s |
| All gates | 2032 CPU-seconds | 1903 CPU-seconds |
| `test` | 115 s, 660 CPU-seconds | 124 s, 558 CPU-seconds |
| `site-3d`, which runs beside it | 185 s | 98 s |
| `worldcheck` | 213 s | 116 s |

- One run each. Other sessions worked on the machine during the first minutes of the run before (a one-minute load
  average of 26 at its start), so part of the difference in wall time is theirs. The CPU-seconds depend less on that; QM1
  measured 570 and 482 for 15 and 4 workers on a quiet machine.
- `shapechange` read p99 2.55 ms before and 2.98 ms after (budget 3 ms), and took 44 s and 74 s. It runs alone after the
  parallel gates, and QM4 changes nothing in it. Something else ran beside it; what, was not looked for. This is QM7's subject.
- Power was not read.

Real `render` runs, stopped while `site-3d` drew in its browser (15 to 20 processes):

| Stopped by | Left after it |
|---|---|
| a termination signal, an interrupt | nothing |
| Claude Code's own stop of a background command, first build of QM4 | a headless browser, which ended seconds later; its owner was not established |
| the same, after the mark (item 3 below) | nothing: all 19 recorded processes had ended |

### Decided without asking (D10)

1. **The limit reaches `npm test` through an environment variable that its script reads.** Alternatives: a flag after `npm test
   --` (Node takes it for a file there: four tests of 0.7 s took 1.1 s with `--test-concurrency=1`), or a second command in the
   runner, which would be a second definition of the suite. Criterion: the gate stays `npm test`, and CI runs the same command.
2. **The rule compares paths, not profiles.** The suite is limited when another path of the run is longer than 125 s, the
   suite's time with four workers. Today that is `render`, `full` and combinations with them. A test pins which.
3. **A stopped gate's processes are found by their parents and by a mark in their environment** (`GATES_JOB`). A signal to a
   process group misses a browser, which has a group of its own. Parents alone miss a process whose parent ended first.
   Alternative: read the process list all the time; it costs work during every run. The list is read only at a stop, and
   nothing of it is kept.
4. **Gates do not get process groups of their own.** Then a signal that a terminal or a tool sends to the runner's group still
   reaches them when the runner itself is killed.
5. **Two seconds between the termination signal and the kill.** A browser tool closes its browser in that time.
6. **The time limit is 15 minutes, or ten times the gate's time.** The slowest gate took 213 s on a busy machine. The time a
   laptop sleeps does not count.
7. **A gate that is next keeps its slots free** while it waits, so shorter gates do not hold it back. Cost: a few slots stand
   empty for a moment.
8. **An explicit `--jobs` still does not limit the suite** where it is the longest path (D64, finding 1). `TEST_WORKERS=<n>`
   does it by hand.
9. **The summary's `cmd` shows `TEST_WORKERS=4 npm test`** when the limit applies.

### Not covered

- A kill signal (`kill -9`) to the runner: no program can answer it.
- `tools/sitecheck.mjs`, `tools/gpugate.mjs` and `tools/bootcheck.mjs` still outlive a termination signal when they are run by
  hand.
