# HC: the combat HUD, the V2.1 split

**Type:** gameplay experiment. Display only: no rule of the sim changes, and neither the camera nor the crosshair moves.
**Written:** 2026-12-31, main 024f9ab. It replaces the brief of 2026-12-30 (both bars at the bottom centre).
**Assumes:** D73, D71, D68 where D71 leaves it standing; docs/STATUS.md R19, R20, R26, R39 to R44b; the `docs/DESIGN.md` row "HUD"; TW4 is
merged.

## Goal

Build the HUD the owner approved: [the V2.1 mockup](combat-hud/v2.1.html). Health and status effects stand left of the Pokémon, the actions
with stamina under them on the right, and the ground between them stays free.

In the owner's words (2026-12-31): "I want the finished HUD to look extremely close to these references. Avoid simplifying away the visual
details that give it character and polish." And (2026-12-30): "visually quiet during normal gameplay while communicating important resource
changes effectively through peripheral vision".

## Scope

The page opens on the approved version. It is the reference for every size, colour, place and state; docs/COMBAT_HUD.md section 0 lists them.
Every size, time and switch is data and a value on the testing panel, except where an existing rule already holds it.

1. **The layout** of COMBAT_HUD section 0, in shares of the screen's height. The map's place (180 px, bottom left) is kept free as layout data
   and draws nothing.
2. **Health:** the number, the maximum and the bar, with the lost part and the critical state.
3. **The status row,** centred above the health bar, in the look of R44b with the dark band behind each ring. Today's real effects (paralysis,
   boost, the coat, the pinch ability, the weather) show there as badges, with a draining ring where the sim holds a time. The meters do not
   exist yet (ST), so building, one away, triggering and running come from the HUD lab.
4. **The actions:** Dash, Guard and the moves, with key caps, names and the five states: ready, cooling down, cannot pay, locked, in use. Time
   shows on the tile. "Cannot pay" shows on the key cap and the price line. The two show together. A knocked-out Pokémon's actions are locked,
   on the range too (F353).
5. **Stamina,** as wide as the actions. It reads today's charge pool (`P.reflex`) times 4, so three charges read as 12. The marks come from the
   price of a dash and the size of the pool in the rules in force.
6. **The price line** under each action, on the small scale: a Dash is as wide as its tile, and every other price is measured against it. It
   takes any price for any action. A price of 0 draws nothing. For a Pokémon that cannot dash, the price to start a Guard is the measure.
   Today only Dash and Guard have a price; the HUD lab forces prices for the moves.
7. **The letters:** Source Sans 3, shipped with the game, for this HUD only. The page's file is made for the web page; put the font and its
   licence text beside the one in `content/fonts/`. It adds about 40 KB to `index.html`.
8. **Long names and narrow screens:** the two rules of COMBAT_HUD section 0. A test covers the names of all 58 kits and the four screen shapes.
9. **The signals** of COMBAT_HUD section 5, with the reduced-motion setting respected.
10. **The Evolve prompt** above the moves, as in the mockup.
11. **The icons.** The mockup draws 11 moves. The 58 kits use 74. A move without its own drawing uses its shape glyph
    (`src/ui/pixicons.ts`) in the same tile. New drawings are not part of this task.
12. **The HUD lab** (`?hudlab`): keys that force low stamina, prices for the moves, up to three status effects in each state, the shields, a
    cooldown and a lock.
13. **A script that measures the free space:** for every hero in standing, running, backing off, dashing, jumping and attacking, how often the
    body or the ground ring is behind either group. It prints one table.
14. docs/COMBAT_HUD.md: what was built and what was measured.

## Out of scope

- Prices, refills and the size of the pool (STM). Which attacks cost stamina is not decided (docs/COMBAT_RESOURCES.md): the owner's pick
  "every attack" is the mockup's test setting.
- Status meters in the sim; teammates' and enemies' plates; the crosshair gauge (ST; F347). "Exhausted" over an enemy is approved, but no enemy
  has stamina yet: it comes with the first enemy that has.
- The full charge row and the short messages under the aim: off in the owner's picks. The mockup keeps both behind switches.
- The raised picture, the feet rule and the ring's size. They served bars under the Pokémon, and nothing stands there now. F345 and F346 stay
  open on their own.
- The map (HM). The crosshair (TW4, TW7). Break (BKT). Sounds. The touch layout.

## Records to read

docs/COMBAT_HUD.md sections 0, 4, 5. docs/tasks/combat-hud/V2.1.md "Result". docs/tasks/hud-console.md. docs/STATUS.md 7.9.
docs/research/hud-look.md section 2. docs/BALANCE_RULES.md. ROADMAP D71, D73, F347, F353. The mockup's file has very long lines (pictures and
fonts): never read it whole.

## Hypothesis, variants, flag

- **Hypothesis:** with health on the left and the actions with stamina on the right, a player knows in a fight whether they are safe and what
  they can do, and always sees their Pokémon and the ground round it.
- **Flag:** `?hud=split`, off by default. Off, the page draws the corner console exactly as now.
- **Variants on the panel:** each of these on or off: the dimming of a cooldown under 1.5 s, the price lines, the move names, the marks. The
  signals' strength (full, half, off).

**What to look for:**
1. Do you notice critical health and an empty stamina bar while you aim? The split puts health about 4° farther from the aim than one strip
   (17.6° against 13.5°), and the messages that would make up for it are off.
2. Does the main attack's icon flicker while you hold it? 42 of the 58 main attacks come back in under 1.5 s.
3. Does the price line help you choose between a move and keeping a dash? (With forced prices; the real test is STM.)

## Pass marks, fixed before any tuning

