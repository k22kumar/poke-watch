---
name: next-task
description: The task loop. Picks the next task from docs/ROADMAP.md, checks its brief is current, asks the owner's blocking questions in one batch, builds it in its own worktree, gets it reviewed by the task-reviewer subagent, merges it into main on ACCEPT, and leaves the push to the owner. Typed by the owner as /next-task [task id | A | B | dry-run].
disable-model-invocation: true
argument-hint: "[task id | A | B | dry-run]"
---

# /next-task

Run one task from pick to merge (D17). One task per chat. The rules are in `docs/PROCESS.md`; this file is the order
of work. The argument is a task id (`G1a`), a lane (`A` or `B`), `dry-run`, or nothing.

With `dry-run` (alone or after an id or lane): do step 0 and the brief check of step 1, report the pick, and stop.
Commit nothing, write nothing, create no branch or worktree.

**Before every stop, return to the main folder.** If you are in the task's worktree, leave it with ExitWorktree
(`action: "keep"`) before you end the turn. This holds for a stop in the brief, a wait for the owner, a blocked task and the
final report. Otherwise VS Code's history for the main folder does not show this chat (`docs/PROCESS.md` "Tasks and
worktrees"). Enter the worktree again when the task goes on.

## Step 0: read and pick

1. Read `docs/PROCESS.md` and `docs/DESIGN.md`. `CLAUDE.md` is already loaded: do not read it again. In
   `docs/ROADMAP.md`, read the parts that decide what is eligible:
   - the "Queue" table;
   - in "The 3D overhaul": the "Order" line, every "Added by" amendment after it, the note on old task names, and the
     task table;
   - "Owner decisions".

   Do not read the "Open follow-ups" log here. Step 1.4 reads the rows that the picked task needs.
2. Run `git status --porcelain` in the shared checkout.
   - If `docs/tasks/` holds new or changed files (briefs the planner or `/design` wrote, D19), commit exactly those
     files on `main`, by explicit path, as one docs commit `docs(tasks): briefs from the planner`, under the merge lock
     (`docs/PROCESS.md` "Merge and push"). Read each file first.
   - Leave every other changed or untracked file as it is. If there are any, say so in one line and offer the owner's
     check-in at the end of the task (`docs/PROCESS.md` "Check-in").
3. Pick the task:
   - The id given, or else the first eligible row in the lane given, or else the first eligible row in lane A, then
     lane B, then the order after the lanes. The lanes and the order are in ROADMAP's "Order" line.
   - Eligible: the row is **queued** and every task it needs is **done**.
   - Skip rows that are on hold, decision, parked, dropped or ready to play.
   - Skip a task that already has a branch or a worktree: another session holds it. Check `git branch --list` and
     `git worktree list` for a name holding the task id in lower case (`feat/g1a-...`).
   - A row tagged "bet" starts only with the owner's go. Ask for it.
4. Say which task you picked and why, in one or two lines (and which rows you skipped, with the reason).
5. List the experiments waiting for a verdict (rows "ready to play" and DESIGN "Active experiments"), oldest first, with
   each decide-by. At 5 live experiment flags, recommend that the owner plays before another experiment starts.

## Step 1: the brief

1. Read `docs/tasks/<ID>.md`. If it does not exist, stop. Tell the owner to ask the planner (the claude.ai project) for
   the brief, or to start `/design` for it.
2. Check that the brief is current (D24):
   - every id on its Assumes line is in force in `docs/ROADMAP.md` and `docs/DESIGN.md`;
   - nothing in `git log <Written commit>..main -- docs/ROADMAP.md docs/DESIGN.md` contradicts it.
3. If it is stale, stop. Say what changed, and ask the owner (AskUserQuestion): refresh the brief here, ask the
   planner, or drop the task.
4. Read the records the brief names, at the sections it names. Then find the follow-ups that this task needs in
   `docs/ROADMAP.md` "Open follow-ups". The log is grouped by the task that found each row. The brackets after a row's
   title name the item that the row belongs to. One search term is therefore not enough:
   - Search by the task id, its family (`EA2` for `EA2c`, `SH` for `SH2`), the tasks it needs, its subsystems, the file
     paths and symbols in its scope, and the old names for these (the note in "The 3D overhaul").
   - Search for every F-number in the brief and in the records it names. Expand each range: `F199–F201` is F199, F200
     and F201, and `SH1–SH4` is SH1, SH2, SH3 and SH4.
   - If a reference names a branch, read the row on that branch: `git show <branch>:docs/ROADMAP.md`.
   - Read each matching row in full, with its continuation lines and any later owner answer in it.
   - If a dependency stays unresolved, widen the search to the whole subsection that holds the nearest match.

## Step 2: the decision sheet

1. List every design, feel, look or scope question that the brief and its records leave open. Engineering choices are
   not on the sheet: decide them yourself under D10 and record them.
2. Check each question against the records (ROADMAP decisions, DESIGN, the subsystem docs). Drop the ones already
   answered, and cite the answer.
3. Sort the rest:
   - **decide now**: costly to undo, or blocks the first code;
   - **can wait**: say how the work keeps both answers open (a tunable or a flag) and what waiting costs;
   - **needs play**: it becomes a "what to look for" line in the report.
4. Ask the decide-now questions together with AskUserQuestion: up to 4 per call, several calls if needed, in the
   owner's game terms (`docs/PROCESS.md` "Asking the owner", D18), the recommended option first. Add a "decide later"
   option wherever the work can go on without the answer.
5. Record the answers, in the owner's words and with the date, in ROADMAP or the task's doc, before you write code.
6. If there are no open questions, say so and go on.

## Step 3: build

1. Make the task's worktree from local `main`: `git worktree add ../poke-watch-<id> -b <branch> main`. Link
   `node_modules` if it has none (`docs/PROCESS.md` "Tasks and worktrees").
