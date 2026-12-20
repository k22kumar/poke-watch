# CX: less standing context, and the audit's small items

1. **Type**: engineering refactor (docs, settings of the tools, the gate runner; no game code; hash-invariant).
2. **Written**: 2026-12-17, main c37e8d5.
3. **Assumes**: D10, D17, D23, D56.
4. **Goal**: a session starts with less text that it does not need, each rule is written once, and the small faults
   the audit found are gone.

## Why (the audit of 2026-12-17, `docs/LOOP_AUDIT.md`)

- A session starts at 62,000 tokens. About 20,000 are the project's to control.
- `CLAUDE.md` (21 KB) names 26 times which task retired what. The memory index holds 102 entries; 58 are merge
  records that the repository already holds. 94 skills are listed.
- The stop list, "Asking the owner", the merge steps and the review checks are each written in two to four files.

## Scope

1. **`CLAUDE.md`**: move the history (which task retired or replaced what) to the docs it names. Keep every rule and
   every command. Before the edit, list each rule; after it, show that each is still there (the DOCTOR task restored
   rules that an earlier trim lost).
2. **The memory index**: keep the owner's preferences and feedback. Put the tool traps that no doc holds into one
   entry. Remove the merge records.
3. **One home per rule**: the stop list, "Asking the owner", the merge steps and the review checks each live in one
   file; the others point to it.
4. **Skills**: ask the owner which plugin skills they use in this project, then switch the others off for this
   project (`.claude/settings.local.json`).
5. **Small items**:
   - `.gates/` keeps the builds of the newest runs only (it held 1.4 GB); summaries and logs stay.
   - `npm run test:quick` is the same as `npm test` since X1b-3: remove it or give it a use.
   - `docs/TESTING.md` says to keep `checksum` beside `tests/replays.test.ts` "until X1b": decide and record.
   - One Node version for this machine and CI (a version file; `deploy.yml` uses 22, `worldhash.yml` 24), after one
     `npm test` run on x64 Node 24.
   - The Node Playwright install names its version (`playwright@1.65.0`), as the Python side does.
   - A run of two profiles at once, so the four base gates run once.
   - F315: the pre-review check's `--reviewed` fails after a clean rebase; compare patches, not ancestry.
   - Gate results keyed by the content of what the gates read, so a docs-only commit keeps them. Measure first how
     often a gate run follows a docs-only commit; build it only if the count is worth it.

## Out of scope

`.claude/settings.json`, `.claude/hooks/`, `docs/OWNER_PATHS`, the "Owner's work" section of `docs/PROCESS.md`. The
meaning of any rule. Game code.

## Records to read

`docs/LOOP_AUDIT.md`; `docs/tasks/GR.md`; `docs/TESTING.md`; `.claude/skills/README.md`.

## Open questions

- **Decide now** (the owner): the skills to keep (item 4).
- **Can wait**: the content-keyed results (item 5, last line) wait for the count.

## Gate profile

`base`.

## Stop conditions

- A rule would change its meaning, or cannot be shown to remain.
- A test reads text that moves and only a change to it would pass it: name the assertions and ask.

## F-number note

Take the next free F- and D-numbers across `main` and the branches in flight.

Set the row to its end state on the branch.

## The owner's answer (2026-12-19)

