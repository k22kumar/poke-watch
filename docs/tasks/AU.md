# Task AU: the task loop, the design loop and the guards

Type: engineering, no game code. Written: 2026-11-28, main 02291ca (the brief was planned in the claude.ai project and
pasted into the AU chat; it never reached the repo, so this file is its record). Assumes: D8 to D16; GR's gate runner.
Branch `chore/au-autonomy`, worktree `../poke-watch-au`. The brief is the exception to D17: it stops when done and does
not merge itself.

## What it built

| Item | Files |
|---|---|
| 1 The working rules | `docs/PROCESS.md` |
| 2 The reviewer | `.claude/agents/task-reviewer.md` |
| 3 The conductor | `.claude/skills/next-task/SKILL.md` |
| 4 The design partner | `.claude/skills/design/SKILL.md` |
| 5 The design ledger (skeleton) | `docs/DESIGN.md` |
| 6 The guards | `.claude/settings.json`, `.claude/hooks/{guard,lib,snapshot,lock}.mjs`, `docs/OWNER_PATHS`, `tests/guards.test.ts` |
| 7 The brief format, the DL brief | `docs/tasks/README.md`, `docs/tasks/DL.md` |
| 8 CLAUDE.md "Working with the owner" | six lines: `/next-task`, D17 with D20, the push, D18, D21, D23 |
| 9 ROADMAP | D17 to D24, the AU and DL rows, the row-state key, GR, I2b, CR and both HU rows set to merged |
| 10 The checksum judge | `scripts/lib/gaterun.ts` (`judge`, `recordedScenarios`), `scripts/gates.ts`, `tests/gates.test.ts` |

Items 4 and 5 fit in the same task, so AU was not split.

## Inventory (step 0, 2026-11-28)

- `.claude/` held `settings.json` (an ask rule for `git push`, `.env` read denies, the owner's plugin block of
  `267cffe`), three skills and their README. No hooks, no agents, no `settings.local.json`.
- Ignored files in the shared checkout that are not build output, dependencies or caches: the music re-orchestration
  work under `content/music/adaptive/` (`masters/`, `previews/`, `production/`; about 550 MB), `.capture/` (the giants
  pack, excluded through `.git/info/exclude`), `docs/merge-check/` (range.py screenshots). The owner confirmed the music
  work as theirs; it is in `docs/OWNER_PATHS`. The other two are tool output.
- Worktrees: ROADMAP F142 (seven under `/private/tmp`, which a restart deletes; leftovers of merged branches; nothing
  removed).
- Flags reach the game through URL parameters read in `src/main.ts` (`physics`, `nav`, `render`), passed to `createRun`
  as `ruleOverrides`, defaults off in `src/rules/defaults.ts`. `scripts/checksum.ts all` runs the 16 scenarios of
  `tests/fixtures/scenarios.ts`; a flag-off scenario has no rule overrides and prints "(as recorded)" when its
  checkpoints and end hash equal `tests/fixtures/replays.json`.
