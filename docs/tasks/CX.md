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
