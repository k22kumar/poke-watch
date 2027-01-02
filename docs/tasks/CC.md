# CC: a clear crosshair for every character

- **Type:** gameplay experiment. Drawing only: no rule of the sim changes.
- **Written:** 2026-12-31, main 761cb5a. Approach agreed and the Graveler comparison added: 2027-01-01, main 274272b.
- **Assumes:** D78, D69, D61 item 2, D66, D22, D20; the `docs/DESIGN.md` row "Camera"; docs/research/camera-architecture.md.

**The owner agreed the approach on 2027-01-01** (D78 item 6; docs/research/camera-architecture.md sections 3 to 5): "Yes, I approve 1a, 2a, 3a
and the shared body measurement for the CC experiment. Raise the camera only as much as needed and keep it steady. Start with the views from
behind and give me a switch to test every side. Use a separate fade only for quick, repeated attacks that block the crosshair. Keep both
features off by default until I've playtested them. Please include a strafing comparison with Graveler so I can judge the extra height."
The task may start.

## Goal

The crosshair stays clear and usable while any character stands, moves and attacks, with a steady view and no setting per character.

The owner (2026-12-31): "The aiming reticle should remain clearly visible and usable during normal gameplay." "I want the camera system to be
character-agnostic. Its behavior should adapt algorithmically to a character's dimensions, body shape, proportions, animations, and vertical
movement, without species-specific logic, exceptions, or manually tuned camera offsets."

## Scope

1. **The body profile.** For each motion (stand, move, attack, shoot, charge, hurt) and each of the eight sides: the height of the middle of
   the body and the share of the time it stays under that height. Units are metres and seconds. The record names no sprite, frame, texel or
   card. Measure it from the sprite when the art loads. Weight each pose by its time. Measure the height as seen from the follow camera, at
   the body's axis.
2. **Switch A, "Keep the crosshair clear".** Keep today's framing. Raise the lens only where a standing or moving animation covers the
   crosshair for over the allowed share of its time, only as far as needed, and at most by the limit. Past the limit, the whole Pokémon
   fades steadily while that motion plays.
   - The rise is fixed for a character. It does not change with a pose, an attack, or a start or stop.
   - "Count every side" is a switch of its own on the testing panel. Off: the three views from behind count. On: all eight count. It does
     nothing while switch A is off.
3. **Switch B, "Fade during quick attacks".** The whole Pokémon fades softly while it attacks, when both are true: its attack pose covers the
   crosshair for over the allowed share of the time the pose is shown, and the attack repeats before the fade would end. The fade holds
   between shots. It does not follow the frames of the pose. The code tests no species, move or type name.
4. **The coverage script.** It prints, for every playable Pokémon, all measured Pokémon and the made-up shapes: how long the crosshair is
   covered for each motion, the rise, the fades, and what sees over 0.9 m and 1.2 m cover. It replaces the throwaway scripts of the review.
5. **Made-up moving shapes** in `tests/fixtures/shapes.ts`: one that stands low and moves high, one that hops while it attacks, one past the
   limit.
6. The switches are rows of the testing panel and values of the `?cam=` link, so the owner compares them without a new build. A change on the
   panel takes effect at once, in the same run.
7. **The Graveler strafing comparison.** See "The strafing comparison" below.

## Out of scope

- Cover while the Pokémon is hit (the owner, 2026-12-31: acceptable for this first test).
- The card's stretch inside the camera, and a measurer for 3D models (F374). Do not add a new use of the stretch to the camera.
- Walls, tunnels, falls, the field of view, the distance, the aim, the crosshair's design (TW7), hit shapes (HB).
- The other Pokémon's pictures.

## Data

All in `CAMERA` (`src/rules/camera.ts`), one set for every character. The start values come from the review:

| Value | Start |
|---|---|
| Switch A; count every side | off; off |
| The share of standing or moving time the crosshair may be covered | 0.1 |
| The most the lens rises | 0.5 m |
| Switch B | off |
| The share of a shown attack pose that starts the fade | 0.25 |
| How long the fade holds after a shot | 0.6 s |

The fade's strength and softness are today's (`CAMERA.fade`). The profile is measured, so it is not data.

## Records to read

docs/research/camera-architecture.md. docs/CAMERA.md "The game's camera". docs/tasks/TW3-P.md "The see-through after the playtest".
docs/tasks/TW3.md "Lower, and a soft circle". ROADMAP F349, F374, D69, D78.

## Open questions

- **Decide now:** none. The owner answered them on 2027-01-01 (D78 item 6).
- **Needs play:** the four questions below.

## Hypothesis, variants, flag

- **Hypothesis:** when the camera measures how a character really moves, the crosshair stays clear for every character, and nobody notices
  that the camera is a little higher.
