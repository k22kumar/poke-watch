# HUD redesign: proposal (task HU)

Branch `docs/hud-redesign`, off `main`. Started 2026-11-28. **A proposal for the owner's review. Nothing in the game is
changed by it.**

The owner asked for a redesign of the gameplay HUD as an adaptable system, not a fixed arrangement: the game's
mechanics, kits and inputs are not final. This file is the proposal: what is wrong today (measured), what the evidence
says, what information goes where, a module system, four layout concepts compared on real captures, one to try first,
and how to test it.

**Look at it first.** The mockups are wireframes over real captures of the game with its HUD hidden:

- `docs/tasks/hud-redesign/mockups.html`: the interactive page. Choose a layout, a scene (seven Pokémon and camera
  combinations, three window shapes), a detail level and a kit size; the overlap numbers update.
- `docs/tasks/hud-redesign/img/sheet-concepts.jpg`: today's HUD and the four concepts side by side.
- `docs/tasks/hud-redesign/img/sheet-recommended.jpg`: the recommended layout on small, wide, tall and giant Pokémon.
- `docs/tasks/hud-redesign/img/sheet-conflicts.jpg`: where the other layouts collide with the Pokémon.
- `docs/tasks/hud-redesign/console.html`: round 2, layout 2 refined after the owner's notes (see "Round 2" below).

How sure each statement is, marked through the file:

| Mark | Meaning |
|---|---|
| **[measured]** | Measured in this game for this proposal, or read in the primary source |
| **[reported]** | From a study's abstract or a secondary source; the full text was not read here |
| **[textbook]** | Established human-factors knowledge, not re-checked here |
| **[recommend]** | A design recommendation that follows from the above |
| **[assume]** | An assumption about this game's future |
| **[test]** | A hypothesis; only play can settle it |

## Where this stands (2026-11-28)

The owner chose layout 2 and refined it (Round 2, below). It was then built as a switchable layout on the branch
`feat/hud-console` (record: `docs/tasks/hud-console.md` there), with today's HUD still the default. The owner played
it: "Keep for now but not happy with it and will change later", after the main mechanics are right. **The HUD work is
parked.** This proposal is the starting point when it is taken up again; what the owner disliked was not said.

Later the same day: "I want camera T but can we keep the updated HUD for now and I change it later?" On
`feat/hud-console` the console is now the HUD the 3D game starts in (`?hud=classic` gives the HUD as it was; the tile
game keeps the HUD as it was).

Then: "We will keep the new HUD UI/UX." **The built layout is the 3D game's HUD** (record:
`docs/tasks/hud-console.md`). This proposal stays as the measurements and the alternatives it was chosen from.

## Summary

1. Today's HUD covers 10.6 % of the screen, keeps health 21° from where the player looks, does not scale with the
   window (10 to 12 px letters at any resolution) and runs a full-width strip under the Pokémon, which the closer
   cameras now put the Pokémon's feet on. **[measured]**
2. This game has one property the reference games do not: the player's Pokémon always stands left of the crosshair and
   can be very large. The bottom-left of the screen belongs to the Pokémon. A HUD copied from Overwatch or Garden
   Warfare puts health exactly there. **[measured]**
3. Proposed: a HUD made of a few reusable pieces placed in named regions by a small layout table, sized in shares of
   the screen's height, with three detail levels. Adding, moving or removing a piece is a line in that table.
   **[recommend]**
4. Four layouts were drawn. The one to try first is **Right console**: health, Reflex charges and abilities in one
   group along the bottom edge, from the screen's centre line to the right. It covers 2.4 % of the screen, never
   touches the Pokémon in any of nine scenes, and brings health from 21° to 13° from the eyes. **[measured]** Whether
   it plays better is a **[test]**.
5. Build order, if approved: the piece system and layout 2 behind a switch, with today's HUD untouched; a small HUD lab
   (keys to flip layouts and nudge sizes, as the camera lab does); the owner plays; then decide.

## 1. Today's interface, evaluated

The reference is the current build (`feat/cam-lab`, the 3D range), captured at five window sizes
(`docs/tasks/hud-redesign/current/`). No screenshot arrived with the request.

### What is on screen now