- Flag off: the frames are identical to `main`. Flag off and on: every replay prints "as recorded".
- The owner compares the game and the mockup side by side in the five scenes, from the HUD lab's forced states. Every element of the mockup is
  there, at its place and size within 2 px at 1080p.
- The lit part of a status ring stands out from the ground at least 4.5 to 1 on grass, dark and snow (the mockup: 7.0 or more).
- Ready, cooling down, cannot pay, cooling down and cannot pay, and locked are told apart in grayscale.
- No names touch, for the 58 kits at 16:9, 16:10, 4:3 and 21:9. No text is under 18 px at 1080p. Nothing leaves the screen.
- The price lines stand at the prices in force, for prices that divide the bar and prices that do not. No signal flashes more than three times
  in a second.
- The graphics gate stays inside its budget, and `index.html` under its limit.

These are checks for the owner's choice, not gates: the table of item 13; the contrast of the maximum health on snow (3.5 to 1 in V2 and
V2.1, the standard is 4.5; a darker shadow behind it is the first thing to try); frames from a played fight.

## Open questions

- Decide now: none.
- Can wait: the messages under the aim, if the first question above fails; the charge row, until the game has a full charge.
- Needs play: the three questions above.

## Gate profile

`render` (it holds the base gates, and with them the replays).

## Stop conditions

A replay moves. A frame with the flag off changes. The look needs a departure from the mockup that a player would see. A rule needs a value for
one species or one move.

## Order

After TW4 is merged: both change `src/ui/reticle.ts` or `src/ui/tuning.ts`. STM comes after the owner's verdict on this task.

Take the next free F- and D-numbers across `main` and the branches in flight. Set the row to its end state on the branch.

## Record (2026-12-31)

Branch `feat/hc-split-hud`. What was built, how to see it and every measurement: docs/COMBAT_HUD.md section 0.1.

### The pass marks

| Mark | Result |
|---|---|
| Flag off: the frames are identical to `main` | `tools/framecheck.mjs` against a build of 733cdd4: 10 of 10 frames pixel-identical (title, backdrop, spawn, shot, crowd; both backends) |
| Every replay as recorded | `scripts/checksum.ts all`: all as recorded. The HUD never writes the sim, so the flag cannot reach a replay |
| Every element of the mockup at its place and size within 2 px | 218 elements in five scenes: the name over a badge 1.0 px at most, everything else under 0.05 px |
| Status ring at least 4.5 to 1 on grass, dark, snow | 12.3, 15.3, 10.7 at least |
| The states told apart in grey | yes; the two most alike (ready, in use) differ in 4.9 % of the tile's pixels |
| No names touch, text 18 px, nothing leaves the screen | 58 kits × 4 shapes in `tests/hudsplit.test.ts`; Charmander, Corviknight and Tauros in the browser |
| Price lines at the prices in force | tests with prices that divide the bar and prices that do not, and with a Pokémon that cannot dash |
| No signal flashes more than three times a second | 2 at most; the panel's sliders cannot pass 3 |
| The graphics gate and the size of `index.html` | the report's gate table; `index.html` 2042 KB of 3 MB (`main` 1961 KB) |

### Where it departs from the brief

- **Stamina reads 0 to 8, not 12.** The brief says "three charges read as 12". The shipped rule has two (`rules.combat.reflexCharges`), and HC changes
  no rule. The lab's scenes show the bar of 12.
- **The font adds about 40 KB to `index.html`, the whole HUD 81 KB.**
- **A status effect one stack away stands at 115 %** (COMBAT_HUD section 5). A still of the mockup shows it at 100 %. Its place is the mockup's.

### Decided without asking (D10)

| Choice | Alternatives | Why |
|---|---|---|
| The HUD is laid out at a view 1080 px high and scaled as a whole | each size as a share of the height | the mockup's numbers stand in the data as they are |
| Under a window 600 px high it does not shrink further | no limit | the text would be under 10 px |
| Paralysis is of minor rank and has no lock mark | major, as STATUS's Stun | today it halves the speed and locks nothing |
| An effect's ring is whole at its last top-up | the rules' longest time | the sim holds only the time left, and the lengths differ by move |
| Two effects at once: the more urgent says its name | the last one | one name at a time; the row is sorted by rank |
| Dash and Guard are locked for the 0.35 s after a Guard that met nothing | ready | the sim refuses both |
| The arrow at the next effect shows only in the lab | worked out by the HUD | docs/STATUS.md: the sim alone decides; it comes with ST |
| The type dot is 40 % toward white | the plain type colour | the mockup's dots are lighter than the game's type colours; the dark ones vanish on the tile |
| Health turns critical by the numbers shown | by the unrounded health | the same moment as the corner console, and the number agrees with the colour |
| The Evolve plate fills while the key is held | as the mockup, no progress | the console shows the progress today |
| "Darker shadow behind maximum health" is on the panel, off | on | on snow it takes the maximum from 3.7 to 7.6 to 1; the approved picture has it off |

### Data (docs/DATA.md, D72)

`src/rules/hud.ts` holds the four low-health limits, each with its value of before (A14), `SPLIT`, `STATUS_ROWS` and the panel's rows. In code: the
drawings, the projections of the tools, the tolerance of a price comparison, and the paddings and shadows of the `.sp` styles.

### Found

- F346: the ground ring is wider than the free ground for 11 small heroes. Not fixed here (out of scope).
- F353: fixed in the split HUD only.
- After a window resize or a change on the panel, a running status effect says its name again for 2 s (read in the code by the reviewer, not run). Not
  fixed: only the name shows again, and only then.

### Needs play

The three questions of "What to look for" above.
