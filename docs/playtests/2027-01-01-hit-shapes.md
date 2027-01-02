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

## Part B, test B1: the edges (2027-01-01)

Two pages, 1 and 2, in an order the owner was not told: HB2's fixed and moving bodies. Which is which is in `src/rules/hittrial.ts`, and it stays
unsaid until B1 and B2 are answered. The pages were a private copy of `main` df6a4b1, staged the same on both: Squirtle with Water Gun on left click; a near row that
stands and turns to the player (Azurill, Corviknight, Eelektrik, Chandelure, Charmeleon) and a far row that walks from side to side (Corviknight, Eelektrik, Chandelure);
health × 40, no push from shots, and the range's three loose rocks removed, because they hid Eelektrik. For B2, `&stage=2` opens one Squirtle that
shoots every 1.3 s (the game: 2.6 s) at a `strafeDamage` of 1.2 (the game: 0.3). The owner:

> Hey i noticed something werid not sure if this is known bug and will be fixed later or cause of this change. at a certain point when im alongside wall edge i noticed that it looks like as if some invisiable wall or something that blocks the corvinight or like it just looks like the rendering of corviknight just disapears into a blank invisble wall not sure how to describe. Also its really difficult to tell between the two, I think it doesnt help that the projectile and the visual effects / visual hit feedback / not really clear seem glitchy so i dont want to give wrong opinion. I would like to start a new task to overhaul the visual effect design whatever so we can have readable accurate feedback satisfying effects etc i can try to research some ideas. maybe after that then we come back to test this if taht ok? I also feel like sometimes during movement not sure which one but the reticule would turn into the hitttable one even though it looks like im not targeting anything. I am not sure but wondering if possible I feel like the reticule maybe is calculating to become red based on the projectile like the shot its about to fire instead of me just aiming, is that intentional (dont need to change just need to know so I am aware not sure if its bad or good just yet if it is the case maybe we need to do some research to see what is best practice what people say is best satisfying feedback etc). also I think for play testing generally espeically when it comes to major feel sort of things and accuracy it might help to have these types of tests something pushed out so I can ask others to pitch in and help submit to me their feeling bugs and stuff on whatever i need testing on. not sure if this needs to be seperate brief etc

**Result: no verdict.** The owner could not tell the two pages apart, and a hit is too hard to see to judge them. Part B stops here until hits are easier to read.
B1 starts again then, and B2 and B3 follow. The order of the pages stays unsaid.

**Finding 1: the "invisible wall" is the picture rule (D57 item 4), not HB2.** Where a wall hides a Pokémon's body, the rule also hides the wing that reaches past the
wall, so the wing stops in the open air. Measured with Corviknight just behind the corner of the 3.7 m cover, 10 m away, at 1280 × 720: over 19 directions 1,229 to 2,716
pixels of it show with the rule off, and 0 to 16 with it on, the same in all three settings of the hit body. Follow-up: F390.

**Finding 2: red follows the shot, as D81 asks.** The crosshair asks what the next shot would hit, from the Pokémon and with the shot's whole width, if the enemy stays
where it is. In the open it can therefore be red beside the picture: for Corviknight and Charmeleon at 3, 5, 8 and 12 m, by up to 5.7 % of the screen's height on the two
pages. That was measured standing still, not while moving.

**Finding 3: red can also be wrong.** With both hit bodies on trial, the crosshair can be red while the picture rule draws nothing of the Pokémon. At the same corner: 4 of
the 170 red aims that were looked at. In today's setting none of the 768 aims there was red. It contradicts D81 ("an enemy you can see"). Follow-up: F389.

**Ideas for `/design`, not decided:** an overhaul of the attack effects and of the hit feedback; what other games do with a crosshair that turns red; test pages that other
people can open, with a way to send their impressions and bugs to the owner.

*2027-01-02: `/design` took up the first two (ROADMAP D87; tasks CVR, HF, SFX and CV). Test pages for other people stay an idea.*
