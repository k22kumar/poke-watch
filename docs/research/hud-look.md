# HUD look: the split, the price of an action, and a look of its own (2026-12-31)

**2026-12-31, the owner's answer (D71): the V2 Split.** Look: the reference's, not Facet or Sprite. The picks as sent: "Look: Reference;
Layout: Stamina under the Pokémon; Stamina pays for: + every attack; Price shown as: A length under the action; Colours: The Pokémon's own;
Dash and Guard: Next to the Pokémon; Move names: On; Lettering: Barlow; Scale: 100%; Space for the Pokémon: Clears every ring." The same
message chose V2 Split over earlier layout picks. The mockup ignores Colours and Lettering when the look is Reference, so the owner did not see
those two; V2's colours and letters stand.

**Status: answered; the text below is the proposal as it was. Nothing here is built.** It follows docs/research/hud-study.md. That study's
audit, evidence, principles and tests stand; its layout advice ("one strip") and its look are replaced by this file.
The mockup: [looks.html](../tasks/combat-hud/looks.html). The first mockup stays at [index.html](../tasks/combat-hud/index.html).
Left out on the owner's word: the minimap, the sense system, Break, the final crosshair.

**What the owner said (2026-12-31).** The study's mockup "feels somewhat bland and visually underdeveloped". Another exploration is preferred
for its "stronger typography and visual hierarchy, larger and more expressive ability icons, integrated keycaps, spacing, subtle depth,
surface treatments, status icon design and overall composition". Wanted: "something that feels like a professionally art-directed game
interface", clean and restrained. To explore: two groups near the bottom centre with "clear space beneath the player's Pokémon", the
condition on the left, the actions with the stamina bar on the right. "I intend for abilities and ranged attacks to potentially consume
stamina as well." "The HUD should help communicate the opportunity cost of decisions."

## 1. The proposal

1. **Split, as the owner described it.** Left: health, with the status effects centred above it. Right: the actions, with stamina below.
2. **What depends on a bar stands on that bar.** Each action stands on the stamina bar on a leg. The leg's width is its price. An action
   that costs nothing has no leg.
3. **The look "Facet".** Icons are cut into flat lit and shaded planes, like the trees and rocks of the maps.
4. **The HUD wears the Pokémon's own colour.** The dark surfaces take a tint from its sprite: brown for Tauros, indigo for Corviknight.
5. **Not every attack should cost stamina.** Section 4 says why. This is a rule question, not a HUD question.

![The recommended look at critical health](../tasks/combat-hud/look-critical.jpg)

## 2. The split, judged

![Three layouts](../tasks/combat-hud/look-layouts.jpg)

| Angle from the crosshair (24-inch screen, 60 cm) | Split | One strip | Stamina under the Pokémon |
|---|---|---|---|
| Health | 17.6° | **13.5°** | 17.6° |
| Stamina | 17.8° | **14.3°** | 14.7° |
| Dash | **14.3°** | 15.3° | 14.8° |
| The moves | **18.1°** | 19.3° | 18.5° |
| Feet and ground ring | clear | covered by the bars and status effects | crossed by the bar on large Pokémon |

**For it.** It keeps the Pokémon and its ring free. If stamina pays for attacks too, the bar and the actions serve one decision and belong
together (Wickens and Carswell, in the study). The two halves answer two questions: "how am I" and "what can I do".

**Against it.** Health moves about 4° farther from the aim. "Can I survive this, and can I dash?" now needs both sides of the screen. So the
split leans on the study's short messages at the crosshair (health critical, last dash spent). Without them the strip is safer.

**What the split needs.**
- 200 px of free space on each side of the centre at 1080p. Charmander's ring reaches 195 px, Tauros' 111 px. The ring has one size for
  every Pokémon (F346); fixing that would let the groups move in to 150 px.
- On a 4:3 screen it fits at 85 % and not at 100 %. It fits 16:10 up to 100 %, and 16:9 at every scale tried (85 to 115 %).

**Dash and Guard stand next to the Pokémon.** They answer the most urgent question, so they get the nearest place. They are smaller than the
moves, so the two kinds are told apart by size, place and colour.

## 3. Showing what a choice costs

| Way | Good | Bad |
|---|---|---|
| Marks on the bar only | the quietest | the price must be learned |
| **A leg under the action (recommended)** | same unit as the bar's marks; works for any numbers; "free" is visible | small; lengths compare roughly, not exactly |
| A number on the action | exact | a third kind of number beside seconds and health; needs a subtraction |
| Dashes left, under Dash | speaks in defence | hides the price of each action |

