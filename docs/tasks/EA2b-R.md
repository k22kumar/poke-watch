# EA2b-R: Environment art: the ground and the light, refined (round 2 of the environment base)

**Type:** production implementation (presentation only, behind `?envart=1` and the art bench, as EA2b). It ends with
the owner's review of the round's contact sheet (docs/POOL_BASIN.md M2, round 2).

**Written:** 2026-12-03, main ddcd2a3.

**Assumes:** D29; D31 item 3 (drawn shape, collision and navigation agree); D32 item 5 (no temporary implementation that
integration would replace); D12 (all lighting from one time-of-day path); D33 (the owner's review of EA2b's sheet, below);
EA2b merged (docs/RENDER3D.md "Environment art (EA2b)"); docs/POOL_BASIN.md; docs/ENVIRONMENT_ART.md 6.3–6.7, 7.3.

## The owner's review (2026-12-03, of docs/looksheet/2026-12-03-envbase/contact.jpg)

The verdict: refine. The owner's words, in short (the full text is D33's record below):
- "The combined changes are an improvement, but the visual results remain too subtle compared with the concept art.
  Several effects are technically present but do not contribute enough to the overall visual quality."
- Dirt paths "resemble blurred colour gradients rather than exposed soil": "irregular material boundaries, natural
  variation in width, and organic transitions between grass and soil. Avoid uniform, excessively soft transitions."
- Grass: "Introduce coherent variation at multiple spatial scales without creating random blotches or visual noise.
  Where appropriate, relate the variation to shade, moisture, terrain elevation and surrounding environmental features."
- Wall foot: "Treat ambient occlusion, cast shadows, moss, moisture and vegetation as distinct visual phenomena that can
  interact naturally. Do not substitute one effect for another."
- Lighting: "Reproduce the warmer sunlit surfaces and cooler shaded surfaces visible in the concept art. Preserve
  consistency with the actual lighting direction, intensity and occlusion."
- Pond banks: "a visually distinct and organic transition between grass, exposed soil, damp soil and water", following
  "the shape and environmental conditions of the shoreline".
- "Match the visual character and strength of these effects, not merely their presence." "Do not introduce excessive
  texture detail, procedural noise, photorealism or visual clutter. Preserve combat readability."
- "Identify the underlying causes of the remaining visual discrepancies before making further changes." "Do not attempt
  to reproduce the entire appearance of the concept art through terrain shaders alone. Implement each improvement at the
  appropriate system layer." "Avoid hardcoded location-specific effects."
- "If an effect is technically implemented but visually negligible, treat it as incomplete."

## Goal

Move the bench's ground and light meaningfully toward the concept pictures (docs/reference/range-concept 04, 07, 09) in
material definition, colour richness and lighting, at the strength the concept shows, with each change made in the
system layer it belongs to, as data that any later map can use.

## The causes found at the review (`/design`, 2026-12-03; the task confirms or corrects each before changing it)

| Owner's point | Cause seen on the sheet and in the code | Layer |
|---|---|---|
| Paths blurred | The blend weights are per vertex on the 0.75 m ground grid and interpolated, with a soft noise edge (`blendEdge`): the boundary cannot be sharper than the grid. The path's width is constant along its polyline. | Material distribution, shader |
| Grass uniform | Two value-noise fields (`varValue` 0.18, `varHue` 0.08, 14 m and 3.2 m) unrelated to anything in the world. | Material distribution |
| Wall foot faint | Contact occlusion alone darkens 5.4 % (F222); moss is a ground colour only, the wall's own base is untouched; no damp band; no cast shadow at 11:00. | Lighting, AO, materials on walls |
| Light flat | The sun at 11:00 puts shadows under their objects (F206); the shade has no cool tint; the sun and shade sides differ little; the sun's height is the time-of-day table's, not data (F219). | Lighting |
| Banks weak | The bank band (`bankReach` 2.4 m) is a soft tint that vanishes at the gameplay distance; the pond is a flat rectangle cut into flat ground. | Material distribution (now); geometry (later, see "Out of scope") |
| Not integrated | No plants, the range's plain rocks and lollipop trees: EA1 3.11 found the gap mostly composition and missing families. | Plants (EA2c), rocks (EA2d), water (EA2e), composition (EA2f) |

## Scope

1. **Paths as exposed soil.** The blend evaluated per pixel from data the bake keeps (a distance field or weights at a
   resolution fit for a crisp edge), with an irregular, mostly sharp boundary (a noise-perturbed threshold, soft only in
   places), width varying along the path (data: a width curve or a noise on width), and a soil material distinct from
   grass in value, hue and facet tone. If the per-pixel blend lets the ground's refinement go coarser (F220), measure it.
