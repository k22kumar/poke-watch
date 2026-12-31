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
