# Process

How work runs in this repository. Claude Code reads this file at the start of every task (`/next-task` step 0) and of
every design talk (`/design`). It holds working rules only. Decisions live in `docs/ROADMAP.md` "Owner decisions", the
design ledger `docs/DESIGN.md`, and `docs/OVERHAUL_3D.md`. Task briefs live in `docs/tasks/` (format:
`docs/tasks/README.md`). The rules here came from the owner's claude.ai project (task AU, 2026-11-28), which Claude Code
cannot read.

## Tasks and worktrees

- Run one task per chat. Start it with `/next-task` (D17).
- Give each task its own branch in its own worktree, a sibling folder of the repository. Make it from local `main`:
  `git worktree add ../poke-watch-<task> -b <branch> main`. Do not make worktrees under `/private/tmp`: a restart
  deletes them.
- If the new worktree has no `node_modules`, link the shared checkout's: `ln -s ../poke-watch/node_modules node_modules`
  (`.git/info/exclude` ignores the link).
- Never switch branches in the shared checkout. It stays on `main`. Merges and docs commits on `main` happen there, one
  at a time, under the merge lock ("Merge and push").
- **Return to the main folder before you stop.** Before you end a turn in which the task stops, leave the worktree with ExitWorktree
  (`action: "keep"`). This covers a planned stop, a wait for the owner, a blocked task and the final report. A chat is saved under the
  folder it is in, and VS Code's history for the main folder does not show a chat that ended in a sibling worktree (owner,
  2027-01-01). When the task goes on, enter the worktree again. ExitWorktree with `keep` changes no file and no branch.
- After a merge, remove your own worktree only when its `git status` is empty, with `git worktree remove <dir>` (never
  `--force`). Delete the branch with `git branch -d`. Leave every other session's worktree alone.

## The stop list

This is the one home of the stop list; CLAUDE.md, the skills and the reviewer point here. It applies in every chat,
not only in tasks. Stop and ask the owner for any of these (D10):
- a design, feel, look or scope question that is not recorded, or anything a player experiences as a rule;
- anything costly to undo: a contract other systems read, a version bump that regenerates baselines, the renderer or
  shading language, removing something no task names;
- an unexplained replay or `gameplayHash` move (a flag-off hash moved by a change the task names is re-recorded once,
  with the reason in the commit: D8);
- a test that looks wrong. Tests are the spec: never edit one to make it pass. One exception (D8): a test whose only
  subject is "flag-on equals tile" may be retired by the task that improves on it, named in the report, with the reason
  in the commit.

Also stop for:
- any change to a path listed in `docs/OWNER_PATHS`;
- any change to `.claude/settings.json`, the hooks in `.claude/hooks/`, `docs/OWNER_PATHS`, or the "Owner's work"
  section of this file;
- a brief that contradicts a newer decision (D24);
- a ROADMAP row that is on hold.

## Work types

Every brief names its type. Each type needs this:

| Type | What it needs | Done when |
|---|---|---|
| Design hypothesis | No code. A `docs/DESIGN.md` entry and, if the owner wants to try it, an experiment brief. | The owner gives the next step. |
| Technical investigation | A spike branch (`spike/<id>`), pushed, never merged. The record goes to `main` as a doc. | The question has a written answer. |
| Gameplay experiment | A flag that is off by default. Base gates. Every flag-off hash identical. A test that proves the flagged path ran. | "Ready to play", never "done" (D20). |
| Production implementation | The brief's gate profile. Its behaviour pinned by tests. A feel check in the report when a player can feel the change. | Merged, and the row says done. |
| Engineering refactor | Hash-invariant: every scenario prints "as recorded". | Merged, and the row says done. |

An experiment that cannot keep the flag-off hashes identical is a stop.

## Lab tries

A message of the owner that starts with "Lab:" is a quick try in the move lab (docs/LAB.md). It is the one exception to D17 and D21 (D85 item 5).
- It needs no branch, no brief, no review and no design talk.
- Claude writes the try file and nothing else: no tracked file, no test, no doc, no commit.
- Nothing of a try is kept. The next try may overwrite it.
- An idea that the owner wants to keep goes to `/design`.

## Row states

A ROADMAP row has one state:
- **queued**: waiting to start. A task that has a branch or a worktree is held by that session.
- **decision**: waiting on an owner's answer before code. The row names the branch that holds it.
- **on hold**: stopped by the owner or by `/design`. Nobody starts or merges it.
- **ready to play**: an experiment merged behind its flag, waiting for the owner's verdict.
- **done**: merged to `main`.
- **parked**: kept for later. Nobody works on it.
- **dropped**: will not be done. The notes say why.