2. Enter it with the EnterWorktree tool (`path` set to the worktree). While you are in it, Claude Code refuses an Edit or
   Write to a shared-checkout path and any git command aimed at the shared checkout (even `git -C <shared> status`), so
   nothing can land there by mistake. It also refuses a compound command with git in it that it cannot verify: run
   plain, separate git commands from the worktree. Leave it before every stop (the rule above step 0).
3. Implement the brief per `CLAUDE.md` and the rules for its type (`docs/PROCESS.md` "Work types"). For the values,
   content and conditions it adds or touches, follow `docs/DATA.md` section 10.
4. Commit, then run the brief's gate profile once on that commit: `npx tsx scripts/gates.ts --profile <profile>`. It
   includes `npm run check`'s steps: do not run `npm run check` again. Its result may be "inconclusive" for a speed check: then use
   `--again` (`docs/PROCESS.md` "Gates"). While coding, use the quick loop of
   `docs/TESTING.md`.
5. A design question that was not on the sheet: go on with the work that does not depend on it, and ask at the next
   checkpoint in one batch. For an experiment, prefer to build both variants behind the flag.
6. If the work shows that the brief's premise is wrong, or that it contradicts a recorded decision, stop and report with
   options. Do not finish the brief for its own sake (D24).
7. Write the task's records and the draft report (`docs/PROCESS.md` "Reports"). Set the task's ROADMAP row to its end
   state on the branch now (done, or ready to play for an experiment), so the commit that is reviewed is the commit
   that merges. Commit, then run the gate profile on that commit if the head moved since the last run. When only records
   changed, the runner reuses the last run and says so.

## Step 4: review

1. Run `npx tsx scripts/prereview.ts <ID>` in the worktree. Fix every FAIL line: rebase if `main` moved, run the gates
   on the head commit, set the row. Do not ask for a review while it fails. Copy the report's numbers from its "facts
   for the report". Two FAIL lines have an option, and each option turns the line into a note that the reviewer reads:
   - A deleted or moved file that the brief names by a folder, a pattern, a path's tail or a name without its
     extension, or a test retired under D8 that the Record names: pass `--deleted-named <path | folder/ | pattern>`.
     Do not change the brief's Scope to pass the check. A deleted file that the brief does not name stays a FAIL.
   - An owner's path or a guard file, only when the brief is the owner's instruction to change it:
     pass `--owner-approved <path>`.
2. Spawn the `task-reviewer` subagent. Give it: the task id, the type, the branch, the base commit
   (`git merge-base main <branch>`), the brief path and the draft report. Give it also each `--deleted-named` and
   `--owner-approved` value you passed, and where the brief or the record names the file or holds the approval.
3. If the answer is ACCEPT with record items: fix each record item and commit. The commit moves the head: run the gate
   profile on it (the runner reuses the result, because only records changed), then `npx tsx scripts/prereview.ts <ID> --reviewed <the commit the reviewer read>`, with the same
   `--deleted-named` and `--owner-approved` values as before the review. It fails when a path changed since the review
   is not a record. Then go on to "Step 5: merge". Do not spawn another review for
   record items. List the record fixes in the report.
4. If the answer is FIX: apply each blocking item and each record item, rerun the gates, and update the draft report.
5. Ask the owner each OWNER item with AskUserQuestion, the reviewer's recommendation first. Record the answers.
6. After a FIX or an OWNER item, run the pre-review check again, then spawn a new review. A merge needs the reviewer's
   ACCEPT (D17). Give it the earlier review's items and the
   commit that review read, so it checks the fixes and what changed (`docs/PROCESS.md` "Review"). Stop after 3 rounds:
   if the last answer is still not ACCEPT, stop and give the owner the open items as questions.

## Step 5: merge

1. Check that the task's ROADMAP row is in its end state on the branch (step 3.7 set it). If it is not, set it,
   commit and rerun the gates.
2. If `main` moved, rebase onto it and rerun the gates (`docs/PROCESS.md` "Rebase"). After an ACCEPT with record
   items, run `npx tsx scripts/prereview.ts <ID> --reviewed <the commit the reviewer read>` again after the rebase: it
   compares the branch's own patches, so a clean rebase passes it (F315).
3. Repeat step 1's currency check. Read the row's state on `main`: if it is on hold, stop without merging.
4. Leave the worktree with ExitWorktree (`action: "keep"`).
5. In the shared checkout, run the merge steps of `docs/PROCESS.md` "Merge and push" (the lock, the snapshot,
   `git merge --no-ff <branch>`, then `git merge --ff-only main` and the `base` profile in the task's worktree, the lock's release), with `<ID> merge` as the lock's
   name. Keep the lines "balance rules on in ..." that the gate summary prints: the report names every active rule.
6. Remove the worktree only if its `git status --porcelain` is empty: `git worktree remove ../poke-watch-<id>` (never
   `--force`). Delete the branch with `git branch -d <branch>`.

## Step 6: report

1. Never push. The owner pushes `main` themselves, when they choose (owner, 2026-12-06). Do not ask "Push now?".
   Report to the owner in the format of `docs/PROCESS.md` "Reports", decisions first.
2. Say how many commits `main` is ahead of `origin/main` (`git rev-list --count origin/main..main`), and name the
   balance rules that a push would make live, each with its changes, or say that no balance rule is on
   (`docs/PROCESS.md` "Merge and push").
3. If the owner later says they pushed, watch the deploy with `gh run watch` and report its result.
4. Offer the owner's check-in if step 0 found changed files outside `docs/tasks/`.

## Step 7: next

Name the task `/next-task` would pick next, and why. Tell the owner to start it in a new chat (one task per chat).
