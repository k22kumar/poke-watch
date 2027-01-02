# Perception and knowledge

What a Pokémon can sense, what its player knows, and how teammates share it. The owner's design (D83, `/design`,
2027-01-01).

Status: **parked**. The owner confirmed the direction. Nothing in this file is built or played, and no rule here is
claimed balanced or fun.

- **Do not start before** the sparring partner's gameplay has been tested and the core mechanics this rests on are
  sufficiently established (section 7). The owner: "Keep the system parked until the sparring-partner gameplay has been
  tested and the relevant core mechanics are sufficiently established."
- **The input.** The owner's context document, unchanged: [research/perception-context.md](research/perception-context.md).
  It has the examples, the risks and the tests in full. Where it differs from this file, this file wins.
- **Labels.** *Confirmed*: the owner decided it. *Provisional*: a recommendation that nobody has approved as a rule.
  *Dependency*: it waits for something else. *Open*: undecided.

**Core principle** (the owner): "Few universal rules. Diverse sensory capabilities. Complementary knowledge. Multiple
solutions. Emergent cooperation."

## 1. Terms

| Term | Meaning |
|---|---|
| Trace | Information about the world that a sense can pick up. It can be a brief event (a landing, a cast), something given off while it lasts (heat, a sound, a scent) or something left behind (a scent trail, footprints). It exists in the world whether or not anyone detects it. The context document calls it a "signal". |
| Mark | What the screen shows: in the world view, on the map or on the HUD. In this project a "signal" is a kind of mark (`src/rules/signals.ts`, docs/RENDER3D.md "Signals (I2c)"). A trace is never a mark. |
| Sense | A Pokémon's capability to detect one or more kinds of trace. |
| Perception | What a Pokémon detects now. It is the "Sensing" layer of docs/VISIBILITY.md. |
| Knowledge | What a player has learned: from perception, or from teammates. It can outlast perception. |
| Live, historical | Live: observed now. Historical: observed before, with the time of the observation. |
| Camera-only | The camera shows it and the Pokémon does not perceive it. |

Information flows one way: world → traces → perception → knowledge → marks. These are responsibilities. They do not
prescribe modules.

## 2. Confirmed: the foundational rules

