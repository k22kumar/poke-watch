# DA1: tuning never breaks the build, and no trial goes live unnamed

**Type:** engineering refactor (tests, the tuning panel's rows, a notice). No rule of the game changes.
**Written:** 2026-12-31, main 6ccf1a6.
**Assumes:** D28, D22, D17, D72; docs/DATA.md sections 7 and 8.

## Goal

The owner can switch a rule on in `content/balance.txt` and every test stays green. The panel's sliders all work.
Before a merge or a push the owner reads which balance rules are on.

Why now: on 2026-12-30 the owner's stamina trial (dash count 3, dash recharge 10) made three tests red. A committed
trial would block the deploy. Today that red test is also the only guard against a forgotten trial on the live site,
so the notice of scope 3 lands in the same task.

## Scope

1. **The tests of the balance file** (`tests/balance.test.ts`). These assertions change:
   - line 42, "the shipped rule file has no rule on": it keeps `problems` empty. It drops the count of active rules,
     `reload`, and the fingerprint of the empty set. Its name follows;
   - line 375, `summary(parseRules(SHIPPED))` is `'0 rules on'`: it reads a fixture text with no rule on;
   - lines 391 to 401, live reload: the served text is the same fixture.

   `SHIPPED` stays in the first test only.
2. **The Run tab of the panel** (`src/ui/ui.ts:982-1012`).
   - Remove `xp.base`, `xp.linear`, `xp.exponent` (they crash), `player.dashCooldown` and `camera.lead` (nothing reads
     them).
   - `hero.topSpeed` and `damage.critChance`: the change reaches the Pokémon at once, by the same recompute that a
     balance reload uses.
   - Export the rows, and test that every path exists in the defaults and that each slider changes a value that the
     game reads.
3. **The notice.** One function takes the text of a balance file and returns the active rules: each name with its
   changes, or "no balance rule is on". It reads the **committed** file of the commit that merges or that a push would
   send. It adds a line when the working file differs. It never fails anything. It is printed by:
   - `scripts/build.mjs`;
   - the summary of `scripts/gates.ts`, so the `base` run on `main` after a merge prints it;
   - the "facts for the report" of `scripts/prereview.ts`.
4. **The words that carry it.** In docs/PROCESS.md "Reports" and "Merge and push", and in `/next-task` steps 5 and 6:
   the merge report names every active rule. The line that says how many commits `main` is ahead of `origin/main` also
   names the rules that a push would make live. docs/BALANCE_RULES.md says that a committed rule ships.

## Out of scope

- The words or the rules in `content/balance.txt`. The file is the owner's.
- "Owner's work" in docs/PROCESS.md (a guard), the panel's new design (DA3a), the unused rule names in the defaults
  (DA2).
- A failing build or test because a rule is on.

## Data

None added. Two wrong pins and five dead rows go.

## Records to read

docs/research/data-architecture.md A1 and A2; docs/BALANCE_RULES.md; docs/PROCESS.md "Reports", "Merge and push".

## Acceptance

- `npm test` is green with no rule on, and with the trial above on. With a line that cannot be read, the shipped-file
  test is red and names the line.
- No slider throws. Each one changes a value that the game reads.
- With one active rule on a test branch, the build, the gate summary and the pre-review check each print its name and
  its changes. The exit codes do not change.

## Open questions

- Decide now: none.
- Can wait (ask the owner in the report): the owner may push from the editor without a report. Should the live site
  also show, on the title screen, that a balance rule is on? Without it, the last report is the only place that says
  so.

## Gate profile

`base`. Also one headless check of the panel (docs/TESTING.md "Browsers").

## Stop conditions

- A replay moves.
- Another test than the three above must change.

## Order

Any time. The panel's rows and the balance tests are in files that TW4 does not change (checked on 2026-12-31). Two
files need care: `src/main.ts`, if the recompute needs a line there (TW4 changes it), and `scripts/gates.ts` (QM4, the
runner's limits, has a worktree). The task that merges second merges `main` first and repeats its gates.

Take the next free F- and D-numbers across `main` and the branches in flight. Set the row to its end state on the
branch.
