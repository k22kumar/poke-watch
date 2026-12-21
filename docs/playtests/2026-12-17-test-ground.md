# The owner's walk of the shape test ground (2026-12-17)

The owner walked the shape test ground (`?mesh=shapeground&shapes=1`) with every Pokémon, as check 1 of the owner-check
session: the sign-off of the shape test ground before River Gorge (G2a, D48). `/design` recorded the words and
investigated the causes before any change. Nothing was built.

**Verdict: not signed off.** River Gorge waits for every point below to be fixed and the test ground walked again
(the owner's answer, 2026-12-17: "Wait for everything").

This walk also answers the aimed-shots check (AC "Needs play" 1 to 3): sections 2 to 4 below.

## The owner's words (2026-12-17)

As given, unchanged.

> # Test Ground – Gameplay Feedback
>
> I tested all Pokémon in the test ground and identified several issues with the camera, targeting, attack behavior,
> movement, collision, and visual presentation.
>
> ## 1. Camera Position and Behavior
>
> The Pokémon currently feels too close to the screen and occupies too much of the visible gameplay area.
>
> - Increase the default camera distance slightly.
> - Keep the camera relatively low in height relative to the Pokémon.
> - Ensure the Pokémon does not obstruct too much of the player's view, particularly when aiming and attacking.
>
> The camera also feels inconsistent and jerky in several situations:
>
> - When dropping from elevated surfaces, the camera sometimes follows the Pokémon with a sudden movement.
> - When moving near walls, the camera gets pushed or displaced too aggressively.
> - In enclosed spaces, particularly the tunnel, camera movement is noticeably jerky.
> - The camera frequently moves too close to the Pokémon, making it difficult to see what I am aiming at.
>
> Review the overall camera system rather than treating these as isolated issues. Camera transitions should feel smooth,
> responsive, and consistent across different environments, Pokémon sizes, and movement scenarios.
>
> ### Reference Material
>
> Analyze the following videos for inspiration, particularly their camera positioning, movement, transitions,
> environmental interactions, and general attack behavior:
>
> - https://www.youtube.com/watch?v=PTAjqnvCn5s
> - https://www.youtube.com/watch?v=CFibKxNPte4
> - https://www.youtube.com/watch?v=UroatKviDF0
>
> I particularly like how expressive, natural, and smooth the camera feels as the player moves through different
> scenarios.
>
> However, I do not want to replicate the camera positioning exactly. I prefer a lower camera height relative to the
> Pokémon and a closer camera distance than the references, while still being slightly farther away than our current
> camera.
>
> ## 2. Attack Origin and Visual Consistency
>
> Attacks should visually originate from the Pokémon by default.
>
> I noticed the following issues:
>
> - Some attacks, such as Pichu's lightning bolt, appear to originate from off-screen.
> - Some attacks appear to warp from the Pokémon toward the center of the screen before continuing along their normal
>   trajectory.
> - Some projectiles have an unusual thin line or outline around them. I am unsure what causes this or whether it is
>   intentional.
>
> Review the universal attack system to determine whether changes are necessary to ensure consistent and natural attack
> origins and trajectories across all Pokémon.
>
> Individual moves can have different origins when their design specifically requires them.
>
> ## 3. Targeting, Aiming, and Reticle Behavior
>
> The current targeting system does not feel accurate or intuitive.
>
> - The reticle does not always turn red when I expect it to.
> - Sometimes an attack does not appear to hit what I am directly aiming at.
> - I sometimes need to reposition or aim somewhere else before the reticle recognizes a target.
>
> The intended behavior is:
>
> - Aiming and attack trajectories should correspond intuitively with what the player is aiming at.
> - The reticle should turn red only when the player is aiming at a valid, visible target.
> - Invisible or fully obstructed targets should not activate the red reticle.
> - The absence of a valid target should not prevent the player from attacking unless the move explicitly requires a
>   target.
>
> I have a separate reticle design that I would like to implement. Let me know when you are ready for me to provide it.
>
> ## 4. Freedom to Attack
>
> Pichu's lightning bolt appears to fire only when another Pokémon is targeted.
>
> By default, players should have the freedom to use attacks without requiring a valid Pokémon target. Players should be
> able to aim and attack in any direction, including toward empty space, terrain, and environmental objects.
>
> Target-dependent attacks should be exceptions based on the specific design of a move, rather than a universal
> restriction.
>
> ## 5. Attack Impact Feedback
>
> It is sometimes difficult to determine whether an attack successfully hit another Pokémon.
>
> Either the existing visual hit feedback is insufficient, or it is not noticeable enough during gameplay.
>
> Improve the clarity of successful hit feedback so players can immediately distinguish between a successful hit and a
> missed attack.
>
> ## 6. Projectile Movement and Environmental Effects
>
> ### Projectile trajectories
>
> Some projectiles, particularly Totodile's Water Gun, appear to travel in an unnatural, blocky manner.
>
> For example, when shooting into the air just above a ledge, I sometimes see the projectile travel straight before
> suddenly jumping upward as it passes over the ledge.
>
> Projectile movement should appear continuous and smooth. Investigate why projectiles appear to make sudden positional
> changes near terrain.
>
> ### Ground effects
>
> Water Gun's visual effects on the ground also appear unnatural.
>
> - The water sometimes appears as disconnected squares.
> - The squares do not always follow a consistent path.
> - Some squares appear to be skipped, making the effect look randomly distributed.
>
> The ground effects should look smooth, continuous, and visually coherent with the projectile's movement.
>
> ## 7. Pokémon and Environmental Collision
>
> I observed several potential collision and positioning issues:
>
> - A Pokémon appeared to clip through a wall corner, making the corner look as though it was splitting the Pokémon in
>   half.
> - Larger Pokémon sometimes do not appear to stand correctly on smaller environmental objects, such as the log. Parts
>   of their bodies appear to intersect with the object.
> - Sliding off and falling from the root/log structure sometimes feels extremely sudden and jerky.
>
> The last issue may occur when the Pokémon is being hit, but I am not certain whether receiving an attack is related.
>
> Review collision, surface positioning, and movement transitions across different Pokémon sizes and environmental
> objects. Pokémon should appear physically grounded, and transitions between standing, sliding, and falling should
> feel natural.
>
> ## 8. Unclear Visual Indicators
>
> Several visual elements are present whose purposes are unclear to me:
>
> - A circle that constantly follows the player on the ground.
> - An unidentified white visual element.
> - A blue ring around the player's Pokémon.
> - A thin outline around the player's Pokémon.
>
> Identify what these elements represent and whether they are necessary. Review their visual presentation and remove
> any obsolete or unnecessary indicators.
>
> ## 9. Environmental Assets
>
> I noticed that some rocks are represented using 2D assets even though we already have 3D rock assets.
>
> Review why the 2D rocks are being used. Prefer consistent 3D environmental assets where appropriate.
>
> ## 10. Overall Visual Direction
>
> There appears to be a Nintendo DS-like visual effect applied to the game. I am unsure which specific rendering effect
> or combination of effects produces this appearance.
>
> Remove this aesthetic. It does not align with the intended visual direction of the game.
>
> Review the overall rendering and presentation, including the unusual outlines and rings, to distinguish intentional
> gameplay indicators from unwanted visual effects.
>
> ## Overall Desired Outcome
>
> The gameplay should feel more fluid, responsive, natural, and visually coherent.
>
> The camera is a particularly important area of improvement because its current behavior frequently interferes with
> visibility, aiming, movement, and combat. Use the reference videos to inform improvements to the overall camera and
> combat experience while retaining our own intended gameplay and visual direction.
>
> Where possible, address shared issues at the system level rather than applying individual fixes to specific Pokémon or
> moves. Investigate the underlying causes before making changes, particularly where the observations above are
> uncertain.

## The owner's answers to `/design` (2026-12-17)

1. River Gorge, asked whether it keeps waiting: **"Wait for everything"** (River Gorge waits until all ten points are
   fixed and the test ground is walked again).
2. The "Nintendo DS" look, asked which part: "Dark outlines", "Jagged, low-res world", and: "jagged ,low res world +
   remove those dak outlines + Remove the dotted, grainy visual effect It appears to be a dithering or halftone effect,
   although I am unsure what causes it. I do not like this aesthetic. I want the environment to look clean and smooth
   without this visible dot pattern." The pixel Pokémon were not picked (D3 and D29's "pixel Pokémon stay" stand).
3. Where attacks come from, asked to pick: no pick; the owner asked first:
   > Before deciding on the implementation, can you explain how the current system determines where a Pokémon's mouth
   > is? Is this based on manually defined attachment points, model or sprite metadata, estimated positions, or
   > something else?
   >
   > I do not necessarily want all attacks to originate from the mouth. The origin should depend on the Pokémon's
   > anatomy and the design of the move.
   >
   > Ideally, we should have a universal, data-driven attack origin system that supports configurable origins for
   > different Pokémon and moves without requiring hardcoded exceptions.
   >
   > For aiming, I want attacks to originate naturally from the Pokémon and travel toward the point the player is aiming
   > at. I do not want projectiles to visibly warp, swerve, or snap onto the camera's crosshair line after being fired.
   >
   > Please explain how the current attack origin and aiming systems work, including how they account for different
   > Pokémon sizes, anatomy, and camera perspectives, before deciding how to change them.
4. The order of the fixes:
   > I prefer a dependency-based implementation order rather than treating each issue independently.
   >
   > 1. Movement, collision and grounding.
   > 2. Camera positioning, smoothing and environmental interactions.
   > 3. Aiming and targeting.
   > 4. Universal attack origins, trajectories and targeting requirements.
   > 5. Projectile movement and environmental interactions.
   > 6. Hit detection and impact feedback.
   > 7. Custom reticle design.
   > 8. Visual presentation, unwanted indicators and environmental assets.
   > 9. Integrated gameplay testing across all Pokémon.
   >
   > Before starting, review the existing architecture and identify dependencies between these systems. In particular,
   > determine whether movement, collision or grounding issues contribute to the camera instability.
   >
   > Adjust the order if the actual architecture reveals a better sequence. Explain any changes to the proposed order.
   >
   > Prioritize resolving shared architectural problems over introducing isolated fixes or workarounds. Test each system
   > before proceeding to the next task.

## The owner's answers for TW2 (2026-12-17)

`/design TW2` asked four questions before writing the TW2 brief, then three more after the owner's correction. The
answers as given. The owner's answer to the outlines question names attached screenshots; they did not reach
`/design`, so the identification under 1 is from the code. Recorded as D54.

1. The outlines, asked whether the faint light crease lines go with the dark ones:
   > I think there has been a misunderstanding about which outlines I was referring to.
   >
   > I specifically meant the following visual elements, as shown in the attached screenshots:
   >
   > - The thin outline on the ground around my Pokémon, in addition to the blue ring.
   > - The unusual dark outline around certain projectiles.
   >
   > Please identify what produces these visual elements and whether they are intentional.
   >
   > My original feedback was not specifically about dark rock outlines or light crease lines on environmental geometry.
   > I have not identified those as problems.
   >
   > Do not remove environmental outlines or crease lines based solely on my previous feedback. Those are a separate
   > visual design decision.
   >
   > The broader goal is still to remove the unwanted Nintendo DS-like rendering aesthetic and achieve a cleaner,
   > smoother visual presentation.

   What produces them (told to the owner): the thin ground outline is the ground ring's two-tone edge (I2c's keyline:
   a dark band outside the coloured line, a light band inside, so the ring reads on any ground); the projectiles'
   outline is the one-pixel dark border the pixel painter gives every 16 × 16 effect picture (`src/render/pixelart.ts`
   `fxSprite`). Both are intentional, and both came from the top-down game.
