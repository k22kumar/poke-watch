> **Input, not the rule.** This is the owner's context document of 2027-01-01, unchanged below this note. The design
> record is [docs/PERCEPTION.md](../PERCEPTION.md) (D83): it holds the later decisions, and it wins where the two differ.
> This document's "signal" is the record's "trace". The system is parked and nothing is built.

# Systemic Perception and Knowledge System

**Status:** Confirmed foundational design; future development concept  
**Scope:** Pokémon hero shooter, with support for competitive and cooperative game modes  
**Date:** 2027-01-01

## 1. Overview

Pokémon inhabit the same physical world but do not necessarily perceive or know the same things. Each Pokémon has sensory capabilities that determine which signals it can detect and which information it can acquire. Innate traits, moves, upgrades and environmental conditions can modify these capabilities.

Players explore the world, accumulate discoveries and exchange knowledge with nearby teammates. Complementary senses reveal different aspects of the environment and create opportunities for reconnaissance, stealth, exploration, resource gathering, navigation, combat and cooperative problem-solving.

The system uses a small set of shared rules rather than individually scripted interactions for each Pokémon, sense or secret.

## 2. Design objectives

- Maximize meaningful gameplay depth relative to complexity, cognitive overhead and implementation cost.
- Express Pokémon species identity through perception as well as combat capabilities.
- Make information a strategic resource. Reward observation, deduction, positioning, communication and adaptation.
- Create complementary sensory strengths and meaningful limitations.
- Reward cooperation without making a particular species mandatory in standard competitive modes.
- Support open-ended problem-solving through consistent interactions between senses, entities, moves and the environment.
- Preserve combat readability, accessibility and competitive counterplay.

## 3. Conceptual model

| Concept | Responsibility |
|---|---|
| World | Defines the actual entities, properties, conditions and events. |
| Signal | Makes information about the world available for detection. |
| Perception | Determines what a Pokémon can currently detect and interpret. |
| Knowledge | Represents acquired information, including previous observations and teammate discoveries. |
| Communication | Transfers information between teammates. |
| Presentation | Represents available information through the world view, minimap, HUD, audio or other feedback. |

These are conceptual responsibilities, not prescribed software modules.

**Information flow:** World → Signals → Perception → Knowledge → Presentation. Communication transfers knowledge between Pokémon. Moves, upgrades and environmental conditions modify relevant parts of the flow.

## 4. Foundational rules

The following rules define the confirmed design direction. Specific parameters and algorithms remain open.

| ID | Rule | Requirement |
|---|---|---|
| R01 | Signal generation | World entities, properties and events produce signals that can convey information. |
| R02 | Signal propagation | Signal properties and environmental conditions determine where and when a signal is detectable. |
| R03 | Sensory asymmetry | Pokémon possess species-appropriate sensory capabilities with distinct strengths and limitations. |
| R04 | Sensory modification | Innate traits, moves and upgrades can supplement, replace, activate or modify sensory capabilities. |
| R05 | Partial observation | A sense reveals only information supported by the detected signal and the Pokémon's sensory capability. |
| R06 | Knowledge accumulation | Acquired information can persist independently of current perception. |
| R07 | Information validity | Persistence applies to individual properties. Time-sensitive information becomes historical when live observation ends and expires when no longer useful. |
| R08 | Proximity exchange | Nearby teammates automatically exchange eligible accumulated knowledge and directly detected live information. Physical distance governs eligibility by default. |
| R09 | Persistent propagation | Acquired persistent discoveries can pass through multiple teammates, including teammates that did not make the original discovery. |
| R10 | Direct live sharing | Automatic live information sharing is direct by default. Receiving live information does not grant the recipient the ability to relay it as a new direct observation. |
| R11 | Separation | When teammates separate, live sharing ends. Each teammate retains its accumulated discoveries and eligible historical observations. |
| R12 | Knowledge-limited presentation | Present world information according to the player's perception and knowledge. Do not expose unknown information merely because it exists. |

Design constraints on these rules appear in the following sections.

## 5. Sensory capabilities and player inputs

### 5.1 Capability configurations

