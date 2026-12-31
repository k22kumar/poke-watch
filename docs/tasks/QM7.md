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

## Record (2026-12-31, `chore/qm7-speed-checks`)

**How it works.** `scripts/lib/machineload.mjs` reads the machine; the three checks and the runner share it.
- *The graphics chip.* macOS counts the graphics time of each program (`ioreg`, no root). The module adds up what grew during the measured
  seconds, and leaves out the check's own processes (its process tree). It keeps no program's name.
- *The processor.* The busy time of all cores, less the check's own time, one reading per pass. `perf-sim` and `shapechange` time the same
  ticks in three passes and judge the fastest, so of three passes the quietest counts.
- *The machine itself.* Low power mode or thermal pressure at the start or the end.
- A check that is over a limit prints `machine:` and `disturbed:` lines, its number included, and exits with 75. A page that did not run
  (an error, no graphics times, a wrong scene) is still a FAIL.
- The runner gives the gate the status `disturbed`, lets the rest finish, then takes a reading of 5 s until three in a row are quiet, and
  runs the check alone. `--wait` (30 minutes) limits all waiting of a run together. Disturbed checks wait side by side: a game on the
  graphics chip does not hold back a check that needs the processor. The summary keeps each earlier try (`earlier`) and its log.

### Measured

The other loads: the built game in headless Chrome at 1728 x 1117, pixel ratio 2, 60 frames a second, and `npm test`. Another session's
headless browsers used the chip for part of the time; those readings are in the table as "another session".

`gpu-release`, WebGL 2 p95 at most 4.0 ms:

