# The load audit (2026-12-30)

The owner heard the fans whenever Claude ran checks, and asked whether the work harms the computer and what should
change (ticket QM). This file records what was measured, what it showed, and which task takes each finding. The owner
approved the plan on 2026-12-30 (docs/ROADMAP.md D63). Ticket QM was the audit; QM1 to QM9 hold the work.

Three rules for this record, and for every later entry in it:
- A finding says how it is known: measured, read in code, or suspected.
- High use of the machine is not a fault by itself. Each finding says whether the work is needed.
- Nothing personal goes in (D63). Write numbers and repository paths. Leave out account names, absolute paths, the
  raw output of a system tool, lists of the machine's apps or processes, and clock times.

## The answer in brief

1. Nothing is broken. At full load macOS reported no thermal pressure, no slowdown and no memory shortage. The machine
   was idle again 2 s after each run, and no process stayed behind.
2. A whole-suite run is loud by design. It fills all 16 cores for about 33 s, and the system draws about 83 W against
   about 10 W idle.
3. The energy mode on the power adapter was High Power. Apple says that mode lets the fans run faster and adds fan
   noise. It made the test suite no faster (QM1, one run in each mode), and the owner changed it to Automatic (D64).
4. The complaint does not follow the amount of checking (finding 4). It points at what else ran: the open game, the dev
   server, four render-profile runs in one evening, and the energy mode.
5. Real waste exists: a rebuild every second by the dev server while a game tab is open (fixed by QM3), a page that
   draws at the display's rate in every state (fixed for a pause, the end screen and the title by QM8),
   repeats that prove nothing new, and work inside the suite that proves nothing.
6. Fewer test workers do not make less heat. They halve the peak and double the time.

## How to measure again

Every command here prints numbers only. Do not paste the raw output of `ioreg`, `system_profiler`, `ps` or `pmset` into
a record: it carries serial numbers, hardware ids and the names of the machine's apps.

CPU-seconds and wall time of a command and every process it starts (user plus sys is the CPU time), and the peak memory
of its largest process. The gate runner records the same reading for every gate (`cpuSec`, `peakMemMB`; QM2):

```
/usr/bin/time -l sh -c 'npm test >/dev/null 2>&1'
```

The same suite with a worker limit:

```
/usr/bin/time -l sh -c 'npx tsx --test --test-concurrency=4 tests/*.test.ts >/dev/null 2>&1'
```

System power, without an administrator password. The battery controller keeps two counters. Read them twice; the
difference of the first, divided by the difference of the second, is the mean power in milliwatts between the reads.
The counters move about once a minute, so hold each state for two minutes or more. Apple does not document these
counters: use them to compare runs, not as absolute values.

```
ioreg -rw0 -c AppleSmartBattery | grep -oE '"(AccumulatedSystemLoad|SystemLoadAccumulatorCount)"=[0-9]+'
```

The thermal pressure level (0 is nominal; any other value means macOS reports thermal pressure):

```
notifyutil -g com.apple.system.thermalpressurelevel
```

The energy mode (`powermode` 0 is Automatic, 1 Low Power, 2 High Power). `system_profiler` prints "Low Power Mode: Yes"
for mode 2: do not use it for this.

```
pmset -g custom
```

The share of the cores that is busy (100 minus the third number of the last line):

```
iostat -n 0 -w 1 -c 2
```

Fan speed and temperatures need an added tool (for example `macmon`) or an administrator command; the owner chose
neither for QM1. The graphics chip's
"Device Utilization" is not a load measure on this machine: it read 75 % while the system drew 6 W.

The session numbers come from the Claude Code session files of this repository on this machine, as in
docs/LOOP_AUDIT.md. The load section of `node tools/loopstats.mjs` prints them: heavy commands per week, and the
repeats from the gate runner's log. The rules live in `scripts/lib/loadstats.mjs` (`heavyRuns`, `heavyScan`,
`repeats`; tests: `tests/runcost.test.ts`), moved there from the audit's one-off scripts by QM2:
- A gate run is a Bash command that runs `scripts/gates.ts` without `--list`. A whole-suite run is `npm test`,
  `npm run check`, or `tsx --test` with `tests/*.test.ts`. The section counts the two apart; a gate run holds a
  whole-suite run too.