Before you merge, set the task's row to its end state on the branch. A queued row is tagged "foundation" or "bet". A
bet names the assumption it rests on. A bet starts only with the owner's go.

## Experiments

- At most 5 experiment flags are live at once.
- Each experiment has a decide-by: two play sessions or 14 days, whichever comes first.
- The owner gives one verdict: **keep**, **refine**, **replace** or **abandon**.
  - Keep leads to a promotion brief: the flag becomes the default, the off path goes, and the tests pin the behaviour.
  - Refine or replace leads to a new experiment brief.
  - Abandon leads to a removal brief.
- Before you delete an abandoned or dropped branch, tag it `archive/<id>`. Never move or delete an `archive/` tag.
- Record every verdict, in the owner's words and with the date, under the experiment in `docs/DESIGN.md`.

## Tests

Tests come in three kinds (D22):
- **Invariants**: engine rules that always hold (determinism, layering, budgets, contracts). They are the spec, always.
- **Behaviour pins**: what a validated mechanic does. They are the spec once the owner has validated the mechanic.
- **Experiment probes**: an experiment runs, is deterministic and is safe. They never pin a feel value.

Rules:
- Feel values live in one data table per mechanic (`src/rules/`), never in a test.
- An experiment never re-records a shipped baseline.
- A test whose fixture goes away but whose subject still ships is retargeted, not deleted.
- A determinism allow-list entry may follow its call site when code moves unchanged.
- When a contract changes by a recorded decision, the brief names the exact assertions that change. Structural asserts
  follow the new shape. Behavioural asserts stay. The report names each changed line.

## Gates

- Run gates with `npx tsx scripts/gates.ts --profile <name>`. The brief names the profile. Run it once per head commit.
- **A check runs again only when something changed (D75).** The runner looks for a recorded run in the same checkout first. It
  reuses that run when every input is identical: the files outside `docs/` (and `docs/OWNER_PATHS`), Node, the platform, the
  installed packages, both Playwright versions, and no variable that changes a gate. The recorded run must be fresh, on a clean
  checkout from start to end, and hold every gate of the profile, passed, with its log. The table then says "reused" and names the
  fresh run. Otherwise the runner says which condition failed, and runs. So give the command for each new head: it costs a second when
  only records changed. `--fresh` runs everything.
