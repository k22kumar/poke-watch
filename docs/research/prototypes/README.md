# Prototypes of the strategy report (2026-12-31)

These five scripts are records. They are throwaway code: no game file, test or gate uses them, and nobody has to keep them
working. They read the game and print. They change no file.

Run each one from the repository root. All five ran on `main` df6a4b1 on 2027-01-01.

| File | What it shows | Used by |
|---|---|---|
| `opponent.mjs` | An opponent that fights with its own kit: a second `Player` with its own pools, added as one `Mod`. The best version of the report | SP0, SP |
| `opponent-turn-order.mjs` | A second version, where both sides share one context. Its `ORDER=sim` is the turn order to copy | SP |
| `moves-as-rows.mjs` | Six moves as rows of data, and the small runner that reads them | RC, RW |
| `moves-as-code.mjs` | The same six moves as plain code, with a proof for each | ML, RC, RW |
| `aim-fault-recipes.mjs` | The recipes of five aiming faults ([../fault-recipes.md](../fault-recipes.md)) | FX |

```
node --import tsx docs/research/prototypes/opponent.mjs
```

## Changes made when the files were saved

- The path of the machine became `process.cwd()`.
- `opponent.mjs` also sends the flat aim point (`aimX`, `aimZ`). Without it, thrown moves miss.
- `fanTurn` and `reachOf` are read from `src/sim/attacktrace.ts`, where HB2 moved them.
- `moves-as-rows.mjs` got a short run at its end.

## What to know before you copy from them

- **Nothing was drawn.** All of it ran without the page. Pictures, sound, loading and feel are not proven.
- **Turn order decides mirror fights.** A mirror fight has the same Pokémon on both sides. In the report, the side that acts first won 26 to 3 with
  Charmander. With Pikachu the other side did better, 16 to 22. `ORDER=sim` is the repair: both bodies move, then both attack what they see,
  then both take what they were dealt.
- **The turn order is not the whole answer** (measured on 2027-01-01, df6a4b1, with `ORDER=sim` and `RULES=player`, which gives both sides the
  0.55 s without damage after a hit). Charmander: 14 to 13, and 13 draws, in 40 fights. Pikachu: 0 to 38, and 2 draws. With `RULES=enemy`, which gives
  neither side that protection, Pikachu is 8 to 14, and 8 draws, in 30 fights. So SP must look for a second cause. Its own test asks for 40 to 60 %
  over at least 200 decided fights.
- **Coverage.** In the report, all 150 damaging move slots of the 58 heroes hurt from both sides (`opponent.mjs cover`). That part was not run
  again on 2027-01-01.
