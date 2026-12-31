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
