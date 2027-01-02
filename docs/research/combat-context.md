> **Input, not the rule: a snapshot from 1 January 2027.** This is the owner's context document, unchanged below this
> note. The design record is [docs/COMBAT_RULES.md](../COMBAT_RULES.md) (D84), and it wins where the two differ. Two
> decisions have changed since: **D15** (one shared status meter) is replaced, and **D16** (separate dodge and block
> charges) is reopened. This document's D1 to D23 are not the roadmap's D-numbers; the repository calls them MR1 to MR23.
> Its models are paper checks. None of it is playtested.

# Pokémon hero shooter: design context

As of 1 January 2027

This is the state of a combat and upgrade design for a real-time, third-person PvP game with Pokémon heroes, as of 1 January 2027. The design exists as research, rules, small models and an interactive sandbox. No part of it has been playtested, and no damage, health or cooldown values are set.

## 1. How to read this document

The document is self-contained. It does not ask the reader to do a task. Sections 2 to 13 hold the design. Appendices A and B hold record-level data and can be left out when space is short.

### Status labels

| Label | Meaning |
| --- | --- |
| **Requirement** | The designer stated it as a condition for the work. |
| **Decision** | The designer chose it. It is a choice, not a proven fact. |
| **Working choice** | The sandbox or a model uses it. An AI assistant proposed it, and the designer has not confirmed it separately. |
| **Proposal** | Suggested, not in use as a rule. |
| **Evidence** | It comes from an outside source. The type follows: documented mechanic, empirical result, theorem, developer statement, design principle, or community view. |
| **Deduction** | Reasoning from first principles. Untested. |
| **Model result** | Output of a simplified computation. It shows what follows from the model's assumptions, not what players will do. |
| **Open** | Not resolved. |

### Where the content comes from

| Source | Date | Covers |
| --- | --- | --- |
| Status-effect taxonomy, written before the combat research | 21 December 2026 | What an effect changes on a target (Section 4) |
| Research report 1 and the designer's brief for it | by 22 December 2026 | Option model, archetypes, counter graph, kits |
| Research report 2 and the designer's upgrade proposal | by 22 December 2026 | Upgrade progression |
| Hero combat sandbox, an interactive app | 22 to 24 December 2026 | Derived counter rules, repaired graph, sample upgrades, models |
| Melee and ranged decision log, with three small models | 29 December 2026 | Decisions D1 to D18, recommendations D19 to D23, verbs, resources |

### Rules of precedence

- All decisions, working choices and proposals can be challenged, replaced or dropped. The reasons are given so that a reader can test them.
- Decisions D1 to D18 are the latest explicit choices by the designer. Where they conflict with earlier framework or sandbox content, they take precedence.
- The sandbox does not contain D1 to D23. It has no stamina, pips, status meter, verbs or kill-time setting. Section 13 lists the conflicts that this causes.
- Facts about live games were collected in December 2026. Live games change.

## 2. Background, motivation and design principles

The goal is a generative design framework: a system for finding, combining, testing and balancing combat options, not a list of existing ones.

### Motivation

- **Foundation first.** The designer wants one reusable base for hero kits, basic attacks, abilities, weapons, upgrades, specializations and trade-offs.
- **Cyclic counterplay.** Archetypes must relate like rock-paper-scissors, so that none is best in general. The relations must come from how attacks work, not from added bonuses.
- **Systemic upgrades.** The designer proposed random upgrade choices whose availability, odds and eligibility depend on earlier picks, and asked for that proposal to be challenged.
- **Melee and ranged parity.** Ranged combat tends to dominate melee in games. The designer wants both to have distinct, complementary identities, with relative value set by context, position, timing, commitment and counterplay.

### Scope

The first brief described a competitive, third-person hero shooter and asked for team interactions to be considered. Decision D1 later widened this to a general framework for any mode with 2 to 12 players, such as 1v1, 3v3, 6v6 and a 12-player free-for-all.

### Design principles (requirements)

- Low complexity and high depth. Maximize meaningful possibilities relative to the number of rules, categories, inputs and exceptions.
- Mechanical diversity. Options must differ in kind, not only in numbers.
- Distinct is not the same as orthogonal. Two archetypes can share design axes. They must not share the same counter profile.
- Meaningful trade-offs, specialization and several viable playstyles.
- Player agency. A counter shifts the odds and never guarantees a win. Skill, preparation and position can overcome it.
- Readable combat. A player can see what a threat is and what can stop it.
- Accessibility without loss of mastery, including lenticular design: a simple use on the surface and a deeper use underneath.
- Composability and systemic interactions. Few shared rules give many outcomes.
- Extensibility. New content must not force a redesign of existing content.
- Existing games are evidence and test cases, not limits.
- A mechanic is not removed only to make the framework smaller, and an archetype is not added only to make it larger.

### Methods behind the work

The framework used first-principles reasoning, general morphological analysis (all combinations of axis states, then a cross-consistency check), TRIZ (resolving contradictions), systematic inventive thinking, analogical transfer from ecology and game theory, graph theory and small simulations. Each method was used only where the problem called for it.

## 3. Terms

These definitions were written for this project. Several words have a narrower meaning here than in general use.

### Options and counters

| Term | Definition |
| --- | --- |
| **Option** | One thing a player can do: a basic attack, an ability, a weapon mode or an ultimate. |
| **Delivery** | How an option reaches its target, and what it costs and risks. |
| **Payload** | What an option changes when it lands. A payload is a set of atoms. |
| **Atom** | One irreducible change to a target, such as "block actions" or "reduce health". |
| **Design axis** | A dimension along which options vary. A change of state on an axis can change which counters apply. |
| **Counter-surface** | The tags that say what can stop an option: sightline, barrier, parry, reflect, destroy, cleanse, interrupt, reveal. |
| **Archetype** | A recurring pattern of winning and losing exchanges, with its own counters in both directions. |
| **Composite option** | An option built from axis states and atoms, such as a sticky grenade. |
| **Parameter variation** | A change in a number that does not change which counters apply. It is not a new archetype. |
| **Thematic variation** | A change in presentation with the same behaviour. |
| **Counter (archetypes)** | A counters B when A's delivery or payload exploits a commitment that B's identity requires, so that A has the better expected outcome at equal resources and skill. |
| **Hard counter** | The counter removes the target's core action, as a parry does to melee. |
| **Soft counter** | The counter shifts the odds, as a barrier does to aimed fire. |
| **Edge** | A counter drawn as an arrow from winner to loser. "A > B" means A counters B. |
| **Cycle** | Three archetypes or verbs where each one counters the next. |
| **Situation** | A condition that changes counters, such as heavy cover or a close start. |

### Kits and upgrades

| Term | Definition |
| --- | --- |
| **Kit** | A hero's four parts: basic attack, ability 1, ability 2 and passive. |
| **Share of combat time** | How much of a fight a kit part accounts for. The four shares add up to 1. |
| **Socket** | A place for one upgrade. Each kit part has one, and there is one capstone socket. |
| **Transformation** | An upgrade that changes an axis state, atoms or tags of one kit part, not only a number. |
| **Family** | The design direction of an upgrade. In the sandbox, families have the names of the ten archetypes. |
| **Capstone** | An upgrade that needs earlier picks: two of one family, or one each of two families (a duo). |
| **Offer** | The set of upgrades shown for one pick. |
| **Directed slot** | The offer slot that always comes from the family the player chose. |
| **Counterplay rule** | The rule that rejects an upgrade if the build keeps too few counters. |
| **Build shape** | Specialist: at least 70% of picks in one family. Generalist: no family repeats. Hybrid: everything between, such as two families. The cut-offs belong to the sandbox. |
| **Popularity cost** | A loss of value that grows as a build shape becomes common. |
| **Field test** | A model in which an enemy sees which builds a player favours and answers with the best of the ten archetypes. |

### Reach, resources and verbs

| Term | Definition |
| --- | --- |
| **Reach** | The distance at which an attack can affect a target. |
| **Contact** | A reach of 3 m or less. |
| **Vehicle** | What carries the effect: contact hitbox, hitscan, projectile, beam, area, tether or placed entity. |
| **Autonomy** | The attack exists in the world as its own object after release. Autonomy is separate from reach. |
| **Free-damage window** | The time a ranged attacker can hit an approaching melee attacker without a reply: (start distance − contact reach) / closing speed. |
| **Bar** | One stamina resource that ranged shots and some abilities spend. |
| **Pip** | One charge for a basic survival action, such as a dash or a block. Pips are separate from the bar. |
| **Status meter** | A counter on the victim that attacks fill. When it is full, it can trigger a status effect. |
| **Hard control / soft control** | Hard: a hold, stun, launch or throw. Soft: a slow or brief stagger. |
| **Verb** | A basic combat action with its own counters. Each move in a kit has one verb. |
| **Counter (verbs)** | Verb A beats verb B if A wins the exchange when both players commit at the same time. |
| **Regular tournament** | A counter graph where every pair has a winner and each node beats exactly half of the others. |
| **Surge** | Working name for spending one extra pip to change a move. |
| **Score index** | A player's score divided by the average score in the match. 1.0 is average. It replaces win rate, because an average player wins only 1 in 12 free-for-all matches. |

### Words with two meanings

- **Hard** describes a strong counter and also a strong control effect. The two are unrelated.
- **Meter** is an economy state of an option (heat or energy on the user). The **status meter** sits on the victim.
- **Burst** always means fast damage. It is not the name for Surge.
- **Counter** has a different definition for archetypes (expected outcome over a fight) and for verbs (one simultaneous exchange).

## 4. Option model

Every combat option is one bundle: **option = trigger + cost + delivery (axes) + payload (atoms) + counter-surface tags**. Status: deduction, used as the working model.

The payload half existed first, as the status-effect taxonomy. It had no words for reach, aim, timing, commitment or cost, so the delivery half was added.

### Payload: eleven dimensions

The taxonomy treats a status effect as a bundle of atoms plus one lifecycle, never as a named special case. Rule code reads atoms and does not branch on effect names. The dimensions are a design synthesis, tested on paper against about 15 games and about 90 effects from League of Legends and Dota 2. Completeness is argued, not proven.

| Dimension | What it changes | It is not | Atoms used in the sandbox |
| --- | --- | --- | --- |
| Quantity | Stored values that other rules read: health, stats, counters | An event in transit (Flow) | Damage, periodic damage, heal, change a stat |
| Flow | An event in transit: damage, healing, redirection, reflection, absorption | Whether the event arrives (Access) | Lifesteal, absorb, flat per-hit armour, shield, parry window, reflect projectiles |
| Access | Whether effects can reach the host | How much arrives (Flow), or visibility (Information) | Block delivery, immunity |
| Capability | Which actions the host may start or continue | Who chooses the action (Control) | Stun, root or silence |
| Control | Which agent chooses the host's actions | Removal of options (Capability) | Force an action |
| Tempo | Rate and order of the host's clocks | A stat (Quantity) | Slow cooldowns |
| Position | Where the host is, and in which presence layer | Permission to move (Capability) | Move self, displace enemy, ignore obstacles |
| Information | What the host perceives and reveals | Targetability (Access) | Conceal self, reveal enemies |
| Identity | Type, form, species, Ability, held-item rules | Attached temporary effects (Effect Set) | Change type |
| Effect Set | Effects that the host already carries | Blocking new effects (Access) | Cleanse |
| Evaluation | Credit, objectives and victory | Reward amounts (Flow) | Credit or objective |

Key taxonomy rules:

- **Structure.** An effect has an id, tags, scope, atoms and a lifecycle. An atom has a dimension, selector, operator, magnitude and mechanism (continuous, instant, periodic, triggered, delayed or aura).
- **Classification.** To classify an atom, test the dimensions in this order and use the first match: Control, Capability, Access, Flow, Quantity, Tempo, Position, Information, Identity, Effect Set, Evaluation.
- **Order for one value.** Base, set, add, scale, cap or floor, then gates (block, allow-only).
- **Order for one event.** Targeting reactions, access gates, mitigation, deferral, change to the stored value, floor.
- **Stacking.** The policy belongs to the selector, not to the named effect.
- **Shadowing.** A stronger atom hides a weaker one but does not delete it, because durations and removal rules can differ.
- **Derived states.** Conditions such as "hard crowd control" are computed from atoms and never stored as flags.

Report 1 proposed two changes to the taxonomy. The taxonomy document does not contain them yet:

1. Let atoms select by delivery tag, for example "redirect only options tagged projectile".
2. Treat turrets, walls and clones as hosts, so that they can carry effects and be targeted.

### Delivery: nine axes and one tag set

| Code | Axis | States | Resource it governs |
| --- | --- | --- | --- |
| A1 | Reach | Self, contact (3 m or less), short, mid, long, global | Space |
| A2 | Vehicle | Contact hitbox, hitscan, projectile, beam, area at point, tether, placed entity | Space and time |
| A3 | Aim demand | Precision, forgiving, lock-on, ground target, self-centred | Skill |
| A4 | Area | Single, pierce or line, cone, radius, chain | Space |
| A5 | Timing | Instant, telegraphed, charge, channel, delayed | Time |
| A6 | Commitment | Free move, slowed, rooted, animation-locked | Time |
| A7 | Persistence | Instant, lingering zone, entity with health, attached to host, mode or stance | Space and time |
| A8 | Economy | Free, ammo, cooldown, charges, meter, ultimate gauge, health, earned | Resource |
| A9 | Counter-surface (any number of tags) | Sightline, barrier, parry, reflect, destroy, cleanse, interrupt, reveal | All |
| A10 | Output curve | Burst, sustained, ramping, decaying, conditional | Time |

- Reach also covers layers (ground, air, off-field). The sandbox does not model layers.
- Four resources decide an exchange: space, time, information and economy.
- **Linked axes:** reach and vehicle; aim and area (more area means less aim demand); output and timing (high burst needs a telegraph or a cost).
- **Sometimes linked:** timing and commitment; persistence and economy.
- **Free:** the counter-surface tags. They fit any combination, so they are the main lever for creating and tuning counters.

### Size of the design space and constraints

The nine single-state axes give 4,200,000 formal combinations. The nine constraints below leave 2,579,200. Three constraints come from report 1. Six were written for the sandbox.

| ID | Type | Rejected combination | Reason | Source |
| --- | --- | --- | --- | --- |
| L1 | Logical | Contact hitbox with more than contact reach | A contact hitbox implies contact reach. Decision D5 relaxes this: a contact attack may launch an effect, but only on hit | Report 1 |
| L2 | Logical | Self reach with hitscan, projectile, beam or tether | Nothing to travel to | Sandbox |
| L3 | Logical | Self reach with any aim except self-centred | No aim needed | Sandbox |
| L4 | Logical | Ground target with contact hitbox or tether | It must land away from the user | Sandbox |
| L5 | Logical | Placed entity that is instant, attached or a mode | A placed entity stays in the world | Sandbox |
| N1 | Normative | Instant + hitscan + radius + burst | Only the sightline can stop it | Report 1 |
| N2 | Normative | Burst + instant + free | High burst needs a telegraph or a cost | Sandbox |
| N3 | Normative | Global + instant + lock-on | Nobody can see, dodge or outplay it | Sandbox |
| R1 | Redundant | Radius + precision aim | A large area makes precision irrelevant | Report 1 |

- **The raw count is not a measure of quality.** Contact attacks have 95,520 valid combinations (3.7%) and projectiles have 473,700 (18.4%). Without L1, contact attacks would have 394,100.
- **Correction.** Report 1 printed a product over eight axes (840,000) beside a total of more than 4 million. The ninth axis, output curve, was missing from the product.

### Unexplored combinations (proposals, unvalidated)

| Idea | How it works |
| --- | --- |
| Delayed hitscan | A sightline appears, then fires 0.6 s later. Time becomes a counter-surface |
| Reactive entity | A placed totem reflects the first projectile that crosses it |
| Beam that leaves terrain | A sustained beam hardens into a short wall |
| Information as ammo | Reveal marks are consumed to empower shots |
| Tempo payload | Slows enemy cooldowns instead of enemy movement |
| Type-reactive terrain | Water zones put out Fire zones, and electricity chains through water |
| Shared-health tether | Damage to one linked enemy splits across both |
| Momentum economy | Damage grows with distance travelled since the last hit |
| Health-cost burst | Costs health and refunds it on hit |

## 5. Archetypes and counter graph

Ten archetypes are linked by 27 counters in the default graph. Every archetype sits in at least two cycles of three. Status: working choice, based on deduction and model results.

### The ten archetypes

Each archetype has a default delivery. The counters in this section hold only for that default.

| Archetype | Identity | Default delivery | Strength | Weakness | Example references |
| --- | --- | --- | --- | --- | --- |
| Marksman | Kills from beyond retaliation range | Long hitscan, precision, single target, slowed, ammo, burst. Stopped by sightline and barrier | Punishes exposure | Weak up close, few targets, needs sightlines | Widowmaker, Halo sniper |
| Brawler | Wins by staying in contact | Contact hitbox, animation-locked, free, sustained, lifesteal. Parryable | Drains barriers, outlasts burst | Must cross open ground, can be kited | Deadlock heavy melee |
| Diver | Chooses the fight and deletes isolated targets | Dash plus contact hit, charges, burst. Parryable, interruptible | Bypasses range, leaves zones | Low health, collapses when caught | Tracer |
| Guardian | Holds space and neutralizes ranged fire | Placed frontal barrier, rooted, meter. Destructible | Stops aimed fire and ranged control | Static; indirect fire and close pressure go around it | Reinhardt |
| Zoner | Denies space and hits unseen targets | Mid-range telegraphed projectile, ground-targeted radius, lingering zone. Reflectable, cleansable | Goes over barriers, needs no target | Slow, weak to fast closers | Junkrat, grenades |
| Controller | Removes enemy options | Mid-range telegraphed projectile with stun or displacement. Stopped by sightline, barrier, cleanse | Catches mobile targets | Delivery can be blocked, cleanse undoes it | Ana's sleep dart |
| Riposte | Turns committed attacks against the attacker | Short parry window, animation-locked, cooldown. Interruptible | Punishes committed attacks | Useless against continuous or uncommitted damage; a miss is costly | Deadlock parry, Genji's deflect |
| Engineer | Covers ground without spending attention | Placed entity with health that aims by itself. Destructible, needs sightline | Secures flanks, detects | Static, destructible, outranged | Torbjörn's turret |
| Sustainer | Wins attrition and undoes control | Lock-on beam that heals, shields and cleanses allies | Out-heals chip damage | Low self-defence, loses to burst | Kiriko |
| Infiltrator | Picks engagements unseen | Self concealment on a meter. Revealable | Reaches unguarded positions | Area effects and detection expose it | Sombra |

**Merged candidates (deduction).** Tank is Guardian plus Brawler. Healer is Sustainer. Sniper is a Marksman parameter. Grappler is a Controller with contact delivery. Summoner is Engineer. Berserker is a cost and output pattern. Stance-switcher is a persistence state. Anti-heal is a payload. In each case the counter profile matched an existing archetype.

### How counters work

- Counters are **derived** from delivery, atoms and tags by rules (Appendix A). Nobody writes an edge by hand. If a kit part changes its delivery, its counters change.
- **Hard or soft.** Report 1 names two hard counters: Riposte > Brawler and Controller > Diver. By its own definition Riposte > Diver is also hard, so the sandbox treats it as hard. All others are soft. In the models a hard counter counts as 2 and a soft one as 1.
- **Timing.** Controller, Zoner and Engineer act before the enemy commits. Riposte and Sustainer react.
- **Skill.** Riposte and Controller counters depend on execution. Engineer and Infiltrator counters depend on placement and pathing.
- **Numbers.** Only Sustainer > Zoner depends on a numerical ratio (healing against zone damage), which makes it the most balance-sensitive edge.

### The 25 published counters

| Counter | Cause | Holds when | Weakens or reverses when |
| --- | --- | --- | --- |
| Marksman > Brawler | Out-ranges it across open ground | Open sightlines, distance beyond Brawler reach | Cover, flanks, Guardian escort. Reverses in contact reach |
| Marksman > Zoner | Instant long-range hits beat slow arcs | Sightline to the Zoner | The Zoner fires from cover |
| Marksman > Engineer | Destroys static entities from beyond their reach | Entity range is shorter | Entities are hidden or rebuilt quickly |
| Brawler > Diver | Sustained output and health outlast the burst | The Diver commits within Brawler reach | The Diver picks another target or leaves first |
| Brawler > Guardian | Contact goes around a frontal barrier and drains its health | The barrier is directional or has a health pool | Reverses against flat per-hit armour |
| Diver > Marksman | Mobility bypasses range | Flank routes exist, dash is ready | The shot lands mid-approach; allies peel |
| Diver > Zoner | Fast movement leaves zones | The Zoner is weak at point-blank | Wide or instant zones |
| Diver > Sustainer | Burst kills before healing responds | The Sustainer is isolated | The Sustainer has an escape or immunity |
| Guardian > Marksman | The barrier absorbs precision burst | The barrier faces the Marksman | The barrier breaks; off-angle |
| Guardian > Controller | The barrier blocks control projectiles | Control is a ranged projectile | Reverses against a contact grab |
| Zoner > Guardian | Arcs go over a frontal barrier and a static anchor sits in the zone | Indirect path, immobile Guardian | The Guardian moves, or the barrier is a dome |
| Zoner > Riposte | Continuous area damage gives no moment to parry | The zone lasts longer than the parry window | The Riposte reflects the projectile first |
| Zoner > Engineer | Area damage destroys clustered entities, also behind cover | Entities are clustered | Entities are spread out or shielded |
| Zoner > Infiltrator | Area damage needs no target | The Infiltrator is in the zone | Careful pathing |
| Controller > Brawler | Slows, roots and knockbacks deny contact | Control lands | Control immunity or cleanse support |
| Controller > Diver | A lock ends the mobility plan | Control is ready when the Diver commits | The Diver baits control first; cleanse |
| Controller > Riposte | Control that cannot be parried bypasses the window | Control is not reflectable | Control is a reflectable projectile |
| Riposte > Diver | The committed burst is parried | The Diver commits into the window | The Diver waits it out |
| Riposte > Brawler | A parry punishes committed melee | Melee is parryable and committed | Feints, light attacks, unstoppable states |
| Engineer > Diver | Automated entities track flankers | Entities cover flank routes | The Diver destroys an entity first. Reverses if the Diver ignores obstacles |
| Engineer > Infiltrator | Sensors detect without player perception | A sensor covers the path | The Infiltrator destroys or avoids it |
| Sustainer > Controller | Cleanse and immunity undo control | Cleanse is ready and in range | A control chain outlasts the cleanse |
| Sustainer > Zoner | Healing outpaces chip damage | Healing is at least equal to zone damage | Anti-heal, burst zones |
| Infiltrator > Marksman | Denies target acquisition | No reveal coverage | Reveal or sensor |
| Infiltrator > Sustainer | An unseen approach reaches a weak healer | No detection near the Sustainer | Team peel, area reveal |