- A command counts only when that text is outside quotes and heredocs, and the shell segment is not `grep`, `git`,
  `echo` or a wait loop. A looser match counted 77 text mentions as runs.
- A command's time is its result's time minus its start. A background command ends at its end notice.
- Another machine, or this one after old session files are removed, shows other numbers.

## What was measured

The owner's machine: 16 cores (12 performance, 4 efficiency), two displays, one at 144 Hz, on its power adapter.
`npm test` is 139 files and 1047 tests, one process per file. Node starts cores minus one workers: 15.

| State | Wall time | CPU-seconds | Cores busy | Memory of the node processes | System power | Thermal pressure |
|---|---|---|---|---|---|---|
| Idle, the editor open, no game | - | - | about 1.4 of 16 | 0.5 GB | about 10 W | nominal |
| `npm test` as it runs today (15 workers) | 44.3 s | 579 | 16 of 16 for 33 s | 8.3 GB peak | about 83 W | nominal |
| `npm test` with 4 workers | 99.5 s | 485 | about 5 | 3.4 GB peak | about 47 W | nominal |

- Energy above idle: about 3.0 kJ with 15 workers, about 3.5 kJ with 4.
- The thermal state was read three ways (`pmset -g therm`, the pressure level above, the application thermal state).
  All said nominal. No swap was in use.
- The per-test times of one gate log sum to 534 s. 15 tests of 5 s or more take 153 s; 61 tests of 2 s or more take
  288 s.

From the session files of 2026-11-28 to 2026-12-30 (older files are gone, so totals are lower bounds):

| What | Number |
|---|---|
| Hours of gate runs per week, from 2026-11-30 | 14.4, 16.0, then 2.4, 1.3, 0.5 |
| Whole-suite runs | 476, about 76 CPU-hours (estimate); 30 and 16 in the last two calendar weeks |
| Time with a heavy command running | about 42 to 46 h; two or more at once for 4.4 h (about 10 %) |
| Gate runs by reviewer subagents | 145 runs, 9.5 h; `base` only since 2026-12-10 |
| Gate runs since 2026-12-18 on a head that differed in records only | 18 of 85 runs, 28 % of the gate time |
| Merges since 2026-12-04 whose tree equalled the branch head's | 32 of 32 (83 of 91 ever) |
| The render profile on 2026-12-29 | 4 runs; `gpu-release` failed beside the open game in 3 |
| One render run | about 295 s; 174 to 184 s of it is `range-3d` and `site-3d` |
| The dev server on 2026-12-29 | 92 CPU-minutes in 4 h 50 min, with no source change |
| The disk-write counter | about 330 GB in three days (not attributed) |

## What is normal and stays

| What | Measured |
|---|---|
| A whole-suite run that fills every core for under a minute | Thermal pressure nominal, no slowdown. Apple calls the fans' sound under load "a normal part of the cooling process" |
| The standing load | All standing processes together average 1.4 % of the machine |
| The hooks | 5 short processes per Bash call: about 1 CPU-hour in the month. The guard takes 34 ms a call (docs/LOOP_AUDIT.md) |
| Process hygiene | No leftover process, live or in the month's records |
| One process per test file | Two tests need a fresh process. One process for all tests was tried in the loop audit: no gain |
| The build | 0.4 to 0.8 s |

## The findings

1. **A whole-suite run fills every core at any runner setting** (measured). `--jobs` and a gate's `slots` count slots,
   not cores: `npm test` starts 15 workers whatever they say. `--jobs 3` and `--jobs 12` give the same 44 to 45 s.
   `nice` gives way to other programs and removes no work. Task QM4; the suite stays fast (D64), and QM4 may limit its
   workers only where the tests are not a run's longest path. Done by QM4 (2026-12-31): four workers in `render` and
   `full`; every other profile as before.
2. **The energy mode on the adapter was High Power** (measured). Apple: "High Power Mode allows the fans to run at
   higher speeds" and "you may hear additional fan noise"; Automatic is the default. QM1 found the test suite no faster
   with it (one run in each mode). The owner stays on Automatic (D64).
3. **Fewer workers trade the peak for time, at about equal heat** (measured, the table above). QM1 measured it again
   with the same result. The owner keeps the fast run (D64).
