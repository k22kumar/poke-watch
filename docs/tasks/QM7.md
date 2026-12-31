# QM7: speed checks that work beside an open game

**Type:** engineering refactor of the tools. No game code. Every other gate gives the same verdict before and after.
**Written:** 2026-12-31, main 377fd2e, by the task itself, on the owner's go of the same day (D76).
**Assumes:** D76 (the owner's answer), D75 (QM6: what happens after a speed check fails), D10, D17, D49, D50, D63 (no check dropped or
weakened; nothing personal in a commit), D64 (the suite stays fast), F123, F358. QM2, QM4 and QM8 (done).

## Goal

The owner never closes the game for a check. Today `gpu-release`, `perf-sim-mesh-50` and `shapechange` judge a time and look at nothing
else (docs/LOAD_AUDIT.md finding 15), so a busy computer reads as a slow build. F358: one build gave p95 1.94 ms and, beside other
graphics work, 4.40 ms.

The owner's answer (D76): "The check retries by itself and the work merges after one undisturbed result, so no slow build slips in. The
cost is that a merge can wait while you play."

## Scope

1. One module reads what other programs do while a check measures: the processor cores they keep busy, their share of the graphics chip, the
   thermal pressure and the low power mode. "Other" is everything that the check did not start itself. A reading that the platform cannot give
   is null, and null never makes a check disturbed. The module returns numbers only: no name of a program (D63 item 4).
2. The three checks watch during the time that they measure, and print the readings. When a reading is over its limit, the check is
   **disturbed**: it prints the reason, gives no verdict, and exits with a code of its own. This holds when its number is within the
   budget too.
3. The runner knows the status `disturbed`. It is not a pass and not a fail. The run is then not ok, so nothing merges on it.
4. The runner repeats a disturbed check by itself. It lets the other gates finish, waits until the machine is quiet, and runs that check
   alone. It repeats this until a reading is undisturbed or the waiting time is over. The waiting time is an option with a default. The summary
   keeps every attempt with its readings.
5. The pre-review check says "disturbed", not "failed", and names the way on.
6. Measure first, then set the limits. Read each check on a quiet machine, and beside: a paused game, a game in a hidden tab, the title, a
   game that plays, and a whole-suite run. Browsers stay headless. Record the numbers in "Record". A limit lies between the
   loads that leave the number alone and those that move it.
7. The rule texts: docs/TESTING.md, docs/PROCESS.md "Gates", `.claude/agents/task-reviewer.md` (check 5), `tools/README.md`,
   docs/LOAD_AUDIT.md finding 15.

Accept when:
- on a quiet machine each check gives the verdict it gives today, and a planted slowdown of the check's own work still fails: it is
  never called disturbed;
- beside a load that moves its number, each check says "disturbed", and passes by itself after the load ends, in the same run;
- beside a paused game, each check gives a verdict (if the measurement shows that a paused game leaves the numbers alone);
- the runner's part has tests with small stand-in gates: disturbed then pass, disturbed then fail, disturbed until the waiting time is over;
- no existing assertion in `tests/` changes.

## Out of scope

- The budgets, the crowd, the scenes and the method of the three checks (D49, D50).
- What happens after an undisturbed reading is over the budget: QM6 (D75). The two tasks change the same files; the one that merges second
  rebases.
- Every other gate. A profile's list of gates.
- `CLAUDE.md`, `.claude/settings.json`, the hooks, `docs/OWNER_PATHS`, docs/PROCESS.md "Owner's work". Game code.

## Data

No game data. The limits and the waiting time are values in one table beside the gates.

## Records to read

docs/ROADMAP.md D75, D76, F358. docs/LOAD_AUDIT.md findings 7 and 15, "The open game", "The open game after QM8". docs/tasks/QM2.md, QM4.md,
QM6.md scope 4. docs/TESTING.md "Machine load". `scripts/gates.ts`, `scripts/lib/gaterun.ts`, `scripts/lib/gateprofiles.ts`,
`scripts/lib/runcost.ts`, `scripts/perf-sim.ts`, `scripts/shapechange.ts`, `tools/gpugate.mjs`, `scripts/lib/prereview.ts`.

## Open questions

- Decide now: none. The owner answered what happens to finished work (D76).
- Decide now (D10): how other programs are read; the limits; the default waiting time; the form of the status.
- Needs play: nothing.

## Gate profile

`full`: the three checks are in `movement`, `world` and `render`, and the runner itself changes. `holdplay` may be not built yet.

## Stop conditions

- Other programs' graphics use cannot be told from the check's own.
- No limit separates a quiet machine from a load that moves the number.
- An existing assertion in `tests/` must change.
- A gate's verdict on a quiet machine changes.

Take the next free F- and D-numbers across `main` and the branches in flight. Set the row to its end state on the branch.
