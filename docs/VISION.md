# Player experience vision

What a player should feel and experience during a match. This file is the authoritative statement of the game's design
vision. The owner confirmed it on 2026-12-01, after three rounds of questions through `/design` (2026-11-29 and
2026-12-01).

How to use this file:
- Judge a gameplay proposal against it before the proposal is designed in detail (section 10, "The proposal test").
- The vision guides decisions. It does not approve a mechanic, a number, an objective structure or an architecture.
- The vision does not replace an earlier decision. Section 14 lists the records it puts in question.
- Change this file only on the owner's word (`/design`, D21). Record the owner's words as said, with the date.

Each statement has one of these labels, by section or inline. Text in quotation marks is the owner's own.

| Label | Meaning |
|---|---|
| Principle | Confirmed design intent. |
| Requirement | Confirmed. Every proposal must meet it. |
| Anti-goal | Confirmed. The game must avoid it. |
| Assumption | A working assumption. It holds until play or the owner says otherwise. |
| Experimental | A first direction to build and test. It is not a permanent rule. |
| Open | An unresolved decision. Nobody may treat it as decided. |
| Hypothesis | A claim that only play can show. |

Nothing in this vision has been played. The confirmed statements are the owner's intent, not tested results.

## 1. Core vision

The owner's words, 2026-12-01:

> **Be the Pokémon. Fight, grow, adapt and outsmart rivals in a living world that responds to what you are and what you
> do.**
>
> Players should feel like they are Pokémon fighting, surviving, cooperating, exploring and creatively using their
> natural capabilities within a living, reactive Pokémon world.
>
> Players should feel empowered to discover their own solutions, develop their own strategies and overcome unfavorable
> situations through mechanical skill, knowledge, creativity, cooperation and adaptation.

The player is not "simply controlling conventional shooter heroes with Pokémon-themed abilities" (2026-11-29).

## 2. Player fantasy: embodiment determines possibilities

**Principle.** What a Pokémon is decides what it can do, how the world answers it and which situations favour it.

| Layer | What it is | Who decides it |
|---|---|---|
| 1. Intrinsic traits | What the Pokémon is: anatomy, size, weight, locomotion, elemental nature, physical properties, natural capabilities. | The species, the form and the current state. It is not a build choice. |
| 2. Eligible abilities | What the Pokémon can learn or do: attacks, defences, elemental manipulation, movement. | The evidence: canonical move compatibility (important, not the only source), anatomy, element, biology, natural behaviour, lore and official depictions. |
| 3. Build choices | How the player specializes: chosen abilities, compatible passives, upgrades. | The player, inside layers 1 and 2. |

- "Maximize meaningful differences between Pokémon while minimizing unnecessary differences in the rules that govern
  them."
- Each Pokémon has a small number of distinctive, lore-grounded characteristics. It shares many abilities, upgrades and
  mechanics with other Pokémon. A Pokémon does not need a bespoke kit to have its own identity.
- Express identity through intrinsic traits and shared systems first. Add a bespoke mechanic when shared systems cannot
  express an important characteristic.
- Preserve canonical identity. Do not simulate every canonical fact.
- Each Pokémon perceives different opportunities, advantages and threats in the same place. Illustration: the same pond
  can be home ground for one Pokémon, a danger for another and a conductor for a third.
- A favourable environment or objective is an edge. Each Pokémon stays meaningfully distinct and competitively viable
  without one.

The method for one species is in `docs/POKEMON_FIRST.md`.

## 3. Pillars

**Principle.** The pillar texts are the owner's words (2026-12-01). The test questions are aids for section 10.

