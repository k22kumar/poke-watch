# DEP: a deploy that cannot hang, and help texts that are true

- **Type:** production implementation (the deploy, one test, and two texts).
- **Written:** 2027-01-01, main df6a4b1.
- **Assumes:** D85, D9 (the Hold is not in the game until G2b), D77, D10.
- **Model:** Sonnet 5.6 at effort medium or high.

## Goal

A hanging deploy ends by itself as a failed deploy. The README and the screen "How to play" describe the game that a visitor gets today.

## Scope

1. **The deploy** (F373):
   - Add `timeout-minutes: 20` to the `build` job of `.github/workflows/deploy.yml`.
   - Investigate the cleanup of "npm run dev writes no file" in `tests/devserver.test.ts`. Reproduce the hang, or rule the cause out. Then make the test end the server with everything that it started, and close its output
     streams.
   - The test still proves what it proves today.
2. **"How to play"** (`openHelp` in `src/ui/ui.ts`). It explains the Hold "on a habitat map". Nobody can start the Hold today. Remove that part. Check every other line against the game: the keys, the training range, the
   Breakthrough, the tag, water and lava, the tuning panel.
3. **README.md.** Correct every line that describes the old tile game or the Hold as something to play now, for example the first paragraph ("take and hold a point on a habitat map"), "a hand-written WebGL2 renderer", "zero runtime
   dependencies", and the sentence about the survivor game on the live site. Keep the architecture rules.

## Out of scope

New help, pictures or a tutorial. docs/CUSTOMISING.md and the nine old docs (X1c). Any text in the game beside "How to play". The number of test workers in the deploy.

## Data

None. The help text names keys. If it can read them from the bindings in a few lines, do that. If not, keep the sentence that says they are the defaults.

## Records to read

- ROADMAP F373, D9; `docs/TESTING.md`.
- `tests/deploy.test.ts`, which holds the shape of the deploy file.
- docs/CONTROLS.md; README.md.

## Open questions

None. The texts state facts. If a line needs a decision of the owner, leave it out and ask in the report.

## Done when

1. The job has a limit, and `tests/deploy.test.ts` still passes.
2. Either the cause of the hang is known and repaired, or the report says what was ruled out.
3. No line of the help screen or the README describes something that a visitor cannot do.

## Gate profile

`base`. Then open the help screen once in a headless browser, and read it.

## Stop conditions

- A change of the deploy beyond the time limit looks necessary.
- The test can only end safely with a change of `scripts/dev.mjs` that the owner would notice.

F- and D-numbers: take the next free ones across `main` and the branches in flight.

Set the row to its end state on the branch.
