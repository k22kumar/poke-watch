# The combat HUD (D68, D71, D73)

**2026-12-31 (D71): the owner chose the V2 Split, [docs/tasks/combat-hud/v2/HUD.html](tasks/combat-hud/v2/HUD.html).** Health and status
effects stand on the left; the actions and the stamina bar on the right. It replaces the layout of section 2, the picture rule of
section 3 as far as it only serves bars under the Pokémon, the cards of section 7 and the picks of section 10. The marks (section 4) and the
signals (section 5) stand.

**2026-12-31 (D73): the owner approved the refined version, [v2.1.html](tasks/combat-hud/v2.1.html). Section 0 is the design in force.**
Sections 1 to 10 are the way there. Where they differ from section 0, section 0 holds.

Where the player reads health, stamina, status effects and moves in a fight, and how each one signals a change.

**Status: the game's HUD since 2026-12-31 (task HC-P). Validated by the owner the same day, after playing it: keep (D77).** Section 0 describes
it; section 0.1 says where its parts are and what was measured. The rules that spend
stamina are docs/COMBAT_RESOURCES.md and task STM. The rules of the status effects are docs/STATUS.md.

The mockup: [docs/tasks/combat-hud/index.html](tasks/combat-hud/index.html). It has buttons for a hit, a dash, a Guard, a
move and a status effect that builds up. Its colours, icons and sizes are placeholders.

*2026-12-30, second round: the mockup has a softer look and compares variants (section 10). The picks are in section 10.*

## 0. The design in force (D71, D73)

The mockup is the reference, but for the status badges: the owner made them bigger after playing (D77). Sizes are in px at 1920 × 1080; the build uses shares of the screen's height. "Left" and "right" are measured from
the centre of the screen. The values are in `SPLIT`, `src/rules/hud.ts`.

| Part | Place | Size |
|---|---|---|
| Health bar | right end 206 left of the centre, 34 over the bottom edge | 372 × 36 |
| Health number, maximum | left of the bar, 15 away | 46 and 20 tall; "!" before it at critical health |
| Status row | centred above the health bar, 12 away | badges 42, one every 64 (D77; the mockup: 34 and 52); shields before the first |
| Name over a badge | 5.5 over the most room the badge takes, one stack away; it follows the badge's size | text 18 |
| Dash, Guard | from 208 right of the centre | tiles 60, one every 83; then a thin divider |
| Moves | right of the divider | tiles 78, one every 118 |
| Key caps, names | on the tile's lower edge; under the tile | text 18 |
| Price line | between the names and the stamina bar | 4 tall |
| Stamina bar | under all the actions, 34 over the bottom edge | 496 × 17 |
| Evolve prompt | above the moves, at the right | text 18 |
| Map (kept free, task HM) | bottom left, 20 from the edge; above the health group where fewer than 214 px are free beside it | 180 × 180 |

**Letters:** Source Sans 3, shipped with the game, so that Mac and Windows look the same.

**Two reasons, two places.** Time shows on the tile: the edge goes round, the icon dims, and seconds show from 1.5 s. Stamina shows under it: "cannot
pay" stripes the key cap and breaks up the price line. Both can show at once. A lock is a bar across the tile.

**The price line** is on a small scale: a Dash is as wide as its tile, and every other price is measured against it. A free action has none. The bar's
own scale did not fit: a Dash would be 163 px long in a place of 83 px.

**Status rings** have a dark band behind them, so they read on snow. So have the ring of a lasting effect and the time bar under a shield.

**Long names.** Names keep a gap of 8 px. If two would come closer, the whole row is squeezed by one factor, to 84 % at most. The height never
changes. Below 84 % the longest name gives its first word as one letter.

**Narrow screens.** Each group shrinks toward the Pokémon until it ends 20 px inside the screen (4:3: to 94 %). The 206 px of free ground and the
text's 18 px do not shrink.

