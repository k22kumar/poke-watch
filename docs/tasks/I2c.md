# Task I2c: the signal language and team colours

**Type:** production implementation (render side, behind `?render=three`, which defaults off until X1a), with look
choices for the owner from a sheet of frames.

**Written:** 2026-12-01, main `9adfc7b`.

**Assumes:** D8, D11, D12, D16, D20, D22, D24; WORLDGEN3D Q15.8, Q16.7(b), Q18.5 (as superseded), Q18.6, Q23.4 with
"Confirmed by the owner" point 6 and the "Also confirmed" points (the signal kinds; the two class F lints), CL-Q7 (what
the information gate may and may not hide); F122, F125; `docs/DESIGN.md` rows "Signals and team colours", "Rendering
and look" and "HUD"; docs/VISION.md §4 (readability is a requirement) and H9. If G1b has merged: G1b's answer 2 (the
"not active yet" station cue, docs/tasks/G1b.md "Answers").

## Goal

Every combat signal reads at a glance on every map the 3D view draws, at the map's light, with colour removed and for
players with colour blindness. What a signal hides or shows on screen matches what the player's Pokémon can see in the
sim.

Experience goal, in the owner's words (2026-11-24, recorded in WORLDGEN3D Q23.4): critical signals stay
distinguishable "never by colour alone, in every biome, light and colour-vision setting". The readability test of
docs/VISION.md H9: "A player sees an important threat in time to respond, and can say afterwards why an outcome
happened."

## Background

- I2b moved every page effect into the 3D scene with today's look and today's rules (D16). The decals the page draws
  over everything (telegraphs, the aim marker, the guard ring) sit in the signal scene, which is composited after
  grading, so fog, bloom and the grade never change them (docs/RENDER3D.md "Pass order").
- The information gate (`src/render/gate.ts`) hides an enemy's body and its blob shadow when the player's eye does
  not see it. Every other mark on that enemy keeps today's rule (F122).
- Q23.4 replaced the reserved signal hues with a reserved signal language: a dark underlay under ground telegraphs, a
  two-tone keyline on every signal shape, patterns and pulse timing that only signals use, a shape and an icon per
  signal kind. Environment colours are free. Team colours are a player setting.
- D16 gave this half of I2b to I2c. Q23's "Also confirmed" point says I2b writes the signal kinds. Read that as I2c
  since D16.

## Today's marks (a draft inventory)

Read from `src/render/renderer.ts`, `src/ui/ui.ts` and `src/render/three/` on main `9adfc7b`. Check it against the
code, and complete it. The proposed rules for enemy marks wait on owner questions 1 and 2.

| Today's mark | Where | Side | Proposed kind | Proposed occlusion rule |
|---|---|---|---|---|
| Own marker: a 0.72 m ring and a facing pip, cyan | renderer.ts (own marker) | own | own marker | always visible |
| Coat ring under the own Pokémon | renderer.ts (`COAT_RING`) | own | own marker, or its own kind | always visible |
| X-ray: the own Pokémon's pixels behind the world, cyan and white checker | three/billboard.ts | own | own silhouette | silhouette through cover |
| Aim preview: white at the aim point, red on cover, three dots | renderer.ts (`ctx.aim`) | own | aim preview | always visible |
| Guard ring: bright white in the deflect window, cyan while bracing | renderer.ts | own | guard | always visible |
| Telegraphs: hostile red, own yellow; hostile slam zones red; meteor yellow | renderer.ts (`telegraph`, `ZK.hostileSlam`, `ZK.meteor`) | both | telegraph | always visible (CL-Q7) |
| A thrown body: a red ring if it flies at you, white if yours | renderer.ts (bodies) | both | incoming | always visible (CL-Q7) |
| Hostile projectiles: a fast red pulse on the sprite | renderer.ts (`PK.hostile`) | hostile | incoming | always visible (CL-Q7) |
| Hold pad: yellow, pulses while offered | renderer.ts (objectives) | neutral | objective | always visible |
| Off-screen objective arrow; the self cue | ui.ts | neutral, own | objective, own marker | always visible |
| Raider tag: an orange ring under each Raider | renderer.ts | hostile | raider tag | owner question 1 |
| Status tints and rings on an enemy | renderer.ts, billboard.ts | hostile | enemy status | owner question 1 |
| Hit sparks and damage numbers on an enemy (crit yellow, super-effective orange, resisted grey) | renderer.ts, ui.ts `drawNumbers` (DOM) | hostile | damage feedback | owner question 1 |
| Own damage and heal numbers (red "−N", green "+N") | renderer.ts (`playerHurt`, `heal`) | own | own feedback | always visible |
| Threat arrows on the screen edge: hostiles within 16 m and out of frame | ui.ts `threatRing`, camera.ts `RING` | hostile | threat edge | owner question 2 |

