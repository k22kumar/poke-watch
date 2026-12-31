# QM1: measure with the fan in the picture

**Type:** technical investigation. A spike branch `spike/qm1`, pushed, never merged. The record goes to `main` in
docs/LOAD_AUDIT.md "QM1's table".
**Written:** 2026-12-30, main 906d47e. It replaces the brief of ticket QM, whose audit is docs/LOAD_AUDIT.md.
**Assumes:** D63 (the load audit's plan; nothing personal in a commit), D10, D17. `docs/TESTING.md` (what runs when)
stays in force.

## Goal

The owner (2026-12-30): "why always fan load? I think thats breaking my computer we need some safety or optimizations or
something as new ticket ... not sure if we need to assess somethings to see if we are missing some optimization or
something in what we are doing or how we are testing or something".

The owner (2026-12-30, asked to close the game's tabs before the graphics speed check): "in future this is not ideal every time
need to close tabs, this game and any testing needs to be maximum optimized".

The audit measured CPU time, power and thermal pressure. It could not read fan speed or temperature, and it did not
measure the open game. This task makes one table that ranks every later change by what the owner hears. It confirms
or rejects suspicions S1 to S4 of docs/LOAD_AUDIT.md.

## Scope

Take each reading as docs/LOAD_AUDIT.md "How to measure again" says. Add fan speed and temperature from the sensor
tool, once a second. Hold each state for two minutes or more. Pause two minutes between two loads. The loads take
about 8 minutes in all, plus item 4; the whole pass takes about 45 minutes.

1. Idle, with no game open.
2. `npm test` with 15 workers (as it runs today), 11, 8 and 4: one run each.
3. The 15-worker run again in the other energy mode. The owner switches the mode.
4. One run on the efficiency cores (`taskpolicy -b`). It is long: stop it when its rate is clear.
5. The dev server (S1), started in the task's worktree. Count the "rebuilt" lines, the server's CPU time and the bytes
   written to `dist/` in one minute, with a game tab open and visible, then hidden, then closed.
6. The open game in the owner's own browser, on each display: no tab; the title; play (`?go=1&autoplay=1`); paused;
   paused for ten minutes; the window visible without focus; the window covered; the tab hidden. For each state the
   owner runs `await pokewatchThree.collect(30)` in the page's console and gives the frame count.
7. One suite run on the spike branch with `NavBridge.clock` set from `tests/setup/nav.ts`. Each process prints its
   count of navigation builds and their time when it exits (S2).
8. A CPU profile of one camouflage-lint file, `tests/envwater.test.ts` (finding 11).
9. If the owner agrees: the CPU share of the window server and of the editor's graphics helper while a session
   writes, with the setting `prefersReducedMotion` off and on (S3). It is the owner's user setting: the owner changes
   it.

Write the table, and the command behind each number, into docs/LOAD_AUDIT.md "QM1's table". For each of S1 to S4 say:
confirmed, rejected, or still open. Then give the owner's decisions 1, 2 and 7 their numbers.

## Out of scope

A change that merges: the spike branch is not merged. Dropping, weakening or skipping a check. A system setting changed
by Claude: the owner changes the energy mode and any user setting. Installing software without the owner's word. Raw
tool output, account names, absolute paths, lists of apps and clock times in any commit, the spike branch included
(D63 item 4).

## Records to read

docs/LOAD_AUDIT.md (all). docs/TESTING.md "Browsers" and "Machine load". tools/README.md.

## Open questions

- Decide now, the owner: the sensor tool. `macmon` needs no administrator password, and its output lists fan speed.
  Without it the owner runs one administrator command for each reading.
- Decide now, the owner: which display the game usually stays on while Claude works. Measure that one first.
- Needs the owner at the machine: items 3, 6 and 9, about 20 minutes.

## Gate profile

None: nothing merges, and the suite runs are the subject. The record is a docs commit on `main`.

## Stop conditions

The thermal pressure level leaves 0: stop the load and report. The sensor tool shows no fan speed and the owner does
not want the administrator command. A reading needs a system change other than the energy mode.

Take the next free F- and D-numbers across `main` and the branches in flight. Set the row to its end state on the
branch.

## Record

### The owner's answers (2026-12-30)

- The fan reader (`macmon`): "Measure without fan speed". Nothing is installed, and no administrator command runs. The
  option said that the main question "stays partly open". This answer replaces the second stop condition.
- The display: "The laptop's own screen". It is measured first.
- The order: "Your part first, mine later".
- The panel's animation (item 9, S3): "No, skip it".
- After the readings, the energy mode: "Stay on Automatic".
- The test runs: "if there is confirmed no damage or harm in the fast mode and the fast mode does provide valuable
  meaningful quality testing then im ok keeping fast no quiet mode just was bit scared fans went off wasnt sure if
  laptop was overheating would prefer milder temperatures." (D64)
- Did the fans get louder after the change to High Power around 2026-12-28 (S4): "Yes, but no clear change".

### What was done

The table and the verdicts: docs/LOAD_AUDIT.md "QM1's table". The scripts: the branch `spike/qm1`, never merged.

Deviations from the brief:
- No fan speed and no temperature: the owner's answer above.
- Item 5: the hidden tab was not measured, and the visible page ran in headless Chromium.
- Item 6: the page counted its own draws, so the owner ran no console command. The external screen has one row
  (playing). Each state but the pause was read for one whole minute after settling, not for two.
- Item 7: a counter around `NavWorld.build` in `tests/setup/nav.ts`, which also counts the builds that do not go
  through the bridge.
- Item 9: skipped by the owner.

### Decided without asking (D10)

1. The four rows that another session's checks disturbed were thrown away and measured again. The script now waits for
   a quiet minute and marks a disturbed row. The first navigation-count run was thrown away too: the counter threw on
   hand-built maps and broke 20 tests. The repaired counter's run passed.
2. The efficiency-core run was stopped after 180 s, as the brief allows. Its whole time is an estimate.

