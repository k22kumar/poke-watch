# Status redesign: agency axes, capacity and the health-and-status plate

Status: **research** (2026-12-20, `/design`). Nothing in this file is decided. D59 (`docs/STATUS.md`) stays in force
until a later decision replaces it. The owner sent this redesign to a separate grilling session (section 6). Its
result is the D60 proposal: [status-d60.md](status-d60.md). D60 was recorded on 2026-12-21: docs/STATUS.md
section 7.

This file keeps the owner's proposal, the analysis of it, the evidence gathered and the owner's provisional answers,
so that the grilling session starts from them.

## 1. The owner's proposal (2026-12-20, verbatim)

> After reviewing the mockups, I like much of the current design, but I am starting to reconsider some of the
> underlying status mechanics. These changes may also affect the UI requirements.
>
> Instead of clearing all other major statuses whenever a major status is triggered, I want to explore a system based
> on independent axes of player agency.
> - Define status conditions according to which axis of player agency they restrict or remove.
> - When a condition removes agency along an axis, clear other competing conditions that remove agency along that same
>   axis.
> - While that condition remains active, prevent other conditions that remove agency along the same axis from being
>   applied.
> - Allow conditions that affect independent axes to coexist.
>
> Status durations should also vary according to the nature of the condition. For example, I am considering making
> poison a persistent or permanent condition. However, being poisoned should not prevent a Pokémon from being stunned.
>
> The restriction should be based on conflicting effects on player agency rather than simply whether a condition is
> classified as major.
>
> I am also considering limiting how many competing statuses a Pokémon can have at any given time.
> - Major status capacity: Experiment with a limit between 3 and 5. Start with 3 for initial playtesting.
> - Minor status capacity: Still undecided.
> - Combined status capacity: Potentially limit the total number of major and minor statuses to 5.
>
> When a new status is introduced and the applicable capacity has been reached, remove the oldest applied status and
> its accumulated buildup. Introduce the new status with fresh buildup.
>
> Keep these limits data-driven and easily configurable. These are experimental balance values, not finalized rules.
>
> I still need to determine how persistent or permanent conditions interact with the replacement rule.
>
> The intended benefits of this system are:
> - Reduce visual clutter and player cognitive load.
> - Simplify the amount of status information the UI needs to communicate.
> - Introduce additional opportunities for intentional counterplay.
> - Encourage coordination between teammates when applying status effects.
>
> For example, a player might intentionally allow another attack to hit them to displace an older status that was close
> to triggering hard crowd control. Similarly, teammates may need to coordinate their attacks to avoid unintentionally
> removing each other's accumulated status buildup.
>
> These are potential gameplay benefits that I want to explore through playtesting.

On the display, the owner (2026-12-20):

> I am considering moving the HP bar above the Pokémon's head to improve health visibility. I am also considering
> establishing a broader UI design principle: status information should be visually grouped near the corresponding
> Pokémon's health information.

> I think status information needs readable text labels in addition to icons. Icons are useful for quick visual
> recognition, but players should not be expected to memorize every status symbol to understand what is affecting them
> or another Pokémon.

> I particularly like the round badges used to display statuses above other Pokémon. They are visually appealing and
> give the status display a distinct identity. I would like to preserve this circular design when exploring
> alternative UI layouts.

### Picks from the first mockups (`docs/tasks/status-display/mockups.html`)

| Element | Pick |
|---|---|
| A. Control gauge | A1, icon and cells |
| Gauge distance below the crosshair | 4.5 % |
| B. Player status lanes | undecided ("not yet satisfied") |
| C. Lane placement | undecided |
| D. Target status strip | D3, round badge |
| E. Colours | E1, console neutral |
| F. Icon style | F2, line |
| G. Group shapes | G2, one shape |

## 2. Provisional answers (2026-12-20)

Given in `/design`. The owner then sent the whole redesign to a grilling session, so treat each answer as a starting
position, not a decision.

| Question | Answer |
|---|---|
| While an enemy is Silenced, can your team's Stun land? (Stun also needs the moves axis.) | "I think broader should replace tho i think in general maybe this new status idea is bit too big and worth re thinking the whole thing again go through in a seperate grilling session in fresh chat to really go through this whole thing and think things through espeically all the axis how many there are if it makes sense etc" |
| How do Burn and a persistent Poison count against the room of 5? | "Outside the room (Recommended)": damage statuses take no room and are never pushed out. |
| When the room is full, can a running status be pushed out? | "Build-up only (Recommended)": only statuses still building can be pushed out. If every place holds a running status, the new status is refused. |
| Which status is the "oldest"? | "Last stack": each new stack makes a status young again. This was against the recommendation ("First stack"). |