| Pillar | The owner's words | Test question |
|---|---|---|
| 1. Be the Pokémon | "Embodiment determines possibilities. A Pokémon's anatomy, capabilities, elemental nature, physical properties, strengths and weaknesses determine how it experiences and interacts with the world. Preserve distinct Pokémon identities while maximizing consistency between gameplay rules." | Does what this Pokémon is change what the player can do here, or only a number? |
| 2. One living world, one interconnected rulebook | "Pokémon, objects, materials, terrain, environmental conditions and wildlife interact through coherent, shared rules. The world is an active part of gameplay and an extension of every Pokémon's toolkit. Favor emergent interactions over individually scripted combinations." | Does it use the shared rules, and act the same way on Pokémon, objects, terrain, weather and wildlife? |
| 3. Player agency and creative problem-solving | "Give players tools and opportunities rather than prescribing solutions. Support multiple meaningful ways to approach problems through combat, movement, environmental manipulation, ecological interactions, cooperation and strategic decision-making. Reward players for discovering unexpected but logical applications of their capabilities. Direct combat must remain satisfying and viable." | Does the player have more than one good answer, with direct combat among them? |
| 4. Mastery, adaptation and outplay | "Reward mechanical skill, timing, positioning, prediction, knowledge, strategy, creativity and adaptation. Players should be able to recognize and exploit opportunities, overcome disadvantages and respond to changing situations. Greater intrinsic power should provide meaningful advantages, but power alone should not determine the outcome of a match." | Does a better player get more from it, and can the opponent answer it? |
| 5. Stronger together, by nature | "Pokémon possess distinct, complementary capabilities. Cooperation should emerge naturally from these differences and their interactions with shared gameplay systems. Combining capabilities should create possibilities that individual Pokémon cannot achieve as effectively alone. Do not unnecessarily require specific team compositions or make cooperation compulsory for ordinary gameplay." | Does it let different Pokémon help each other without forcing a team? |

How the pillars relate:
- Pillar 1 supplies the differences. Pillar 2 supplies the shared rules those differences act through.
- Pillar 3 is the possibilities the game provides. Pillar 4 is how well a player recognizes, evaluates and uses them.
  They stay separate: "A game can provide many options without rewarding meaningful mastery. Conversely, a game can
  reward mastery while providing relatively few strategic possibilities. I want both."
- Pillar 5 is what the differences make possible together.

## 4. Requirements and priorities

**Requirement.** Every proposal meets all five. They are not a ranked list.
- Responsiveness. Combat feel and pace are not interrupted.
- Competitive fairness.
- Readability.
- Meaningful agency.
- Counterplay.

**Principle.** Within the requirements, maximize:
- Pokémon authenticity and embodiment.
- Systemic freedom and emergent gameplay.
- Strategic depth and creative problem-solving.
- Skill expression and mastery.
- Meaningful cooperation.
- Ecological richness.
- Player enjoyment relative to gameplay complexity.

**Principle: the conflict rule.** When two of these qualities conflict, first look for a design that removes the
contradiction. Give one up only after that. The owner's example: if a large steam cloud is hard to read, investigate
its feedback, duration, density, predictability, costs and counterplay before its size is reduced or the interaction
is removed. "Preserve the greatest meaningful gameplay value with the least necessary complexity."

**Principle: competitive viability.**
- Balance Pokémon around their overall ability to contribute to match victory. Equal direct combat strength is not
  required.
- Preserve meaningful intrinsic differences in power, capabilities, strengths and weaknesses.
- Every playable Pokémon has credible opportunities to succeed. Greater intrinsic power gives meaningful advantages. It
  does not make a weaker Pokémon helpless or competitively irrelevant.
- Direct combat, knowledge, strategy, positioning, environmental manipulation, cooperation and creative problem-solving
  all have meaningful competitive value.
- No permanent competitive power is unlocked outside matches.

**Principle: low complexity, high depth.** Increase the number of applications and interactions, not the number of
abilities, controls, rules and exceptions.

## 5. How the experience is built

### 5.1 One system for fighting and for using the world

**Principle.**
- "Combat provides pressure. The environment provides possibilities. Pokémon identity determines how players can
  exploit those possibilities."
- Fighting and using the world are one activity. Both come from the same Pokémon characteristics, abilities, elemental
  properties, physics and environmental rules.
- One action, many purposes. An ability has an intrinsic function that gives different outcomes in different
  situations. Do not divide abilities into combat abilities and utility abilities where one ability can do both.