2. **Grass in layers.** Variation at two or three scales driven by environmental fields baked from the map: moisture
   (distance to the model's liquid volumes), slope, elevation, sky visibility (the existing occlusion bake) and sun
   exposure, each field a palette shift in data (for example drier and warmer on high open ground, deeper and cooler near
   water and in shade). The random fields stay only as a small final break-up. No map names in code: the fields come from
   the model.
3. **The wall foot as distinct phenomena.** Contact occlusion strong and narrow at the meeting line, the cast shadow from
   the light below, moss on the wall's own lower faces (a vertical-face term, apart from the ground's moss), a damp band
   on the ground. Each one has its own term and its own dev parameter, so the sheet can show each alone. Plants at the
   foot are EA2c's (D33 answer 2).
4. **Light as data (D33 answer 1).** On the bench only: a lower sun with longer shadows, a warm key and a cool blue-violet
   shade. The sun's angle (height and direction), the light's colour, the shadow's colour and the intensity are each an
   independent value in data with a dev parameter, applied through D12's one time-of-day path (as per-map overrides of the
   evaluated keyframe, never a second lighting path; `tests/timeofday.test.ts` keeps passing). Today's lighting stays
   available as a named preset for comparison. The training range does not change (D33 answer 1).
5. **The pond's banks as colour, on today's shape (D33 answer 3).** Bands from grass to exposed soil to damp soil to the
   water's edge, following the shoreline the model gives, their widths and colours data, broken organically. No drawn
   slope, rock, root or outline that the ground Pokémon walk on does not match (D31 item 3).
6. **The sheet, by the owner's verification method.**
   - Gameplay cameras of a small, a medium and a large Pokémon (Tynamo, Charmander and a Large or Extra Large hero, with
     the game's camera law), at the four poses of EA2b and at least one new hold-out pose not tuned against.
   - Close views of a path's edge, the wall foot and the bank.
   - Columns: EA2b's base (before), each new term alone, all on, and today's lighting against the new lighting.
   - The concept picture beside each row (embedded, so the sheet reads on its own).
7. **Pass marks written and committed before any frame** (docs/looksheet/README.md; docs/ENVIRONMENT_ART.md 7.3). Measure
   the concept pictures first, then set each mark as a band around the concept's own value. "Match strength, not
   presence": a mark that only checks that something changed is not enough. The marks cover at least:
   - the path's colour difference from the grass beside it;
   - the width of the path's edge transition in pixels at the medium camera;
   - the variation of the path's width along its length;
   - the grass's spread of value and hue at two scales;
   - the sun and shade difference on the same grass;
   - the wall foot's darkening and its width;
   - the bank's bands, each distinguishable at the medium camera's distance;
   - the frame cost: the whole base at most +0.35 ms at the median over `envart=0`, p95 at most 4.0 ms (1080p, WebGL 2,
     S2's scene, on the bench);
   - mark 0 (nothing outside the bench moves; byte-identical range frames against `main`);
   - the camouflage lint on the new ground colours and the new light (F218), which must pass and is never waived.
   Correct EA2b's mark 1 as F217 says (sky by colour or depth, not by row).
8. **Look at the frames.** An effect that passes its mark but is hard to see at the gameplay camera is reported as
   incomplete, with the frame. Iterate until each one reads.

## Out of scope

- Sloped banks you walk on, rocks that block and give cover, roots, an organic water outline: the owner wants them
  functional ("Rocks should act as physical obstacles and provide cover. Slopes should support natural movement"), so
  they come with the shape system: rocks and roots as EA2d on shape-system parts after the owner's sign-off of the shape
  system (docs/POOL_BASIN.md M5), the shore's slope and outline with the water step (D31 item 6). D33 answer 3: "If
  necessary, reduce the scope of this round rather than introduce misleading or non-functional geometry."
- Plants (EA2c), the water's look (EA2e), the pool basin's composition (EA2f).
- Any change to the training range or to what the page draws without `?envart=1` or the bench.
- The sim, the model, any golden, any replay.

## Open questions

- **Decided (D33, 2026-12-03):** the light, the order with plants, the banks.
- **Needs play / the owner's eye:** the round's contact sheet. Which lighting preset to keep is the owner's pick from
  the sheet; until then, the new lighting stays a bench preset.

## Gate profile

`render`.

## Stop conditions

- A cause that turns out to need geometry, collision or the sim.
- The frame budget exceeded after measurement.
- The camouflage lint failing on a colour the concept needs (that is a look question for the owner).
- Any change to the range's frames.
- A second lighting path beside D12's.

## F-number note

Take the next free F- and D-numbers across `main` and the branches in flight (docs/PROCESS.md).

Set the row to its end state on the branch.
