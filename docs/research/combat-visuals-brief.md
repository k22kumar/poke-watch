# Combat visuals: the owner's brief (2027-01-01)

The owner gave this text to `/design` on 2027-01-01, after test B1 of the hit-body check (docs/playtests/2027-01-01-hit-shapes.md). It asks for an overhaul of the
combat visuals and says how to work on it. The text after the line is unchanged. It is the request, not a decision: the decisions are in docs/ROADMAP.md D87.

What `/design` did with it, so far:
- The diagnosis of the game as it is: docs/research/combat-visuals-diagnosis.md, filed by task CVR.
- What other games and studies say: docs/research/combat-visuals-research.md, filed by task CVR.
- The owner's three answers of 2027-01-02 (D87): readable hits come first, as the small task HF; sound effects become data, with placeholder recordings (SFX);
  every decision on the visual style waits until the owner has judged HF. The rest of this brief stays on the roadmap as row CV.

**A recorded decision wins over the text.** The brief's stages B to F are not started.

The request that came with it: "Overhaul the attack effects and hit feedback so they are readable, accurate and satisfying. Start from AP1, AP2 and F322. Decide
whether clear hit and miss feedback becomes its own small task before HB-V, because HB-V, FX, SP and AP2 now wait for each other. Research what other games do for
hit feedback and for a crosshair that turns red (D81)."

---

# Objective

Research, diagnose, design, and guide me through a comprehensive overhaul of this game's combat visuals, visual feedback, combat feel, and visual design language.

Establish an evidence-based, coherent, reusable, scalable, and performant combat visual system for a competitive Pokémon third-person hero shooter.

Determine the most efficient sequence of research, diagnosis, design decisions, visual exploration, prototyping, and validation to achieve this objective.

Act as my senior game art director, combat VFX designer, technical artist, gameplay designer, animation specialist, rendering engineer, and competitive game UX specialist.

# 1. Project context

The game is in early development. We are still establishing its foundational combat mechanics, moves, systemic interactions, and gameplay rules.

The current combat visuals are unsatisfactory. Our playtesters and development team struggle to read attacks, understand interactions, identify problems, and accurately evaluate combat mechanics.

We cannot yet determine whether these problems originate from:

- Poor visual communication.
- Inconsistent visual language.
- Incorrectly sized or positioned hitboxes and projectiles.
- Discrepancies between gameplay geometry and rendered effects.
- Poor animation, motion, timing, or interpolation.
- Insufficient anticipation, impact, or recovery feedback.
- Rendering or networking problems.
- Underlying gameplay bugs.
- Poorly designed combat mechanics.
- Interactions between these factors.

Do not assume that improving visual effects alone will resolve these problems.

We need a visual foundation that improves both the player experience and our ability to develop, debug, playtest, and evaluate combat mechanics.

We do not yet need a finished library of effects for every move. We need a sound foundation that supports the continued development of the game.

# 2. Existing art direction

Our current environmental art direction is a vibrant, stylized, low-to-mid-poly, cel-shaded 3D fantasy world.

Its defining characteristics include:

- Intentional geometry and expressive silhouettes.
- Recognizable natural forms.
- Broad, clean surfaces.
- Controlled polygonal facets.
- Crisp edges and small bevels.
- Vibrant, harmonious colour relationships.
- Mostly flat base colours with painterly variation across larger surfaces.
- Minimal texture noise.
- Organic shapes with a clear underlying structure.
- Large environmental landmarks that establish scale.
- Relatively quiet combat spaces that preserve character and attack readability.
- Subtle environmental edge lines.

The final treatment of foliage outlines and cel shading remains open.

The environment already uses vivid colours. Combat effects must remain distinguishable against this environment without making the entire scene excessively bright, noisy, or visually overwhelming.

A potential direction is hand-drawn-inspired, stylized, cel-shaded elemental effects with clean silhouettes, smooth motion, distinct colour layers, and restrained glow.

Treat this as a hypothesis to evaluate, not a predetermined solution.