- The player learns what an ability does. The player does not memorize a list of situations where the game permits it.
- Using an ability on the world can compete with using it on an opponent. That cost is wanted.
- Direct fighting stays satisfying and viable. World use adds options. It does not become "compulsory homework".
- Problem-solving happens before, during and between fights. There are no mandatory phases.
- A problem rarely has one predetermined solution. Opponents respond, circumstances change and players adapt:
  "dynamic environmental puzzles with intelligent opponents, rather than static puzzles with scripted answers".
- A specialized utility ability or a context-sensitive action is acceptable when it gives meaningful gameplay value and
  shared systems cannot express it better.

The owner's illustration ("illustrative mechanics, not finalized ability specifications"):

| Ability | Combat use | World use | Cooperative use |
|---|---|---|---|
| Flamethrower | Damage enemies | Burn vegetation, melt ice | Free an ally from ice |
| Water Gun | Damage or displace enemies | Extinguish fires, wet surfaces | Create a conductive surface for Pikachu |
| Ice Beam | Slow or freeze enemies | Freeze water to create a crossing | Create an escape route for teammates |
| Vine Whip | Strike or restrain enemies | Pull objects, reach elevated areas | Pull an ally out of danger |

### 5.2 Elements

**Principle.** Two separate layers act on a Pokémon. Their numbers are a **Hypothesis** (section 11, H6).
- Canonical type effectiveness. The type relationships and damage principles of the mainline games are the starting
  point for combat damage. Keep recognizable strengths, weaknesses, resistances and immunities where practical.
- Physical, biological and elemental properties. A property can be intrinsic, temporary or dependent on the Pokémon's
  current state. Apply and remove a temporary property when its state changes. Shared rules govern these properties,
  informed by Pokémon lore, intuitive physical logic and gameplay requirements.
- Type effectiveness does not decide every consequence of an action. "Resistance to an attack's damage does not
  necessarily prevent its physical or environmental effects."
- Avoid redundant mechanical effects that do not provide meaningful gameplay value. Allow distinct effects to interact
  and compound when their combined consequences support strategic depth, intuitive interactions, meaningful
  counterplay, and competitive balance.
