# EA2a-P: Pokémon in the world's light: `shade` becomes the default

**Type:** production implementation: the promotion of a kept treatment (docs/PROCESS.md "Experiments": keep). Render
only: no sim, replay, `gameplayHash` or world-hash change.

**Written:** 2026-12-03, main 7570199.

**Assumes:** EA2a (done; docs/RENDER3D.md "Pokémon in the world's light (EA2a)"; docs/tasks/EA2a.md); the owner's
verdict on EA2a, 2026-12-03 (docs/ROADMAP.md row EA2a-P; docs/DESIGN.md "Systems", row "Rendering and look"); D3 (pixel
billboards); D29; docs/POOL_BASIN.md M1 and its render-lane rule; F208 (readability caps `shade` at 0.25).

## Goal

The owner's words (2026-12-03). Asked which treatment: "the recommended shade one". Asked whether every player sees it
by default: "Make it the default".

Every 3D view (`?render=three`, `?mesh=<map>`) draws the Pokémon with the `shade` treatment and no URL parameter. Each
Pokémon casts the shadow of its own sprite shape, darkens a quarter in shade with a slight sky tint, and stands on a
soft contact shadow. Today's oval stays only beyond the shadow map's reach, or with `?shadow=0`. The tile game does not
change (D8).

## Scope

1. **The default.**
   - `actorLightOf` (`src/rules/actorlight.ts`) returns the `shade` treatment when the page has no `actorlight`
     parameter, and when the parameter names no preset. It never returns null.
   - Rename `ACTOR_LIGHT.recommended` to `ACTOR_LIGHT.default`. Its value stays `'shade'`. `actorLightOf` reads it.
2. **The off path goes.**
   - Remove the `today` preset from `ACTOR_LIGHT_PRESETS` and from `ActorLightPreset`.
   - In `src/render/three/view.ts`, remove every branch that draws today's card. The cards are always
     `litCreatureMaterial`. `CardLightUniforms` is always built. `litFlags` always applies. `sun.shadow.radius =
     AL.softness` is unconditional. The decal list always goes through `blobsFiltered`. The contact quads are built
     whenever `AL.contact > 0`.
   - Keep `creatureMaterial`: the x-ray and silhouette cards use it (`view.ts` line 224).
   - Update every comment that calls the treatment a switch or "off by default": the headers of
     `src/rules/actorlight.ts`, `src/render/three/billboard.ts`, `src/render/three/actorlight.ts` and
     `src/render/world3d/actorlists.ts`, and the comments in `view.ts`.
3. **The dev parameters stay.**
   - `?actorlight=cast|shade|world` picks a comparison preset. `world` keeps its label "fails the camouflage lint in
     shade" and is never the default.
   - The `al*` overrides and `alblob=keep|outside` move one value of the picked preset. With no `actorlight` parameter
     they move one value of the default.
   - `?shadow=0` keeps today's oval under every card (`blobDrawn`) and draws no contact disc, as now.
4. **The tests** (`tests/actorlight.test.ts`). The contract changes by the owner's verdict. Change these assertions,
   and only these (docs/PROCESS.md "Tests"):
   - Test 1, "no parameter, `today` or an unknown preset builds nothing (the switch is off by default)", becomes "no
     parameter or an unknown preset gives the default, `shade`". `P('')`, `P('actorlight=today')` and
     `P('actorlight=nope')` each give the `shade` preset's values with `preset: 'shade'`. `P('mesh=range&alshade=0.2')`
     gives `shade` with its `shade` value 0.2 (an override alone moves the default). The `today` `deepEqual` goes with
     the preset. Add `assert.equal(ACTOR_LIGHT.default, 'shade')`: the owner's pick, now a behaviour pin.
   - Test 2: the regex `/if \(AL\) sun\.shadow\.radius = AL\.softness;/` becomes `/sun\.shadow\.radius =
     AL\.softness;/` with the message "the view applies it". `ACTOR_LIGHT.recommended in ACTOR_LIGHT_PRESETS &&
     ACTOR_LIGHT.recommended !== 'today'` becomes `ACTOR_LIGHT.default in ACTOR_LIGHT_PRESETS`.
   - The readability test (the last one) reads `ACTOR_LIGHT.default` instead of `ACTOR_LIGHT.recommended`. Its name
     says "the default preset" instead of "the recommended preset". Every camouflage assertion stays as it is.
   - Every other assertion stays. Test 3's loop runs over the three presets that remain.
