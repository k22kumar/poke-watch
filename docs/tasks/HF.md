# HF: hits you can read

- **Type:** production implementation (stage 1, no flag), then gameplay experiment (stage 2, switches that are off by default). The task ends "ready to play".
- **Written:** 2027-01-02, main b49e93e.
- **Assumes:** D87, D81, D80, D72, D70 item 2, D66, D54 item 5, D53 (hit feedback), D26, D22; the owner's answers on signals (docs/RENDER3D.md "Signals (I2c)"); the `docs/DESIGN.md` rows "Hit and miss feedback" and "Aim and shooting".
- **Model:** Opus 5.6 at effort high. **Second reader:** before the merge, Sonnet 5.6 also reviews the branch. It lists only faults that a player would notice, also small ones.

*Checked against the code by CVR (2027-01-02, main b49e93e). "What the code holds today" gives the result.*

## Goal

A player tells a hit from a miss at once, at the place where they look, with the sound off. The owner can then judge the hit bodies (docs/tasks/HB-V.md part B).

The experience goal, in the owner's words:
- "so players can immediately distinguish between a successful hit and a missed attack" (2026-12-17);
- "readable accurate feedback satisfying effects" (2027-01-01);
- "Derive combat feedback from the actual combat outcomes." (2027-01-02);
- "Ensure the temporary visual effects do not introduce architectural limitations or unnecessary rework." (2027-01-02).

## What is known

The diagnosis: docs/research/combat-visuals-diagnosis.md. What other games and studies say: docs/research/combat-visuals-research.md. In short, at main 027bab8:

1. A hit is reported and drawn at the top centre of the Pokémon, not where the attack touched it. The Pokémon's own picture then hides the burst: none of it showed on Corviknight in test B1.
2. A miss has no picture. A shot that runs out draws nothing. A wall hides the burst of a shot that meets it. A close attack draws the same burst when it strikes nothing.
3. Nothing changes at the crosshair, nothing is heard, and no enemy shows its health.
4. A shot is drawn only at tick positions. On a 120 Hz or a 144 Hz screen it stands still on every second or third frame, while everything else moves.
5. A shot's trail is full-size copies of the shot, made by chance on every drawn frame.
6. The outline pass draws a dark line round every effect. Soft effects are multiplied by their alpha twice, so a glow darkens what is behind it. The ground and the walls cut an effect with a straight edge.

## The structure (it stays)

The owner: "Avoid unnecessary temporary systems that will require replacement later." Build these three parts once. Later work changes values and looks, never the parts.

1. **The rules of play report each outcome.** An outcome is what an attack did: it hit a body, it met the world, it ran out, it came home, it struck nothing, it was cancelled, or it had no effect. The report carries the place and the direction, and it says whether the player's side or the enemy's side attacked. Build it in the shape that MK needs (docs/research/strategy-report.md section 3: "one signal 'this attack ended', with whom it struck and where"). MK then adds the move and its maker.
2. **One list of outcomes.** The picture, the crosshair and the sound (task SFX) all key on this one list. No reader works an outcome out for itself.
3. **One table of feedback rows, in data.** A row says what each outcome shows: the mark at the contact, the reaction of the Pokémon that was hit, the mark at the crosshair, the number, the health bar. The later effects work (CV, AP2) changes the looks in these rows.

## What the code holds today (read by CVR)