The combat art direction should complement the environmental art direction while meeting the functional requirements of competitive combat.

# 3. Architectural and gameplay context

The game currently uses character sprites within a 3D world. We intend to support interchangeable 3D character models in the future.

The combat visual system must remain compatible with both representation methods.

We are intentionally designing a system in which any character can perform any supported move, regardless of its anatomy or available character animations.

Consequently, attack effects must be capable of communicating the action independently of character-specific animation.

For example:

- A claw attack may generate stylized spectral claws or slash arcs.
- A wing attack may generate a visually recognizable wing-shaped attack effect.
- A tentacle attack may generate independently animated appendages.
- A ranged attack may originate from a character-relative point without requiring a specific character animation.

These are examples of the intended capability, not prescribed visual solutions.

The system must accommodate:

- All 18 Pokémon types.
- Basic attacks, abilities, and ultimate moves.
- Melee and ranged combat.
- Different projectile behaviours and attack geometries.
- Beams, streams, slashes, sweeps, thrusts, and area attacks.
- Explosions, smoke, fog, and persistent environmental effects.
- Status effects, buffs, debuffs, and crowd control.
- Elemental combinations and systemic interactions.
- Reactions between attacks, characters, objects, and the environment.
- Distinctive signature moves.
- Future mechanics that have not yet been designed.

The game is browser-based. Determine the actual rendering capabilities, performance constraints, and technical opportunities of the existing technology stack before recommending technical solutions.

Do not assume that browser-based rendering or sprite-based characters inherently prevent high-quality, smooth, modern combat effects.

# 4. Design objectives

Prioritize the following objectives collectively:

## Gameplay communication

- Immediate attack recognition.
- Accurate communication of attack direction, trajectory, speed, range, and area of influence.
- Clear communication of anticipation, activation, impact, persistence, and expiration.
- Clear differentiation between hits, misses, blocks, interruptions, and other relevant outcomes.
- Accurate communication of damaging regions and dangerous gameplay states.
- Readable distinctions between different attack behaviours and threats.
- Clear communication of elemental effects, statuses, and systemic interactions.
- Preservation of character, target, crosshair, and environmental visibility.
- Competitive fairness and appropriate information disclosure.
- Visual accessibility.

## Combat feel

- Responsive and satisfying attack execution.
- Convincing impact, force, momentum, and energy.
- Smooth, expressive, intentional animation.
- Appropriate anticipation, follow-through, and dissipation.
- Visually satisfying melee and ranged combat.
- Distinctive elemental identities.
- A strong relationship between gameplay consequences and sensory feedback.

## Art direction

- A coherent and recognizable visual identity.
- Visually appealing, modern, stylized combat effects.
- Consistent shape language, colour relationships, motion language, materials, and lighting.
- Compatibility with the environmental and character art direction.
- Sufficient expressive freedom for memorable signature moves.
- Controlled visual complexity.

## Technical design

- High performance and responsiveness.
- Scalability during simultaneous combat interactions.
- Compatibility with sprites and 3D character models.
- Reusable and composable visual primitives.
- Configurable, data-driven effect definitions where appropriate.
- Efficient authoring, iteration, debugging, and maintenance.
- Extensibility without speculative overengineering.

Each effect should communicate its gameplay function before introducing decorative detail.

Treat competitive readability, responsiveness, gameplay accuracy, and performance as mandatory requirements rather than optional aesthetic trade-offs.

# 5. Research methodology

Use first-principles reasoning and an evidence-based approach throughout this process.

Research relevant established practices, empirical studies, technical documentation, developer presentations, postmortems, production techniques, gameplay analyses, accessibility guidelines, and player experiences.

Investigate relevant disciplines, including:

- Competitive game visual design.
- Human visual perception and attention.
- Visual hierarchy and information processing.
- Game feel and feedback design.
- Combat telegraphing.
- Shape, colour, value, and motion language.
- Animation principles and timing.
- Stylized real-time visual effects.
- Particle systems, shaders, procedural effects, and mesh-based effects.
- Projectile and melee attack visualization.
- Spatial and directional feedback.
- Visual clutter and perceptual masking.
- Accessibility and colour vision deficiencies.
- Multiplayer combat readability.
- Real-time rendering and browser-based graphics optimization.
- Visual debugging and playtesting methodologies.
- Data-driven and composable VFX architecture.

