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
    (`src/render/three/effects.ts`). The dark outlines are the ink pass (the `lowpoly` profile's ink share 0.35 per role)
    and the own silhouette's keyline.