### Three versions of the graph

| Version | Added counters | Edges | Cycles | Even pairs | Result |
| --- | --- | --- | --- | --- | --- |
| Published (report 1) | None | 25 | 11 | 20 | Riposte sits in one cycle only (Riposte > Diver > Zoner). Losing any of those three edges leaves it with none |
| **Repaired (default)** | Engineer > Riposte; Riposte > Guardian | 27 | 12 | 18 | Every archetype is in two or more cycles. No single edge is critical |
| Extended | Also Marksman > Sustainer; Controller > Zoner | 29 | 13 | 16 | Also valid. Kept for comparison |

- **Engineer > Riposte:** automated fire never commits, so there is no single moment to parry.
- **Riposte > Guardian:** a committed block, charge or bash gives the parry its moment. This is the weaker repair, because a passive barrier offers little to parry. It should be prototyped first.
- **Why both repairs.** No single added counter passes the checks. Riposte > Guardian alone pushes Brawler out. Of 760 pairs of additions, 19 pass. Of those built only from counters that the reports suggest, this pair stays closest to their text.
- **Marksman > Sustainer** follows from report 1's statement that Sustainer loses to burst. Added to the repaired graph alone, it leaves Infiltrator in use in only a third of model runs. It works when Controller > Zoner is also added.

The twelve cycles of the repaired graph:

- Marksman > Brawler > Diver
- Marksman > Brawler > Guardian
- Marksman > Zoner > Guardian
- Marksman > Zoner > Infiltrator
- Marksman > Engineer > Diver
- Marksman > Engineer > Infiltrator
- Brawler > Guardian > Controller
- Diver > Zoner > Riposte
- Diver > Zoner > Engineer
- Diver > Sustainer > Controller
- Guardian > Controller > Riposte
- Zoner > Infiltrator > Sustainer

In each line the last archetype counters the first.

### Situations

The research mostly says that a situation weakens a counter, and gives no number. The sandbox halves the counter (a setting, 50% by default). Several situations on one counter multiply.

| Situation | Effect |
| --- | --- |
| Close start | Reverses Marksman > Brawler. It is the only situation that reverses a counter |
| Heavy cover | Weakens Marksman > Brawler, Marksman > Zoner and Marksman > Engineer |
| Reveal coverage | Weakens Infiltrator > Marksman and Infiltrator > Sustainer |
| Team peel | Weakens Diver > Marksman, Diver > Sustainer and Infiltrator > Sustainer |
| Team cleanse | Weakens Controller > Brawler and Controller > Diver |
| Healing ratio | Sustainer > Zoner pays in full when healing equals or exceeds zone damage, and nothing at half |

**Delivery changes** can also reverse a counter. A Controller with a contact grab beats a Guardian and loses to a Brawler. A Guardian with flat per-hit armour beats a Brawler. A Diver that ignores obstacles beats an Engineer.

### Procedure to add an archetype

1. Set all axes and list the atoms.
2. Compute the counter-surface tags.
3. Compare the counter profile with every archetype. If it matches one, record a variant and stop.
4. List what it beats and what beats it, each with a mechanical cause.
5. Reject edges that rest only on a numerical bonus.
6. Find a cycle of three that contains it. If there is none, look for one more distinct archetype that closes a cycle.
7. If no natural partner exists, treat the case as a contradiction. Do not invent an edge.
8. Validate the whole graph again: each node wins and loses at least once, sits in a cycle, never beats or loses to everything, and the graph stays connected.

**Known incompatibility.** Full coverage and strict triangles do not fit together. Ally-only, objective and economy mechanics have no natural "beats" relation. They stay outside the graph as modifiers.

## 6. Reach, resources and verbs

Distance costs mobility, contact is free and controls the opponent's body, and basic survival actions run on separate charges. Decisions D1 to D18 are settled. D19 to D23 are recommendations that the designer has not answered.

### Framing

- **Objective (requirement).** Neither melee nor ranged is generally dominant. Relative value comes from context, position, timing, commitment and counterplay, not mainly from numbers.
- **Access problem (deduction).** With all else equal, longer reach is never worse, because it covers every situation that contact reach covers. This becomes dominance only when the ranged attacker can also keep the distance, keep the sightline, fight equally well up close, and focus fire with allies.
- **Expression problem (deduction).** Splitting, ricochet, chaining, orbiting and persisting come from autonomy, not from reach. A hitscan rifle has none of them. The design gap between melee and ranged is mostly convention.
- **Link between the two.** Free gap closers solve access but remove the decisions of the approach. If arrival is the whole skill, melee has no depth after arrival.
- **Fundamental to reach:** more reachable targets, a free-damage window during an approach, easier focus fire from separate positions.
- **Caused by surrounding rules:** low exposure, free movement while firing, control of distance, equal strength up close, autonomous effects.

**Extra damage cannot fix access.** The table shows the damage multiple that lets melee tie, for a kill time of 4 s and a contact reach of 3 m (arithmetic, illustrative). No single multiple is right at all distances. Closing speed is the strongest lever.

| Start distance | Closing speed 6 m/s | 3 m/s | 1 m/s |
| --- | --- | --- | --- |
| 3 m | 1.0 | 1.0 | 1.0 |
| 10 m | 1.41 | 2.4 | Impossible |
| 15 m | 2.0 | Impossible | Impossible |
| 25 m | 12 | Impossible | Impossible |

**Candidate source of melee depth (proposal).** The object of a contact attack is the opponent's body: facing, momentum, stagger, carry, throw and collision. A launched body has a path. It can ricochet, hit others and trigger terrain. This gives melee an equivalent of projectile behaviour. Main risk: loss of control frustrates players.

### Settled decisions

| ID | Topic | Decision |
| --- | --- | --- |
| D1 | Target | A general framework for any mode with 2 to 12 players |
| D2 | What "melee" and "ranged" describe | Individual attacks, not heroes |
| D3 | What only contact gives | Resource gain and control of the opponent's body, supported by bypassing barriers |
| D4 | What distance costs | Mobility: more reach means more slowdown while firing. Some attacks also cost a resource, so that players cannot spam from afar |
| D5 | Can contact attacks launch effects | Yes, but only on hit. This relaxes constraint L1 |
| D6 | How success is judged | Each side clearly wins its own situations and is near even across a match. Balance for high skill only |
| D7 | Mixed or pure play | Mixing both ranges is the default. A player who leans hard to one side can score as well. The kit sets the lean and has clear weaknesses. Player agency has priority |
| D8 | What spends the bar | Ranged shots and some abilities. Contact attacks are always free |
| D9 | What refills the bar | Slow refill over time plus one bonus per contact swing. Also Rest (the player sleeps and is vulnerable), neutral areas or items such as a healing pool or berry tree, and possibly other kits |
| D10 | What body control does | All hard and soft control is available. A status meter builds it up. Moves fill the meter by different amounts |
| D11 | Do bodies stop shots | A normal shot stops at the first enemy body. Piercing costs more stamina |
| D12 | Kill time | 3 to 5 s. Instant burst kills exist but are rare or earned |
| D13 | Kill credit in free-for-all | Credit for a significant share of the damage or for the last hit. The game shows clearly who made the last hit |
| D14 | Who fills the status meter and who triggers control | Every attack fills it. Contact fills it about twice as fast as a baseline, tuned per move. Contact usually triggers holds, stuns, launches and throws. Ranged attacks usually trigger slows and brief staggers. Exceptions are possible |
| D15 | How the meter works on the victim | One shared meter. The designer works out the details separately |
| D16 | Survival pips | Yes, 2 to 4. A dash or a block costs one |
| D17 | What refill spots and Rest restore | Health and stamina. Spots are contested and show a timer. A resting player wakes about 1 s after the first hit |
| D18 | Numbers across modes | The same rules everywhere. Stamina cost, refill speed and kill time (3 to 5 s) are set per mode |

### Working assumptions

- Strong contact moves cost no stamina either. Wind-up and cooldown limit them.
- Players read at most four gauges: health, stamina, pips and status meter.
- "Near even" means an average score index from 0.9 to 1.1 in free-for-all.
- "Significant" kill credit starts at 20% of the victim's health.

### Verbs (recommendation D19)

Five verbs form a regular tournament. In the order Strike, Dodge, Grab, Block, Shot, **each verb beats the next two**, and the order wraps around.

| Verb | Cost | Beats | Reason | Loses to |
| --- | --- | --- | --- | --- |
| Strike | Free | Dodge, Grab | Repeated hits catch the end of a dodge. It is faster than a grab | Block, Shot |
| Dodge | 1 pip | Grab, Block | A grab misses. A dodge goes around a frontal block | Strike, Shot |
| Grab | Free | Block, Shot | It ignores a block. Firing slows the shooter | Strike, Dodge |
| Block | 1 pip | Shot, Strike | It stops light hits from the front | Grab, Dodge |
| Shot | Stamina | Strike, Dodge | It has more reach. A stream of shots catches the end of a dodge | Grab, Block |

- The graph has 10 counters and 5 cycles. Each verb is in 3 cycles.
- Two cycles are enough to teach first. Close: Strike > Grab > Block > Strike. Far: Shot > Dodge > Block > Shot.
- Heavy, charged and area attacks are variants of Strike or Shot. A parry is a well-timed Block. They are not new verbs.
- Each counter direction is a judgement that it has a mechanical reason. Other directions are possible. For these five verbs and the listed directions, this is the only regular tournament.

### Other open recommendations

| ID | Topic | Recommendation | Reason |
| --- | --- | --- | --- |
| D20 | Pip refund | A Block or Dodge that beats the enemy action returns its pip | Without it, Dodge drops out when a pip is worth about 0.3 of a won exchange. With it, all five verbs stay in use up to about 0.5 |
| D21 | Surge | One extra pip removes one fixed weakness of a move. No raw damage bonus | A damage bonus shortens kills, and short kills favour ranged play |
| D22 | Surge input | Hold one key and press the move. Dash and Block have their own keys | Held modes cause fewer errors than modes the system keeps (empirical result, text editing) |
| D23 | Strike against Shot at point-blank range | They trade, and a won Grab pays more than a won Strike | If Strike beats Shot there, Grab is never used |

Proposed Surge effects: Strike breaks a Block. Grab gains armour against Strike. Block pushes a grabber away. Dodge passes through Strike. Shot pierces a Block.

### Decisions that wait for others

| Topic | Waits for |
| --- | --- |
| What earns an instant burst kill | D21 |
| What the winner of an exchange gets | D19, D23 |
| Timing of each verb, and which ones a player can react to | D19 |
| Surge effect of each move | D21, D22 |
| Approach tools beyond the dash; stamina cost per attack class; how a specialist kit matches mixed play | D19, D21 |
| Wall, terrain and body collisions of launched players | D23 |
| Verbs of the ten archetypes, with Brawler and Sustainer first | D19 |
| Map sightlines and cover density | D19, D23 |
| Damage and health values | All of the above |

## 7. Heroes and kits

A hero combines one primary archetype with at most one secondary, and every kit must leave counters open. Four sample heroes exist as concepts: Lucario, Greninja, Snorlax and Decidueye. None is final.

### Kit recipe (proposal)