4. **The complaint does not follow the amount of checking** (measured). Gate runs took 14 to 16 h a week in early
   December and 0.5 to 2.4 h a week since. The complaint came on 2026-12-29 and 2026-12-30. What ran then: the open
   game, the dev server, four render-profile runs in one evening, and the energy mode. QM1 gives the watts of each
   source; what made the fans loud stays open without fan speed.
5. **The run after a merge repeats a check of identical content** (measured in git). A `--no-ff` merge of a branch
   that holds `main`'s tip makes a commit whose tree equals the branch head's. Of 57 such runs on record one failed,
   from packages that differed between the two checkouts (one investigator's reading). Done by QM6 (2026-12-31): identical inputs reuse
   the branch head's result, and other content is checked in the task's worktree.
6. **A commit that changes records only reruns the whole profile** (measured). A result is found by commit and
   profile only. CX measured the same in the main checkout (7 of 48 `base` runs); with the render profile it is 28 %
   of the gate time since 2026-12-18. Done by QM6 (2026-12-31): the runner reuses a run whose inputs are identical outside `docs/`.
7. **One failed speed check forces the whole profile again** (read in code, measured). The runner cannot rerun one
   gate. A `gpu-release` failure of 26 s costs another run of about 295 s with the whole suite. Done by QM7 (a disturbed check)
   and QM6 (2026-12-31): only the check over its budget is read again, beside `main`'s version, and `--again` repeats only an
   inconclusive one.
8. **The render profile draws the same merge check twice in software** (measured; checked by a second reader).
   `range-3d` and `site-3d` both run `tests/browser/range.py` on SwiftShader: 510 frames each on the CPU. Both
   environments are a recorded requirement (D50). Measured by QM2 (2026-12-30): 439 and 431 CPU-seconds, 53 % of a
   render run's 1633; `range-3d` alone keeps about 6 cores busy for 70 s. Done by QM6 (2026-12-31): the page from the disk plays a short
   form (docs/tasks/QM6.md "Record" has the numbers).
9. **The runner's limits are not real, and a killed run does not stop** (read in code). A software-drawn gate counts
   as one slot and uses several cores. The runner handles only the interrupt signal and has no time limit per gate;
   `tools/sitecheck.mjs`, `tools/gpugate.mjs` and `tools/bootcheck.mjs` outlive a termination signal. The `est` values
   date from the runner's first commit (`test` 240 against 39 to 70 s) and order the queue badly. A worktree without
   `.venv` skips the Python gates: 13 runs, 11 whole reruns (none since 2026-12-21, by habit). The copy of the build
   under `<run>/site-3d/site` is never pruned. Done by QM4 (2026-12-31, docs/tasks/QM4.md). Not changed: the three tools
   still outlive a termination signal when they are run by hand; the runner ends them with all they started.
10. **The runner records wall time only, and a result dies with its worktree** (read in code). No task can prove a
    saving in CPU time, and repeats cannot be counted without the session files. Done by QM2 (2026-12-30).
11. **Part of the suite's work proves nothing new: an estimated 15 to 20 %** (mechanisms read in code; the seconds are
    one investigator's estimates). `tests/envplants.test.ts` reads and parses three 1 MB files 3,267 times (19 s).
    `tests/fixtures/testmaps.ts` makes an 80 m map by default for scenes of 13 to 30 m (35 s). The seven replay
    scenarios run 28 times where 13 carry every assertion (14 s). The camouflage lint converts the same pixels again
    for each background tone (30 s). QM1's profile: 64 % of the lint file's time is one helper function made again for
    every pixel. Task QM5.
12. **33 of the 64 test files that build a run never free it** (counted). The cost is memory, not time. Task QM5.
13. **The page draws a full frame at the display's rate in every visible state** (read in code; checked by a second
    reader; measured by QM1: 120 draws a second and 12 to 22 W above no game on the laptop screen). `src/main.ts` has
    no frame cap, no drawing on demand and no handling of focus or visibility: playing, paused, the end screen and the
    title all draw. A hidden tab stops only because the browser stops animation frames. The scene draws at the
    display's full pixel ratio. Done by QM8 (2026-12-30): a pause and the end screen stand still, the title draws at most
    60 frames a second, 30 without the focus. Play draws at the display's rate: the owner's choice (D67).