![Pointing at Dragon Breath: the bar shows the part it takes, amber marks the defence that would be lost](../tasks/combat-hud/look-price.jpg)

**Two reasons, two places.** Time runs along an action's edge; stamina stands under it. A player sees at once whether to wait or to save.
**The preview** (the picture above) can only work in a fight for a move that is held or aimed. A move that fires on the press has no moment
for it. There, the spent part stays pale on the bar for a third of a second.

## 4. Stamina for attacks: a warning

The owner's direction differs from the record. docs/COMBAT_RESOURCES.md gives a stamina price to "Selected physical moves", and a
magazine to "A ranged basic attack". Both are kept as written until the owner decides.

**The problem.** If one bar pays for everything, the actions stop being different in kind. Each becomes "how much per point of stamina", and
the best rate wins. That is less orthogonal, not more. A trade-off needs some actions that do *not* compete.

**The numbers** (mock fight; bar 12, refill 0.4 per second, dash 4; Charmander holds Ember for 6 s from a full bar):

| Price of one Ember | Stamina left | Dashes left |
|---|---|---|
| 0 | 12 | 3 |
| 0.5 | 8.9 | 2 |
| 1 | 3.4 | 0 |
| 1.5 | 0.9; empty after 5.4 s | 0 |

- The step from "barely matters" to "no defence left" is half a point. A price per *second of fire* is easier to tune than a price per shot,
  because the main attacks fire at very different speeds.
- An empty bar would stop shooting, dashing and guarding at once. The player could then only walk.

**Advice.** Let some abilities cost stamina. Keep the main attack free, or give it another limit. If ranged attacks must cost stamina, test it on
one Pokémon first, with a weak free shot when the bar is empty. The mockup takes any price for any action, so the HUD does not depend on
the answer.

## 5. The look

![Three directions](../tasks/combat-hud/look-directions.jpg)

**Taken from the owner's reference** ([picture](../tasks/combat-hud/look-reference.jpg))**:** the large heavy number beside a quiet maximum, big two-tone icons, key tabs that overlap the edge, one
light direction, soft shadows, circles for status effects.

**Changed, and why**

| In the reference | Here |
|---|---|
| The edge of a cooling move is the brightest thing in the row | The edge is dimmer than a ready icon; ready moves lead |
| The Guard icon is made of weapons, the Dash icon reads as "fast forward" | Crossed arms and a running paw: things a body does |
| The computer's own font, so it differs on Windows and Mac | A font shipped with the game: Barlow Semi Condensed (free licence) |
| The type is a small dot | The type colours the shaded side of the icon |
| Dark glass that fits any shooter | Cut corners, lit planes and the Pokémon's colour |

**Three directions**
- **Reference:** the owner's preferred look, with its own icons, in the new layout. The control.
- **Facet (recommended):** personality through light and shape. It adds no extra element to the screen.
- **Sprite:** the same drawings on a pixel grid with the sprites' black outline. It fits the Pokémon best and is the most charming, but is
  the busiest, and its small status icons are the hardest to read.

**The Pokémon's colour is limited.** It tints only the dark surfaces (32 %). Health, stamina, danger and warning colours never change. For a
white or a yellow Pokémon the bars still stand out at 3.4 to 1 or more (the standard asks for 3).

**One stun, one line.** When a status locks every action, one line crosses the whole row instead of five.

**Can it be made?** The 58 playable Pokémon use 74 different moves. An icon is 2 to 6 flat shapes in 2 or 3 tones, so the set is realistic,
but it is real work. Until a move has its own icon it can use its shape icon, drawn in the same style.

**Measured.** Small text is at least 5.7 to 1 against its surround on day, dark and snow (standard: 4.5), in all three looks. This also closes
the study's open snow fault for this look. Text stays at 18 px at every scale. Not measured: how fast anyone reads any of it.

## 6. How to compare

- **Can I still dash?** (new) 16 questions: "RMB, then a dash?" It measures how well each way of showing the price works.
- **Glance test** (from the study): do you notice changes while you aim? Run it on Split and on One strip.
- Both have only been run by a script so far. One person's result is a guide, no proof.

**Keep the split if** the glance test on it is no worse than on the strip. **Keep the legs if** they beat the marks alone in right answers or time.
**Drop the Pokémon's colour if** it ever makes a warning harder to see.

## 7. Open for the owner

1. The look: Facet, Sprite, or the reference as it is.
2. The split, with health farther from the aim.
3. Which attacks cost stamina (section 4).
4. Move names always on, or only for the first minutes.