| Configuration | Description | Illustrative application |
|---|---|---|
| Innate replacement | Partially or completely replaces a conventional sensory capability. | Zubat navigates using echolocation. |
| Innate supplementation | Provides additional sensory information without replacing conventional perception. | Growlithe detects scent trails. |
| Active sensing | Temporarily activates, amplifies or modifies a sensory capability. | Luxray activates penetrating vision for a limited duration. |
| Sensory specialization | Changes an existing capability through upgrades with meaningful trade-offs. | An echolocation upgrade emphasizes creature tracking, object detection or terrain detail. |

A Pokémon can combine these configurations. They use the same underlying perception rules.

The examples are candidate gameplay designs, not finalized Pokémon kits. Research species-specific lore before assigning capabilities to individual Pokémon.

### 5.2 Inputs and activation

Use automatic behavior for passive sensory capabilities. Use existing moves for active sensory capabilities where appropriate. Avoid a dedicated universal sensing input initially. Reconsider that input after the core control scheme is established.

Define activation conditions, durations, resource costs and limitations when the relevant combat and progression systems are available.

### 5.3 Specialization

Favor horizontal progression. Upgrades should provide alternative strengths, such as range, precision, signal discrimination or detection of particular object properties. An upgrade can mitigate a weakness if it introduces a meaningful opportunity cost.

Do not make every specialized sense a variation of unrestricted enemy detection. Different senses should convey different kinds of information. Smell might reveal previous movement; vibration might reveal current activity; penetrating vision might reveal position.

## 6. Knowledge and map construction

Each player has an individual representation of acquired world information. The minimap is one presentation of that information, not a direct display of the complete world state.

### 6.1 Information layers

| Layer | Description |
|---|---|
| Baseline knowledge | Information supplied at the start of a match. Standard competitive modes should provide sufficient terrain and objective information for functional navigation. |
| Accumulated knowledge | Persistent discoveries acquired through perception, exploration and communication. Examples include hidden passages, resource sites and stable environmental properties. |
| Situational knowledge | Current and historical information about changing conditions. Examples include enemy positions, resource availability and active hazards. |

Game modes determine the initial knowledge and retention conditions. Exploration-focused modes may begin with substantially less map information.

### 6.2 Property-level knowledge

Discovering an entity does not automatically reveal all its properties. Different senses can reveal different properties of the same entity.

| Entity | Relatively stable information | Changing information |
|---|---|---|
| Berry tree | Location and resource type | Current berry availability |
| Cave | Location and discovered layout | Current occupants |
| Resource deposit | Location and resource type | Remaining quantity |
| Secret passage | Location and connection | Current accessibility |
| Destructible obstacle | Previously discovered location and material | Current integrity or destruction state |
| Enemy Pokémon | Previously observed identity and capabilities | Position, health and actions |

Persistence depends on the property's actual validity within the game mode. Do not treat a destructible obstacle as permanently intact merely because its location is known.

### 6.3 Knowledge states

| State | Meaning |
|---|---|
| Unknown | No usable information has been acquired, or previous information has expired. |
| Current | Information is currently observed or remains valid under the applicable rules. |
| Historical | Information describes a previous observation and may no longer be accurate. |

When a changing property stops being observed, preserve only the applicable historical information. Stop updating its value. For example, a last-known enemy marker must not follow an unobserved enemy.

Retain persistent facts for as long as they remain valid. Distinguish a remembered observation from a confirmed current condition. A new observation can update or invalidate older knowledge.

Sharing an old observation must not make it fresh again. Information can be incomplete, approximate or outdated. Arbitrary false detections are not part of the initial design; deliberate deception remains a possible future extension.

## 7. Team communication

### 7.1 Default behavior

Automatic communication is universal to teammates. Physical proximity determines whether teammates can exchange information. No additional input or deliberate interaction is required. Exchange accumulated discoveries immediately by default.

Nearby teammates share information, not the sensory capability that acquired it. For example, a teammate can receive an approximate aura detection without gaining aura perception or its alternative world view.