14. **A paused run gets dearer with time** (read in code; checked by a second reader; QM1 read about 27 W paused with
    a full list against 21 W playing). Ambient particles spawn on the
    wall clock and age on the sim clock, which stands still: up to 2,500 after about 8 minutes
    (`src/render/renderer.ts`, `src/render/pixelfx.ts`). Done by QM8 (2026-12-30).
15. **The speed checks cannot tell a disturbed machine from a slow build** (read in code). `gpu-release`,
    `perf-sim` and `shapechange` judge a number and look at nothing else. Done by QM7 (2026-12-31, docs/tasks/QM7.md): each reads
    what other programs do while it measures, says "disturbed" over a limit, and the runner repeats it on a quiet machine.
16. **Committed records hold absolute paths of this machine** (measured, `git grep`). F336; the owner decides about
    the published lines. D63 keeps such paths out of new commits.

## Suspected, not confirmed

QM1's verdicts are under "The verdicts" below: S1 and S2 confirmed, S3 open, S4 not supported.

| # | Suspicion | Why | The check (in QM1) |
|---|---|---|---|
| S1 | The dev server rebuilds the page on every poll of an open game tab, and rewrites 16 MB each time | The page fetches `balance.txt` once a second (`src/ui/balancelive.ts`). esbuild's server builds on a request (`scripts/dev.mjs`). The record: 29 % of a core for 4 h 50 min with no source change | Count the "rebuilt" lines in one minute with a tab open, hidden and closed |
| S2 | The same navigation mesh is built about 2,000 times in one suite run: 200 to 250 s of the 534 s | A build takes about 0.3 s on the range, and nothing is kept between two runs (`src/sim/navseam.ts` `navFor`). The count comes from reading loops, not from a counter | One suite run with `NavBridge.clock` set, printing each process's count and time |
| S3 | The Claude Code panel costs about 0.6 of a core while a session writes | The window server and the editor's graphics helper read 40 % and 20 % of a core while a session wrote, and under 1 % when all were idle. Two readings at two times | Read both with the setting `prefersReducedMotion` off and on |
| S4 | The fans became noticeable when the energy mode changed | The energy settings were last written on 2026-12-28. Which setting changed is not recorded | The owner's memory, and the mode comparison |

## Not measured

- Fan speed and the chip's temperature.
- The cost of a fully covered window.
- A whole suite run on the efficiency cores.
- The graphics chip's share. (The CPU-seconds of the `render` gates: docs/tasks/QM2.md "Measured". The gates of the
  other profiles are recorded by their next runs.)

Verification. A second reader checked findings 8, 13 and 14 and S1. The audit's lead checked again, in git or in the
code, findings 1 to 3, 5, 10, 12 and 16, the first two items of 11, and the mechanisms of S1 and S2. Findings 4, 6, 7,
9 and 15 and the session numbers rest on one investigator; its timing sum and the runner's own differ by 3 %.

## What the choices rest on

- Apple, the energy modes: https://support.apple.com/en-us/101613 (the quotes of finding 2; Low Power Mode "helps
  reduce fan noise").
- Apple, fans: https://support.apple.com/en-us/101576 ("This rushing-air sound is a normal part of the cooling
  process").
- Apple, thermal states (nominal, fair, serious, critical; fans may become audible at fair):
  https://developer.apple.com/library/archive/documentation/Performance/Conceptual/power_efficiency_guidelines_osx/RespondToThermalStateChanges.html
- Node.js 24, the test runner: `--test-concurrency` defaults to `os.availableParallelism() - 1`, and it is not among
  the options `NODE_OPTIONS` may carry, so a limit must be a flag: https://nodejs.org/docs/latest-v24.x/api/cli.html
