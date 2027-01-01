# The owner's check of the hit shapes (HB-V, started 2027-01-01)

Brief: docs/tasks/HB-V.md. Part A, on HB's fixed shapes at c9e18cf. The owner's words are as given.

**Verdict of test 1: not approved.** HB's one fixed shape per Pokémon is replaced as an approach (D80). Test 2 (the whole page) was
skipped: every shape on it goes.

## Test 1: what should count

Five Pokémon without a shape, moving: Corviknight, Eelektrik, Azurill, Chandelure; standing: Charmeleon. The owner:

> 1. Corviknight: Hit the entire body, including the wings, feet and tail feathers. Shots should pass through the empty spaces between these parts.
> 2. Charmeleon: Hit the entire physical body, including the tail. Pass through the tail flame.
> 3. Eelektrik: Hit the entire elongated body, including the fins and red tail tip. Pass through the empty space created when its body curves.
> 4. Azurill: Hit the main body, ears, feet and tail ball. Pass through the thin tail connecting the body and tail ball.
> 5. Chandelure: Hit the central body and solid chandelier arms. Pass through the flames and empty spaces between the arms.

Then the same five with HB's shapes:

> The biggest problem is that several shapes cover where a body part usually is, rather than where it visibly is at that moment. –2. What surprised me, and what I consider wrong:
> - Corviknight — Wrong. Much of the wings is outside the hit shape. The tail feathers are also partially excluded. The wings are substantial parts of its body, not decorative details.
> - Charmeleon — Wrong. When standing upright, a significant portion of the head is outside the hit shape. Parts of the arms and physical tail are excluded. The shape also covers empty space in some poses.
> - Eelektrik — Wrong. Much of the tail is unhittable. In some stretched poses, the shape covers empty space above the body and misses part of the head.
> - Azurill — Wrong. I like the separate shapes for the body and tail ball. However, the tail ball moves partially outside its shape, leaving hittable empty space behind.
> - Chandelure — Wrong. The front and side views are relatively convincing, but the three-quarter view misses substantial portions of the arms and covers empty space.
> Minor discrepancies around body edges, small protrusions and individual pixels are acceptable. I do not require pixel-perfect accuracy.
> I would accept None as final shapes they dont pass. Azurill's two-piece structure is a good foundation, but the pieces need to follow its movement.
>
> I am concerned that a single fixed hit shape per Pokémon may be fundamentally incompatible with our intended hit registration rules. Evaluate whether animation-dependent hit shapes or independently moving hit-shape components would provide a better long-term foundation.
>
> Keep the shapes as simple as possible while preserving intuitive and fair hit registration.

Then three kinds of shape on the same five: A, HB's fixed shape; B, pieces that move, the same from every side; C, pieces that
match the picture that is seen. The recommendation was C. The owner:

> Yes. Replace the two earlier decisions. Substantial body parts should be hittable where they appear during the animation, rather than where they usually are.
>
> Proceed with C as the preferred approach for the current sprite-based representation, subject to an architectural review.
>
> The long-term requirements are:
> - Hit registration should closely match visible, hittable body parts.
> - Cosmetic effects and meaningful empty spaces should remain unhittable.
> - Use the minimum number of simple moving shapes necessary to achieve an acceptable fit.
> - Keep damage hit shapes separate from movement and physical collision shapes.
> - Maintain authoritative, consistent combat outcomes in multiplayer.
> - Do not make the combat architecture dependent on sprite frames or an individual player's camera. Preserve support for future 3D models with animation-driven hit shapes.
> Investigate how C would handle travelling projectiles, melee attacks, area-of-effect attacks, environmental hazards, elevated camera angles and multiple observers. Determine whether attack-relative shapes or another approach can preserve visual accuracy without introducing inconsistent combat outcomes.
>
> Validate the architecture before rebuilding the entire roster. Measure visual accuracy, gameplay fairness, performance, authoring effort and animation-related exploits.
>
> Do not change Water Gun's projectile width just to compensate for hit-shape inaccuracies. Evaluate projectile size separately.
>
> Stop further work on HB's fixed shapes. Proceed with the design review and continue with Test 3 to evaluate aiming.I also noticed a detached red circle that briefly appears beneath Chandelure in the three-quarter view of option C. Investigate why this occurs.
> I think The HTML confirms that this is an actual hit-shape component, not merely a graphical artifact. It's likely a problem with the shape-fitting algorithm, although the exact cause needs investigation so please double check. This is an important distinction: a shape that accurately fits most individual frames can still have poor temporal consistency. Both need to be validated.
> Hit-shape components should remain associated with their intended body parts across animation frames. Prevent unintended detached hit shapes, sudden position jumps and unexplained changes in hittable area.
>
> Evaluate temporal consistency between consecutive animation frames in addition to individual-frame accuracy.