| Element | Where | Size in a 720p window | In a 1080p window | When |
|---|---|---|---|---|
| Identity card: portrait, name, type, HP bar, HP numbers | top-left corner | 312 × 78 px (24 % × 11 %) | the same pixels (16 % × 7 %) | always |
| HP bar inside it | 9 % across, 9 % down | 143 × 10 px | 143 × 10 px (7 % × 0.9 %) | always |
| Status chips (paralysis, ability, boost, weather, coat) | under the card | small text | same | when active |
| Squad cards and Tag cooldown | under the chips, 220 px wide | | | with two or more Pokémon |
| Objective box | top centre | up to 320 px wide | | Hold mode |
| Move strip: Primary, Ability 1, Ability 2, Ultimate, Reflex | bottom edge, full width | 1264 × 46 px (99 % × 6.4 %) | 1904 × 46 px (99 % × 4.3 %) | always |
| Control hints | bottom-left, over the strip | 250 × 63 px | same | always |
| Map name plaque | top-right | 294 × 35 px | same | 3.4 s at the start |
| Banner | upper centre | | | on events |
| Crosshair; blocked and out-of-reach states | centre | | | always |
| On the world: damage numbers, objective pointer, edge chevrons for off-screen hostiles, a ring that points to your Pokémon when it leaves the view | | | | as needed |
| Hurt flash | whole screen edge | | | on a hit |

### Problems that can be observed now **[measured]**

1. **Health is as far from the eyes as it can be.** The HP bar's centre is 36 % of the width and 40 % of the height
   from the crosshair: about 21° on a 24-inch monitor at 60 cm, 27° in an ultrawide window. Players of a shooter keep
   their eyes in the middle quarter of the screen 82 to 88 % of the time (section 2). The bar is 10 px tall.
2. **Nothing scales.** Every box and letter is a fixed pixel size. Letters are 10 px (key labels), 11 px (hints) and
   12 px (move names, HP numbers) in every window. Microsoft's accessibility guideline asks for at least 18 px at
   1080p on PC, resizable to 200 %. In a small window (844 × 390) the card alone is 37 % of the width and 20 % of the
   height.
3. **The strip takes the whole bottom edge and collides with the Pokémon.** It covers 6.3 % of the screen. With the
   hints box over it, it covers 17 % of Charmander's sprite box in camera G, 16 % of Eternatus's and 5 % of Hariyama's
   in camera T, and 8 % of Charmander's in a 4:3 window. The camera review measured the same from the other side (ROADMAP F135 on
   `feat/cam-lab`: 0 to 23 % of the Pokémon behind the buttons).
4. **The slots waste their width.** Each slot is a fifth of the screen wide (258 px at 720p, 514 px in an ultrawide
   window). Its name is cut off anyway ("Dragon Br…"), and its key label sits at the far end from its name: up to
   460 px apart.
5. **An empty Ultimate box is always shown.** The game has no Ultimate. The box takes 16 to 18 % of the strip.
6. **A cooldown has one weak signal.** A dark fill sinks down the slot. There is no number, no ready flash, and the
   slot's colour is the move's type, which says nothing about its state.
7. **The same information is shown twice.** Key bindings are on every slot and again in the hints box, which is always
   on screen and lies where the Pokémon stands in the closest cameras.
8. **The corner card spends its space on what does not change.** Portrait, name and type are fixed for the whole run
   and take most of the card. The one value that changes, health, gets a 143 × 10 px bar and 12 px numbers.
9. **The total:** 10.6 % of the screen is covered in a 720p window, all of it persistent.

### What may be wrong, to be settled by play **[test]**

- Players may fire abilities that are still cooling, or sit on ready ones, because readiness is hard to read.
- Players may not notice low health until the hurt flash, because the bar is out of sight.
- The crosshair may be too faint against bright ground (it is hard to find in the captures).
- Reflex charges (two, shared by Dash and Guard) may be forgotten, since they are the last slot at the far right.
- The identity card may still be wanted at the start of a run (which Pokémon, which type).

### What may be missing **[assume]**

A hit confirmation at the crosshair, a low-health alarm near the eyes, a "ready" signal for abilities, the direction
of incoming damage, team state for 3v3, an event feed. None is added by this proposal on its own authority: section 3
says where each would go if the game comes to need it.

## 2. What the evidence says, and the principles drawn from it