Not signals, but in the lint's scope as environment cues or effects: element-coloured hit rings and zones (pull, root,
attached, plain), surface states (wet, burning, charged), the steam zone (Q23 confirmed point 4), and G1b's "not
active yet" station cue if G1b has merged. Use this test to sort a mark: a mark that warns of harm to the player, or
that tells the player about their own Pokémon, a team or an objective, is a signal. Anything else is an effect or an
environment cue.

## Scope

1. **The signal-kind table** (Q23.4; registries per Q14.1: an id union in `src/rules`, a `Record` of
   implementations, so a missing one fails the typecheck).
   - Write the list of signal kinds from the inventory above.
   - Each kind declares: its shape, its icon, its keyline (two tones), whether it has an underlay, its pattern, its
     pulse timing, whether it takes team colour, and one occlusion rule: always visible, a silhouette through cover,
     or hidden by the world.
   - Each kind and each team has at least two non-colour traits (Q23.4(d)).
   - Variants inside a kind that carry meaning (the aim preview's "blocked", the guard's deflect window, a critical or
     super-effective hit) differ by a non-colour trait too (Q23.4(a)). Today they differ by colour only.
   - Motion carries no meaning that a static shape or pattern does not also carry (Q23.4(a)).
   - Settle the table's shape in the grilling before code (open question G).
2. **The treatments** in the 3D scene: the two-tone keyline, the dark underlay under ground telegraphs, the
   signal-only patterns and pulse timing, and the icons.
   - Icons are code-made, as `src/ui/pixicons.ts` and `src/render/pixelart.ts` draw them today (docs/ICONS.md). No
     authored image textures (Q23.6).
   - Signals stay in the signal scene, composited after grading. The colour and luminance of a signal on screen do
     not change with the map's grade, fog or bloom (Q23 confirmed point 6).
   - The DOM marks drawn in the 3D view (damage numbers, threat arrows, the self cue, the objective arrow) follow the
     same table. With `?render=three` off they draw exactly as today.
3. **The occlusion rules** (Q23.4(c), CL-Q7, F122).
   - "Hidden by the world" follows the information gate: the mark fades out and in with its enemy's body, over the
     gate's 0.1 s. What hides a signal on screen is what blocks sight in the sim (Q15.8), not the depth buffer.
   - "Silhouette through cover" draws the mark where the world hides it, in a form that reads as "behind cover".
   - Atmosphere and dressing never hide a signal.
   - CL-Q7 stands: attack warnings and attacks aimed at the player, teammates and the player's own partner are never
     gated.
   - Apply the owner's answers to questions 1 and 2.
4. **Team colours as a player setting** (Q23.4).
   - Defaults: hostile red and orange, own white and cyan.
   - Presets for colour-vision deficiencies and any switch the owner picks in question 3.
   - Keep the colours as data in `src/rules`. Save the player's choice in the settings, as the camera choice is saved
     (`src/ui/settings.ts`): a saved value that is not a known preset falls back to the default. Pin that in
     `tests/settings.test.ts`.
   - Two sides today: own and hostile. Leave room in the data for teammates (T1, T2). Add no teammate colour now.
