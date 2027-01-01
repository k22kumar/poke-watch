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
health for the first five). Waiting for the owner's answer.
