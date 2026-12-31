# HC: the combat HUD at the bottom centre

**STALE, on hold (2026-12-31, D71).** The owner chose the V2 Split. This brief is rewritten from the approved V2.1 mockup
(docs/tasks/combat-hud/V2.1.md). Do not start it.

**Type:** gameplay experiment. Display and camera picture only: no rule of the sim changes.
**Written:** 2026-12-30, main 2ce722d.
**Assumes:** D68, D65, D59, D60 (docs/STATUS.md R19, R20, R26, R39 to R44b, as changed by D68); TW3-P is merged and preset 9 is the
game's camera; the `docs/DESIGN.md` rows "HUD" and "Camera".

*2026-12-30: the look is picked (docs/COMBAT_HUD.md section 10). Do not start before the owner answers the study of the whole HUD
(docs/research/hud-study.md) and its new look and split (docs/research/hud-look.md, 2026-12-31): this brief is then revised. HC
also keeps the places for the map, the team, the objective and the knock-outs free, and draws nothing for them (ROADMAP row HM).*

## Goal

One HUD for the fight: health and stamina at the bottom centre, status effects above them, moves in the corner, and a Pokémon whose
feet and ground ring stay in view.

The experience, in the owner's words (2026-12-30): "aesthetically pleasing, cohesive, and functional for competitive gameplay
without compromising immersion"; "visually quiet during normal gameplay while communicating important resource changes effectively
through peripheral vision".

## Scope

The design, its numbers and its evidence: docs/COMBAT_HUD.md. Every size, time, mark and switch below is a value on the testing
panel, except where an existing rule already holds it.

1. **The layout** of COMBAT_HUD section 2, in shares of the screen's height. The charge row is a place in the layout data and draws
   nothing.
2. **The bars** of section 4. The stamina bar reads today's charge pool (`P.reflex`, already a smooth number) times 4, so three
   charges read as 12. The marks come from the price of a dash and the size of the pool in the rules in force. With the rule file's
   three dashes there are two marks; with the shipped two there is one.
3. **The signals** of section 5, with the reduced-motion setting respected.
4. **The status row** of section 6, in the look of docs/STATUS.md R44b. Today's real effects (paralysis, boost, the coat, the pinch
   ability, the weather) show there as badges, with a draining ring where the sim holds a time. The meters do not exist yet (task ST),
   so building, one away, triggering and running come from the HUD lab's forced states.
5. **The move cards** of section 7.
6. **The picture** of section 3: the raise, the feet rule and a ground ring that follows the body's footprint
   (`src/rules/sizing.ts`). The crosshair, its states and everything drawn at the middle of the screen move with the raise.
7. **The HUD lab** (`?hudlab`): add keys that force low stamina, up to three status effects in each state, the shields, and a move on
   cooldown.
8. A script that measures the picture for every hero in standing, running, backing off, dashing, jumping and attacking: how often the
   feet and the ring are behind the bars. It prints one table.
9. docs/COMBAT_HUD.md: what was built and what was measured.

## Out of scope

- Prices, refills, the size of the pool, and which Pokémon can dash or block (STM).
- Status meters in the sim, teammates' and enemies' plates, the crosshair gauge (ST; F347).
- The full charge and Break (BKT). Moving the move cards. Sounds. The touch layout.

## Records to read

docs/COMBAT_HUD.md. docs/tasks/hud-console.md. docs/STATUS.md 7.9. docs/CAMERA.md "The game's camera". docs/RENDER3D.md
"Signals (I2c)". docs/BALANCE_RULES.md. ROADMAP F345, F346, F347.

## Hypothesis, variants, flag

- **Hypothesis** (the owner): "The bars should make it easy to judge how much stamina remains and whether another Dash or Guard action
  is available."
- **Flag:** `?hud=centre`, off by default. Off, the page draws the corner console exactly as now.
- **Variants on the panel:** the raise (0 to 7 %, start 5 %); the feet rule (on, off); marks (on, off; health in quarters or eighths);
  the status row's start (the bar's edge, the number's edge); the card face (quiet, today's); the signals' strength (full, half, off).

**What to look for:**
1. Do you know your health and stamina in a fight without looking down?
2. Do you see your Pokémon's feet and ring, and does the raised crosshair feel natural?
3. Do the signals reach you when they matter, and do they stay out of the way the rest of the time?

## Pass marks, fixed before any tuning

- Flag off: the frames are identical to `main`, and every replay prints "as recorded".
- Flag on: every replay prints "as recorded" too, and a shot goes to the same point as with the flag off for the same look.
- The feet are behind the bars in at most 1 % of the frames of standing, running, backing off and attacking, for the 58 heroes
  together, and in at most 5 % for any one of them, with a level view at 16:9. A test pins the feet rule.
- No text is under 18 px at 1080p. The marks stand at the price in force, for prices that divide the bar and prices that do not.
- Every state is told apart in grayscale. No signal flashes more than three times in a second.
- The graphics gate stays inside its budget.

These are checks for the owner's choice, not gates: the same table at 4:3, 21:9 and a small window; frames of critical health, too
little stamina, three status effects at once and moves on cooldown, taken from a played fight and not from a still.

## Open questions

- Decide now: none.
- Can wait: whether the raise stays when the player picks another field of view (the panel shows both).
- Needs play: the three questions above; three health marks or eight; the moves in the corner.

## Gate profile

`render` (it holds the base gates, and with them the replays).

## Stop conditions

A replay moves. The raise changes where a shot goes. A rule of preset 9 must change with the flag off. The feet rule needs a value
for one species.

## Order

After TW3-P is merged and the owner has checked the camera. Not beside TW4: both change the crosshair (`src/ui/reticle.ts`). STM comes
after the owner's verdict on this task.

Take the next free F- and D-numbers across `main` and the branches in flight. Set the row to its end state on the branch.
