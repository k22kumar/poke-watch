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
2. `scripts/lib/proctree.mjs`: stops a gate with everything it started, in processes that outlive the runner.
3. `scripts/lib/gateprofiles.ts`: measured `est` values, `slots` 6 for `range-3d` and `site-3d` and 2 for four other
   browser gates, `limited` on `test`, `limitOf`.
4. `package.json`: the `test` script reads `TEST_WORKERS`. Without it the command is the same as before.
5. `tests/gatestop.test.ts` (11 tests) and four tests in `tests/gates.test.ts`. No existing test changed.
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
- The same at 5ae52fe, with nothing else running that was noticed: 459 s, the suite 562 CPU-seconds, `site-3d` 99 s. A `base` run
  there took 52.9 s, and the reviewer's 46.4 s; the `base` runs on record from the day before took 42 to 66 s, one of them 102 s.
- `shapechange` read p99 2.55 ms before, 2.98 ms after and 2.46 ms at 5ae52fe (budget 3 ms). It runs alone after the parallel
  gates, and QM4 changes nothing in it. Something else ran beside it in the second reading; what, was not looked for. QM7's
  subject.
- The same at 5bebd4a, after the stop was reworked (review round 1): 464 s, the suite 124 s and 557 CPU-seconds, every verdict as
  before. The reviewer's `base` run there: 52.7 s, the suite 623 CPU-seconds.
- Power was not read.

Stopping a run. Each row is a runner started with `npx tsx`, with one gate that ignores signals and a child of it in a process
group of its own; the signal goes to the runner's whole process group, as from a terminal. "Beside the suite" is with every
core busy with `npm test`.

| Signal | Review round 1's code (5ae52fe), alone | Now, beside the suite |
|---|---|---|
| an interrupt | 6 of 6 left a process | 0 of 6 |
| a termination signal | 6 of 6 left a process | 0 of 6 |
| the same, again after 0.7 s | not run | 0 of 6 each |
| a kill signal | not run | 0 of 6 |

With the stop in a helper process, but without the watcher and the sweep of a gate that a signal ended, 8 of 8 termination
signals and 1 of 8 doubled interrupts still left a process beside the suite.

Real `render` runs (`npx tsx scripts/gates.ts --profile render`), once each, stopped while `site-3d` drew in its browser: an
interrupt and a termination signal to the whole process group, and Claude Code's own stop of a background command. 14, 15 and 14
processes carried the run's mark before; none was left 3.5 s after.

### Decided without asking (D10)

1. **The limit reaches `npm test` through an environment variable that its script reads.** Alternatives: a flag after `npm test
   --` (Node takes it for a file there: four tests of 0.7 s took 1.1 s with `--test-concurrency=1`), or a second command in the
   runner, which would be a second definition of the suite. Criterion: the gate stays `npm test`, and CI runs the same command.
2. **The rule compares paths, not profiles.** The suite is limited when another path of the run is longer than 125 s, the
   suite's time with four workers. Today that is `render`, `full` and combinations with them. A test pins which.
3. **A stopped gate's processes are found by their parents and by a mark in their environment** (`GATES_JOB`). A signal to a
   process group misses a browser, which has a group of its own. Parents alone miss a process whose parent ended first.
   Alternative: read the process list all the time; it costs work during every run. The list is read only at a stop, and
   nothing of it is kept. A list that cannot be read is not an empty one: the runner then says that a process may be left.
   **The stop does not run in the runner.** tsx kills the runner when it does not confirm a signal within 60 ms (read in its
   code), and a kill signal gives the runner no chance. One idle process per run waits at a pipe and stops what
   carries the run's mark when the runner is gone. Criterion: the table above. Cost: one more Node process during a run.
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

- A kill signal to the runner and to its watcher at the same time.
- A run started under `nohup` stops when its terminal closes: the runner now handles the hang-up signal (read in code; no file
  here starts a gate run with `nohup`).
- `tools/sitecheck.mjs`, `tools/gpugate.mjs` and `tools/bootcheck.mjs` still outlive a termination signal when they are run by
  hand.

### Review round 1 (2026-12-31): FIX, 2 blocking items, 3 record items

- Blocking: an interrupt to the whole process group killed the runner before it had stopped the gates (item 3 above). A second
  cause came out in the tests: a termination signal to the group ends a gate's `time` while the gate goes on, so the run took the
  gate for ended and finished. Now the stop runs outside the runner, a watcher stops what a dead runner leaves, and a gate that a
  signal ended is swept before it counts as ended.
- Blocking: a `ps` that failed counted as "no process left". Now it is read again; without any reading the gate's own process is
  still killed, and the runner says that a process may be left.
- Record: the table of stops, docs/TESTING.md "To stop a run", and `nohup` under "Not covered". Done.

### Review round 2 (2026-12-31): ACCEPT, 1 record item

- Record: "Measured" had no reading of the reworked code. Added.

### Follow-up (2026-12-31, `fix/qm4-limit-test`): the time-limit test on a busy machine

**Fault.** The first deploy run with this task that finished its tests failed, at 733cdd4, on one test of 1,101: "gatestop: a
gate over its time limit is stopped with what it started" read 0 pids where it expects 2 (`tests/gatestop.test.ts`). The live
site stayed on the version before.

**Cause.** The test's gate ignores the termination signal and prints its pid only once its program runs. The test gave it
1 s. A gate that has not reached its first line ends at the signal and prints nothing. The runner is right in both cases: the
gate is stopped, nothing is left, the next gate runs. The slow start on GitHub's machine is inferred, not measured there. Two
readings support it: a gate that starts 3 s late gives the same 0 pids here, and the failed test took 2.7 s. A gate that
ignores the signal cannot finish in under 3 s (the limit of 1 s and the 2 s of grace). The runner also starts a gate at a low
priority (`nice -n 10`), beside about 20 other starting processes in this file.

**Fix.** Only the test changed. It tries a limit of 1 s, then 5 s, then 20 s, until both pids are in the log. Every try checks
the limit, the exit, the next gate and the files left behind. Only a try with pids in the log proves that no process is left;
with no try that shows both pids, the test fails as before.

| The gate starts | The test before | The test now |
|---|---|---|
| at once | pass, 3.3 s | pass, 3.2 s |
| 3 s late | fail, 0 pids | pass, 8.5 s |
| 8 s late | not run | pass, 28.7 s |

**Alternatives.** One longer limit: every run would wait for it, and a slower machine would fail again. No check of the pid
count: the test could then pass without a gate that ignores the signal.

**Gate profile:** `base`. The runner, the gates and the game are unchanged.

**Review (2026-12-31): ACCEPT, 2 record items.** The wording of "Fault" and of "Fix". Done. The reviewer ran the old and the new
test against seven fault cases of the runner, made in memory. Both tests fail in six. In the seventh, the next gate never
runs, and neither test finishes.
