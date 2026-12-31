# HUD study: what players need to know, where, and in which look (2026-12-30)

**Status: a proposal (`/design`). Nothing here is built and no decision is taken.** The owner asked for a design of the whole HUD that may
replace the layout of D68. *2026-12-31: the owner finds this look bland; docs/research/hud-look.md replaces sections 5 and 6 (layout, look).* The decided parts so far are in docs/COMBAT_HUD.md. The prototype:
[docs/tasks/combat-hud/index.html](../tasks/combat-hud/index.html).

**The proposal in five lines**
1. Amounts live at the bottom centre. The crosshair shows only what just changed, for less than a second, and is otherwise empty.
2. Everything the player can press stands in one strip: Dash, Guard, the moves, and later the big charge. Today the moves are in a corner.
3. The first gaps to close are not in the corners: where damage came from, a hit mark, an enemy's health, and why a press did nothing.
4. One shape has one meaning: a circle is a state, a square is an action, a bar is an amount, an arc is a direction, a diamond is a place.
5. No layout is proven. A 48-second glance test in the prototype compares them on the owner first; then play decides.

How far to trust a line: **[built]** read in the code; **[study]** a controlled study; **[standard]** a published guideline; **[practice]**
what shipped games do or say; **[idea]** this study's own reasoning, untested.

## 1. Audit

**What works.** `src/ui/hudmodel.ts` is a pure model with tests, separate from the drawing (`src/ui/hudconsole.ts`). HUD sizes follow the
screen's height. The states of a move differ by shape, not by colour alone. [built]

**What the player is not told today** [built]

| Missing | Now |
|---|---|
| Where damage came from | The whole edge flashes for 0.18 s. The sim's event carries the player's place, not the attacker's (F351) |
| A hit landed | Only a damage number (task TW6 is planned) |
| An enemy's health | Nothing (planned in docs/STATUS.md 7.9) |
| Why a press did nothing | A refused dash, Guard or move is silent (F352) |
| That you are down, and for how long | No countdown; by reading the code, the move tiles still look ready (F353) |
| How long an effect lasts | A text chip with no time |
| Anything by ear | Every combat sound is an empty stub, so no warning has a second sense yet |

**The look.** There are two unrelated styles [built]:
- Menus: cream boxes, a slate frame, a pixel font, fixed sizes of 8 to 26 px, most of them 16 px or less.
- The fight HUD: dark plates, a system font, sizes that follow the screen.
- One stylesheet holds 124 distinct colours, about 20 named values, 17 fixed text sizes and about 20 corner radii. Red means low health, a
  blocked shot and damage today, and will mean "on target" (D66).

## 2. What the player needs to know

"Now" = noticed within a second, without looking away. "Glance" = found in one look. "Between" = between fights.

| Information | The decision it serves | How soon | How exact | Where it goes |
|---|---|---|---|---|
| Can my shot hit this | fire or move | now | yes or no | crosshair shape (TW4) |
| Did I hit; is it down | stay or switch | now | yes or no | crosshair, a moment |
| Where am I hit from | turn, dash, Guard | now | about 45° | arc round the crosshair, a moment |
| An attack is coming | dash, Guard | now | when and where | in the world (built signals), later sound |
| Can I dash or Guard | defend | now when it changes; glance otherwise | how many are left | stamina bar and its marks; crosshair when it runs out or is refused |
| My health | stay or leave | glance; now at critical | a number at critical | bar and number; crosshair once at critical |
| Is a move ready | attack | glance | ready, or whole seconds | action strip |
| Why did nothing happen | wait or change plan | now | the reason | crosshair, a moment |
| A status effect on me: building, one away, running | avoid, cleanse, wait | glance; now at one away and at the trigger | stacks, time left | status row; crosshair at the change |
| The target's health and status | finish, set up | glance | rough | over the target, full only for the focused one (R40) |
| The big charge (Ultimate, Break, evolving) | plan a big play | glance | ready or nearly | the last action in the strip |
| Water, lava, a fall | get out | now | seconds | the world, plus a moment at the crosshair |
| Teammates up, hurt, ready | help, push, leave | glance | rough | team list; over their heads |
| Both teams: who is up | push or wait | glance | a count | beside the clock |
| Objective, time, score | where to go | glance | a number | top centre; a diamond in the world and on the map |
| Map | route, flank | between | position | bottom left |
| Knock-outs | update the count | between | names | top right, a few seconds |
| Candy, growth, build | choose a path | between | exact | on a held key |
| Which key does what | learning | between | exact | on each action |