- This holds for all types and environmental systems. Type effectiveness, weather damage modifiers and physical
  interactions are independent and configurable. *(Both points: the owner, 2027-01-01, D79. They replace: "Do not give
  the same advantage or disadvantage twice through both layers.")*

### 5.3 Teammates

**Experimental.** The first ruleset: "Forces affect everyone. Direct damage affects enemies. Environmental hazards
affect everyone."
- Physical and elemental interactions stay consistent whatever the team. A direct attack does not damage an ally.
- A hazard gets no friendly immunity because a teammate made it. Burning vegetation damages anyone who enters it,
  the Pokémon that lit it included.
- Keep the source of each environmental change, for attribution, scoring and abuse detection.
- Keep the interaction rules and the consequence permissions modular, so that other rulesets can be tested without
  replacing the interaction system.
- Investigate safeguards against allied interference, accidental harm and griefing: forced displacement, trapping,
  collision and harmful status effects.

### 5.4 The living world

**Principle.**
- "A living world must first be a reactive, interconnected, and exploitable gameplay system, rather than a passive
  backdrop for combat." The world exists and behaves independently of players. Players can influence it and use it.
- One rulebook, three layers. Development order: matter, then conditions, then ecology.

| Layer | What it holds | What it adds |
|---|---|---|
| 1. Matter | Properties, physical forces, elemental effects, state changes. | The foundational interaction rules. |
| 2. Environmental conditions | Weather, temperature, wind, tides, daylight. | New sources, distributions and combinations of existing effects. Rain introduces moisture, which acts as moisture from any other source acts. |
| 3. Ecology | Wild Pokémon, their needs, habitats, territories, behaviours and relationships. | Autonomous inhabitants. A wild Pokémon can be a new source of existing forces. |

- Weather and wild Pokémon do not get separate physical or elemental rulebooks. "One rulebook does not mean one
  simulation algorithm": matter decides how heat affects vegetation, weather decides where and when rain falls, and
  ecology decides how wild Pokémon respond.
- Conditions are predictable and forecast. They are not arbitrarily random.
- Ecology is a headline feature of the eventual game. Wild Pokémon are not only scripted enemies, scenery or sources
  of rewards. They perceive their surroundings, respond to threats, pursue needs, interact with other creatures and
  react to changes. Players can discover, anticipate, manipulate and exploit their behaviour.
- A wild Pokémon responds by its needs, behaviour, perceived threats and ecological relationships. It does not become
  submissive only because a player grew stronger.
- Each wild species ideally has a defining behaviour that can be communicated simply. This does not limit its depth.
- Bounded persistence. The world remembers what happens to it when that memory creates meaningful gameplay. A change
  lasts as long as its properties, gameplay purpose and competitive consequences call for. There is no universal timer.
- The goal is not simulation fidelity. It is "maximum meaningful emergent gameplay from a minimal set of consistent,
  interconnected rules".
- A decisive environmental play is acceptable when it comes from player skill, preparation, strategy or creative system
  use, and leaves appropriate opportunities for counterplay.
- "A living world succeeds when players stop seeing the environment as scenery and start seeing it as an extension of
  their capabilities."

### 5.5 Opposition

**Principle.**
- The primary enemy is an opposing team of Pokémon that lives in the same world and follows the same rules. In
  competitive play they are player-controlled. They are adaptive opponents, not only targets.
- The environment is a secondary adversary and an opportunity: hazards, weather, terrain, wild Pokémon and changing
  conditions.
- The central challenge is to outthink, outplay and out-adapt opponents in a shared systemic world. More damage or
  better aim alone is not the whole challenge. Understanding of the Pokémon, the opponents and the world matters as
  much as mechanical execution.

### 5.6 Objectives

**Principle.** The objective types, combinations, rewards and match configurations are **Open**.
- Objectives and sub-objectives are modular, reusable and configurable.
- An objective states what players must achieve. It does not prescribe how.
- Different objective types and combinations support different strategies, Pokémon capabilities, team compositions and
  match rhythms.
- Combat, movement, environmental manipulation, ecology and cooperation all give meaningful ways to contribute.
- Some objectives or environments favour some Pokémon or builds. None requires a specific Pokémon, ability or team.

### 5.7 Kit and growth

**Principle.** The structure is **Open** (section 13).
- **Principle** (the owner, 2026-12-01, task DL: "Candy + evolve is settled"): a Pokémon earns Candy during the match,
  and the player chooses when to evolve. The rest of the structure stays open.
- The player has meaningful agency over how the Pokémon's kit develops during a match, inside layers 1 and 2.
- A dynamic ability pool filters the choices by species and form, intrinsic characteristics, canonical capabilities,
  earlier picks, the current build, compatibility between abilities, progression state and balance constraints.
- Earlier choices influence later ones, so that specialization paths are coherent and distinct. They do not
  unnecessarily remove viable later choices.
- Shared upgrades change properties such as durability, recharge time or range. An upgrade carries a trade-off or an
  opportunity cost where appropriate.
- Keep intrinsic traits apart from selectable passive abilities. A selectable passive is allowed when it creates
  meaningful specialization.
- Equivalent active ability slots are freely assignable where their activation allows it. Prefer shared input
  conventions to species-specific controls.
- In-match specialization keeps opponent readability and counterplay.
- Dominant choices must not make different Pokémon converge on interchangeable builds.
- Growth changes what a Pokémon can do, how it approaches problems and how it interacts with the world. It does not
  only raise numbers.

## 6. The match

### 6.1 Rhythm

**Principle.** Duration, map size, encounter frequency and the share of each activity are **Open**.
- The rhythm is dynamic. It creates opportunities for direct combat and team fights, exploration and traversal,
  preparation and positioning, environmental manipulation, interaction with wild Pokémon, growth, recovery and
  specialization, cooperation and adaptation.
- These activities overlap. They are not mandatory, isolated phases.
- Players can anticipate future encounters, prepare the environment, exploit favourable conditions and influence where
  and how engagements happen.
- The world gives meaningful strategic opportunities outside immediate combat. The game does not feel slow, and players
  do not repeat environmental chores.
- Modular objectives shape the rhythm. Moving objectives, forecast events, competing objectives, resource opportunities
  and changing conditions are mechanisms to investigate. None is committed.

### 6.2 Arc

**Principle.** The emotional arc is "a growing sense of capability, confidence, specialization and mastery".
- Early in a match a player relies more on positioning, caution, environmental knowledge, creativity and strategy.
- As the Pokémon grows, evolves and develops its kit, new capabilities, strategies and interactions become available.
- Playing a smaller or intrinsically weaker Pokémon stays enjoyable. It keeps opportunities to outplay a stronger one.
- Greater power brings meaningful trade-offs. It is not unconditional superiority.
- Evolution is not necessarily the only desirable progression path. A Pokémon that does not evolve has meaningful
  progression.

### 6.3 What the player feels, notices and decides

Derived from the confirmed answers. The feelings are targets, and each is a **Hypothesis** until it is played.

| Situation | Should feel | Should notice and think about | Can decide |
|---|---|---|---|
| Moving through the habitat | Curiosity. Being a creature of this size and nature. | What here is a tool, a danger or cover for this Pokémon. | The route, where to prepare, what to leave alone. |
| Before an expected fight | Anticipation. Ownership of a plan. | Forecast conditions, terrain states, wildlife nearby, the enemy team. | Where to fight, what to set up, or to go in directly. |
| In a fight | Tension. Responsive control. | Threat cues, states on Pokémon and ground, openings. | Attack directly, use the world, reposition, support an ally, counter. |
| A play that worked | "I found that." Accomplishment, surprise. | The cause and the effect. | Repeat it, vary it, build on it with a teammate. |
| A lost fight | It was fair. | The rule that decided it. | Adapt the approach, the position or the build. |
| Facing a stronger Pokémon | Wary, not helpless. | Its weaknesses, the ground, allies, wildlife. | Avoid, bait, combine, use the world. |
| Growing | Rising capability and confidence. | New possibilities, not only larger numbers. | The specialization path. |
| Helping or being helped | Connection. | Complementary capabilities. | Combine with an ally, or act alone. |

### 6.4 Knowledge and mastery

**Principle.** Public rules, discovered applications.
- The fundamental rules are consistent, understandable, accessible and taught openly.
- Players learn what properties, actions, abilities and effects do. They discover the applications and combinations.
- Visual, audio and gameplay feedback communicates: relevant properties and states, incoming threats, environmental
  changes, ability effects, cause and effect, and opportunities for counterplay.
- Before an important threat lands, a player has a reasonable opportunity to recognize it, anticipate it and respond.
  After an unfamiliar outcome, a player has a reasonable opportunity to understand why it happened.
- Discovery rewards curiosity, experimentation, observation and mastery. It does not reward access to obscure
  information.
- Mechanical skill, strategic thinking, environmental awareness, creativity, Pokémon knowledge and cooperation are
  complementary forms of mastery. Understanding how the world works is part of mastery.

## 7. What makes the game different

| Compared with | The difference |
|---|---|
| Conventional hero shooters | Identity comes from what the Pokémon is, acting through shared rules. The world is part of every kit. The kit is specialized during the match. |
| Games that use Pokémon as combat characters | Body, element and nature change what the world means to the player, not only the damage dealt. |
| Games with static environments | The world reacts, remembers, changes on a forecast and holds autonomous wildlife. |
| Games where combat, exploration, problem-solving and cooperation are separate activities | The same actions and rules serve all four. There are no separate modes or phases. |

The owner's references: "like horizon zero dawn meets zelda meets pokemon meets overwatch"; "Zelda's systemic freedom
adapted to competitive multiplayer".

## 8. Anti-goals

**Anti-goal.** The owner's words, 2026-12-01.

1. Generic shooter heroes with Pokémon appearances but without meaningful Pokémon embodiment.
2. Unnecessary context-specific interactions, artificial restrictions on ability usage and an arbitrary separation
   between combat and environmental abilities.
3. Mandatory puzzle phases, compulsory preparation and repetitive chores.
4. Objectives that unnecessarily require one prescribed solution, one specific Pokémon or one specific team
   composition.
5. Individually scripted combinations where coherent shared rules could produce the same interactions.
6. Players losing because of hidden rules, unavoidable threats or arbitrary environmental events.
7. Match outcomes predetermined by Pokémon selection, intrinsic power or progression advantages alone.
8. Wild Pokémon existing only as scenery, reward sources or scripted combat encounters.
9. Simulation, realism, interactivity or mechanical complexity that adds no meaningful gameplay value.
10. Customization systems that make distinct Pokémon converge toward interchangeable builds.
11. Frequent, trivial progression choices that interrupt gameplay without creating meaningful specialization.
12. False choices, dominant strategies and mechanics that unnecessarily invalidate alternative approaches.
13. Cooperation systems that unnecessarily remove individual agency or create excessive opportunities for griefing.

## 9. Scenarios

Illustrations of the intended experience. They are not specifications, and no mechanic in them is decided.

**The river crossing** (the owner's example, 2026-11-29). A team must take an objective across a river. Enemies defend
the bridge. The team can fight across the bridge, swim the river and flank, freeze part of the river as a temporary
crossing, give covering fire while allies cross, break the enemy's temporary route, or combine elemental abilities to
force the defenders out of position. "There is no predetermined correct solution." The defenders respond and the
problem changes.

**Small and early.** You are a small Pokémon in the first minutes. The grass that hides you is taller than you are. A
stronger rival holds the path you need. You do not meet it head-on. You read the ground: wet stone near the bank, a
territorial wild Pokémon between you and the rival, rain in the forecast. You choose the place and the moment, and the
rival's power counts for less there. You feel wary and clever, not helpless.

**The assist nobody planned.** An enemy freezes your teammate at the edge of a fight. Your flame, the same attack you
were using on the enemy, thaws them. The flame also catches the dry grass behind you. Now both teams must move, and the
fire is nobody's friend. One action helped an ally, changed the ground and cost you your cover.

## 10. The proposal test

Ask these questions of any gameplay proposal.

1. Which pillar does it serve, and which experience in section 6 does it produce? A feature, a mechanic or a design
   principle is not an experience.
2. Does it meet all five requirements (section 4)?
3. Can the shared rules express it? If it adds a rule, what does a player get for learning that rule?
4. Does it have more than one use: in combat, on the world and with allies?
5. Does it leave direct combat viable, and other approaches valid?
6. Can an opponent see it coming, understand it and answer it?
7. Does it meet an anti-goal (section 8)?
8. Where two qualities conflict, has a design that removes the contradiction been looked for (section 4)?
9. What must play show, and what is the smallest playable test? Play comes before analysis tools, and one variable
   changes at a time.

By area:
- **Pokémon and kits.** Start from what the Pokémon is (section 2, `docs/POKEMON_FIRST.md`). Name its distinctive
  characteristics. Check that it is viable without home ground, and that its build paths are distinct and readable.
- **Environments.** Give abilities materials and states to act on. Each state looks like what it is. Each change has an
  author or a forecast. Persistence leaves required objectives reachable and leaves counterplay.
- **Objectives.** State what, not how. Check that several kinds of capability can contribute, and that no single
  solution, Pokémon or team is required.
- **Wildlife.** State the species' defining behaviour simply. The species follows the shared rules. Players can
  anticipate and use it. It is never an arbitrary loss.
- **Systems.** Prefer a new source of an existing force to a new rule. Keep rules and permissions modular.

## 11. Evaluation

**Hypothesis.** These are diagnostics, not pass marks (the owner, 2026-12-01). Watch players first, then ask them to
explain what happened. Where possible compare the same setup with and without the mechanic.

| # | Hypothesis | A sign that it works | A sign that it fails |
|---|---|---|---|
| H1 | Pokémon feel distinct. | A player describes how two same-type Pokémon play differently. | "The same thing in another colour." |
| H2 | World plays fit inside fights. | Players use the world unprompted, and plain fighting also wins. | The world is ignored, or it is mandatory. |
| H3 | Bots hold up as stand-ins. | Bots use the world with the player and against the player. | The world is only a tool for beating bots. |
| H4 | Power and wits both count. | Under comparable conditions the stronger Pokémon has a meaningful advantage, and knowledge, skill, strategy and environmental opportunities let a player overcome it. A weaker Pokémon that wins as often is not a failure by itself. | Power gives no advantage, or it cannot be overcome. |
| H5 | Shared forces help teams. | Unplanned assists happen. | Allies push each other into harm, or grief. |
| H6 | Type effectiveness has the right strength. | A matchup tilts a fight. | The pick decides the fight, or a matchup has no answer. |
| H7 | Small is fun. | Players choose a small Pokémon again. | The early minutes feel like waiting. |
| H8 | The rhythm gives room. | Players prepare ground for a fight they expect. | "Slow", "chores". |
| H9 | The game is readable before and after. | A player sees an important threat in time to respond, and can say afterwards why an outcome happened. | "I could not have known", "what killed me?" |
| H10 | Ecology is a tool. | Players use wildlife on purpose. | Wildlife is named as a random loss. |
| H11 | Objectives open room for different capabilities. | Different Pokémon contribute in different ways to the same objective. | One Pokémon or one approach is always chosen. |
| H12 | Cooperation emerges. | Complementary Pokémon find combined plays nobody scripted. | Teammates act alone, or need a fixed combination. |
| H13 | Rule knowledge transfers. | A player predicts an outcome in a situation they have not seen. | Each interaction is learned separately. |
| H14 | Customization makes distinct paths. | Two builds of one Pokémon play differently. | All builds converge. |
| H15 | World changes make interesting consequences. | A change alters later decisions. | Excess complexity, frustration or disruption. |

Proposed first priority (a recommendation, not decided): test "one action, many purposes" (5.1) on the training range
with one fire, one water and one ice ability, as soon as the range's world reactions work on the 3D game.

## 12. Working assumptions

**Assumption.**
- The destination is human teams. Bots stand in for them under the same rules. This does not reopen online play.
- The competitive experience is the primary design focus. Stay compatible with future cooperative play against the
  world, without defining its rules now.
- Earlier estimates of combat duration are hypotheses for playtesting.
- A lone duel is mostly aim, movement and quick world plays. Larger world plays weigh most in team fights and between
  fights.
- Greater intrinsic power may give an advantage in a direct confrontation. Knowledge, strategy, adaptation and creative
  system use give meaningful opportunities to overcome it.
- Build choices communicate strategically relevant changes to opponents. Not every numerical upgrade needs its own
  visual or audio indicator.
- Prefer a manageable number of consequential build decisions to frequent minor ones.
- Environmental persistence does not make a required objective inaccessible and does not remove all meaningful
  counterplay.
- The one-card rulebook is a simplicity heuristic: can the world's fundamental rules fit on one card? It is not a
  limit on the game's rules.
- Pokémon stay 2D sprites with a fixed animation set (ROADMAP D3). Movement, the eye-height camera, sound and the
  world's answers carry identity, not bespoke animation.

## 13. Open decisions

**Open.** Each is decided when its system enters development, through `/design`.
- **Kit.** The ability pool's structure, selection timing, the progression system beyond Candy and the evolution the
  player times (settled, 5.7), slot assignments and the relation to the dream shop. Whether the basic attack, the
  passive and the Ultimate are fixed, selectable or influenced by earlier choices. Basic-attack configurations.
  Progression for Pokémon that do not evolve, and paths other than evolution.
- **Elements.** The numbers of type effectiveness, immunities in real-time combat, and how the two layers combine
  without a double advantage.
- **Teammates.** The safeguards, and the permanent competitive ruleset.
- **World.** The materials, forces and states. Durations of changes. The list of conditions. The ecology's behaviour
  model, needs, relationships and simulation depth.
- **Objectives.** Types, combinations, rewards and match configurations.
- **Match.** Duration, map size, encounter frequency and the distribution of activities.
- **Opposition.** The role of AI-controlled enemies and narrative antagonists. The rules of cooperative play. Online
  play.

## 14. Records in tension

The owner's rule (2026-12-01): "Do not automatically replace previous implementation decisions solely because the
vision introduces a different long-term direction. Investigate each discrepancy when the relevant system enters
development. Distinguish foundational design intent from prototype scope, experimental mechanics, implementation
constraints and unresolved design decisions."

No record below is changed by this file.

| Record | What it says | What the vision says |
|---|---|---|
| `docs/STATS_GROWTH_TARGET.md` "Prototype scope" | Out: per-species senses, signatures, passive Abilities, the type chart. (The code already applies a softened type chart and some Abilities: `docs/SQUAD.md`.) | Distinctive lore-grounded characteristics; canonical type effectiveness as the starting point (2, 5.2). |
| `docs/STATS_GROWTH_TARGET.md` "Kit and gating"; `docs/hero-shooter-pivot.md` Q27 | The primary and the Ultimate are fixed by species; Q and E come from the learnset in canonical order. | Kit construction is open (5.7, 13). |
| `docs/STATS_GROWTH_TARGET.md` "Fight length" | Confirmed target times. | Hypotheses (12). |
| `docs/STATS_GROWTH_TARGET.md` "Frame" | "Power is real… Mewtwo wins the duel." | Power is an advantage. Power alone does not decide a match (pillar 4, 4). |
| `docs/STATS_GROWTH_TARGET.md` "Breakthroughs" | A non-evolver gets zero, one or two bursts (a playtest dial). | A Pokémon that does not evolve has meaningful progression (6.2). |
| `docs/SYSTEMIC.md` "Projectiles as light bodies" | Shots of one team never interact. | Forces affect everyone (5.3, experimental). |
| `docs/ROADMAP.md` row G2a; `docs/WORLDGEN3D.md` Q11 | The first 3D objective map has one contest floor (Hold). | Objectives are modular. Hold stays valid as one objective type (5.6). |
| `docs/hero-shooter-pivot.md` Q1; `docs/ROADMAP.md` D6 | Offline against bots. Netcode is out of scope. | Competitive play between human teams is the design focus, as a destination (12). |
| `docs/WORLDGEN3D.md` Q14e | Nothing in the sim reads a map's wild species yet. | Ecology is a headline feature. The foundations must not block it (5.4). |
| `docs/Pokemon_Environment_Interaction_Specification.md` | Start with a few bounded, preset world changes. | The same build order. The persistence and ecology ambitions go further than those first steps (5.4). |

## 15. Record

- Decided through `/design` in three rounds (the owner's answers of 2026-11-29 and 2026-12-01) and confirmed on
  2026-12-01.
- Amended 2026-12-01 on the owner's word, task DL (`docs/tasks/DL.md` "Record"): 5.7's settled line and 13's "Kit"
  narrowed to match.
- Amended 2027-01-01 on the owner's word, the Water design (D79): 5.2's last point, on effects that add up.
- Built but not played by the owner in hero-shooter form, and so not evidence for this vision: push, hold and throw,
  coats and reactions, burning grass and breakable props (`docs/SYSTEMIC.md`, `docs/SQUAD.md`). The world reactions do
  not work on the 3D game until its hazards task (ROADMAP I4).
- Outside sources used in the rounds. They describe other games. What they mean for this game is inference.
  - Hunicke, LeBlanc and Zubek, "MDA: A Formal Approach to Game Design and Game Research" (2004): fix the intended
    experience before the mechanics. https://users.cs.northwestern.edu/~hunicke/MDA.pdf
  - Coverage of the GDC 2017 talk on The Legend of Zelda: Breath of the Wild: "Rather than creating unique
    interactions, create a system that causes unique interactions to occur."
    https://www.engadget.com/2017/03/12/breath-of-the-wild-gdc-talk/
  - Pokémon UNITE: a fixed passive and a choice between moves at set steps.
    https://bulbapedia.bulbagarden.net/wiki/Unite_Battle
  - Pokémon UNITE's Zapdos: long-running player complaints that one neutral creature decided matches.
    https://www.dexerto.com/gaming/pokemon-unite-players-call-for-zapdos-nerf-1618760/
  - Overwatch 2 Season 15 Perks: small in-match choices per hero in a hero shooter.
    https://overwatch.blizzard.com/en-us/news/24175767/season-15-honor-glory-overwatch-2-s-boldest-gameplay-evolution-yet/
