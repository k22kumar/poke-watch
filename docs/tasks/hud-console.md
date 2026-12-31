# HUD: the right console, as a switchable layout (task HU)

Branch `feat/hud-console`, off `feat/cam-lab`. Started 2026-11-28. **Kept by the owner on 2026-11-28: the console is
the 3D game's HUD** ("The owner's verdict", below). The tile game keeps the HUD as it was until it is deleted (X1b).
The proposal, the four layouts compared and the mockups this was built from are `docs/tasks/hud-redesign.md` and
`docs/tasks/hud-redesign/` (`console.html`, `mockups.html`).

## What the owner asked (2026-11-28)

"Build the right console as a switchable HUD layout. Start with the low-health cue in the corner and use the reticle
for aim and blocked-shot feedback. Let me force low health and one or zero Reflex charges so I can see whether I
notice them while tracking an enemy in a busy fight. Check the layout at 1080p and at a smaller viewport."

*2026-12-30 (D68): the owner said what to change. The design is docs/COMBAT_HUD.md; task HC built it behind `?hud=split` (docs/COMBAT_HUD.md 0.1). Until the owner
keeps it, this console stays the game's HUD.*

*2026-12-31 (D77): the owner kept the new HUD. Task HC-P made it the game's HUD and deleted this console, its lab and its tests. This file is a closed
record.*

## The owner's verdict (2026-11-28)

"I think I want to come back to this another time after I get main mechanics right. Keep for now but not happy with
it and will change later."

So: the console layout stays in the code as it is, behind `?hud=console`, with today's HUD the default. It is **not
accepted** and nothing more is built on it. The HUD is to be taken up again once the main mechanics are settled;
what the kit, the resources and the inputs turn out to be will change what the HUD has to show. What the owner
disliked was not said; ask before assuming it. The proposal's material (four layouts, the measurements of today's
HUD, the evidence) is on `docs/hud-redesign` and is still the starting point.

### Then: kept on, for now (2026-11-28)

"I want camera T but can we keep the updated HUD for now and I change it later?" So the console is now the HUD the
3D game starts in. It is still **not accepted**: the owner will change it after the main mechanics.

| Address | HUD |
|---|---|
| `?render=three` | the console |
| `?render=three&hud=classic` | the HUD as it was |
| no `render=three` (the tile game) | the HUD as it was; `?hud=console` gives the console |

The HUD lab stays behind `?hudlab`; its `Y` key still flips between the two in a fight.

### Then: kept (2026-11-28)

"We will keep the new HUD UI/UX, can clean up / update as needed based on this." So the console is the 3D game's HUD,
no longer a trial. The addresses in the table above stand. What the owner said earlier the same day is on record
above ("not happy with it and will change later"): changes to it from here on are ordinary changes to the game's
HUD, and the first step of any is to ask what the owner wants different.

Clean-up done with this: none in the HUD's code. The old HUD stays because the tile game draws it; it, the `?hud=`
parameter and the HUD lab's `Y` key go when the tile game is deleted (ROADMAP F139). The HUD lab's forced states
(`I`, `O`) stay as a way to check any later change.

## What was built

| Thing | Where | How to reach it |
|---|---|---|
| The console layout | `src/ui/hudconsole.ts`, `src/ui/hudmodel.ts`, the `.hc` rules in `src/ui/style.css` | `?hud=console` in the address, or key `Y` with the HUD lab |
| The HUD lab: three keys and a line of text | `src/ui/hudlab.ts` | `?hudlab` in the address |
| The reticle's shapes per layout | `src/ui/reticle.ts` | follows the layout |

**The console.** One block inset from the bottom-right corner, drawn from the mockup:

- **Reflex:** a labelled block, "1 of 2", one large pip per charge, one bracket tying "Shift Dash or E Guard" to all
  the pips. A spent charge refills inside its pip. With none left the block's edge is dashed.
- **Health:** a large number with its maximum, an eight-segment bar (green, yellow under half, red in the low band).
  **The low-health cue is in this corner**, as asked: at 20 % or under the block gains a red edge and glow, the number
  a light tag, a "!" beside it, the bar a double edge; and the block pulses twice when health crosses the line.
- **The kit:** one tile per move the Pokémon has (two in the Hold, three on the range; the row grows and shrinks
  with the kit). Each tile keeps its move's glyph and name in every state. Ready: a light face, a thick edge, a corner
  notch. Recovering: a dark face whose edge sweeps round, the seconds beside the glyph. Unavailable (in a Breakthrough,
  knocked out, or Ability 1 and 2 while carrying): a dashed edge, a bar struck across, a hollow key.
- **Evolve:** a prompt above the block, only where the mode lets the player trigger it and the Pokémon can evolve
  now; its ring fills while the key is held.
- **Status chips** sit in the health block. **The corner card** (portrait, name, type) shows for four seconds at the
  start of a run and after a change of Pokémon, then leaves the corner. The move strip and the always-on control
  hints are hidden. The objective box, the squad, banners and everything drawn on the world are as they were.
- **Sizes** are in one unit, 1 % of the view's height, so the block scales with the window. Under 600 px of height the
  unit stops shrinking, so the smallest text stays 10.5 px.

**The reticle.** Today's layout keeps today's four ticks. The console layout draws a ring and a dot, 4.6 % of the
view's height (50 px at 1080p). When cover stands between the muzzle and what the crosshair is on, the ring opens into
four corners and a bar crosses it (and turns red): a change of shape, not only of colour. Past the shot's reach it
dims, as today.

