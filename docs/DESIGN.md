# Design ledger

What the game is meant to be, and where each mechanic stands. Task DL filled it on 2026-12-01 (`docs/tasks/DL.md`,
the record of the questions and answers is there). `/design` keeps it.

Rules for this file:
- Keep it to about 300 lines.
- Point to records. Never copy a number that lives in code, a test or another doc: name where it lives.
- Write the owner's words as the owner said them, with the date.
- A mechanic the owner has not played in its present form is **hypothesis** or **built-unplayed**, never
  **validated**.
- Change an entry's status only on the owner's word (`/design`, D21).

## Vision

The owner's words, 2026-12-01. The authoritative statement is `docs/VISION.md`: the pillars, the requirements, the
anti-goals, the working assumptions, the open decisions, the playtesting hypotheses and the records it puts in
question.

> **Be the Pokémon. Fight, grow, adapt and outsmart rivals in a living world that responds to what you are and what you
> do.**
>
> Players should feel like they are Pokémon fighting, surviving, cooperating, exploring and creatively using their
> natural capabilities within a living, reactive Pokémon world.
>
> Players should feel empowered to discover their own solutions, develop their own strategies and overcome unfavorable
> situations through mechanical skill, knowledge, creativity, cooperation and adaptation.

The owner's earlier short lines (DL, 2026-12-01) and how each difference with this statement was settled on
2026-12-01: `docs/tasks/DL.md` "Record".

## Status key

| Status | Meaning |
|---|---|
| idea | Heard, not yet examined. |
| hypothesis | Examined: the experience it should give is written down; not built. |
| experiment | Built behind a default-off flag, waiting for the owner to play it. |
| validated | The owner played it in its present form and kept it. |
| production | Validated, promoted: the flag is gone and tests pin its behaviour. |
| built-unplayed | Shipped or merged, but the owner has not played it in its present form. |
| played-changes | The owner played it in its present form and wants it changed (added by DL, 2026-12-01). What to change goes through `/design`. |
| parked | Kept for later; nobody works on it. |
| rejected | The owner decided against it. |
| superseded | Replaced by a newer entry or decision (named). |

## The owner's play verdicts (2026-12-01)

Asked by DL in game terms; the answers as given. The camera and the HUD verdicts are from 2026-11-28 (brief DL scope 2).

| Mechanic, as asked | Answer |
|---|---|
| Moving: running, jumping and the dash (one of the two Reflex charges), on the site or in the 3D view | Played it, want changes |
| Shooting: aiming at the crosshair, the main attack on left click, the two extra moves | Played it, keep it |
| Different Pokémon feeling different (Mewtwo hits harder and takes more hits than Caterpie; Tauros a little faster than Charmander) | Played it, want changes |
| Evolving: hold F, rooted and unhurt for about 2 s, full heal, next form; free on the range | Played it, keep it |
| The training range: dummies, walking and strafing targets, the terrace, the pond, no end, back after fainting | Played it, keep it |
| The Hold fight: defend a point against a raid party on a canyon map (special web address only) | Played it, keep it |
| Sound: the music that follows the fight and the real cries; attacks and hits silent | Played it, keep it |
| The camera (camera review) | "I don't want follow-through actually, and this camera system, as long as it is adaptive, universal, capable of being data driven, I want this to be our game's camera system permanently." (2026-11-28) |
| The HUD (the right console) | "Keep for now but not happy with it and will change later"; then "We will keep the new HUD UI/UX." (2026-11-28) |

What each verdict covers: the build the owner played. Until X1a that is the tile game on the site, or the 3D view behind
its flag (the camera and the HUD were played there). Neither the "want changes" answers nor the "keep" answers said
which build; a row notes it where the 3D form differs.

## The owner's play notes (2026-12-02)

The owner played the tile range and the 3D range (`?mesh=range`) on 2026-12-02. Each note is a short quote; the full
words are in the brief named. The owner's verdict on "the 3D range against the tile range" and the look picks (F156,
F171) are still open.

