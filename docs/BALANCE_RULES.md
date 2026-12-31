# Balance rules

Balance rules change the values of the Pokémon they select: how fast they run, how many dashes they have, how far a dash
goes, how much health they have, and more. You write the rules in one plain text file. The game reads the file when a
match starts, and `npm run dev` reloads it each time you save it.

The owner asked for this on 2026-12-02 (decision D28, task BR): "I want to be able to experiment with movement balance
myself." The rules reach every Pokémon: your own and the enemies (the owner, 2026-12-02: "Every Pokémon now").

With no rule on, the game plays exactly as designed.

**A rule in the file ships.** The build puts the committed `content/balance.txt` in the page. When you commit a rule that is
on and push `main`, the rule is live for every player. The tests stay green with a rule on. So that no trial goes live
unnoticed, the build, the gate runner's summary and the pre-review check print each active rule with its changes
(`scripts/lib/balancenotice.ts`), and the merge report names them (docs/PROCESS.md "Merge and push"). To keep a trial on
your machine only, do not commit the file, or put `off` in the rule before you commit.

## Quick start

1. Open `content/balance.txt` in any text editor.
2. Start the game with the dev server:

   ```
   npm run dev
   ```

3. Open the game with the "why" view:

   ```
   open "http://localhost:5173/?balance=why"
   ```

4. Add a rule at the end of the file. For example:

   ```
   rule: Every Pokémon runs a little faster
     run speed + 5%
   ```

5. Save the file. Within a second the game shows "Balance rules reloaded", and the "why" view lists the rule and the new
   run speed against its base.

## The file

The file is `content/balance.txt`. One rule is one block:

```
rule: <a name you choose>
  when: <which Pokémon>
  <value> <change>
  <value> <change>
```

- `rule:` starts a rule. The name is for you: the game shows it in the "why" view and in messages.
- `when:` selects the Pokémon. Leave it out to select every Pokémon. Two `when:` lines in one rule must both match.
- Each other line changes one value. A rule can change many values.
- Anything after `#` on a line is a note. The game ignores it.
- Spaces at the start of a line are optional. They only make the file easier to read.
- To switch a rule off without deleting it, put `off` on its own line inside the rule.

### When a saved change applies

The `reload:` line says when a saved file reaches a match you are playing:

| Line | What happens when you save |
|---|---|
| `reload: now` | Every Pokémon in the match takes its new values at once. Health keeps its share (a Pokémon at half health stays at half health). |
| `reload: restart` | The match keeps its rules. The change applies when the next match starts. |

The owner chose to decide this after playing (2026-12-02), so the file ships with `reload: now`.

## Selecting Pokémon

Write the selection after `when:`.

| Selector | Example | Notes |
|---|---|---|
| species | `species is tauros` | One name, or a list: `species is tauros, charmander`. The game's names and ids both work (`mr mime`, `ho-oh`). |
| type | `type is fire` | Official type names. A dual type matches either type. |
| evolution stage | `stage is 2`, `stage >= 2` | Counted from the line's first Pokémon, babies included: Pichu 1, Pikachu 2, Raichu 3. |
| evolution family | `family is pikachu` | Name any Pokémon of the line. |
| body shape | `shape is quadruped` | The official shapes: ball, squiggle, fish, arms, blob, upright, legs, quadruped, wings, tentacles, heads, humanoid, bug-wings, armor. |
| size | `size is small` | The size classes: tiny, small, medium, large, xl (or "extra large"). |
| weight | `weight under 20`, `weight >= 100 kg` | Kilograms, from the Pokédex. |
| height | `height < 1` | Metres, from the Pokédex. |
| baby | `baby` | The Pokédex's baby Pokémon: Pichu, Togepi, Munchlax … |
| fully evolved | `fully evolved` | Nothing evolves from it. |
| legendary, mythical | `legendary` | |
| the individual Pokémon | `who is player`, `who is enemy`, `who is target`, `who is raider`, `who is wild`, `slot is 1` | `player`: a player's Pokémon. `enemy`: any other Pokémon. `target`: the range's training targets. `raider`: the Hold's raiders. `wild`: an enemy that is neither. `slot`: the player's number, from 1. |

Comparisons: `under`, `below`, `<`, `over`, `above`, `>`, `at least`, `>=`, `at most`, `<=`, `is`, `=`.

Join selections with `and`, `or` and `not`. Use brackets to group them:

```
when: (type is fire or shape is quadruped) and not baby
```

`not` binds tightest, then `and`, then `or`.

## Values a rule can change

The "why" view shows the base value of each one for the Pokémon you play.

