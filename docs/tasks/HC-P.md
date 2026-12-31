# HC-P: the split HUD becomes the game's HUD

**Type:** production implementation. The promotion brief of HC (docs/PROCESS.md "Experiments": keep). A player sees the change, so the
report carries a feel check.
**Written:** 2026-12-31, main c39d7b9.
**Assumes:** D77 (the verdict), D73, D71; D68 where D71 leaves it standing; docs/STATUS.md R44b as D77 changes its size; the `docs/DESIGN.md`
rows "HUD" and HC.

## Goal

The game opens with the split HUD, with nothing added to the address, and your own status effects are easier to read.

The owner (2026-12-31), after playing `?hud=split`: "I played the new split HUD and I love it." "I definitely want this to be the new way to
play, just have some minor comments." On the status effects: "I think the status symbols for character you are playing maybe just need to be
little bit bigger so easy to read / see".

## Scope

1. **The default.** The page draws the split HUD. `?hud=split` prints a warning and changes nothing (`src/rules/shipped.ts`, as the retired
   camera parameters do). The testing panel always has its HUD tab. `?hudlab` opens the split HUD's lab.
2. **The corner console goes:** `src/ui/hudconsole.ts`, `src/ui/hudlab.ts`, `consoleModel` and its types in `src/ui/hudmodel.ts`, the `.hc`
   rules of `src/ui/style.css`, its status chips, and the limit `consoleYellow`. `ConsoleKeys` moves to `src/ui/splitmodel.ts`. The corner card
   at the start of a run, the squad cards and the reticle stay as they are.
3. **Bigger status badges.** The badge goes from 34 to 42 px and the distance between two from 52 to 64 px (the owner, 2026-12-31). The whole row scales with it: the ring,
   the icon, the shields, the free places, the lock and the arrow already do.
4. **The name over a badge follows the badge's size.** Today it stands at a fixed height (`.sp-pill`, `top: -61px`), so a bigger badge meets it,
   also when the owner moves the panel's slider. Its distance from the badge becomes a value in `SPLIT.status`. At 34 px it gives today's
   place.
5. **The tests** of `tests/hudmodel.test.ts` and the console's part of `tests/balance.test.ts`: name each in the report as retired (the console
   itself), retargeted to the split HUD, or covered already in `tests/hudsplit.test.ts`. The reticle's test stays. The split HUD's behaviour is
   now pinned (D22): relations, never a tuned value.
6. **`tools/hudsplit.mjs`** compares the game with the approved mockup. The mockup stays as approved. The check knows the two values that D77
   changed and compares the status row by its rule, everything else as before.
7. **The docs:** docs/COMBAT_HUD.md section 0 describes the shipped HUD and its status line says so. docs/STATUS.md R44b and 7.12 get a dated
   line: your own badges have the new size, and the question of the icon's 18 px is answered for them. docs/DATA.md, README.md and
   tools/README.md lose the console and the flag. F353 closes. HC leaves the DESIGN table "Active experiments".

## Out of scope

- Any other size, colour, place or time of the HUD.
- The size of the pool, prices and refill (STM). The HUD keeps reading today's charges.
- The badges of teammates and enemies: ST draws them, and its brief asks about their size.
- A full charge or Ultimate charge row (BKT): its place is kept, nothing is drawn. The map (HM). The touch layout.

## Data (docs/DATA.md)

| Value | Home |
|---|---|
| Badge size, badge distance (changed) | `SPLIT.status` in `src/rules/hud.ts`; both have a slider |
| The name's distance from its badge (new) | the same block, with a slider in the group "status" |
| `consoleYellow` (removed) | `LOW_HEALTH_LIMITS` in the same file |

## Records to read

docs/COMBAT_HUD.md sections 0, 0.1 and 5. docs/tasks/HC.md "Record". docs/STATUS.md R42, R44b, 7.12. docs/tasks/TW3-P.md (a promotion of the
same kind). ROADMAP D77, F139, F353.

## Pass marks

- Every replay prints "as recorded": the HUD never writes the sim.
- The page with no query equals `main`'s page with `?hud=split`, pixel for pixel, apart from the status row.
- With the badge set back to 34 and the distance to 52, the status row equals `main`'s too.
- Three status effects, one of them one stack away, with a name over it; and two shields with two status effects: no part touches another part,
  the health number, the map's place or the free ground, on 16:9, 16:10, 4:3 and 21:9. The name clears the badge at every value of the slider.
- The lit part of a status ring stands out from the ground at least 4.5 to 1 on grass, dark and snow, as before.
- No name of the console is left in `src/`, `tests/` or `tools/`. `index.html` is smaller than before.

## Open questions

- Decide now: none. **The size of your own status badges is answered (the owner, 2026-12-31): "B: 42 px"**, from a sheet of the four sizes in the
  game at 1080p, with the distance grown in step:

| Badge | Distance | Icon inside | |
|---|---|---|---|
| 34 px | 52 px | 17 px | today; under the 18 px that the accessibility guideline asks for an icon (docs/STATUS.md 7.12) |
| **42 px** | 64 px | 21 px | **picked**: "little bit bigger", and the smallest of the three that passes the guideline with room to spare |
| 48 px | 73 px | 24 px | |
| 56 px | 86 px | 29 px | the row starts to weigh as much as the health bar |

  In all four the row stays clear of the health number, the ground ring and the actions at 16:9.