| Note | The owner's words (2026-12-02), in short | Went to |
|---|---|---|
| The ground aiming circle | "Remove the ground targeting indicator and review whether any associated targeting logic is still necessary." | AR |
| The camera in tight spaces: stairs between walls, inside the Pokémon or the ground, rock edges, going down into water | "The camera should maintain a stable and intuitive third-person perspective, including when moving through confined spaces and dashing near geometry." | CT |
| Sliding off rock edges | "It also feels like the Pokémon occasionally slides off the rock, although this needs further investigation." | EG |
| A half-hidden enemy disappears | "Obstacles should obscure only the portions of the target that are physically behind them." Decision: "Use natural hiding as the default. [...] Retain anti-peek as an optional, configurable rule". | VR, D26 |
| The old range felt smoother | "This is a subjective observation, not a confirmed performance regression." | SM |
| Pokémon a little faster; balance rules | "I feel that Pokémon should move slightly faster. However, rather than hardcoding new movement values, I want to be able to experiment with movement balance myself." Editing surface: "Plain rule file + live reload". | BR, D28 |
| Pokémon pass through each other | "All Pokémon should have physical collision and feel like solid objects in the game world." Decision: "physical collision by default [...] configurable and data-driven [...] Separate collision detection from collision response." | PC, D27 |
| The range's look (the G1c sheet, four variants) | "I don't really like any of them but d is the closest i sort of want but dont really like it much eiether." "The current 3D environment does not sufficiently reproduce the art direction established by the concept art. It resembles a gameplay blockout rather than the desired stylized natural environment." | Verdict: replace. EA1, then EA2 and EA3; D29 |
| How to split the work | "maybe should spawn seperate agents for each of these bugs or make these as seperate bugs so we make it focused" | One task per note group, each in its own chat (`/design`, 2026-12-02) |

## Systems