| Beside | Others' share of the chip | p95 (ms) |
|---|---|---|
| Nothing | 7 %, 5 %, 1 %, and 0 % (six readings, three of them the reviewer's) | 2.46, 2.50, 1.99, and 2.46 to 2.63 |
| A paused game | 3 %, 3 %, 0 %, 0 % | 2.55, 2.58, 2.44, 2.62 |
| The title | 17 % | **4.45** |
| A game that plays | 24 % | **5.16** |
| A game that plays, and another session | 58 % | **9.04** |
| Another session | 25 %, 34 %, 52 % | 2.35, 2.07, 3.41 |
| The title or a paused game, and another session | 26 %, 55 %, 52 % | 2.01, 1.87, **4.25** |
| A game that plays for a part of the 8 seconds | 3 %, 8 %, 9 %; in the busiest second 24 %, 30 %, 26 % | 2.75, 2.37, **4.56** |
| Other graphics work for a part of the time (the reviewer) | 7 to 9 % | 2.86, 2.91, 3.09 |
| Light graphics work for 1 s in 8 (the reviewer, 8 runs) | 1 to 3 %; in the busiest second 5 to 15 % | 2.50 to 3.35 five times, **4.39, 5.26, 5.51** at 9, 7 and 7 % |
| The same (3 runs) | 2 to 5 %; in the busiest second 11, 5 and 15 % | 2.48, **4.18**, 2.39 |

- On a quiet machine the number is between 1.99 and 2.63 ms. Beside other work it is between 1.87 and 9.04 ms. That other work can make it
  smaller is not established. A number that moves this much proves nothing, so a disturbed one within the budget is no pass.
- The limits: 10 % of all the time, over every quiet and paused reading and under the title's; and 20 % of the busiest second. The check judges
  its slowest 5 % of frames, about 0.4 of the 8 seconds. So a short load moves the number while the mean stays low: 9 % gave 4.56 ms, a
  wrong FAIL (review round 1). Of the quiet and paused seconds the busiest read 20 % (at 2.50 ms), all others 12 % or less.
- These two limits miss a second of light work, which can also put the number over the budget (4.18 ms at 5 %). No single limit separates it from
  ordinary use of the computer. So a number **over the budget** has a stricter one: no second over 3 %. Then a FAIL comes only from a run with no
  second over 3 % (an idle chip reads 0 to 3 % in a second; ordinary use of the computer reads more, up to 20 %), and any other number over the
  budget is disturbed and is read again. This cannot
  let a slow build through, because a disturbed check is no pass. What it costs: a slow build may need some repeats
  before it is called a FAIL, and one that never meets a quiet moment within `--wait` ends "disturbed". It does not merge either way.

`shapechange` (p95 at most 2, p99 at most 3 ms) and `perf-sim-mesh-50` (the same bar), min of 3:

| Beside | Others' cores | `shapechange` p95, p99 | `perf-sim-mesh-50` p95, p99 |
|---|---|---|---|
| Nothing (the repeats of the `full` run) | under 1 | 0.99, 2.48 | 0.38, 0.42 |
| Another session's work (the first tries of the `full` run) | 4.9 and 7.5 | 1.11, 2.53 | 0.39, 0.45 |
| Nothing | 1 to 2 | 1.06, 2.49 | 0.40, 0.45 |
| A paused game | under 1 | 1.04, 2.52 | 0.38, 0.43 |
| `npm test` with 4 workers | 6 to 9 | 1.19, 2.64 | not read |
| `npm test`, 15 workers, for about half of the check | 15 | 1.23, 2.82 | 0.38, 0.43 |

- `shapechange`: the limit is 5 cores. 4.9 leave its number alone, 6 to 9 move it. A game keeps 1.8 cores busy (QM1).
- `perf-sim-mesh-50`: the limit is 8 cores. 7.5 leave its number alone. The largest load, 15 cores, covered one of its three runs. It did not
  move the min of 3, but the raw p99 went from 0.67 to 1.57 ms.
- The first commit had 4 cores for both. The `full` run then repeated two checks whose numbers had not moved, which cost 2.5 minutes.

A planted slowdown is a FAIL, not "disturbed": `gpu-release` with 900 Pokémon 4.51 ms (others at most
1 % in any second; its two tries before met ordinary use, 19 and just over 3 % in one second, and said "disturbed"); `shapechange` with 260
Pokémon p95 2.31, p99 3.53 ms (others 2.1 cores); `perf-sim` at 50 with Node's optimiser off p95 4.94, p99 10.62 ms (others 6.8 cores).

**In the runner.** Two runs met a load, and the check passed by itself in the same run.
- The `full` run of the first version (81318b0, before the rebase onto HC-P; 725 s) met another session's work. `perf-sim-mesh-50` and
  `shapechange` said "disturbed" (7.5 and 4.9 cores, over the first limit of 4; today's limits of 8 and 5 would let both judge), waited 15 s
  each for three quiet readings, and passed on the second try.
- The reviewer's `render` run of 157cfd2, beside a graphics load: `gpu-release` said "disturbed" (32 %, 2.02 ms), then passed (0 %, 2.51 ms).

**Ordinary use of the computer** can hold `gpu-release` back too: an app and the window system together read 19 % for some minutes.
- Not measured: a hidden tab. Headless Chrome cannot hide a page. QM1 read 0 draws a second there, like a pause since QM8.
- Not measured: the owner's own window at 120 frames a second. It draws more than the stand-in, so it is over the limit sooner.

### Decided without asking (D10)

- *A status of its own, not a kind of "fail"*. The row says "never pass or fail". `counts.disturbed` is in a summary only when it is not 0, so older
  summaries and the tests of their form stay valid.
- *Low power mode and thermal pressure count as disturbed.* Alternatives: only print them. Both slow the machine itself, so a verdict would be
  about the machine. Their effect on the numbers was not measured. Cost: work that finishes in low power mode waits until the mode changes.
- *Two limits for the graphics chip, the mean and the busiest second.* Alternatives: the mean alone (it let a wrong FAIL through); the busiest second
  alone (the title holds the chip 14 to 19 % of every second, and a quiet one can read 20 %).
- *A stricter limit for a number over the budget.* Alternatives: the strict limit for every number (ordinary use of the computer would hold back
  checks that pass); a control scene in the same run (more code, and QM6 brings `main`'s version as the control). The wait before a repeat uses
  the ordinary limits, so a slow build beside light work repeats until a quiet moment or the end of `--wait`.
- *The limits and the waiting time are at the top of `scripts/lib/machineload.mjs`* (`LIMITS`, `REPEAT`), not in the gates' table: `gpugate.mjs`
  runs in plain Node and cannot read the TypeScript table. A gate names its row (`speed`).
- *30 minutes of waiting.* A run holds its session meanwhile. `--wait` changes it.
- *The reading is in the checks, not around them in the runner.* Only the check knows the seconds in which it measures, and a check that is run by
  hand has the same guard.
- *The first try runs although the machine is already busy.* A wait first would hold the run for a load that ends by itself.
- *`okLines` gates may show a line of their own in the note*, so that `gpu-release` shows its number and its reading.

### Not covered

- Linux and Windows: no graphics reading, no thermal reading. The checks give a verdict there and say "not read".
- A program that runs on the graphics chip and ends between two readings (1 s) takes that second's time with it.
- Work that falls across two readings of a second is split between them: 5 % of a second can read as about 2.5 % in each, under the strict limit. A
  wrong FAIL is then still possible. None was measured under 5 %.
- Memory traffic of other programs is not read.

### Review round 1 (2026-12-31): FIX, 1 blocking item, 5 record items

- Blocking: `gpu-release` judged beside a load that covered only a part of the measured time, because the mean stayed under 10 %. Now the
  busiest second has a limit too. A test holds a burst whose mean is under the limit.
- Record: the quiet readings, "also faster", what the runs show, the place of the settings, the name of the first version. Done.

### Review round 2 (2026-12-31): FIX, 1 blocking item, 3 record items

- Blocking: light graphics work for one second in eight, under both limits, still gave a wrong FAIL in 3 of 8 runs. Now a number over the budget
  needs a chip that was quiet in every second. A test holds such a burst.
- Record: the readings of the short bursts, the planted slowdown read again, this entry. Done.

### Review round 3 (2026-12-31): ACCEPT, 4 record items

- Record: what an idle second reads, the planted slowdown's second reading, the gap between two readings, the slow build that never meets a quiet
  moment. Done.