5. **The sheet tools.** Update the `actorlight` mode of `tools/range3d.mjs` and `tools/actorsheet.ts` so the sheet
   still measures after `today` goes:
   - The control frame of marks 2 and 3 (today's frame) comes from the reference build's frames with no parameter.
   - Mark 1 reads: "the frames with no parameter equal the reference build's `actorlight=shade` frames, pixel for
     pixel".
   - Remove `today` from the preset lists and the labels.
6. **The frame check** (the acceptance). Build the branch and `main` 7570199 into private directories (CLAUDE.md
   "Parallel sessions"). Capture the sheet's poses (`sun`, `shade`, `low-sun`; hold-outs `pond`, `terrace`) × its four
   species (Tynamo, Charmander, Hariyama, Eternatus): 20 pairs.
   - On the branch, every frame with no parameter is byte-identical to `main` 7570199's `actorlight=shade` frame at the
     same pose and species.
   - On the branch, the `actorlight=cast`, `actorlight=shade` and `actorlight=world` frames are byte-identical to
     `main` 7570199's.
   - On the branch with `?shadow=0`, on the `sun` pose, the card's pixels equal `main` 7570199's `?shadow=0` frame within
     ±2 per channel (mark 2's measure), and the oval is drawn.
   - The GPU cost with no parameter: `node tools/s2perf.mjs <build>/index.html 'mesh=range&backend=webgl&res=1920x1080' 8 3`
     and the same without `mesh=range`, on both builds. GPU p95 stays ≤ 4.0 ms (`src/rules/styles/budgets.ts`).
7. **The records.**
   - docs/RENDER3D.md "Pokémon in the world's light (EA2a)": the treatment is the default since EA2a-P (the date and
     the owner's words); list the dev presets and overrides. Update the "Dev parameters" line.
   - docs/looksheet/2026-12-03-actorlight/README.md: add a dated section "EA2a-P" with mark 1's new wording, the frame
     check's results and the frame cost. Leave the pass marks and EA2a's results as written: they were fixed before
     capture.
   - docs/POOL_BASIN.md M1: add "accepted 2026-12-03 (the owner's verdict: `shade`, the default since EA2a-P)".
   - docs/DESIGN.md row "Rendering and look": add "the default since EA2a-P" after the owner's EA2a words.
   - docs/ROADMAP.md: F190 says "built, the default since EA2a-P". F209 says the contact disc now draws under every
     card in the 3D view by default. The EA2a and EA2a-P rows point to docs/RENDER3D.md "Pokémon in the world's light"
     instead of their briefs.
   - Grep `docs/` for `actorlight` and "off by default" near EA2a, and correct any other text that calls the treatment
     a switch.
   - Delete docs/tasks/EA2a.md and docs/tasks/EA2a-P.md (docs/tasks/README.md "When a brief goes").

## Out of scope

- Every value of the `shade` preset (shade 0.25, ambient 0.5, contact 0.3, contact size 0.4, softness 2, cast strength
  1): the owner picked them as they are.
- F206 (the sun's height at the fixed hour), F207, F208 (going darker needs an aid), F209 (decals over the card's feet):
  they stay open on their rows.
- The sprite art: pixels, outline, colours, resolution, nearest filtering.
- The tile game (D8), the sim, replays and world hashes.
- EA2b's files: the material family, the loader, the art bench.

## Records to read

- docs/RENDER3D.md "Pokémon in the world's light (EA2a)" and "Dev parameters".
- docs/looksheet/2026-12-03-actorlight/README.md: the pass marks, the grid, the results and the commands.
- docs/tasks/EA2a.md.
- docs/PROCESS.md "Experiments" and "Tests".
- docs/ROADMAP.md "Found in EA2a" (F206–F209) and F190.
- docs/POOL_BASIN.md "What can run now, and what waits" (the render lane) and "Milestones and acceptance" (M1).
- The code: `src/rules/actorlight.ts`, `src/render/three/view.ts`, `src/render/three/billboard.ts`,
  `src/render/three/actorlight.ts`, `src/render/world3d/actorlists.ts`, `tests/actorlight.test.ts`,
  `tools/range3d.mjs`, `tools/actorsheet.ts`.

## Open questions

- **Decide now:** none. This brief decided three engineering choices (D10: each is undone in one commit, the tests and
  the frame check cover it, and it has a measurable result):
  1. `today` goes. `cast`, `world` and the overrides stay as dev parameters. They build nothing more than the default
     without their parameter, and EA2f's rounds and F208's study compare against them.
  2. An override with no preset moves one value of the default.
  3. An unknown preset name draws the default. No page draws the unlit card again.
- **Can wait:** none.
- **Needs play:** none: the owner gave the verdict. The report gives one feel line: what a player sees on the 3D range
  with no parameter.

## Gate profile

`render` (base, `three-signal`, `vis-3d`, `range-three`, `range-3d`). These gates now run with the treatment on by
default. Every replay scenario prints "as recorded" and `worldcheck`'s goldens hold. Run the frame check (scope 6) by
hand and put its output in the sheet's EA2a-P section.

## Stop conditions

- A frame with no parameter differs from `main` 7570199's `actorlight=shade` frame at the same pose and species, by
  any pixel.
- A frame with `actorlight=cast`, `shade` or `world` differs from `main` 7570199's.
- A replay, `gameplayHash` or world-hash move.
- `three-signal`, `vis-3d` or the readability test fails with the default.
- GPU p95 above 4.0 ms with no parameter.
- A file that a running EA2b branch also changes. The render lane says EA2a's work goes first (docs/POOL_BASIN.md): report it.
- A conflict in `tools/range3d.mjs` with SH2 (its worktree adds a `--map` option there, uncommitted at the time of
  writing) that is not a plain keep-both: stop and report.

## F-number note

At the time of writing, the next free F-number across `main` and the branches in flight is F215 (SH2's worktree holds
F210–F214, uncommitted). No D-number is needed. Check again at the start (docs/PROCESS.md).

Set the row to its end state on the branch.
