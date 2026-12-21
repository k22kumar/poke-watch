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

## Record (task TW2-P, 2026-12-20, `feat/tw2-p-picture-rule`)

The full description of what was built is docs/RENDER3D.md "The picture rule (task TW2-P)". This record holds the
stages, the measurements, the frames and the choices. Machine: Apple M3 Max, Chrome for Testing in the new headless
mode on the real GPU.

### Stage 0: the measure

`scripts/cardclip.ts` (its core `scripts/lib/cardclip.ts`): the research's Step 5 harness on the card shader's CPU twin
(`cardPoint` and the pull), the real sprite alpha (idle frame of each of the eight rows, about 160 opaque texels a card)
and the physics world's segment query. The reference is the research's (Step 1.1 item 3), its height clamped to the
body's (5 cm over the feet to the class height). Sites: the slope's south wall on the shape test ground (TW1's
`corner-wall`), the range's wall corner nearest the spawn, open ground, cover 0.15, 0.3 and 0.6 m thick (test maps,
the body hugging the far face), ceilings at 1.45, 2.05 and 3.70 m (the body under the lowest it fits). Cameras: the own
camera (the follow distance, the arm pulled in by the rig's probe) and a second viewer 8, 10 and 15 m away, a full turn
in 15° steps. 58 heroes (`--roster`), 2 min 48 s.

**The stop line** (slice at grazing angles at 10 m under 5 % of opaque texels): TW1's slice above the feet looking along
a wall at 10 m (the roster) is p95 12.4 % and p99 18.6 % at the slope wall, p95 13.1 % and p99 20.6 % at the range's
corner. The model's case A holds in the game: no stop; Stage 1a and 1b.

**A finding the model did not have.** On open ground TW1's depth lets the ground in front of a far Pokémon cut the rows
its picture draws below its feet (TW1 slice on the roster: p50 2.4 %, p95 14 to 15 %, p99 26 to 27 % at 8 to 15 m;
Quilava 18 to 24 %, Dugtrio 27 to 33 % at 10 m),
confirmed in a frame (Quilava at 10 m on the range: its lowest rows cut flat; at 4 m they show). That is today's
picture, so the shipped default keeps it and a switch shows them (ROADMAP F323, a decision for the owner).

**Stage 1a alone** (the cylinder's front inside the body, TW1's pull outside) does not remove the leak behind thin cover
(0.15 m at 10 m, the roster: TW1 leak p95 16.2 %, Stage 1a 14.4 %): the leak comes from the texels past the body, which
only Stage 1b's edge rule hides. Stage 1b was built.

### Stage 1b: the spike and the build

1. **Three's viewport depth copy** (`viewportDepthTexture`, taken as the first card draws, the cards drawn after the
   world). It worked on both backends and with MSAA (three sizes the copy to the pass's samples), and the frames showed
   the rule. Its cost: the copy breaks the scene pass, and with MSAA the pass stores and reloads every sample. The
   release gate's scene: WebGL 2 p95 2.24 → 2.42 ms; WebGPU p95 2.30 → 3.86 ms (MSAA), 3.06 → 3.64 (FXAA). The owner's
   display: WebGPU p95 6.21 → 12.59 ms. Within `gpu-release` (WebGL 2 is the judged backend), but too costly for the
   backend the owner plays on.
2. **A depth-only pre-pass of the world** (built): the world's solid meshes into a single-sample depth target the size of
   the drawing buffer, before the scene pass; no pass is broken.

| Scene | Backend | `main` p50 / p95 | TW2-P p50 / p95 |
|---|---|---|---|
| Release gate (1920 × 1080, 54 Pokémon) | WebGL 2 | 1.54 / 2.20 | 1.92 / 2.38 |
| Release gate | WebGPU | 1.53 / 2.31 | 1.36 / 2.60 |
| Owner's display (3456 × 2234) | WebGL 2 | 3.52 / 5.03 | 4.30 / 5.74 |
| Owner's display | WebGPU | 3.65 / 6.90 | 3.94 / 7.19 |

The page's CPU render time p95: WebGL 2 2.0 → 2.2 ms, WebGPU 1.6 → 2.6 ms at 1080p (one run each; the pre-pass's draw
calls).

WebGPU allows eight vertex buffers; the body attribute made nine, so the quad's position and normal share one buffer.

### The pass marks (agreed 2026-12-20)

| Mark | Result |
|---|---|
| Slice p99 ≤ 2 % at every site and distance | Above the feet: 0.0 % everywhere (max 1.3 %). Every texel with the feet switch on: 0.0 %. Every texel with it off (the default): up to 27.5 % (ceiling 1.45 at 15 m), the ground cutting the rows below the feet as on `main` (F323) |
| Leak = 0 behind cover ≥ 0.15 m | 0 at 0.15, 0.3 and 0.6 m, every distance (TW1: p99 up to 24.9 %, max 38.8 %) |
| TW1-R's four feet marks unchanged | `tests/feetsurface.test.ts` passes, unchanged |
| Open-ground frames pixel-identical to `main` | The rule on against the rule off in one build: 10 of 10 `framecheck` frames identical on both backends. Against a `main` build every frame differs in its effect particles only (F324) |
| `gpu-release` held | WebGL 2 p95 2.38 ms ≤ 4.0 against `main`'s 2.20 (table above); the gate's own runs on this branch: 2.39 to 2.63 ms (WebGPU 2.56 to 2.72, reported) |
| `checksum.ts all` as recorded | the gate run (render-only) |