1. Assign one primary archetype and at most one secondary.
2. Give the basic attack the default delivery of the primary archetype.
3. Give each ability one archetype function. Add a second function only as hidden depth.
4. Give the passive one atom that strengthens the identity or partly covers one weakness.
5. Keep at least one inbound counter open.
6. Make each upgrade fork trade along one axis, never a pure number increase.
7. Use Pokémon type for interactions, not only for damage multipliers.

Pokémon type is a separate layer. In the source games it is a set of multipliers. The proposal is to turn it into interactions, such as water that puts out fire zones. The sandbox does not model type.

### From option counters to hero matchups

The sandbox scores hero A against hero B as the sum over all pairs of parts: share of A's part × share of B's part × counter value. The counter value is +2 (hard), +1 (soft), 0, −1 or −2. An archetype counts as a counter to a hero when the score is −0.20 or lower. The formula and the threshold are working choices.

Valid option counters do not guarantee balanced heroes. They fail to carry over in four ways:

- **Hybrid cancellation.** Another part of the kit covers the weakness, such as a Diver that can cleanse itself.
- **Uptime gaps.** A counter exists only while its cooldown is ready.
- **Team cover.** Allies close the gap.
- **Skill asymmetry.** Execution-dependent counters swing most.

### Sample heroes

The kit concepts come from report 1. The shares of combat time were written for the sandbox.

| Hero | Archetypes | Basic attack | Ability 1 | Ability 2 | Passive |
| --- | --- | --- | --- | --- | --- |
| Lucario | Riposte + Brawler | Force Palm, contact combo (0.40) | Detect, 0.4 s parry window; success stuns and empowers the next hit (0.25) | Aura Sphere, charged homing projectile, short reach (0.25) | Steadfast, gains speed when controlled (0.10) |
| Greninja | Diver + Infiltrator | Water Shuriken, three-hit short burst (0.40) | Water dash, two charges (0.30) | Substitute, decoy and 1.5 s invisibility (0.20) | Protean, type changes to that of the last ability (0.10) |
| Snorlax | Guardian + Brawler | Belly slam, forgiving contact cone (0.40) | Block, frontal barrier, rooted while held (0.25) | Heavy Slam, displaces enemies (0.20) | Thick Fat, flat per-hit reduction against Fire and Ice (0.15) |
| Decidueye | Marksman | Charged arrow, precision crit; moving halves the charge rate (0.50) | Spirit Shackle, roots on hit (0.20) | Leafage hop, short reposition (0.20) | Long Reach, +10% range while stationary (0.10) |

### Derived matchups without upgrades (model result)

| Hero | Beats | Loses to | Near even |
| --- | --- | --- | --- |
| Lucario | Brawler 0.50, Diver 0.50, Guardian 0.40 | Riposte −0.80, Marksman −0.65, Controller −0.65, Zoner −0.25, Engineer −0.25 | Sustainer, Infiltrator |
| Greninja | Marksman 0.90, Sustainer 0.90 | Brawler −0.70, Controller −0.60, Riposte −0.60, Engineer −0.50, Guardian −0.40 | Diver, Zoner, Infiltrator |
| Snorlax | Guardian 0.60, Diver 0.40, Marksman 0.25, Engineer 0.20, Infiltrator 0.20 | Riposte −1.45, Controller −0.35, Zoner −0.25 | Brawler, Sustainer |
| Decidueye | Zoner 0.90, Brawler 0.70, Engineer 0.70, Sustainer 0.30, Riposte 0.20 | Guardian −0.70, Infiltrator −0.70, Diver −0.30, Controller −0.20 | Marksman |

- **Difference from report 1.** The report lists Zoner as a counter to Greninja. The derived rules give a near-even matchup (+0.10), because the Diver part beats a Zoner and the Infiltrator part loses to it.
- **Hero against hero.** Greninja beats Decidueye (+0.51), Decidueye beats Lucario (+0.51), Snorlax beats Greninja (+0.42), Lucario beats Snorlax (+0.24). Lucario against Greninja (+0.15) and Snorlax against Decidueye (+0.05) are near even.
- **Large value to note.** Snorlax loses to Riposte by −1.45, because most of its damage is parryable and a parry counts as hard.

## 8. Upgrade progression

Players pick a few upgrades during a match. Each upgrade fills one socket, changes one kit part and has a cost. Offers contain one slot that the player directs. The counter graph checks upgrades and does not generate them. Status: working choices from report 2 and the sandbox.

**Assumption.** Upgrades are chosen inside a PvP match or between its rounds, and they reset after the match. In PvE or persistent progression, lock-in and power spikes do much less harm, but persistent PvP progression adds a pay-to-win risk.

### The designer's original proposal and the assessment

The designer proposed a system in which earlier picks change what appears later. Report 2 kept the goal (specialists, hybrids and generalists that emerge from play) and changed most of the mechanism.

| Proposed mechanism | Assessment | Reason |
| --- | --- | --- |
| Higher odds of related upgrades | Replace with a directed slot | In a model, higher odds raise mean depth from 3.0 to 5.2 picks of 8, but about 22% of committed players still end shallow, and the chance to change direction falls from 60% to 37% |
| More options in a favoured category | Drop | It hides alternatives and slows a choice made in a live match. Laboratory evidence for choice overload is weak on average; the practical cost is time and wrong picks |
| Unlock advanced upgrades | Keep, as tag thresholds | Two matching picks unlock a capstone. Requirements need alternatives, so that players are not forced off plan |
| Unlock new behaviours | Keep, as transformations | In other games, upgrades that change how a hero plays are the strongest content |
| Restrict competing categories | Change to socket exclusivity | Hidden odds do not read as a choice. A fixed number of sockets makes the cost visible |

### Why counters and synergies stay separate

"Beats" is a relation between opponents and has a direction. "Combines with" is a relation inside one build or team and often involves more than two parts. If a counter were a prerequisite, anti-Zoner tools would unlock more anti-Zoner tools, and builds would become predictable. Both systems therefore share one tag vocabulary and keep separate relations. They are not independent, because every upgrade changes delivery and so changes counters.

### Structure in use

- **Sockets.** Basic attack, ability 1, ability 2, passive and capstone. One upgrade per socket.
- **Picks.** 3 or 4 per match. The sandbox default is 4.
- **Families.** Named after the ten archetypes.
- **Capstones.** They need two picks of one family, or one pick each of two families. They cost 2 budget units; other upgrades cost 1.
- **Cost.** Every upgrade opens a counter-surface, removes something, or takes combat time from another part. Each part keeps at least 5% of combat time.
- **Return on depth.** Even (linear). Depth is rewarded with capstones, not with rising numbers.
- **Content.** 48 sample upgrades, 12 per hero (Appendix B). 14 come from the reports and 34 were written for the sandbox.

### Offer procedure

1. Keep upgrades whose socket is free and whose requirements are met.
2. Remove upgrades that break the counterplay rule.
3. Slot 1: one upgrade from the family the player chose.
4. Slot 2: from the second pick on, one upgrade that improves the matchup against a visible enemy archetype. Otherwise, one from a family the player does not own.
5. Slot 3: any other upgrade, weighted towards ones not shown lately.
6. Never repeat an upgrade inside one offer.
7. If nothing fits, offer a floor upgrade: a small stat gain and nothing else.
8. Show all effects before the player commits.

The sandbox also contains pure chance, rising odds, rising odds with a lock, one owned slot, and a fixed two-way fork, so that they can be compared.

### Counterplay rule

- Reject an upgrade if the new build has fewer than two counters from two different archetypes.
- Reject an upgrade if it removes the last counter-surface tag of any kit part.
- At design time, reject the graph if any archetype sits in fewer than two cycles.

### Upgrade record

An upgrade record has these fields: id, hero, socket, family, axis changes, atoms added or removed, tags added or removed, synergy tags, requires, excludes, budget cost, return curve and a visible cue for opponents. Counters are computed and never written into the record. Transformations belong to one hero. Shared upgrades suit only small modifiers, because shared pools dilute hero identity.

### Example builds for Lucario (report 2)

| Build | Shape | Gains | Exposes |
| --- | --- | --- | --- |
| Mirror | Specialist | Detect reflects projectiles, longer parry window, knockback capstone. Turns the Zoner matchup | Hitscan and ground control still work. The counterplay rule forces Detect's startup to become interruptible |
| Aura Fist | Hybrid | A successful parry empowers the next palm; palms drain health | No answer at range: Zoner, Marksman, Controller |
| Aura Sense | Generalist | Mid-range sphere, Detect reveals, small healing | Loses contested exchanges to a committed specialist |

### Alternatives compared

| Structure | Strength | Cost | Status |
| --- | --- | --- | --- |
| A. Directed slot plus wild slots | Agency with some surprise | Low complexity | In use |
| B. Sockets of transformations | Real trade-offs, readable, each upgrade changes counters | Medium; authored per hero | In use |
| C. Tag-threshold capstones | Specialization and hybrid payoffs | Low to medium | In use |
| D. Adaptation slot against visible enemies | Counterplay against specialists | Medium; needs a scouting display | In use as slot 2 |
| E. Fixed fork menu | Highest competitive integrity, easy to learn | Builds become solved | Proposed fallback for ranked play |
| F. Upgrades earned by behaviour, such as parries | Specialization through play | Medium; snowball risk | Not used |

### Failure modes and proposed tests

| Failure | Cause | Structural fix | Test |
| --- | --- | --- | --- |
| Dominant path | Raw power has no cap | Budget per pick; adjust through tags, not numbers | No build above 25% in the field test |
| Too much randomness | Luck at a decisive moment | Directed slot, floor upgrade, equal tiers for both teams | Win rate across offer-luck quartiles |
| Irreversible early picks | Early choices feed later odds | One respec between rounds; low-budget early picks | Rate of changed direction after a bad opening |
| Runaway synergy | Bonuses multiply | Capstones at two tags; flattening return | Largest synergy value divided by the sum of its parts |
| Forced specialization | Each extra pick in a family is worth more | Even return plus popularity cost | All shapes survive a ±15% change |
| Lost counterplay | An upgrade removes the last counter | Counterplay rule | Every reachable build passes |
| Unreadable builds | No visible cue | Mandatory cue per upgrade | Observers name the build within 5 s |
| Choosing during a fight | Menus open in combat | Choose only at spawn or between rounds | Deaths during the selection window |
| Every game feels alike | Offers driven by category bonuses | Transformations per hero | Build variety per match |
| Content burden | Authoring per hero | 6 to 9 transformations per hero plus a few shared modifiers | Records per hero |

## 9. Models and what they showed

The models are useful for ranking rules and finding contradictions. They do not predict win rates, and none of them includes aim skill, fun or real players. All results in this section are model results.

### Counter graph

- The derived rules reproduce the 25 published counters exactly. The rules were written to do that, so a match shows consistency, not that each matchup is right.
- All 45 pairs were checked in both directions, and so were 1,024 combinations of situations and deliveries. In 960, every archetype keeps a win, a counter and a cycle. In the other 64, only Brawler falls short.
- A single exact equilibrium is misleading, because any small imbalance pushes an archetype to zero. The field shares are averages over 150 runs in which each counter strength varies by ±15%.

