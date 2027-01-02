# DA2: the data foundation

*2027-01-01 (D85): **stale.** DA2 moves to stage 3, directly before RW, and becomes smaller: only the checks of names and values, one function that changes a value during a run, and the
fingerprint of the data. STM no longer comes before it, and HB2 took HB's place (D80). Refresh this brief before the task starts.*

*2026-12-31 (D77): STM (stamina) runs before this task.*

**Type:** engineering refactor. Every scenario prints "as recorded".
**Written:** 2026-12-31, main 6ccf1a6.
**Assumes:** D72, D22, D28, D10; docs/DATA.md; TW4 and HB are merged (D70).

## Goal

A misspelt setting is named. Every table can be written as JSON. Any setting can be found with one command. A moved
replay hash says whether the data or the code changed.

## Scope

1. **The list of domains** in code (docs/DATA.md section 3): id, purpose, source, doc, whether it changes play, when a
   change applies. The table in docs/DATA.md is written from it, and a test keeps the two equal.
2. **JSON-compatible tables.** Replace, with no change in meaning:
   - `Infinity`: `size.classes[4].below` (`defaults.ts:384`), the `life` of three body templates (`materials.ts:26,
     30, 34`). "No limit" is an absent value;
   - the 18 regular expressions of `archetypeRegexRules` (`src/rules/moves.ts`): the pattern as text, in the same
     order, compiled once;
   - Sets: `HOLD_MOVES`, `TAG_SKIP`, `CUES_LIVE`, `ENV_ON_BY_DEFAULT`: lists.

   The get and set functions of the camera and picture rows are DA3a's.
3. **Explicit order** for `collision.exceptions`, equal to today's key order.
4. **The checks** of docs/DATA.md section 7: names, types, finite numbers, stated limits, references by id, limits
   across fields. `createRun` runs them on the mode, the mods and the overrides. A short list names the tables that
   accept new ids. An error gives the path.
5. **A change during a run.** One function applies changed rules between two ticks. It makes a new resolved object,
   never an edit in place, because several caches are keyed by that object (`compileMove`, collision, sizes, anatomy).
   It works out the Pokémon again as `setBalance` does, and it logs the tick, the change and the fingerprint. Values
   fixed when a run starts (the tick length, pool sizes, the navigation mesh, the wet time) are marked "next match".
   Only tests call it until DA3a.
6. **The fingerprint** of all data that the simulation reads. `scripts/checksum.ts` prints it, and the replay fixture
   stores the one it was recorded with. That adds one field to the fixture and changes no hash. No test compares the
   field. It is not part of the replay hash.
7. **`scripts/data.ts`**: `find <word>` (path, value, unit, comment, file line), `species <id>` (every fact of one
   Pokémon and its table), `export` (all tables as JSON).
8. **Dead names go:** the list of A5 in docs/research/data-architecture.md, and `feel.shakePlayerHurt` and
   `feel.shakeNova` with their events. docs/BALANCE_RULES.md "Values rules do not reach" follows.
9. **`tests/data.test.ts`**: the JSON round trip; every file of `src/rules/` has a domain or is listed as a helper;
   the names in overrides; references; values that nothing reads, with a list of the ones that are read by structure;
   the count of content-name comparisons in `src/sim/`, which may only fall.
10. **Exact values in tests.** Two assertions pin values that the owner tunes or content that grows. They test the
    relation, or use a fixture's rules:
    - `tests/stats.test.ts:24-30`: the four top speeds;
    - `tests/roles.test.ts:80-86`: the number of Pokémon per behaviour and of flying ones.

    These stay, because the maps are built for them: `rungs`, `nav`, `sizing`, `envelope`, `stepping`. `shipped`
    stays, because it pins decisions. List any other candidate in the report and leave it.
11. **`scripts/prereview.ts`** lists new numbers in the changed lines of `src/sim/`, `src/render/` and `src/ui/`. A
    note, never a fail. It also learns the "Data" part of a brief (docs/tasks/README.md).
12. **CLAUDE.md**, "Data first", second line: add `npx tsx scripts/data.ts find <word>` (approved with D72).

## Out of scope

- Any change in play, and every finding F360 to F370. The panel (DA3a). Move and ability numbers (DA4a, DA4b). The
  content generator (DA5).
- A schema library, a database, a loader, a rule engine.

## Data

No new gameplay value. The list of domains is new.

## Records to read

docs/DATA.md; docs/research/data-architecture.md sections 2, 3 (A3, A4, A5), 5 and 6; docs/COLLISION.md;
docs/BALANCE_RULES.md.

## Acceptance

- Written as JSON and read back, every table is equal to itself.
- The resolved rules before and after differ only by the deleted names, the absent "no limit" values and the order
  numbers. The report shows the difference.
- An override with a misspelt name, a wrong type, a value that is not finite or an unknown id is refused, and the
  error names it.
- The same change at the same tick gives the same replay hash twice, and the log holds it.
- `find guard`, `species charizard` and `export` work.

## Open questions

- Decide now: none for the owner.
- Can wait: whether the scenario fixture prints the fingerprint per scenario or once.

## Gate profile

`movement` and `world` (`--profile movement,world`).

## Stop conditions

- A replay or a `gameplayHash` moves.
- `perf-sim-mesh-50` fails.
- A check refuses something that the shipped game, a test or a script passes today and that is not a plain mistake.

## Order

After HB is merged, before TW5. Simulation lane: not beside another simulation task.

Take the next free F- and D-numbers across `main` and the branches in flight. Set the row to its end state on the
branch.
