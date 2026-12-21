# Status display: the look (analysis and evidence)

Row ST. Written by `/design` on 2026-12-21 for the owner's look pick. The picks are recorded in
[docs/STATUS.md](../STATUS.md) R44b. The mockup page:
[docs/tasks/status-display/look.html](../tasks/status-display/look.html).

The owner asked (2026-12-21): "help me Pick the status look from mockups: icon art, colours, frames, the shield and
sizes", with an evidence-based approach and the Osborn–Parnes Creative Problem Solving wrapper.

## 1. The picks

The owner's answer, 2026-12-21, verbatim:

> Icon art: I2 Solid · Colours: K4 Status colour on the icon only · Frames: F1 One frame · Protected axis: S1 Shield ·
> Size: Z2 34 px

The recommendation was I2, K4, F3, S3 and Z2. The owner picked F1 in place of F3 and S1 in place of S3. STATUS.md R44b
lists the two risks the first playtest checks, and section 7.11 counts them.

## 2. The options on the page

| Box | Options |
|---|---|
| A. Icon art | I1 Line (strokes); I2 Solid (heavy strokes, closed shapes filled, a dark keyline); I3 Pixel (10 × 10 cells, whole-pixel, a one-cell dark outline) |
| B. Colours | K1 Neutral (white, grey, amber marks); K2 By rank (Major, Damage, Minor); K3 By status (ring and icon); K4 Status colour on the icon only |
| C. Frames | F1 One frame; F2 Majors 18 % larger with a heavier ring; F3 Ring style by rank (Major thick and square-ended, Damage medium, Minor thin) |
| D. Protected axis | S1 Shield; S2 Diamond; S3 Open lock |
| E. Size | Z1 28 px; Z2 34 px; Z3 42 px across at 1080p |

## 3. The analysis

### 3.1 First principles: what the look must do

1. Tell which status a badge is, after its name has gone (T2 shows the name for about 2 s).
2. Tell whether it can lock you (its rank). In D60, a place does not tell the rank: any status can take any place.
3. Tell the phase: building, one away, running, lasting, leaving, paused. Tell the marks: next out, open only to a
   higher rank, yours, the axes a lock holds, blocked.
4. Read near the crosshair and over your Pokémon, at about 2° to 15° from the point of gaze. There, brightness, size and
   motion carry; red against green does not.
5. Never imitate a reserved signal: the team colours (player-settable presets), the objective yellow, the health bar,
   and the light console tiles ("press it now").
6. Scale past the 9 starter statuses: the type designs add more.
7. Use original art (docs/ICONS.md "Rules for adding icons"). Colour associations are conventions, not art.
8. Keep every colour and size as data (D58 item 18).

### 3.2 Morphological analysis: what drops out