| # | Principle | Evidence | For this game |
|---|---|---|---|
| P1 | **Fight information must be readable without leaving the middle of the screen.** | **[measured]** Kenny et al. 2005, eye tracking in a first-person shooter: 88 % of fixations, 86 % of fixation time and 82 % of game time fall in the middle quarter of the screen (the inner half of its width and height). **[reported]** An esports study found professional players look at the centre most of the time and amateurs spend more time on interface elements. | Health, readiness and defensive charges go as close to the centre as they can without covering what is aimed at. What sits in a corner must be readable as a shape, not as text. |
| P2 | **Away from the centre the eye reads shape, length, colour and movement, not small letters.** | **[textbook]** Acuity falls steeply with distance from the point of gaze, and neighbouring shapes crowd each other (Strasburger et al. 2011; Rosenholtz 2016). | Edge elements are bars, fills, big numerals and on/off states. Names and key labels are for learning; they may fade or be turned off. |
| P3 | **What belongs together sits together; what is unrelated stays apart; nothing moves.** | **[reported]** Caroux and Isbister 2016: a HUD's composition and spatial organisation are the two traits that most shape the player's experience. **[textbook]** The proximity compatibility principle (Wickens and Carswell 1995). | One group for "can I survive and what can I press", in one place. Each kind of information has one home on screen in every mode. |
| P4 | **No single display style wins; choose by the kind of information.** | **[reported]** Peacocke et al. 2018, four experiments: health was read better from a HUD; ammunition from a display on or near the weapon; no style was best for everything. | Own health: a HUD readout. Enemy state: bars on the enemies. Aim state (blocked, out of reach, charge): at the crosshair. |
| P5 | **Experts want less on screen than beginners.** | **[reported]** Iacovides et al. 2015: removing the HUD raised expert players' involvement and sense of control. | Three detail levels (Full, Standard, Minimal) from the first build. Reminders are for learning and can go. |
| P6 | **The HUD must not sit where the game needs the pixels.** | **[measured]** The player's Pokémon stands 16 to 37.5 % across the screen in every camera tried, from 0.5 m to 3.5 m tall, and its sprite box reaches the left and bottom edges for wide and large bodies (camera review, seventeen bodies). The owner asked for the reticle and the area under it to stay clear. | The Pokémon's side (left, low), the aim zone, and the band at the crosshair's height where enemies appear are kept clear. This is where this game differs from its references. |
| P7 | **Readable by default, adjustable by the player.** | **[measured]** Xbox Accessibility Guideline 101: text at least 18 px at 1080p on PC (26 px on console), resizable to 200 % with nothing lost; its example outlines text that is shown over the world. **[reported]** Game Accessibility Guidelines: let interfaces be resized and rearranged; never carry essential information by colour alone. | Sizes are shares of the screen's height, with 1.7 % as the floor for any text (18 px at 1080p), and one HUD scale setting. State is shown by shape and brightness; colour only supports it. |
| P8 | **A change must announce itself; a steady state must stay quiet.** | **[textbook]** Changes outside the point of gaze go unnoticed unless they carry motion or a sudden onset (change blindness). | Ability ready, health low, a status applied: a short pulse where the eyes are (at the crosshair) plus a sound. No permanent animation. |
| P9 | **One grammar.** | **[textbook]** Consistency lowers the load of reading an interface. | One ability tile for every input, one meter for every resource, one meaning per colour. Type colour is an accent, never the state. |
| P10 | **The HUD is data, not a drawing.** | **[recommend]** The kits, inputs and modes are not final. | Pieces, regions and a layout table (section 4). A new mechanic adds a line, not a redesign. |

### The games looked at

| Game | What is known | Useful here | Not useful here |
|---|---|---|---|
| Garden Warfare 2 | **[measured]** from stills of the owner's reference video: health and level bottom-left; three numbered ability icons and the weapon name bottom-right; name top-left; pickups listed mid-left; nothing in the centre but the crosshair. | Icons with a number for the input, a cooldown shown on the icon. Very little on screen. | Health bottom-left: Chomper is narrow and stands clear of it. A wide or giant Pokémon does not. |
| Battle for Neighborville | **[reported]** A HUD visibility setting: Show All, Minimal, Reticle Only, No Reticle, None. | Detail levels as a first-class setting. | |
| Overwatch 2 | **[reported]** Health bottom-left, abilities bottom-right, Ultimate charge bottom-centre, objective top-centre. Players ask for a centred HUD and for movable elements; critics call the bottom edge crowded. No statement by the designers was found. | The Ultimate nearest the eyes on the bottom edge; hero-specific meters near the crosshair. | The first-person view has no body on screen to avoid. |
| Marvel Rivals | **[reported]** Settings for HUD widget size, the reticle, and allied health bars per hero. **[measured]** from the owner's screenshot: name and health bars ride above enemies; the hero is low and left. Its exact layout was not confirmed. | Per-hero HUD settings; health bars on the world for others. | |

## 3. Information: what, when, where

Not every kind of information gets an element. The table is the proposed home for each kind **if and when the game
has it**. "Today" marks what exists now.