- **The contact point.** The sweep of an aimed shot, and of a beam, computes the point and the surface direction (`src/sim/spatial.ts:165-192`). That point is the middle of the shot at contact. The point on the body lies one shot radius from it, against the surface direction. `flyStep` and `followBeam` then pass only the kind and the id to `touch` (`src/sim/attacktrace.ts:407`, `:196`). The first enemy of a chain has the point in `END`. No other attack kind has one: the strike, the cone, the charge, the ring round the body, the areas, the lob, the later jumps of a chain, the circling shots, and the three ways that the player is hit by an enemy (its shot, its touch, its slam) and by a thrown rock. For these, take the point of the hit body nearest to the attack. One function for the cylinder and for the pieces (`src/sim/hitbody.ts`) serves them all.
- **The place of today's `hit` event is read by tests.** `x`, `y` and `z` are the Pokémon's place and its top. Keep them, and add the contact point beside them.
- **The ends without a report:** an out-and-back shot that comes home, a shot that another shot cancels (`src/sim/capabilities.ts:314-337`), a lob, every shot of an enemy (`src/sim/effects.ts:197-221`), and every attack that is not a shot. A beam reports its end in its own event.
- **`hit` events that no attack made:** burn and poison (`src/sim/enemies.ts:165`), a coat's reaction (`src/sim/coats.ts:49`) and a hazard (`src/sim/hazards.ts:211`).
- **No effect is reported in part.** Levitate and Flash Fire send a `hit` with the amount 0. Water Absorb and Dry Skin send nothing (`src/sim/combat.ts:106-111`). A type that should do nothing, such as Normal on Ghost, still does a quarter of the damage (`rules.damage.immuneMult`, 0.25). Until D82 makes that zero, it is a resisted hit. On the player's side, an ignored or absorbed hit sends only the ability's name.
- **Outline.** The fading part of a prop already leaves the outline pass alone: its material writes nothing to the normal target (`src/render/three/worldmat.ts:353`). The same line works for the sprites, the glows, the beams and the ground marks, on both backends and with no new pass. The hit burst also writes depth, and the outline pass reads that too. The burst shares its material with the rocks, which keep their depth.
- **The world's depth** is drawn before every frame, and the Pokémon pictures read it on both backends (`CardRuleUniforms`, `src/render/three/billboard.ts:160-167`). It leaves out the Pokémon, the water, and a prop that fades near the camera (`outOfWorldDepth`).
- **In front of the Pokémon.** A mark moved toward the camera by the width of the body plus 0.2 m shows whole (100 % on Corviknight, 99 % on Charmeleon). The depth of the Pokémon pictures is not needed.
- **The 5 m rule.** Every particle nearer than 5 m to the camera is dropped (`src/render/pixelfx.ts`, `queueParticles`). The player's own Pokémon stands 2.9 to 4.1 m from the camera.
- **Shots keep no previous place** (`ProjectilePool`, `src/sim/pools.ts:150`). The replay hash reads neither the shots nor the events, so a new field or a new event moves no hash.

## Scope

### Stage 1: the picture tells the truth (no flag)

1. **Outcome reports.** The play does not change.
   - A hit carries its contact point and the attack's direction at contact. This holds for a hit on an enemy and for a hit on the player.
   - Every attack reports exactly one end: what it ended on, where, and how many bodies it struck. An attack is one thing that flies or acts by itself: each shot of a fan or a volley, one beam, one chain, one strike, one cone, one charge, and one area (its end is the moment it goes away). An attack that struck a body and then met the world is not a miss, and the count says so. A move that attacks nobody (a boost, the weather) reports no end. A shot that a Pokémon catches or turns back has not ended.
   - A hit with no effect is reported, also when it heals the Pokémon. The report is an outcome of its own, beside today's events.
   - Damage that no attack made (burn, poison, a reaction, a hazard) is not an outcome of an attack. It keeps today's picture, and it gives no hit mark and no mark at the crosshair.
   - The prediction (`src/sim/attackcheck.ts`) uses the same functions. It reports nothing.
2. **A shot moves on every drawn frame.** Draw the shot and its glow between ticks, as the Pokémon are drawn.
3. **The trail is not the shot.** A trail particle never uses the shot's own picture, is smaller than the shot, and fades. The amount follows game time, not the number of drawn frames. Repair a rolling rock's dust the same way. This closes F344.
4. **No dark line round an effect.** The outline pass leaves effects alone (D54 item 5: "Remove unwanted dark borders from projectile assets"). Use the way of the fading props. The hit burst also stops writing depth.
5. **Clean glow and clean fade.** Remove the second multiplication by alpha. A fading effect then goes clear, not dark, and a glow becomes brighter than today. Keep the way each effect blends, and its strength: the look is CV's.
6. **Effects meet the ground and the walls softly.** Fade an effect where it meets the world. Use the world's depth, which the Pokémon pictures already read. This fade does not work against water or a Pokémon, and it does not need to.
7. **A shot's picture points the way it flies.** Today the fireball's tail leads.

Put frames from before and after each repair in the report. These repairs change what every player sees.

### Stage 2: the signals (one switch each, off by default)

A new group "Hit feedback (on trial)" in the testing panel, and the same switches in the link. Each signal reads the outcome list and a feedback row. With a switch off, the page draws as after stage 1.

Three rules hold for every signal:
- A mark on an enemy, or a mark at the crosshair for a hit on it, shows only when the player can see that enemy (`hitFeedbackShown`).
- The 5 m rule does not drop a mark. Without this, signal 5 and every close hit would show nothing.
- A mark that warns or informs is declared in the signal registry (`src/rules/signals.ts`; docs/RENDER3D.md "Signals (I2c)", answer 4). Its feedback row names it.

The first five are what the tests B1 and B2 of docs/tasks/HB-V.md need. Build them first.