`tests/picturerule.test.ts` pins the marks on five Pokémon (Pichu, Tauros, Feraligatr, Avalugg, Quilava) at the wall,
on open ground and behind the three covers.

The edge inset: reading the edge 1.5 pixels inside left a slice p99 of 5.4 % at the slope wall at 15 m (the edge just
visible past the wall's end); 0.5 pixels leaves 0.0 % with no edge artifact in the frames ("Decided without asking" 2).

### Frames

`node tools/tw1frames.mjs <build>/index.html <out> --set tw2p` on a `main` build and this one (WebGPU, MSAA): Pichu,
Croconaw, Tauros, Feraligatr, Avalugg, Quilava and Togetic held as training targets, the player's own card hidden, its
camera 4 and 10 m away.
- `wall-*` (beside the slope wall, 60, 75 and 90° from its normal): `main` cuts the side of the picture where the wall
  meets it (Avalugg's and Feraligatr's tails, Quilava's back half, at 4 and 10 m); the rule draws them whole, over the
  wall's face.
- `cover-*` (behind the 0.4 m wall at 30 and 45°): `main` shows slivers of Avalugg, Feraligatr and Tauros through the
  wall at 45°; the rule shows nothing.
- `roof-*` (Croconaw in the tunnel, the camera outside its mouth): the tunnel's side wall cut Croconaw's arm at 4 m on
  `main`; the rule draws it.
- `sweep-*` (a full turn at 10 m for Feraligatr, Avalugg, Quilava and Togetic): no texel drawn over a solid that stands
  in front of the body; `main`'s side cuts and wall slivers gone.
- The own silhouette (a scratch capture: Feraligatr behind the yard box, and beside the slope wall): the fill shows
  where the box hides the body; beside the wall no fill, and the picture's spines draw over the wall.
- Switching the anti-aliasing live (Automatic, FXAA, Off, MSAA, SMAA) on both backends: no console error.

### Decided without asking (D10)

1. **The world's depth from a depth-only pre-pass**, not a copy of the scene pass's depth. Alternatives: the copy
   (+6.4 ms p95 at the owner's display on WebGPU); the cards in a second pass composed by depth (the cards would lose
   the ink pass's outline and the effects' order). Criterion: the cost table above; the frames. Undo: the copy (one
   node in `CardRuleUniforms`).
2. **The edge read 0.5 pixels inside the body's edge** (`PICTURE.cardRule.edgePixels`). Alternatives: 0 (exact on the
   CPU, but the GPU then reads the pixel of a wall 2 cm off the body), 1.5 (slice p99 5.4 % at 15 m). Criterion: the
   slice mark on the roster; the wall frames. Undo: the testing value.
3. **Tolerance 5 cm, bias 2 cm** (`PICTURE.cardRule`). A solid less than 5 cm nearer than the body point does not hide
   it (depth precision, and a body 1 cm off a wall by the controller's skin). Criterion: the marks; the frames. Live on
   the testing panel.
   *Amended by the follow-up (2026-12-20, F326):* the tolerance is 2 cm. Over 2 cm a hovering Pokémon inside cover
   (hovering bodies have no wall test) shows through it; under 2 cm a ground body pressed against a slanted face loses a
   column of its picture ("Follow-up: the tolerance" below).
4. **The rows below the feet keep TW1's ground cut by default** (F323), and are also hidden where the rule hides the
   feet (behind cover: without it they leaked, max 3.8 %). Alternative: the feet on (it changes every far Pokémon on open
   ground, which the agreed mark "open-ground frames identical" forbids without the owner's word). Undo: the switch.
   *Superseded by the owner's answer (2026-12-20, "The owner's look" below):* the feet are on.
5. **A prop fading near the lens is left out of the world's depth**, so it never hides a picture by the rule. Criterion:
   the see-through (TW2) keeps showing the own Pokémon through a fading prop; `tests/picturerule.test.ts` pins the
   pre-pass's choice of meshes (`outOfWorldDepth`: the cards, a prop whose fading twin shows, transparent or depth-less
   materials left out; a solid wall and a prop with its twin hidden kept). Alternative: draw the props' solid part in
   the pre-pass with its lens discard.
6. **The frame tool holds Pokémon as training targets** (pinned) and sets their facing after the last step (an enemy
   within 20 m turns to the player each step); under the tunnel's roof an ordinary enemy (a target stands on the top
   surface).

### Deviations from the brief

- Stage 1a's "no new render pass" holds for the cylinder's depth; Stage 1b adds a depth-only pre-pass (the brief's
  spike allowed a pass: "or the cards in a second pass").
- The open-ground pixel mark is checked as the rule on against the rule off in one build: a `main` build cannot be
  pixel-compared after any change to a shader's node graph (F324).

### Found

- F323, F324, F325, F326 (ROADMAP "Found in TW2-P").

### Follow-up: the tolerance (2026-12-20, `fix/tw2-p-tolerance`)

The owner saw a strip of Togetic through the cover in the cover sheet and asked whether the rule can show enemies that
should be hidden (F326). The cause: a hovering body has no wall test, and the frame tool placed it by its footprint (0
for a hovering body), so its body stood inside the 0.4 m cover, 3 to 5 cm behind the face; the 5 cm tolerance showed
that part.
- The owner's answers (2026-12-20): "yes" to "Tolerance set to 0, the frame tool fixed, and the follow-up recorded".
  The frames below then showed that 0 cuts a body in plain view, so the build departed from that answer with 2 cm, and
  the review (OWNER item) put the value back to the owner, who chose "2 cm (Recommended)" over 0 and 1 cm.
- The same frame on WebGPU at tolerances 5, 3, 2, 1, 0.5 cm and 0: the strip (136 pixels) at 5 cm, 1 pixel at 3 cm, none
  at 2 cm or less. Edge inset 0 and the feet switch leave it.
- The measure (`scripts/cardclip.ts`, the 12 default heroes, every site, yaw 15) at tolerance 0 and at 5 cm: the same
  numbers in every row. Its walls are square to the axes, so it does not see the next case.
- The whole frame set (`tools/tw1frames.mjs --set tw2p`, WebGPU) at 0 against 5 cm, the HUD left out: 123 of the 124
  frames without Togetic identical; in `sweep-feraligatr-345` a wild Rattata pressed against the yard's slanted slab lost
  a column of its snout. Its page at five tolerances: 88 pixels at 0, 18 at 1 cm, none at 2, 3 and 5 cm.
- So the build proposed 2 cm, the one value that clears both cases; the owner chose it (above). A new option `--tolerance <m>` of the frame tool sets
  it per run.
- The whole set at 2 cm against 5 cm, the HUD left out: all 124 frames without Togetic identical. The Togetic frames
  differ because the fixed tool places it clear of the faces; none shows it through the cover.
- Changes: `PICTURE.cardRule.tolerance` 2 cm (and the uniform's start); a test pins it from both sides; the frame tool
  keeps a hovering body off the wall by its body radius and takes `--tolerance`.

### The owner's look (2026-12-20)

- The verdict: "Decision 1: the picture rule looks right to me."
- The feet (F323): "Decision 2: Show the feet (1)". The owner chose it after being told that the shown rows then drew
  faded (below) and that the fix would be part of the work. The pass mark "open-ground frames pixel-identical to `main`"
  gives way to this answer: every far Pokémon on open ground now shows its lowest rows.
- The fade (found making the feet sheet, `.capture/tw2p/feet.png`): with the feet on, the rows below the feet drew half
  blended with the ground under MSAA (Automatic) on both backends, and solid with anti-aliasing off or FXAA. The cause:
  each MSAA sample tests the one depth the texel writes, which was 2 cm in front of the ground at the pixel's centre; on
  ground seen at a grazing angle the ground's depth changes across a pixel by more than that, so only some samples
  passed. A bias of 10 cm left a thin band, 30 cm none.
- The fix (D10): the margin adds one pixel of the world's own depth change at the texel's pixel, read from the pre-pass
  at the four neighbours (on each axis the smaller side, so a solid's edge does not count), capped at 1 m
  (`PICTURE.cardRule.slopePixels`, `slopeMost`). Alternatives: a larger fixed bias (30 cm would draw every shown texel
  that far in front of a wall's face, over a Pokémon standing there); derivatives (`fwidth`) of the depth (WGSL refuses
  derivatives in the branch the rule runs in). Criterion: the four far Pokémon draw their feet solid on both backends
  under Automatic anti-aliasing. Undo: `slopePixels` 0. Cost: two cases the review found, not measured (ROADMAP F327):
  shown texels of two cards on one pixel can write the same depth, and at a world feature one pixel wide the margin
  reaches its 1 m cap.
- Frames: Quilava, Dugtrio, Tauros and Feraligatr at 10 m on the range, WebGPU and WebGL 2, Automatic anti-aliasing: the
  feet draw solid (`.capture/tw2p/feet.png`, the ground cut on the left, the feet on the right). The whole
  `tools/tw1frames.mjs --set tw2p` set against `main`, the HUD left out: 73 of 156 frames identical; the 83 that differ
  show the rows below the feet (the 8 with the most changed pixels looked at: in each only the feet changed).
- Cost: the margin reads four more pixels of the world's depth per shown card fragment. The `gpu-release` gate on
  `fix/tw2-p-feet`: WebGL 2 p95 2.47 ms (4692f53) and 2.41 ms (5da1b84) ≤ 4.0 (TW2-P's own runs: 2.39 to 2.63 ms).
