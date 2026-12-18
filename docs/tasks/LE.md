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

## Record (2026-12-17, `chore/le-loop-efficiency`)

### What was built

1. `scripts/lib/gateprofiles.ts`: `perf-sim-mesh` runs without `--repeat`; its note is the raw percentile line.
   `CLAUDE.md` "Commands" and `docs/TESTING.md` "Machine load" give the new numbers.
2. The reuse rule: `docs/PROCESS.md` "Gates", `docs/TESTING.md`, `.claude/agents/task-reviewer.md` check 5. The rule
   itself is `reuseOf` in `scripts/lib/prereview.ts`.
3. `scripts/prereview.ts` and `scripts/lib/prereview.ts`; 16 tests in `tests/prereview.test.ts`, and one more there for
   the benchmark's single run.
4. The review rules: `docs/PROCESS.md` "Review"; `.claude/skills/next-task/SKILL.md` steps 3.7, 4 and 5.1;
   `.claude/agents/task-reviewer.md` "Input", "Read first", "Blocking and record items", "Output".
5. `tools/loopstats.mjs` (listed in `tools/README.md`) and `docs/LOOP_AUDIT.md`.

No test that stood before this task was changed. `tests/gates.test.ts` passes as it stood.

Deviations from the brief:
- `CLAUDE.md` is on the out-of-scope line (it is task CX's), and scope 1 asks for the docs' benchmark numbers. One
  line of `CLAUDE.md` "Commands" changed: the benchmark's numbers.
- Scope 3 says "free on `main` and on the other branches". The check reads `main` and the other worktrees' files
  (choice 6 below).
- The pre-review check has three options the brief does not list: `--owner-approved <path>` (review round 1),
  `--deleted-named <value>` (review round 2) and `--reviewed <commit>` (choice 8 below).

### Measured

| What | Before | After |
|---|---|---|
| `perf-sim-mesh` in a `movement` run | 203.5 s (min of 3; TW1-R, `f5ce8d65495d`) | 64.9 s (one raw run; `8e24093df543`) |
| A `movement` run | 299.5 s | 172.7 s |
| The benchmark's numbers | p95 1.776 ms, p99 2.081 ms (min of 3) | p95 1.778 ms, p99 2.089 ms (raw) |
| A review of a `full` run whose only missing gate is `holdplay` | reruns `full` (about 21 minutes) | reads the result and reruns `base` |

The effect on review rounds needs the next tasks: `node tools/loopstats.mjs --since 2026-12-18T05:00:00Z`.

### Decided without asking (D10)

1. **One raw run, not a move out of the profiles.** `tests/gates.test.ts` holds that `movement`, `nav` and `world` run
   the benchmark (D49, X1a), so it stays there. Other ways: run it only on `main` after a merge (it changes two
   assertions and the profile lists of X1a); the min of 2 (about 135 s). Undo: put `--repeat 3` back. Covered by the
   test "the 500-Pokémon benchmark runs once". Criterion: the gate's wall time, 64.9 s against 203.5 s.
2. **The reuse rule is a function, and `complete` keeps its meaning.** `tests/gates.test.ts` holds that a not-built
   gate leaves a run incomplete. Other way: make `complete` true for an allowed gate (it changes that assertion and
   the summary's schema). Covered by the two reuse tests. Criterion: a `full` result with only `holdplay` missing
   prints "reusable".
3. **A skipped gate never allows reuse.** A skipped browser gate did not run on the implementer's machine, so the
   reviewer runs the profile. Covered by the test of dirty, failed and skipped results.
4. **A brief allows a gate only where it names it beside "not built yet"** (the same line or the line before or
   after). A gate named elsewhere in the brief is not allowed by that. Covered by its test.
5. **An owner's path or a guard file in the diff fails the check, whatever the brief says.** A brief names such files
   to keep them as often as to change them, so its text is not read as an approval (review round 1 found that the
   first form passed a change to a guard that the brief named under "Out of scope"). When the brief is the owner's
   instruction to change one, the conductor passes `--owner-approved <path>`; the line is then a note and the
   reviewer checks the recorded approval. A moved file is checked under its old path (`--no-renames`). A deleted file
   is named only by the brief's naming parts, not by "Out of scope", "Records to read", "Stop conditions" or the
   Record. Other way: read the brief's words as the approval (it fails open). Undo: the four functions
   `ownerFindings`, `parseNameStatus`, `claimedPaths` and `namingText`. Covered by the tests "an owner's path or a guard
   file in the diff fails whatever the brief says", "the owner check runs the hook's matcher on this repository's
   docs/OWNER_PATHS, as the script does" and "a brief names a file to delete only in its naming parts". Criterion: a
   guard file named under "Out of scope" fails; a moved owner's file fails; a file named only as must-stand is not
   named; `npx tsx scripts/prereview.ts LE --base 5b82fa0` prints `FAIL owner` for
   `content/music/adaptive/production/README.md` and `production-inputs.json` (it does); the check fails when it reads
   no owner pattern.
6. **The F-number check reads the other worktrees' files**, so a row that another session has not committed yet
   counts. A stale branch with no worktree is not read: it would report numbers that `main` took long ago.
7. **`tools/loopstats.mjs` is plain JavaScript in `tools/`**, as the other tools that the type check does not read.
   It reads the session files under `~/.claude/projects` and sends nothing anywhere.
8. **`--reviewed <commit>` makes "a record fix changes no code and no test" checkable.** After an ACCEPT with record
   items, the check fails when a path changed since the reviewed commit is not a record (a file under `docs/` except
   `docs/OWNER_PATHS`, or a Markdown file), or when the branch was rewritten. Other way: trust the conductor. Undo:
   drop the option and `nonRecordPaths`. Covered by the test "a record fix after an ACCEPT changes records only".
   Criterion: a change to `src/`, `tests/`, `scripts/`, `tools/*.mjs`, `package.json` or a hook fails.
9. **A gate result must be for the profile the brief names, hold at least one gate, and carry a real commit.**
   `scripts/gates.ts` writes no other file, but a hand-made one would have passed. Covered by the test "a result for
   another profile, with no gate, or with no real commit is never reusable".
10. **The gate profile is read only from the brief's "Gate profile" part.** The words "gate profile" in a Scope item
    no longer open it. The other profile names of that part are a note. Covered by the profile test's probe.

11. **A deletion task passes its deleted files by an option, not by a looser rule.** The strict naming rule of choice 5
    would stop every real deletion task: the X1b briefs name files by a folder, a pattern, a path's tail or a name
    without its extension, and name retired tests in the Record (review round 2 counted 4 of 4, 34 of 45 and 67 of 79
    deleted files as not named). `--deleted-named <path | folder/ | pattern>` turns those files into a note that lists
    each one, and the reviewer reads where the brief names it. A file that nothing names and no value covers still
    fails. Other ways: match folders, patterns and tails in the brief's prose (it fails open again); keep the first
    rule (it passed must-stand files). Undo: drop the option and `deletedFindings`. Covered by the test "a deletion
    task reaches a review". Criterion: each form the X1b briefs use reaches a note with its file listed; an unnamed
    file fails.
12. **An option without a value is an error (exit 2).** `--reviewed` with nothing after it once skipped its own check
    and printed PASS. Covered by the test "an option without a value is an error, never a skipped check". Criterion:
    `npx tsx scripts/prereview.ts LE --reviewed` exits 2.
13. **The diffs read names with `-z`.** In the line form git quotes a name with a non-ASCII character, and a quoted
    name matches no owner pattern. Covered by the test of `-z` rows.

### Review round 1 (2026-12-18): FIX, 4 blocking items, 5 record items

1. `tools/loopstats.mjs` took a review's start from its first record of any type; a copied-in attachment carries the
   conductor's time, so the documented command printed 110 reviews for 46 tasks. A review now starts at its first
   user or assistant record, and the command prints 109 for 45 again.
2. The pre-review check failed open in three places: a guard named anywhere in the brief became a note; a moved file
   showed only under its new path; a deleted file counted as named by any mention. Fixed as choice 5 says.
3. `profileOf` read from the first "gate profile" words anywhere in the brief. Fixed as choice 10 says.
4. `/next-task` step 4.6 asked for a new review only after a FIX, so an OWNER-only answer had no path to ACCEPT. It
   now reads "after a FIX or an OWNER item", and `docs/PROCESS.md` says the same.

Record items: the benchmark's numbers in `CLAUDE.md` are the recorded run's (1.778 and 2.089 ms); the `CLAUDE.md`
deviation is listed; `docs/PROCESS.md` "Review" check 5 names the reuse; the reviewer's file says where a failed D10
item goes; the rule's title is "Nothing changes after the review except record fixes". The review also asked where a
fault in a rule file falls: it is blocking when it changes what the loop does (both texts say so now).

### Review round 2 (2026-12-18): FIX, 3 blocking items, 2 record items

1. The owner's-paths check never matched: the script passed the hook's `ownerPatterns` a path where it takes the
   checkout, so it read no pattern. It had been so since the first commit, and the test filtered the list by hand.
   The matching now sits in `claimedPaths`, a test runs it on this repository's `docs/OWNER_PATHS`, and the check fails
   when it reads no pattern (choice 5's criterion).
2. The stricter deleted-file rule stopped every real deletion task, and nothing let one through. Fixed as choice 11.
3. `--reviewed` with no value skipped its check and passed. Fixed as choice 12.

Record items: the conductor gives the reviewer each `--owner-approved` and `--deleted-named` value and where it is
backed, and the reviewer's step 0 says how to use them; `docs/PROCESS.md` check 6 and the reviewer's check 6 say where
a failed D10 item goes, as the new paragraph does.

### Review round 3 (2026-12-18): ACCEPT, 2 record items

The reviewer read `f06d73f`. Record fixes, made after it under the new rule and checked with
`npx tsx scripts/prereview.ts LE --reviewed f06d73f`: "the four functions" in choice 5; `/next-task` step 4.3 and
`docs/PROCESS.md` "Review" say that the check after record fixes takes the same `--deleted-named` and
`--owner-approved` values as before the review.

### The merge (2026-12-18)

`main` moved while round 3 ran (TW1-R merged, 8 commits). Before the rebase, on `088af31`,
`npx tsx scripts/prereview.ts LE --reviewed f06d73f` printed "ok records: 3 path(s) changed since the reviewed commit
f06d73f, all records" and failed only on "main has moved". The branch was then rebased onto `05beee9` with no conflict
(`docs/ROADMAP.md` is the one file both changed), the gates ran again on the new head, and the check ran without
`--reviewed`. After the rebase this commit added records only: F315, one line in `docs/tasks/CX.md`, this section.

### Found, not fixed

- **F315**: `--reviewed` fails after a clean rebase, because it asks for the reviewed commit to be an ancestor. It
  fails closed. The row gives the order to use until CX fixes it.
- The audit's other findings are the tasks RL, SS and CX (`docs/LOOP_AUDIT.md`). One of them shows here: a record fix
  is a new commit, and the gates then run again on it (CX, its last small item).