2. The ground ring's edge:
   > The ring was originally introduced to identify the player's Pokémon in crowds during top-down gameplay. Since
   > we've moved to a third-person camera, reassess whether the ring is necessary at all during TW7, including its
   > facing indicator, colour and outline. Remove it entirely if it no longer serves a meaningful gameplay purpose.
3. Sharpness:
   > Use full-resolution rendering by default, but make rendering quality configurable to accommodate different
   > hardware capabilities.
   >
   > - Support native display resolution, including high-DPI displays.
   > - Provide an adjustable render resolution scale.
   > - Support configurable anti-aliasing to reduce jagged edges.
   > - Keep the UI and reticle sharp regardless of the 3D render resolution.
   > - Consider optional dynamic resolution scaling to maintain a configurable target frame rate.
   >
   > Lower rendering quality should be a performance option, not an intentional visual aesthetic.
   >
   > Remove the unwanted Nintendo DS-style rendering effects independently of the resolution settings. I want clean,
   > smooth visuals without artificial pixelation, dithering, or unwanted outlines.
   >
   > Prioritize stable frame rates and responsive gameplay alongside visual quality. Make these settings accessible so
   > I can experiment with the balance during gameplay testing.
4. Props between the camera and the Pokémon:
   > Use smooth, partial transparency without a frosted-glass blur or distortion effect. Keep the object recognizable.
   > Make the minimum opacity and fade transition speed configurable for gameplay testing. Transparency must not affect
   > physical collision or attack obstruction.