**The HUD lab** (`?hudlab`). A short line on the left says what is on.

| Key | Does |
|---|---|
| `Y` | flips the layout in place: today's HUD, the console |
| `I` | forces low health: the console reads 15 % of the maximum |
| `O` | forces Reflex: one charge short of full, then none, then the real reading again |

What is forced is what the HUD shows. The game is not changed: health, Reflex, the fight and its replay are the real
ones (`tests/hudmodel.test.ts` holds this).

## Checked

**In the running game** (the range, Charmander, camera T, a private build):

| | 1920 × 1080 | 1280 × 720 | 844 × 390 |
|---|---|---|---|
| The block (with the Evolve prompt) | 443 × 320 px, 23 % × 30 % of the screen | 304 × 213 px | 259 × 177 px, 31 % × 46 % |
| Inside the screen | yes, 32 px from the corner | yes, 22 px | yes, 18 px |
| Of the Pokémon's sprite box covered | 0 % | 0 % | 0 % |
| Smallest text | 18.9 px | 12.6 px | 10.5 px |
| Screen its pieces cover | 3.8 % | 3.9 % | 7.7 % |

- Microsoft's accessibility guideline asks for 18 px at 1080p on PC: met. At 720p the same share of the screen is
  12.6 px. In the very small window the block is large because its text is not allowed under 10.5 px.
- Forced low health reads "31/208" while the real health is 205; forced Reflex reads "1 of 2", then "0 of 2", while
  the real charge is 2.
- Using Ability 1 turns its tile to "recovering" with the seconds; the others stay ready.
- A status (paralysis) puts its chip in the health block at the block's text size; back in today's layout it returns
  to the top-left at its old size.
- `Y` flips the layout both ways; the strip, the hints and the card come and go; nothing errors.
- The corner card is gone 4.7 s into the run.
- In a Hold fight on the pad (five raiders, low health and one Reflex charge forced): two tiles, no Evolve prompt, the
  objective box up.
- The reticle, in the live game: a 50 px ring at the screen's centre; `Y` gives today's 28 px ticks; at the Rock cover
  start, turning the view past the rock's edge opens the ring ("blocked"), and turning back closes it.
- With no parameter in the address: today's HUD, pixel for pixel where measured before (the card 312 × 78 at 12, 12;
  the strip 1264 × 46 at 8, 662; the hints 250 × 63 at 14, 589), no lab, and the lab's keys do nothing.

Frames: `docs/tasks/hud-console/` (`range-1080-low-reflex1.jpg`, `hold-1080-low-reflex1.jpg`, `small-844x390.jpg`,
`reticle-blocked.png`, `reticle-clear.png`).

**Without a browser** (`tests/hudmodel.test.ts`): the kit is one tile per move, in order, with its name, glyph and
key; a cooldown is "recovering" with whole seconds and the share recovered; "unavailable" is its own state and wins
over "recovering"; Reflex is one meter filled in order; "low" has one line; Evolve is offered only when it can
happen; forced readings never write the game; the lab's keys are free of the game's and the camera lab's; the reticle's
shapes (today's unchanged, the console's blocked shape distinct without colour).

## Not built

- **Detail levels** (Full, Standard, Minimal). This is Standard only.
- **A Signature tile.** No kit has a Signature yet, so nothing is drawn; the model has the place (`signature`).
- **A low-health cue at the reticle.** The owner chose the corner to start with.
- **A settings entry, a HUD scale setting, the touch layout.** The layout is reached by the address or the lab key.
- **The dev readouts on their own layer.** The camera lab's and the HUD lab's lines are separate elements, as before.

## Decided without asking (D10: behind a switch that defaults off, covered by tests and the checks above)

- "Low" is 20 % of maximum health: the line where today's bar turns red.
- The low-health cue pulses twice when the line is crossed and then holds still; so does Reflex when a charge is spent.
  A player who has asked the system for less motion gets no pulse.
- The tiles show the game's own move glyphs, black on a light face when ready.
- The kit's keys read LMB, RMB and the bound key for the third, as the mouse is how they are pressed.
- Keys `Y`, `I`, `O` for the lab: none is a game key or a camera-lab key (a test holds it).
- Forcing is display only. Alternative: writing health and Reflex into the game; refused, since it would change the
  fight being judged and its replay.
- The crosshair's markup moved from `src/main.ts` into `src/ui/reticle.ts` unchanged, so both sets can be tested.
- The corner card is kept as a four-second introduction in the console layout.
- The branch is off `feat/cam-lab`, not `main`: the owner tests it with camera T, which is only there.

## Found, not fixed

- Capture mode never draws the crosshair (the frame loop returns before it), so stills made with `?capture=1` have
  none. The crosshair was checked in the live game instead.
- In the Hold capture the player's sprite is missing on some frames while it takes hits (the hurt flicker).
- At 844 × 390 the map plaque and the corner card take a third of the top of the screen. They are today's elements at
  fixed pixel sizes (the proposal's first finding).
- The camera lab's readout (top centre) and the objective box overlap when both are up.

## How to try it

See the owner's steps in the hand-over. In short: open the range with
`?render=three&go=1&mode=range&species=charmander&cam=chase&hudlab=1`, press `Y` to compare with
today's HUD, `I` and `O` to force the states, `H` twice for the Rock cover start.