| Archetype (repaired graph) | Beats | Loses to | Cycles | Mean share | In use, % of runs |
| --- | --- | --- | --- | --- | --- |
| Marksman | 3 | 3 | 6 | 13% | 100 |
| Brawler | 2 | 3 | 3 | 7% | 89 |
| Diver | 3 | 4 | 5 | 13% | 100 |
| Guardian | 2 | 3 | 4 | 12% | 100 |
| Zoner | 4 | 3 | 5 | 10% | 100 |
| Controller | 3 | 2 | 3 | 9% | 99 |
| Riposte | 3 | 3 | 2 | 4% | 46 |
| Engineer | 3 | 2 | 3 | 15% | 100 |
| Sustainer | 2 | 2 | 2 | 12% | 100 |
| Infiltrator | 2 | 2 | 3 | 6% | 57 |

**If one situation lasted a whole match** (600 runs), a close start would leave Guardian in use in 0% of runs and Riposte in 18%. Heavy cover would leave Riposte in 1%. Reveal coverage would leave Infiltrator in 3%, and team cleanse would leave it in 22%. This suggests that each map needs a mix of spaces.

### Random offers

Setup: eight families, three options per offer, eight picks, one family wanted.

| Offer method | Mean depth of 8 | Shallow builds (2 or fewer) | Chance to change direction |
| --- | --- | --- | --- |
| Pure chance | 3.0 | 37% | 61% |
| Rising odds | 4.9 | 22% | 43% |
| Rising odds, then a lock | 4.9 | 27% | 0% |
| One slot from an owned family | 5.0 | 26% | 49% |
| One slot the player directs | 8.0 | 0% | 100% |

The directed slot wins by construction. The open question is how much luck stays inside it. Report 2 ran its own version and printed 5.2, 22% and 37% for rising odds. The direction of the result is the same.

### Specialist, hybrid and generalist

- **No single depth value makes all three viable.** If depth pays more than breadth, only specialists survive. If it pays less, generalists take almost everything. The balance point is a knife edge.
- **A fixed cycle between shapes** (specialist > hybrid > generalist > specialist) creates a safe band: a depth exponent from about 0.90 to 1.05 at strength 0.2, and 0.80 to 1.15 at strength 0.4. It is a hypothesis, and report 2 advises against shipping it as a rule.
- **A popularity cost** gives the same result without a fixed cycle. At a strength of 0.70, all shapes survive for a return on depth from about 0.85 to 1.20.
- **A steep S-curve removes generalists,** with or without the popularity cost. This contradicts report 2, which recommended an S-curve.
- **Limit.** The popularity cost is an assumption. The game has no mechanic that creates it yet.

### Field test of sample builds

Setup: full builds of each hero at 4 picks, an enemy who answers with the best archetype, counter strengths varied by ±15%, 400 runs. The target is that no build holds more than 25%.

| Hero | Top build, 4 picks | Specialist / hybrid / generalist, % of field | Top build, 3 picks |
| --- | --- | --- | --- |
| Lucario | 22% | 36 / 50 / 14 | 21% |
| Greninja | 13% | 40 / 44 / 17 | 17% |
| Snorlax | 22% | 42 / 38 / 20 | 17% |
| Decidueye | 17% | 18 / 39 / 43 | 18% |

- The samples were tuned to reach this result. Before tuning, one build took 48% of Lucario's field and 47% of Decidueye's. Tuning changed 32 of 48 upgrades by moving combat time between parts and adding counter-surfaces.
- At 3 picks, Snorlax has no viable specialist build.
- At 5 picks every socket is full. Only hybrid builds last, and one Decidueye build takes 46%.
- On the published graph, one Snorlax build takes 40%. The samples are tuned for the repaired graph.
- If hard counters counted the same as soft ones, one Lucario build would take about 31%.
- Without the counterplay rule, 12 of 529 reachable builds leave fewer than two counters. With the rule, 517 builds remain and all pass.

### Free-for-all model of melee and ranged

Setup: 12 simple bots, equal health, speed and damage per second. Contact reach 3 m, ranged reach 25 m, ranged accuracy 80%, kill time 4 s, respawn, the last hit scores. Each value averages 30 to 40 matches, with an error of about ±0.02 to ±0.05.

| Rules | Melee score index, 50 m map | 80 m map with 45 pillars |
| --- | --- | --- |
| None | 0.40 | 0.37 |
| Melee damage ×2 | 0.50 | 0.46 |
| Slowdown while firing (×0.5) | 0.50 | 0.52 |
| Stamina cost for shots (20 per second) | 0.70 | 0.62 |
| Ranged damage ×0.5 | 0.71 | 0.63 |
| **Slowdown + stamina + dash on one shared bar** | **1.10** | **1.12** |
| Same, dash on its own bar | 0.83 | 0.75 |
| Same, without the slowdown | 1.01 | 1.00 |
| Same, without the stamina cost for shots | 0.66 | 0.69 |
| Same, without the dash | 0.82 | 0.77 |

With slowdown, stamina and dash on one shared bar:

- **Kill time decides who leads.** The melee index is 0.70 to 0.72 at 2 s, 0.93 to 0.98 at 3 s, 1.10 to 1.12 at 4 s and 1.22 to 1.31 at 6 s.
- **Mixed play leads.** With four players of each style, mixed scores 1.21, ranged 0.91 and melee 0.88.
- **A stamina cost becomes structural only when shots and dashes share the bar,** because each shot then uses up part of the escape. Alone, a cost of 20 per second only matches half ranged damage.
- A refill from contact hardly changes scores. It changes pace and incentive, which bots do not feel.
- Slowing a held target gives melee no advantage, because other players share the kill.
- Shots that stop at the first body raise melee by about 0.06.
- Credit for the most damage raises melee from 1.10 to 1.33 on the 50 m map and has no effect on the 80 m map.
- In 93% to 98% of kills, more than one player had damaged the victim.
- In 1v1, the same rules give melee 1.20.

### Second combat model: modes, pips, status meter, refill spots

Base rules: slowdown while firing, shots cost 20 per second, refill 12 per second plus 10 on contact, 2 pips of 8 s each, shots stop at the first enemy body, contact fills the status meter in 2.5 s and ranged fire in 5 s, hard control lasts 1.2 s, kill time 4 s. In 1v1, 3v3 and 6v6, one side is all melee and the other all ranged. The table shows the melee score index, averaged over 20 to 40 matches.

| Change from the base rules | 1v1 | 3v3 | 6v6 | Free-for-all, 12 |
| --- | --- | --- | --- | --- |
| None | 1.01 | 0.68 | 0.59 | 0.95 |
| Dash on the shared bar, no pips, no meter | 1.28 | 1.02 | 0.90 | 1.13 |
| All attacks fill the meter equally | 0.83 | 0.57 | 0.48 | 0.96 |
| Only contact can trigger control | 1.01 | 0.68 | 0.59 | 0.96 |
| Shots cost 25, refill 8, kill time 5 s | 1.18 | 0.98 | 0.90 | 1.34 |
| Kill time 3 s (no meter) | 0.63 | 0.48 | 0.36 | 0.74 |
| Kill time 5 s (no meter) | 1.03 | 0.80 | 0.72 | 1.07 |
| 3 refill spots, stamina only | 0.92 | 0.62 | 0.47 | 0.83 |
| 3 refill spots, health only | 1.26 | 0.81 | 0.64 | 1.03 |
| 3 refill spots, health and stamina | 1.19 | 0.70 | 0.50 | 0.90 |
| Rest (3 s, wakes about 1 s after a hit) | 1.01 | 0.62 | 0.47 | 0.93 |

- **No tested set of numbers is near even in every mode.** In free-for-all, ranged players also shoot each other. In a team, they do not. This supports D18.
- **Pips are safe in free-for-all.** With 2 or 3 pips, melee stays from 0.90 to 0.96. A recharge time from 4 to 14 s changes little.
- **Extra pips partly replace stats.** With 90 against 110 health, one extra pip raises the weaker group from 0.93 to 0.97, and a second adds nothing.
- **Repeated control needs protection only for fast control kits.** If contact fills the meter in 1 s, 19% of holds in free-for-all repeat within 2 s. With 2 s of immunity, none do.
- **Every stamina source favours ranged play,** because contact attacks are free. Health sources favour melee.
- **Mixed play still leads** in free-for-all: 1.24, against 0.96 for ranged and 0.80 for melee. Pure bots have no tool at the other range. Real kits do.

### Verb graph and Surge

Eight candidate verbs were tested (Strike, Grab, Block, Dodge, Shot, Heavy, Blast, Parry) in every set of 3 to 7, with only the counter directions that were judged to have a mechanical reason.

| Number of verbs | Do all verbs stay useful when rewards vary by 25%? |
| --- | --- |
| 4 | No. About 2 of 4 stay in use |
| 5 | Yes. The least used verb is in use in 98% of tests |
| 6 | No. About 4 of 6 stay in use |
| 7 | Partly. About 6.5 of 7, but with 17 counters to learn |

- All five verbs stay in use in 97% of tests if rewards differ by up to 30%, and in 79% at 40%.
- **Weak spot: point-blank range.** If Strike beats Shot there, Grab is never used. If the two trade, Grab is in use in about 44% of tests, and in about 64% if a won Grab pays 1.75 times a Strike.
- **Surge.** With the pip refund, all verbs stay in use and 34% of actions use Surge, for a pip value from 0.1 to 0.5 of a won exchange. Surge on the three attacks only, with a piercing Shot, removes a verb from use in nearly every test.
- **Raw damage is the wrong Surge bonus.** In the free-for-all model with 3 pips, +100% damage for 1 s lowers melee from 0.94 to 0.77, and +200% lowers it to 0.64.
- **Triangle-faced solids (deltahedra)** were tested as a shape for the verb graph. Of the eight convex ones, only the octahedron can have a cycle on every face, and it then contains three pairs of verbs with identical counters. The five-verb graph is better.

### What the models leave out

- **Counter graph and builds:** damage numbers, cooldown lengths, maps, aim skill, height, team fights and type matchups.
- **Free-for-all and mode models:** height, throws, wall hits, barriers, parries, aim differences, blocks, abilities, Guardians and healers. Bots follow simple rules and do not ambush refill spots.
- **Verb graph:** it is one simultaneous guess between two players. It has no reaction time, distance changes, third players or kits.

## 10. Evidence and sources

Outside evidence supports parts of the design, such as skill-dependent cycles and the risk of category bonuses. None of it tests this design. Many live-game details come from wikis, guides or press reports.

The "Checked" column says whether the page was opened again in December 2026 after the research report cited it. "Report only" means that the claim rests on the research report.

### Upgrades and progression in other games