- `chore/pk-done-gate-skills`: `267cffe` (the owner's plugin block) is on `main`; the branch has no commits of its own.
  Its work (the `project-knowledge` and `done-gate` skills, `docs/REQUIREMENTS.md`, a ROADMAP row and F103/F104, which
  collide with `main`'s) was never committed. AU reuses one idea, done-gate's "check every claim against the repository;
  never merge, push or edit a test", in the reviewer. No files.
- D-numbers: no branch claimed D17 or later. F141 was taken by G1a on its branch during AU, so AU's follow-ups are
  F142 to F144.

## Decided without asking (D10)

Each is reversible without moving a decision, a contract or a baseline, is covered by `tests/guards.test.ts` or
`tests/gates.test.ts`, and has the criterion given.

1. **One hook with its own shell reader**, not regular expressions on the raw command. Alternative: permission rules
   alone, which match prefixes only and miss `git -C <dir> clean`, `cd x && ...` and `bash -c`. Criterion: the table's
   32 refused-everywhere, 23 shared-only, 31 allowed and 15 asked commands, each in both checkouts.
2. **Refusals beyond the brief's list**, from PROCESS's written rules: in the shared checkout `git add -A`, `-u`, `.` or a
   wildcard, `git commit -a`, `git rebase`, `git reset --merge` and `--keep`, and `git checkout`/`git switch` with any
   argument (a branch switch too, since the shared checkout stays on `main`); everywhere, deleting or moving a snapshot
   ref or an `archive/` tag. Allowed in the shared checkout: `git restore --staged`, `git stash list` and `show`,
   `git merge`, `git reset` without `--hard`.
3. **Shell writes to the owner's paths ask too** (`rm`, `mv`, `cp`, `tee`, `sed -i`, `>`, `git rm`, `git mv`), not only
   Edit and Write. `rm -r` of a folder that holds a listed path asks.
4. **The guard files are built into the hook** (`.claude/settings.json`, `.claude/hooks/`, `docs/OWNER_PATHS`), so a
   missing or emptied `docs/OWNER_PATHS` cannot drop their protection. The "Owner's work" section is compared before
   and after the edit; other sections of `docs/PROCESS.md` edit freely.
5. **The owner's list is the union** of the target checkout's `docs/OWNER_PATHS` and the shared checkout's, so a path
   checked in on `main` is guarded in every worktree at once.
6. **A hook that cannot read a call** asks when the call names git, and lets the rest through.
7. **Snapshots**: a copy of the real index (its stat cache keeps `git add -u` fast) instead of a fresh `read-tree`;
   untracked files over 25 MB skipped and listed; no snapshot when the files equal `HEAD` or the newest snapshot; parent
   `HEAD`; author `au-snapshot`; ref `refs/snapshots/<UTC time>-<pid>`; always of the main checkout, even when run from a
   worktree.
8. **The merge lock** is a folder in the common git folder with a `holder.json`; only the same `--who` releases it;
   exit 2 held, exit 3 older than 30 minutes.
9. **The checksum judge's count** reaches it through a context argument the runner fills (`judge()`), so `JUDGES`
   called as before is unchanged and its existing tests stand unedited.
10. **The rules test emulates Claude Code's matcher** (prefix and word boundary, split on `&&`, `||`, `;`, `|`). It
    checks the table against the rules and the hook together, and the hook alone refuses every refused-everywhere row.

## Deviations from the brief

- The row-state key keeps **decision** beside the brief's six states: a live G1a row uses it. "review" and "next" are
  retired (F144).
- This record, `docs/tasks/AU.md`, is added and listed among the kept records in `docs/tasks/README.md`.
- `.claude/skills/README.md` lists the two new skills and the agent.
- PROCESS.md's report order differs from CLAUDE.md's "Report as" line, which item 8 left alone (F143).

## Checks

### EnterWorktree (item 6)

Entered `../poke-watch-au` with EnterWorktree (`path`). Claude Code then refused a Write to a shared-checkout path
("This session is isolated in the worktree ... Edit the worktree copy"), refused `git -C <shared checkout> status`
("redirects git to the shared checkout via -C. Refusing to run it"), and refused a compound command with git in it
("too complex to verify that it stays inside the worktree"). `/next-task` uses it for step 3, runs plain, separate git
commands there, and leaves with ExitWorktree (`keep`) before the merge.

### The safety drill (a throwaway clone, not the repo)

`git clone --branch main` of the repository into the session scratchpad. A task worktree of the clone committed a
change to `README.md` and a new `notes/owner-idea.md`. In the clone's main checkout the owner's unsaved line was added to
`README.md` and an untracked `notes/owner-idea.md` was made. The guard on the clone: `git reset --hard` deny (shared),
allowed (worktree); `git checkout -- README.md` deny; `git clean -fd` deny in both; `git merge --no-ff` allowed;
`git push origin main` ask; `rm -rf content/music/adaptive/masters` ask. Lock taken, snapshot taken (3 paths differ from
HEAD, 2 untracked files included, none skipped). `git merge --no-ff drill/touch` exit 2: "Your local changes to the
following files would be overwritten by merge: README.md" and "The following untracked working tree files would be
overwritten by merge: notes/owner-idea.md", "Aborting". After it: no merge in progress, both files byte-identical,
`git status` identical. The untracked file was deleted and restored with `git show <ref>:notes/owner-idea.md`:
byte-identical.

### /next-task dry run (on this branch, by the skill's rules)

- Step 0: nothing new in `docs/tasks/` in the shared checkout; no other changed files.
- Lane A: GR done; **G1a** queued with its needs done, but held: `feat/g1a-generator-core` and its worktree exist (its
  brief is on that branch). G1b and G2a need G1a. Lane A has nothing to pick.
- Lane B: I2a, I1c, I2b done; **I2c** queued, needs done, no branch or worktree. Step 1: `docs/tasks/I2c.md` does not
  exist: stop and tell the owner to ask the planner for it.
- With no argument it picks I2c (lane A first, nothing there) and stops at step 1 the same way.
- `/next-task DL` after AU merges: DL is queued, needs AU, its brief exists and assumes D8 to D24.
- Experiments waiting for a verdict: none.

### /design walk-through

Walked through one made-up idea up to the experiment proposal in the AU report, without writing files.

### Gates

At `afd00d1`, in `../poke-watch-au`:
- `npx tsx scripts/gates.ts --profile base`: 4 pass, 0 fail, 0 skipped, 0 not built yet; `npm test` 787 tests (786 pass,
  0 fail, 1 todo: F12's known `todo`); build `index.html` 2033 KB; `checksum.ts all` 16 of 16 as recorded, with the new
  one-row-per-recorded-scenario rule. GATES PASS (complete).
- `npm run check`: exit 0, the same 787 tests.
- `npx tsx --test tests/guards.test.ts tests/gates.test.ts`: 16 tests, 16 pass (11 new: guards 10, gates 1).
- Conflict preview (`git merge-tree --write-tree --name-only`): against `feat/g1a-generator-core` (at `df0aeb8`), one
  conflict, `docs/ROADMAP.md` rows (the task merged second resolves it and renumbers); against `chore/webgpu-tsl-skill`,
  none.

The guards act on the shared checkout only after AU merges: until then `main` has no `docs/OWNER_PATHS` and no hooks in
its `.claude/settings.json`. A session started after the merge loads them; the first real review by `task-reviewer`
happens in a session started after the merge, since `.claude/agents/` is new.