- **Flag:** the two switches, off by default. `?cam=` turns them on.
- **Variants:** today; A; A and B; A with every side.

**What to look for** (the owner's three, and one):
1. Is aiming clearer? Track a target while Salamence walks.
2. Does the camera feel too high on Salamence and Graveler? Try Tauros too: it rises the most.
3. Is attack fading distracting? **Use Quilava or Typhlosion:** Salamence and Graveler get no attack fade.
4. Does Charmander feel exactly as before?

Salamence, Graveler and Tauros test A. Quilava and Typhlosion test B. The report gives one link for each.

## The strafing comparison

The owner (2027-01-01): "Please include a strafing comparison with Graveler so I can judge the extra height."

Graveler shows its side only while it strafes **without attacking**: a Pokémon that attacks turns to the aim. So the comparison is a strafe
without attacks.

| Version | Lens height (the review) | What it shows |
|---|---|---|
| Today | 1.83 m | how much the crosshair is covered now |
| A, from behind | 1.99 m (+0.16 m) | the start setting: clear from behind, side views may still cover |
| A, every side | 2.24 m (+0.41 m) | clear while strafing, at the cost of height |

Give the owner:
1. One link for each version. All three open the same map, place and direction with Graveler, in front of a target to keep the crosshair on.
2. The steps to go through the three versions on the testing panel during one strafe, without a reload.
3. A table from the coverage script for the three versions: the lens height, and how long the crosshair is covered while Graveler strafes
   left, strafes right and backs off. Measure the heights again; do not copy the review's.
4. One side-by-side picture of the three at the same moment of the strafe. It contains sprites: keep it local, never commit or publish it.

The question for the owner: is the clear crosshair while strafing worth the extra 0.25 m?

## Checks

- Both switches off: every replay "as recorded", and the pictures as before.
- A on: over all measured Pokémon and shapes, no standing or moving animation covers the crosshair for over the allowed share, or the
  character is at the limit and fades steadily.
- A on: a pose, an attack, a start or a stop does not change the lens height.
- "Every side" on: the same holds for all eight sides.
- B on, A off, and A on, B off: each switch works alone.
- B on: a slow attack, a single pose that does not cover the crosshair, and being hit start no fade.
- B on: while an attack repeats, the fade does not pulse. Its opacity never changes by a fifth within 0.05 s.
- The tests hold rules, not the start values (D22).

## Gate profile

`render`.

## Stop conditions

- A replay moves with both switches off.
- A rule needs a species, move or type name, or a number for one character.
- A pinned test of the camera must change with the switches off.
- The measurement makes loading a character noticeably slower. Report the time.

F-numbers and D-numbers: take the next free ones across `main` and the branches in flight.

Set the row to its end state on the branch ("ready to play"). The switches stay off until the owner has played them and given a verdict.

## Record (2027-01-01)

Branch `feat/cc-clear-crosshair`. What was built and its rules: docs/CAMERA.md "The clear crosshair". The code: `src/render/clearview.ts` (the rules),
`spriteProfile` in `src/render/framing.ts` and `posesOf` in `src/assets/measure.ts` (the sprite's measurer), `src/render/rig3d.ts` (the rise),
`src/render/renderer.ts` (the fade). Every number below is from `npx tsx scripts/camcover.ts` unless it says otherwise.

### The checks

| Check | Result |
|---|---|
| Both switches off: every replay as recorded | `scripts/checksum.ts all`: all seven as recorded |
| Both switches off: the pictures as before | `tools/framecheck.mjs` against a build of b4c31e5: 10 of 10 frames pixel-identical, on both backends |
| A on: no standing or moving animation covers the crosshair for over the allowed share, or the character is at the limit and fades | 0 exceptions in 240 Pokémon and 16 made-up shapes; the drawn pictures are the judge |
| A on: a pose, an attack, a start or a stop does not change the lens height | the rig is never told a pose or an attack; 4 s of starts, stops and turns: the same height to 1e-9 m. In the page: 3 s of held fire and a hit, the same to 1 mm (Salamence, Tauros, Typhlosion) |
| Every side: the same for all eight sides | 0 exceptions |
| A and B each work alone | yes |
| B: a slow attack, a pose that does not cover the crosshair, and being hit start no fade | yes; in the page Tauros, Salamence and Charmander stay solid |
| B: no pulse while an attack repeats | at 30, 60 and 144 frames a second the see-through never falls before the last shot ends, and never changes by 0.2 within 0.05 s. In the page: 0.17 at most |

The tests are in `tests/clearview.test.ts`. No pinned camera test changed.

### How often the crosshair is covered

"Covered": over half of the ring, for over 10 % of the time.

| | Today | A, from behind | A, every side |
|---|---|---|---|
| Playable (58): covered standing / moving, from behind | 6 / 5 | 0 / 0 | 0 / 0 |
| Playable: covered from any side | 20 | 13 | 0 |
| All 240: covered standing / moving, from behind | 24 / 18 | 3 / 4, all at the limit and faded | 3 / 4, all at the limit and faded |
| Playable cameras that move (over 0.25 m) | – | 10 (3) | 20 (7) |
| At the limit: playable / all 240 | – | 0 / 6 | 0 / 10 |
| See an enemy over 0.9 m / 1.2 m cover | 45 / 15 | 45 / 16 | 46 / 17 |

The rises from behind: Tauros 0.43 m, Feraligatr 0.33, Salamence 0.30, Mewtwo and Corviknight 0.24, Graveler 0.18, Avalugg 0.16, Hariyama 0.14,
Chandelure and Geodude 0.08. Charmander's camera does not move (1.65 m in all three).

Real movement (`scripts/camfall.ts --cam clear.on:1`: 18 scenes of edges, jumps, steps, dashes and turns for each playable Pokémon, 1,044 runs): the crosshair is
covered for over 0.25 s in 45 runs today and in 8 with A. Runs with any see-through: 210 and 193. In the roofed tunnel one more Pokémon fades (2, not 1).

**B.** With A on, four playable Pokémon fade during their main attack: Quilava, Typhlosion, Azurill and Litwick. With A off, Feraligatr too. These are
the review's four.

### The strafing comparison

Graveler moves for 6 s without attacking. The view is held still. The share is the time the crosshair is covered.

| Version | Lens height | Strafes left | Strafes right | Backs off |
|---|---|---|---|---|
| Today | 1.83 m | 68 % | 99 % | 2 % |
| A, from behind | 2.01 m (+0.18) | 99 % | 99 % | 2 % |
| A, every side | 2.22 m (+0.40) | 0 % | 0 % | 0 % |

**The middle version does not help a strafe.** Today's line of sight passes through a gap in Graveler's side view for part of the left strafe. 0.18 m higher it meets
the body there. So the owner's real choice for strafing is today's height or 0.40 m more.

### The load time

Measuring a character takes 0.76 ms when its art loads, and took 0.40 ms: 0.37 ms more on average over 240 Pokémon, 2.4 ms more at worst
(Rayquaza). Working out the rise takes 0.1 ms once per body (1.4 ms at worst). Measured in Node on the decoded art.

### Where it departs from the brief and the review

- **The lens clears the whole ring.** The review's numbers say how far the lens rises, not what the line is. Raised only until half of the ring was
  free, the body still hid the other half. So a body that covers the crosshair makes the lens rise until the whole ring is clear. For the ten playable
  Pokémon that rise from behind, that is 0.05 to 0.14 m more than half a ring needs. The rises are then within 0.03 m of the review's.
- **`scripts/camfall.ts`** also prints how long the crosshair is covered. It replaces the review's throwaway count.

### Decided without asking (D10)

- **The profile is asked for a place of the camera**, so the card's stretch stays in the sprite's measurer. The camera has no new use of it (F374).
- **Covered is over half of the ring.** A body that fills exactly one side never counts. With "half or more", Cyndaquil's flame (one column of the picture, left
  of the middle) started a fade.
- **The steady fade past the limit goes by standing or moving**, not by the drawn pose. An attack between steps does not make it pulse.
- **Attacks are judged from behind**, because a Pokémon that attacks turns to the aim.
- **The hold counts from the end of the pose.** An attack is quick when the next one comes before that hold ends.
- **A hit taken between two shots does not stop the fade.** Found in the page: the flinch swallowed the next attack's pose, and the fade fell from 0.60 to
  0.10 and came back.
- **The rise stays on top of the lift in the air**, so a jump does not take it back.
- **The ring's radius is a constant** (0.81°), tied to the drawn crosshair by a test. At another field of view the ring differs a little.
- **The panel opens three groups, not two**, so "Basics" and "Framing" stay open as before.
- **The made-up shapes are drawn once per shape.** `tests/camshape.test.ts` takes 3 s, where it took 16 s with the new shapes.

### Found in the review, fixed

- **At the lowest value of a slider, a rounding error counted as covered.** The times of the poses add up to a hair under 1. With "Covered share allowed"
  at 0, Charmander rose 0.50 m and faded while it moved. The last share of a profile is now 1 itself. `tests/clearview.test.ts` holds both sliders at 0.
  The output of `scripts/camcover.ts` at the start values did not change.

### Found, not fixed

F377 (a gap counts as body).