5. Projectiles:
   > Address the unwanted pixelated appearance and dark borders on projectile visuals as part of the clean-picture
   > task.
   >
   > I want projectile visuals to look clean and smooth rather than like enlarged, low-resolution pixel art.
   >
   > - Remove unwanted dark borders from projectile assets.
   > - Address visible pixelation and blocky edges.
   > - Preserve the distinct appearance, colors, and visual identity of each attack.
   > - Ensure projectile visuals remain consistent with the overall visual direction of the game.
   >
   > Review whether the existing projectile rendering approach can achieve this quality or whether a different approach
   > is necessary. Do not assume that all projectiles need to use the same visual representation.
   >
   > Keep attack origins, trajectories, movement, collision, hit detection, and ground effects within their respective
   > future tasks.
   >
   > If achieving the intended visual quality requires a substantial redesign of the projectile system, explain the
   > limitations and proposed approach before proceeding.
6. The own silhouette's checker:
   > Replace the checkerboard pattern with a smooth, semi-transparent fill using the existing colors for now.
   >
   > Remove visible dots, dithering, pixelation, and jagged edges. Keep the silhouette visually subtle and make its
   > color and opacity configurable.
   >
   > For this task, change only the visual presentation. Review when the silhouette should appear, whether it is
   > necessary, and how it interacts with environmental transparency during the camera task.