**Approved, and waiting for something else:** "Exhausted" over an enemy whose stamina has run out (no enemy has stamina yet); the map (HM).
**Off in the owner's picks:** a full charge row under stamina, and short messages under the aim (health critical, no dash left).

### 0.1 Built (tasks HC and HC-P, 2026-12-31)

**To see it:** open the game. (`?hud=split` opened it as a trial until HC-P; it prints a warning now and changes nothing.) `?hudlab` adds the HUD lab: C goes
through the mockup's five scenes, I critical health, O stamina, U prices for the moves, Y status effects, G cooldowns, B the lock, X back to the
real readings. The lab changes what the HUD shows, never the game. The testing panel (the ` key) has a HUD tab with every size, time, colour and switch.

| Part | File |
|---|---|
| Sizes, times, colours, switches, the status effects' rows, the low-health limits | `src/rules/hud.ts` |
| What the HUD shows of a run | `src/ui/splitmodel.ts` |
| Places, the scale on narrow screens, long names, marks, price lines | `src/ui/splitfit.ts` |
| The drawing and the signals | `src/ui/hudsplit.ts`, the `.sp` rules of `src/ui/style.css` |
| The icons | `src/ui/actionart.ts`, `src/ui/statusart.ts` |
| The lab | `src/ui/splitlab.ts` |

**What it reads today**
- Stamina is the two Reflex charges, 4 each: it reads 0 to 8 with one mark. (The mockup shows 12, which is three charges. STM brings the 12.)
- A dash and the start of a Guard cost one charge each. No move has a price, so only Dash and Guard have a price line.
- Status effects: paralysis, a coat, the pinch ability, the boost and the weather, in that order. Paralysis counts as minor: today it slows and
  locks nothing. At most three show. A ring drains from the effect's last top-up, because the sim holds only the time left.
- Knocked out, every action is locked, on the range too (F353). For 0.35 s after a Guard that met nothing, Dash and Guard are locked.
- A cooldown at or over 1.5 s shows its seconds. The type dot is the type's colour, 40 % toward white, so that it reads on the dark tile.
- Two status effects at once: the more urgent one says its name. The name goes when its effect ends.

**Measured** (`tools/hudsplit.mjs`, 1920 × 1080 if nothing else is said; the first four rows again at HC-P)

| Check | Result |
|---|---|
| Every element of the mockup against the game, five scenes, 218 elements. The status row by its rule: the mockup's, with a badge of 42 and a distance of 64. (A badge one stack away by its place only, because it stands at 115 %) | 1.2 px at most (the name over a badge) |
| The status row with a badge one stack away and a name, and with two shields and two status effects, on 16:9, 16:10, 4:3, 21:9: the least room between any two parts, the health number, the map's place and the free ground | 5.2 px (that badge and its name, at 4:3) |
| The name over a badge one stack away, at every badge size of the panel (20 to 60) | 5.5 px of room |
| Lit part of a status ring against the band round it, on flat grass, dark and snow | 12.3, 15.4 and 10.7 to 1 at least |
| Names of 58 kits on 16:9, 16:10, 4:3, 21:9 (`tests/hudsplit.test.ts`) | none touch; 31 of 464 rows are squeezed, none needs a first word cut |
| Text, screen edges, map place, free ground on those shapes and at 720p | 18 px or more at 1080p; nothing leaves the screen; the 206 px stay free |
| The states of an action in grey | the two most alike, ready and in use, differ in 4.9 % of the tile's pixels |
| Flashes | at most 2 in a second (health turns critical) |
| The HUD's own work a frame (`?perf=1`, Charmander running and firing for 6 s, two runs each) | 0.1 ms median, 0.3 ms at most (at HC) |
| Maximum health, white on snow | 3.7 to 1; with the panel's "Darker shadow behind maximum health" 7.6 to 1. Off, as in the mockup |

**The free space** (the same with the bigger badges; `npx tsx scripts/hudspace.ts`: 58 heroes in the sim with the game's camera, a level view)

| | Body behind health | Body behind actions | Ring behind health | Ring behind actions | Heroes it ever happens to |
|---|---|---|---|---|---|
| standing | 0.0 % | 0.0 % | 5.2 % | 12.1 % | 7 |
| running | 0.0 % | 0.4 % | 5.2 % | 12.1 % | 8 |
| backing off | 0.0 % | 0.0 % | 5.2 % | 12.1 % | 7 |
| dashing | 0.0 % | 0.3 % | 5.2 % | 12.1 % | 10 |
| jumping | 0.0 % | 0.0 % | 4.0 % | 7.2 % | 11 |
| attacking | 0.0 % | 0.8 % | 5.2 % | 12.1 % | 8 |

The body is almost never behind a group. The ring is, all the time, for the smallest heroes: it has one size for every Pokémon (F346), and their
camera stands close. The ring is wider than the free ground for 11 heroes: Tynamo by 199 px, Magnemite 96, Azurill 85, Litwick 63, Togepi 47,
Pichu 44, Caterpie 28, Marill 26, Diglett 6, Geodude 6, Pikachu 4. The script leaves out the picture's added sway, and the game draws the body up
to about 45 px higher than the script does.

## 1. What the owner asked (2026-12-30)

- "Keep the HP and stamina bars at the bottom centre of the screen." "Keep the move cards in the bottom-right corner for now."
- "Position the player's status indicators above the HP bar." On their look: "I kinda like the existing look feel of the
  status indicators stuff we have just the positioning maybe need to change".
- "Keep HP as the largest bar, with stamina directly beneath it." "Reserve a thinner row beneath stamina for a potential
  future Ultimate or Break charge. Its final representation is still undecided."
- "Players should be able to see their Pokémon, ground indicator, and immediate surroundings clearly." "Use a general
  solution rather than individual species-specific fixes." "Keep the HUD in a consistent screen position across the roster."
- "Keep HP and stamina as continuous bars." "Use clear, subtle division marks". "Ensure that any division marks remain
  consistent with the actual resource costs."
- "The HUD should remain visually quiet during normal gameplay while communicating important resource changes effectively
  through peripheral vision."
- "The bright white backgrounds appear to draw attention away from more important resource information."
- "Use a continuous stamina bar for this iteration without committing to that representation permanently."

## 2. The layout

One unit is 1 % of the screen's height (10.8 px at 1080p). Every number is a starting value.

| Part | Place | Size |
|---|---|---|
| Health bar | centred, 5 units over the bottom edge | 40 × 2.4 |
| Stamina bar | directly beneath, the same width | 40 × 1.5 |
| Charge row | beneath stamina; drawn only once the game has a full charge | 40 × 0.8 |
| Health number | left of both bars | 4.4 tall |
| Dash and Guard lines (key and name) | right of both bars; each shows only if the Pokémon has the action | text 1.8 |
| Status row | above the health bar, from the bar's left edge to the right, sorted by rank | badges 3.15 (34 px) |
| Shield indicators | left of the first badge, over the health number | as docs/STATUS.md R42 |
| Move cards | the bottom-right corner, as today | 7.2 |
| Action prompt (Evolve, later Break) | above the move cards, as today | text 1.9 |

- Nothing else moves. Nothing is drawn round the crosshair except what docs/STATUS.md R41 and task TW4 put there.
- The Reflex plate and the health plate of the corner console go.

## 3. The Pokémon and the HUD: one rule for every body

**The problem.** Measured with the new camera (preset 9, branch `feat/tw3-p-camera` at 40279bc) on the 58 heroes at 16:9:
standing, running, backing off, dashing, jumping and attacking. "Behind the bars" means lower than 92.6 % down the screen.

- 15 heroes have their feet behind the bars in more than 10 % of the frames. The lowest are Charmeleon, Eelektrik, Chikorita,
  Eelektross, Salamence, Corviknight, Hariyama, Squirtle and Tauros.
- Charmeleon and Eelektrik put their feet under the bottom edge of the screen. That happens with no HUD at all (F345).
- The ground ring is 0.72 m for every Pokémon (`src/render/signalfill.ts`), so it is far wider than a small Pokémon. It
  reaches behind the bars in 59 % of the frames. A ring sized to the body would in about 28 % (F346).

**The options, on the same run** (a level view; standing, running, backing off, attacking):

| Option | Frames with feet behind the bars | What it costs |
|---|---|---|
| The camera as it is | 13.9 % | |
| Camera farther back for everyone (3.15 to 3.75 sizes) | 0.5 % | every Pokémon 18 % smaller |
| A wider view (63° to 70°) | 2.9 % | everything 12 % smaller |
| The head nearer the crosshair (5° to 3.5°) | 10.8 % | less room to aim, little gained |
| The picture raised by 5 % of the height | 3.1 % | the crosshair stands at 45 % of the height |
| Camera farther back only where the feet are too low | about 0.3 % (worked out) | 20 heroes smaller, Charmeleon by 23 % |
| **Raised by 5 %, then farther back only where the feet are still too low** | **about 0 % (worked out)** | the crosshair at 45 %; 8 heroes smaller, Charmeleon by 12 %, most by 6 % or less |

**The starting choice:** the last row, and a ground ring that follows the body's footprint.

- *Raising the picture* shifts the projection, not the view's direction. The crosshair moves with it and stays on the camera's
  own axis, so aiming and every shot stay exactly as they are.
- *The feet rule* is one rule for every body: the camera stands far enough back that the feet of the running pose stay above
  the bars. It reads the body's measured outline, never its name.
- Both are values on the testing panel. A raise of 0 and the feet rule off give the camera as TW3-P ships it.
- *Not solved, by nature:* when the player looks up steeply, the camera swings under the Pokémon and its feet leave the
  picture (all 58 heroes at 20° up). The HUD does not change that.

## 4. The bars

- **Both drain smoothly.** What was just lost stays bright for about 0.3 s, then shrinks away over about 0.3 s.
- **Health marks:** three short marks at a quarter, a half and three quarters. The number stays the exact value.
- **Stamina marks:** full-height marks, each one dash's price from the last, counted from the empty end. They are worked out
  from the price, never drawn by hand. Full 12 and price 4 give two marks. A price that does not divide the bar leaves a
  shorter last part. A Pokémon that cannot dash uses the price to start a Guard.
- **Too little stamina to dash:** the fill turns striped. A Pokémon that cannot dash uses the price to start a Guard.
- **The Dash line and the Guard line dim on their own**, each by its own price. So the bar says how much is left and the lines
  say what it buys.

## 5. The signals

Quiet by default: nothing moves while nothing changes. Each signal is a change of light or shape first; colour only
supports it. The times are starting values.

| Moment | Signal | Time |
|---|---|---|
| Damage | the lost part stays bright, then shrinks; the bar gives one small kick, only for a loss of at least 5 % of full health | 0.6 s |
| Health falls to 20 % | the bar turns red with a double outline and the number turns dark on light (today's grammar); two pulses, then it holds still | 0.8 s, then steady |
| Stamina spent | the spent part shrinks away | 0.6 s |
| Dash or Guard pressed without enough stamina | the bar shakes once; its line is dimmed already | 0.2 s |
| Enough stamina again | the stripes go; the bar lights up once; the line comes back | 0.35 s |
| A stack is added to a status effect | its badge pops to 122 % and back | 0.2 s |
| A status effect is one stack away | the badge stays at 115 %, its ring turns amber (R44b), and it breathes about once a second | while it lasts |
| A status effect triggers | one flash, and its name for about 2 s (R44a, T2) | 0.4 s |
| A status effect runs | a solid ring that drains (R26, R44b) | while it lasts |

- At most one repeating signal at a time: the most urgent status effect that is one stack away.
- No signal flashes more than three times in a second.
- With the system's reduced-motion setting on, every state still shows. The movement does not.
- A sound with each signal is an option to try later. It is not part of HC.

## 6. The status row

- The look is the owner's pick of 2026-12-21 and does not change: solid icons, colour on the icon only, one round frame, 34 px,
  the shield (docs/STATUS.md R44b). The three groups (Major, Damage, Minor) share one room of 3 places, sorted by rank (R19, R20).
- The place changes. "Over your Pokémon, adaptive" (R44a, L2) was picked while the Pokémon stood to the left. With the centred
  camera that plate meets the crosshair for 56 of the 58 heroes. Your own plate is now the row above the health bar. Teammates
  and enemies keep their plates over their heads.
- The crosshair gauge for Majors (R41) meets the head of about half the heroes now. ST decides its place (F347).
- The row starts at the bar's left edge, because a centred row stands in front of the body as often and leaves the body's middle
  less clear. With the picture raised, the body is behind either row in about 13 % of the frames. A row that starts at the
  number's edge would be at 3 %; it is a switch.

## 7. The move cards

- A ready card: a dark, see-through face, a light icon, a light edge. Today's ready card is a near-white face.
- A card that is coming back: the icon fades, the seconds are large and white, and the edge sweeps round.
- A card that cannot be used: a dashed edge and a bar across it, as today.
- The console's rule "light means press it now" stays, on the icon and the edge instead of the whole face.

## 8. What rests on what

**Evidence** (a study or a measurement):

| Finding | Source | Used for |
|---|---|---|
| Players of a shooter look at the middle quarter of the screen 82 to 88 % of the time | [Kenny et al. 2005](https://mural.maynoothuniversity.ie/id/eprint/282/) | Health and stamina both stand about 14° from the crosshair; health was at 21.5° and stamina at 17° (24-inch screen at 60 cm, the picture raised) |
| Sight is sharper below the point of gaze than above it, and sharper to the sides than below | [Barbot, Xue and Carrasco 2021](https://pmc.ncbi.nlm.nih.gov/articles/PMC7794272/) (summary only) | Bottom centre rather than top centre |
| Away from the point of gaze, brightness and size carry; small text, small detail and colour do not | [Tilford 2016](https://gamedeveloper.com/design/perceiving-without-looking-designing-huds-for-peripheral-vision), an article that reviews the research | Stripes, dimming and size before colour |
| Movement makes a message at the edge of sight easier to notice | [a notification study](https://www.jstage.jst.go.jp/article/jje/57/3/57_119/_article/-char/en) (abstract only; not a game) | One short movement per event |
| Players escaped more often with a health number than with a health bar, though they preferred the bar | [Peacocke et al. 2018](https://www.yorku.ca/mack/ec2018.html) | The number stays beside the bar |
| Small, countable parts make a bar easier to estimate; large parts make it worse | [Wong and Ruchikachorn 2025](https://puripant.github.io/research/pattern-preprint.pdf) (charts, no time pressure) | Marks are worth trying. It does not settle three marks against eight |
| Sound still matters for health information when a visual cue is there | [Robb et al. 2017](https://econpapers.repec.org/RePEc:sae:simgam:v:48:y:2017:i:3:p:402-427) (abstract only) | A sound is a later option |
| More than three flashes in a second is a seizure risk | [WCAG 2.3.1](https://www.w3.org/WAI/WCAG21/Understanding/three-flashes-or-below-threshold) | The limit in section 5 |

**Convention** (other games do it; no proof that it is better):
- Valorant shows health and abilities at the [bottom centre](https://www.oneesports.gg/headline/valorant-beginners-guide-understanding-the-hud/).
- Battlerite puts its energy bar under the health bar. SMITE puts status icons directly above the player's bar.
- [Overwatch](https://overwatch.blizzard.com/en-us/news/patch-notes/live/2024/03/) put its healing effects above the health bar in 2024.
- Many games keep the lost part of a health bar visible for a moment.
- Deadlock shows an enemy's stamina on its health bar for a few seconds after use (reported). It is a way for an opponent to
  read stamina (docs/COMBAT_RESOURCES.md 3.4); HC does not build it.

**The owner's preference:** the place of the bars, the move cards in the corner, continuous bars, round badges, quiet cards.

**Assumptions that only play can settle:**
- Bottom centre is read better than the corner in this game. No study that compares the two in a shooter was found.
- The crosshair at 45 % of the height feels natural.
- Every time and size in section 5. No study of these signals in a game was found.
- The moves in the corner (22.5° away) are not missed during a fight.

## 9. Decision record (2026-12-30)

| Question, as asked | Answer, as given | Decided |
|---|---|---|
| Where do the moves go? | "1A" (they stay in the corner) | Section 2. Was recommended: one row with the bars. |
| Where do your own status icons go? | "2 — above HP" | Sections 2 and 6. Was recommended: left of the health number. |
| What do I write up? | "3A" (two tasks, the HUD first and then the stamina rules) | HC, then STM. |

## 10. The second round: a softer look, and places for later pieces (2026-12-30)

**Status: picked (the owner, 2026-12-30).** The mockup changed; no rule of stamina and no balance value did.

**The picks, as sent:** "Treatment: Open; Colours: Sage and mist; Move cards: Soft tiles; Inside a running status: Lighter, coloured
icon; Warnings: Medium; HUD scale: 85%; Bar width: Wide; Status icons: From the number; Dash and Guard: Key and name; Places kept: Show;
Where the map goes: Bottom left."

- docs/STATUS.md R44b stands: colour stays on the icon only.
- Wide bars at 85 % are 40.8 units long, the length of the normal bars at 100 %. The pick makes everything else smaller, not the bars.
- **Conflict:** at 85 % the small text is 16.5 px at 1080p, under the 18 px floor of docs/STATUS.md R44a and of HC's pass marks. Text
  needs its own floor, apart from the scale.
- With the picks, the owner asked for a study of the whole HUD that may replace this layout ("Do not assume the existing HUD layout,
  visual style, information architecture, or implementation is correct"). HC waits for it.
- *2026-12-30:* the study is docs/research/hud-study.md, a proposal. Its layout "one strip" would change "1A" of section 9.
- *2026-12-31:* the owner prefers another exploration's look and asks for a split: condition left, actions with stamina right, clear space
  under the Pokémon. The proposal is docs/research/hud-look.md. It would change these picks: soft tiles, status icons from the number, 85 %.

### What the owner asked

- "Refine the existing combat HUD mockup rather than redesigning it from scratch." "Make the HP bar visually dominant." "Keep stamina
  approximately half the height of HP."
- "Use softer, less saturated resource colours." "Reduce the prominence of white outlines and heavy borders." "Use consistent dark,
  neutral, slightly translucent backgrounds." "Reduce excessive animation, scaling, brightness changes, and glow effects."
- "Preserve segmented status buildup rings. Use continuous rings for active status duration when applicable." "Make accumulating and
  active statuses distinguishable through their interior appearance as well as their rings."
- "Prioritize the soft translucent tile direction." "Reserve space for the future charge indicator without displaying an empty
  placeholder."
- "Do not change the actual stamina mechanics or balance during this HUD refinement task."
- "this game eventually wil have minimap so need dedicated space for that ui element it will always be on, if this needs to be seperate
  task no problem"; "need to also consider things like objective or team etc".

### What the mockup compares

The recommended variant is first. The page's **Compare** view shows every variant of one control in all the situations.

| Control | Variants |
|---|---|
| Treatment | open (dark bars, no outline); a thin edge; one plate behind the number, the bars and the keys; the first mockup's look |
| Colours | sage and mist; ivory and slate; teal and sand |
| Move cards | soft tiles; framed; icons only |
| Inside a running status effect | filled with its colour, dark icon; a lighter grey, coloured icon; the same as while it builds |
| Warnings | medium; quiet; strong |
| Status icons | from the bar's left edge; centred; from the number's edge |
| Dash and Guard | symbol and key; key and name; symbol |
| HUD scale, bar width | 100 % (85 to 130 %); 40 units (32, 48) |

- **Sizes.** Health 40 × 2.9 and stamina 40 × 1.45, each with a dark margin round its fill. The top of the health bar stays at 7.4 units,
  so the feet rule of section 3 does not change. The charge row keeps its place under stamina and draws nothing.
- **What follows from the values:** the division marks and the stripes from the price in force; Dash, Guard and the moves from the price,
  the action the Pokémon has, and a running lock; the ring's parts from the number of stacks; the move's edge and number from its
  own cooldown. Healths, moves and cooldowns are the game's.
- **A fast move stays steady.** A move with a cooldown under 1.5 s shows only its edge going round. The main attack comes back in
  0.85 s for the middle hero (58 measured; 42 of them under 1.5 s), and a card that dims and counts at that rate would flicker in the corner all through a fight.
- **A status effect's badge is one element** from its first stack to its end, so its movement is never cut by an update.

### What the frames show

Looked at in stills, in a blurred view (the corner of the eye), in grey, and in three lights. Nothing here is a play result.

| | Normal play | Critical health | Too little stamina | Three status effects | Moves cooling down |
|---|---|---|---|---|---|
| Open | the quietest; covers 1.0 % of the screen | the red block reads when blurred | stripes and dimmed symbols | building and running differ in grey too | as the card style |
| Thin edge | almost the same as open, on grass and on snow | almost the same as open | as open | as open | as open |
| One plate | best for the number on snow; covers 2.1 % | the number reads best | as open | the row stands outside the plate | as open |
| First mockup | the white stamina bar is brighter than health | the loudest | strong | its rings are the only difference between building and running | white edges on every card |

- **Contrast** (WCAG ratio, day / dark / snow). Sage health on its bar: 5.5 / 8.5 / 4.7. Ivory: 8.1 / 12.5 / 6.9. Teal: 5.1 / 7.9 / 4.3.
  The critical red: 4.2 / 6.6 / 3.6. Sage on bare grass is 1.0, so the dark margin round the fill is what separates it from the ground.
- **Status icons.** Centred, they stand on the ground ring and the feet of Hariyama. From the left edge they touch one foot. A centred row
  also moves every icon when one arrives.
- **Icons only** is the weakest on bright ground: on snow a white icon has only its thin shadow to separate it.
- **The Guard symbol is a shield.** The status row has a shield too (docs/STATUS.md R42). Look for a mix-up in play (section 7.11 there).

### Places kept for later pieces

The game has none of these yet. Task HC draws nothing for them, but keeps their places free. Sizes are starting values in units.

| Piece | Size | Map bottom left (recommended) | Map top left | Map top right |
|---|---|---|---|---|
| Map, always on | 22 × 22 | bottom left | top left | top right |
| Your team | 22 × 11, or 20 × 6 beside the objective | top left | top centre, left of the objective | top left |
| Objective and time | 30 × 6 | top centre | top centre | top centre |
| Knock-outs | 26 × 11 | top right | top right | under the map |
| Evolve, later Break | 23 × 3.4 | above the moves | above the moves | above the moves |

- All three places for the map are about as far from the crosshair (22 to 23° on a 24-inch screen at 60 cm), so distance does not decide.
  Bottom left is recommended because nothing else is planned there and it balances the moves on the right.
- **Room.** At 16:9 and 21:9 no two pieces touch, at any scale and bar width of the mockup. At 4:3 pieces touch from 115 %, and at 16:10 at
  130 %. HC limits the scale or narrows the bars there.
- The design of the map, the team and the objective is its own task: ROADMAP row HM.
- *2027-01-01 (D83):* the map shows what the player knows, not what only the camera shows (docs/PERCEPTION.md, parked).

### What a pick would change

- **"Filled with its colour"** changes docs/STATUS.md R44b ("Status colour on the icon only") for a running status effect. "Lighter,
  coloured icon" keeps R44b as it is.
- The picks replace the sizes of section 2, the marks and stripes of section 4 stay, and the signals of section 5 get the chosen strength.