1. **The hit mark.** It appears on the tick of the damage, at the contact point, in front of the Pokémon that was hit, and it follows that Pokémon until the mark ends. When the hit knocks the Pokémon out, the mark stays at its place. Moving the mark to the front must not show it through a wall: test the world's depth at the contact point. It is smaller than that Pokémon on screen, with a smallest size so that it still shows at 25 m. Four strengths differ by shape and size, not by colour alone: strong (critical or super effective), normal, weak (resisted), none. When this switch is on, the old burst is not drawn.
2. **A miss has a picture.**
   - A shot that meets the world shows a mark on that surface. It differs from the hit mark in shape, and it is duller.
   - A shot that runs out shows a small fade where it ended.
   - A close attack or an area that strikes nothing shows its swing without the part that says "hit".
3. **The hit mark at the crosshair.** A short mark round the crosshair on the tick of the player's own hit. Strong, knock-out and "no effect" each have their own shape. It never covers the crosshair's middle. It follows the same rule as the other hit feedback: an enemy that the Pokémon cannot see gives no mark (docs/RENDER3D.md "Signals (I2c)", answer 1).
4. **Red says which Pokémon.** While the crosshair is red, a small mark sits on the Pokémon that the next attack would hit. Red also ends sooner after the aim has left; that time is a row of its own in the panel, so that the owner can judge it alone. The rule of D81 does not change, and nothing is marked while the crosshair is not red.
5. **A hit on the player shows where it landed.** The same mark, at the contact point on the player's own Pokémon. That Pokémon blinks after a hit (F397); the mark does not blink with it.
6. **The Pokémon that was hit recoils.** Its picture moves a short way along the hit's direction and back. The hit body and the collision do not move. A second hit during a recoil does not add drift. While it runs, the picture and the hit body stand apart, so the report proposes this switch as off for the test B1.
7. **A health bar over a Pokémon that was just hit.** It shows for a few seconds and hides with the body.
8. **Numbers beside the target.** A number stands beside the Pokémon, not over it. Hits in quick succession add up into one number. The colours and the text marks stay (`12!`, `12+`, `(12)`).

The shapes are placeholders in today's smooth look. They must differ from each other by shape. The owner chooses the final look later (CV).

The task is one branch and one merge, and it is large. There are two safe places to stop: after stage 1, or after signal 5. The report then says which signals are left. They become a task of their own; no test waits for them.

## Out of scope

- **Whether a shot passes through a Pokémon.** The owner: "Treat projectile penetration and stopping on impact as separate gameplay decisions, not purely visual changes." A shot that passes today passes after this task: the hit mark shows at the body, and the shot flies on (F393).
- How wide a shot is drawn against how wide it hits (TW5, D70 item 2, F375, F396).
- Sound (task SFX). The signals must pass their marks with no sound.
- The style of the effects, the attack pictures and the warning before an attack (CV, AP1, AP2).
- The crosshair's own shapes and colour (TW7, F398). This task adds marks round it and on a Pokémon only.
- The move and its maker on every damage place (MK). The aiming faults (FX). Hit shapes (HB2).
- A cue for the direction that a hit came from (the I2c answers allow a new indicator only for a shown problem; F397).
- The launch flashes and other effects that the 5 m rule drops (the marks of stage 2 are free of it), the three clocks of the effects, and the dead drawing code (F396). Remove only the code that this task makes dead, and name it in the record.

## Data

- **New:** the outcome list and the feedback rows, in one table under `src/rules/` (docs/research/data-architecture.md A13 proposes `src/rules/effects.ts`). Sizes, times, colours and the trial switches are values there. Update the row "Hit effects" of docs/DATA.md section 3 in the same commit.
- **Touched:** the crosshair's table in `src/ui/reticle.ts` (the hit mark's shapes, the hold time).
- **Not moved:** the table of effect pictures for each type (`ELEMENT_FX`, `src/render/pixelart.ts`). The later effect system moves it.
- A test pins a relation, never a tuned value (D22).

## Records to read

- docs/research/combat-visuals-diagnosis.md, all of it; docs/research/combat-visuals-research.md sections 1, 2 and 6.
- docs/RENDER3D.md "Signals (I2c)", "Actors and effects", "The clean picture (TW2)"; docs/THIRD_PERSON.md "Aiming and attacks"; docs/VISIBILITY.md.
- docs/DATA.md sections 3 and 10; docs/research/data-architecture.md A13; docs/research/strategy-report.md section 3 (MK, AP2).
- ROADMAP D87, D81, D66, D70, D54; F344, F375, F393 to F398.
- `src/sim/combat.ts` (`damageEnemy`, `damagePlayer`), `src/sim/effects.ts` (the end of a shot), `src/sim/attacktrace.ts`, `src/sim/moves.ts` (`castEv3`), `src/sim/types.ts` (`SimEvent`).
- `src/render/renderer.ts` (the events, `queuePixelFx`, `fillGlows`), `src/render/pixelfx.ts`, `src/render/signalfill.ts` (`hitFeedbackShown`), `src/render/three/effects.ts`, `src/render/three/passes.ts`, `src/render/three/billboard.ts`.
- `src/ui/reticle.ts`, `src/ui/ui.ts` (the numbers), `src/ui/tuning.ts`.
- The tests under "Tests that hold today's picture".