## 3. Analysis

### 3.1 A working axis model

This model was used to test the proposal. It is not a decision. The number of axes and what each one covers is the
first grilling question.

| Axis | What it covers |
|---|---|
| Move | Walking, dashing, jumping |
| Moves | Moves and abilities |
| Attack | The basic attack |
| Sight | Seeing the world |

| Status (D59 starter set) | Removes | Only limits |
|---|---|---|
| Stun, Sleep | Move, Moves, Attack | |
| Silence | Moves | |
| Root | Move | |
| Blind | Sight | |
| Slow | | Move |
| Confusion | | Aim, Move |
| Burn, Poison | nothing (damage) | |

### 3.2 What follows, and the risks

1. **Root becomes a competing status.** It removes movement, so it competes with Stun. If "major" now means "removes
   an axis", Root counts toward the major capacity. D59 answer 4 made Root minor.
2. **A narrow remover against a broad one.** Silence and Stun share the Moves axis. The proposal as written blocks the
   Stun while Silence runs. The owner's provisional answer is that the broader one replaces the narrower one. Either
   way the display must tell the attacker what happened to the hit: a blocked or a replaced badge at the spark.
3. **Lock chains.** Removers on different axes coexist. Root, Silence and Blind together leave only the basic attack
   and no sight: close to a Stun, but longer, and outside the rule that limits Stun. A major capacity of 3 allows
   exactly this. D59's safe window (S8) would need to work per axis: after an axis is freed, it cannot be removed
   again for a short time.
4. **Durations by kind fit the meter clock.** S3 already makes the meter the clock, so each status can drain at its
   own rate. A persistent Poison drains at rate 0 and ends by a cleanse. Poison removes no axis, so it never blocks a
   Stun.
5. **Two capacities make "next out" unpredictable.** A new major with the majors full pushes out the oldest major. A
   new minor with the room full pushes out the oldest status of any kind. What goes next depends on what hits next, so
   the display cannot mark one status in advance. The layout page marks only the combined room's "next out".
6. **"Oldest" means the least recently stacked** (provisional). A status under steady pressure stays young and is
   rarely pushed out. This lowers accidental erasure between teammates. It also weakens the owner's counterplay example
   (taking a hit to push out a near-full Stun), because a Stun that is being fed stays young.
7. **Caps that push out the oldest have failed before** (section 4.6). In both known cases the cap was on damage
   debuffs in large groups, and players fought over the room. Here teams are small and statuses are few, but
   teammates erasing each other's build-up is the known way this fails. Count it in the playtest.

### 3.3 What D60 would change, if adopted

- `docs/STATUS.md`:
  - S5 (the groups);
  - S6 (the race and grace);
  - S8 (the safe window, per axis);
  - section 2 (an axis column, Root's group, Poison's duration);
  - section 3 (the gauge's leader rule with several axes, the lanes, the target strip, the data contract: age order,
    axes, room, "next out", blocked);
  - section 6 (the pass marks).
- The D59 note at M8 in `docs/ELEMENTS.md`, the "Status conditions" row in `docs/DESIGN.md` and the D59 entry in
  `docs/ROADMAP.md`.