- **A frame shape per rank** (the D59 mockups' G1): R44 keeps the badges round.
- **K3, a colour per status, as the carrier of identity:**
  - about 7 colours can be found reliably at once (Healey 1996); there are 9 statuses today;
  - red, orange, cyan and yellow are reserved;
  - the colour-blind team presets move "hostile" into amber (`#ffb000`, `#f0a000`) and pink (`#ff6f9a`).
- **K2, a colour per rank:** 3 colours fit Healey's limit. The page's draft hues fail the reserved check (section 4).
  Any fixed hue can also meet a player's Custom team colour.

### 3.3 Contradictions (TRIZ)

| Contradiction | Resolution offered |
|---|---|
| Colour finds a status fast, but the useful colours are reserved or player-settable | Separate in space: colour only on the small icon (K4); the rings carry state by brightness only |
| The protected axis needs a mark, but a shield already means the Reflex guard (the `guard` signal) and, in hero shooters, extra health on a health bar | Change the shape: S2 (not round, so never a place) or S3 (pairs with the closed-lock chip: closed = taken, open = no lock can take it) |
| A running lock must be the loudest badge, but a light filled shape means "press it now" in the console | Make it louder with ring weight (F3), never with a light fill |

### 3.4 Recombination (SIT, attribute dependency)

Ring weight depends on rank; brightness depends on phase; the icon carries identity, and its colour backs it up. This is
I2 + K4 + F3.

### 3.5 Analogies (structure mapping)

- Aircraft alerting codes urgency classes by colour (warning, caution, advisory), not each fault.
- World of Warcraft colours debuff borders by dispel type, not by effect.
- Road signs code the class by the frame and the identity by the pictogram.

All three put the category on the frame and the identity in the picture. That supported F3 and K4.

### 3.6 The recommendation

I2, K4, F3, S3 (S2 second), Z2. Z2's icon is 17 px tall, 1 px under XAG 101's 18 px for content inside icons on PC;
Z3 gives 21 px but crowds the crowd moment (13). This question is open in STATUS.md section 7.12.

## 4. Measurements on the page

The page's "Reserved colours" table: each placeholder status colour against the colours the game already uses (team
colours of all four presets, `src/rules/teamcolours.ts`; the objective yellow; damage and healing feedback,
`src/rules/signals.ts`; the health bar; the plate's amber). ΔE is CIE 1976 in Lab. The signal lint keeps the teams at
ΔE ≥ 20 apart, so the page flags under 20.

K4 and K3 placeholders (2026-12-21):

| Status | Nearest reserved colour | ΔE |
|---|---|---|
| Stun `#ffd84a` | Objective `#ffd23a` | 5.0 |
| Sleep `#aab4de` | Own team, deuteranopia preset `#a6ccff` | 11.7 |
| Silence `#d9def0` | Own team, second `#ffffff` | 14.9 |
| Root `#9fd36a` | Healing `#9df58a` | 15.8 |
| Blind `#8b909e` | Own team, deuteranopia preset | 29.9 |
| Burn `#ff7a3d` | Health bar, low `#ff5a4a` | 19.9 |
| Poison `#c77dff` | Hostile, second, tritanopia preset `#ff6f9a` | 58.8 |
| Slow `#6fa8ff` | Own team, deuteranopia preset | 24.4 |
| Confusion `#ff8cc8` | Hostile, second, tritanopia preset | 19.2 |
| Rest `#9df58a` | Healing (the same colour on purpose) | 0.0 |

K2 draft: Major `#c49bff` 39.7; Damage `#ff7fae` 8.9 (tritanopia hostile, second); Minor `#7fb8ff` 14.0 (deuteranopia
own team).

Seven of the nine starter colours are under 20. With K4 the colour sits on a small icon inside a neutral ring on a dark
disc, so a near colour risks less than on a ring or in the world. The build still picks the final colours with the
owner and lints them against every preset (STATUS.md section 7.12).

## 5. Evidence

Strength: **[PR]** peer-reviewed; **[PG]** platform guideline; **[SG]** a shipped game; **[OP]** opinion or a secondary
write-up. Gathered by a research agent on 2026-12-21; several items were read from abstracts only, as marked.

### 5.1 Icons

- Semantic distance (how near the picture is to its meaning) matters most for a new icon; familiarity takes over with
  practice. Isherwood, McDougall & Curry 2007, *Human Factors* 49(3) [PR, abstract]. The drawings matter more than the
  style.
- Concreteness speeds first understanding; complexity slows search for longer. McDougall, de Bruijn & Curry 2000, *JEP:
  Applied* 6:291 [PR, abstract].
- Icon only is worse than icon plus label in the first session; the gap mostly closes by the second. Wiedenbeck 1999,
  *Behaviour & IT* [PR, abstract]. Supports T2.
- Filled against outline: weak evidence only (Arledge 2014, an unreviewed master's paper; secondary write-ups [OP]). No
  study of pixel icons was found.

### 5.2 Sizes

- XAG 101: text at least 18 px at 1080p on PC, 26 px on console; text and content inside icons meet the same minimum
  [PG]. https://learn.microsoft.com/en-us/gaming/accessibility/xbox-accessibility-guidelines/101
- The often-quoted 28 px is a 10-foot TV guideline, not Xbox's [PG, second-hand].
- No peer-reviewed minimum icon size was found. ISO 9241-303 figures are unverified (paywall).

### 5.3 Colour

- Up to 7 colours can each be found quickly, when each is in a different named colour category. Healey 1996 [PR, full
  text]. https://www.csc2.ncsu.edu/faculty/healey/download/viz.96.pdf
- Colour usually beats shape as a search code. Smith & Thomas 1964 [PR, abstract]; Christ 1975 [PR, via summaries].
- Colour, size, motion and orientation guide attention; most aspects of shape do not. Wolfe & Horowitz 2004, *Nat Rev
  Neurosci* [PR].
- Red–green sensitivity falls with eccentricity faster than brightness or blue–yellow. Hansen, Pracejus & Gegenfurtner
  2009, *J Vis* 9(4):26 [PR]; Mullen & Kingdom 2002 [PR].
- Contrast: WCAG 1.4.11 asks 3:1 for meaningful graphics [PG]; XAG 102 asks 4.5:1 for standard-size elements, 7:1 in
  high-contrast mode, and recommends a double outline on busy backgrounds [PG].
- Never let colour alone carry meaning; design for full-severity deficiency. Game Accessibility Guidelines, XAG 103
  [PG].

### 5.4 Progress rings

- Angle is judged less accurately than length. Cleveland & McGill 1984 [PR].
- About 4 items are counted at a glance (subitizing) [PR, reviews]. A 5-cell ring is past it: the "one away" amber
  helps tell 4 from 5.

### 5.5 Conventions in shipped games [SG]

- World of Warcraft: debuff borders coloured by dispel type.
- Path of Exile: buffs and debuffs in separate rows with different borders.
- Guild Wars 2: the duration drains round the icon's border; a boss immune to control shows a grey, metallic bar.
- Pokémon UNITE: the status symbol over the affected Pokémon; Unstoppable after a cure.
- Deadlock: statuses over the health bar; Unstoppable suppresses control.
- Dota 2: debuff immunity is a buff icon.
- No shared convention for "cannot be crowd-controlled now" was found.

### 5.6 Not verified

- The mainline Pokémon status colours (Paralysis yellow, Burn red-orange, Poison purple, Sleep grey, Freeze light
  blue), and how widely players know them.
- The status and Unstoppable art of Overwatch 2, Valorant, Marvel Rivals and League of Legends.
- Numeric minimum icon sizes from ISO 9241-303 and later studies.

## 6. What the page fakes

Every icon drawing is a placeholder. The colours are placeholders (section 4). The backgrounds are the captures of
mockups.html (commit 356ccb4, 1920 × 1080). The colour-blind views use the Machado et al. 2009 matrices at full
severity, in linear RGB.
