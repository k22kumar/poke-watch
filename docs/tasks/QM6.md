# QM6: a check runs again only when something changed

**Type:** engineering refactor of the tools and the working rules. No game code.
**Written:** 2026-12-31, main f232a4c (`/design`, with the owner's answers).
**Assumes:** D75 (the owner's answers; it amends D50 item 3 and the 2026-12-02 rule that the reviewer reruns `base`), D10, D17, D49, D50,
D56, D63, D64. docs/LOAD_AUDIT.md findings 5 to 8. QM2 and QM4 (done).

## Goal

The owner (2026-12-31): "The objective is to eliminate redundant computation without compromising correctness, reliability or
independent oversight." And: "Prefer the simplest reliable implementation. Do not introduce unnecessary infrastructure, complexity or
maintenance overhead."

## Measured before the brief (2026-12-31)

The run log of 2026-12-30 and 2026-12-31: 95 runs, 320 minutes, 99,500 CPU-seconds.

| Kind of run | Runs | Minutes | CPU-seconds | Failed |
|---|---|---|---|---|
| After a merge, content already passed | 13 of 14 | 12.5 | 8,500 | 5 |
| Only `docs/` changed since a pass | 18 | 71 | 22,253 | 2 |
| The same commit again after a pass (mostly the reviewer's `base`) | 21 | 20 | 13,616 | 0 |

- All 45 merges since 2026-12-04 had the same content as their branch head.
- The 5 failures after a merge had one cause: an unfinished balance rule in the shared checkout. The run read that file, so it did not
  test the merge. Each commit passed in the task's worktree afterwards. DA1 fixed the tests that read the rule; another
  unfinished file can do the same.
- The 2 failures after a `docs/` change were `camx-conceal` (F350, gone) and `gpu-release` (F358). Neither came from the documents.
- The `base` commands were run one by one in a clone of f232a4c without `docs/`, except `docs/OWNER_PATHS`: typecheck, 1,128 tests (0 failed,
  60 todo), 7 of 7 replays as recorded, and the build passed. The browser gates were not run that way.
- `range-3d` and `site-3d` take 46 % of the CPU-seconds of the 34 runs that hold them (medians 412 and 403, 73 and 100 s). Their
  results never differed.
- `range.py` cut off after the match has started: 27 s and 69 CPU-seconds, one run.
- A build with a linked `node_modules`, as in a task's worktree, has a `three/scene.*.js` that is 24,353 bytes larger than the shared
  checkout's build of the same commit (F338). So the gates of a task do not check the build that players get.

## Scope

### 1. One rule for reuse, in the gate runner

`scripts/gates.ts --profile <name>` looks for a recorded result before it runs. It reuses the result when all of these hold:
- The inputs are identical: the tree without `docs/` (`treeNoDocs`; `docs/OWNER_PATHS` counts), the Node version, the platform and its
  release, every installed package, and both Playwright versions. `node_modules/.package-lock.json` lists the installed packages, but not
  Playwright, which is installed with `--no-save`.
- The recorded run was fresh, not itself reused. It was on a clean checkout at its start and at its end, with the same commit at both.
- No environment variable that changes a gate was set, then or now: `PERF_RULES`, `MESHWALK_RULES`, `STUCK_*` and any other that the
  task finds.
- The recorded run holds every gate of the profile. Each gate passed, and its log exists. A gate that is "not built yet" keeps that status,
  and the brief decides, as today.

Otherwise the profile runs, and the runner says which condition failed. The recorded results are the summaries in the same
checkout's `.gates/`. Do not build a shared store.

A reused result writes the usual summary for the new head. It names the commit and the time of the fresh run. The table says "reused", never
only "pass". The run log gets a line that says so. `--fresh` runs everything.

### 2. The safeguard for documents

A changed file that a check can read must end the reuse.
- Only files under `docs/` are left out of the inputs, and `docs/OWNER_PATHS` is not. `CLAUDE.md` and `tools/README.md` stay inputs:
  `tests/gates.test.ts` reads them.
- Add a test that finds each place where the code of a gate names a path under `docs/`. It fails on a place that is not in a short list
  with reasons. A comment does not count.
- Prove the rule once for every gate of `full`: run them in a clone without `docs/` (keep `docs/OWNER_PATHS`), and record the result.

### 3. After a merge

- Check the merge commit in the task's own worktree, not in the shared checkout. After the merge, run `git merge --ff-only main` in the
  worktree, then `npx tsx scripts/gates.ts --profile base` there. Rule 1 reuses the result, or runs it where no other task's file can reach
  it. Hold the merge lock as today.
- The worktree must be clean. If the task has none, make one.
- The balance notice stays in the summary (DA1). It must still report an uncommitted `content/balance.txt` in the shared checkout,
  so it reads the file there also when the gates run in a worktree.

### 4. A failed speed check

The speed checks are `gpu-release`, `perf-sim-mesh-50` and `shapechange`. When one is over its budget, the runner lets the other gates
finish. Then it takes three more readings of that check, with no other gate running: this version, `main`'s version (the merge base), this version.
The runner's snapshot of a base commit exists (`snapshot` in `scripts/lib/gaterun.ts`).

| The two later readings of this version | `main`'s reading | Result |
|---|---|---|
| both over the budget | within | **confirmed regression**: fail |
| both within, and not slower than `main` by more than the margin | within | **pass after a retry** |
| anything else, or no comparable reading of `main` | any | **inconclusive**: not a pass |

- The summary and the table hold every reading with its number, the version it read, the machine's load and the thermal pressure. A pass
  after a retry says "the first reading was over the budget, cause not established". It never says that the machine was the cause.
- An inconclusive result has the status `fail` with a field that says "inconclusive". So nothing reuses it and nothing merges on it.
- `--again` repeats only the inconclusive speed checks of a recorded run with identical inputs. It keeps every earlier reading. After two
  such repeats, stop and report the readings to the owner.
- The budgets, the commands and what each check measures stay as they are. The margin is a value in the gates' table. Take it from the
  spread of at least five quiet readings of one version, and record them.
- When the branch changes the check itself, `main`'s reading is not comparable.
- A failed gate that is not a speed check is not retried.

### 5. One complete play, one short play

- `site-3d` keeps the complete play of `tests/browser/range.py`, every assertion, on the staged site: what players get.
- `range-3d` opens the same build from the disk and runs a short form of the same script, with a flag. It keeps what only the disk can
  break, and stops before the first shot. It checks: the title, the hero pick, the start of a match, the spawn, Rapier and
  recast loaded and used, the scene prepared, the range drawn through its builders, no console error.
- First write the table of all checks of `range.py`: what each proves, and whether opening from the disk or from the site can change its
  result. Put it in the Record. A check that the disk can change stays in the short form. Known differences: how the
  wasm files compile (`src/physics/rapier.ts`, `src/nav/recast.ts`), how art and side files load, the subpath, and the live balance
  file.
- Both plays are complete when one of these holds:
  - the branch changes a file that decides how the page is built, loaded or fetched, the play script, the site check or the deploy
    workflow. The list is data beside the gates. A test fails when a file under `src/` that calls `fetch(` or reads
    `location.protocol` is not on it;
  - the runner cannot tell what the branch changed;
  - `--both-plays` is given, or the brief asks for it.
- The recorded result says which form ran. A short form never stands in for a complete one that a run asks for.
- Close F338, so that a build in a worktree has the same bytes as the shared checkout's build of the same commit.

### 6. The reviewer reads the recorded result

The reviewer keeps every responsibility and every check. It no longer reruns `base` by default. It confirms that the recorded result is:
- **complete**: every gate of the brief's profile is there, and nothing was skipped;
- **valid**: each gate's log exists and supports its status;
- **applicable**: the inputs are those of the branch head.

`scripts/prereview.ts` does this. It works out the head's inputs itself and judges the logs again, so it does not trust the runner's word.
The reviewer runs it and reads its lines. The reviewer runs checks (`--fresh`, one gate's command, or a whole profile) when the evidence is
insufficient, when a claim and a log disagree, or when the change carries a risk that the recorded gates do not cover. It says what it ran and
why. A change to the runner, the reuse rule or a gate always gets a fresh `base` by the reviewer.

### 7. Intermittent failures and wrong reuse

- Do not build a schedule. Each new version of the code runs fresh once, and the deploy workflow runs typecheck, `npm test` and the build
  fresh on another machine at every push.
- `node tools/loopstats.mjs` prints two more things from the run log: how many runs were reused, and each gate with a pass and a fail on
  identical inputs. The second list shows an intermittent check or an input that the rule misses.

### 8. The rule texts

Change these in the same task: docs/PROCESS.md "Gates", "Review" and "Merge and push" (not "Owner's work"); docs/TESTING.md; `.claude/agents/task-reviewer.md`
(check 5); `.claude/skills/next-task/SKILL.md` (steps 3 to 5); `tools/README.md`; docs/RENDER3D.md (the gate that checks for new
pipelines is `site-3d`); docs/LOAD_AUDIT.md findings 5 to 8.

## Accept when

1. Each condition of rule 1 has a test that breaks it alone and sees a run, not a reuse.
2. A commit that changes only documents, and a merge with identical content, each finish in under 10 s and name the fresh run.
3. An uncommitted file in the shared checkout does not change the result after a merge. The notice still reports an uncommitted
   balance file.
4. Tests with small stand-in gates cover each row of the speed table, `--again` and its limit.
5. Planted faults, each in a throwaway copy, are caught by the new pair of plays exactly as by the old pair. Plant at least these: a shot
   does no damage; the Breakthrough does not finish; the first shot makes a new pipeline; a side file is asked for by an absolute path; a
   wasm file is missing; the fallback for wasm without its content type is gone; a console error in play. A fault that the old pair catches
   and the new one misses is a stop.
6. A `render` run before and after gives the same verdict for every gate. Record its CPU-seconds and wall time. The estimate is about 340
   CPU-seconds less, a fifth of the run.
7. No assertion of `range.py` is gone, and both complete plays can still run.

## Out of scope

- What any gate checks or its budget. A profile's list of gates.
- Seeing a disturbed machine before a speed check judges, and speed checks beside an open game (QM7). QM6 acts only after a failure.
- The suite's own work (QM5). `--reviewed` in the pre-review check.
- `.claude/settings.json`, the hooks, `docs/OWNER_PATHS`, docs/PROCESS.md "Owner's work". Game code, except what F338 needs in
  `scripts/lib/threebundle.mjs`, which is a build script.

## Data

No game data. The runner's table `scripts/lib/gateprofiles.ts` takes: which gates are speed checks, their margin, the files that ask for
both complete plays, and new `est` and `slots` for `range-3d`.

## Records to read

docs/ROADMAP.md D75, F338, F358 and the QM7 row. docs/LOAD_AUDIT.md findings 5 to 9. docs/tasks/QM2.md and docs/tasks/QM4.md. docs/PROCESS.md "Gates",
"Review", "Merge and push". docs/TESTING.md. `scripts/gates.ts`, `scripts/lib/gaterun.ts`, `scripts/lib/runcost.ts`, `scripts/prereview.ts`,
`scripts/lib/prereview.ts`, `scripts/lib/balancenotice.ts`, `tests/browser/range.py`, `tools/sitecheck.mjs`.

## Open questions

- Decide now (D10): the form of the inputs in the summary; how the short form is asked for; how `main`'s version is built for `gpu-release`.
- Can wait: `CLAUDE.md` "Browser checks" and "Commands" describe `range-3d` and the runner. Write the new lines in the report and ask the
  owner. Do not edit the file without the owner's word. Waiting costs a slightly stale description.
- Needs play: nothing.

## Gate profile

`full`, with `--fresh`, because this task changes the runner itself. `holdplay` may be not built yet.

## Stop conditions

- A planted fault escapes the new pair of plays.
- A gate other than `docs/OWNER_PATHS`' readers needs a file under `docs/`.
- An existing assertion in `tests/` must change.
- F338 cannot be closed without a change to the deployed build.
- The speed table cannot tell a planted slowdown (over the budget) from a quiet run of the same version.

Take the next free F- and D-numbers across `main` and the branches in flight. Set the row to its end state on the branch.

## Record (2026-12-31, `chore/qm6-reuse`)

**How it works.**
- `scripts/lib/reuse.ts` holds the reuse rule once. `scripts/gates.ts` asks it before a run; `scripts/prereview.ts` asks it about the branch
  head, with inputs that it works out itself, and judges each log again with the gate's own judge.
- The inputs are in the summary (`context.inputs`), with the checkout at the end of the run (`context.end`). The run log holds one
  short name for them (`inputs`).
- A failure on the same inputs that is newer than the pass ends the search. So an old pass never hides a check that fails now and then.
- `scripts/lib/speedretry.ts` reads a speed check three more times and holds the table. A reading that other programs disturb is
  repeated first (QM7), within the same waiting time.
- `main`'s version runs in the snapshot of the merge base, with its own production build for `gpu-release` (`.gates/ref/<commit>/build`).

### The checks of `range.py`

"Can differ": opening from the disk or from the site can change the result, by a known difference (how a wasm file compiles, how art and
side files load, the subpath, the live balance file).

| Check | What it proves | Can differ | From the disk (short) |
|---|---|---|---|
| title: the tagline; one mode | the page starts; the art manifest and the hero sheet loaded | yes: boot loads | yes |
| hero pick: the featured lines first | the menu works on the loaded art | yes: the portraits | yes |
| spawn: Charmander playing on the range | a match starts after its art, the engines and the scene loaded | yes: all loaders | yes |
| spawn: the Snorlax dummy stands there | the targets spawn | no | yes (it costs nothing) |
| physics: the run asks Rapier | the wasm compiled and the run uses it | yes: the browser decides the file's type from the disk, the server on the site | yes |
| nav: the run built its navmeshes | the same for recast | yes: the same | yes |
| shipped: the aim rule on, the three.js scene drawn | the side file loaded; the shipped rules | yes: the script's address | yes |
| shipped: the scene was prepared | the pipelines were made before the first frame | yes: it needs the environment art, which is fetched | yes |
| mesh: the run plays the generated range | the map is made in the page | no | yes (it costs nothing) |
| mesh: the scene draws it through its builders | the scene got the map and its art | yes: fetched environment art | yes |
| fire: the dummy's health dropped | aim, attack and damage | no: the sim fetches nothing | no |
| shipped: firing made no new pipeline | nothing compiles at a first shot | no: the pipelines depend on the scene, which the lines above compare | no |
| Caterpie playing | quit, a second match | the loaders again, by the same code as the first match | no |
| hold F: the Breakthrough has started; Caterpie became Metapod | the held key, the evolution | no: its art came with the match | no |
| no console or page error | nothing went wrong unseen | yes | yes, up to the spawn |

What stays open: a file that is fetched only after the first shot, and that fails only from the disk. Its loader is a file of `src/` that fetches, so it is on
`PAGE_FILES`, and a change to it plays both forms whole (the planted fault 8 below).

### The planted faults

Each in a throwaway copy with its own build. "Old pair": the complete play from the disk and on the site. "New pair": the short play from the disk, the
complete one on the site.

| Fault | Site, complete | Disk, short | Disk, complete | Old pair | New pair |
|---|---|---|---|---|---|
| 1. A shot does no damage (direct hit, burn and coat) | caught | not seen | not run | caught | caught |
| 2. The Breakthrough does not finish | caught | not seen | not run | caught | caught |
| 3. The first shot makes a new pipeline | caught | not seen | not run | caught | caught |
| 4. The three.js side file is asked for by an absolute path | caught | caught | not run | caught | caught |
| 5. The recast wasm file is missing | caught (staging) | caught | not run | caught | caught |
| 6. The fallback for wasm without its content type is gone | not seen | not seen | not seen | missed | missed |
| 7. A console error at the first hit | caught | not seen | not run | caught | caught |
| 8. A file that loads during play fails from the disk only | not seen | not seen | caught | caught | caught: its loader is on `PAGE_FILES`, so both plays are complete |

- "Not run": the site caught the fault, so both pairs do.
- Fault 6 escapes both pairs alike, so it is no stop. The installed Chromium (158) gives a wasm file from the disk the type `application/wasm`, and the site check
  does too. So no gate runs the fallback (F371).
- The first form of fault 1 took only the direct hit away. The dummy's health still dropped by the burn, and both pairs passed (F372).

### Measured

**The margins of the speed table**: the spread of quiet readings of one version, five each (ms).

| Check | Readings | Spread | Margin |
|---|---|---|---|
| `gpu-release` p95 | 2.49, 2.45, 2.48, 2.43, 2.38 | 0.11; QM7's quiet readings of one version span 2.46 to 2.63 | 0.2 |
| `shapechange` p95 | 1.101, 1.016, 1.072, 1.065, 1.142 | 0.126 | 0.13 |
| `shapechange` p99 | 2.545, 2.506, 2.537, 2.496, 2.591 | 0.095 | 0.1 |
| `perf-sim-mesh-50` p95 | 0.387, 0.381, 0.383, 0.380, 0.398 | 0.018 | 0.02 |
| `perf-sim-mesh-50` p99 | 0.445, 0.435, 0.438, 0.432, 0.460 | 0.028 | 0.03 |

**A planted slowdown on the real checks**, in a throwaway copy, against a `main` without it (ms). The simulation: one tick in ten does 2 ms of extra
work. The picture: every frame is drawn three times. All three end as a confirmed regression.

| Check | This version | `main` | This version, later |
|---|---|---|---|
| `shapechange` p95, at most 2 | 2.34, 2.33 | 0.98 | 2.33 |
| `perf-sim-mesh-50` p95, at most 2 | 2.33, 2.33 | 0.38 | 2.34 |
| `gpu-release` p95, at most 4 | 5.33, 5.47 | 2.51 | 5.57 (two tries before it were disturbed and repeated) |

- `main` reads what the quiet readings above read, so the table tells the two apart.
- The first graphics plant changed the resolution. The gate calls that a wrong scene, but the retry took its number for a speed over the budget. Now a
  number counts only with the `machine:` line, which the gate prints for the right scene; a wrong scene is an ordinary failure. A test holds it.

**A `render` run before and after.** Two throwaway copies with the same small change to a source file (a comment), one on `main` and one on this branch,
one run after the other, with no other gate run beside them; other programs used about 9 % of the graphics chip in both. Every check has the same verdict: 13 pass in both.

| | Before | After |
|---|---|---|
| The whole run, CPU-seconds | 1594 | 1274 (320 less, a fifth) |
| The whole run, wall time | 280 s | 235 s |
| `range-3d`, CPU-seconds and wall time | 422, 73.9 s | 72, 26.1 s |
| The other twelve, CPU-seconds | 1172 | 1202 (the suite has 15 more tests; two runs, so the rest is noise) |

**No gate reads `docs/`.** A `full` run with `--fresh` in a throwaway copy whose `docs/` held only `docs/OWNER_PATHS`: 21 pass, 0 fail, `holdplay`
not built yet, 637 s. `shapechange` and `gpu-release` were disturbed once each and passed on the repeat.

**F338.** The production build of this branch is the same bytes as the build that the unchanged script makes in the shared checkout.

### Decided without asking (D10)

- The inputs are in the summary in full and in the run log as one short name. Alternative: only the short name; then a run that is not reused
  cannot say which input differs.
- The runner asks for the short play with `range.py --short`. Alternative: a second script; then two files hold the same checks.
- `main`'s version is a clean snapshot of the merge base with its own build. Alternative: a build from the shared checkout, which can hold
  uncommitted files.
- The newest failure on the same inputs ends the search for a pass. Alternative: any pass counts; then an old pass hides a check that fails
  now and then.
- A standing verdict (a confirmed regression, or inconclusive) is read from the run log, which every worktree shares and no run overwrites. While it
  stands, no run on the same files starts, also not with `--fresh`. Found by the review: a plain run after such a result could end as a clean pass
  with one good reading. Alternative: carry the old readings into the new result; then a second run still costs its minutes and can still
  overwrite the first one's logs. The log also counts the repeats, so the limit of two holds for the check and not for a profile's summary, and
  it says whether an ordinary failure came before or after the pass (both found by the review's second round).
- The margins are the spread of five quiet readings, rounded up. A check that is slower than `main` by more is inconclusive, not a pass.
- `src/main.ts` is not on `PAGE_FILES`: it changes in most tasks, and the loaders that it calls are on the list.
- A commit with no change against `main` (a merge commit) plays both forms whole when it runs fresh: the runner cannot see what changed.
- A test follows the imports of each gate's script and fails when one names a path in `docs/` other than `docs/OWNER_PATHS`.
- `range-3d` counts as 3 slots and 26 s in its short form, 6 slots and 73 s in its complete form (measured above). The gate's own numbers stay the
  complete form's, as before this task, and `short` holds the others. So the test of QM4's limit (`tests/gates.test.ts`) judges the
  complete form, unchanged. One result differs, on a machine or a `--jobs` with only 2 slots: with the short play, the suite is the longest path of
  a `render` run (250 s against 248), so by QM4's rule (D64) its workers are not limited. On this machine they are, and a new test holds that.

### Not covered

- `--again` judges every summary that holds the check, not only the profile that was asked for. After a run of two profiles, where the second one also holds
  another inconclusive check, `--profile <first> --again` can read its check to a pass and still end with "GATES FAIL" for the other one. The plain
  command then reuses the first profile's result. This never gives a false pass (review round 3).
- A run that is stopped before its end (an interrupt, a shutdown) writes no line in the run log. So a slow first reading of such a run does not stand, and
  the next run starts again.
- A gate that walks the whole repository without naming `docs/` would escape that test. The run without `docs/` above found none today.
- Two inputs are not compared: the version of the operating system beyond its release number, and the graphics driver, which comes with it.
- F371 and F372.