## Tests that hold today's picture

Change an assertion only where this list names it, and say so in the record.

| Test | What it holds | What this task may do |
|---|---|---|
| `tests/cleanpicture.test.ts`, "effects: every element's projectile and particles draw smooth; the hit impacts stay pixel art (TW6's)" | the two hit bursts come from the pixel atlas | TW6's work is HF's now (D87). The assertion on `impact` and `impactBig` may change. The others stay |
| The same file, "effects: the bodies (boulders, rocks, rubble, cobbles) are queued from the pixel atlas (TW8's)" | it reads one line of `renderer.ts` and one of `pixelfx.ts` as text | keep both lines as they are |
| `tests/beam3d.test.ts:142`, `:414`, `:433` | the place in a `hit` event is the Pokémon's place and its top | no change: the contact point is a new field |
| `tests/reticle.test.ts` | the plain crosshair is one whole ring with nothing turned | no change: the hit mark is its own drawing round the crosshair |
| `tests/signals.test.ts`, the last test | only `damage` and `own-feedback` have tones of their own; every other kind takes its side's colour | a new kind takes its side's colour, or this assertion names the new kind |
| `tests/signalfill.test.ts`, the test of the hidden enemy and the two of the last blow | no feedback on an enemy that the player cannot see | no change |
| `tests/particleclock.test.ts` | each source makes particles, and none while the game stands still | no change: the trail and the dust stay sources |
| `tests/replays.test.ts` | the hashes, and the least number of hits in a scenario | no change. Send the new outcome reports as their own event, so that the count of `hit` keeps its meaning |

## Open questions

- **Decide now:** none.
- **Can wait:** which signals become the game's own (the owner's verdict); the sound (SFX); whether a shot passes through (F393); the look (CV).
- **Needs play:** the lines under "What to look for".

## The experiment (stage 2)

- **Hypothesis:** a hit and a miss look different at once when the hit shows where it landed, the miss has its own picture, and the crosshair answers.
- **Variants:** each of the eight switches, alone and together.
- **Flag:** the eight switches, off by default. They count as one experiment.
- **What to look for:**
  1. At 10 m and at 25 m, do you know that a shot hit without searching for it?
  2. Does any signal hide the target or the crosshair?
  3. Is red ever followed by a shot with no hit mark, and did that look wrong?
- **Decide-by:** two play sessions or 14 days.

## Done when

1. Every replay prints "as recorded".
2. Each repair of stage 1 has a test that fails before it. Where only a browser can see the fault, one headless check covers it, and the `render` profile runs it.
3. The contact point of a hit lies on the hit body, and every attack that starts reports exactly one end, as stage 1 item 1 defines both. A test plays each attack kind, on both sides, with each setting of `rules.hitBody.shape`. The record says only that both settings pass. It says nothing about how they differ: the test B1 is blind.
4. With the hit mark on, at least 90 % of it shows on each of Azurill, Corviknight, Eelektrik, Chandelure and Charmeleon at 8 m and at 12 m.
5. With the signals on, a hit and a near miss differ at the crosshair within two frames of the damage. Today they do not differ there at all.
6. Every outcome has a row. With the colour removed, the hit mark, the world mark and the four strengths still differ.
7. With every switch off, the page draws the same lists as after stage 1. Each switch has a test that proves its path ran.
8. The GPU gate passes. The report also gives the GPU time with shots in the air and hits landing, as a reading that is not judged (F395).
9. The report gives the links for the owner's play, and for the two pages of test B1 with the signals that the owner chose.

## Gate profile

`movement`, then `render`. The pre-review check reads the first name by itself. Run it a second time with `--profile render` (F380).

## Stop conditions

- A replay hash or a `gameplayHash` moves.
- A repair needs a new render pass, a new dependency, or the depth of the Pokémon pictures (measured as too costly: docs/tasks/TW2-P.md).
- The GPU gate fails after a repair or with the signals on.
- A signal would show an enemy that the Pokémon cannot see.
- The crosshair's own shapes would have to change.
- Another open branch changes the testing panel. Agree on the order first.
- A sixth experiment would be live.

F- and D-numbers: take the next free ones across `main` and the branches in flight.

Set the row to its end state on the branch.