7. The timing:
   > Prepare the brief now, but do not begin implementation until I have tested and approved TW1.
   >
   > After TW1 is complete, review the brief against the updated codebase. Adjust the implementation plan if necessary
   > to account for changes made during TW1.
   >
   > Keep the tasks separate so I can evaluate each set of changes independently and identify regressions more easily.

## The owner's check of TW1 (2026-12-17)

After TW1 merged (`main` 451645c), on the shape test ground, with four screenshots (the change yard: a blue crocodile on
the yard root, a stone Pokémon and a brown four-legged one on the yard box and slab, the lowest rows of each picture
crossing or hanging down the surface they stand on). **Not approved.** The owner's words, as given:

> ## 1. Unintended automatic climbing
>
> When I walk directly into a log, the Pokémon automatically moves onto the top of the log without me pressing the jump
> button.
>
> The Pokémon should not automatically climb onto obstacles that would normally require a jump. Walking into such an
> obstacle should block movement rather than move the Pokémon upward.
>
> ## 2. Pokémon sprites clipping through surfaces
>
> I retested the previous fix for Pokémon clipping through the log while moving across its surface. I can confirm that
> the issue still occurs with several Pokémon, as shown in the attached screenshots.
>
> After testing movement across other surfaces, I suspect this is a more general issue. It does not appear to be
> specific to the log or limited to large Pokémon.
>
> The Pokémon sprite should remain visually above the surface it stands or moves on. Its lower body should not visibly
> intersect or clip through that surface.
>
> Investigate this as a general issue across Pokémon and environmental surfaces rather than applying another
> log-specific or species-specific fix. Verify the behaviour with Pokémon of different sizes and body shapes.

What `/design` found and the owner's answers: docs/tasks/TW1-R.md, ROADMAP D55. In short: the climb is the roll's chain
on rounded shape parts (F71), older than TW1; the picture's nearer feet are drawn below its anchor, as if on ground in
front of the body, and hang down the side of anything raised.

## What the investigation found (2026-12-17, `main` 2262d4b)

Read from the code; nothing was run in a browser and nothing changed. Each point names what a task must confirm.

1. **Camera distance.** The rig follows at `FRAMING.law.share` (0.6) of the far bound `k` × height (3.5 × height,
   inside 1.8 to 9.0 m; `src/rules/framing.ts`), the lens at the anatomical eye's height (CL-Q4 as amended). A small
   body gets the 1.8 m minimum, so Pichu's camera follows about 1.1 m behind. Maps are sized from the far bound
   (`cameraClearance`), so a farther follow distance inside the far bound needs no map change; past it, it does (F99,
   F138).