The red circle was a real piece of the draft, left at the floor by the fitting. The cause, and the review the owner asked for:
docs/research/hit-shape-architecture.md.

## Test 3: today's game

Offered on 2027-01-01 (a private copy of `main` c65b659 with Avalugg, Charmander, Eelektrik, Venusaur, Corviknight and Gastly as targets, extra
health for the first five). The owner:

> It feels weird because reticule doesnt give the red like its something I can shoot at when I aim at apendages or like the sides. of pokkeonm, I cant tell if this is something because of maybe reticule logic not updated and this is expected or is it because the boxes are just way to small or hard to hit. [...] like for example wings of corvinknight, the sides of venusaur and avalog like wider pokemon generally seems I cant seem to hit or the reticule doesnt update. if it is a bug make sure to solve architectural level.During Test 3, I noticed that the reticle often remains white when aiming at appendages or near the sides of Pokémon, making it difficult to determine whether an attack would hit.
>
> An independent code inspection and simulation test identified a mismatch. Target acquisition requires the reticle's centre ray to intersect the enemy, while Water Gun uses a wider projectile collision volume. Consequently, shots can damage visible enemies while the reticle remains white.
>
> I want the reticle to indicate whether the selected attack could hit a visible enemy along its actual resolved trajectory, assuming the enemy remains in its current position. Include valid grazing hits and hits on appendages.
>
> Use the same damage hit shapes, attack geometry, attack origin, trajectory, range, penetration and obstruction rules for the attack and its prediction.
>
> Keep reticle feedback separate from target acquisition requirements for moves that need an explicit target. Do not introduce aim magnetism or reveal hidden enemies.
>
> Investigate and resolve this mismatch alongside the moving-body prototype. Test body centres, edges, appendages, gaps, grazing hits, cover, moving targets and different projectile widths.
>
> Do not enlarge the Pokémon's hitboxes merely to make the reticle turn red more often. Evaluate hit-shape accuracy, projectile forgiveness and reticle feedback as separate systems.
>
> Resolve the underlying architectural cause rather than patching individual symptoms. Establish reusable rules that apply consistently across current and future attack types, Pokémon, and visual representations. Avoid duplicated collision logic and move-specific exceptions unless their gameplay behaviour genuinely requires them. The goal is correctness by architecture, so future moves and Pokémon inherit the correct behaviour without requiring individual fixes.

**Finding: both are true, and they are separate faults.** The crosshair stays white on real hits, for every kind of attack; and today's hit body misses
a third of Corviknight's picture. Red was never wrong. Numbers, cause and plan: docs/tasks/HB2.md. Decision: D81.

What others do (searched 2027-01-01; few sources, none from a studio about this exact case): a crosshair that changes on an enemy is read as a promise:
"the player expects that the bullets will definitely hit the target", and it is not recommended without "high probability"
(gamedeveloper.com, "UX design methodology of keeping cross-hair design on track"). The same article wants a blocked muzzle shown. Another
developer's answer to the camera and the muzzle that disagree is a second trace from the weapon (forrestthewoods.com, "Adventures with Guns in a
Third Person Shooter").

Not answered yet: low cover, aiming ahead of movement, and where the shots leave the Pokémon.
