# The move lab

The move lab is for trying a combat idea on the evening you have it. It gives any move to any Pokémon, holds two versions of a move, and restarts the same fight with the other version on one key. It can add opponents
that hit back.

The lab exists only under `npm run dev` and in `scripts/lab.ts`. The page for players holds none of it, and the build fails when it does. Without a try, a pick or an opponent, the game plays as it does without the lab.
Task ML built it (D85 items 1, 4 and 5; 2027-01-02).

## For the owner

1. Start the game:

   ```
   npm run dev
   ```

2. Open the training range:

   ```
   open "http://localhost:5173/?go=1"
   ```

3. Write your idea to Claude in one sentence that starts with "Lab:". For example: "Lab: make Ember slower but bigger, and let version B fire three".
4. Go back to the game. The fight starts again with the version that was on, which is A at first. If the game is paused, it starts when you resume.
5. Press **C** to start the same fight with the other version. The line at the top of the screen says which version is on.

You do not edit a file. Claude writes the file `lab/try.mjs`, and the page reads it again within a second of each save.

If Claude works in a worktree and not in the main folder, the game must run from that worktree too.

### The Lab tab

Press the key **`** in a match to open the testing panel, then choose **Lab**:
- **Moves**: put any move on the left mouse button, the right mouse button or R. An empty field gives the Pokémon's own move back.
- **Try**: choose the try file, one of the ready tries, or none.
- **Opponents**: none, two shooters, two chargers, or both pairs. They stay down when you knock them out. Press C twice to start the same version again.

The fight starts again with your choices when you close the panel. A move that you put on the try's button takes the try's place.

### The ready tries

These five upgrades of the old build layer did what their cards promised. Version A is the move as it is today. Version B has the upgrade, with its old numbers.

| Try | The Pokémon and its move | What version B does |
|---|---|---|
| Pressure Jet | Squirtle, Water Gun | A 10 m beam that pushes harder. The user cannot walk for 0.3 s each time it fires. |
| Scatter | Squirtle, Water Gun | Three shots in a fan. No push, half the damage, and each shot stops at the first enemy. |
| Searing | Charmander, Ember | Always a deep heat coat. It goes through one enemy (Ember: two) and has 30 % less range. |
| Ram | Cyndaquil, Flame Wheel (borrowed) | A push that rolls a boulder alone. The dash is 25 % shorter. |
| Burrow | Bulbasaur, Seed Bomb (borrowed) | A grass patch for 10 s. The blast is 30 % narrower and 20 % weaker. |

Nobody on the pick screen has Flame Wheel or Seed Bomb. The lab puts these two on the right mouse button, in place of the Pokémon's own move there. The other three sit on the button that has the move already.

### When something is wrong

A mistake in the try file shows its message at the top of the screen. The last version that worked stays on.
- A mistake in the language or in running code comes with its line.
- A wrong name or number in a version comes with that version.
- A wrong name in the try's own settings (`species`, `slot`, `foes`) comes without a version.

If quick code stops during a fight, the last try that worked comes back. If there is none, the move goes on without its code.

### When you want to keep an idea

Nothing of a try is kept. The next try may overwrite the file. Tell `/design` what you played and what you liked. `/design` writes the idea down, and a task builds it with the game's own rules and data.

## For Claude: the try file

A message that starts with "Lab:" asks for the file `lab/try.mjs` in the folder that the game runs from, and for nothing else (docs/PROCESS.md "Lab tries"). Git ignores the folder `lab/`. Check the file before you answer:

```
npx tsx scripts/lab.ts --seconds 5 --runs 1
```

The command prints a mistake in the file, or a short report.

The file is plain JavaScript. It exports one try. It cannot import anything. The example sentence above is this file (`tests/fixtures/labtries/big-ember.mjs`):

```js
export default {
  title: 'Big slow Ember', species: 'charmander', foes: 'both',
  A: { move: 'ember', name: 'Big Ember', times: { speed: 0.5, radius: 2 } },
  B: { move: 'ember', name: 'Three big Embers', times: { speed: 0.5, radius: 2 }, set: { count: 3, spread: 0.3 } },
};
```

| Setting of the try | Meaning |
|---|---|
| `title` | its name in the panel and the report |
| `species` | who plays it (an id, such as `charmander`). None: whoever is played |
| `slot` | `left`, `right` or `R`. None: the button that holds version A's move already, else `left` |
| `foes` | `none`, `shooters`, `chargers` or `both` |
| `A`, `B` | the versions. `B` may be absent |

| Setting of a version | Meaning |
|---|---|
| `move` | the move it starts from (a key of `src/rules/moves.ts`, such as `ember`), with its picture and its sound |
| `name` | its name on screen |
| `as` | another kind of attack, with all the numbers of that kind: a key of `rules.archetypes`, such as `beam` or `lob` |
| `keep` | with `as`: the numbers that stay the move's own, such as `['dmg', 'cd']` |
| `row` | changes of the move's data: `element`, `cls`, `power`, `accuracy`, `priority`, `ailment`, `ailmentChance`, `drain`, `hits`, `statusKind`, `name` |
| `set` | numbers and switches with a new value |
| `times` | numbers to multiply, after `set` |
| `windup` | seconds from the press to the attack. The game holds it for each kind, so the player's other moves of that kind take it too |
| `caps` | `{ add: […], remove: […] }`: what the move does to the world, such as `{ verb: 'push', power: 2 }` (`src/rules/capabilities.ts`) |
| `cast` | quick code (below) |

The numbers for `set` and `times`:

| Number | Meaning |
|---|---|
| `dmg` | damage before the type, the stats and the guard. The right button and R multiply it by 1.5 |
| `cd` | seconds from one use to the next. The right button and R multiply it by 1.5 |
| `range` | m. A shot flies about a quarter further than this, plus 0.2 s |
| `speed` | m/s of a shot or a dash |
| `count` | shots, or the enemies of a chain |
| `radius` | m. For a cone: half its angle, in radians |
| `pierce` | the enemies that a shot goes through. -1: all |
| `duration` | seconds of a beam, a dash or an area |
| `tick` | seconds between two hits of an area |
| `knock` | the push on a hit |
| `ailmentChance` | 0 to 1 |
| `drain` | the share of the damage that heals the user |
| `spread` | radians between two shots of one use |
| `coatDepth` | the coat that it leaves: 1 light, 2 deep |
| `selfRoot` | seconds that the user cannot walk after it fires |
| `bramble` | m of a grass patch where a lob lands |
| `landHeat` | m of heat on the ground where the shot ends |
| `ccT` | seconds of its root |
| `trailHeat` | m of heat on the ground behind a dash |

On the ground, heat lights a grass patch, dries wet ground and melts ice. Cold freezes wet ground. Charge runs through wet ground. On bare grass only `wet` and a grass patch leave something (`src/sim/cells.ts`).

The switches for `set`: `fixedPierce` (its `pierce` does not grow), `single` (a strike hits only the nearest enemy), `lasso` (its pull lifts light Pokémon). A kind reads only the numbers that it uses. A name that does not
exist is a mistake, and the message says which name is near.

### Quick code

A new kind of move needs a function. It runs in place of the kind's own attack (`tests/fixtures/labtries/recoil.mjs`):

```js
export default ({ hop }) => ({
  title: 'Ember or Recoil', species: 'charmander',
  A: { move: 'ember' },
  B: {
    move: 'ember', name: 'Recoil', times: { dmg: 2 },
    cast(ctx, s, slot, base) {
      if (!base()) return false;
      const look = ctx.player.facing;
      hop(ctx, -Math.sin(look), -Math.cos(look), 3);
    },
  },
});
```

- `s` holds the numbers of this use. A change of `s` lasts for this use only.
- `base()` does what the kind does, with `s` as it is then. It returns whether the move fired.
- Return `false` when nothing was done. The move is then ready again at once.
- `ctx.player.moves[slot]` remembers what you put on it until the next start.
- Use `ctx.rng.combat` for chance, never `Math.random`. Two fights with one version must be the same.

| From the kit | What it does |
|---|---|
| `follow(ctx, fn)` | calls `fn` once each tick until it returns true |
| `hop(ctx, dx, dz, metres)` | moves the user as a dash that hits nobody |
| `hitsOf(ctx, base)` | the enemies that an instant attack struck |
| `shotsOf(ctx, base)` | the shots that it sent off |
| `onShotEnd(ctx, i, then)` | `then(i, struck)` when shot `i` ends |
| `everyOn(ctx, e, every, times, fn)` | `fn` every few seconds while enemy `e` lives |
| `readShot`, `spawnCopy` | copy a shot |
| the game's own | `damageEnemy`, `healPlayer`, `fanTurn`, `applyAgent`, `spawnEnemy`, `compileMove`, `nearestEnemy`, `enemiesInRadius`, `hitScratch`, `worldOf`, `GROUND`, `PK`, `ZK` |

`tests/fixtures/labtries/` holds six more moves as examples: U-turn and Web Turn, Fury Cutter and Healing Cutter, Leech Seed and Split Shot. Quick code never becomes game code. Task MK gives the game its own signals for these
moments.

## The report

The report plays both versions against the same targets, without the page:

```
npx tsx scripts/lab.ts
```

| Option | Meaning |
|---|---|
| `--try <file or ready try>` | another file, or `pressure_jet`, `scatter`, `searing`, `ram`, `burrow` |
| `--seconds <s>` | the longest fight (20) |
| `--runs <n>` | fights for each line, each with its own seed (3) |
| `--scenes near,foes` | only these scenes: `near`, `middle`, `far`, `walking`, `three`, `line`, `foes` |

It prints the uses, the hits, the damage, the time to the first and the last knock-out, and the health that the player lost. The full report takes about 12 s.

Read it with care:
- It fires along the crosshair ray that the game's camera sends, at the middle of the target. It does not lead a moving target, and nobody dodges.
- The player stands still and holds the button.
- The targets go back to their place each tick, so a push never moves one out of reach. Only the scene `foes` has free opponents.
- It compares two versions. It does not say which one is more fun.

## How it works

| Part | File |
|---|---|
| The opponents and the ready tries | `src/lab/data.ts` |
| What a try may hold, the check, and a version as the game's own compiled move | `src/lab/try.ts` |
| The kit for quick code | `src/lab/kit.ts` |
| What a fight adds to a new run | `src/lab/fight.ts` |
| The choices, the last good try, the message | `src/lab/bench.ts` |
| The panel's tab, the line on screen, the key | `src/ui/movelab.ts` |
| Reading and checking the file | `scripts/lib/labfile.mjs`, served by `scripts/dev.mjs` as `lab-try.json` |
| The report | `scripts/lab.ts`, `scripts/lib/labreport.ts` |
| The page for players without the lab | `withoutLab` and `assertNoLab` in `scripts/lib/threebundle.mjs`, used by `scripts/build.mjs` |
| The tests | `tests/movelab.test.ts` |

- Nothing in `src/sim/` knows the lab. A version is the game's own compiler on a changed copy of the move's data. The run gets it as a button's move, after `createRun`.
- Both versions start with the same seed, places, targets and random numbers. A test compares the two starts on the range, and two fights with one version.
- A recorded replay never uses the lab.

### Choices (D10), 2027-01-02

| Choice | The alternative | Why |
|---|---|---|
| The whole lab, the picker too, only under `npm run dev` | the picker in the page for players | The brief asks for no quick code in the production build. One switch proves it for all of the lab. |
| The try file is JavaScript | the text format of `content/balance.txt` | It must hold a small piece of code. The dev server finds a mistake in the language and gives its line. |
| C for the other version | B, T, G, X, Y, Z, N, H | No action of the game has C, and the other lab panels use the rest. The lab of the HUD (`?hudlab`) has C too, for its scenes: with both on, one press does both. |
| The page for players is built with an empty file in place of `src/ui/movelab.ts` | let the bundler drop unused code, and check the bytes | The check is exact: no file of `src/lab/` enters the build. |
| Opponents: Porygon and Raticate | Fire, Water and Grass species | Both are Normal types that walk on the ground, so a type does not decide a comparison. |