2. **Camera jerks.** The lens is locked to the body ("no lag, no follow-through", owner 2026-11-28; `src/render/rig3d.ts`
   header): every probe and the eye ride the feet 1:1, and only grounded steps are smoothed (CHASE_CONFIG.step). Every
   sudden body move reaches the camera unsmoothed: the roll-off shove (F181, up to 0.22 m a tick), landings, the
   collision push (variant C), knockback, being put out of a moved object (SH4). Movement does feed the camera's
   instability. Open camera items: F263 (hops for the biggest bodies and the fastest moves), F265 (fading while turning
   in enclosed places). The references are Plants vs. Zombies: Garden Warfare 2 and Battle for Neighborville (titles
   from YouTube's oEmbed; the videos were not watched).
3. **Attack origin.** Under `rules.aim.crosshairLine` (D51, AC) every aimed shot starts on the crosshair's line where it
   passes the eye's plane and flies along it; the line passes the body at the camera's side offset. The drawn shot
   starts at the anatomy table's `mouth` and eases onto the sim's path over `SHOT_LOOK.blend` (1 m;
   `src/rules/shotlook.ts`, `src/render/shotdraw.ts`): the swerve the owner saw. The `mouth` is a default fraction of
   the body (0.6 × the sim height up, 0.9 × the footprint radius forward; `rules.anatomy.mouth`), the same for every
   species, with no per-species override (`ANATOMY_OVERRIDES` is empty). It is not read from the sprite or a model; a
   report-only lint (`scripts/anatomy-lint.ts`, F86) compares the eye with each sprite's outline. The table reserves
   other named origins (tail, horns, hands; F88); moves carry no origin.
4. **Pichu's lightning.** Thunder Shock is the `chain` archetype (`src/rules/moves.ts`): its cast calls `needTarget`
   and returns false unless an enemy is aim-assisted or within 5 m of the aim point (`src/sim/moves.ts`), hits
   instantly in 2D with no line-of-sight test, and is drawn at the ground + 0.9 m (`src/render/renderer.ts`, `chain`
   event), above a 0.3 m Pichu and above a lens at its eye: off-screen. `drain`, `barrage`, `vortex` and `strike` also
   refuse a cast without a target or manual aim.
5. **The reticle's red.** Red is the `blocked` state (`src/ui/reticle.ts`, `src/main.ts`): something stops the shot
   before its aim point. No state means "on a target"; `far` dims the crosshair.
6. **Water Gun's ground squares.** Every third tick a flying shot applies its element's agent to the ground cells
   under its x, z (radius 0.5; `src/sim/effects.ts` `projectileSystem`), at any height: a shot high in the air still
   wets the ground, cells are squares of the ground grid (X1b-3 kept the cell field), and a fast shot steps past cells.
   **The jump over a ledge:** two candidates, to be reproduced before naming one: a shot off the 3D path (`straight`
   with `A3.on` false) flies the old rule that keeps it at least 0.7 m over the ground under it, or a presentation
   step.
7. **Grounding.** Pokémon are camera-facing cards (D3): a wall corner can cross the card while the capsule is clear;
   a card wider than its footprint overhangs a log. The sudden slide matches F181; knockback may add to it.
8. **The indicators.** The ground circle is `own-marker` ("where your Pokémon stands and which way it faces"), the blue
   is the own team colour, the thin outline is the own silhouette's keyline (I2c; `src/rules/signals.ts`). The white
   element is unidentified (the white hit numbers, `FEEDBACK_TONES.damage.plain`, are one candidate).
9. **The 2D rocks:** not found in the code; a frame from the owner names them.
10. **The DS look.** The renderer draws at pixel ratio 1 with antialiasing off (`src/render/three/backend.ts`): half
    resolution on a Retina display, every edge stepped. The dot patterns: the lens dissolve (a 50 % screen door and an
    ordered dissolve on props between the lens and the Pokémon, `src/render/three/worldmat.ts`; frequent with a close
    lens), the sky's six dithered bands and the vignette's four dithered levels (Bayer 4 × 4, `src/render/three/view.ts`,
    `passes.ts`), the ordered dither of Pokémon shadows (`src/rules/actorlight.ts`), and stippled particle edges
    (`src/render/three/effects.ts`). *Corrected 2026-12-17 (D54): the owner's dark outlines were not the ink pass, see "The owner's answers for TW2" 1.* The dark outlines are the ink pass (the `lowpoly` profile's ink share 0.35 per role)
    and the own silhouette's keyline.

## The owner's walk of TW1 and TW1-R (2026-12-19)

On `main` 4aab869, the shape test ground, with two screenshots: a wide pale-blue Pokémon (Avalugg) by the change yard's
log, its lower body drawn as a flat light-blue shape and its ring on the log's top; the same Pokémon at a brown
terrace block by the worn stair, its lower body cut by the block's corner the same way. The owner's words, as given:

> There appear to be widespread clipping issues throughout the game. The attached screenshot shows a Pokémon sprite
> appearing to intersect a boulder. This is another example of the clipping issues I have encountered during gameplay.
>
> Review the fundamental logic responsible for collision detection, collision resolution, and visual interactions
> between Pokémon and environmental geometry. Determine whether these issues originate from a shared underlying problem
> rather than isolated cases.
>
> The goal is to establish a robust, generalized system that:
>
> - Works consistently across all Pokémon, regardless of their size, shape, or sprite dimensions.
> - Handles different environmental objects, terrain shapes, slopes, and elevations correctly.
> - Prevents unintended physical penetration and visually incorrect intersections.
> - Maintains consistent behaviour during movement and interactions with environmental geometry.
> - Supports new Pokémon and environmental assets without requiring individual clipping fixes.
>
> Prioritize correcting the underlying logic over applying object-specific or Pokémon-specific workarounds. Verify the
> system across a representative range of Pokémon and environmental geometry.
>
> I am unsure whether these issues originate from collision geometry, sprite rendering, depth handling, or another
> system. Investigate the actual causes before deciding how to resolve them.

> Whenever I report a gameplay issue involving a specific Pokémon, the fixes tend to focus on that individual Pokémon
> rather than the fundamental logic responsible for the issue. I noticed that some Pokémon, such as Pichu, appear to be
> pushed sideways when moving close to wall edges. For example, when a wall edge is close to the Pokémon's right side,
> the Pokémon sometimes shifts to the right as if the system is forcing it to hug the wall.
>
> Movement should remain consistent with the player's directional input. Collision handling should prevent
> penetration without introducing unintended lateral movement or pulling the Pokémon towards nearby surfaces.
>
> Investigate the underlying movement and collision logic across all Pokémon. Do not treat Pichu as an isolated case.
> Ensure the behaviour is consistent across different Pokémon sizes, collision shapes, and environmental geometry.
>
> Treat the Pokémon, object, or scenario in my feedback as an example of the problem, not as the intended scope of the
> fix.
>
> When investigating gameplay issues:
>
> - Identify the root cause and determine whether it affects other Pokémon, objects, or gameplay scenarios.
> - Review the shared systems and underlying logic before modifying individual entities.
> - Prioritize generalized solutions that work consistently across all applicable entities and scenarios.
> - Avoid entity-specific fixes, hardcoded exceptions, and temporary workarounds unless the issue is genuinely unique to
>   that entity.
> - Verify that the fix resolves the underlying issue across a representative range of applicable scenarios, not just
>   the example I reported.
>
> The goal is to build robust, reusable systems that handle existing and future content correctly by design. I should
> not need to report the same underlying issue separately for every Pokémon or environmental object.
>
> Do not assume that every issue has a universal cause. Investigate the scope first, then implement the fix at the
> appropriate architectural level.

### What the investigation measured (2026-12-19, `main` 4aab869)

Probes in a scratch folder (not in the repository); nothing in the game changed. No body overlapped a solid in any
of them: the clipping the owner saw is the picture and the camera, from three causes, and the sideways shift is the
camera. ROADMAP F316–F319 hold the numbers.

1. **A solid between the camera and the own Pokémon** (F318). Reproduced in Chrome's headless mode with Avalugg,
   Feraligatr, Tauros and Pichu at ten places (on the log, behind it, beside it, the worn stair by each wall, the
   terrace's edge, open ground, beside the slope's wall, behind the yard box): the first screenshot is Avalugg standing
   on the ground behind the log, not on it; the second is Avalugg on the stair's top step with the wall between the
   lens and its body. A ray from the lens to each sample point of the body's own columns meets the solid before the
   body's front, so a 3D model would be hidden there too; the own silhouette draws the hidden part in the team colour.
2. **The own ring is drawn over everything** (F319), so a Pokémon behind the log looks as if it stands on it.
3. **The picture is wider than the body** (F317): every roster Pokémon, median 2.0×, Avalugg 3.5×. Beside a wall, the
   body's own columns are never hidden; the picture past the body is.
4. **The sideways shift** (F316): with a wall close on the right the camera's shoulder comes in, so the Pokémon moves
   from about 27 % across the screen to 46–50 %; the body walks straight. 2,794 sim walks past every object's faces
   and corners on the test ground, five size classes: a body is never drawn toward a wall; it slides along a face that
   blocks it at a slant and is deflected away from a rock it brushes.

### The owner's answers (2026-12-19)

Asked in game terms, the recommended option first (the questions and options in ROADMAP D57):

1. TW1 and TW1-R: "Approve both (Recommended)".
2. A Pokémon's picture cut by a wall beside it: "Make bodies as wide as art" (offered: hide only where the body is
   hidden, recommended; make bodies as wide as art; draw the art smaller; leave it).
