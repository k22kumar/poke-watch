# CVR: file the combat visuals records, and check the two briefs

- **Type:** docs only. No game code, no test and no tool changes in this task.
- **Written:** 2027-01-02, main b49e93e.
- **Assumes:** D87, D81, D80, D23, D18; docs/PROCESS.md "Asking the owner"; the `docs/DESIGN.md` row "Hit and miss feedback".
- **Model:** Opus 5.6 at effort medium.

## Goal

The diagnosis and the research behind D87 are records in the repository. The briefs of HF and SFX are checked against the code before either task starts.

`/design` stopped before these two steps on 2027-01-02, to save the owner's usage limit. Nothing here needs a decision of the owner, unless the check of a brief finds one.

## How this task runs

- It has no branch, worktree, gate profile or reviewer. Its records are docs commits on `main`, by explicit path, under the merge lock.
- Its inputs are in a local folder beside the repository: `../poke-watch-combat-visuals/`. The folder is not in the repository.
  - `reports/`: the six reports of the diagnosis, the seven reports of the research, and the two result files with the checkers' corrections.
  - `drafts/`: the drafts of both records, the planned edits, and the owner's words of the talk.
  - `sheets/`: frames of the game. They hold game sprites. Never commit or publish one.
  - `scripts/`: the probe scripts that made the measurements.
- If the folder is missing, stop and tell the owner. The measurements must then be made again.

## Scope

### 1. File the diagnosis

Check `drafts/combat-visuals-diagnosis.md`, repair it, and commit it as `docs/research/combat-visuals-diagnosis.md`.

- Check every number and claim against the six reports. Apply every correction of `reports/diagnosis-result.json` (key `verdicts`): a "holds-with-correction" verdict gives the right number, and each "missed" item is a finding.
- Check at least 25 of its `file:line` references with `git show 027bab8:<path>`. The record cites commit 027bab8.
- Keep each finding's status: CONFIRMED, PLAUSIBLE or UNKNOWN. Weaken any claim that says more than its report.
- Design no fix. A finding may end with one line "Implication:".

### 2. File the research

Finish `drafts/combat-visuals-research.md`, check it, and commit it as `docs/research/combat-visuals-research.md`. The draft stops at its list of sources.

- Write the list of sources from the seven reports. Use no link that is not in a report or in `reports/research-result.json`.
- Apply every correction of `reports/research-result.json` (key `sourceCheck`). Soften or drop each claim that its key `critic` lists under "overreach". List each contradiction between the reports with both sides.
- Name the class of evidence of every finding: empirical study, documented developer practice, professional principle, observed in a game, community report, or own hypothesis.
- Write nothing as the owner's decision, and recommend no visual style (D87 item 3). Mark each proposal "proposal, not the owner's decision".
- Shorten it to about 400 lines.

### 3. Rules for both records

- **Keep the blind test blind.** Leave out every number and sentence that says how the hit-body settings "fixed" and "moving" differ, which Pokémon shows a difference between them, and everything from `scripts/hitshots.ts` (docs/tasks/HB-V.md part B). Facts about today's setting may stay.
- Nothing personal and nothing local: no absolute path, no account name, no time of day, no name of a machine or its parts. Name a screen only by its rate (60, 120 or 144 Hz).
- No picture. No link to a file outside the repository.
- Write in the repository's style: short, direct sentences and the same term for the same thing.

### 4. Check the briefs of HF and SFX

Read docs/tasks/HF.md and docs/tasks/SFX.md as the engineer who must build each one. Repair what is wrong in the brief. Ask the owner only where a repair would change the scope, a look or a rule of play.

For HF, answer these from the code:
- Can a mark be drawn in front of the Pokémon that was hit without the depth of the Pokémon pictures?
- Can the outline pass leave effects alone without a new pass?
- Can an effect fade against the world's depth on both backends?
- Does the sweep of a shot hold a contact point today? Does each attack kind have one?
- Does a test pin anything that stage 1 changes? If so, the brief must name the assertion (docs/PROCESS.md "Tests").
- Does `scripts/lib/prereview.ts` read its "Gate profile" part correctly?
- Is the task still small? Say what could move to a later task without a loss for test B1.
- Does any item decide a look or a rule of play that only the owner may decide?

For SFX, answer these:
- Is the line between the cue methods and the music director in `src/audio/audio.ts` clear enough to keep the music untouched?
- Which cues work when HF's switches are off?
- What does a public repository need before a recording of a third party is committed?
- Are the three choices of its question to the owner complete, and put as docs/PROCESS.md "Asking the owner" asks?

Also check that the briefs, the rows HF, SFX and CV, and D87 use the same terms and do not contradict each other.

## Out of scope

Any code, test or tool. Any decision on a look, a sound or a rule of play. The order of the tasks (D87). The pictures in `sheets/`.

## Data

None.

## Records to read

- ROADMAP D87, D81, D80; F393 to F399; the rows HF, SFX, CV, HB-V and HB2.
- docs/research/combat-visuals-brief.md (the owner's brief).
- docs/tasks/HF.md, docs/tasks/SFX.md, docs/tasks/HB-V.md part B, docs/tasks/README.md.
- `drafts/edits.md` and `drafts/owner-words.md` in the local folder.

## Open questions

None that the owner must answer before the start.

## Done when

1. Both records are on `main`, and a search finds no absolute path, no time of day and no statement about the two hit-body settings in them.
2. The report lists each repair of a brief in one line, and each question for the owner in game terms.
3. The rows HF and SFX no longer wait for this task.

## Gate profile

None. The commits are docs only.

## Stop conditions

- The local folder is missing or incomplete.
- A report and its correction disagree, and the code does not settle it.
- A repair of a brief would change what the owner decided in D87.

F- and D-numbers: take the next free ones across `main` and the branches in flight.

Set the row to its end state on `main` with the records.