| Claim | Type | Source | Checked |
| --- | --- | --- | --- |
| Overwatch Perks (18 February 2025) offer a fixed choice of two minor perks at level 2 and two major perks at level 3 | Documented | [Xbox Wire](https://news.xbox.com/en-us/2025/02/12/deep-dive-overwatch-2-new-perks-system/) | Yes |
| Blizzard added a one-button quick select to reduce stress in a fight | Developer | [Total Gaming Network](https://totalgamingnetwork.com/feeds/3535449-perk-up-a-deep-dive-into-overwatch-2s-new-perks-system) | Page not readable |
| Overwatch Stadium powers are a fixed list and permanent once chosen | Documented | [Overwatch wiki](https://overwatch.fandom.com/wiki/Stadium) | Page not readable |
| On 28 June 2026, about 3% of daily players were in Stadium Ranked and about 3% in Unranked. It gets balance updates, rank resets and rewards, but no new heroes or maps | Developer | [Blizzard](https://overwatch.blizzard.com/en-us/news/24289101/director-s-take-future-formats/) | Yes |
| A Stadium power for Mercy became a dominant pick, although the list was fixed | Developer | [Overwatch wiki](https://overwatch.fandom.com/wiki/Mercy/Stadium) | Page not readable |
| Apex Legends Season 20 (February 2024) offers two-way upgrades at levels 2 and 3 | Documented | [VGKAMI](https://vgkami.com/apex-legends-season-20-breakout-patch-notes-all-major-changes-explained/) | Levels and date only |
| From 27 February 2026, Pokémon UNITE players can pick moves before a match, or in Battle Prep after they see both teams. Reasons given: fewer wrong picks and more focus on the fight | Documented, developer | [Pokémon Community](https://community.pokemon.com/en-us/discussion/22593/changes-to-learning-moves-during-battle) | Yes |
| Pokémon UNITE ends service on 23 March 2027 | Documented | Official notice, 27 October 2026 | Report only |
| Dota 2 removed Facets in patch 7.41 (24 or 25 March 2026, by time zone). Valve gave no reason; reporters point to balance trouble | Documented, press | [BLAST](https://blast.tv/dota/news/facets-removed-in-dota-2-patch-741-gameplay-update) | Yes |
| League Arena offers its strongest items at random, because a best build always exists otherwise | Developer | [Riot](https://www.leagueoflegends.com/en-gb/news/dev/dev-arena-round-three/) | Yes |
| Riot removed trait set bonuses from ARAM Mayhem in patch 26.12, because builds became alike and traits outshone champions | Developer | [Riot](https://www.leagueoflegends.com/en-us/news/dev/dev-augmentmaxxing-aram-mayhem/) | Yes |
| Deadlock gives stepped bonuses for spending in one category, from 4,800 to 16,000 souls (May 2026). A fan guide recommends spreading the spending | Fan guide | [dead-lock.wiki](https://dead-lock.wiki/guides/deadlock-items-explained) | Yes |
| Hades gates its Duo and Legendary boons behind earlier boons. Some Hades II players find the requirements too narrow | Community | [teemo.dev](https://teemo.dev/game-design/hades/systems/boons-and-gods-reference/), [Steam](https://steamcommunity.com/app/1145350/discussions/2/4353373056338025006) | Report only |
| Heroes of the Storm moved from a shared talent pool to one tree per hero, because shared talents diluted heroes | Developer | No link kept | Report only |
| Marvel Rivals Team-Ups depend on a teammate, which needs team-level edges | Documented | [senseos.gg](https://senseos.gg/guides/marvel-rivals/how-team-ups-work/) | Report only |

### Theory and design principles

These rows rest on the research reports. Only the Moon-type theorem was looked up again, through a search result.

| Claim | Type | Source |
| --- | --- | --- |
| Any symmetric zero-sum game of this kind splits into a ranking part and a cyclic part | Theorem | [Balduzzi et al.](https://arxiv.org/pdf/1901.08106) |
| In real games the cyclic part shrinks at the highest skill. Deduction from this: unequal raw power flattens cycles | Empirical | [Czarnecki et al.](https://arxiv.org/html/2004.09468v1.pdf) |
| In a strongly connected tournament, every node lies on a cycle of three. Graphs with even pairs have no such guarantee, so each cycle must be checked | Theorem | [Moon-type theorems](https://arxiv.org/pdf/2311.13377) |
| The shape of a trade-off decides whether one generalist or several specialists win | Theory and empirical (ecology) | [Trade-off geometries](https://www.researchgate.net/publication/255651867_Trade-Off_Geometries_and_Frequency-Dependent_Selection) |
| Specialists can persist if they choose where to compete, or if rarity is an advantage | Empirical (ecology) | [Wilson and Yoshimura](https://www.semanticscholar.org/paper/On-the-Coexistence-of-Specialists-and-Generalists-Wilson-Yoshimura/6d0f8d247a795a91ce6d240ee26a130835ae05e8), [Resource specialization](https://www.researchgate.net/publication/7301799_The_Evolution_of_Resource_Specialization_Through_Frequency-Dependent_and_Frequency-Independent_Mechanisms) |
| Under increasing returns, small early events can lock in a worse option | Theory | W. Brian Arthur, 1989 |
| Three competing bacterial strains coexisted when contact was local, and diversity collapsed when everything mixed. For maps this is only an analogy | Empirical (ecology) | Kerr et al., Nature, 2002 |
| Lizard mating types show a natural three-way cycle | Empirical (ecology) | [Sinervo and Lively, 1996](https://doi.org/10.1038/380240a0) |
| The mean effect of choice overload is near zero over 50 experiments with 5,036 people, with large variation | Empirical | Scheibehenne, Greifeneder and Todd, 2010 |
| Units should differ in kind, not only in numbers | Principle | [Harvey Smith, GDC 2003](http://what-when-how.com/Tutorial/topic-916bp3fs4/Fundamentals-of-Game-Design-351.html) |
| StarCraft II units are less than fully orthogonal, although the game is considered balanced | Empirical | Makin and Bangay, 2017 |
| Counterplay should be possible, clear and interesting. Stronger effects should leave more room for a response | Developer | [GDC 2013 notes](https://leagueoflegends.fandom.com/wiki/User_blog:JAlbor/GDC_2013:_Teamplay_and_Counterplay_in_League_of_Legends), [Riot, 2021](https://www.leagueoflegends.com/en-pl/news/dev/quick-gameplay-thoughts-may-14/) |
| Uneven payoffs make rock-paper-scissors interesting | Principle | [Sirlin](https://www.sirlin.net/articles/designing-yomi) |
| Randomness close to a decision acts like random outcomes | Principle | [Burgun](https://www.gamedeveloper.com/design/randomness-and-game-design) |
| Elements that change the state of materials give many outcomes from few rules | Developer | [Breath of the Wild](https://gamesbeat.com/the-legend-of-zelda-breath-of-the-wild-makes-chemistry-just-as-important-as-physics/) |
| Deadlock's parry stuns a melee attacker and has a cooldown when it misses | Documented, community tests | [Deadlock parry](https://danielhaynes.co.uk/deadlock-the-parry-mechanic), [timings](https://senseos.gg/guides/deadlock/how-parry-works/) |

### Melee, ranged, resources and verbs

These rows come from the decision log of 29 December 2026. They were not opened again for this document.

| Claim | Type | Source |
| --- | --- | --- |
| Riot's lead champion designer calls range intrinsically very strong. Melee champions get stats, gap closers and control in return | Developer opinion | [spilled.gg](https://spilled.gg/riots-lead-designer-finally-explains-favorite-melee-champion-keeps-getting-destroyed-ranged-attackers) |
| When a melee kit succeeds by being in range, melee against melee becomes a stat check | Developer analysis (read as a search extract) | [Riot, 2016](https://nexus.leagueoflegends.com/en-us/2016/12/dev-on-evolving-the-laning-fighter/) |
| Reinhardt worked because his shield gave him something to do besides swinging | Developer opinion | [Goodman Q&A](https://us.forums.blizzard.com/en/overwatch/t/brigitte-gameplay-q-a-with-geoff-goodman/37252/299) |
| First-person view and fast pace favour range | Developer opinion | [PC Gamer](https://www.pcgamer.com/the-future-of-overwatch-according-to-blizzard) |
| **Counterexample:** dive is the strongest style in Marvel Rivals season 11.5, a third-person hero shooter. Magik (melee) wins about 55% | Third-party statistics | [shotcall.gg](https://shotcall.gg/hero-shooters/marvel-rivals-tier-list/) |
| Vendetta (melee) in Overwatch wins 54.0% in Bronze and 48.0% to 50.3% in Master and above. Her ban rate falls from 26.5% to 1.5%. One hero, one region, one season | Statistics | [owtics.gg](https://owtics.gg/en-US/hero/vendetta) |
| Players dislike ranged top laners more than their results justify | Developer statement | [Dot Esports](https://dotesports.com/league-of-legends/news/ranged-top-laners-arent-as-problematic-as-players-think-riot-says) |
| Aimed fire that can concentrate scales with the square of numbers. Fights that cannot concentrate scale linearly | Mathematical model | [Lanchester notes](https://www.math.fsu.edu/~mesterto/NewCourses/MAP5932/2016/Notes/lecture02.pdf) |
| Late melee weapons in Terraria release projectiles, which fixes effectiveness by removing melee | Player observation | [GameDev.net](https://gamedev.net/forums/topic/720114-is-ranged-combat-always-better-than-melee-combat/) |
| In Deadlock only heavy melee can claim some objectives, and every hero can use melee and parry. A successful parry against a hero returns its cooldown | Fan wiki | [Melee](https://deadlock.wiki/Melee_Attacks), [mechanics](https://deadlock.wiki/mechanics) |
| Deadlock heroes have 2 to 4 stamina charges, most have 3, and one returns in about 4.5 s | Fan guides | [steamdb.com](https://www.steamdb.com/en/deadlock/mechanics/movement-and-stamina), [Gamer Guides](https://gamer-guides.com/deadlock/deadlock-movement-guide/) |
| In Doom Eternal (single-player), close kills restore health | Design analysis | [Game Developer](https://www.gamedeveloper.com/design/the-aggressive-resource-management-of-i-doom-eternal-i-) |
| Overwatch 2 cut most crowd control outside the tank role, then restored some | Developer statement | [Kotaku](https://kotaku.com/overwatch-2-mei-cassidy-grenade-crowd-control-season-5-1850511922) |
| Pokémon Legends: Z-A gives melee moves shorter cooldowns than ranged moves. Contact moves are common on top ranked picks. Type matchups and Mega Evolution confound this | Guides | [Sportskeeda](https://www.sportskeeda.com/pokemon/6-best-pokemon-legends-z-a-combat-tips-need-to-know), [Nintendo Everything](https://nintendoeverything.com/the-best-pokemon-in-legends-z-as-season-9-ranked-battles/) |
| Legends: Z-A spends one gauge segment on a Plus Move, which deals more damage and passes 25% of it through protection | Fan wiki | [Bulbapedia](https://bulbapedia.bulbagarden.net/wiki/Plus_Moves) |
| For Honor gives a bonus meter to outnumbered players. It later stopped counting their own attacks, because players hit crowds to charge it | Patch notes | [Ubisoft](https://www.ubisoft.com/en-gb/game/for-honor/news-updates/3ILShDq62aHMSM0Wz6H8wm/patch-notes-v109) |
| In Naraka: Bladepoint, few early players carried two ranged weapons. Its core loop is charged attack > normal attack > parry > charged attack | Developer observation, publisher article | [Attack of the Fanboy](https://attackofthefanboy.com/?p=773831), [Xbox Wire](https://news.xbox.com/en-us/?p=167730) |
| Pokkén Tournament DX uses one loop: normal attack > grab > counter attack > normal attack | Official site | [pokkentournament.com](https://pokkentournament.com/dx/en-us/how-to-play) |
| Splatoon's .96 Gal pays for power and range with accuracy and the highest ink use per shot in its class | Fan wiki | [Inkipedia](https://splatoonwiki.org/wiki/Weapon) |
| Third parties in Apex Legends frustrated players for years. Respawn tried to reduce them through map design | Press report | [Dexerto](https://deploy-preview-623--dexerto-com.netlify.app/apex-legends/apex-legends-devs-explain-how-storm-point-map-will-counter-third-parties-1689486) |
| In Monster Hunter, the threshold of a status effect rises each time it triggers | Fan reference | [Kiranico](https://kiranico.com/en/mh4u/wiki/abnormal-status) |
| Guild Wars 2 gives one effect different endurance values per mode | Fan wiki | [Guild Wars 2 Wiki](https://wiki.guildwars2.com/wiki/Endurance) |
| Street Fighter 6 pays for several tools from one gauge. A reviewer praises it, but finds overspending easy and the number of decisions tiring | Review | [Infil](https://words.infil.net/w04-sf6review-p2.html) |
| Modes that the user holds with a key or pedal cause fewer errors than modes the system keeps | Experiment (text editing) | [Sellen et al., 1992](https://research.autodesk.com/publications/the-prevention-of-mode-errors-through-sensory-feedback) |
| A tournament game has one optimal strategy, and it always uses an odd number of options | Theorem | [arXiv 2410.13560](https://arxiv.org/html/2410.13560v1) |

### Corrections made to the research reports

- The design field is 4.2 million combinations over nine axes. Report 1 left one axis out of its printed product.
- Report 1 lists Zoner as a counter to Greninja. The derived rules do not support that.
- Report 2's Mirror build puts two upgrades in one socket. The sandbox moves the second to the passive socket.
- Report 2 recommends an S-curve for family returns. The model does not support a steep one.
- Early notes on Overwatch Stadium and Pokémon UNITE misread their sources. This document uses the corrected versions.
- One graph theory citation (arXiv 2612.27675) could not be confirmed and was replaced.

## 11. Requirements, constraints, assumptions and trade-offs

### Requirements for the counter graph

- Every archetype beats at least one other and loses to at least one other.
- Every archetype sits in at least one directed cycle of three. Having one win and one loss is not enough. The sandbox uses a stricter limit of two cycles.
- No archetype is superior or inferior in general under comparable conditions.
- Counters come from intrinsic mechanics, not from arbitrary bonuses.
- Even matchups are allowed. Not every pair needs a winner.
- Each counter states its cause and the conditions in which it holds, weakens or reverses.
- The graph can grow without a redesign of existing archetypes.

### Requirements for the work

- Separate documented mechanics, empirical results, developer intent, design principles, community views, deductions and speculation.
- Do not claim playtesting that did not happen.
- Do not claim completeness, minimality or optimality without proof.
- Do not hide unresolved contradictions.
- Keep framework rules independent of genre before they are adapted to Pokémon.
- Keep parameters adjustable. Do not present arbitrary values as established.
- Present results concisely, with low cognitive load.

### Constraints

- Balance targets high skill only (D6).
- The same rules apply in all modes. Only stamina cost, refill speed and kill time change per mode (D18).
- Kill time is 3 to 5 s, with rare or earned exceptions (D12).
- One upgrade per socket, and at least two open counters per build (working choices).
- Players read at most four gauges (working assumption).

### Assumptions that results depend on

| Assumption | What depends on it |
| --- | --- |
| Counter values of 1 (soft) and 2 (hard), and a threshold of 0.20 | All hero matchups and the tuned upgrades |
| The shares of combat time per kit part | All hero matchups |
| A situation halves a counter | The results for situations |
| Popular build shapes lose value | Survival of all three build shapes |
| Counters derive only from delivery, atoms and tags | The whole derived graph |
| Bots with equal health, speed and damage represent melee and ranged play | The free-for-all and mode models |
| An exchange is one simultaneous guess | The verb graph and Surge |
| Upgrades reset after each match | The choice of offers and lock-in limits |

### Trade-offs

| Choice | Gain | Price |
| --- | --- | --- |
| Derive counters from rules | Consistent, updates with each upgrade, no hidden exceptions | Every rule is an assumption, and a wrong rule affects many matchups |
| Ten archetypes with even pairs | Natural relations, no invented edges | Cycles are not guaranteed and must be checked after each change |
| Transformations per hero | Strong identity, real trade-offs | High authoring cost |
| Directed slot | Agency and reliable builds | Less surprise, and more predictable builds |
| Counterplay rule | No build without an answer | It removes some builds and some upgrades at some points |
| Random offers | Variety, and no single solved build | Luck in competitive play |
| Fixed menu | Fair and easy to learn | Builds become solved; dominant picks still occur |
| Free contact attacks | Access is paid for by position, not by stamina | Every stamina source favours ranged play |
| Separate pips | Survival actions do not compete with attacks | The stamina cost of shots no longer uses up the escape (see Section 13) |
| Five verbs | Stable under uneven rewards, one clear order | Ten counters to learn |
| One set of rules for all modes | One game to learn | No single set of numbers is near even in every mode |

## 12. Choices, rationale and rejected alternatives

Section 6 lists the designer's settled decisions, D1 to D18. This section covers the framework, upgrade and sandbox choices. They are working choices: the designer asked for the work and for problems to be fixed, but did not confirm each choice separately. The last three rows differ: they give the rationale behind decisions D4 and D8 and recommendations D19 and D21.

| Choice | Rationale | Alternative and why it was not used |
| --- | --- | --- |
| Split an option into delivery and payload | The taxonomy had no terms for reach, aim, timing or cost | Redesign the taxonomy: not needed, because it already covers what effects do |
| Archetypes as graph nodes | Each one has its own counters in both directions, and the brief named archetypes as the first candidate | A multilayer graph (archetype × delivery × type) is more faithful but harder to use |
| Derive counters from delivery | A Controller that grabs beats a Guardian, and one that shoots loses to it | Edges fixed per archetype: upgrades would silently break counterplay |
| Start the graph from Marksman, Brawler, Diver | Space is the main resource in a third-person shooter | Start from strike, throw, block: it gives the same ten nodes, but two edges flip |
| Use the repaired graph by default | Riposte had only one cycle | The published graph is fragile. Riposte > Guardian alone pushes Brawler out. Marksman > Sustainer, added to the repaired graph, squeezes Infiltrator |
| Situations weaken counters by a setting | The research says "weakens" and gives no number | Switching a counter off: this was the first version, and it overstated the effect |
| Counter graph checks upgrades | "Beats" and "combines with" are different relations | Counter graph generates offers: builds become predictable and alike |
| Directed slot | Reliable depth and freedom to change direction | Rising odds: many players still end shallow, and early luck locks them in |
| Even return on depth, plus capstones | An S-curve or rising returns remove build shapes | S-curve from report 2: the model does not support a steep one |
| Popularity cost instead of a fixed shape cycle | It keeps all shapes without an arbitrary rule | Fixed cycle between shapes: a hypothesis that report 2 advises against. A fixed penalty: no safe band was found |
| Field test | An enemy can answer a favoured build | Mirror test, used first: an upgrade's cost cannot matter if the hero has no tool to exploit it |
| Averages over small random changes | They show whether a result is stable | One exact equilibrium: any small imbalance distorts it |
| Tune samples with time shifts and counter-surfaces | It keeps differences in kind | Changing raw power: it flattens cycles into a ranking |
| Slowdown while firing plus a stamina cost | In the free-for-all model, they bring melee from 0.40 to about 1.10 when dashes share the same bar. The stamina cost and the dash do most of the work; the slowdown adds about 0.1 | More melee damage: no multiple is right at all distances. Free gap closers: they remove the decisions of the approach |
| Five verbs | Stable when rewards vary | Four or six verbs: some drop out of use. Seven: 17 counters to learn |
| Surge removes a weakness | It adds a decision | More damage: it shortens kills and favours ranged play |

## 13. Open questions, conflicts and known limits

The largest gaps are the lack of playtests, the missing link between the archetype graph and the later verb and resource rules, and the lack of a mechanic that makes popular builds weaker.

### Open questions: framework and upgrades

| Question | What is known |
| --- | --- |
| What makes a popular build shape weaker? | The survival of all three shapes depends on it. One idea is an adaptation slot that gets stronger when the enemy team repeats a shape |
| Does Riposte beat Guardian in practice? | It is the weakest repair. A passive barrier gives little to parry |
| Does Marksman beat Sustainer? | Report 1 suggests it. It works only if Controller also beats Zoner |
| Which counters are hard? | Two are named in the research, and a third follows from the definition |
| Random offers or a fixed menu in ranked play? | Report 2 suggests a fixed menu until data shows that offer luck does not predict who wins |
| How many picks, and when? | 3 or 4, at spawn or between rounds. Match length and rounds are not defined |
| Respec rules | One respec between rounds is proposed and untested |
| Raw power budget over match time | Not modelled |
| Team-level effects | A Sustainer beside a Diver can cancel a Controller. Pairs of archetypes cannot express that |
| Synergy content, scouting display, visible cues | Named as needs, not designed |
| Pokémon type as interactions | Proposed, not designed |

### Open questions: reach, resources and verbs

- Recommendations D19 to D23, and every topic that waits for them (Section 6).
- The details of the status meter. The designer works on them separately.
- The Surge effect of each move. This is planned as separate work.
- All damage, health, cooldown, stamina and timing values.

### Open questions: taxonomy

- How atoms that change other atoms are written, as when an Ability cancels one part of a burn.
- Whether a block always wins over a grant.
- Whether a clock freeze stops all timers or only named ones.
- Whether Evaluation stays limited to credit, objectives and victory.

### Conflicts between parts of the design

These points were found while this document was compiled. The designer has not reviewed them.

1. **Contact rule.** Constraint L1 is still active in the sandbox, while D5 relaxes it.
2. **Block against Strike.** The archetype graph says Brawler > Guardian, because sustained contact drains a barrier. The verb graph says Block > Strike, because a block stops light hits. Both can hold only if a Guardian's barrier and the Block verb are different things, or if the difference between light and sustained hits is defined.
3. **Shot against Dodge.** The archetype graph says Diver > Marksman. The verb graph says Shot > Dodge. An archetype is more than one verb, but no mapping from archetypes to verbs exists.
4. **Separate pips.** In the first free-for-all model, the stamina cost works because dashes and shots share one bar (melee 1.10, against 0.83 with a separate bar). D16 then chose separate pips. With pips, the second model gives melee 0.95 in free-for-all, 0.68 in 3v3 and 0.59 in 6v6. Team modes are therefore not near even under the base rules.
5. **Mixed play.** D7 wants strong leaning to be as effective as mixing. In the models, mixed play leads (1.21 and 1.24). Pure bots have no tool at the other range, so this may overstate the gap.
6. **High-skill balance.** D6 balances for high skill only. Research on real games finds that cycles shrink at the highest skill. The cyclic graph may be weakest exactly where the game is balanced. The accessibility principle also needs its own check, because D6 does not cover new players.
7. **Scope.** The upgrade system assumes a visible enemy archetype to answer. Its behaviour in a 12-player free-for-all is not defined.
8. **Time units.** The taxonomy measures duration in turns, action opportunities, events or charges. A real-time game also needs seconds.
9. **Statement about ranged pressure.** The decision log says that only Diver pressures ranged archetypes. The graph also gives Infiltrator counters against Marksman and Sustainer.

### Known limits

- Nothing has been playtested. Model results are not evidence about players.
- The framework is a design synthesis. Its completeness and minimality are argued through removal and merge tests, not proven.
- The sample upgrades were tuned against the same model that judges them, so a good score is partly built in.
- Riposte and Infiltrator are the most fragile archetypes: they stay in use in about half of the model runs.
- Brawler is the archetype that falls short in all 64 failed combinations of situations and deliveries.
- Objective-only, ally-only and economy mechanics are outside the graph.
- Some sources could not be opened, and many are wikis, guides or press reports.

### Proposed validation (not started)

1. Build a 1v1 test room for each counter at equal power. Proposed win rates for the countering side: 55 to 65% for soft counters, 65 to 75% for hard ones.
2. Check that even pairs stay near 45 to 55%.
3. Log which counter-surface tag settled each exchange. A counter that never settles through its tag is artificial.
4. Build the archetype payoff matrix from play data, and watch the ranking part grow or shrink.
5. Test teams of 3 or 5, and maps with varied sightlines and chokes.
6. For reach and resources, check these points with experienced players:
   - Slower movement while firing keeps closing speed positive.
   - Launched players feel that they can respond.
   - The average score index stays from 0.9 to 1.1.
   - Players can read stamina, pips and the status meter with 12 players on the map.
   - Each verb is used in 10% to 30% of exchanges.
   - Players do not often regret spending a pip on Surge.

The interactive sandbox, the taxonomy, the decision log and the model scripts exist as separate files. This document does not depend on them.

## Appendix A. Counter rules

The sandbox compares two options with these 33 rules. "In the kit" means that any part of that hero has the atom. The result is the strongest rule that fires for one side minus the strongest that fires for the other. Every rule has strength 1, except Lock the dash and Parry the commitment, which have strength 2. The exact rules were written for the sandbox.

| Rule | Winner | Loser |
| --- | --- | --- |
| Out-range | Long-reach damage | Contact or short-range damage, with no dash, stealth or barrier in the kit |
| Out-pace arcs | Long-reach precision damage | Telegraphed or delayed mid-range area damage |
| Snipe the entity | Long-reach damage | Destructible placed entity that is not a barrier |
| Outlast the burst | Sustained contact damage, with lifesteal, armour or absorb in the kit | Contact or short-range burst, with a dash in the kit |
| Drain the barrier | Sustained contact damage | Barrier entity, with no flat armour in the kit |
| Dive past the range | Contact or short-range damage, with a dash in the kit | Long-reach precision option |
| Leave the zone | Dash | Lingering zone, or slow mid- or long-range radius |
| Burst the backline | Burst damage, with a dash in the kit | Heal, shield or cleanse, with no dash or immunity in the kit |
| Block the delivery | Barrier | Any option tagged "barrier" |
| Go over the barrier | Radius damage that barriers do not stop, beyond contact reach | Rooted or slowed barrier that is not a dome |
| No moment to parry | Zone or periodic damage that is not parryable | Parry window that cannot reflect it |
| Clear the entities | Radius damage | Destructible placed entity that is not a barrier |
| Hit the unseen | Radius damage | Concealed hero |
| Deny contact | Ranged control, displacement or cooldown slow | Contact damage, with no dash, immunity or cleanse in the kit |
| Lock the dash | Stun, root or silence that is not a parry | Dash attack, with no immunity or cleanse in the kit |
| Bypass the parry | Control that is neither parryable nor reflectable | Parry window, with no immunity in the kit |
| Parry the commitment | Parry window | Any option tagged "parry" |
| Automated guard | Lock-on placed entity that deals damage | Dash attack that cannot ignore obstacles |
| Detect | Reveal | Concealed hero |
| Undo the control | Cleanse | Control tagged "cleanse" |
| Out-heal the chip | Heal or shield | Periodic damage that is not burst |
| Stalk the long gun | Concealment | Long-reach precision option, with no reveal in the kit |
| Ambush the support | Concealment | Ranged support option, with no reveal in the kit |
| Grab through the guard | Contact control that barriers do not stop | Barrier |
| Out-muscle the grab | Sustained contact damage | Contact control that deals no damage |
| Shrug off small hits | Flat per-hit armour | Sustained contact damage |
| Return the projectile | Reflect | Any option tagged "reflect" |
| Vault the entity | Dash that ignores obstacles | Placed entity |
| Break the startup | Ranged stun, root or silence | Any option tagged "interrupt", with no cleanse or immunity in the kit |
| Nothing to parry (repair: Engineer > Riposte) | Sustained damage from a free-moving attacker that is not parryable or a zone | Parry window that cannot reflect it |
| Punish the guard (repair: Riposte > Guardian) | Parry window | Barrier entity |
| Pick off the support (extended graph only) | Long-reach precision burst | Support option, with no dash, immunity, barrier or stealth in the kit |
| Stop the wind-up (extended graph only) | Ranged stun, root or silence | Zone with a telegraph or charge, with no immunity or cleanse in the kit |

## Appendix B. Sample upgrades

These 48 upgrades are test content, not final design. "(R)" marks the 14 that come from the research reports. The others were written for the sandbox. The time shift moves share of combat time between kit parts. All time shifts were tuned in the model. A capstone lists the picks it needs.

### Lucario

| Upgrade | Family | Socket | Effect | Time shift |
| --- | --- | --- | --- | --- |
| Mirror (R) | Riposte | Ability 1 | Detect reflects projectiles. Its startup becomes interruptible | None |
| Long Guard (R) | Riposte | Passive | Detect stays open longer, but recharges slower and no longer stuns | Ability 1 −0.05, basic +0.05 |
| Aura Fist (R) | Brawler | Ability 1 | A successful parry empowers the next palm. The window is shorter | None |
| Drain Palm (R) | Brawler | Basic | Palm hits return health. The drain can be cleansed | Basic +0.15, ability 1 −0.15 |
| Aura Sense (R) | Infiltrator | Ability 1 | Detect also reveals nearby enemies | Ability 1 +0.15, basic −0.15 |
| Far Sphere (R) | Marksman | Ability 2 | Aura Sphere becomes a mid-range shot that must be aimed | Ability 2 +0.05, basic −0.05 |
| Life Dew (R) | Sustainer | Passive | Small regeneration while standing still | Passive +0.15, ability 1 −0.15 |
| Sphere Field | Zoner | Ability 2 | Aura Sphere lands on the ground and leaves a burning field | None |
| Extreme Speed | Diver | Basic | Force Palm lunges at the target. The lunge can be interrupted | None |
| Counter Aura (R) | Riposte | Capstone: 2 Riposte | A parry knocks back everyone nearby. The knockback can be cleansed | None |
| Unbroken Rush | Brawler | Capstone: 2 Brawler | Three palms in a row grant control immunity. Runs on a meter | Basic +0.15, ability 2 −0.15 |
| Answering Blow | Riposte | Capstone: 1 Riposte, 1 Brawler | After a parry, the next palm cannot be parried, but barriers stop it | Basic +0.15, ability 2 −0.15 |

### Greninja

| Upgrade | Family | Socket | Effect | Time shift |
| --- | --- | --- | --- | --- |
| Shadow (R) | Infiltrator | Ability 2 | Longer stealth, less burst | Ability 2 +0.12, basic −0.12 |
| Torrent (R) | Diver | Ability 1 | The dash resets on an elimination and no longer recharges by itself | Basic +0.10, ability 1 −0.10 |
| Razor Shuriken | Marksman | Basic | Shuriken reach mid range but need precise aim | Basic +0.10, ability 2 −0.10 |
| Chilling Shuriken | Controller | Basic | Hits slow enemy cooldowns. The chill can be cleansed | Basic +0.10, ability 2 −0.10 |
| Splash Decoy | Zoner | Ability 2 | The decoy bursts into a lingering pool. The invisibility is lost | None |
| Night Slash | Infiltrator | Ability 1 | The dash keeps Greninja hidden, but detection exposes it | Ability 1 +0.15, basic −0.15 |
| Mat Block | Guardian | Passive | A dash raises a brief mat that blocks shots | None |
| Quick Change | Diver | Passive | A type change refunds part of a dash charge. The change can be interrupted | Ability 1 +0.05, passive −0.05 |
| Spike Trap | Engineer | Ability 2 | The decoy stays as a sensor that shoots | Ability 2 +0.05, ability 1 −0.05 |
| Battle Bond | Diver | Capstone: 2 Diver | Shuriken bounce between targets. The bounce can be shot down | None |
| Ghost Step | Infiltrator | Capstone: 2 Infiltrator | Entering stealth grants a moment of immunity. The wind-up can be interrupted | Ability 2 +0.10, basic −0.10 |
| Shadow Dive | Infiltrator | Capstone: 1 Diver, 1 Infiltrator | A dash out of stealth cannot be parried, but barriers stop it | None |

### Snorlax

| Upgrade | Family | Socket | Effect | Time shift |
| --- | --- | --- | --- | --- |
| Wall (R) | Guardian | Ability 1 | Barrier health ×1.5. Snorlax cannot move while it is up | Ability 1 +0.12, basic −0.12 |
| Dome | Guardian | Passive | The barrier becomes a dome. Raising it can be interrupted | None |
| Rest (R) | Sustainer | Passive | Sleep to heal. Helpless for 2 s | None |
| Rollout | Diver | Ability 2 | Heavy Slam becomes a rolling charge | Ability 2 +0.15, basic −0.15 |
| Body Grab | Controller | Ability 2 | Heavy Slam becomes a grab. It cannot be parried, but it can be cleansed | Ability 2 +0.15, ability 1 −0.15 |
| Big Appetite | Brawler | Basic | Belly slams return health. Eating can be interrupted | None |
| Shockwave Slam | Zoner | Basic | The slam sends a ground wave to short range. The wind-up can be interrupted | Basic +0.05, ability 1 −0.05 |
| Thick Hide | Brawler | Passive | More flat reduction, slower movement. Control breaks the stance | Passive +0.10, basic −0.10 |
| Yawn | Controller | Ability 1 | The barrier exhales a drowsy gas instead of absorbing damage | Ability 1 +0.10, basic −0.10 |
| Immovable | Guardian | Capstone: 2 Guardian | Immune to control while the barrier is up | Ability 1 +0.05, ability 2 −0.05 |
| Feast | Brawler | Capstone: 2 Brawler | Overheal becomes an absorbing layer that can be cleansed | None |
| Crushing Wall | Guardian | Capstone: 1 Guardian, 1 Controller | The barrier can bash, which knocks back but can be parried | None |

### Decidueye

| Upgrade | Family | Socket | Effect | Time shift |
| --- | --- | --- | --- | --- |
| Sniper (R) | Marksman | Basic | Arrows pierce. Full charge takes 1.2 s and can be interrupted | Passive +0.05, basic −0.05 |
| Skirmisher (R) | Diver | Basic | Charge takes 0.6 s with a lower crit, at mid range | Basic +0.15, ability 2 −0.15 |
| Pinning Volley | Controller | Ability 1 | Spirit Shackle hits a cone at mid range and drags targets | Ability 1 +0.05, ability 2 −0.05 |
| Phantom Rain | Zoner | Ability 1 | Arrows arc over barriers and leave a haunted zone | Ability 1 +0.15, ability 2 −0.15 |
| Shadow Leaf | Infiltrator | Ability 2 | The hop hides Decidueye for a moment | None |
| Leaf Strike | Diver | Ability 2 | The hop hits enemies, which makes it parryable | None |
| Steady Eye | Marksman | Passive | More range while still. Movement or control cancels it | None |
| Snare Sense | Controller | Passive | Rooted enemies are revealed. Control or a cleanse ends it | None |
| Roost | Sustainer | Passive | Heal while rooted | None |
| Phasing Arrow | Marksman | Capstone: 2 Marksman | Full-charge arrows pass through barriers | Basic +0.15, ability 1 −0.15 |
| Spirit Cage | Controller | Capstone: 2 Controller | Spirit Shackle roots everyone near the target. The wind-up can be interrupted | Ability 1 +0.15, ability 2 −0.15 |
| Pinned Shot | Marksman | Capstone: 1 Marksman, 1 Controller | Bonus damage to rooted targets, and refunds charge. Drawing can be interrupted, and the arrow can be reflected | None |