- Moving own health over the head changes the console layout (`docs/tasks/hud-redesign.md`, layout 2 "Right
  console").
- Enemy health and badges over the body are marks under `docs/VISIBILITY.md`: they hide with the body, and T2's
  visibility policy covers them.
- Not affected: code and tests (nothing is built); row ST (queued, no brief yet); running tasks (none).

## 4. Evidence

Tags: **EMPIRICAL** (a study), **PRACTICE** (what shipped games do), **OPINION** (a designer or player view). About
half the sources refused automated fetching. A claim marked "(snippet)" rests on a search result, not the page.

### 4.1 Own health over one's own head

- PRACTICE: League of Legends shows both: a green bar over your champion and health in the HUD.
  https://wiki.leagueoflegends.com/en-us/Health
- PRACTICE: Battlerite shows your health over your hero's head (a 2017 guide).
  https://www.gamepressure.com/battlerite/user-interface-and-controls/z19611
- PRACTICE: Smite 1 (Player Bar, bottom centre), The Division 2 (bottom right) and Monster Hunter Wilds (auto-hiding)
  use a fixed HUD. https://smite.fandom.com/wiki/HUD (snippet);
  https://www.gamepressure.com/tom-clancys-the-division-2/armor-and-health-points/zbc170;
  https://game8.co/games/Monster-Hunter-Wilds/archives/481374 (snippet)
- PRACTICE: Splatoon 3 update 11.0.0 (January 2026) added bars over opponents and damaged teammates.
  https://www.nintendolife.com/news/2026/01/surprise-splatoon-3s-first-update-of-2026-has-added-health-bars
- EMPIRICAL: Peacocke et al. 2018, Entertainment Computing 26:41–58. "No one display type… universally best." A number
  on the HUD was best for health; "position mattered less than visualization"; in-world bars near the centre did only
  moderately. https://www.yorku.ca/mack/ec2018.html
- Measured in this project: layout 4 "Partner plate" in `docs/tasks/hud-redesign.md` put health 6° to 16° from where
  the player looks, against 13° for the console. Its risks: a moving readout, and it sits where far enemies appear on
  the left.
- Not verified: own-health placement in Pokémon UNITE, Paladins, Fortnite, Dota 2 and Deadlock. No developer statement
  on overhead versus fixed own health was found.

### 4.2 Status beside the health of the Pokémon it is on

- PRACTICE: League's "Show Loss of Control UI" shows crowd control above champion health bars.
  https://wiki.leagueoflegends.com/en-us/Settings?oldid=3766659
- PRACTICE: Deadlock shows status effects over an entity's health bar, as a body overlay, or not at all.
  https://deadlock.wiki/Status_Effects
- PRACTICE: Dota 2 7.39 describes an "overhead status system". https://steamdb.info/patchnotes/4088196 (snippet)
- PRACTICE: Smite 1 shows your buff and debuff bars directly above your Player Bar. https://smite.fandom.com/wiki/HUD
  (snippet)
- PRACTICE: Pokémon UNITE shows a status symbol above the Pokémon's HP bar.
  https://gamewith.net/pokemon-unite/article/show/29993 (snippet; the page now returns 404)
- PRACTICE: mainline Pokémon shows SLP, PSN, PAR, BRN and FRZ in older games, and since Generation III a Pokémon has
  one major status at a time. https://pokemondb.net/glossary; https://serebii.net/games/status.shtml. Which generations
  place the tag beside the HP bar is not verified.
- Textbook: the proximity compatibility principle (Wickens and Carswell 1995), already principle P3 in
  `docs/tasks/hud-redesign.md`.

### 4.3 Icons with names

- EMPIRICAL: Wiedenbeck 1999, Behaviour & Information Technology 18(2):68–82. In the first session, labels and icons
  with labels were best; icons alone were slower and drew more help requests. By the second session, icons alone had
  closed much of the gap. Abstract only. https://scilit.com/publications/69a8ee4f1d6cf726a650945daf8a929a
- OPINION: Nielsen Norman Group (Harley 2014): show a text label beside an icon, at all times; do not rely on hover.
  https://www.nngroup.com/articles/icon-usability/
- Not verified: any game that shows a status's name when it is first applied.

### 4.4 Proximity and attention

- EMPIRICAL: Green and Bavelier 2003, Nature 423:534: action-game players have a wider useful field of view.
  https://pubmed.ncbi.nlm.nih.gov/12774121/
- No eye-tracking study of missed HUD elements in games was found.

### 4.5 Crowd-control categories

- PRACTICE: World of Warcraft. Categories (roots, stuns, incapacitates, disorients, silences, knockbacks, disarms) run
  independently. Effects of one category share diminishing returns (50 %, then 25 %, then immune; the page also
  contradicts itself on the count). https://warcraft.wiki.gg/wiki/Diminishing_returns
- PRACTICE: League of Legends. "Forced action effects override each other." Tenacity shortens most crowd control.
  https://wiki.leagueoflegends.com/en-us/Types_of_Crowd_Control; https://wiki.leagueoflegends.com/en-us/Tenacity
- PRACTICE: Dota 2. A new stun from the same group refreshes the old one instead of adding to it.
  https://dota2.fandom.com/wiki/Disable (snippet)
- PRACTICE: Smite 1. Hard crowd control has diminishing returns over 15 s. Soft crowd control is outside it.
  https://dignitas.gg/articles/smite-mechanics-diminishing-returns
- No game was found that blocks a broader status while a narrower one on the same axis runs.

### 4.6 Caps that push out the oldest

- PRACTICE and OPINION: World of Warcraft. Vanilla capped debuffs at 8 per target, and a new debuff displaced the
  oldest. Patch 1.7 raised the cap to 16; patch 1.11 added priorities; The Burning Crusade raised it to 40; Wrath of
  the Lich King made it effectively unreachable. Raids policed debuff slots with addons. A developer (Tigole): "We're
  not currently satisfied with the debuff limit."
  https://www.engadget.com/2012/11/09/wow-archivist-the-long-fight-for-debuff-rights/
- PRACTICE and OPINION: Guild Wars 2. With a 25-stack cap, players were "constantly fighting for room". ArenaNet
  (2015) raised it so high that players would not notice it. https://www.guildwars2.com/en/news/combat-changes-dotsanddashes/

### 4.7 Build-up shown on screen

- PRACTICE: Deadlock. Build-up shows as round icons above the target. It decays after 2 s without hits, at 20 % a
  second. https://deadlock.wiki/Build-Up
- PRACTICE: Sekiro. The enemy's posture bar sits just below its health; yours sits at the bottom.
  https://support.activision.com/ko/sekiro/articles/sekiro-shadows-die-twice-game-mechanics
- PRACTICE: Elden Ring shows a build-up bar for yourself. Its screen position is not verified.

## 5. The layout exploration (`docs/tasks/status-display/layouts.html`)

The page keeps the picks of section 1. It uses one plate for every Pokémon: a health bar with a single row of round
badges. Your own row is in age order, oldest on the left. The oldest status carries a "next out" mark when the room is
full. Damage statuses sit apart, behind a divider. Eight moments show the proposed rules; they predate the provisional
answers of section 2 (for example, moment 7 shows Stun blocked by Silence).

The main simplification: **with a room of 5, the three lanes are not needed.** One row in age order shows what the
push-out rule needs: how full the room is and what goes next.

| Layout | Seen in the renders (headless, 1920 × 1080) |
|---|---|
| L1 Console sockets | Fixed and safe, next to the health number. The Evolve prompt must move. It is a blur in the corner of the eye. |
| L2 Over your Pokémon | One identity with the enemy plates. The health bar's length still reads in the corner of the eye; the tags do not. In the wide view it moves with the body and sits over the sky. A large body can push it to the top edge. |
| L3 Under the gauge | Nearest the eyes, but it crowds the aim area and covers near ground. |
| L4 Ground ring | Health as the ring around your Pokémon, badges along its edge. The most distinctive, but far from the eyes; grass and terrain will hide it, and in the wide view the badges collide with the body. |

| Names | What it does |
|---|---|
| T1 Short tags | A three-letter tag under each badge (STN, PSN…), as in older Pokémon games. |
| T2 Name on arrival | The full name shows in a pill for about two seconds when a status arrives or triggers. |
| T3 Tags and name on arrival | T1 and T2 together. |
| T4 Full names | The full name under each badge, always. |

The recommendation given to the owner, for the first playtest: L2, T3, H1 (keep the console's health number as the
exact readout), empty sockets shown. L1 is the fallback. Removers stay on the crosshair gauge (A1) in every layout.

## 6. For the grilling session

Settle these, then write the result as a D60 proposal for `/design` to record:

1. How many axes there are, and what each one covers (section 3.1).
2. Whether "major" means "removes an axis", which would make Root major.
3. Whether a limiting status (Slow) competes with a removing one on the same axis (Root).
4. A broader remover against a narrower one: block, replace (the provisional answer), or build and wait.
5. Lock chains across axes, and whether the safe window works per axis.
6. One capacity or two, and how the display shows "next out" when there are two.
7. "Oldest" as the least recently stacked (provisional), against the owner's counterplay example.
8. The minor capacity.
9. Teammate erasure: whether the WoW and Guild Wars 2 history (section 4.6) applies, and what the playtest counts.
10. The display questions that follow from the answers: L, T, H and S on the layout page, and the moments that must
    change.
