# DA5: checked content input

*2027-01-01 (D85): **stale, and the row is parked** until the owner misses this check.*

**Type:** engineering refactor (the content scripts). No change in the game.
**Written:** 2026-12-31, main 6ccf1a6.
**Assumes:** D72, D10; docs/DATA.md section 7; DA2 is merged.

## Goal

A typing error in the Pokémon list is named at once, instead of being dropped in silence.

## Scope

1. **Find out first** how the sources are pinned. Only the CSV source is pinned; the others use the latest version, so
   the output can change by itself. Pin them, or record why not.
2. **Check `content/roster.json`** in `scripts/build-content.mjs`: every field name, type and id. Name the row and the
   field, and stop. Today a misspelt field (`behavior`) and a misspelt learnset key are dropped, and a missing sprite
   folder or icon only prints a line. `content/catalogue.json` has the best checks already: use the same way.
3. **Curation in data.** Move the hand-made choices out of `scripts/import-pack.mjs:70-80, 186-194, 377-451` and
   `build-content.mjs:142-143, 208` to `content/curation.json`: the type map (typed twice today), the ailment map, the
   hints for move kinds, the height limits, the fallback evolution levels.
4. The note at the top of `content/roster.json` names deleted files: correct it. docs/PIPELINE.md follows.

## Out of scope

- Any change of a Pokémon, a move or an asset. The generated files.
- The tables in `src/rules/` (DA2).

## Data

`content/curation.json`.

## Records to read

docs/PIPELINE.md; docs/research/data-architecture.md A16.

## Acceptance

- From the same sources, every generated file is identical, byte for byte.
- A test gives the check a misspelt field, a wrong type, an unknown id and a missing folder. Each one is named.

## Open questions

- Decide now: none. A source that cannot be pinned goes to the owner with the choices.

## Gate profile

`base`.

## Stop conditions

- A generated file changes.
- The work needs a download from a source that is not used today.

## Order

Any time after DA2. Content and scripts only.

Take the next free F- and D-numbers across `main` and the branches in flight. Set the row to its end state on the
branch.