- **The reviewer reads the recorded result (D75)** and does not rerun `base` by default. `npx tsx scripts/prereview.ts <ID>` confirms that
  the result is complete (every gate of the brief's profile, none skipped), valid (each log supports its status) and applicable (the
  inputs are the branch head's). It works out the inputs and judges the logs itself. A gate that is "not built yet" must be one the
  brief allows. The reviewer runs checks when the evidence is insufficient, when a claim and a log disagree, or when the
  change carries a risk that the recorded gates do not cover, and says what it ran and why.
- **A change to the runner, the reuse rule or a gate always gets a fresh `base` by the reviewer**
  (`npx tsx scripts/gates.ts --profile base --fresh`). The pre-review check prints a `runner` note for it.
- **A speed check over its budget is read three more times (D75):** this version, `main`'s, this version, alone, after the other gates.
  The result is one of three:
  - *confirmed regression*: a fail. Fix the code.
  - *pass after a retry*: a pass. The report quotes its readings and says "cause not established". Never call the machine the cause.
  - *inconclusive*: not a pass; nothing merges on it. Run the same command with `--again`: it reads only that check again. When that
    ends as a pass, give the command without `--again`. After two such repeats of the check, whichever profile named it, stop and give the owner
    the readings.

  A confirmed regression and an inconclusive result stand for as long as the files outside `docs/` are the same. No run of a profile with that check
  starts, also not with `--fresh` or after a commit of records. Only a change to the code, or an `--again` that ends as a pass, clears it.
  The pre-review check reads the run log itself and fails while such a result stands. Its `earlier` line also names any other gate
  that failed on the same files, in any checkout. When the gate passed after that, the line is a note: say in the report why it failed. When it has not
  passed since, the line is a FAIL: find the cause, then run the profile again.
- **The merge check plays once (D75).** `site-3d` plays all of it on the staged site. `range-3d` opens the page from the disk and stops before
  the first shot. Both play all of it when the branch changes a file that decides how the page is built or loaded (`PAGE_FILES` in
  `scripts/lib/gateprofiles.ts`), when the runner cannot tell, or with `--both-plays`. A brief asks for both when its "Gate profile" part names
  `--both-plays`: ask for it when a change can behave differently from the disk and on the site.
- "GATES DISTURBED" is not a pass and not a fail: other programs were busy, so a speed check gave no verdict (D76, docs/TESTING.md
  "Machine load"). The finished work waits. Run the profile again later, or with a longer `--wait`. Do not ask the owner to close
  the game. Tell the owner that the merge waits, and that a paused game is enough.
- "GATES PASS, INCOMPLETE" is not a pass. The brief must allow every gate that was skipped or not built yet. Otherwise
  it is a FIX or an owner question.
- Known-failure gates compare by identity (map, seed, episode, position, tick), never by count.
- A gate profile includes everything `npm run check` runs, so a passing profile is the done gate. Do not run
  `npm run check` again after it. Without a profile, `npm run check` is the done gate (CLAUDE.md "Commands").

## F-numbers and D-numbers

When you write a new F-row or D-number, take the next free number across `main` and every branch in flight at that
time (`git branch`, then grep each branch's `docs/ROADMAP.md`). If two tasks take the same number, the task that merges
second renumbers its own on rebase.

## Parallel lanes

- Before you start a second lane, preview conflicts with `git merge-tree --write-tree --name-only <your-branch>
  <other-branch>` (exit 1 and a "CONFLICT" line mean a conflict). Compare the two briefs' Assumes lines.
- Pair render work with world work. Never run two sim tasks side by side.
- Push spike branches. Never push `main` without the owner's go.

## Reports

Report to the owner in this order. It replaces CLAUDE.md's "Report as" order for tasks run through `/next-task`.
1. **Decisions needed**: the owner's questions, in game terms ("Asking the owner").
2. **Ready to play**: how to open it (exact commands), the variants, what to look for.
3. **What landed**: the commits, any deviations from the brief, and each active balance rule with its changes ("Merge and
   push").
4. **Gates**: each command and its result.
5. **Decided without asking**: the D10 choices, one plain sentence each.
6. **Found not fixed**: new F-rows.
7. **Ideas heard, not acted on**: the owner's ideas from this chat, for `/design`.
8. **Next**: the next task, or the stop.

Put steps the owner must do under `## For you to do` (CLAUDE.md).

## Asking the owner

This is the one home of these rules; CLAUDE.md, the skills and the reviewer point here. They apply to every question to
the owner, in every chat. The owner is not a programmer.

Ask the owner only for decisions (D18): what a player would notice (design, feel, look, scope) and anything costly to
undo (the stop list). Do not ask about the push ("Merge and push").
- Ask in game terms: what a player sees or feels, with one concrete in-game example. Use no file names, code names, flag
  names, F-numbers or decision codes in the question. Put any of those after the question, under "For the record".
- Explain any unavoidable term in one short sentence.
- Give 2 to 4 options. Put the recommended option first. Say why in one sentence. Say what each option costs in plain
  words (time, game speed, risk of redoing work).
- Ask the questions that block the work in one batch, before code.
- Offer "decide later" when the work can go on without the answer. The work then keeps both answers open (a tunable or a
  flag), and the question says what waiting costs.
- Do not ask a question that only play can answer. It becomes a "what to look for" line.
- A design question found during the work waits for the next checkpoint, in one batch. Work that does not depend on it
  goes on.
- Decide engineering-only questions yourself (D10) and list them under "Decided without asking", in one plain
  sentence each.
- Put the technical detail for reviewers in the report, after the owner's questions.

## Review

`.claude/agents/task-reviewer.md` reviews every task before it merges, with fresh context. Its ACCEPT is technical: it
says the work is built correctly, never that the gameplay is wanted (D20). Its checks (the brief is current, scope,
the owner's work and the guards, experiments, claims and gates, "Decided without asking", hash-invariant refactors,
flagged twins, numbers, own gates, records, data) are written once, in that file's "Checks".

It returns ACCEPT, FIX (numbered, each with file:line, why and the expected result) or OWNER (questions with options).
FIX and OWNER may come together. `/next-task` runs at most 3 review rounds.

These rules keep the rounds few (LE, D56; the numbers behind them: docs/LOOP_AUDIT.md):
- **Check first with the script.** Before the first review, and again after record fixes, the conductor runs
  `npx tsx scripts/prereview.ts <ID>` in the task's worktree and fixes what it fails. It checks what a script can
  check: the branch holds `main`'s tip, the worktree is clean, the gate result for the head commit, the owner's paths
  and the guards, deleted and moved files, the row's end state, the new F-numbers. A changed owner's path or guard file
  fails it whatever the brief says; when the brief is the owner's instruction to change one, the conductor passes
  `--owner-approved <path>` and the reviewer checks the recorded approval. A deleted or moved file fails it unless a
  naming part of the brief holds its path; when the brief names it another way (a folder, a pattern, a path's tail)
  or the Record names a test retired under D8, the conductor passes `--deleted-named <path | folder/ | pattern>`, and
  the check lists each file for the reviewer. The conductor gives the reviewer each value it passed and where the
  brief or the record backs it. The reviewer runs the check first and reads its notes.
- **Nothing changes after the review except record fixes.** Write the records and set the ROADMAP row to its end state
  before the last gate run and the review, not after them.
- **Blocking and record items.** The reviewer marks each item. A **blocking** item is in code, tests, gates, scope, the
  owner's work, the guards, hashes or baselines; or it is a "Decided without asking" item that fails D10; or it is a
  claim that would change an owner's decision; or it is a fault in a rule text that agents follow (this file, a
  skill, an agent file) that changes what the loop does. A **record** item is a wording, a number or a reference in a
  doc or the report, and changes no code, no test and no rule's effect.
- **Only a blocking item or an OWNER item needs another review.** FIX means at least one blocking item. ACCEPT may
  list record items: the conductor fixes each one, runs the gates and the pre-review check with
  `--reviewed <the commit the reviewer read>` (and the same `--deleted-named` and `--owner-approved` values as before
  the review), and goes on to the merge. That option fails when a path changed since
  the review is not a record (a file under `docs/`, or a Markdown file). The report lists the record fixes under
  "What landed". Copy numbers from the pre-review check's "facts for the report", never by hand.
- **A later round checks the fixes.** It checks each earlier item, what changed since the reviewed commit, and what
  that change can break. It reports a new finding in unchanged work only when it is blocking.

## Merge and push

- **Merge (D17).** Claude Code merges a task into `main` itself when the reviewer returns ACCEPT, every gate passes and
  no owner question is open. A gameplay experiment merges behind its default-off flag and ends "ready to play" (D20).
- **Two acceptances (D20).** ACCEPT means built correctly and allows the merge. Only the owner's verdict after playing
  makes gameplay validated.
- **Merge steps**, in the shared checkout (the one home of these steps; `/next-task` step 5 runs them):
  1. Take the merge lock: `node .claude/hooks/lock.mjs take --who "<task id> merge"`. Exit 2 means another merge runs:
     wait and retry. Exit 3 means a lock older than 30 minutes:
     report it to the owner and stop; never break it.
  2. Take a snapshot: `node .claude/hooks/snapshot.mjs --reason "before merging <task id>"`.
  3. `git merge --no-ff <branch>`. Do not require a clean status. If git refuses because a changed or untracked file
     would be overwritten, stop, release the lock, name the files and ask the owner.
  4. Check the merge commit in the task's own worktree, never in the shared checkout: another task's unfinished file there would
     be part of the check (D75). If the task has no worktree, make one. Its `git status --porcelain` must be empty. Run
     `git -C ../poke-watch-<task> merge --ff-only main`, then in that folder `npx tsx scripts/gates.ts --profile base`. The runner reuses
     the branch head's result when the content is identical, or runs. If it fails, stop and report; do not push.
  5. Release the lock: `node .claude/hooks/lock.mjs release --who "<task id> merge"`.
- **Name the active balance rules** (DA1). A committed rule of `content/balance.txt` ships. The gate runner's summary for the
  merge commit names each active rule with its changes, or says "no balance rule is on". Copy that line into the merge report.
  When the summary says that the file in the folder or in the shared checkout is not committed, report that line too. An active rule never stops a
  merge.
- Docs commits on `main` (briefs, DESIGN entries, check-ins) take the same lock.
- **Push.** Pushing `main` deploys the live site. It is the owner's step, always, also after a merge Claude Code made
  (D17). Never push `main`, and do not ask "Push now?": the owner
  pushes when they choose (owner, 2026-12-06: "I would like any future task to not have to ask me about pushing just
  merge if its done all good and I will push myself main when I feel like it"). End the report with how many commits
  `main` is ahead of `origin/main`, and which balance rules a push would make live. The permission prompt for `git push`
  stays as the guard. When the owner says they pushed, watch the deploy (`gh run watch`). Never force-push.

## Rebase

- When `main` moves, rebase your branch onto it in your worktree and rerun the gates (the runner reuses the result when only records
  moved).
- A conflict outside ROADMAP rows and F- or D-number renumbering is a stop.
- When you rebase over a shared design change, grep the tests on `main` for structural asserts on that design.

## Owner's work

The owner's work is the owner's (D23):
- Never delete, overwrite, revert, move or substantially change a file the owner made, tracked or not, finished or not,
  used or not, without the owner's explicit approval for that file. The guard asks the owner each time for a path in
  `docs/OWNER_PATHS`. A file the owner made that is not listed is still the owner's: ask.
- In the shared checkout, commit by explicit path only. Never run `git add -A`, `git add .` or `git commit -a` there.
- Never add, move or delete a file in the shared checkout that you did not create. Never run `git clean`, `git stash`,
  `git reset --hard`, `git checkout` or `git restore` on working files there.
- Do not remove an "unused" file unless a brief names it and it is not in `docs/OWNER_PATHS`.
- If the owner's changed file and a task's change overlap, stop and offer two options: commit the owner's version first
  and rebase the task onto it, or wait.
- Only the owner adds or removes lines in `docs/OWNER_PATHS`.

### Check-in

When the owner says "check in my work":
1. List the new and changed files in the shared checkout (`git status --porcelain`).
2. For each file, ask the owner what it is, and whether it is "mine: ask before changes" or "handed over".
3. Commit the files unchanged on `main`, by explicit path, under the merge lock. Use the checkout's git identity (the
   owner's) and no Co-Authored-By line, so the history shows the files as the owner's.
4. Add the "mine" paths to `docs/OWNER_PATHS` in the same commit (the owner's approval for that edit is the answer in
   step 2).

## Recovery

- **Snapshots.** `.claude/hooks/snapshot.mjs` stores the shared checkout's tracked and untracked files as a commit under
  `refs/snapshots/<UTC time>-<pid>`, at every session start and before every merge. It uses a temporary index, so the
  real index and the working tree are untouched. It keeps the newest 30.
  - List them: `git for-each-ref --sort=-refname refs/snapshots/`
  - See one: `git log -1 --format=%B <ref>` (it lists any file skipped for size) and `git show --stat <ref>`
  - Restore one file: `git show <ref>:<path> > <path>`. In the shared checkout, do this only with the owner's go.
- **Archive tags.** `git tag -l 'archive/*'` lists dropped work. Restore one file: `git show archive/<id>:<path>`.
- **Not covered:** ignored files (the music masters, `.capture/`, `node_modules/`); untracked files over 25 MB (each
  snapshot lists them); changes made after the last snapshot; the uncommitted files of other worktrees. A Time Machine
  backup is the last line.

## Guards

`.claude/settings.json` holds permission rules where a rule can express the guard, and runs
`.claude/hooks/guard.mjs` before every Bash, Edit, Write, MultiEdit and NotebookEdit call, in subagents too. The hook
reads the target checkout from the command (`cd`, `git -C`), so the same command can pass in a task worktree and be
refused in the shared checkout. Tests: `tests/guards.test.ts`.
- **Every `git push`** asks the owner.
- **Refused everywhere:** `git clean`; a forced push; `git worktree remove --force`; `git worktree prune`;
  `git stash drop` and `clear`; `git branch -D`; deleting or moving a snapshot ref or an `archive/` tag.
- **Refused in the shared checkout:** `git reset --hard` (and `--merge`, `--keep`); `git checkout` and `git switch` with
  any argument; `git restore` of working files; `git stash` (except `list` and `show`); `git add -A`, `-u`, `.` or a
  wildcard; `git commit -a`; `git rebase`.
- **Asks the owner, naming the file:** an Edit or Write to a path in `docs/OWNER_PATHS`, a guard file or the "Owner's
  work" section above; a shell command that removes, moves or overwrites one (`rm`, `mv`, `cp`, `tee`, `sed -i`, `>`).
- **Snapshots** at session start (above).
- `"worktree": {"baseRef": "head"}` makes a Claude-made worktree start from local `main`, not from origin's older one.

The guards do not catch everything. The written rules above still apply to:
- a command inside a script file, an npm script, or a program (`bash x.sh`, `node -e`, `python`, `find -delete`);
- an unusual spelling (a git alias, a command built from variables, `$(echo git) clean`);
- a `cd` inside a subshell, which the hook carries on to later commands;
- files that other tools write;
- ignored files, which no snapshot covers.