- Can wait: none.
- Needs play: whether a status effect is noticed while aiming. HC's three questions (critical health and an empty stamina bar while aiming; the
  main attack's icon while it is held; the price line) got no separate answer. The verdict covers the HUD as a whole. Ask again only if the
  owner reports one of them.

## Gate profile

`render`.

## Stop conditions

A replay moves. Something the console shows today has no place in the split HUD. The new size needs another part of the HUD to move.

## Order

Render lane (UI). It can run beside HB and QM7: neither changes `src/ui/`. Before STM, which gives `src/ui/splitmodel.ts` its real stamina
values.

Take the next free F- and D-numbers across `main` and the branches in flight. Set the row to its end state on the branch.

## Record (2026-12-31)

Branch `feat/hc-p-split-default`. The HUD as shipped: docs/COMBAT_HUD.md sections 0 and 0.1.

### The pass marks

| Mark | Result |
|---|---|
| Every replay as recorded | the report's gate table (`checksum.ts all`) |
| The page with no query equals `main`'s with `?hud=split`, apart from the status row | 0 pixels differ outside the row, at 1920 × 1080 and 1440 × 1080, with the real readings and in the lab's five scenes. In the first shot after the red glow of a hit, up to 8452 pixels differ by 1 of 255 while it fades; `main` against `main` shows the same, and 0.7 s later none differ |
| With a badge of 34 and a distance of 52 the status row equals `main`'s | 16:9: 0 pixels differ in the five states of the lab. 4:3: the name over a badge stands 1 px higher (below); no other part moves (a few hundred edge pixels of the row differ by at most 10 of 255) |
| No part of a full status row touches another part, the number, the map's place or the free ground; the name clears the badge at every size | the least room on the four shapes is 5.2 px; 5.5 px at every size from 20 to 60 (`tools/hudsplit.mjs`, section `status`) |
| The lit part of a status ring at least 4.5 to 1 | grass 12.3, dark 15.4, snow 10.7 |
| No name of the console is left; `index.html` is smaller | one mention of a deleted test file, in the header of `tests/reticle.test.ts`; 2,091,639 to 2,074,664 bytes |

### Where it departs from the brief

- **On a narrow screen (4:3) with a badge of 34 px, the name stands 1 px higher than before.** The text grows there, to stay 18 px on the screen. Before,
  the name grew down, toward the badge; in a window that is nearly square it covered it. Now its lower edge keeps the distance and it grows up.
- **`ConsoleKeys` is called `HudKeys` in `src/ui/splitmodel.ts`.** The brief moves it by its old name, and its pass mark wants no name of the console
  left.

### The tests of the console

| Test | Now |
|---|---|
| **hudmodel.test.ts**, the kit | covered by "a fresh run" in `tests/hudsplit.test.ts`, which now checks the shape and the colour too. Retired: no place for a Signature |
| a move on cooldown | retargeted: "a move keeps its place, name, drawing and key in every state"; the seconds were covered. Retired: a fast cooldown reads 1 (the split HUD shows no seconds under 1.5 s) |
| "unavailable" is its own state | retargeted: "locked: Ability 1 and 2 while carrying ..." |
| Reflex is one meter | retargeted: "stamina is one pool that Dash and Guard share". A Guard in use was covered |
| health, and "low" from one line | covered: "health turns critical at the one low-health line" |
| Evolve | retargeted, with the same name |
| the lab's forced readings | covered: "the lab forces what is shown and never writes the game". Retired: the Reflex key's steps |
| the lab's keys are free | covered: "the lab's keys cycle back ... and take no key". Retired: the console's lab has two keys |
| the reticle | unchanged, in `tests/reticle.test.ts`. Its comment no longer names the console |
| **balance.test.ts**, a member under rules | retargeted: it reads the key label from the split HUD |
| **hudsplit.test.ts**, health turns critical | the comparison with the console is now one with the numbers shown and the limit |

New: the name over a badge against every size of the slider, the parts of the status row at the shipped size, and the retired address switch
(`tests/shipped.test.ts`).

### Decided without asking (D10)

| Choice | Alternatives | Why |
|---|---|---|
| The name's distance (5.5 px) counts from the most room a badge takes while it stands: one stack away, breathing | from the badge's edge | a fixed distance from the edge is too short at 60 px, where that badge grows by 15 px. At 34 px it gives the old place |
| The map's kept place counts with the name's real height | the fixed 68 px of before | the name's distance is a slider now. At 34 px it is the old place (1 px higher at 4:3) |
| The two values that differ from the mockup stand in the check, not in the mockup | a changed mockup | the mockup stays as the owner approved it |
| The lab can move a slider of the panel (`tune`), for the check | clicks on the panel | the check walks 41 badge sizes in seconds |

For a fifth of a second, while a stack arrives and makes it "one away", a badge is larger still. At the shipped 42 px its dark band then meets the
name by about 0.3 px for one frame; a bigger badge on the panel meets it by a little more. At 34 px it stayed 0.8 px clear (measured by the reviewer).

### Needs play

Whether you notice a status effect while you aim.