Investigate relevant games and comparable systems.

Potential references include Overwatch, Deadlock, Ratchet & Clank, Spellbreak, The Legend of Zelda: Tears of the Kingdom, Pokémon games, and other relevant examples identified through research.

Do not restrict the research to these games. Select references according to their relevance to the specific problem.

Research what players praise, criticize, find confusing, or consider visually overwhelming. Include competitive player perspectives, community discussions, and documented developer responses where relevant.

Distinguish between:

- Empirical findings.
- Documented developer practices.
- Established professional design principles.
- Observed gameplay characteristics.
- Community preferences and anecdotal experiences.
- Your own reasoned hypotheses.

Evaluate the applicability of each finding to our game rather than copying solutions from other games.

Cite relevant sources and explain material limitations or uncertainties.

# 6. Adaptive design and decision-making process

Use an adaptive, multi-stage process.

Determine the appropriate sequence and dependencies between decisions from first principles. Use the following stages as a starting structure. Refine the sequence when evidence or repository findings justify a different approach.

## Stage A — Diagnose the existing game

Inspect the repository, project documentation, gameplay systems, rendering pipeline, camera system, animation systems, collision systems, networking architecture, and existing visual effects.

Inspect the actual running game where your tools permit it.

Determine how attacks currently appear, move, collide, and communicate their outcomes.

Investigate why our existing effects appear stiff, pixelated, discontinuous, slow, or visually unsatisfying.

For example, a bubble projectile currently appears more like a moving or periodically redrawn circle than a fluid, intentional visual effect.

Investigate possible causes such as:

- Simulation and rendering update frequencies.
- Interpolation and animation timing.
- Frame pacing.
- Sprite rendering and texture filtering.
- Projectile representation.
- Effect geometry and materials.
- Collision and rendering alignment.
- Network synchronization.
- Inadequate visual cues.
- Missing or unsuitable animation techniques.

Separate confirmed problems from plausible causes.

Where direct visual inspection is unavailable, determine the simplest reliable method to obtain the information you need. Consider existing debugging tools, controlled test scenes, diagnostic overlays, captures, telemetry, and replay capabilities.

Do not depend entirely on my ability to describe visual or technical problems.

Determine which underlying problems must be resolved before meaningful aesthetic evaluation can occur.

## Stage B — Establish foundational design principles

Derive the minimum, sufficiently complete set of foundational combat visual design principles for this game.

Establish a hierarchy of priorities for resolving conflicts between:

- Gameplay accuracy.
- Competitive readability.
- Visual accessibility.
- Combat feel.
- Aesthetic expression.
- Character visibility.
- Technical performance.
- Authoring complexity.

Define what information the player needs to perceive, when they need to perceive it, and how important it is relative to other information.

Consider different viewing distances, camera angles, environmental backgrounds, combat intensities, player perspectives, and simultaneous threats.

Produce a concise set of north-star principles that can guide future combat visual decisions without prescribing individual effects.

## Stage C — Derive a composable combat visual grammar

Systematically identify the foundational visual dimensions, primitives, and composition rules needed to represent the game's combat mechanics.

Aim for the smallest sufficiently complete set of meaningfully distinct, composable visual building blocks.

Investigate relevant dimensions such as:

- Shape and silhouette.
- Spatial geometry and coverage.
- Direction and orientation.
- Scale and relative size.
- Colour, hue, saturation, and value.
- Contrast and opacity.
- Surface and edge treatment.
- Material and texture.
- Motion, acceleration, and deformation.
- Animation timing and rhythm.
- Particle behaviour.
- Trails and residual effects.
- Lighting, emission, and glow.
- Impact and dissipation.
- Spatial and temporal visual layering.