They stay confirmed while their building and testing wait (the owner: "Preserve previously confirmed foundational rules
even when their implementation and testing are deferred"). R-numbers are the context document's.

| Id | From | Rule |
|---|---|---|
| KN1 | R01 | Entities, properties and events in the world make traces. |
| KN2 | R02 | A trace's properties and the environment decide where and when it can be detected. |
| KN3 | R03 | Each Pokémon has senses that fit its species, with their own strengths and limits. |
| KN4 | R04 | Innate traits, moves and upgrades can add, replace, activate or change a sense. |
| KN5 | R05 | A sense tells only what the trace and the sense support. |
| KN6 | R06 | Knowledge can outlast perception. |
| KN7 | R07 | Validity belongs to each property, not to the whole entity. Information that changes with time becomes historical when nobody observes it, and expires when it is no longer useful. |
| KN8 | R08 | Teammates who are near each other share what they know and what they detect live, with no input. |
| KN9 | R09 | A lasting discovery can pass on through any number of teammates. |
| KN10 | R10 | Live information is shared directly only. Receiving it does not allow a teammate to pass it on as their own. |
| KN11 | R11 | When teammates separate, live sharing ends. Each keeps the discoveries and the historical information. |
| KN12 | R12, as narrowed by KN13 | Marks show what the player's Pokémon perceives and what the player knows. Nothing is marked only because it exists. |

Confirmed with them, from the context document:
- **Ways to have a sense** (its 5.1). It replaces a normal sense in part or in full, adds to normal perception, is
  activated for a time, or is specialized by an upgrade. One Pokémon can combine them.
- **Inputs** (5.2). Passive senses work by themselves. Active sensing uses existing moves where that fits. There is no
  universal sensing button at first.
- **Upgrades** (5.3) are horizontal: another strength at a real cost. Not every sense finds enemies.
- **Properties** (6.2). To discover an entity does not reveal all of it. A known berry tree does not tell whether the
  berries are still there.
- **Honest memory** (6.3). A last-known mark never follows an unobserved enemy. Sharing an old observation does not make
  it fresh. There are no arbitrary false detections at first.
- **The start** (6.1). Standard competitive modes start with enough terrain and objective information to navigate.
- **Essential and optional** (8.1). Information needed to win has several ways to get it. An optional secret can need a
  certain sense.
- **Discovery is apart from access** (8.2). One Pokémon finds it, another may reach it better. A changed world can
  expose a secret to anyone.
- **After a faint** (14, "working interpretation"): knowledge stays for the match by default, and live perception ends.
  A mode can override it.

## 3. Confirmed: the owner's decisions of 2027-01-01

| Id | Rule | The owner's words |
|---|---|---|
| KN13 | The camera stays as it is. What only the camera shows makes no detection, no map information, no targeting assistance and no shared knowledge. Players can still tell each other what they see. | "Separate camera visibility from Pokémon perception and knowledge. Preserve the established camera behavior." |
| KN14 | The status effects keep their own visibility rules until their interaction with perception is decided. | "Preserve existing status-specific visibility rules until their interactions with perception are explicitly resolved." |
| KN15 | Passive detection of a concealed opponent is approximate or intermittent by default. It can be precise where the sense, its limits and real counterplay justify that. | "do not make precision universally dependent on whether a sense is passive or active" |
| KN16 | Eight separate design axes: activation method, precision, range, propagation, update frequency, persistence, reliability, cost. Active sensing is not precise by itself. | "Active sensing does not necessarily guarantee precise information." |
| KN17 | No sense tracks concealed opponents permanently and without limits. | "Avoid permanent, unrestricted tracking of concealed opponents." |
| KN18 | A sense that replaces another has its own coherent rules for what it detects and what blocks it. It is not an exception to another rule. | "rather than require arbitrary exceptions to an activation-based rule" |
| KN19 | A player can understand what their actions expose and how to change it. Not every trace is drawn. Use audio, animation, feedback and tutorials first. Add an indicator only where it has gameplay value. | "do not require every trace to have a permanent player-facing visualization" |
| KN20 | Players are not told whenever they are detected. A warning stays a possible balance tool for a powerful sense. | "Do not universally notify players when they are detected" |
| KN21 | Essential attack warnings always stay, apart from sensory knowledge. A warning gives no unrelated information about the enemy's position or identity. | "Keep them separate from sensory knowledge." |
| KN22 | Bots and wild Pokémon eventually follow the same foundational rules where they apply. The wider AI change is deferred. | "Defer the broader AI changes." |
| KN23 | Players are openly taught that some secrets need certain senses. The game does not tell where they are or that a player missed one. | "openly teaching players that sensory-exclusive secrets exist without revealing their locations or whether players have missed them" |
| KN24 | The world's information and its picture on the screen stay apart, in the rules and in the words. | "Do not conflate world information with its UI representation." |

## 4. How it fits the existing records

No record below is changed in substance by D83. "Waits" means that nobody may read this file as having settled it.

| Record | What it says | With this design |
|---|---|---|
| D26, docs/VISIBILITY.md | Rendering, sensing, targeting and obstruction are four separate layers. Enemies do not vanish because the Pokémon cannot see them. | Kept (KN13). This file is the direction for the sensing layer, and adds knowledge as its own concept. The optional anti-peek policy stays as it is. |
| I2c, answer 2 (docs/tasks/I2c.md) | No automatic arrows. Such an experience is "for certain pokemon who have some extra sensory capability or special events". Nothing is revealed "solely because an enemy is nearby". | Kept. KN5 and KN17 say the same. |
| D61 item 3 | "Do not reveal other Pokémon through geometry unless an explicit gameplay mechanic permits it". | A sense can be such a mechanic, inside KN15 to KN17. |
| D66 item 1, D81 | An enemy that the Pokémon cannot see never changes the crosshair. "Do not introduce aim magnetism or reveal hidden enemies." | Kept. A sensed enemy that is not seen does not change the crosshair. **Waits:** what counts as "see" for a Pokémon whose sense replaces sight. |
| F191 | Automatic and assisted casts take the nearest enemy with no sight test. | A conflict to settle before this is built: such a cast can find a concealed enemy that nobody detected. |
| CL-Q7, `SIGNALS` | Attack warnings and attacks aimed at the player are always visible. | Kept (KN21). **Waits:** a check of each warning for unrelated position or identity information. |
| D60 (docs/STATUS.md R33 to R38) | The dream view shows a disturbance only with a valid sensory basis. Bots get the same information. No sensory model is chosen. | Kept (KN14). The principles agree. **Waits:** whether the sleeper uses this system. |
| Blind (docs/STATUS.md section 2) | The owner's concept pulses where every enemy is. The record calls that a deliberate exception. | Kept (KN14). **Waits:** the Blind look round. |
| HM, D68, D71 | The map is always on, at the bottom left. What it shows is open. | Partly answered: the map shows the player's knowledge (KN12, KN13). Its look, its shape and its turning stay with HM. |
| docs/VISION.md 6.4 | Discovery "does not reward access to obscure information". | KN23 answers the rule part: the rule is public. **Waits:** how much an exclusive secret may be worth. The vision is unchanged. |
| docs/VISION.md 12, 5.4 | Bots stand in for humans under the same rules. Wild Pokémon perceive their surroundings. | KN22 agrees and sets no date. |
| docs/STATS_GROWTH_TARGET.md "Prototype scope" | Per-species senses are out of the prototype. | Kept. The system is parked. Its start is the owner's decision to widen that scope. |
| docs/ELEMENTS.md M6 and "Light" | A cloud hides by its depth, for players and bots. Light never reveals through solid barriers and never removes invisibility. | Kept. A cloud is an obstruction for sight. What it does to other senses is open. |
| docs/LOCOMOTION.md "Capabilities" | "a Flying type does not imply flight". The body decides, not the type. | Applies here too: a body in the air makes no steps. Its type decides nothing. |
| docs/VISION.md 12 and 13, D6 | Online play is not reopened. | Kept. The context document's server and replication notes are recommendations for later. |

## 5. The first test (provisional)

The owner agreed that the first test is smaller than the one in the context document, leaves out the test of KN10,
uses playable Pokémon, and compares play with and without the sense. Azumarill's hearing is the preferred candidate,
"subject to reviewing the existing architecture and relevant lore". There is no brief, no flag and no start date.

**The question it answers:** does noticing something different change what a player does, and is it fair to the one who
is noticed?

| Part | Proposal |
|---|---|
| Who | Azumarill, and one opponent that can move, stop and hide. No map, no teammates, no resource. |
| Comparison | The same setup with the hearing off and on. Nothing else changes. |
| The detecting side | The player is Azumarill. |
| The detected side | The player is the one who hides, and a bot Azumarill acts only on what it hears. It needs a small bot rule, not the wider AI change of KN22. |
| What to look for | 1. With hearing on, do you choose another path, moment or position? 2. When you are found, can you say what gave you away? 3. Can you avoid it on purpose, without standing still all the time? |
| Left for later | The map, sharing (KN8 to KN11), lasting discoveries, a replacement sense, an active sense. |

### The first review of Azumarill (2027-01-01)

It is enough to keep the candidate. It is not the full review that the brief needs.

**Lore.** English Pokédex text, read through PokéAPI on 2027-01-01:
- "By keeping still and listening intently, it can tell what is in even wild, fast-moving rivers." (HeartGold, Violet)
- "Its long ears are superb sensors. It can distinguish the movements of things in water and tell what they are."
  (Black 2, White 2, Scarlet)
- "When it plays in water, it rolls up its elongated ears to prevent their insides from getting wet." (FireRed,
  SoulSilver)
- What it supports: hearing movement **in water**, telling what made it, and a natural condition: it keeps still to
  listen. That condition could be the cost and the counterplay of the sense (an inference, to be played).
- What it does not say: hearing on land. That is an inference from "superb sensors".
- A possible limit: the ears are rolled up while it plays in water.
- No text for Marill or Azurill mentions hearing. So the sense could arrive with evolution. That is an idea, not a rule.

**The game today:**
- Azumarill is a playable hero (`PROTOTYPE`, `src/rules/heroes.ts`).
- Nothing senses. Enemies know where the player is at any range (docs/VISIBILITY.md, F192).
- The sim reports casts, wind-ups, shots that end, jumps, dashes and impacts. It reports no footsteps and no
  landings, and entering water only as a change of exposure. Speed and weight are known, so a step trace can be worked out.
- Attacks, hits and steps have no sound (docs/AUDIO.md). Without the sense a player hears nothing, and "use existing
  audio" (KN19) has nothing to use. A hearing test needs recorded sounds, or a mark that stands in for them in both
  versions. Otherwise it compares hearing with silence.
- The range has a pond, tall grass and cover up to 3.70 m. Concealment in the grass waits for I4. No target stops and
  hides.

## 6. Provisional: advice nobody has approved as a rule

- The order of tests after the first one: sharing between teammates, then lasting discoveries with the map, then a
  replacement sense, then an active one.
- KN10 shows in a 3v3 only when one teammate stands between two others who are out of range of each other. So it is
  worth little test time.
- "Reliability" (KN16) means that a sense can miss a trace or be unsure of it. It does not mean false detections, which
  are out at first. This is a reading, to confirm in the brief.
- The balance parameters, the safeguards, the acceptance tests and the measures of the context document (11 to 13).
- The evidence labels of the owner's sensory catalogue (v1, 2026-12-30, kept outside the repository) for each species
  profile: documented, demonstrated, inferred, analogue, unresolved. It found sensory evidence for 208 of 1,025 species,
  so most profiles will be inferred and must say so.

## 7. Dependencies

| Waits for | Why |
|---|---|
| The sparring partner, built and tested in play (it has no ROADMAP row yet; docs/tasks/WD.md waits for it too) | The owner's condition. Without an opponent that moves, stops and hides, a sense has nothing to find. |
| The relevant core mechanics. The owner named none; a reading: movement, hit shapes (HB2) and water (WD) | The owner's condition. A trace comes from what a body does. |
| F191 | See section 4. |
| Recorded sound effects, or an agreed stand-in | See section 5. |
| `/grilling` on the sensing model | D60 R37 asks for it, because bots read the model. |
| The owner's ideas talk about new moves | Whether a sensing move takes a move slot. |
| HM | The map and its marks. |
| P1 and T2 | Teammates, for KN8 to KN11. |
| ST and the Blind look round | KN14. |
| I4 | Concealment in grass, scent, heat and wind as sources of traces. |
| The growth design | Upgrades of a sense. What a discovery rewards. |

Each number will be data (docs/DATA.md). The task that builds the system names the table.

## 8. Open decisions

- Which senses exist, and which Pokémon has which. Every profile needs its evidence label.
- Precision, range and the other axes of KN16 for each sense.
- What "see" means for the crosshair when a sense replaces sight (D66, D81).
- How a replaced view looks, and how attacks stay readable in it.
- Whether a ping on something that only the camera shows makes a mark for teammates. KN13 allows players to tell each
  other. It does not say how.
- Which powerful senses warn the one they detect (KN20).
- How a player learns what they expose, for each kind of trace (KN19).
- The sharing distance, and what happens at its edge.
- When historical information expires, and what happens when two observations disagree.
- How much an optional exclusive secret may be worth.
- How Blind, Sleep and Rest meet this system.
- What a cloud, rain, wind or noise does to each sense.
- Knowledge across matches: not established.

## 9. Decision record

All answers are the owner's, 2027-01-01.

| # | Asked | Recommended | Answer |
|---|---|---|---|
| 1 | The idea | | "just an idea for later where passively innantely pokemon have different minmaps and possible views of the world based on its senses" |
| 2 | What a sense may tell you, what happens to the normal picture, who gets a special sense | Traces of opponents and the world; the picture stays and gains marks; some Pokémon get one standout sense | Answered by the context document: opponents and the world; some senses replace normal perception; every Pokémon has a profile that fits its species. |
| 3 | The camera sees an enemy that your Pokémon cannot | Show it, but not on the map or to teammates | KN13. It goes further than the option: no targeting assistance either, and the status rules stay (KN14). |
| 4 | How exact a sense can be about a hidden opponent | Passive is rough, only a move is exact | "Modified A": KN15 to KN18. The tie between activation and precision was rejected. |
| 5 | Whether you know what you give away | You see your own traces, with no warning | "Modified A": KN19 and KN20. Not every trace is drawn, and a warning stays possible. |
| 6 | The assumptions: bots, attack warnings, the word "trace" | | KN21, KN22, KN24, and the two senses of "trace" in section 1. |
| 7 | A smaller first test; the live-sharing rule left out of it; playable Pokémon; secrets taught openly | | "Agreed"; Azumarill preferred; "Evaluate the experience of both the detecting player and the detected opponent." |
| 8 | Save it as a design record with a parked entry | | "Yes"; "distinguish confirmed rules, provisional recommendations, dependencies and unresolved decisions"; "without silently overriding unrelated decisions"; "Do not implement the system or modify gameplay code at this stage." |

## 10. Evidence

These support parts of the design. They do not show that the whole is fun or fair.

- The context document's section 15 has its sources. Checked on 2027-01-01: the Detective Pikachu Returns announcement
  does describe Growlithe's scent and Luxray seeing through walls, and the Apex Legends notes do call Seer's earlier
  strength "extremely frustrating to play against". The same notes add a warning that enemies see near the centre of
  one of Seer's abilities, a precedent for KN20. Not checked: the Valheim page (it refused the request) and the two
  Pokédex pages (no text came back). PokéAPI's text supports the claims made for Zubat and Riolu.
- Growlithe, Luxray, Lucario and Riolu are not in the game. Zubat is, and is not a playable hero.
- A view that is better than normal sight gets used all the time: Batman's Detective Vision
  (docs/research/dream-view.md section 5).
- Overwatch's game director, on leaving a map out: players then ask for more and more information on it, enemies above
  all ([Ubergizmo, 2016](https://ubergizmo.com/2016/09/no-minimaps-for-overwatch); read as a search summary).
