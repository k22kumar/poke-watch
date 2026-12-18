# LE: the loop's efficiency (gates and review)

1. **Type**: production implementation (tooling and working rules; no game code).
2. **Written**: 2026-12-17, main c37e8d5.
3. **Assumes**: D10, D17, D20, D22, D49, D56.
4. **Goal**: a task spends less machine time and fewer review rounds, with the same safety. The audit of 2026-12-17
   measured the loop (D56). This task fixes the three findings that need no further owner decision.

## The audit's findings that this task fixes

- A review rarely passes first time: 109 reviews for 45 tasks; round 1 accepts 6 of 45. Most file references in FIX
  reports point at records, not at game code.
- A gate that is not built yet (`holdplay`) makes every `full` or `hazards` result `complete: false`. The reviewer
  then may not reuse it and reruns the whole profile. Every one of the 23 `full` reruns by reviewers since 2026-12-03
  names this cause.
- The 500-Pokémon benchmark (`perf-sim-mesh`) took 203.5 s of a 299.5 s `movement` run, with three repeats. It is
  never judged (D49).

## Scope

1. **The benchmark runs once.** `perf-sim-mesh` drops `--repeat 3`. It stays in the `movement`, `nav` and `world`
   profiles, stays a benchmark, and still runs alone. The judged gate `perf-sim-mesh-50` does not change. Update the
   numbers that the docs quote for the benchmark, and say that they are one raw run.
2. **A gate result is reusable when its only missing gates are allowed.** The reviewer may reuse a recorded result
   when the file is for the branch head, is not dirty, has `ok` true, has no skipped gate, and every gate that is
   "not built yet" is named as allowed in the brief. The summary's `complete` field keeps its meaning.
3. **A pre-review check**, `scripts/prereview.ts`, that the conductor runs before it asks for a review, and that the
   reviewer runs first. It checks what a script can check:
   - the branch holds `main`'s tip (else: rebase first);
   - the worktree is clean;
   - the gate result for the head commit and the brief's profile, by the rule of item 2;
   - no changed path matches `docs/OWNER_PATHS`, and no guard file changed;
   - each deleted file is named in the brief;
   - `tests/` changes that remove lines, and any change to `tests/fixtures/replays.json`, are listed for the reviewer;
   - the task's ROADMAP row is in an end state;
   - each new F-number is free on `main` and on the other branches.

   It prints the facts that a report quotes (the gate table, the test counts, the scenario count), so the report
   copies them. It exits 1 when a check fails. Its logic is in `scripts/lib/prereview.ts` with tests.
4. **Review rules** (`docs/PROCESS.md` "Review" and "Gates", `.claude/skills/next-task/SKILL.md` step 4,
   `.claude/agents/task-reviewer.md`, `docs/TESTING.md`):
   - The reviewer marks each item **blocking** or **record**. Blocking: code, tests, gates, scope, the owner's work,
     the guards, hashes and baselines, a "Decided without asking" item that fails D10, a claim that would change an
     owner's decision. Record: a wording, number or reference in a doc or the report that changes no code and no test.
   - Only a blocking item needs another review. The conductor fixes record items, runs the pre-review check, and goes
     on to the merge. The report lists the record fixes.
   - A later round checks the fixes and what changed since the last review. It reports a new finding in unchanged
     work only when it is blocking.
   - The limit of 3 rounds stays.
5. **A way to measure the loop**: `tools/loopstats.mjs` prints the numbers of the audit from the Claude Code session
   files on this machine (context size per call, review rounds and verdicts, the gate profiles that reviewers ran).
   `docs/LOOP_AUDIT.md` records the audit: the method, the numbers of 2026-12-17, and the findings that the
   follow-up tasks RL, SS and CX take.

## Out of scope

- The layout of `docs/ROADMAP.md` (task RL), the split of a task over sessions (task SS), `CLAUDE.md`, the memory
  index and the small items (task CX).
- `.claude/settings.json`, `.claude/hooks/`, `docs/OWNER_PATHS`, the "Owner's work" section of `docs/PROCESS.md`.
- Any file under `src/`. Any replay or map hash.
- The meaning of `complete` in the gate summary, and every assertion in `tests/gates.test.ts` as it stands. Tests in
  this task are added, never changed.

## Records to read

- `docs/PROCESS.md` "Gates", "Review", "Merge and push"; `docs/TESTING.md`.
- `docs/tasks/GR.md` (the gate runner); `scripts/lib/gateprofiles.ts`, `scripts/lib/gaterun.ts`.
- `docs/ROADMAP.md` D17, D20, D49, D56.

## Open questions

None for the owner. Needs use: whether rounds per task fall. `tools/loopstats.mjs` shows it after the next tasks.

## Gate profile

`base`. Also run `movement` once, to record the benchmark's new wall time. `full` and `hazards` are not run; the brief
allows `holdplay` to be "not built yet" wherever it appears.

## Stop conditions

- A test in `tests/gates.test.ts` or `tests/guards.test.ts` fails and only a change to it would pass it.
- A change is needed in a guard file.
- Any replay scenario prints other than "as recorded".

## F-number note

Take the next free F- and D-numbers across `main` and the branches in flight. At the time of writing `main` holds
F310 and D55, and `fix/tw1-r-step-feet` holds F311 to F314. D56 is this task's decision.

Set the row to its end state on the branch.