- Chrome: "Chrome does not call `requestAnimationFrame()` when a page is in the background"
  (https://developer.chrome.com/blog/background_tabs). A visible window keeps its rate.
- `macmon` reads power and temperatures "without requiring root access", and its output lists fan speed:
  https://github.com/vladkens/macmon
- Claude Code, the panel's animation: the setting `prefersReducedMotion`
  (https://github.com/anthropics/claude-code/issues/82391).
- The efficiency cores, measured here on 2026-12-30: under `taskpolicy -b` the same work took 4.7 times the
  CPU-seconds and about 6 times the wall time. `nice` changed nothing measurable.

## Looked at and left

- Fewer workers as the fix: the same heat in twice the time (finding 3). The owner keeps the fast run (D64).
- One process for all tests: no gain in the loop audit, and two tests need a fresh process.
- Running only the suites a change touches, everywhere: the edit loop already does it by hand (614 targeted runs
  against 476 whole ones), and a missed dependency would skip a check silently.
- One queue for every session on the machine: pile-ups are 10 % of the heavy time, most of it in one week. Look again
  when QM2's log shows them.
- Low Power mode all the time: it lowers the heat and slows the speed checks, which would then fail wrongly. Possible
  after QM7. QM7 (2026-12-31): a speed check gives no verdict in Low Power mode, so finished work would wait until the mode changes.
- A quiet mode on the efficiency cores: about 1 W above idle, for an estimated 11 minutes a run (QM1), and the
  software-drawn gates have time limits. The owner wants no quiet mode (D64).
- The guard table's tests in one process (about 10 s): the guard is the owner's safety tool, so each row keeps its
  real process unless the owner says otherwise.
- The editor's file watcher and the system's file index on `.gates/` and `dist/`: measured, under 1 % of a core.
- The line "leaving four cores free" in `CLAUDE.md`: QM2 corrects docs/TESTING.md; `CLAUDE.md` changes on the owner's
  word only.

## The owner's open decisions

All are answered: 1, 2 and 7 on 2026-12-30 (D64), 3 to 6 and 8 on 2026-12-31 (D75, in the owner's words). QM6 built the second group
(docs/tasks/QM6.md, with the numbers they were asked with; the rules are in docs/PROCESS.md "Gates").

1. The energy mode on the power adapter: **Automatic** (D64).
2. A tool that reads fan speed for QM1: **neither; measured without fan speed**.
3. After a merge, when nothing differs from what was checked: **reuse the result**, only when every input is identical; otherwise check in
   a clean, isolated workspace (D75).
4. After a commit that changes records only: **reuse the last result, with a guard test** (D75).
5. When one speed check fails: **run that check again alone, with every reading shown**. A good retry does not prove that the machine was the
   cause; a confirmed regression and an inconclusive reading are told apart (D75).
6. The reviewer's own repeat of `base`: **the reviewer reads the recorded result** and verifies that it is complete, valid and for the
   exact inputs. It runs more when the evidence is insufficient (D75). The audit's first option was to keep the repeat.
7. Quiet or fast test runs: **fast, no quiet mode**, with the owner's conditions (D64).
8. The merge check drawn twice in software: **the complete play runs on the served site, a short one from the disk**; both run complete when
   a change makes it necessary (D75). The audit's first option was the other way round.

## QM1's table

Measured on 2026-12-30 on the machine above, on its power adapter, at 57af4d4, in High Power mode except where a row
says Automatic. The owner chose to
measure without fan speed (docs/tasks/QM1.md "The owner's answers"), so no row holds a fan speed or a temperature. The
scripts are on the branch `spike/qm1`, never merged: `git show spike/qm1:scripts/spike/<file>`.

How the power numbers are made. The battery controller's counters move once a minute. Each load starts on such a tick
and is read to the first tick after its end. "Energy above idle" is the mean power of that window minus the idle power,
times the window. "Power during the run" is that energy spread over the run's own time, plus idle. A two-minute pause
follows each load. The load before it is over by then: the pauses read 7.6 to 8.0 W, and 6.6 W after the Automatic run.
The Automatic row uses the High Power idle; with 6.6 W it gives 3.0 kJ and still 77 W.

### The suite

`npm test`: 1047 tests, 987 pass and 60 todo in every whole run of the table.

| State | Wall time | CPU-seconds | Cores busy (mean) | Seconds with all 16 busy | Memory of all processes | Power during the run | Energy above idle | Thermal pressure |
|---|---|---|---|---|---|---|---|---|
| Idle, the editor open, no game | - | - | 0.4 | 0 | - | 7.5 W | - | 0 |
| 15 workers (as it runs today) | 42.0 s | 570 | 13.8 | 31 | 7.7 GB | 81 W | 3.1 kJ | 0 |
| 11 workers | 44.6 s | 542 | 12.3 | 1 | 6.1 GB | 78 W | 3.2 kJ | 0 |
| 8 workers | 52.8 s | 501 | 9.9 | 0 | 4.9 GB | 70 W | 3.3 kJ | 0 |
| 4 workers | 99.1 s | 482 | 5.2 | 0 | 3.0 GB | 43 W | 3.6 kJ | 0 |
| 15 workers, Automatic mode | 42.3 s | 574 | 13.9 | 31 | 7.5 GB | 77 W | 2.9 kJ | 0 |
| 15 workers on the efficiency cores, stopped after 180 s | over 180 s | - | 4.1 | 0 | 6.7 GB | 9 W | 0.2 kJ in 180 s | 0 |

- Command: `node scripts/spike/qm1-power.mjs <out dir> idle w15 w11 w8 w4 ecores`. One run each. The Automatic row
  ran the same 1047 tests on the spike branch after QM2's merge, without QM2's new test file.
- The first navigation-count run was thrown away too: the counter itself broke 20 tests, and the repeat passed.
- The first pass ran beside another session's checks. Its idle, 15, 11 and 8-worker rows were thrown away and measured
  again; the 4-worker and efficiency-core rows had no such load (busy core-seconds within 6 % of the run's own for the
  4-worker row). The script now waits for a quiet minute and marks a row that other programs disturbed.
- 11 workers cost 2.6 s of wall time and almost remove the time with every core busy. The power drops by only 3 W.
- The energy is the same within 15 % at every worker count: finding 3 holds.
- The energy mode changes neither the time nor, beyond what one run can show, the power (77 W against 81 W).
- **The efficiency cores draw about 1 W above idle.** In 180 s, 170 of the 1047 tests had reported. The whole run was
  not timed. An estimate from the audit's factor (4.7 times the CPU-seconds, on 4 cores): about 11 minutes and under
  1 kJ. Tests with a time limit were not reached, so whether the whole suite passes there is open.

### The dev server (S1)

| State | Seconds | Builds | CPU-seconds of the server | Written to `dist/` |
|---|---|---|---|---|
| No page | 15 | 0 | 0.4 | 0 |
| The game page open and visible | 60 | 60 | 27.2 | about 970 MB (16.2 MB a build) |
| The page closed | 15 | 0 | 0.2 | 0 |

- Command: `node scripts/spike/qm1-dev.mjs`. The page ran in headless Chromium, at the title. The output was
  printed once and not kept, and no thermal pressure was read.
- QM1 did not measure a hidden tab. The bytes are the builds times the size of the files that changed.
- After QM3, with the page open for 60 s: no rebuild, 0.85 CPU-seconds, nothing written (docs/tasks/QM3.md "Measured").
  Since QM3 the "rebuilt" line prints only when the page's bytes changed.
- Measured again on 2026-12-30 with esbuild's own build starts counted, 60 s a state (docs/tasks/QM3.md "The hidden
  tab"): no tab, a tab on the title, a tab told that it is hidden, and the tab closed: 0 builds, 0 files and 0 bytes
  written, 0.9 to 1.4 % of a core each. The hidden tab asked for nothing; before that change it asked once a second.
- Since 2026-12-31 the server keeps its files in memory: a start, a page load and a save of a source file write 0 bytes
  (docs/tasks/QM3.md "Nothing written").

### Navigation builds (S2)

One suite run with a counter around `NavWorld.build` (`QM1_NAVLOG=<file> npm test` on the spike branch):

- 2,563 full builds in 74 processes, 255 s of the 512 s that the tests' times sum to. The times are wall time inside a
  process, while 15 processes share the machine.
- About 214 s of it repeats a build that the same process had already made from the same map and the same rules. The
  estimate gives every build of a file that file's mean cost.
- `tests/rig3d-aim.test.ts` alone builds one mesh 900 times (22 s). The next: `aim3d` 79 (13 s), `viewsample` 33
  (12 s), `jumpcontrol` 20, `balance` 21, `combat` 21 (9 s each).

### The camouflage lint (finding 11)

`tests/envwater.test.ts` under Node's CPU profiler (`npx tsx --cpu-prof`; `node scripts/spike/qm1-prof.mjs <profile>`):
8.1 s, of which the lint takes 7.5 s.

- 5.2 s (64 %) is one side effect of the loader, not colour work. `labLin` in `scripts/lib/rangelint.ts` makes its inner
  function `t` again on every call, once per pixel and tone. `tsx` names every such function through a helper
  (`__name`), and the naming costs more than the conversion.
- Moving `t` out of `labLin` should remove most of it with the same numbers. QM5 proves that.
- The conversion also repeats for each tone, and the naming cost sits inside those repeats. The two savings overlap:
  QM5 measures which to take.

### The open game

In the owner's Chrome, on a private build of the game, guided by `node scripts/spike/qm1-game.mjs <build dir> <out
file>`. The page counted the scene's draws by itself, in place of `pokewatchThree.collect(30)`. Each number is one
whole minute after a settling time of up to a minute; the paused row is nine minutes in a row. Thermal pressure was 0
at the end of every state (one reading each).

| State | Power | Cores busy | Draws a second | Particles in the list |
|---|---|---|---|---|
| No game tab | 6.2 W | 0.4 | 0 | - |
| Title | 19.3 W | 1.7 | 120 | 25 |
| Playing (the test bot), laptop screen | 21.2 W | 1.8 | 120 | 40 |
| Playing, laptop screen, Automatic mode | 23.5 W | 1.8 | 120 | 36 |
| Playing, external screen | 15.8 W | 1.9 | 144 | 111 |
| Visible without focus | 21.1 W | 1.8 | 120 | 46 |
| Covered by another window | 17.9 W | 1.8 | 120 | 48 |
| Tab hidden | 6.8 W | 0.4 | 0 | 25 |
| Paused, without focus, nine minutes | 26.2 to 28.2 W | 1.4 to 1.8 | 120 | 2,501 |

- **A paused game drew more power than a played one**: about 27 W against 21 W. Its particle list was full (2,501) in
  the first minute read, so the cost of a fresh pause is not in the table. The full list is the likely cause (finding
  14); nothing separated it from the pause menu itself.
- **Every visible state draws at the display's full rate**, the title and an unfocused window too (finding 13).
- Covered: Chrome still called the page visible and drew every frame. The covering window may have left an edge free,
  so this row does not show what a fully covered window does.
- The external screen draws more frames for less power. It has under half of the laptop screen's pixels.
- An open, visible game costs 10 to 22 W above no game. The suite at 15 workers costs about 74 W above idle, for 42 s.

### The open game after QM8

Measured on 2026-12-30 for task QM8 (docs/tasks/QM8.md "Measured" holds the frames, passes, processor share and
particles of every state). The machine's power with a paused game, old and new build in turn, in headless Chrome at 60
frames a second, 1728 x 1117 at pixel ratio 2. Each reading is 186 to 188 s; the first minute holds the start of the
browser and is not counted. The one-minute load average was 1.1 to 2.4 in the counted minutes.

| State, in the order read | Power, minute 2 and 3 | Draws in the reading | Particles at the end |
|---|---|---|---|
| Paused, after QM8 | 8.1, 7.2 W | 1 | 45 |
| Paused, before (974c869) | 12.9, 12.9 W | 11,237 | 983 |
| No game | 7.1, 7.0 W | - | - |
| Paused, after QM8 | 7.2, 7.1 W | 1 | 48 |
| Paused, before | 13.3, 12.9 W | 11,237 | 981 |

- **A pause cost about 6 W above no game. It now costs 0 to 1 W.** Measured in the first three minutes of a pause.
- Not comparable with the table above: that is the owner's Chrome window at 120 frames a second. There the pause cost
  about 20 W above no game with a full particle list. The new build was not read there, so the saving on the owner's
  screen is an estimate: most of those 20 W, since nothing is drawn.
- An earlier reading of both builds was thrown away. Other work drew about 14 W during one build's turn only.
- Battery drain, heat and fan speed were not read.

### The verdicts

| # | Verdict | Number |
|---|---|---|
| S1 | Confirmed | 60 builds in 60 s with a page open, 0 without; 45 % of a core; about 1 GB written a minute. Fixed by QM3 (2026-12-30): 0 rebuilds, 1.4 % of a core, nothing written |
| S2 | Confirmed | 2,563 builds, 255 s of 512 s; about 214 s are repeats inside one process |
| S3 | Still open | The owner chose to skip it (2026-12-30) |
| S4 | Not supported | The owner (2026-12-30) remembers changing the mode, "but no clear change" in the fans. The suite takes the same time and about the same power in both modes. The fans' own speed was not read |
