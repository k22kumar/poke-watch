# The combat HUD (D68)

Where the player reads health, stamina, status effects and moves in a fight, and how each one signals a change.

**Status: hypothesis (`/design`, 2026-12-30). Nothing here is built.** Task HC builds it behind a flag. The rules that spend
stamina are docs/COMBAT_RESOURCES.md and task STM. The rules of the status effects are docs/STATUS.md.

The mockup: [docs/tasks/combat-hud/index.html](tasks/combat-hud/index.html). It has buttons for a hit, a dash, a Guard, a
move and a status effect that builds up. Its colours, icons and sizes are placeholders.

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
