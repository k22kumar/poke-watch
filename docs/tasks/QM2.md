# QM2: the runner records what a run costs

**Type:** engineering refactor of the tools. No game code. Every gate gives the same verdict before and after.
**Written:** 2026-12-30, main 906d47e.
**Assumes:** D63 (the load audit's plan; nothing personal in a commit), D10, D17, D49, D50, D56. `docs/TESTING.md`
(what runs when) stays in force.

## Goal

A task can prove what it saved, and a repeated run can be counted. Today the gate runner records wall time only, and a
result dies with its worktree (docs/LOAD_AUDIT.md findings 10 and 16).

## Scope

1. Each gate's result holds its CPU-seconds (user plus sys of every process the gate started) and its peak memory.
   Where the platform cannot give them, the fields are null. The reading must not enter the gate's log, its output or
   its exit code.
2. Each summary holds what the run ran on: the commit's tree hash; the tree hash without `docs/` (keep
   `docs/OWNER_PATHS` in it); the Node version; the installed versions of the direct dependencies and of Playwright;
   the energy mode and the thermal pressure level at the start and at the end (null where the platform has none).
3. One line per run goes to a log under the shared git folder (`git rev-parse --git-common-dir`), so that it outlives
   the worktree: the date, the checkout's folder name, the commit, both tree hashes, the profile, the jobs, the wall
   time, and each gate's status, wall time and CPU-seconds.
4. Paths in a summary and in the log are relative to the repository. The `cmd` field holds absolute paths today.
5. `tools/loopstats.mjs` prints a load section: heavy commands per week from the session files (the rules of
   docs/LOAD_AUDIT.md "How to measure again"), and repeats from the run log (the same commit and profile; the same
   tree).
6. The runner prints a note when the `test` gate's CPU-seconds pass the median of the last recorded runs by 20 %. It
   is a note: it never fails a run.
7. `docs/TESTING.md` "Machine load" (D63 item 3). Say that the runner leaves four slots free, not four cores, and that
   `npm test` starts its own workers at any `--jobs`. Add two rules: a session does not start a heavy run beside its
   own heavy run; a session reads a gate's log under `.gates/` and does not run the gate again to see its output.
8. docs/LOAD_AUDIT.md "How to measure again": point the scan rules at the new section of `tools/loopstats.mjs`.

Accept when: a `base` run and a `render` run give the same verdict and note per gate before and after; every summary
holds the new fields; the `test` gate's CPU-seconds are within 5 % of a hand measurement with `/usr/bin/time -l`; no
summary and no log line holds an absolute path.

## Out of scope

