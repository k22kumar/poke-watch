# TW2-P: The test ground walk 2, the picture rule: walls hide only what they would hide of the body

- **Type:** production implementation (render-only), with a measuring step that can stop it; ends with the owner's look.
- **Written:** 2026-12-20, `main` bb88122, by `/design` after the owner chose the picture rule (D57 item 4).
- **Assumes:** D57 item 4 (the picture rule, not wider bodies; the owner's answers of 2026-12-20), D53 (the order: TW2-P
  starts after the owner's check of TW2), D54 (TW2's look), D3 and D29 (pixel Pokémon stay), D49 (the GPU budget at the
  realistic crowd). DESIGN: "TW1 and TW1-R's check (2026-12-19)".

## Goal

The owner (2026-12-19), walking TW1 and TW1-R, reported "widespread clipping issues": a wall beside a Pokémon cuts
off the parts of its picture that reach past its body. Asked how to fix it, the owner chose the picture rule over
bodies as wide as their pictures (2026-12-20: "I choose option b"). The experience: a Pokémon's picture is hidden by
a wall or cover only where its body would be hidden. Nothing about how Pokémon move, fit or get hit changes.

The owner's standing rule (2026-12-19): "Treat the Pokémon, object, or scenario in my feedback as an example of the
problem, not as the intended scope of the fix."

## What is known (2026-12-20, `main` bb88122)

- **The cause.** Every roster Pokémon's picture is wider than its body: median 2.04×, up to 3.80× (Dugtrio), Avalugg
  2.32 m drawn on a 0.66 m footprint (ROADMAP F317). The card faces the camera. TW1 draws each card at the depth of its
  body's front (`FRAMING.cardDepth`, docs/RENDER3D.md "Cards at the body's front (task TW1)"), so a wall beside the body
  never hides the body's own columns, but it does hide the picture's columns past the footprint.
- **The research.** docs/research/sprite-body-mismatch.md. In a top-down model (not the real game), TW1's pull still
  cuts 15–35 % of the card width when the camera looks along a wall, its effect shrinks with distance (enemies at
  6–15 m are cut almost as much as with no pull), and behind thin cover (0.15–0.3 m) 14–36 % of the card width shows
  through at 20–60° views. The recommended rule (its W1) removed every slice and every leak in the model's cases A–C.
- **The rule (research "Recommendation").** Inside the body's width, a card pixel takes the depth of the front of the
  body's cylinder. Outside it, a pixel takes the occlusion of the body's edge at the same height: a wall beside the body
  never hides a wing, and a wall that hides the body's edge also hides the wing beyond it.

## Scope

Follow the research's staged plan (docs/research/sprite-body-mismatch.md "Step 4", "Step 5"). Stop where a stage's
result says stop.

1. **Stage 0: measure in the game (no behaviour change).** Write the headless harness of research "Step 5: Validation
   plan" on the card shader's CPU twin (`cardPoint` in `src/render/framing.ts` and the pull) with real map geometry and
   `WorldQuery.raycast`. Measure the slice share and the leak share at the named sites (research "Named sites"), for
   today (axis), TW1, and each candidate below. Capture the frames of research "Visual tests" with `tools/tw1frames.mjs`
   (headless).
   - If the slice share at grazing angles at 10 m is under 5 % of opaque card pixels, stop after Stage 1a and report.
2. **Stage 1a: cylinder inner depth.** Replace the constant pull with the depth of the body's cylinder front for the
   card columns inside the body (`√(r² − s²)` by vertex column). No new render pass.
3. **Stage 1b: edge-column occlusion for the outer columns (W1).** Spike first: a depth read of the world only in the
   card material (a viewport depth copy, or the cards in a second pass composed by depth, as the own silhouette is).
   Measure `gpu-release` before you build the rest. Extend the clamp vertically for ceilings.
4. **Every Pokémon.** The rule is one shared rule for every card (heroes, targets, the Raid party, partners), every
   facing row, every size class. No per-species or per-object fix.
5. **Records.** Update docs/RENDER3D.md (a section after "Feet on the surface (task TW1-R)"), the task record, and the
   ROADMAP row.

## Out of scope

- Bodies, footprints, movement, navigation, maps, the generator's clearances: unchanged (D57 item 4).
- Hit areas. Shots keep hitting today's body. The research's hit-shape step (its stage 2, a facing-oriented ellipse)
  is the owner's decision at TW4 (the owner, 2026-12-20: "Decide at aiming task").
- A drawn-width cap for the widest Pokémon (research stage 3): the owner's look call; propose it only if the fallback
  below is taken.
- The camera (TW3), the own ring and the markers (TW7), TW2's settings and look.
- The pixel art and its proportions.

## Records to read

- docs/research/sprite-body-mismatch.md: "Summary", "Step 1" 1.1 item 3 (the reference point), "Step 4", "Step 5".
- docs/RENDER3D.md "Cards at the body's front (task TW1)", "Feet on the surface (task TW1-R)".
- docs/playtests/2026-12-17-test-ground.md "The owner's walk of TW1 and TW1-R (2026-12-19)" and its answers.
- ROADMAP D57, F317, F318, F319; docs/tasks/TW2.md as merged (MSAA and the silhouette's depth reads).
- docs/VISIBILITY.md, docs/SIZING.md.

## Open questions

- **Decide now:** none. The owner answered on 2026-12-20: after TW2's check; measure first, then fix; the pass marks
  below; shots stay on the body until TW4.
- **Can wait:** whether a pole in front of a wing hides it (the research's known gap). Report what the rule does.
- **Needs play (what to look for at the owner's look):**
  - A wing drawn over the wall face beside the body, at 45–75° to the wall: does it look right? (Research falsifier 4.)
  - A Pokémon behind thin cover: no part of it shows through.
  - An enemy at fighting range beside a wall: its picture is whole.

## Pass marks (agreed with the owner, 2026-12-20, before tuning)

- Slice p99 ≤ 2 % of opaque card pixels at every site and distance.
- Leak = 0 behind cover 0.15 m thick or more.
- TW1-R's four feet marks unchanged (`tests/feetsurface.test.ts`).
- Open-ground frames pixel-identical to `main` (`tools/framecheck.mjs`).
- `gpu-release`: WebGL 2 GPU p95 ≤ 4.0 ms at 1080p with 50 Pokémon, measured before and after; report the WebGPU cost
  too.
- `npx tsx scripts/checksum.ts all`: every scenario "as recorded" (render-only; a moved hash is a stop).

## Gate profile

`render`. The browser gates need Playwright and the `.venv` (CLAUDE.md "Commands").

## Stop conditions

- Stage 0's measure is under the 5 % line: stop after Stage 1a and report the numbers.
- The world-depth read costs more than `gpu-release` allows: stop; report the fallback (the research's W4 strip mesh
  plus the drawn-width cap for the 13 widest species) for the owner to choose.
- The rule still slices or leaks above the pass marks in the game: stop and report the causes found (sprite asymmetry,
  the anchor offset, the lean, the stretch).
- Any replay hash moves, or any change outside the renderer is needed.
- docs/PROCESS.md "The stop list".

## F-number note

Take the next free F- and D-numbers across `main` and the branches in flight when you write them (docs/PROCESS.md
"F-numbers and D-numbers"). On 2026-12-20 the highest on `main` is F320, D57.

Set the row to its end state on the branch.