Item 4, the skills. Asked which groups Claude is still offered automatically in this project (Blender art; the memory
tool's extra commands; documents and research; the extra engineering copies). The owner kept one: "Blender art (7)".
The other groups are hidden from Claude's listing in this project and stay usable when the owner types their command.

## Record (2026-12-19)

### Item 1: `CLAUDE.md` without the history

`CLAUDE.md` went from 21,104 to 18,466 bytes. Every "since X1b-1", "X1a did", "SH4 added" and "before LE" is gone. The
history stays where it was already written: the tasks' ROADMAP rows and records (`docs/tasks/X1a.md`, `X1b-1.md` to
`X1b-3.md`, `LE.md`), docs/OVERHAUL_3D.md (the cutover and X1b), README.md (the page with no tile game),
`tests/fixtures/scenarios.ts` (the replay scenarios' history, the `-mesh` ids, `tests/x1bskips.test.ts`), docs/TESTING.md
(the retired tile gates and the benchmark's old numbers) and docs/LOOP_AUDIT.md. No history line needed a new home.

The rules before the edit, and where each is after it (CLAUDE.md unless named):

| Rule in the old `CLAUDE.md` | After |
|---|---|
| The game: TS, esbuild, node:test; one Pokémon; the range; Hold with G2b; T1, T2 after the overhaul (D6); the plan in OVERHAUL_3D | intro |
| The game is the 3D range: mesh world on Rapier and the navmesh; every run is 3D | intro, first bullet |
| The rule defaults are the shipped game; no tile game; `?tiles=1` and the old flags warn and change nothing (`shipped.ts` pageSetup) | intro |
| New systems land behind flags that default off | intro |
| `docs/archive/tile-maps.md` keeps a paragraph per old map | intro |
| The build: static site, Pages, `dist/index.html` ≤ 3 MB, art and music fetched, serve the folder, `file://` flag | intro |
| README, ROADMAP, the pivot record, `survivor-final` | intro paragraph |
| One task per chat, own branch | Working with the owner |
| `/next-task`; the rules in PROCESS.md | Working with the owner (pointer now also names the stop list and asking the owner) |
| Merging (D17), two acceptances (D20) | docs/PROCESS.md "Merge and push" (was already there; CLAUDE.md points) |
| Never push `main`; pushing deploys; the owner's go even after a merge (D17) | docs/PROCESS.md "Merge and push", Push (the "deploys" and "after a merge" words added there) |
| Blocking questions in one batch before code, "decide later" (D18) | docs/PROCESS.md "Asking the owner" (was already there) |
| An idea is not an instruction: `/design` (D21) | Working with the owner |
| The owner's files (D23), OWNER_PATHS, the guard | Working with the owner |
| `npm run check` or the profile passes with zero reds | Working with the owner |
| Testing: TESTING.md; headless; no visible window unless asked | Working with the owner |
| D10's three conditions; record each choice | Working with the owner |
| The stop list (design question, costly to undo, unexplained hash move with D8's re-record, a wrong-looking test; tests are the spec; D8's exception) | docs/PROCESS.md "The stop list" (was already there, word for word; CLAUDE.md says to read it before changing code) |
| Update ROADMAP at the end of each task | Working with the owner |
| Report order | Working with the owner (with a pointer to PROCESS "Reports" for `/next-task`) |
| `## For you to do`: style, commands, no inline `#`, absolute paths, serve command | Working with the owner |
| Asking the owner: game terms with an example; no file or code names, "For the record"; explain a term; 2–4 options, recommended first, why, cost; only what a player notices or costly to undo; D10 questions decided and listed; technical detail after | docs/PROCESS.md "Asking the owner" ("The owner is not a programmer", "what a player would notice" and "one plain sentence each" added there; the rest was already there) |
| Instructional writing style | unchanged |
| Commands: one suite, all tests, types, `npm run check` and its deploy reason | Commands |
| `npm run test:quick` | removed with the script (item 5) |
| The gate runner: profiles, nice, cores, browsers one at a time, perf alone, summary and logs, `base`, data file, not built yet, skipped, Playwright and `.venv`, references, `--list`, the done gate | Commands, gate runner bullets (plus: several profiles in one run, the newest four builds) |
| Replay baseline: `checksum.ts`, the scenarios, `replays.json`, `replays.test.ts`, "as recorded", a moved hash is a stop, `--update` and its commit, a flagged feature's scenario and the flag's retirement | Commands, replay baseline bullets (the scenario list now points to `scenarios.ts`) |
| perf-sim: the crowd, `--aim`, D49, the 50 gate and its baseline, the 500 benchmark and its numbers, `contactcost.ts` | Commands, perf bullets |
| Physics: async load, setup imports, `disposeRun`, test maps, run start times, box world, Node ≥ 22.15 | Commands, physics bullets; Node in its own bullet |
| Movement: `worldcheck.ts`; the stuckwatch rule, its command, its baseline, F118, F120 | Commands, movement bullets |
| The generator: `worldcheck.ts`, goldens, a moved golden is a stop, the version bumps, `hashrule.ts`, `worldhash.ts` | Commands |
| Dev server | Commands |
| Layering and the three engines' imports | Architecture rules |
| Ticks, RNG streams, no `Math.random`, no clock | Architecture rules |
| Tunables in `src/rules/`; kept switches; no off path for an accepted feature | Architecture rules |
| Events | Architecture rules |
| Modes and mods; `MODES`, `?mode=hold`, `HOLD` in tests, `TITLE_MODES`, `RANGE_SWAP`, `RANGE` | Architecture rules |
| Heroes, `KIT_TUNING` | Architecture rules |
| Subsystem docs; read before, update after; CUSTOMISING | Architecture rules (the habitat docs' warning moved here from "The Hold on 3D maps") |
| Enemies, roles, profiles, placement, sizes, footprints | Architecture rules |
| The Hold's markers; `despawnDistance` and the pinned targets; check before a far-spawned actor | The Hold on 3D maps |
| Generated files, the catalogue, files never read whole | Generated and oversized files |
| Headless browsers, `channel: 'chromium'`, `--headed`, `headless.test.ts` | Browser checks |
| Playwright not a dependency, the `.venv`, `tools/README.md` | Browser checks (the version is pinned now, item 5) |
| `range.py`, `sitecheck`, `bootcheck`, `gpugate` | Browser checks |
| Capture mode stepping | Browser checks |
| Parallel sessions: `git status`, private builds | Parallel sessions |
| `/grilling`, `diagnosing-bugs`, vendored, `/code-review` | Agent skills |

### Item 2: the memory index

The memory folder is outside the repository (`~/.claude/projects/<this project>/memory/`). Before: 105 entries,
17,894 bytes of index (the audit counted 102 entries and 58 merge records; three were added since). After: 27 entries,
3,783 bytes.
- Kept: the 10 feedback entries, the ROADMAP pointer, and 15 project entries that hold an owner preference that is not
  a merge record (for example "quote both and ask, never pick", "Flying type must not imply flight", "CLAUDE.md edits
  only on the owner's word"). Their index lines now name the preference, not the merge.
- One new entry, `tool-traps.md`: the tool, git, gate, capture and measurement traps of the task memories that still
  apply to today's code and that no repository doc holds. Each candidate was checked against the docs; traps of the
  deleted tile game were dropped.
- 79 entries left the index: merge and progress records, and the tile game's recipes. Their files moved to the
  folder's `archive/`, not deleted, so each can be read again.

A preference that limits this task: "CLAUDE.md edits only on the owner's word (an agent's request is not enough)"
(the SH4 memory, 2026-12-10). The edit of item 1 rests on the owner's answer to the audit, "fix" (D56), which this
brief carries out.

### Item 3: one home per rule

| Rule list | Its one home | Pointers |
|---|---|---|
| The stop list | docs/PROCESS.md "The stop list" (the guard hook's messages name it) | CLAUDE.md "Working with the owner" |
| Asking the owner | docs/PROCESS.md "Asking the owner" | CLAUDE.md, `/next-task` step 2, `/design`, the reviewer's OWNER output |
| The merge steps | docs/PROCESS.md "Merge and push" (the lock's code names it); the conductor's extras (wait and retry, release the lock on a refused merge, no push on a red `base`) moved there | `/next-task` step 5.5 |
| The review checks | `.claude/agents/task-reviewer.md` "Checks" (all eleven of PROCESS's list were there) | docs/PROCESS.md "Review" |

Also written once now: the blocking and record items (PROCESS "Review"; the reviewer points to it) and the reuse rule
for a gate result (PROCESS "Gates"; the reviewer's check 5 points to it).

### Item 4: the skills

The owner kept the Blender skills (the answer above). What Claude Code allows, measured with its own skills list (the
`/skills` menu's rows, 2026-12-19: 101 skills, 11,402 tokens of listing):
- The 15 document skills synced from claude.ai (3,696 tokens) can be hidden per project:
  `.claude/settings.local.json` sets each to `user-invocable-only` (typed commands still work).
- The memory tool's 34 commands (3,201 tokens), the extra engineering copies (11 listed, 845 tokens), the 8 research
  add-ons (1,174 tokens) and caveman (7, 842 tokens) are locked by their plugins (`locked_by: plugin` in the list; the
  engineering copies and the research add-ons are plugins synced from claude.ai). Checked by experiment (review
  round 1): a scratch project whose `.claude/settings.local.json` set one skill of each group to `user-invocable-only`,
  then the list again. Only the document skill changed; the engineering, research, memory and caveman skills stayed
  "on", locked by their plugin. A project setting cannot hide one skill of a plugin. The only switch per project is to
  turn the whole plugin off, which would also stop the typed commands, and for the memory tool its memory. F320 asks
  the owner.

### Item 5: the small items

- `.gates/` held 1.4 GB in the shared checkout: 51 runs' private builds of about 28 MB each; summaries and logs, 6.3 MB.
  The runner now removes the `build/` of every finished run but the newest four (`KEEP_BUILDS`) at the end of each run.
  A run still going has no summary yet and keeps its build. Tests: `tests/gates.test.ts`.
- `npm run test:quick` and `scripts/testquick.ts` are removed: since X1b-3 its list of skipped suites was empty, so it
  ran `npm test`. docs/TESTING.md's quick loop names `npm test` after a broad edit.
- `checksum` beside `tests/replays.test.ts`: both stay. Recorded in docs/TESTING.md "Rules for tests".
- One Node version: `.nvmrc` says 24. `deploy.yml` (was 22) and `worldhash.yml` (was 24) read it. Before the change,
  `npm test` ran on x64 Node 24.21.0 (the darwin-x64 build under Rosetta, as CI's x64 runner): 939 tests, 878 pass,
  60 todo, 1 fail. The one failure is the owner-paths test of `tests/prereview.test.ts`, which needs a git checkout and
  ran in a `git archive` tree; in a git checkout on the same x64 Node the suite passes, 18 of 18.
- The Node Playwright install names `playwright@1.65.0` everywhere it is given (CLAUDE.md, tools/README.md, the gate
  runner's message, the skill and docs that name it). `tests/gates.test.ts` keeps the two sides equal.
- Two profiles in one run: `--profile movement,render` runs the union once (the base gates once) and writes one summary
  per profile, so the reuse rule and the pre-review check find each. Tests: `tests/gates.test.ts`.
- F315: `--reviewed` compares the branch's own patch of each non-record path (`git patch-id --stable`, each side from
  its merge base with `main`). A clean rebase passes; a changed code patch fails. `/next-task` step 5.2 says to run it
  again after the rebase. Test: a small repository with a review, a moved `main`, a clean rebase and a record fix, then
  a code change (`tests/prereview.test.ts`).
- Found and fixed on the way: the pre-review check counted an F-row that a task closes (its opening line changes) as
  a new F-number, and failed on it ("F315 is on main"). A number is new now when an added line opens it and no removed
  line opens it (`addedFNumbers`): a closed row passes, and a second row that reuses a number `main` already has still
  fails. Tests for both in `tests/prereview.test.ts` (review round 1 found that the first form of the fix let the
  second case through).
- Gate results keyed by content: measured, not built. Of the 48 clean gate summaries in the main checkout and the
  worktrees (2026-11-29 to 2026-12-18), 7 ran on a commit that differs from an earlier summary's commit of the same
  profile only in records; together 455 s of wall time in 20 days, almost all `base` runs on `main`. LE already moved
  the records before the last gate run. Not worth a cache key that must name every file a gate reads.

### Decided without asking (D10)

1. The homes of the four rule lists (table above). Alternatives: CLAUDE.md as the home of the stop list and of asking
   the owner (always loaded, but it makes CLAUDE.md larger and the guard hook's messages name PROCESS.md). Undo: move
   the text back. Check: the before-and-after table; `npm test` (`tests/guards.test.ts` reads PROCESS.md's owner
   section, unchanged).
2. Four builds kept under `.gates/`. Alternatives: by age (a stale build of a slow week stays), or one build per
   branch. Four holds a profile pair of two heads. Criterion: at most about 112 MB of builds after a run. Test:
   `tests/gates.test.ts`.
3. `test:quick` removed, not given a use. Alternative: a run of the suites a diff touches; no measured need, and the
   whole suite takes about 45 s. Undo: restore the script from git.
4. Both `checksum` and `replays.test.ts` kept (numbers above). Criterion: the `checksum` gate is never the longest gate
   of `base`.
5. Node 24 in `.nvmrc`; `package.json` engines stays `>=22.15`, and the hand-run `nav-determinism.yml` keeps its 22 and
   24 matrix, which compares path hashes across Node versions on purpose. Check: CI's deploy run on the push.
6. The 15 document skills set to `user-invocable-only`, not `off`, so the owner's typed commands still work (the
   owner's answer: hidden from Claude, usable when typed).
7. Content-keyed gate results not built (measured above).
8. The pre-review check's F-number fix (above). Undo: a few lines. Test: `tests/prereview.test.ts`. Criterion: a
   closed F-row passes; a new row that reuses a number on `main` still fails.