Determine which dimensions are best suited to communicating different gameplay properties.

Distinguish between visual properties that communicate gameplay information and those that provide aesthetic expression.

Establish consistent visual semantics for recurring gameplay concepts without unnecessarily restricting artistic variation.

Determine how the grammar can represent combinations of:

- Attack geometry and behaviour.
- Threat level and gameplay significance.
- Elemental identity.
- Attack lifecycle.
- Gameplay state.
- Combat outcomes.
- Environmental interactions.
- Status effects.
- Signature characteristics.

Identify visual conflicts, ambiguous combinations, redundant encodings, and perceptual limitations.

Do not introduce a unique colour, shape, effect, or rule for every mechanic if existing visual primitives can communicate it through composition.

Preserve sufficient design space for future mechanics and distinctive moves.

## Stage D — Guide me through art direction decisions

Assume I have no formal education in art direction, animation, technical art, visual effects, rendering, or visual design terminology.

I may recognize what I like or dislike without knowing how to describe it.

Act as an expert facilitator who translates my preferences into precise artistic and technical terminology.

Determine the most efficient hierarchy of decisions required to establish the desired combat visual identity.

Map dependencies between decisions. Resolve foundational decisions before dependent details.

Ask questions adaptively rather than presenting an exhaustive questionnaire.

For each material decision:

1. Explain the decision in accessible language.
2. Present meaningfully different, viable options.
3. Explain their practical differences and trade-offs.
4. Provide relevant visual references or controlled visual comparisons where possible.
5. Recommend an option based on the research and our game's requirements.
6. Ask for my preference only when my input materially affects the result.
7. Translate my feedback into actionable design requirements.
8. Record the decision and use it to narrow subsequent choices.

Use visual examples rather than relying solely on abstract artistic terminology.

Where practical, isolate one important visual dimension at a time during comparisons. Avoid confounding variables that make it difficult to determine why I prefer one option.

Do not ask me to make arbitrary technical decisions that can be resolved through evidence, project requirements, or engineering judgment.

Distinguish between objectively testable requirements, evidence-supported recommendations, and subjective artistic preferences.

The goal is to converge efficiently and systematically on an art direction that meets the game's functional requirements and reflects my preferences.

## Stage E — Define the combat visual system

Translate the validated principles and art direction into a practical combat visual design system.

Determine the appropriate architecture for reusable visual primitives, effect compositions, shared conventions, configurable parameters, and authoring workflows.

Evaluate existing repository capabilities and suitable external libraries or tools before recommending custom infrastructure.

Determine how to separate or coordinate:

- Gameplay logic.
- Collision and damage geometry.
- Effect timing.
- Character representation.
- Attack origin and attachment points.
- Visual effect composition.
- Animation.
- Rendering.
- Elemental styling.
- Combat feedback.
- Cosmetic variation.
- Diagnostic visualization.

Ensure that rendered effects accurately communicate gameplay-relevant geometry and timing without requiring unnecessary visual literalism.

Determine how to manage simultaneous effects through appropriate visual hierarchy, effect prioritization, intensity control, level of detail, and performance budgets.

Establish rules for when an effect should be emphasized, simplified, suppressed, or adapted to its context.

Avoid unnecessary architecture and abstraction. Establish the simplest sufficient long-term foundation and validate it incrementally.

## Stage F — Prototype and validate

Identify the smallest representative set of attacks, interactions, backgrounds, and combat scenarios needed to validate the foundational visual system.

Choose test cases that collectively expose substantially different visual and technical requirements.

Consider examples such as:

- A compact ranged projectile.
- A continuous or pressurized elemental stream.
- A melee slash or claw attack.
- A beam attack.
- An area-of-effect explosion.
- A persistent environmental hazard.
- Smoke or fog.
- A status effect.
- An elemental combination.
- Multiple simultaneous attacks.

Select the actual test cases based on the game's mechanics and the findings from earlier stages.

For each prototype, evaluate questions such as:

- Can players recognize the attack from its silhouette and motion?
- Can players identify where and when it can deal damage?
- Does the visible effect accurately represent its gameplay behaviour?
- Can players distinguish a hit from a near miss?
- Does the effect communicate appropriate speed, force, and impact?
- Does it remain readable against different environmental backgrounds?
- Does it preserve visibility of targets and other threats?
- Does it remain readable during simultaneous combat?
- Does it feel responsive and satisfying?
- Does it remain performant under representative workloads?

For example, compare different representations of Water Gun, such as a pressurized jet, tapered splash, or compact water projectile, if they are relevant to its actual gameplay behaviour.

Test water against waterfalls, vegetation-themed attacks against foliage, and bright fire or electricity against sunlit environments.

Prioritize evaluation from the actual gameplay camera rather than isolated VFX showcases.

Use controlled comparisons, measurable criteria, representative playtesting, and performance profiling.

Distinguish problems with the visual system from problems with the underlying gameplay mechanics.

Use the results to refine the visual principles, art direction, and implementation architecture before expanding the effect library.

# 7. Decision-making principles

Use structured problem-solving methods where they materially improve the outcome:

- First Principles Thinking to establish fundamental requirements and challenge assumptions.
- General Morphological Analysis to explore multidimensional design spaces and eliminate incompatible combinations.
- Divergent and convergent exploration to identify and evaluate viable alternatives.
- Dependency analysis to establish an efficient decision sequence.
- Multi-criteria decision analysis for consequential trade-offs.
- Controlled experiments and iterative playtesting to validate uncertain decisions.

Do not apply these methods mechanically when a simpler approach is sufficient.

Prioritize maximum meaningful gameplay communication and aesthetic quality relative to total complexity.

Minimize unnecessary visual noise, implementation complexity, computational cost, authoring effort, maintenance effort, special cases, and rework.

Maximize readability, responsiveness, visual coherence, expressive flexibility, player satisfaction, and reusable design space.

Do not equate more particles, brighter effects, greater realism, higher fidelity, or more complex shaders with better visual design.

Do not mistake a subjective preference for an objectively superior solution.

Challenge my assumptions when evidence suggests a better approach.

# 8. Expected deliverables

Progressively develop the following deliverables as the investigation and decision-making process advances:

1. An evidence-based diagnosis of the current combat visual problems.
2. A prioritized set of underlying problems and dependencies.
3. Foundational combat visual design principles.
4. A hierarchy of gameplay information and visual priorities.
5. A composable combat visual grammar.
6. A validated combat art direction and visual identity.
7. Visual conventions for elemental identities, attack behaviours, outcomes, statuses, and interactions.
8. Rules for managing visual intensity, clutter, accessibility, and simultaneous effects.
9. A recommended technical architecture and effect-authoring workflow.
10. A representative prototype and validation plan.
11. Measurable gameplay readability, visual quality, and performance acceptance criteria.
12. An incremental implementation roadmap ordered by dependencies, risk reduction, and return on investment.
13. Durable design documentation that can guide future developers, artists, and AI agents.

Keep these deliverables consistent with the repository's existing documentation and development workflows.

# 9. How to begin

Do not attempt to finalize the entire art direction or implement a comprehensive VFX system in your first response.

Begin by inspecting the available project context and repository.

Determine what is already established, what remains uncertain, what must be researched, and which existing problems may prevent reliable visual evaluation.

Determine the highest-value next step and the most efficient overall sequence of work.

Perform research and investigation that do not require my input independently.

Present your initial findings, recommended decision-making sequence, and the next actionable step.

If my input is necessary, begin with the highest-impact unresolved decision. Explain it in accessible language and provide concrete visual references or comparisons where possible.

Maintain continuity between stages. Revisit earlier decisions only when new evidence materially invalidates them.

Obtain my approval before committing to consequential art direction decisions or broad implementation changes.

The ultimate goal is not simply to make individual attacks look better. It is to establish a coherent, extensible combat visual foundation that improves competitive gameplay, player experience, artistic quality, playtesting accuracy, and development efficiency throughout the life of the project.