3. A solid between the camera and the own Pokémon: "Camera keeps it in view (Recommended)".
4. The shift near a wall on the right: "Try both live (Recommended)".

### Answer 2: the impact list (`/design`, 2026-12-19, for the owner to confirm)

Bodies as wide as their pictures changes what plays, so it is listed before any brief:

- **What a player feels.** Each Pokémon's body (what walls stop, what it pushes, where it fits) becomes as wide as its
  picture at its widest: Avalugg from 1.3 m to about 4.6 m across, Dugtrio about 3.5 m, Feraligatr 3.5 m, Tauros and
  Mewtwo about 3.1–3.3 m, Pichu 1.0 m. A round body is as wide every way, so a long Pokémon is as wide head-on as its
  side view (Quilava's tail). On the test ground the tunnel is 1.4 m wide inside, the worn stair 2.8 m between its
  walls and the slope 3.0 m: none of the Large or Extra Large Pokémon would fit them. Bigger bodies are bigger targets
  if hit areas follow them, and a crowd spreads wider.
- **Systems.** The size classes, which set every body today (docs/SIZING.md); the movement capsule; Pokémon pushing
  each other (docs/COLLISION.md); navigation, whose three widths (narrow, large, extra large) are built into each map's
  routes; the map generator's clearances and its check that every size reaches every place (docs/WORLDGEN3D.md); the
  hit areas; the crowd's speed (the 50-Pokémon budget, D49).
- **What stops holding.** Footprints by size class (the size rework, docs/SIZING.md); the three navigation widths
  (I3); the generator's clearance bands and the test ground's passages (SH3, F309: the log narrower than most bodies
  would be narrower than all); every replay and stuck-check baseline (re-recorded once, D8).
- **What it does not fix.** A solid between the camera and the Pokémon (answer 3, TW3) and the ring drawn over
  everything (TW7).
- **Size.** Several tasks (sizing, navigation, the maps and their checks, the baselines), with the maps rebuilt to the
  new widths; G2a's River Gorge would be designed for them.

### The owner's confirmation of answer 2 (2026-12-19)

Asked against the impact list (offered: try it first on the test ground, recommended; go ahead fully; switch to
"hide only where the body is hidden"; decide later): "Go ahead fully". `/design` then found the owner's research of the
same day on the same question (branch `research/sprite-body-mismatch`, docs/research/sprite-body-mismatch.md, not yet
on `main`), which recommends the picture rule and finds a Large body about 2.8 m wide against 3.0–3.7 m doors. Asked
whether to read it first: "Read the research first (Recommended)". The decision is open until the owner has read it
(ROADMAP D57 item 4).

### The owner's decision on answer 2 (2026-12-20)

`/design` compared the two fixes against the research: bodies as wide as their pictures (option A), or the picture
rule (option B: a part of the picture is hidden only where the body itself would be hidden). The owner: "I choose
option b". Bodies, movement, the passages a Pokémon fits, navigation, the maps and the replays stay as they are; only
how the picture is drawn changes. "Make bodies as wide as art" (2026-12-19) is replaced and was never built. Shots
still hit today's body unless the owner later chooses the research's hit-shape step (ROADMAP D57 item 4).

Asked next in game terms, the recommended option first; each answer the recommended one:

1. When to build it: "After clean picture (Recommended)": its own task, TW2-P, between TW2 and TW3.
2. Whether shots hit the picture's width too: "Decide at aiming task (Recommended)": hits stay on the body until TW4.
3. The research report: "Yes, add to records (Recommended)": docs/research/sprite-body-mismatch.md.
4. How to start: "Measure first, then fix (Recommended)": stop after the cheap part if walls cut under 5 in 100
   picture dots at fighting range; pass marks of at most 2 in 100 dots wrongly cut and nothing through cover 15 cm or
   thicker.

## The owner's answers for TW3 (2026-12-20)

`/design TW3` reported what the camera does today and offered three ways to package the work. Asked in game terms, the
recommended option first. The answers as given (ROADMAP D61; brief docs/tasks/TW3.md).

1. How to split the camera work (offered: one task with one switch, recommended; two tasks, the follow and smoothing
   first and the walls second; leave it as is): "One task (Recommended)".
2. A tree, bush or cover rock between the camera and the own Pokémon (offered: fade them with a live switch so big
   solid props move the camera like walls, recommended; big ones move the camera and grass and leaves fade; always fade,
   as today). No option picked; the answer:
   > Retain the hybrid approach, but determine camera behaviour from the gameplay properties of the obstructing
   > geometry rather than its object category.
   >
   > Use smooth, localized fading for non-tactical geometry that obstructs the camera. Preserve the normal camera
   > position whenever possible.
   >
   > Retract the camera when solid cover, walls, terrain or other gameplay-relevant geometry obstructs its position or
   > view of the controlled Pokémon.
   >
   > For geometry that provides tactical concealment, allow fading only if the concealment remains effective. Use a
   > silhouette of the controlled Pokémon when necessary to maintain character visibility without exposing hidden
   > entities.
   >
   > Keep camera occlusion, gameplay visibility, physical collision and attack line of sight independent. Camera
   > adjustments must not invalidate cover or concealment mechanics.
   >
   > Preserve player-controlled camera orientation and minimize disruption to aiming. Prevent clipping, abrupt camera
   > movement, flickering and repeated camera oscillation.
   >
   > Apply the same rules to static, dynamic, destructible and Pokémon-created geometry with equivalent gameplay
   > properties.
   >
   > Prioritize competitive fairness, camera stability, character visibility and environmental readability. Determine
   > fade amounts, transition speeds and obstruction thresholds through gameplay testing rather than arbitrary fixed
   > values.

   Differences from the options offered: the rule reads what the geometry does in play (stops shots, stops sight,
   neither), not what it is; solid cover now moves the camera (today it fades: the 2026-11-18 rule "props never stop the
   lens"); concealment may fade only while it still hides enemies.
3. When the own silhouette shows once the camera keeps the Pokémon in view (offered: only when the camera cannot,
   recommended; whenever any part is hidden, as today; remove it for the test). No option picked; the answer:
   > Use the coloured silhouette as a fallback for residual character occlusion after camera collision and geometry
   > fading have been applied.
   >
   > Render the silhouette only over the portions of the controlled Pokémon that remain visually obscured. Render the
   > full silhouette when the Pokémon is completely obscured.
   >
   > Remove the silhouette when normal visibility returns. Use smooth transitions and hysteresis to prevent flickering
   > during movement.
   >
   > Preserve the visibility of obstructing geometry. The silhouette must not alter physical collision, attack line of
   > sight, cover or concealment.
   >
   > Apply these rules consistently to all geometry with equivalent properties. Do not reveal other Pokémon through
   > geometry unless an explicit gameplay mechanic permits it.
   >
   > Determine silhouette opacity, transition speeds and activation thresholds through gameplay testing.

   Close to the recommended option, with the transitions, the hysteresis and the fairness rule added.
4. Whether to write the brief: "Write it (Recommended)".

Found while writing the brief: a fading prop shows what stands behind it (docs/RENDER3D.md, TW2), and natural hiding
hides an enemy only by depth, so an enemy behind the faded part of a bush may show (ROADMAP F328; read from the
records, not measured). The owner's answer 2 makes this a rule TW3 must keep.