| Information | Needed | Home | Shown |
|---|---|---|---|
| Crosshair; shot blocked; out of reach (today) | every moment | the crosshair | always |
| Hit and knock-out confirmation | at the instant | the crosshair | a flash |
| Charge or wind-up of the move in use | while it lasts | the crosshair | while it lasts |
| Own health (today) | every few seconds, and at once when low | **vitals** | always; a pulse at the crosshair when it turns low |
| Reflex charges for Dash and Guard (today) | before committing | **vitals** | always |
| Status effects on self (today) | on change | **vitals**, as chips | while active |
| Ability readiness and cooldowns (today) | before pressing | **kit** | always; a pulse on "ready" |
| Ultimate charge | when deciding to commit | **kit** (its own tile) | only once the game has an Ultimate |
| Which key does what (today) | while learning | on each kit tile; the full list on a held key | Full: always. Standard: the key on the tile. Minimal: none |
| Move names, types, descriptions (today, as names) | while learning, or when choosing | the held-key overlay; the pause screen | on demand |
| Pokémon identity: name, type, portrait (today) | at the start, after a swap or an evolution | a short card on those events | temporary |
| Enemy health and names | when looking at them | on the enemy | when damaged or aimed at |
| Damage dealt (today) | at the instant | on the world, at the hit | temporary |
| Threats off screen (today); direction of damage taken | at the instant | the screen's edge, toward the source | temporary |
| Objective state and timer (today) | every few seconds | **match**, top centre; a pointer on the world (today) | in modes that have one |
| Squad or team: who is up, who is down, swap ready (today) | every few seconds | **team**, top-left | with two or more Pokémon |
| Events: knock-outs, pickups | at a glance, after the fact | **feed**, top-right | a few seconds each |
| Contextual action ("Hold F: Evolve") | when it becomes possible | **prompt**, above the kit | while possible |
| Map and mode name (today) | once | the start card | 3 s |
| Frame time, camera lab, tuning | development | **dev** layer | never in a player's layout |

Five classes of visibility come out of it: **always**, **while relevant**, **for a moment**, **on demand**, **dev
only**. Each piece declares one.

## 4. The module system

### Parts

- **Regions.** Named places with an anchor and a direction of growth. Nine are enough to start: `reticle`, `vitals`,
  `kit`, `prompt`, `match`, `team`, `feed`, `notice` (banners), `dev`. A layout is a table that says where each region
  is anchored and how it grows.
- **Pieces.** Seven cover everything in the table above:

| Piece | Shows | Variants |
|---|---|---|
| Meter | a value against its maximum: health, a charge, a timer | bar, arc, pips, numeral |
| Ability tile | one input: its icon, key, and state (ready, cooling with seconds, charges, charging, locked, active) | full, compact, tick |
| Chip | a short state: a status, a buff | icon + number |
| Card | an identity: a Pokémon, a team-mate | full, compact |
| Line | one event | text |
| Prompt | an action with its key | text |
| Marker | something on the world or at the screen's edge | bar, number, arrow |

- **Bindings.** Each piece reads one named value from the game ("health", "kit slot 2", "objective"). The kit region
  draws one tile per slot the Pokémon's kit declares: two, three or seven, with no code per count.

### Rules

1. **Sizes are shares of the screen's height**, not pixels: one unit is 1 % of the height (10.8 px at 1080p). A HUD
   scale setting multiplies it (50 to 200 %). No text is under 1.7 units.
2. **Margins and anchors are shares too**, so every window shape gets the same arrangement. In an ultrawide window the
   side regions anchor to the middle 16:9 of the screen, not to the far edges, so nothing drifts away from the eyes.
3. **A region that runs out of room degrades in a fixed order:** full tiles on one row, then compact tiles, then a
   second row, then the lowest-priority piece hides. (The mockup does the first three: try seven abilities in the
   narrow window.)
4. **No reserved holes.** A piece with nothing to show takes no space: no empty Ultimate tile, no empty squad column.
   When the game gains the mechanic, the piece appears and its region grows.
5. **Keep-clear zones are part of the layout:** the aim zone, and the Pokémon's own box. The game already knows that
   box every frame (the camera uses it), so a layout can be checked against every body automatically, and a piece
   could later fade when a body moves under it.
6. **State before decoration.** Ready is bright and whole; cooling is dim with a number; locked is faint. Type colour is
   a thin accent on the tile.
7. **Detail levels change variants, not positions.** Full adds names and reminders, Minimal removes labels; everything
   stays where it is, so nothing has to be re-learned.

### Changing things later

| Change | What it takes |
|---|---|
| A new ability or input | the kit declares one more slot; a tile appears |
| A new resource (heat, ammunition, energy) | one Meter bound to it, added to `vitals` or `reticle` in the layout table |
| An Ultimate | one more kit tile with the "charging" state |
| A new mode's objective | one piece in `match` |
| Moving a group | one anchor in the layout table |
| A layout experiment | a second layout table; a key flips between them |
| Removing something | delete its line; the region closes up |

### What it costs to build **[recommend]**