When teammates separate, end automatic live sharing. Retain accumulated discoveries. Let historical information age according to its original observation time. Players can still communicate manually through supported communication channels, such as voice, chat or a future contextual ping interface.

### 7.2 Propagation rules

| Behavior | Persistent discoveries | Live sensory observations |
|---|---|---|
| Exchange with nearby teammates | Yes | Yes |
| Retain after separation | Yes, subject to validity | No live updates; applicable historical information remains |
| Pass through multiple teammates | Yes | No, by default |
| Receive new updates remotely | No, by default | No, by default |

Specialized communication capabilities may extend range or relay live information in the future. Systemic communication modifiers may also be introduced if their gameplay value justifies their complexity. Neither is required in the initial implementation.

### 7.3 Strategic consequences

Grouping increases combined awareness but reduces territorial coverage. Splitting up can increase discovery and scouting coverage but reduces live collective awareness. Regrouping synchronizes persistent discoveries and restores access to nearby teammates' observations.

The team can gradually assemble a shared map through movement and cooperation without obtaining a universally synchronized live intelligence feed. Each player's map remains a representation of that player's acquired knowledge.

## 8. Discovery and open-ended problem-solving

### 8.1 Discoverability

| Information category | Design requirement |
|---|---|
| Essential | Provide multiple viable ways to obtain information necessary for success in standard game modes. |
| Optional | Allow specialized capabilities to improve discovery or reveal additional opportunities. |
| Sensory-exclusive | Allow some optional opportunities to remain completely unknown unless a compatible sensory capability or world interaction exposes them. |

A team without a compatible sense may complete an entire match without learning that a particular optional secret exists. This is intentional. Exclusive discoveries should offer meaningful benefits without making the associated sense mandatory for standard competitive viability.

Dedicated cooperative modes may impose stronger interdependencies when those interdependencies serve the mode's objectives.

### 8.2 Discovery and access

Separate discovering an opportunity from accessing or exploiting it by default. A sense can reveal a buried resource, a hidden cavity or a concealed creature. Another Pokémon may have a better method of reaching or interacting with it.

Permit accidental discovery when player actions change the world. For example, terrain destruction can expose a previously hidden object. Ordinary perception can then detect the exposed information if applicable.

Prefer world properties and compatible capabilities over hard-coded requirements for a named Pokémon. Do not require every secret to have multiple discovery methods, but avoid unnecessary lock-and-key restrictions on essential problems.

### 8.3 Clues and replayability

Use contextual clues that appropriate senses can detect. Do not universally display undiscovered secret markers or completion counts in ordinary gameplay. Exploration-focused modes may add completion tracking when useful.

Support both stable and variable discoveries. Stable discoveries reward map mastery. Variable discoveries preserve the value of investigation and specialized senses across matches. Determine placement and randomization rules by game mode.

## 9. Systemic interactions and presentation

The following are illustrative design hypotheses. They do not establish final physical or elemental rules.

| World condition | Possible interaction |
|---|---|
| Darkness or smoke | Reduces optical information; alternative senses may retain useful information. |
| Explosions | Generate acoustic signals and may mask weaker signals. |
| Flight | Reduces ground-contact vibration signals. |
| Wind | Modifies airborne scent propagation. |
| Concealment | Blocks some signal types without necessarily blocking others. |
| Terrain destruction | Exposes previously hidden information or invalidates remembered geometry. |

Use shared signal properties and environmental rules to determine interactions. Avoid unnecessary species-specific exceptions.

Preserve functional combat readability when replacing conventional senses. Maintain a consistent information hierarchy and interaction vocabulary where practical. Distinguish current, approximate and historical information. Provide accessible representations of essential detected information without revealing information the Pokémon cannot acquire.

Alternate world views, minimap layouts, symbols, effects and audio treatments remain design tasks for later development.

## 10. Example scenarios

**Distributed mapping.** Growlithe discovers a hidden resource site. Lucario discovers a concealed passage. The two regroup and exchange the discoveries. Lucario later meets Zubat and passes on both discoveries. None of these exchanges grants a live view of a distant teammate's observations.