| Value | Unit | Reaches | What it is |
|---|---|---|---|
| `run speed` | m/s | every Pokémon | Top running speed on the ground. A player's comes from its Speed stat (5.6 to 6.4 m/s); an enemy's from its own speed rule. |
| `acceleration` | 1/s | players | How fast the body reaches its running speed and stops. After you let go it glides its speed ÷ this. |
| `air control` | 1/s | players | How fast the body changes its speed in the air. |
| `jump speed` | m/s | players | The upward speed a jump starts with. Jump height = jump speed² ÷ (2 × gravity): 10% more speed is 21% more height. |
| `gravity` | m/s² | players | How fast the body falls. Lower is floatier, and jumps go higher. |
| `glide fall speed` | m/s | players | The fall speed a gliding Pokémon holds while Jump is held. |
| `dash count` | charges | players | Reflex charges. Dash and Guard both spend them. A whole number. |
| `dash recharge` | s per charge | players | Seconds to refill one charge. |
| `dash speed` | m/s | players | How fast a dash travels. The distance stays the same, so the dash is shorter in time. Dash-shaped moves (a Tackle lunge) travel at this speed too. |
| `dash distance` | m | players | How far one dash goes. |
| `guard window` | s | players | The deflect and parry window at the start of a Guard. |
| `brace speed` | × | players | The share of running speed kept while holding Guard. |
| `ledge catch` | on / off | players | On: a jump that just fails to clear a rock top rides up onto it while you push toward it. Off: it rolls back off (decision D30). |
| `ledge rise` | m | players | The highest edge above the feet a ledge catch rides onto. Never above the step (0.6 m). The default is 0.1 m since task JL (decision D45: a jump ends on a top only when the feet visibly reach it, give or take this); `ledge rise = 0.6` gives back the old, more forgiving catch. |
| `ledge intent` | 0 to 1 | players | How straight you must push at the edge for a ledge catch: 0 any push toward it, 1 straight at it. |
| `health` | HP | every Pokémon | Maximum health. |
| `attack` | × | players | The multiplier on physical moves. |
| `sp. atk` | × | players | The multiplier on special moves. |
| `defense` | × | every Pokémon | Physical damage taken is divided by this. |
| `sp. def` | × | every Pokémon | Special damage taken is divided by this. |
| `hit damage` | HP | enemies | An enemy's base hit damage: contact, shots, slams and throws. A player's damage comes from `attack` and `sp. atk`. |
| `regeneration` | HP/s | players | Health regained every second. |
| `mass` | kg | every Pokémon | How heavy the body is when Pokémon collide: a heavier body is harder to shove and shoves harder. The base is the canonical weight. Read on the 3D stack, where Pokémon collide (docs/COLLISION.md). |
| `resistance` | × | every Pokémon | Resistance to being shoved when Pokémon collide: 2 halves every shove it takes. The base is 1. Read on the 3D stack. |

Some names have short forms: `speed` is `run speed`, `dashes` is `dash count`, `hp` is `health`, `special attack` is
`sp. atk`, `damage` is `hit damage`.

A rule on a value that does not reach a Pokémon changes nothing for it. For example, `dash count + 1` on an enemy does
nothing: enemies do not dash.

Each value has safe limits (for example, run speed stays between 0 and 20 m/s, and dash count between 0 and 6). The game
keeps a changed value inside them.

## Changes

| Change | Example | Means |
|---|---|---|
| `=` | `run speed = 7` | Set it to 7. |
| `+`, `-` | `dash count + 1`, `jump speed - 0.5` | Add or take away, in the value's unit. |
| `+ %`, `- %` | `run speed + 10%` | 10% more (× 1.1), or less. |
| `×`, `*`, `x` | `dash distance × 1.25` | Multiply. `× 110%` is the same as `× 1.1`. |
| `÷`, `/` | `dash recharge ÷ 2` | Divide. |
| `at most`, `at least` | `run speed at most 8` | Keep it under or over a number. |
| `between` | `brace speed between 0.2 and 0.6` | Both limits at once. |
| `= on`, `= off` | `ledge catch = off` | For a switch. |
| a curve | `run speed × by weight 0: 1.2, 25: 1.1, 50: 1.0` | The number depends on the Pokémon. See below. |

`ledge rise: 0.4` (with a colon) is the same as `ledge rise = 0.4`.

### Curves

A curve gives a number that depends on the Pokémon's weight, height or stage. Write points as `x: number`, from any end:

```
run speed × by weight 0: 1.2, 25: 1.1, 50: 1.0
```

A 12.5 kg Pokémon gets × 1.15 (halfway between the first two points). Below the first point the curve keeps the first
number; above the last point it keeps the last number. A curve works with every change: `+ by height 0: 1, 2: 0` adds a
number, `= by stage 1: 5, 3: 7` sets one.

### How several rules combine

When several rules change one value of one Pokémon, the game always combines them in this order:

