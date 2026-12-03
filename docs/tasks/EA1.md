# EA1: Environment art: investigation and production proposal

**Type:** technical investigation. The spike branch is `spike/ea1-environment-art`: push it and never merge it. The
record goes to `main` as `docs/ENVIRONMENT_ART.md`, for the owner's review.

**Written:** 2026-12-02, main 38323e4.

**Assumes:**
- D29.
- D25, with its item 1 amended by D29.
- D3 (pixel billboards), D11 (`lowpoly` at the cutover; `storybook` is SB's), D12 (one fixed time of day) and D16
  (signals).
- D26 (visibility).
- WORLDGEN3D Q18 and Q23 (one world material family, profiles, the presentation record).
- docs/NATURAL_ENVIRONMENTS.md (G0b's proposal; the owner's seven questions are open).
- `docs/DESIGN.md` Rendering and look row: the owner's verdict on the G1c sheet, 2026-12-02.

## Goal

The owner's verdict on the G1c concept look sheet (2026-12-02): "I don't really like any of them but d is the closest i
sort of want but dont really like it much eiether."

The owner's request (2026-12-02):

> The current 3D environment does not sufficiently reproduce the art direction established by the concept art. It
> resembles a gameplay blockout rather than the desired stylized natural environment.
>
> The objective is not merely to reproduce the objects and layout shown in the concept art. Reproduce its visual
> language, shape language, organic forms, colour relationships, material qualities, lighting, environmental
> composition and atmosphere.
>
> Before making further environment-wide changes, investigate the current environment art and rendering pipeline.
> Identify the technical and artistic limitations that prevent the game from achieving the desired appearance.
>
> Investigate the following areas: Geometry and mesh quality. Organic modelling and procedural geometry generation.
> Terrain modelling and material blending. Stylized materials, textures and shaders. Vegetation modelling and
> distribution. Water and waterfall rendering. Lighting, shadows and atmospheric rendering. Environmental composition
> and asset integration. Asset scale, proportions and visual consistency. Rendering performance and combat readability.
>
> Determine which problems require new assets, which require rendering or material improvements, and which require
> changes to environment composition.
>
> Do not assume that increasing polygon counts, adding more objects or changing colours alone will resolve the problem.
>
> Propose a production approach that can achieve the intended art style within the capabilities of the current game
> engine.

The owner's answer on where the art comes from (2026-12-02):

> I want the AI to create the environment art and assets itself. Do not assume that I will manually model, paint,
> texture or supply the required 3D assets. [...] You may use procedural geometry generation, procedural textures,
> vertex colours, custom shaders, programmatic modelling, Blender Python, Geometry Nodes, AI-controlled art tools and
> generative AI asset creation.
>
> Investigate the available methods and tools. Select those that can achieve the desired visual quality within the
> capabilities of the current game engine. Identify any prerequisites, integrations or permissions that you require.
> Obtain approval before using paid services or external assets.
>
> I prefer a reusable, automated and data-driven art production pipeline where practical. I do not require every asset
> to be generated at runtime or constructed directly within the game code. You may generate assets offline and import
> them into the game.
>
> Use the concept art to establish the target shape language, geometry, proportions, colour palette, surface
> appearance, vegetation, lighting, water, atmospheric depth and environmental composition.
>
> Do not mistake the existing primitive geometry for the intended low-poly aesthetic. The target uses deliberate faceted
> geometry, organic forms, painterly colour variation, natural environmental transitions and coherent lighting.
> [...]
> Do not consider successful implementation, compilation or functional geometry sufficient evidence of visual success.
>
> Preserve existing gameplay functionality, collision requirements, combat readability and performance. Keep visual
> geometry and gameplay collision geometry separate where appropriate.

The owner's answer on the Pokémon (2026-12-02):

> Keep pixel-art Pokémon as the current design direction. However, investigate how to achieve visual cohesion between
> the Pokémon and the painted 3D environment.
>
> Research established techniques and successful examples of games that combine 2D sprites with 3D environments.
> Investigate: Lighting, shading and colour integration. Sprite resolution, scale and filtering. Shadows and contact
> with environmental surfaces. Camera perspective and depth perception. Environmental texture detail and visual
> hierarchy. Outlines, rim lighting and character readability. Atmospheric effects and post-processing. Animation and
> combat visual effects. How to make Pokémon feel physically present in the environment rather than like sprites placed
> on top of a 3D scene.
>
> Prioritize solutions that preserve the existing Pokémon sprites. Do not assume that outlines, glow or softer
> backgrounds are necessary. Evaluate these techniques against alternatives.
>
> If the investigation identifies fundamental limitations with the current sprite style, document them and present
> evidence-supported alternatives for consideration. Do not change the established art direction without approval.

## Scope

1. **The gap analysis.**
   - Capture today's range, `a-today` and `d-concept`, from the gameplay camera. Match each capture as closely as you
     can to a concept painting's viewpoint (docs/reference/range-concept, 01–10).
   - For each of the owner's ten areas, name the discrepancies, with frame pairs.
   - Classify each discrepancy as new assets, rendering or material work, or composition.
   - Where a recorded restriction causes it, name the restriction (WORLDGEN3D, G0b's R-numbers). Examples: the 0.23 m
     decoration limit, the camera keep-out at the play edge, worn ground kept 2 m clear, and rocks as boxes.
2. **The methods and tools.** Make a small sample from the concept for each method that could work:
   - a rock from 01-rock-sheet;
   - an arching root;
   - a canopy;
   - a ground transition from grass to dirt with moss;
   - a stretch of water with a small fall.

   Methods to try: procedural geometry in code; offline programmatic modelling (Blender Python, Geometry Nodes);
   procedural textures and vertex colour; custom TSL shaders; AI art and 3D generation tools.

   Judge each method on these criteria:
   - visual quality against the concept;
   - reuse, automation and data-driven production;
   - determinism and the world hash (visual-only assets belong in the presentation record and are never hashed);
   - download size (art is a fetched file; `dist/index.html` stays ≤ 3 MB);
   - GPU cost (the budget is 4.0 ms p95, WebGL 2, 1080p, S2's crowd);
   - both backends;
   - licence.

   Use no paid service and no external asset without the owner's approval. List every prerequisite instead. Today
   Blender is not installed, and the game has no glTF loader.
3. **Sprite cohesion.** Research games that combine 2D sprites with 3D worlds. Test the owner's nine points in spike
   frames on the gameplay camera. Evaluate each technique against its alternatives, "change nothing" included. Do not
   assume outlines, glow or softer backgrounds. If the sprite style has a fundamental limitation, document it with
   evidence and present alternatives. Change nothing about the direction.
4. **The production approach.** Cover each of these:
   - the pipeline: offline generation, import, the presentation record;
   - the art kit: the asset families the concept needs;
   - the material system: extend I2a's material family or add a profile, and how it relates to `storybook` (SB, D11);
   - lighting and atmosphere, for example ambient occlusion, dappled shade, aerial perspective and water;
   - composition rules, and which recorded restrictions they need changed (point to G0b's questions; decide none);
   - visual geometry kept separate from gameplay collision;
   - readability (I2c's lint, the signals, the Pokémon);
   - performance.

   Validate every estimate and every claim of headroom with a measurement (D25 item 5).
5. **The test scene plan (EA2).**
   - Choose the concept section. It must cover the owner's checklist in the EA2 row: terrain, elevation and natural
     formations; rocks, vegetation, trees, roots and water; materials, lighting, shadows and atmosphere; the palette and
     detail; the Pokémon; readability and depth; movement, combat and effects.
   - Plan it as a separate authored map with its own address, playable with the gameplay camera, the controls, combat
     and enemies. It does not change the training range.
   - Define the evaluation method: fixed gameplay-camera poses matched to concept viewpoints, side-by-side comparison,
     a written discrepancy list for each iteration, and pass marks committed before any capture (docs/looksheet/README.md
     method). The owner's approval is the only success.
6. **An outline of the art standards.** EA3 writes the full standards from the approved benchmark.
7. **What applies from the owner's references**, read and summarised:
   - https://80.lv/articles/turning-2d-concept-art-into-a-detailed-painterly-3d-world
   - https://80.lv/articles/004adk-studying-a-hand-painted-stylized-environment
   - https://www.riotgames.com/en/news/better-living-through-materials
   - https://www.riotgames.com/en/artedu/environment-art
   - https://80.lv/articles/the-stages-of-environment-art-in-gamedev
8. **The owner's questions.** Write them in game terms (docs/PROCESS.md "Asking the owner"). They include the
   prerequisites and permissions, each with its cost.

## Out of scope

- Changing the training range or the shipped look (the owner: "Do not modify or replace the existing training range
  until I approve the visual direction").
- Building the test scene (EA2).
- Changing D3, D11 or any G0b restriction. Propose; the owner decides.
- Installing software, using paid services or using external assets without the owner's approval.

## Records to read

- docs/reference/range-concept (the paintings and their README).
- docs/looksheet/2026-12-02-concept (README, STYLE_NOTES.md, "What today's rules did not allow").
- docs/RENDER3D.md ("Look values", "The 3D range (G1b)", G1c's section, "Signals (I2c)").
- docs/WORLDGEN3D.md Q16, Q18, Q20, Q23.
- docs/NATURAL_ENVIRONMENTS.md (parts 6 to 9).
- docs/spikes/S2-renderer.md.
- docs/VISION.md.
- docs/looksheet/README.md (the method).
- docs/tasks/G1c.md.

## Open questions

- **Decide now:** none. This is a study.
- **Can wait:** the prerequisites and permissions (the owner answers them in the record's questions).
- **Needs play:** EA2's test scene.

## Gate profile

None. The spike merges nothing. The record commit on `main` is docs only. Use private builds
(`node scripts/build.mjs --out <dir>`) for captures. Use headless browsers only (F175).

## Stop conditions

- A step needs a paid service, an external asset or new software: ask first.
- A finding contradicts a recorded decision (D3, D11, D25, D26): report it, and do not act on it.

## F-number note

Take the next free numbers across `main` and the branches in flight. On 2026-12-02 they were F176 and D30.

Set the row to its end state on the branch.