5. **The lint** (class F: render-side, offline, a gate on a look before it ships; Q12(d), Q18.6, Q23.4).
   - **Traits:** every kind declares a shape, an icon and an occlusion rule; each kind and each team has at least two
     non-colour traits; meaningful variants differ by a non-colour trait.
   - **No imitation:** no environment cue or effect combines two or more reserved traits (the keyline, the underlay,
     a signal pattern, a signal pulse timing, a signal kind's icon, a team colour). List each single reserved trait
     that one uses. If G1b has merged, the lint covers its station cue. G1b's brief is stricter for that cue: no
     keyline, signal pattern, pulse or team colour at all.
   - **Contrast (Q23.4(b)):** each kind against the lightest, the darkest and the most saturated resolved ground of
     each map the 3D view draws, at the map's fixed hour. Check it in colour, in greyscale and under simulated
     protanopia, deuteranopia and tritanopia. At least one keyline tone must reach a provisional 3:1 luminance
     contrast with the ground (the WCAG 2.x non-text mark) in every rendering. The own and hostile colours of every
     preset must stay apart in every rendering. Set that threshold from measurement and record it under D10.
   - Prefer a headless computation: the on-screen ground colour from the same maths as the shader, as
     `scripts/toplint.ts` does. Gate it as a test in `npm test`. Gate what cannot run headless in
     `scripts/lib/gateprofiles.ts`, in the `render` profile.
   - The hero band (Q18.5, superseded): measure it and report it in dev profiles. Do not enforce it.
6. **F125: the x-ray through dissolving props.** Where a prop dissolves near the lens, the kept half of its pixels
   still hides the Pokémon, so the x-ray stipple draws there. The prop does not hide the Pokémon in the sim. Make the
   x-ray agree with the prop dissolve. Show the frames before and after in the sheet.
   - G1b's dressing materials pass `LensDissolve` (`src/render/three/worldmat.ts`). A change there reaches them. Name
     it in the report.
7. **The look sheet** (D16: the owner picks the look from a sheet of frames; method: docs/looksheet/README.md).
   - Write the pass marks and commit them before any capture: the signal colour check
     (`tools/three-signal.mjs`) passes with every kind; the contrast lint passes; the frame stays within 4.0 ms p95.
   - Capture about 8 variants. For example: keyline thin or thick × underlay light or strong × pattern dashed or
     chevron. Use the game camera with a creature in frame, at each map's fixed hour.
   - Use the grounds the contrast lint names (lightest, darkest, most saturated), on the adapter maps the 3D view
     draws (the range, River Gorge, Chargestone Cave, the dusk lagoon, as I2a's sheet did). If G1b has merged, add the
     generated range.
   - One contact sheet per variant: a row per ground, and columns for colour, greyscale and the three simulations.
     Make the simulated columns from the captured frames.
   - Show each team-colour preset on one frame. Show the occlusion rules on one gated enemy (behind a rock, then in
     view).
   - Write the frames, a table of the variants and the marks to `docs/looksheet/<date>-signals/`.
   - The owner picks. Claude never picks. Until the owner picks, ship neutral values marked provisional, as I2a did.
8. **Measurements**, in the report and docs/RENDER3D.md:
   - frame time with `tools/s2perf.mjs`, 1920 × 1080, S2's crowd frozen and live: WebGL 2 within
     `RENDER_BUDGET.frameMs` (4.0 ms p95; `main` 3.32 live), WebGPU listed (F123);
   - the information gate's cost a frame, if question 2's answer adds sight tests for enemies out of frame;
   - `dist/index.html` bytes (≤ 3 MB) and the three side file's bytes, before and after.
9. **Docs.** docs/RENDER3D.md (a section "Signals (I2c)": the kinds, the treatments, the rules, team colours, the
   lint and its thresholds), docs/WORLDGEN3D.md (a short "What I2c built" under Q23; Q23.4's open thresholds
   answered), docs/ART_BIBLE.md and docs/ART_DIRECTION.md (the 3D signal rules beside today's tile ones), the DESIGN.md
   row "Signals and team colours" (status text only), docs/ROADMAP.md (the I2c row; F122, F125).

## Out of scope

- The sim. All 16 replay scenarios stay as recorded. No new sim event or field.
- The tile game and the page renderer with `?render=three` off (D8): the page draws exactly what it drew.
- The HUD console's look. The owner validated it (DESIGN.md row "HUD").
- G1b's builders and its station cue. I2c lints the cue only.
- New effects, glow and bloom (Q23.5), the `storybook` profile (SB), the time-of-day cycle (TD), F123.
- Teammate colours and the second team of T1 and T2: data room only.
- Turning any flag on by default and the Settings entry for the renderer (F107): X1a.

## Records to read

- CLAUDE.md; docs/PROCESS.md.
- docs/ROADMAP.md: the I2b, I2c and X1a rows; D8, D11, D12, D16, D20, D22, D24; F41, F97, F106, F122, F123, F125.
- docs/WORLDGEN3D.md: Q15 items 7–9, Q16.7, Q18.5, Q18.6, Q23 (decision 4, "Confirmed by the owner" point 6, "Also
  confirmed"), CL-Q7, "Numbers that wait for the renderer".
- docs/RENDER3D.md: "Pass order", "Actors and effects", "Dev parameters", "Measuring", "Look values", "Budgets",
  "Decided without asking" 15–22.
- docs/CAMERA.md: "Camera peek"; the awareness ring.
- docs/ART_BIBLE.md §7–§8; docs/ART_DIRECTION.md (the four layers; "Combat VFX and signals"); docs/ICONS.md.
- docs/DESIGN.md: the rows on the Assumes line. docs/VISION.md: §4 and H9.
- docs/looksheet/README.md (pass marks before captures).
- If G1b has merged: docs/tasks/G1b.md "Answers" (answer 2) and its station-cue code.
- Code: src/render/renderer.ts (the decals and rings, `threatRing`), src/render/gate.ts, src/render/threehost.ts,
  src/render/three/view.ts, src/render/three/passes.ts, src/render/three/billboard.ts, src/render/three/worldmat.ts
  (`LensDissolve`), src/render/camera.ts (`RING`, `offFrameCue`), src/render/metrics.ts, src/ui/ui.ts (`threatRing`,
  `selfCue`, `drawNumbers`), src/ui/settings.ts, src/ui/pixicons.ts, src/render/pixelart.ts, scripts/toplint.ts,
  tools/three-signal.mjs, scripts/lib/gateprofiles.ts.

## Open questions

### Decide now (the owner, in one batch, in game terms)

1. **Marks on an enemy your Pokémon cannot see.** A Geodude stands behind a rock. Your Pokémon cannot see it, so the
   3D view already hides its body. Today its orange Raider ring, its status ring, and the sparks and damage numbers
   when your splash hits it stay on screen. They show where it is.
   - **A (recommended): they hide with the body.** Its attack warnings on the ground and shots flying at you still
     always show. What you see matches what your Pokémon sees, so nobody sees through walls. No extra cost.
   - **B: a faint outline through the rock for Raiders only** (the enemies that attack the point), with their ring.
     Every player gets the same view of the attackers. A few hours more, and one more rule to balance in 3v3 later.
   - **C: keep today's marks.** Not recommended: they give away hidden enemies.

   *For the record:* F122; CL-Q7; Q23.4(c). A sets "hidden by the world" for the raider tag, enemy status and damage
   feedback; B sets "silhouette through cover" for the raider tag only.
2. **The arrows at the edge of the screen.** Today, when an enemy is within 16 m but outside the picture (behind you
   or to the side), an arrow on the screen edge points at it, even when it is behind a wall.
   - **A (recommended): arrows for nearby enemies your Pokémon could see if it turned, and for any attack coming at
     you** (a warning on the ground or a shot in flight). The arrows still help with the low camera, and they stop
     giving away enemies behind walls. About half a day, and a small extra sight test for each nearby enemy.
   - **B: keep today's arrows** for every enemy within 16 m ("you sense them"). No work. Turning toward an arrow can
     show nothing, because the body behind the wall stays hidden.
   - **C: arrows only for attacks coming at you.** The least information. The low camera loses its side warning.

   *For the record:* `RING` (16 sectors, 16 m) in src/render/camera.ts; `ui.threatRing`. A extends the gate's sight
   test to enemies out of frame within `RING.range`. The sim's `playerHurt` event has no source position, so "an
   enemy that hit you" is not available without a sim change; A uses telegraphs and hostile projectiles instead.
3. **The colour options in Settings.** Your side shows white and cyan, enemies red and orange. Some colour-blind
   players cannot tell these apart. Every option keeps the shapes and patterns, so no signal relies on colour alone.
   - **A (recommended): a "Team colours" choice with four presets**: Standard, two presets for the two common kinds
     of red-green colour blindness, and one for blue-yellow colour blindness. Add a switch that stops signals from
     pulsing, for players who find motion tiring. The automatic check tests every preset. About a day.
   - **B: A, plus free colour pickers** for your side and the enemy side. Half a day more. A pair the player picks can
     fail the readability check, so the game shows a warning.
   - **C: the four presets only, no pulse switch.** A few hours less.

   *For the record:* Q23.4 (team colours as a setting with presets); protanopia, deuteranopia, tritanopia. The pulse
   switch is safe because Q23.4(a) keeps meaning out of motion.

### Decide before code (the grilling: a contract other systems read)

- **G. The shape of the signal-kind table.** Render, the DOM marks, the lint and later T1, T2 and G2b read it.
  Recommended: `src/rules/signals.ts` with an id union of kinds and a `Record` of declarations (shape, icon, keyline,
  underlay, pattern, pulse, team-coloured, occlusion rule, the non-colour traits), and `src/rules/teamcolours.ts`
  with the presets. Implementations in `src/render/three/`, keyed by the same ids. The sim never reads either. Also
  settle: how a "hidden by the world" mark reads the gate (one share per enemy slot, as `InfoGate.vis`), and how an
  environment cue declares its traits for the lint (a small list beside the table, which G1b's station cue and later
  cues join).

### Can wait (the work keeps both answers open)

- The look: keyline width and tones, underlay strength, patterns, pulse timing, icon style. The owner picks from the
  sheet (scope item 7). Ship neutral values marked provisional until then.
- The preset colours: the owner sees each preset on the sheet. Ship the lint-passing values until then.
- The provisional thresholds with no recorded number (scope item 5).

### Needs play (the owner, after the merge; "what to look for")

- In a crowd, can you find your own Pokémon and every attack warning at a glance?
- Behind cover: does an enemy vanish and reappear in a way that feels fair, from both sides of the rock?
- At the darkest and the brightest map: does any warning get lost against the ground?
- With a colour-blind preset on: can you still tell your side from the enemy side at a glance?

## Gate profile

- `npm run check` (zero reds).
- `npx tsx scripts/gates.ts --profile render`. Every gate passes, including `three-signal` extended to every signal
  kind, and `range-3d` if G1b has merged. No gate may be skipped or "not built yet". "GATES PASS, INCOMPLETE" is not
  a pass.
- `npx tsx scripts/checksum.ts all`: all 16 scenarios as recorded (it runs inside the profile too).
- The lint's tests in `npm test`, and any lint gate added to the `render` profile.

## Stop conditions

Stop and report for anything on the stop list in docs/PROCESS.md, and also when:
- a replay scenario or a golden map hash moves, or the work needs a sim change (a new event, event field or rule the
  sim reads);
- the page with `?render=three` off draws anything different;
- a requirement of Q23.4 cannot be met without changing a look value the owner chose (docs/RENDER3D.md "Look values")
  or a Pokémon sprite;
- a signal needs to change the HUD console's look;
- the WebGL 2 frame passes 4.0 ms p95 and no change to the signals brings it back;
- `dist/index.html` would pass 3 MB;
- G1b's station cue fails the lint (report it; do not change G1b's code without the owner's word).

G1b runs at the same time on `feat/g1b-range-render`. Both tasks touch src/render/three (view.ts, worldmat.ts),
scripts/lib/gateprofiles.ts (both add to the `render` profile), docs/RENDER3D.md and docs/ROADMAP.md. Preview
conflicts with `git merge-tree $(git merge-base main feat/g1b-range-render) main feat/g1b-range-render` before
merging, and compare the two briefs' Assumes lines (docs/PROCESS.md "Parallel lanes"). The task that merges second
rebases and keeps both sets of gates.

## F-number note

On main `9adfc7b` the last numbers are F150 and D24. G1b is in flight and takes numbers from the same range. Take the
next free numbers across `main` and every branch in flight at the time you write them (docs/PROCESS.md "F-numbers and
D-numbers").

## For the report

Add a `## For you to do` section that lets the owner see the signals: the command that serves the build, then the
exact page address with every parameter (`render=three`, and the generated range's parameter if G1b has merged). Give
the path to the look sheet's contact sheets, each with a command that opens it.

Set the row to its end state on the branch.

## Answers (owner, 2026-12-02)

Asked by `/next-task` in game terms, in one batch, before code. The owner's words as given.

1. **Marks on an enemy your Pokémon cannot see:** "Hide with the body" (option A). The Raider tag, enemy status and
   damage feedback (sparks, numbers) take the occlusion rule "hidden by the world". Attack warnings and shots aimed at
   the player stay always visible (CL-Q7).
2. **The arrows at the edge of the screen:** "Remove automatic proximity-based enemy arrows from the default gameplay
   experience, including arrows for unobstructed enemies outside the camera's field of view. This experience will be
   for certain pokemon who have some extra sensory capability or special events taht happen only (i have not fully
   fleshed this out yet). Investigate whether the existing threat ring is a legacy feature from an earlier game mode or
   design direction. Identify its original purpose and any remaining dependencies. Do not automatically reveal enemy
   presence or direction solely because an enemy is nearby. Preserve the gameplay value of situational awareness,
   positioning, flanking, concealment, environmental interactions and Pokémon-specific sensory capabilities. Treat
   enemy detection, incoming attack warnings, directional damage feedback and sound visualization as separate systems.
   Evaluate whether the camera, directional audio, attack telegraphs and existing combat feedback provide sufficient
   situational awareness without the proximity arrows. Introduce additional indicators only when they solve a
   demonstrated gameplay readability, fairness or accessibility problem. Do not commit to the 16-metre detection
   radius, 16-sector ring or existing indicator design without an established requirement."
3. **The colour options in Settings:** "Choose presets + free colour pickers, including the pulse switch. Provide the
   standard palette, protanopia, deuteranopia, tritanopia and custom colour options. Allow players to configure
   friendly and enemy colours independently. Provide a live preview and a reset-to-default option. Warn players when
   their selected colours may be difficult to distinguish, but allow them to override the warning. Retain distinct
   shapes and patterns across all colour settings. Apply team colours consistently to all relevant gameplay signals.
   Never rely on colour alone to communicate essential information. Allow players to disable signal pulsing without
   losing any gameplay information. Respect the system-level reduced-motion preference by default. Test readability
   across representative environments, lighting conditions, combat effects and colour vision deficiencies. Use
   automated checks as development aids, not substitutes for playtesting with affected players. Keep colour
   customisation separate from the artistic colours of Pokémon, environments and elemental effects. Ensure these
   settings change presentation only and do not alter gameplay information, visibility rules or detection mechanics."
4. **G, the shape of the signal-kind table:** "Use one shared, typed signal registry as the single source of truth for
   signal definitions. Keep presentation independent of gameplay rules and information-access restrictions. Allow each
   renderer to adapt signals to its context while preserving their meaning and visual identity. Ensure all renderers
   respect InfoGate and cannot reveal unauthorized information. Validate completeness at compile time. Test actual
   rendered output for readability, accessibility, consistency and information leakage. Keep the architecture simple,
   modular and extensible. Allow future game modes and accessibility settings to reuse and extend the existing
   definitions without unnecessary duplication or premature abstraction."

5. **Hit numbers and team colours** (asked after review round 2, 2026-12-02): "Keep their own colours" (the
   recommended option). The damage numbers and the own Pokémon's loss and gain keep their own tones whatever the team
   colours; their meaning is also in their text and size. The registry records it (`colour: 'feedback'`,
   `FEEDBACK_TONES`).

**What the answers change in the scope.**
- The inventory's "threat edge" kind is gone. The 3D view draws no proximity threat ring. The tile game keeps it until
  X1b deletes it (D8: frozen; the brief's stop "the page with `?render=three` off draws anything different"). No new
  attack-direction indicator is added: the owner allows one only for a demonstrated problem. Enemy detection, incoming
  attack warnings, directional damage feedback and sound visualization are separate systems (none of the last three
  has an indicator today). The sensory-Pokémon idea goes to `/design`.
- Scope item 4 grows: presets Standard, protanopia, deuteranopia, tritanopia and Custom; own and hostile colours
  picked independently; a live preview; reset to default; a warning that can be overridden; a pulse switch whose
  default follows the system's reduced-motion setting.
- The information gate covers every renderer of a "hidden by the world" mark: the scene's marks, the DOM damage
  numbers, the hit sparks and the fainting clip of an enemy the eye does not see. A test checks for leaks.

**The threat ring, investigated (answer 2).** It came with the third-person chase camera of the survivor game
(`046a5b5`, 2026-11-14): "A low lens sees less of what is behind and beside the Pokémon, so hostiles near and out of
frame are reported as a ring of sectors" (`src/render/camera.ts`, "Awareness"). It was built for the survivor game's
swarms, and the pivot kept it unchanged (docs/hero-shooter-pivot.md §6 UI: "Keep ... awareness/threat ring").
docs/THIRD_PERSON.md leans on it: "The view does not widen for a fight. Awareness of what is off screen is the threat
ring's job". Dependencies: `src/main.ts` draws it each frame in the chase view (`renderer.threatRing` →
`ui.threatRing`); `RING` and `ringAdd` in `src/render/camera.ts` and their test in `tests/chase.test.ts`; `bearingOf`
is shared with the objective's edge arrow (`Renderer.projectEdge`), which stays. No sim system, bot or test of play
reads it.