The HUD is already HTML and CSS over the game canvas (`src/ui/ui.ts`, `src/ui/style.css`). The piece system is a
re-arrangement of what is there: sizes moved to one unit, the strip's slots turned into tiles, a layout table of some
twenty lines. No engine, no new dependency. The gameplay HUD, the pause menu, the settings screens and the dev tools
are already separate screens in the code and stay separate; the dev readouts (performance, camera lab, tuning) move to
their own layer so they can never be mistaken for a player's layout.

## 5. Four layout concepts

All four use the same pieces and the same top-of-screen regions (objective top-centre, squad top-left, feed
top-right). They differ in where the fight information lives. Drawn on the same captures; the numbers are computed by
the mockup page from each piece's box.

![Today's HUD and the four concepts](hud-redesign/img/sheet-concepts.jpg)

| | 0 · Today | 1 · Classic corners | 2 · Right console | 3 · Reticle ring | 4 · Partner plate |
|---|---|---|---|---|---|
| Idea | | health bottom-left, kit bottom-right, Ultimate bottom-centre | health, charges and kit in one group, bottom edge, centre line to the right | health and readiness as thin arcs around the crosshair | health rides above your Pokémon; kit bottom-right |
| Screen covered **[measured]** | 10.6 % | 2.4 % | 2.4 % | 0.7 % | 2.2 % |
| Of the Pokémon's box covered, worst of nine scenes **[measured]** | 16.9 % | 4.7 % (Eternatus) | 0 % | 0 % | 0 % |
| Health, from where you look **[measured]** | 21° (27° ultrawide) | 22° (28° ultrawide) | 13° in every scene | 2° | 6° to 16°, by body and camera |
| Anything in the aim zone **[measured]** | no | no | no | no (the arcs are just outside it) | no |
| Glances to read health and kit | two, to opposite sides | two, to opposite corners | one | none | two |
| Familiar from other games | partly | yes | no | partly (meters near the crosshair) | from Pokémon battles, not from shooters |
| Works for any body size and camera | no | no: a wide or giant body stands on health; camera G puts the body on the Ultimate | yes | yes | yes, but health moves with the body |
| Grows with more abilities | no (five fixed boxes) | yes | yes: to the right, then compact, then a second row | arcs get crowded past about five | yes |
| Main risk **[test]** | | health unseen, as today | unfamiliar; the right side becomes dense | clutter at the point of aim; hides small or distant targets | a moving readout; sits where far enemies appear on the left |

![Where the other layouts collide](hud-redesign/img/sheet-conflicts.jpg)

## 6. Recommended first layout: 2, Right console

*D60 (2026-12-21): status effects show on one plate per Pokémon (docs/STATUS.md section 7.9). Your own plate shows
over your Pokémon (layout L2, adaptive), and the console keeps a persistent HP number. The console plate (L1) is a
switch in the first playtest build. The mockups: docs/tasks/status-display/layouts.html.*

![Layout 2 across bodies, cameras and detail levels](hud-redesign/img/sheet-recommended.jpg)

**Why this one first [recommend]:**

- It is the only layout that follows from this game's own geometry: the Pokémon is always left of the crosshair, so
  the HUD goes right. It is clear of the Pokémon for every body and camera measured, including camera G and Eternatus.
- It puts health as near the eyes as a bottom-edge element can be (13° against today's 21°) without entering the aim
  zone, and it makes health, Reflex charges and abilities one glance.
- It is the cheapest step from today: the same pieces as the strip, regrouped and resized.
- It leaves the two riskier ideas as add-ons that can be switched on over it: the ring's arcs, and the partner plate.

**What it is, exactly:**

| Region | Anchor | Content at Standard detail |
|---|---|---|
| vitals | bottom edge, starting 3 units right of the centre line | health numeral (3.4 units tall), an eight-segment bar (20 × 1.7 units), Reflex pips, status chips above when active |
| kit | to the right of vitals, same baseline | one tile per input (6.4 units square): key under it, seconds on it while cooling |
| prompt | above vitals | only while an action is possible |
| match / team / feed | top centre / top-left / top-right | only in modes that have them |
| reticle | centre | today's crosshair states, plus a short pulse for "low health" and "ability ready" |
| identity, map name | upper centre | 3 s at the start, after a swap, after an evolution |
| controls and move details | whole screen | while a key is held; never during play otherwise |

Full detail adds move names under the tiles, the Pokémon's name and type on the vitals, and the reminder that a key
shows the controls. Minimal removes the key labels.

**What it does not settle [test]:** whether a group that begins at the centre line feels lopsided; whether 13° is near
enough, or the ring's health arc is worth its clutter; whether beginners find the kit without names.

## 7. Future elements and changes

- **The game changes, the table changes.** Section 4's "changing things later" is the whole procedure. The proposal
  reserves no space for anything the game does not have.
- **Three questions decide where a new thing goes:** how often is it needed in a fight (every moment: the crosshair;
  every few seconds: vitals or kit; rarely: on demand)? Is it about you, about something in the world, or about the
  match (you: the console; the world: on the thing itself; the match: the top)? Does it change (if not, it is not a
  HUD element; it belongs on the start card or the pause screen)?
- **A budget keeps it honest:** a persistent HUD under 4 % of the screen at Standard detail; nothing persistent in the
  aim zone; nothing on the Pokémon's box. The mockup page computes all three; the same check can run on every ladder
  body in the game as a script. These are diagnostics for the owner's judgement, not pass marks.
- **Per-Pokémon differences live in the kit's data**, not in the layout: a Pokémon with a charge move gets a meter at
  the crosshair because its move declares one.
- **3v3 and co-op** add `team` and `feed` content and world markers for allies. The regions exist; their content is
  not designed here.

## 8. Experimenting and customising

**A HUD lab, like the camera lab [recommend].** The camera review went through three framing rounds in two days
because the owner could flip cameras and nudge values with keys in a running fight. The same pays here.

| Capability | Cost | Worth it now |
|---|---|---|
| Layouts as tables; a key flips between them in a fight | part of the piece system | yes |
| Detail level, HUD scale and opacity on keys or sliders | small | yes |
| Toggle any piece; force states (low health, cooling, a status, 3 / 5 / 7 abilities) | small | yes: it shows the layout under conditions that are slow to reach by playing |
| Draw the zones (aim zone, the Pokémon's box) and print the three budget numbers | small; the numbers exist already | yes |
| Nudge a region's anchor and size with keys; read the values back | small | yes |
| Save and load a layout as text | small | yes, once two layouts are in play |
| Drag pieces freely with the mouse | large: snapping, overlap, every window shape | no. Revisit if players are to arrange their own HUD |

The mockup page stays useful beside it: it needs no build and compares layouts on fixed captures.

**For players, later [recommend]:** HUD scale, opacity, detail level and a colour-safe palette are cheap and cover
most needs. Mirroring the console to the left is one anchor and could be offered. Free placement is the large item
above and is not proposed.

## 9. Testing and validation

Three layers, cheapest first. Thresholds are diagnostics to inform the owner's choice, not gates.

**A. Without playing (scripted).** For every layout: the three budget numbers on all seventeen ladder bodies, in the
cameras under review, at 16:9, 21:9, 4:3 and a small window, with 3, 5 and 7 abilities; the smallest text size; text
contrast against five backdrops (bright sky, grass, sand, a dark wall, a fight's effects); a colour-vision simulation
of every state.

**B. The owner plays, in the HUD lab.** One variable at a time, flipping in the same fight, as in the camera review:

1. Today's HUD against layout 2. Then layout 2 with and without the health arc at the crosshair. Then with the
   partner plate instead of the console's health.
2. Conditions: Tynamo, Charmander, Hariyama, Eternatus; cameras B, T, G; the quiet range and a busy fight; kits of 3
   and 5; Full, Standard, Minimal; 720p, 1080p, an ultrawide and a narrow window.
3. What to notice: Did you know your health without looking for it? Did you press anything that was not ready? Did the
   HUD ever cover what you were aiming at, or your Pokémon?

**C. Counted in play.** Three numbers the game can log by itself, compared between layouts:

- presses of an ability while it is cooling (readiness was misread);
- knock-outs taken with a Reflex charge unspent (the charge was forgotten);
- time from "ability ready" to its next use in a fight.

And one probe that needs a second person or a recording: pause at a random moment, hide the screen, ask "how much
health, which abilities are ready?". **[test]**

## 10. Look and identity

Kept apart from layout on purpose: every layout above can wear any style.

- **[recommend]** Two voices. In a fight: light, translucent, outlined, numerals first, so the HUD reads on any
  background and hides little. Outside it (start card, pause, held-key overlay, menus): the cream paper and dark frame
  the game has now, which carry the Pokémon feel.
- **[recommend]** Health keeps the series' segmented bar and its green, yellow, red, with the numeral beside it and a
  shape change at low health so colour is never the only signal.
- **[recommend]** Type colour is an accent on a tile or a badge on the start card, never a state.
- **[test]** Whether the fight HUD should use the pixel font of the menus. Pixel letters under 2 units are hard to read
  at the edge of vision; the mockups use a plain face for that reason.

## Round 2: the right console, refined (owner's notes, 2026-11-28)

The owner chose layout 2 to refine and gave notes: keep health, Reflex and the combat abilities as a compact group
inset from the bottom-right edge, with a clear view of the reticle, nearby enemies and the ground ahead; health easy
to read at a glance; larger Reflex pips, labelled, showing that Guard and Dash share them; each move's icon or short
name visible during a cooldown with the countdown beside it, and ready, recovering and unavailable told apart by more
than colour; a stable place for the Signature, its charge as "64%"; Evolve as a prompt when it is possible; a small
shape change of the reticle for a shot blocked by cover; two views at gameplay size, the Range frame and a crowded Hold
scene; and a player must be able to check whether Guard or a move is ready while still seeing an enemy wind up.

A mockup only. The game's code was read, not changed.

**Look at it:** `docs/tasks/hud-redesign/console.html` (both views, the states, the corner-of-the-eye check), or the
exports at 1920 × 1080, the size of a 1080p screen:

- `docs/tasks/hud-redesign/img/console-range.jpg`: the Range frame of the first comparison.
- `docs/tasks/hud-redesign/img/console-hold.jpg`: a Hold fight on the pad.
- `docs/tasks/hud-redesign/img/console-periph.jpg`: the same moment as the corner of the eye has it.
- `docs/tasks/hud-redesign/img/console-states.jpg`: every state, enlarged.

![The refined console on the Range frame](hud-redesign/img/console-range.jpg)

![The refined console in a Hold fight](hud-redesign/img/console-hold.jpg)

### What changed from the first drawing of layout 2

| Part | Before | Now |
|---|---|---|
| Place | bottom edge, from the centre line to the right | one block, 3 units in from the right and bottom edges; "survive" (Reflex, health) above, "act" (the kit) below |
| Health | numeral and bar on one line | a 4.3-unit numeral with its maximum, an eight-segment bar under it. Low: red, and a tag on the numeral, a "!" and a double edge on the bar |
| Reflex | two small pips and "Shift · E" | its own block, labelled REFLEX with "1 of 2"; two pips 7.6 × 2.3 units; one bracket joins both pips to one line, "Shift Dash or E Guard", so neither key reads as owning a pip |
| Ability tile | the countdown replaced the move's mark | the mark and the name stay in every state; the seconds sit beside the mark |
| Ready | bright edge | the whole face is light, the edge thick, a notch in the corner |
| Recovering | dim | a dark face whose edge sweeps round as it comes back |
| Unavailable | faint | a dashed edge, a bar struck across the face, a hollow key |
| Signature | a ring with "64" at the row's end | always the first place of the row, round, a ring and "64%"; full: a light face and READY. A kit without one draws nothing there, and the other tiles do not move (the block is anchored on its right) |
| Evolve | a locked tile | a prompt above the block, only while the mode has evolution and the Pokémon can evolve now |
| Reticle | not drawn | a ring and a dot; blocked by cover, the ring opens into four corners and a bar crosses it |

One grammar runs through it: **light means "press it now"** (a ready tile, a full Signature, a charged pip), **dark
means "not yet"**, and **an edge that sweeps round means "coming back"** (the Signature's ring, a recovering tile, a
refilling pip).

![Every state](hud-redesign/img/console-states.jpg)

### Measured **[measured]**

| | Range view | Hold view (with objective, squad, a status, the prompt) |
|---|---|---|
| The block's box | 23.1 % of the width × 23.0 % of the height (about 440 × 250 px at 1080p) | 23.1 % × 23.7 % |
| Screen covered by every persistent piece | 3.4 % | 5.1 % |
| Of the Pokémon's box covered | 0 % | 0 % |
| In the aim zone | nothing | nothing |
| From where you look (24-inch monitor, 60 cm) | Reflex 17°, health 22° | the same |

Today's HUD, for comparison: 10.6 % of the screen, health at 21°. The first drawing of layout 2: 2.4 %, health at 13°.

**What the corner costs.** Moving the group from the centre line into the corner clears the lower middle of the
screen, as asked. It also puts health back as far from the eyes as it is today (22° against 21°). The answer in this
drawing is size and shape, not position: see the next section.

### Can Guard or a move be checked while watching a wind-up? **[test]**, with a rough check

![The console as the corner of the eye has it](hud-redesign/img/console-periph.jpg)

In the Hold capture the raider's wind-up is 41 % across and 63 % down the screen; the console is about 24° from it.
At that distance from the point of gaze the eye resolves detail roughly a twelfth as fine as at its centre
(**[textbook]**: acuity falls in proportion to eccentricity). The image blurs the console by that amount and nothing
else. What survives the blur is what a player can check without looking away:

- which Reflex pips are light (one of two, here);
- which tiles are light (the Signature and Ember), which is dark (Scratch) and which is struck through (Dragon Breath);
- that the health bar is short and red, and its numeral.

What does not survive: names, keys, seconds. Those are for a direct look, and for learning.

This is why "recovering" is a dark face with a sweeping edge and not a face that fills up: the first try filled the
face with light from the bottom, and at 70 % recovered it read as ready in the blurred image.

It is a simulation of one property of the eye on one monitor size. Whether players do read it in a fight is for play
to say.

### Kept from the proposal

Sizes are shares of the screen's height (no text under 1.7 units: 18 px at 1080p). The block is clear of the Pokémon
in both captures. The top regions are unchanged. Type colour is a dot on the tile, never the state.

### Open, for the owner

- **Health at 22°.** A low-health pulse at the reticle would cover the one moment health must not be missed. It is not
  drawn: the notes ask for one reticle change only (the blocked shot).
- **"Signature".** The game's code calls the Q action Signature and its empty HUD slot "Ultimate". The drawing uses
  Signature, as the notes do.
- **The Hold capture is not very crowded.** The Hold's Raid party is five, and they reach the pad in a file: two are
  in view at the busiest moment (four within 1.5 m). The mock adds every optional HUD piece to stress the screen
  instead.

## Not decided here

- Which layout. The recommendation is where to start testing.
- Whether health belongs at the crosshair or on the Pokémon at all.
- Every question of look.
- What the game's kits, resources, team size and modes will be. The system is meant not to care.
- Anything permanent. The proposal asks for approval to build the piece system and a first layout behind a switch,
  with today's HUD left as it is.

## Decided without asking

- This task has its own branch off `main` (`docs/hud-redesign`) and its own worktree; nothing in it touches code.
- The mockups are a local page over real captures, not a hosted one: the captures contain the game's sprite art,
  which is licensed for personal use only.
- The captures come from the camera-lab build (cameras B, T and G), since the owner is choosing among those.
- "Degrees from where you look" assumes a 24-inch 16:9 monitor at 60 cm.
- The aim zone in the numbers is 7 % of the screen's height around the crosshair plus a strip 8 % wide and 16 % tall
  under it, from the owner's words in the camera review ("the reticle and the area just below it").

## Sources

Read in the primary source:

- Kenny, Koesling, Delaney, McLoone, Ward (2005). A Preliminary Investigation into Eye Gaze Data in a First Person
  Shooter Game. ECMS 2005. https://mural.maynoothuniversity.ie/id/eprint/282/
- Xbox Accessibility Guideline 101: Text display.
  https://learn.microsoft.com/en-us/gaming/accessibility/xbox-accessibility-guidelines/101
- Garden Warfare 2: stills taken from the owner's reference video (not kept in the repo).

From abstracts or secondary sources:

- Caroux, Isbister (2016). Influence of head-up displays' characteristics on user experience in video games.
  Int. J. Human-Computer Studies 87. https://hal.archives-ouvertes.fr/hal-01455547
- Peacocke, Teather, Carette, MacKenzie, McArthur (2018). An empirical comparison of first-person shooter information
  displays: HUDs, diegetic displays, and spatial representations. Entertainment Computing 26.
  https://www.yorku.ca/mack/ec2018.html
- Iacovides, Cox, Kennedy, Cairns, Jennett (2015). Removing the HUD: the impact of non-diegetic game elements and
  expertise on player involvement. CHI PLAY 2015. https://oro.open.ac.uk/46759
- An esports sensing study with eye tracking of professional and amateur players. https://arxiv.org/pdf/1908.06403
- Game Accessibility Guidelines: https://gameaccessibilityguidelines.com/allow-interfaces-to-be-resized/ and
  https://gameaccessibilityguidelines.com/allow-interfaces-to-be-rearranged/ ; IGDA Game Accessibility Top Ten:
  https://igda-gasig.org/how/game-accessibility-top-ten-se/
- Battle for Neighborville, HUD options (EA accessibility pages):
  https://www.ea.com/able/resources/pvz/pvz-battle-for-neighborville/pc/ui-hud
- Overwatch's layout and its criticism: https://www.gosugamers.net/overwatch/features/38572-suggested-fixes-to-the-overwatch-ui
  and https://www.gamedeveloper.com/design/it-s-all-about-the-little-things-overwatch (a player's article)
- Marvel Rivals settings: https://www.dexerto.com/gaming/best-marvel-rivals-controller-settings-aim-assist-sensitivity-hud-3000174

Textbook references, not re-read: Strasburger, Rentschler, Jüttner (2011), Peripheral vision and pattern recognition,
Journal of Vision 11(5); Rosenholtz (2016), Capabilities and limitations of peripheral vision, Annual Review of Vision
Science 2; Wickens and Carswell (1995), The proximity compatibility principle, Human Factors 37(3).