| System | Status | Rests on | Code | Pinned by | Decided in | Open questions |
|---|---|---|---|---|---|---|
| Heroes and kits (who is a hero; primary, two moves, Ultimate) | validated: the kit as played, a primary and two moves ("Shooting ... keep it", 2026-12-01); who is a hero and the Ultimate were not asked | one Pokémon per player; kits from the learnset | `src/rules/heroes.ts` (`heroKit`, `HERO_KITS`, `PROTOTYPE`, `FEATURED`, `KIT_TUNING`) | `tests/heroes.test.ts` | pivot §10 Q2, Q13, Q27, Q28, Q33–Q35; STATS_GROWTH_TARGET "Kit and gating"; docs/HEROES.md | Kit construction is open (docs/VISION.md §5.7, §13; §14 lists Q27 as a record in tension). The Ultimate is unbound. The kit-tuning pass (`KIT_TUNING`). The second move is filled only on the range (`hero.fillE`, docs/HEROES.md "Kit"); the target starts with the primary and the first move, and learns the rest in the dream shop. Branching lines (how a Breakthrough picks a branch, pivot §11). The heroes beyond the frozen trainer profile: docs/HEROES.md still names a habitat version bump, which D7 and D8 rule out (F150); on 3D maps it is a size-class question for G1a's rungs. |
| Stats (the canon curve, the physical and special channels, the speed band) | played-changes (2026-12-01) | power is real and paid for outside the fight | `src/rules/stats.ts`, `rules.hero` (`src/rules/defaults.ts`), `src/sim/combat.ts`, `src/sim/progression.ts` | `tests/stats.test.ts` | pivot §10 Q12/Q25, Q26/Q40, Q36, Q37; STATS_GROWTH_TARGET "Stats"; docs/HEROES.md | **Partly said (2026-12-02):** "I feel that Pokémon should move slightly faster", set through balance rules rather than new fixed values (the Balance rules row, BR). STATS_GROWTH_TARGET "Open playtest questions" 1 and 3. Speed's acceleration and Burst refill are not built. Enemies keep their own speed formula until the co-op wave (Q36). Power is an advantage but not the decider (docs/VISION.md pillar 4; §14 against STATS "Frame"). The fight-length targets are hypotheses (VISION.md §12, §14). |
| Growth (exp to Candy, the Breakthrough price, rest and the dream shop, Stake, Presence, streaks) | hypothesis; settled as direction (owner, 2026-12-01): a Pokémon earns Candy during the match and the player chooses when to evolve | STATS_GROWTH_TARGET "Growth", "Breakthroughs", "Rest and the dream shop", "Paying for power" | none (`sim/growth.ts` is named by Q31, not built) | none | STATS_GROWTH_TARGET; pivot §10 Q31, Q32; ROADMAP queue row 7; D6; docs/VISION.md §5.7 | The rest of kit and growth is open (VISION.md §13). The bigger prize for knocking out a stronger Pokémon (Stake) is one candidate tool to keep power from deciding matches, to test when growth is built (owner, 2026-12-01). Progression for a Pokémon that does not evolve (VISION.md §14). STATS_GROWTH_TARGET "Open playtest questions" 2, 4, 5, 7; its "Starting values" are assumed. |
| Balance rules (rules over Pokémon attributes that change per-Pokémon values) | built (BR, 2026-12-03), needs play: the shipped file has no rule on; direction set by the owner (2026-12-02, D28): a plain rule file with live reload, every Pokémon reached | D25 (general capability); tunables in `src/rules/` | `content/balance.txt`, `src/rules/balance.ts` (`BALANCE_PARAMS`), `src/rules/balancefile.ts`, `src/sim/balance.ts`; how-to docs/BALANCE_RULES.md | `tests/balance.test.ts` | D28; docs/tasks/BR.md | Selectors: species, type, evolution stage and family, body shape, size, weight, baby (from the generated lineage table, `src/content/lineage.ts`), the individual Pokémon. The owner's examples are probes, not balance decisions. Which Pokémon rules reach: answered, "Every Pokémon now" (owner, 2026-12-02). When a saved change applies: the owner's "decide later" (2026-12-02), now the file's `reload: now \| restart` line, shipped `now`, to settle after play. PC adds mass and resistance as parameters. |
| Evolution (the Breakthrough) | validated (the free range trigger, 2026-12-01) | STATS_GROWTH_TARGET "Breakthroughs" | `src/sim/evolution.ts`, `rules.evolution` | `tests/evolution.test.ts`; the Caterpie range scenario (`tests/fixtures/scenarios.ts`) | pivot §10 Q23, Q30, Q39 | The price (the Growth row). A non-evolver's burst count (STATS question 5; a no-op today). Branching lines (the Heroes row). |
| Controls: the button meanings | hypothesis (the target scheme); today's bindings were played but no verdict was asked | one meaning per button for every species | `src/input/bindings.ts`, `src/input/input.ts`, `src/ui/settings.ts` | `tests/controls.test.ts`, `tests/jumpcontrol.test.ts`, `tests/lookinput.test.ts` | CONTROL_SCHEME_TARGET (2026-11-16), amended by STATS_GROWTH_TARGET (2026-11-19); R6c (docs/CONTROLS.md) | **The records disagree** (list, no ruling): the target puts the two moves on Q and E, the Ultimate on R, Focus on right click, Down (rest) on Ctrl and three Burst pips; today's keys (docs/CONTROLS.md "Bindings") put Move A on right click and K, Move B on R, the Signature on Q, Guard on E, descend on V, with two Reflex charges; docs/HEROES.md "Kit" names the slots by the target's keys. Ctrl is kept off by default for browser shortcuts (docs/CONTROLS.md). |
| Aim and shooting | validated ("Shooting ... keep it", 2026-12-01) | the screen centre is the aim | `src/sim/aim.ts`, `src/sim/moves.ts`, `src/sim/combat.ts`; the ray from `src/render/rig3d.ts` | `tests/aim3d.test.ts`, `tests/beam3d.test.ts`, `tests/primaryfire.test.ts`, `tests/rig3d-aim.test.ts`, `tests/viewsight.test.ts` | THIRD_PERSON_IMPLEMENTATION Q1, Q2, Q7, Q8, Q10; WORLDGEN3D CL-Q10, CL-Q11 | The ground aiming circle goes (owner, 2026-12-02: "I expect aiming to behave like a conventional third-person shooter"; AR). The eye check (shots need sight from the eye) turns on at X1a (F51): the played form is without it. F132 (nothing nearer than the side offset can be under the reticle). Hero bots take the eye check when they move to the spatial path (X1a row). |
| Movement (run, jump, dash, Guard, Reflex; the body on physics in 3D) | played-changes (2026-12-01) | one shared body step for every Pokémon | `src/sim/locomotion.ts`, `src/sim/player.ts` (dash, Guard, Reflex), `src/physics/controller.ts` (3D) | `tests/locomotion.test.ts`, `tests/jumpcontrol.test.ts`, `tests/stepping.test.ts`, `tests/physics.test.ts`, `tests/combat.test.ts` | docs/LOCOMOTION.md; S1 O1–O9; I1b (docs/OVERHAUL_3D.md "Movement (I1b)"); D2 | **Partly said (2026-12-02, on the 3D range):** the Pokémon "occasionally slides off the rock" at edges (EG); "slightly faster", through balance rules (BR). Whether the 2026-12-01 answer was about the site or the 3D view. Two Reflex charges against the target's three Burst pips (Controls row). Climb, glide, flight, swim and dive in 3D are not built (the Traversal row). Mouse-look gaps parked (F14). |
| Traversal in 3D (flight, swimming and diving, burrowing, climbing) | hypothesis | docs/VISION.md pillar 1; WORLDGEN3D Q8–Q10 | none yet; capability data in `src/rules/traversal.ts` | `tests/traversal.test.ts` (the data only) | WORLDGEN3D Q8, Q9, Q10 (the Q-index names their tasks) | Flight is the owner's mechanic (Q8). Dive and burrowing after X1c. Size-dependent traversal is a universal rule: body size and capabilities decide which gaps, tunnels and hollows a Pokémon can pass; main routes stay open to every size (owner, 2026-12-03, D31 item 3). |
| Camera | validated (2026-11-28) | one rule frames every Pokémon from data | `src/render/rig3d.ts` (`rigLaw`), `src/rules/framing.ts` (`FRAMING.law`, `FRAMING.lawOf`), `src/rules/anatomy.ts` | `tests/rig3d.test.ts`, `tests/rig3d-aim.test.ts`, `tests/camlaw.test.ts` | docs/CAMERA.md "The game's camera"; docs/tasks/camera-review.md "The owner's decision"; CL-Q2 to CL-Q13 as amended; D4 | Confined spaces as a place to play (owner, 2026-12-03, D31 item 5): "Allow confined environmental spaces and adaptive third-person camera distance", clearance on primary routes and major combat areas, never geometry enlarged for the camera alone. Confined spaces (owner, 2026-12-02): a first-person moment on stairs between walls, the lens inside the Pokémon or the ground, rock edges, going down into water (CT). F121, F131, F132, F136; F138 (whether rooms may be smaller: a map rule). The tile camera retires at X1a (Rejected and superseded). |
| HUD | validated (2026-11-28), with "not happy with it and will change later" | the console clear of the Pokémon | `src/ui/hudconsole.ts`, `src/ui/hudmodel.ts`, `src/ui/reticle.ts` | `tests/hudmodel.test.ts` | docs/tasks/hud-redesign.md, docs/tasks/hud-console.md; ROADMAP rows HU | What the owner dislikes was never said (ask before changing it). Not built: detail levels, a Signature tile, a settings entry, the touch layout. The old HUD stays for the tile game until X1b (F139). |
| The training range | validated (the rules and targets as played, 2026-12-01) | a place to learn a Pokémon with no fail state | `RANGE` in `src/mods/index.ts`; `src/world/arenas.ts` `buildRange` (tile); `src/world/gen/` (the 3D range, G1a); `src/rules/targets.ts`, `src/sim/targets.ts` | `tests/range.test.ts`, the range scenarios (`tests/fixtures/replays.json`); 3D: `tests/meshrange.test.ts`, `tests/worldgen.test.ts`, `tests/rungs.test.ts`, `tests/thresholds.test.ts` | pivot §10 Q15–Q17; WORLDGEN3D Q22; D9, D15; F145, F146 | The 3D range is built-unplayed: G1a's world side and G1b's render side are built; the page opens it with `?mesh=range` (G1b). Its burning grass, breakable and timed-hazard stations are inert until I4 (D15); its cave station waits for Q4 (F102); its day and night wait for TD. The owner plays the 3D range before X1a (ROADMAP X1a, 2026-12-01). **The range as a habitat (owner, 2026-12-02, D25; concept: docs/reference/range-concept):** "It is cultivated wilderness belonging to Pokémon." The new layout is not final until the owner has evaluated the 3D range and movement (G1d, on hold); all 37 stations keep their functions. |
| Hold | validated (the tile Hold as played, 2026-12-01) | the T2 objective; one objective type among modular objectives (docs/VISION.md §5.6, §14) | `src/sim/modes/hold.ts` (`RAID_PARTY`), `src/sim/objectives.ts` | `tests/hold.test.ts`, `tests/habtac.test.ts`, the Hold scenarios | pivot §10 Q14, Q38; WORLDGEN3D Q11; D9, D13 | The 3D Hold (G2a, G2b) is hypothesis: River Gorge in layers. Hold leaves the game at X1a until G2b (D9). Easy for a ranged hero (F4). Title-hidden until T2. |
| Targets and the Raid party | validated (with the range and the Hold, 2026-12-01) | target sets, never spawn pools | `src/rules/targets.ts`, `src/sim/targets.ts`, `src/sim/enemies.ts`, `src/sim/placement.ts`, `src/rules/profiles.ts` | `tests/range.test.ts`, `tests/hold.test.ts`, `tests/roles.test.ts`, `tests/profiles.test.ts` | pivot §10 Q17, Q20; docs/SPAWNING.md | None open beyond the rows above. |
| Actors on the 3D stack (enemies on the navmesh and physics, bodies, the bot's probes) | built-unplayed | D1, D2 | `src/sim/enemy3d.ts`, `src/nav/`, `src/physics/`, `src/sim/navseam.ts`, `src/sim/physseam.ts` | `tests/actors3d.test.ts`, `tests/nav.test.ts`, `tests/navseam.test.ts`, the `-3d` scenarios; stuckwatch and navwalk on both flags | I1c (docs/OVERHAUL_3D.md "Actors (I1c)"); I3; the owner's I1c answers Q1–Q5 | F1, F2 (closed at X1b by D7); F118, F120 (clipping). |
| Matches: the co-op wave (T1), 3v3 hero bots (T2) | hypothesis | pivot Q1, Q38; D6 | none (`ctx.players[]` holds one player) | none | pivot §10 Q1, Q38; D6; ROADMAP queue rows 5 and 7 | P1 (per-player systems, teams in damage) first. Hero bots must not see through wall corners (F12, folded into I1a). Human teams are the destination and bots stand in (docs/VISION.md §12; §14 against pivot Q1 and D6). Teammates: VISION.md pillar 5, §5.3. Wild Pokémon as inhabitants, not scripted enemies: §5.4, anti-goal 8. |
| World generation (the 3D generator) | built-unplayed (G1a merged headless, 2026-11-28) | D1; maps as validated data | `src/world/gen/`, `src/world/ir.ts`, `src/world/hash.ts`, `src/world/model.ts`; `scripts/worldcheck.ts` | `tests/worldgen.test.ts`, `tests/hash64.test.ts`, `tests/worldhash.test.ts`, `tests/rungs.test.ts`, `tests/thresholds.test.ts`, `tests/dress.test.ts`, `tests/worldmodel.test.ts` | WORLDGEN3D Q1–Q23 (its Q-index names the owning tasks); D9, D13, D14; F145, F146 | F141 (a tunnel for Tiny and Small only), F149 (stacked spaces), F50 (the porting order of the other recipes), F138. **Natural environments (owner, 2026-12-02, D25):** which capabilities the generator needs for natural habitats, and whether each geometric restriction (obstacle heights, gap widths, rectangular footprints, the decoration height, collision for tall plants) stays a hard rule: G0b proposes, the owner reviews before anything is built. G0b's proposal (2026-12-02): docs/NATURAL_ENVIRONMENTS.md. **The owner's answers (2026-12-03, D31):** "Proceed with one shared shape system" for every environmental object, validated in the shape yard first; three cover heights in fight areas, any height elsewhere; size-dependent traversal as a universal rule, main routes open to every size, no cap on size-exclusive passages; tall grass hides from enemies early; confined spaces with the camera moving closer; natural water as a reusable volume; the cutover does not wait for the natural range. Question 1 was grilled the same day (D32): the shape system's first step is a general 3D geometry capability shown on a compact test ground, with objects that can change at run time, collision fidelity without a universal tolerance, its own switch, and the owner's walk after each milestone; tasks SH0 to SH4 (SH0 and SH1 start now, the playable steps after PC). Until each step lands, today's restrictions stand. **Walk 1 of the shape test ground (owner, 2026-12-03):** "I think plays ok"; the ring under the Pokémon jumps onto the overhang's top when you go under it (SH2-R fixed it). **After SH2-R (owner, 2026-12-03):** "I think looks good to me thanks fixed"; SH3 may start. The shape switch stays off until the owner signs off the shape yard. |
| Rendering and look (`lowpoly`, one fixed time of day) | built-unplayed (no play verdict asked; the look values were chosen by the owner from a look sheet, 2026-11-27, and the owner played in the 3D view during the camera review) | D3 (pixel billboards), D11, D12 | `src/render/three/`, `src/render/threehost.ts`, `src/rules/styles/` | `tests/timeofday.test.ts`, `tests/looksheet.test.ts`, `tests/styles.test.ts`, `tests/endgrain.test.ts`, `tests/world3d.test.ts` | docs/RENDER3D.md "Look values"; WORLDGEN3D Q16, Q18, Q20, Q23; S2 decisions; D11, D12, D14 | A verdict on the look in play. Smoothness (owner, 2026-12-02): "The older version of the range felt smoother to play" (SM). The range's own meshes are G1b's (built; the shape block's values wait on the owner's pick from docs/looksheet/2026-12-01-shape; the meadow soil against path, F151). F103–F108, F110, F114; F113 parked. The second look `storybook` (SB) and the running day cycle (TD) are hypothesis, after X1c. **The range's concept look (owner, 2026-12-02, D25):** G1c built the sheet from the owner's concept art on today's layout and collision (docs/looksheet/2026-12-02-concept: four variants, each passing its marks; the page reaches the art-following one with `?mesh=range&look=concept`, and draws today's look without it). The owner picks (F156); I2c's contrast lint runs again on the binding picked (F158). **The owner's verdict (2026-12-02): none of the four** ("d is the closest i sort of want but dont really like it much eiether"). Today's look stays until the owner approves a visual benchmark. **Environment art direction (owner, 2026-12-02, D29):** reproduce the concept's visual language, not only its objects: "deliberate faceted geometry, organic forms, painterly colour variation, natural environmental transitions and coherent lighting". The AI makes the art (procedural, offline, generative; paid services and external assets need approval). Pixel Pokémon stay, and their cohesion with the world is studied. EA1 investigates and proposes; EA2 builds a separate playable test scene; EA3 writes the standards and develops the range after approval. **EA1 reviewed (2026-12-03):** the pool basin as the test scene, the shape system before rocks and roots, sprite shadows and light in shade with data presets, AI deferred to a reported trial (docs/ENVIRONMENT_ART.md part 11); EA2 is EA2a to EA2f, coordinated with the shape system in docs/POOL_BASIN.md. **Pokémon in the world's light (EA2a, owner, 2026-12-03):** "the recommended shade one", and "Make it the default" (EA2a-P): the default since EA2a-P (2026-12-03; `actorlight.test.ts` pins it, docs/RENDER3D.md "Pokémon in the world's light"). **The environment base (EA2b, owner's review of its sheet, 2026-12-03, D33): refine.** "The combined changes are an improvement, but the visual results remain too subtle compared with the concept art." "Match the visual character and strength of these effects, not merely their presence." Round 2 is EA2b-R (bench only): a lower sun with warm light and cool shade, each value configurable, today's light kept for comparison; paths, grass, wall foot and banks stronger and layered; bank rocks and slopes only as functional geometry ("reduce the scope of this round rather than introduce misleading or non-functional geometry"), so with EA2d and the water step. **Round 2 reviewed (owner, 2026-12-03, D35): approved provisionally**, "proceed with the trees and plants work"; the bench starts on the warm sun with neutral-coloured Pokémon, the world's colour on them a value of its own; contact, damp, Pokémon shadows and banks stay open (F224, F233); "the largest remaining gaps are organic geometry, vegetation, environmental composition, elevation and material richness"; the training range's light unchanged. |
| Signals and team colours | built-unplayed (I2c, 2026-12-02, behind `?render=three` until X1a: docs/RENDER3D.md "Signals (I2c)"; the look is provisional until the owner picks from docs/looksheet/2026-12-02-signals) | readability, a requirement (docs/VISION.md §4) | none (I2c) | none | D16; WORLDGEN3D Q23.4 | The owner picks the look from a sheet of frames (I2c). Until then signals keep today's look. |
| Visibility (what the camera draws, apart from what a Pokémon senses, may target and can hit) | built (VR, 2026-12-02), needs play: natural hiding by default, anti-peek an optional rule (`?vis=eye`); direction set by the owner (D26) | readability (docs/VISION.md §4) | `src/rules/visibility.ts` (`VISIBILITY`, the policy table), `src/render/gate.ts` (`InfoGate`, `CameraGate`, `Visibility`) | `tests/visibility.test.ts`, `tests/gate.test.ts`, the `vis-3d` gate (`tools/vischeck.mjs`) | D26; WORLDGEN3D CL-Q7 as amended by D26; D16 (the fade); docs/tasks/VR.md (the owner's answer 1: a mark shows while any part of the body shows); docs/VISIBILITY.md | Played form before VR: a half-hidden Snorlax faded out whole (the owner, 2026-12-02); the Snorlax walk is to be repeated. Which policy human matches use: T2. Layers sharing one rule: F191–F193. |
| Systemic combat (push, hold, apply; coats and reactions; projectiles as bodies; fire in the flow field) | built-unplayed | docs/VISION.md pillar 2, §5.4 | `src/rules/capabilities.ts`, `src/sim/capabilities.ts`, `src/sim/coats.ts`, `src/rules/reactions.ts`, `src/sim/bodies.ts`, `src/sim/cells.ts`, `src/sim/props.ts` | `tests/caps.test.ts`, `tests/coats.test.ts`, `tests/bodies.test.ts`, `tests/cells.test.ts`, `tests/surfaces.test.ts` | docs/SYSTEMIC.md; CONTROL_SCHEME_TARGET "Rules that generate emergent play" | Not asked in DL; not evidence for the vision (VISION.md §15). On the 3D stack the surface states and destructibles are I4's. Shots of one team never interact, against "forces affect everyone" (VISION.md §14). |
| Carrying and throwing | built-unplayed | CONTROL_SCHEME_TARGET "Combined" (carrying), build order 2 | `src/sim/carry.ts` | `tests/carry.test.ts` | pivot §8a; CONTROL_SCHEME_TARGET | Touch and carrying with four materials and four elements is the target's build order 2. |
| Pokémon collision (bodies solid to each other; detection apart from response) | experiment, ready to play (task PC, 2026-12-03): behind `rules.collision.actors`, off by default, on the 3D stack; direction set by the owner (2026-12-02, D27): solid by default, responses and exceptions as data | docs/VISION.md pillar 2 ("forces affect everyone", §14) | `src/rules/collision.ts` (the table, three presets: A, B and C, PC-R), `src/sim/contacts.ts` (detection, response); off: enemies' soft spacing and the crowd push in `src/sim/enemies.ts`, a dash passes through | `tests/collision.test.ts` (probes) | D27; docs/tasks/PC.md; docs/COLLISION.md | Played form: Tauros' Tackle passed through a Pokémon (the owner, 2026-12-02). Mass and resistance come through balance rules (BR first). AI navigation, crowds and narrow passages. |
| Hazards (liquids, falls; burning grass, breakables, timed hazards) | built-unplayed (the tile hazards); hypothesis (the 3D rules, I4) | docs/VISION.md §5.4 | `src/sim/hazards.ts`, `rules.hazards`; 3D: none yet | `tests/hazards.test.ts`, `tests/habstate.test.ts` | docs/HAZARDS.md; WORLDGEN3D Q9, Q21; D9, D15 | I4 replaces the tile liquid rule with Q9's (wade, float, dive, depth-relative damage). The pond keeps the tile rule from X1a (D15). Natural water shapes come earlier, with the shape system, as one volume form reusable for lava and mud; behaviour unchanged until I4 (owner, 2026-12-03, D31 item 6). |
| Swap (several Pokémon per player) | built-unplayed (opt-in mode, web address only) | pivot Q2: modular for a later swap mode | `src/sim/swap.ts`, `RANGE_SWAP` in `src/mods/index.ts` | `tests/squad.test.ts`, the swap scenario | pivot §10 Q2, Q10, Q11; docs/SQUAD.md | Kept alive by one scenario; no mode on the title uses it. |
| Audio (the adaptive score, the cries) | validated (2026-12-01) | recordings only | `src/audio/adaptive.ts`, `src/audio/adaptive-score.ts`, `src/audio/audio.ts` | `tests/audio.test.ts`, `tests/adaptive-audio.test.ts` | pivot §10 Q47, Q51; docs/AUDIO.md | Attacks, hits and the UI are silent until recorded sounds are added. The music climax needs a match intensity (Q47, T2). The owner's music work is the owner's (Own experiments). |

## Active experiments

| Id | Flag | Hypothesis (owner's words) | What to look for | Decide-by | Feedback (dated) | Verdict |
|---|---|---|---|---|---|---|
| PC | `rules.collision.actors` (`?mesh=range&collide=mass`, `&collide=shove`, `&collide=real`) | "Passing through other Pokémon makes physical attacks feel less impactful and reduces the sense of physical presence in the world" (2026-12-02): solid bodies make physical attacks feel more impactful | Does Tauros' Tackle into a Pokémon feel like a hit? Do crowds jam, or feel stuck, in narrow places? Do heavy and light Pokémon push each other the way you expect? Compare A "mass decides" with B "attacks shove". From PC-R: does each Tackle's push match the target's weight? Squirtle's Tackle into Snorlax (`?go=1&mesh=range&collide=real&species=squirtle`, Tackle on Move A; Charmander has no charge): does the bounce-back feel right, or annoying? Which feels more like a real hit, C or A? With bodies solid a charge strikes each Pokémon once: does Tackle still feel strong enough? | two play sessions of C against A, or 2026-12-17; 14 days from PC-R's merge if it is not ready to play by 2026-12-10 (D34) | 2026-12-03, before play: "I want weight and amount of force applied to be accounted together similar to real life". Answers: "Add a third version"; a charger into something much heavier: "Bounce back"; the push counts "Weight, speed and move" (D34, PC-R). 2026-12-03, during PC-R's build: a charge with bodies solid: "One hit per Pokémon" (every variant); in C, the hit's fixed push: "Weight push replaces it" (docs/tasks/PC-R.md). C built, ready to play (PC-R). | |

## Parked ideas

- Mouse-look smoothing: a resampler that removes look gaps for up to a frame of latency (F14, parked by the owner,
  2026-11-21).
- The transcribed dithers at native resolution (F113, parked 2026-11-27).
- Netcode and online play: out of scope until the owner reopens it (pivot Q1; D6). The foundation keeps per-player input
  and physics that can be snapshotted.
- Out of the prototype (STATS_GROWTH_TARGET "Prototype scope"): per-species senses, signatures and passive Abilities,
  Mega, the type chart.
- Slaking, Regigigas, Wishiwashi and Shedinja, until their Ability has a rule (pivot Q34; `NEEDS_ABILITY_RULE`).
- Deferred controls (CONTROL_SCHEME_TARGET "Decisions", "Build order" 6): grabbing enemy players, ping and command
  wheels, sprint on held Shift, wall-running, the V Tackle.

## Rejected and superseded

- **The survivor game** (the director and waves, XP gems, levels, cards and builds, items, the run timer, bosses, chests
  in the sim): superseded by the hero shooter, 2026-11-19 (pivot §10 Q5, Q6, Q31, Q32, Q48); tag `survivor-final`.
- **The survivor modes** (Classic, Survival, Glass Cannon, Boss Rush) and **Transport and Hunt**: deleted, 2026-11-19
  (Q14, Q48); replaced by the range and the Hold.
- **Spawn pools and region presets**: rejected, 2026-11-19 (Q9: "dead"); replaced by target sets and the Raid party.
- **The mender, bulwark, hexer and hunt roles; elite, alpha and boss roles**: deleted, 2026-11-19 (Q6, Q20); the boulder
  throw kept as a bot action.
- **Mastery and stat growth from levels**: rejected, 2026-11-19 (Q12/Q25); levels only pay Candy.
- **A BST-keyed Upkeep cost**: rejected (STATS_GROWTH_TARGET "Stats", 2026-11-19).
- **Evolution gated behind rest**: superseded, 2026-11-19, by the hold-F Breakthrough (STATS_GROWTH_TARGET).
- **Tag variants**: deleted, 2026-11-19 (Q11); Tag Actions stay in the opt-in swap module.
- **Reload, a melee key, universal block and parry, Shift as a modifier, double-tap dash**: rejected, 2026-11-16
  (CONTROL_SCHEME_TARGET "Decisions").
- **The chip-tune score, synthesized sound effects and the synthesized fallback cry**: rejected, 2026-11-19 (Q51);
  replaced by the adaptive score and real cries.
- **The survivor UI**: deleted, 2026-11-19 (Q46); replaced by the hero pick and the hero HUD.
- **The overworld (Maplebrook), the original creatures, the classic generator**: deleted at C1, 2026-11-23 (tag
  `maplebrook-final`).
- **The tile world, its WebGL2 stage and the column collision**: superseded by the 3D overhaul, 2026-11-22 (D1); frozen
  2026-11-25 (D8); deleted at X1b.
- **The habitat and location generators**: superseded by the 3D generator (D5, D7, D8); deleted at X1b. The habitat
  version bump of queue row 6 was dropped (D7).
- **The fixed north-up views**: retire at X1a (D4, 2026-11-22); third person is the only view.
- **The tile chase camera**: superseded for the 3D game by the 3D rig (I2b), retired at X1a with the tile stack.
- **A Hold map as the cutover** (G0 answer B, 2026-11-24): superseded by the training range, 2026-11-25 (D9).
- **Cameras A, B, B close, B closest and G, and the first law's distance**: superseded by camera T, 2026-11-28
  (docs/tasks/camera-review.md "The owner's decision").
- **Camera follow-through**: rejected, 2026-11-28 ("I don't want follow-through actually").
- **The lens lowering when aiming level** (CL-Q4 as first recorded): amended, 2026-11-28 (docs/CAMERA.md).
- **The bottom-strip HUD**: superseded for the 3D game by the right console, 2026-11-28; it stays for the tile game until
  X1b (F139). HUD layouts 1, 3 and 4 were not chosen (docs/tasks/hud-redesign.md).

## The owner's own experiments

Things the owner made or tried themselves. Their files are the owner's (`docs/OWNER_PATHS`, D23).

- The music re-orchestration: `content/music/adaptive/masters/`, `previews/` and `production/` (confirmed by the owner,
  2026-11-28, AU inventory).