1. **Set.** The last `=` in the file replaces the base.
2. **Add.** Every `+` and `-` (in the value's unit) is added.
3. **Multiply.** Every `×`, `÷`, `+ n%`, `- n%` and curve multiplies the result.
4. **Limits.** Every `at most` and `at least`, in file order.
5. **Safe limits.** The value's own limits. Counts become whole numbers, switches on or off.

Example: `run speed = 4`, `run speed + 1` and `run speed × 2` give (4 + 1) × 2 = 10 m/s, whatever the order of the lines.

## Mistakes in the file

If the game cannot read a line, it skips that line's whole rule and keeps playing. It names the problem in plain words,
on screen when a match starts and each time you save, and in the browser console. It suggests a fix when it can:

```
Balance rules, line 12 (rule "Snorlax plods"): there is no Pokémon called "snorlx" in the game. Did you mean "snorlax"? The rule is skipped.
```

The "why" view lists every problem at its top.

## See why

Open the game with `?balance=why`. A panel shows, for the Pokémon you play:

- the rule set's fingerprint (it changes when the rules change what they do, not when you change a note);
- each rule that matches it;
- every value: its value now, its base, and the rules that changed it. A `*` marks a changed value.

In the browser console, `pokewatch.balance()` prints the same table.

## The owner's examples

These are the owner's examples from 2026-12-02 written as rules. They are "examples of possible balance rules, not
predetermined balance decisions". The tests use them (`tests/fixtures/balance-probes.txt`).

```
rule: Lighter Pokémon receive progressively larger movement speed bonuses
  run speed × by weight 0: 1.2, 25: 1.1, 50: 1.0

rule: Baby Pokémon receive additional dashes
  when: baby
  dash count + 1

rule: Pokémon with certain body shapes receive dash distance bonuses
  when: shape is quadruped, wings
  dash distance × 1.3

rule: Specific species receive individual movement modifiers
  when: species is tauros
  run speed × 1.1
  acceleration × 1.25
```

## Values rules do not reach

These per-Pokémon values are left out on purpose. Each needs its own decision before a rule may change it.

| Value | Why it is left out |
|---|---|
| Step height (0.6 m) | The 3D maps, their navigation meshes and the movement controller are all built for one step height. A higher step per Pokémon would reach places the maps do not plan for (F195). |
| Body size and footprint | The size class decides which routes a body fits and which navigation mesh it walks (docs/SIZING.md). A rule changing it would change a contract other systems read (F197). |
| Enemies' acceleration, jumps and dashes | Enemies steer by one shared rate and do not jump or dash. They join these values when they move on the heroes' body step (pivot Q36; F196). |
| Jump buffer and coyote time | Input timing, the same for every Pokémon (docs/CONTROLS.md). |
| The stat curve's constants (`rules.hero`) | Global formula constants. A rule changes the result instead: `health`, `attack`, `sp. atk`, `defense`, `sp. def`, `run speed`. |
| Survivor leftovers in `rules.player` (`dashCooldown`, `pickupRadius`, `moveSlots`, `moveSlotsLate`, `lateSlotLevel`) | Nothing in the hero game reads them per Pokémon: the dash spends Reflex charges (`dash recharge`), and there are no pickups or move-slot unlocks. |
| Shared hit reactions (`iframes`, `knockback`, `knockDecay`, `crowdPush`) | How the game answers a hit or a crowd, the same for every Pokémon. Weight-based answers are task PC's: `mass` and `resistance` above. |

## For developers

- The engine is `src/rules/balance.ts` (the registry `BALANCE_PARAMS`, the selectors, the effects, the stacking order,
  the fingerprint). The file reader is `src/rules/balancefile.ts`. The run side is `src/sim/balance.ts`. Baby, stage,
  family and fully evolved come from `src/content/lineage.ts`, generated by `scripts/build-content.mjs` (also with
  `--catalogue-only`) from the pinned PokéAPI snapshot.
- A rule set is an input to the run, like its seed: `createRun({ …, balance })`. The run records its fingerprint in
  `ctx.balance.log`, and each reload with its tick. The same rules and seed give the same run.
- With no rule on, nothing changes a number: a member's `bal` is null and it reads `ctx.rules`; an enemy's `bal` is -1.
  Every replay scenario prints "as recorded".
- To add a value: add a row to `BALANCE_PARAMS` (name, unit, who it reaches, where it is read, limits), give it a base in
  `memberBases` (players) or in `applyEnemy` / `enemyGuard` (enemies), and read it where the sim uses the number.
  `tests/balance.test.ts` checks that every player value has a base. Task PC adds mass and resistance this way.
- Rules that read the match state (for example "while below half health") are not built. They would be a new selector
  kind evaluated per tick, apart from the attribute selectors, which are fixed for a Pokémon and cached.
- The production build bundles the file (`__BALANCE__`). Only `npm run dev` reloads it (`__BALANCE_LIVE__`): it serves
  the file as `balance.txt`, and the page reads it once a second while its tab is shown. A hidden tab does not ask; it
  reads the file as soon as it is shown again.