**Merged:** the objective, the clock and who is up are one piece. The full charge is an action like the others, so it needs no bar of its
own. A cooldown, a price and a lock are three reasons for one state, "not now".
**Left out:** level and experience as numbers in a fight; a warning that an enemy is near (rejected before: nothing reveals an enemy
because it is near); a permanent landing circle (D66).

## 3. The evidence that decides something

| Finding | Kind, and how well it fits | What follows |
|---|---|---|
| A planned look takes about 0.2 s to start, a few hundredths to travel, and about 0.25 s to read ([review](https://pages.ucsd.edu/~bkbergen/cogs200/Rayner-Bartlett.pdf)) | study; basic vision, not games | Every look down costs aim. Do not require one for "can I dash" |
| At the edge of sight, small movements are noticed; colour and shape changes often are not ([Bartram 2003](https://www.interruptions.net/literature/Bartram-IJHCS03-BW.pdf), [Gutwin 2017](https://doi.org/10.1145/3025453.3025984)) | study; a still background, so weaker in a game | One short movement per change, in place |
| Icons at the edge of sight cannot be told apart unless they are widely spaced, whatever their size ([Pelli 2008](https://www.cns.nyu.edu/~david/courses/perceptionGrad/Readings/Pelli-NatNeurosci2008.pdf)) | study; strong | Nobody will read *which* status is one away from the corner of the eye. Say it at the crosshair |
| Information near the aim point saves looking, but clutter hides the unexpected; dimming it helps ([Fadden 2000](https://doi.org/10.4271/2000-01-5542), [Wickens 1998](https://rosap.ntl.bts.gov/view/dot/40472)) | study; pilots | The crosshair stays empty by default |
| Things used for one decision belong together ([Wickens and Carswell 1995](https://doi.org/10.1518/001872095779049408)) | study; strong as a rule | All actions in one place |
| Shooter players acted on a health threshold far better with a number (best 76 %) than with a bar (about 47 %), yet preferred the bar ([Peacocke 2018](https://www.yorku.ca/mack/ec2018.html)) | study; the right genre, but the task was an exact threshold, not a rough look | Keep both |
| Counting is quick up to about four parts ([Trick 1996](https://visionlab-psych.sites.olt.ubc.ca/files/2015/06/36_Trick_etal_DP96.pdf)) | study; when looked at | Three dashes read at once. Five stacks need the "one away" sign |
| Taking key information off the screen cost kills and enjoyment, with no gain in immersion ([Caroux 2023](https://hal.science/hal-03681361/document)) | study; League of Legends | Health, stamina and actions never hide |
| Text of at least 18 px at 1080p; contrast 4.5 to 1; never colour alone; at most three flashes a second ([XAG 101](https://docs.xbox.com/build/game-principles/accessibility/xag-deep-dives/xag-101-text-display), [102](https://docs.xbox.com/build/game-principles/accessibility/xag-deep-dives/xag-102-contrast), [WCAG 2.3.1](https://www.w3.org/WAI/WCAG22/Understanding/three-flashes-or-below-threshold.html)) | standard | Text has its own floor, apart from the HUD scale |
| Deadlock shows the parry's cooldown near the crosshair ([Valve](https://www.playdeadlock.com/cityneversleeps)); a day after the update it shrank and dimmed its overhead marks ([wiki mirror](https://deadlock.wiki/Update:September_30,_2026)) | practice | Defence belongs near the aim. Overhead plates stay thin |
| League of Legends gave "on cooldown" and "out of mana" different colours after player feedback ([repost](https://womentechmakers.blogspot.com/2015/08/league-of-legends-hud-update-fully-live.html)) | practice | "Not yet" and "cannot pay" must look different |
| Destiny 2 lost important effects off its list, then ranked them and capped the top ones ([Bungie, archived](https://destiny.bungie.org/bwu/504)) | practice | Three ranked places is the right idea |
| Missing team state is the complaint found in the most places (5), beside redesigns that came out too small or faint (5) | practice; forums and press | Who is up belongs on screen. The 85 % scale needs a check |

**No evidence was found** for: a best corner for the map; experts looking at the map more (two studies found no difference); a hiding HUD
that plays better; rings at the crosshair that read faster than bars; divided health bars that read faster. The web pages were read
through a tool that summarises, so check a quotation at its source before publishing it. One paper on eye movements and HUDs in shooters
(Caroux and Isbister 2016) could not be opened.

## 4. Principles, and which one wins

1. **The crosshair is for now.** Nothing stands there for longer than it takes to act on.
2. **Amounts have one home.** They never move, hide or change size, for any Pokémon.
3. **What you can press stands together.** Every action has one set of states.
4. **Quiet until it changes.** One change, one signal. A signal's strength follows its cost to the player.
5. **Say the reason.** A press that does nothing always answers.
6. **The world speaks first.** The HUD repeats a world signal only when missing it is unfair.
7. **Same information for everyone.** No setting reveals more; a setting may only change how it looks.

When they conflict: fairness, then seeing the fight, then speed of reading, then calm, then style.

**The contradiction in the middle.** A change must be near the aim to be noticed, and the aim must stay clear. Splitting it by *time*
resolves it: the amount stays below, and only the change appears at the crosshair. A second one follows: a message beside the crosshair
covers enemies. Directly under it stands the player's own Pokémon, which hides that view already. So the message goes there. [idea]

## 5. Three layouts

Angles are from the crosshair on a 24-inch screen at 60 cm, at the owner's 85 % scale.

| | A. Moves in the corner (D68) | **B. One strip (recommended)** | C. Around the crosshair |
|---|---|---|---|
| | ![A](../tasks/combat-hud/layout-corner.jpg) | ![B](../tasks/combat-hud/layout-strip.jpg) | ![C](../tasks/combat-hud/layout-aim.jpg) |
| Health / stamina | 14° / 14.5° | 14° / 14.5° | 14° / 3.5° |
| Moves | 22.9° | 17.4° | arcs at 3.5°, cards at 22.9° |
| For | familiar; the owner's earlier pick; the right corner balances the map | one look answers "what can I do"; the corner is free for later | stamina needs no look |
| Against | two looks for one decision | the bottom edge is heavier on the right; leaves the screen on 4:3 from 115 % | always in front of the fight; tiny arcs carry no icon; clutter risk |
| Room at 16:9 | full to 115 % | full to 130 % | full to 115 % |

**Why B.** Dash, Guard and moves answer one question, "what can I do now". The corner makes that two looks, and is the farthest place on the
screen. C buys speed for stamina only, and pays with a permanent object in front of every enemy; the moments at the crosshair give most
of that gain without the cost. This changes D68's first answer ("1A": the moves stay in the corner), so it is the owner's choice.

**Moments at the crosshair** (any layout):

| Moment | Shows | Time |
|---|---|---|
| Hit taken | an arc toward the attacker | 0.9 s |
| Hit landed / knock-out | four short ticks / the same, larger | 0.2 / 0.4 s |
| The last dash is spent | the action and how full its price is | 0.85 s |
| A press is refused | the action and the reason: price, seconds, or the status that locks it | 0.55 s |
| Health turns critical | the number | 1.1 s |
| A status is one away, or triggers | its icon with "1 more", or its name | 0.85 / 1.1 s |

One at a time; the newest replaces the last. Never for something that comes back: a move that is ready again stays in the strip.

![A hit from the right that turns health critical](../tasks/combat-hud/moment-hit.jpg)

## 6. The look

**Identity.** The world is pixel sprites on a clean, soft 3D ground. The HUD belongs to it through *shape*, never through decoration. Two
directions are in the prototype: **soft** corners (the owner's picks) and **pixel-cut** corners taken from the sprites. Pixel *numbers* fail:
in the game's font "3:12" reads as "3:18". Numbers stay plain in both.

**Shape has a meaning:** circle, a state on a body; square, an action; bar, an amount; arc round the crosshair, a direction; diamond, a place.
The shield is kept for axis protection (R42), and the Guard is written as a word, so the two are not confused.

**Colour has a meaning**, and never carries it alone:

| Name | Meaning | Start |
|---|---|---|
| ink / bed | text and icons / everything behind them | #edf0f4 / #0f131b at 74 % |
| health / stamina | your two amounts | #8cc698 / #b4c8d6 |
| danger | harm to you: critical health, a hit | #f08474 |
| soon | one step from changing | #e8bd6a |
| charge | the big action | #d9c58d |
| own team / other team | the colours of the player's team setting | as docs/RENDER3D.md "Signals" |
| status colours | on a status icon only (R44b) | per status |

"Danger" and the red of "on target" (D66) are both red. They never share a shape or a moment; TW7 checks them side by side.

**An action's states:** ready (bright icon); coming back (edge going round, whole seconds from 1.5 s); cannot pay (dimmed, the stamina bar
striped); locked (struck through); in use (brightest). **Text:** 18 px at 1080p at least, at every HUD scale; three sizes (text, number,
large number). **Movement:** four kinds only: drain, nudge, breathe, settle; none over 0.6 s except breathing; off with reduced motion.

**Contrast, measured.** Bars: docs/COMBAT_HUD.md section 10. Small text against the dark halo round it: 5.0 or more by day, 13 or more in
the dark, 3.7 to 4.9 on snow. Most of it misses the 4.5 standard there, so a snow map needs a darker halo or a bed behind text.

## 7. How to build it so it can change

Reuse what exists; add no framework.
- **Model:** `hudmodel.ts` stays the only reader of the sim. Actions become one list (`{icon, key, state, progress, seconds, reason}`), so
  Dash, Guard, three or four moves and the big charge are the same piece, whatever limits them.
- **Layout:** one table says where each piece stands and how it grows. A second layout is a second table, not new code.
- **Look:** the values of section 6 are named CSS values in one block. A piece never writes a colour or a time of its own.
- **Moments:** one list ordered by urgency, fed by sim events. It needs two events the sim does not give: the attacker's place on damage
  (F351), and a refused press with its reason (F352).
- **Settings:** HUD scale, text size, moments on or off, reduced motion, team colours. Free placement of every piece waits: no evidence
  was found on how many players use it, and it multiplies the testing.

## 8. How to find out if it is right

| Step | Who | Measures | Passes when |
|---|---|---|---|
| 1. Glance test (built, in the prototype) | the owner, each layout twice | changes noticed, time to notice, aim kept | B against A: no fewer noticed, and faster; aim not more than 3 points worse |
| 2. Play behind the flag | the owner, two sessions | the questions of HC | "I knew my health and stamina without looking down" |
| 3. Recorded fights | anyone | dashes and moves pressed while refused, per minute | fewer than with today's HUD |
| 4. New players | 5 or more | what each sign means, unprompted | 4 of 5 right for each |
| 5. Accessibility | script and eye | text, contrast, no colour, three flashes | every line of section 6 |

**Situations to cover:** all at once at critical health; three status effects with a lock; the largest and the smallest Pokémon; a white, a
dark and a busy ground; an enemy standing over the bars; down and waiting; water; 4:3 and 21:9; no colour; reduced motion.

The glance test has limits: one person, a still picture, known signals, and practice that helps whatever is tested last.

## 9. Order of work

| Order | Task | Rests on | Done when |
|---|---|---|---|
| 1 | HC, with the chosen layout, the named values and the action list | TW3-P (merged 2026-12-30); the owner's answers | HC's pass marks, and text at 18 px or more |
| 2 | Moments at the crosshair (new) | HC; the two sim events; with TW6's hit mark | every line of section 5's table shows and nothing else does; no replay moves |
| 3 | TW4, the crosshair's states | as queued | as its brief |
| 4 | STM, then the display part of ST (status, enemies' plates) | HC | as their briefs |
| 5 | Combat sounds for the same moments (new) | sounds exist | each "now" line of section 2 has a second sense |
| 6 | HM: clock, teams, objective, map | T1, T2 or G2b | its own design |
| 7 | One look for menus and HUD; settings for scale and text (new) | HC kept | no text under the floor; named colours only |

**Sure enough to decide now:** text floor; number beside the bar; nothing permanent at the crosshair; answering a refused press; the damage
arc; different signs for "not yet" and "cannot pay". **Needs the owner:** the layout; the corner shape; what enemies may know about you.
**Needs play:** the strip against the corner; whether the moments help or annoy; the 85 % scale; the raised crosshair.