**Changing resource state.** A team discovers a berry tree and records its location and available berries. An opponent collects the berries while the team is away. The location remains known, but the team does not receive the new availability state without acquiring updated information.

**Combat reconnaissance.** A Pokémon detects evidence of recent enemy movement. A nearby teammate detects a living presence. The team combines the clues to plan an engagement. Once the team separates, each player loses live access to observations from distant teammates. Historical information does not track the opponent.

**Optional exclusive discovery.** A suitable sensory capability detects a concealed resource. A teammate exposes it through a compatible world interaction. Another team might never discover the resource, yet remain able to win through alternative strategies.

## 11. Balance, counterplay and tunability

Sensory information has strategic value comparable to other gameplay advantages. Balance the overall capability rather than requiring every Pokémon to have equal access to every type of information.

Candidate balancing parameters include detection range, coverage, precision, resolution, update frequency, persistence, interference, detectability, activation duration, resource cost and communication range. Use only parameters that create meaningful gameplay value.

Design safeguards for evaluation:

| Risk | Safeguard |
|---|---|
| Mandatory reconnaissance picks | Preserve viable alternative compositions and strategies. |
| Excessive surveillance | Limit the information content, availability or precision of powerful senses. Preserve opportunities for opponents to evade, mislead or counter detection where appropriate. |
| Permanent group formations dominate | Evaluate proximity range and information value against the benefits of spreading out. |
| Stale observations mislead unintentionally | Distinguish historical information from current information. |
| Live relay loopholes | Preserve the original source and freshness of observations. Do not treat received data as personal detection. |
| UI overload | Prioritize useful information. Avoid stacking redundant sensory overlays. |
| Accessibility barriers | Provide equivalent accessible representations of essential detected cues. |
| Unauthorized client knowledge | Evaluate authoritative detection and restricted replication of hidden information as implementation safeguards. |
| Excessive simulation cost | Prefer bounded, simplified signal representations and spatial queries before detailed physical simulations. |

The last two items are technical recommendations, not approved architectural requirements.

## 12. Proposed minimum viable prototype

This is a future validation proposal, not authorization to implement the system now.

1. Create a small test environment with known terrain, one concealed persistent feature, one changing resource state and moving opponents.
2. Implement conventional perception and one complementary sensory capability using shared detection rules.
3. Represent individual knowledge on a common minimap. Distinguish live observations, historical observations and persistent discoveries.
4. Implement direct, distance-based automatic exchange between teammates. Test persistent propagation with at least three teammate instances.
5. Test separation, regrouping, loss of detection, changed world conditions and accidental discovery.
6. Compare the prototype with a conventional shared-information baseline. Add a replacement sense and an active sensing move only after the initial behavior is understandable and useful.

Use placeholder parameters until the relevant movement, combat and resource systems are established. Do not implement every proposed modality, upgrade or propagation effect in the first prototype.

## 13. Validation criteria

### Functional acceptance tests

| Test | Expected result |
|---|---|
| Complementary senses | Different sensory profiles can acquire different properties of the same entity. |
| Persistent exchange | A discovery passes from A to B and subsequently from B to C without A being nearby. |
| Live relay restriction | A cannot automatically receive C's live detection solely because B is near both. |
| Separation | Live shared updates stop when the link ends; persistent discoveries remain. |
| Freshness | Repeated exchanges do not reset the age of an observation. |
| Property separation | Discovering a resource site does not grant continuous knowledge of its availability. |
| World change | A newly observed changed condition updates previous knowledge without revealing unseen changes remotely. |
| Hidden information | A Pokémon without compatible detection or exposure cannot receive an undiscovered secret marker. |
| Accidental discovery | Exposing a concealed entity permits compatible ordinary detection. |

### Playtesting hypotheses