Any change to what a gate checks, to a profile's gates, to the reuse rule or to a verdict. The scheduler and the
signals (QM4). A limit on test workers (QM4, and the owner's choice after QM1). `CLAUDE.md`. The guard files.

## Records to read

docs/LOAD_AUDIT.md (all). docs/tasks/GR.md. docs/LOOP_AUDIT.md "How to measure again". `scripts/gates.ts`,
`scripts/lib/gaterun.ts` (`runOne`, `summarize`, `checkSummary`: it accepts extra fields), `tools/loopstats.mjs`,
`tests/gates.test.ts`, `.claude/hooks/snapshot.mjs` (a tree made with a temporary index; read it, do not change it).

## Open questions

- Decide now (D10): how the CPU reading is taken. `/usr/bin/time -l -o <file>` around the gate is one way. Record the
  choice and what the reading itself costs.
- Can wait: nothing.

## Gate profile

`base`, and one `render` run before the change and one after. The brief names `render` so that the browser gates'
verdicts and logs can be compared (docs/TESTING.md "Machine load"). Start the two `render` runs when no game is open:
an open game disturbs `gpu-release`.

## Stop conditions

A gate's verdict or note differs between the two runs for a reason other than a disturbed speed gate. A gate's log
changes. `checkSummary` refuses a summary. The CPU reading changes a gate's exit code.

Take the next free F- and D-numbers across `main` and the branches in flight. Set the row to its end state on the
branch.

## Record (2026-12-30, `chore/qm2-run-cost`)

### What was built

1. `scripts/lib/runcost.ts`: the CPU reading, the tree hashes, the versions, the energy mode and the thermal pressure,
   the paths a record may hold, the run log's line and the CPU note.
2. `scripts/lib/gaterun.ts` `runOne` runs each gate under `/usr/bin/time -l -o <file>` on macOS and reads the file into
   `cpuSec` and `peakMemMB`. `scripts/gates.ts` writes them, the summary's `context`, and one line per run to
   `gate-runs.jsonl` in the shared git folder. The table has a "cpu s" column.
3. `scripts/lib/loadstats.mjs`: the scan rules of docs/LOAD_AUDIT.md and the repeats. `tools/loopstats.mjs` prints them.
4. `tests/runcost.test.ts`: 9 tests. No existing test changed.
5. docs/TESTING.md "Machine load", docs/LOAD_AUDIT.md (the method, findings 8 and 10), `tools/README.md`.

### Measured

`render` before (57af4d4) and after (3d094e1), no game or dev server open: 15 pass in both, 275.4 s and 275.0 s. Every
gate has the same verdict, exit code and note, except that `test` counts the 8 tests the branch had then
and `build` names its own run's folder. The logs
differ only in timings and in those 8 lines.

The suite's own cost varies from run to run, so one hand run does not prove the reading:

| Commit | CPU-seconds of `npm test` | Read by |
|---|---|---|
| 3d094e1 | 591.4 (`base`), 585.7 (`render`) | the runner |
| 3d094e1 | 608.9 | hand (`/usr/bin/time -l`) |
| 5c9efee | 560.1, 571.5 (`base`) | the runner |
| 5c9efee | 581.3 | hand, by the reviewer |

- At one commit the runner read 1.7 to 3.8 % under the hand run, and 8.0 % at most across all six.
- Like for like, on one run (the reviewer): `time` around a whole `base` run read 592.75 CPU-seconds, and its gates sum
  to 592.3 (0.1 %).
- `time` counts the browser's processes too. On `range-3d` it read 439.4 CPU-seconds, and a sampler that added up the
  process tree twice a second read 436.2. On `boot-3d`: 15.0 and 12.5. On `shapes-3d`: 4.3 and 4.1.
- The reading costs about 4 ms a gate. The facts about the run cost about 60 ms a run.
- The `render` run took 1633 CPU-seconds: `test` 586, `range-3d` 439, `site-3d` 431, the other 12 gates 177.
- The scan's gate hours per week equal the audit's from 2026-11-30: 14.4, 16.0, 2.4 and 1.3. Its reviewer runs up to
  2026-12-27 are the audit's: 145 runs, 9.5 h.

### Decided without asking (D10)

1. **The CPU reading is `/usr/bin/time -l` around the gate.** Alternatives: a sampler of the process list (about 30 ms
   of `ps` per sample, and it misses short processes), or a helper program. Criterion: within 5 % of a hand
   measurement. `time` prints a line on its own stderr when a signal ends a gate, so the gate gets its stderr through
   another descriptor and that line goes nowhere. On another system the fields are null.
2. **Peak memory is the largest single process**, which is what the system reports. The audit's 8.3 GB is the sum over
   all test processes: the two numbers do not compare. A sum needs a sampler.
3. **An interrupt goes to the gate, not to its `time`**, so a Ctrl-C stops what it stopped before
   (`tests/runcost.test.ts`). A termination signal is still QM4's.
4. **The tree without `docs/` is a real git tree**, made with a temporary index. It leaves small unused objects in the
   git folder, as the snapshot hook does.
5. **A path outside the repository's parent folder is recorded as `(outside)/<name>`**, because its folders can name
   the account. A sibling checkout's `.venv` is recorded as `../<checkout>/.venv/...`.
6. **The CPU note needs three earlier passes** and reads the last ten. `test` read 586 and 591 CPU-seconds in two
   profiles, so runs of all profiles are compared together.
7. **The schema stays `gates/1`.** The new fields are optional in `checkSummary`, so older summaries stay valid.
8. **A repeat counts once, under the closest match**: the same commit, else the same tree, else the same tree but for
   `docs/`. Runs with uncommitted changes never count.
9. **Weeks start on Monday in the machine's time zone**, as in the audit.

### Review round 1 (2026-12-30): FIX, 1 blocking item, 1 record item

- Blocking: the interrupt (item 3 above) had no test. Added; it fails when the signal goes to `time` instead.
- Record: the 5 % claim rested on one hand run at another commit. The table above names each reading.
- Noted by the reviewer, fixed too: a path after a colon or `file://`, and a bare home folder, stayed readable in a note.

### Review round 2 (2026-12-30): ACCEPT, 1 record item

- Record: the gates of the reviewer's `base` run sum to 592.3 CPU-seconds, not 592.4. Fixed above.
