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