| Hypothesis | Evaluation method and candidate measures |
|---|---|
| Proximity sharing improves cooperation without making grouping mandatory. | Compare grouping, separation and regrouping frequency; objective performance; formation diversity; player-reported coordination and frustration. |
| Sensory asymmetry improves species identity and meaningful choice. | Compare player understanding, strategic choices, composition diversity and perceived sensory distinctiveness. |
| Alternative perception preserves combat usability. | Compare target acquisition, threat recognition, navigation errors, combat performance and visual comfort against conventional perception. |
| Information advantages preserve counterplay. | Examine detection frequency, time spent revealed, avoidance opportunities, ambush outcomes and opponent frustration. |
| Optional secrets improve exploration without forcing picks. | Compare discovery rates, reward value, composition-adjusted performance and the viability of alternative strategies. |
| The system scales acceptably. | Profile server update cost, client frame time, memory and bandwidth at representative player and signal counts. |

Set numerical success thresholds before formal tests, based on the established game pacing, baseline performance and technical budgets. Do not treat this untested design as balanced or proven enjoyable.

## 14. Deferred decisions and dependencies

| Decision | Dependency |
|---|---|
| Dedicated universal sensing input | Core control scheme |
| Species-specific sensory profiles | Pokémon roster, lore audit and ability design |
| Signal types and propagation algorithms | Elemental, environmental and technical systems |
| Activation costs and duration | Combat and resource systems |
| Upgrade structure | Progression system |
| Communication range and link boundary behavior | Movement speed, team size and map scale |
| Historical information expiration and relay eligibility | Information balance and combat pacing |
| Conflict resolution for simultaneous or contradictory observations | Knowledge representation and signal precision |
| Fainting, respawn and character-switch retention details | Match lifecycle and game modes |
| Initial map knowledge and secret distribution | Game modes and level design |
| Discovery rewards | Economy and objective systems |
| Alternative world rendering and minimap presentation | Camera, HUD and accessibility systems |
| Simulation and network architecture | Performance budgets, authority model and engine capabilities |

Working interpretation: acquired knowledge persists after fainting or respawning within the same match by default, with mode-specific overrides. Live perception ends upon fainting. This follows the confirmed summary and the earlier interpretation of the owner's response on retention. Cross-match persistence is not established.

No specific numerical values, rendering style, network implementation or complete species roster are approved by this document. The system name is a working name. The prototype plan, test measures and technical safeguards are recommendations added to make the concept testable.

## 15. Evidence and precedents

These references support individual design components. They do not validate the combined system or establish competitive balance.

- The Pokémon Company, [Zubat Pokédex](https://www.pokemon.com/us/pokedex/0041). Establishes ultrasonic sensing as a species capability.
- The Pokémon Company, [Riolu Pokédex](https://www.pokemon.com/us/pokedex/0447). Establishes aura-based communication and perception of emotions.
- The Pokémon Company, [Detective Pikachu Returns launch announcement](https://press.pokemon.com/en/Experience-a-Bolt-of-Brilliance-Detective-Pikachu-Returns-Is-Available). Describes gameplay using Growlithe's scent tracking and Luxray's penetrating vision. Supports species-specific perception as an official gameplay precedent.
- Iron Gate, [Valheim: Hearth & Home update notes, archived by SteamDB](https://steamdb.info/patchnotes/7369433/). Documents the cartography table for sharing map data. Supports accumulated map exchange as an existing game mechanic, not automatic proximity sharing.
- Respawn Entertainment, [Apex Legends: Wild Iron Event](https://www.ea.com/games/apex-legends/apex-legends/news/wild-iron-event). Discusses the frustration associated with powerful Seer abilities. Supports the need to evaluate information advantages from the opponent's perspective.
- [Game Accessibility Guidelines: Essential information and sound](https://gameaccessibilityguidelines.com/ensure-no-essential-information-is-conveyed-by-sounds-alone/). Recommends alternative representations for essential information conveyed through sound.

The references are a focused verification of relevant precedents, not an exhaustive lore or game-design literature review. The sensory examples, systemic rules and anticipated strategic effects in this report are design proposals unless identified as confirmed design decisions or documented external facts.

## 16. Design principle

**Few universal rules. Diverse sensory capabilities. Complementary knowledge. Multiple solutions. Emergent cooperation.**

Build one coherent system that determines what Pokémon can perceive, what they know and how they exchange that knowledge. Let new gameplay arise from interactions among these rules rather than from an expanding catalogue of special cases.
