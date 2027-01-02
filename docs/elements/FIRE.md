# Fire: heat and combustion

Status: **hypothesis** (D58, 2026-12-20, `/design`; nothing in this file is built, and no rule here is claimed balanced
or fun). The owner confirmed the summary on 2026-12-20 ("1 confirmed"). The shared rules M1–M11 are in
[docs/ELEMENTS.md](../ELEMENTS.md). This file applies them to Fire and adds the rules only Fire needs.

**Changed by D79 (2027-01-01, the Water design).** Where this file differs, these points win:
- Weather changes Fire's damage: ×1.5 in sun and ×0.5 in rain, provisional (ELEMENTS.md M10). It replaces decision 20.
- A Pokémon that becomes wet stops burning (ELEMENTS.md M3 rule 7). It adds an ending to F3.
- Water cools by its amount and temperature, and can weaken a fire or put out part of it (ELEMENTS.md M3 rules 3 and 6).
- VISION.md §5.2 no longer forbids a "double advantage". It asks that effects that add up earn their place. The reasons
  below that name it are kept as D58 wrote them; Fire's two protections (section 1) stand.

**Input.** The owner's consolidated Fire specification (pasted 2026-12-20) was the baseline (D58 item 1). This design
keeps it except where a decision below names a change. "Decision record" at the end lists the changes.

**Core principle.** Fire supplies heat. Entities react by their properties and conditions. Reactions can start
processes, use up resources and produce further influences.

## 1. Identity and intrinsic properties

Fire specializes in heat and combustion. Heat and combustion are separate, and neither belongs only to Fire. Fire can
apply sustained pressure, change the environment, give vertical traversal and change what players can see. Its effects
can help opponents as well as allies.

Fire typing gives a Pokémon exactly two things (D58 item 4):

1. **The canonical damage relations** (M11): Fire attacks are strong against Grass, Ice, Bug and Steel, and weak
   against Fire, Water, Rock and Dragon. Fire Pokémon resist Fire, Grass, Ice, Bug, Steel and Fairy, and are weak to
   Water, Ground and Rock. *Canon* ([Bulbapedia, Fire type](https://bulbapedia.bulbagarden.net/wiki/Fire_(type)),
   cited by the baseline; the chart in code comes from PokéAPI, `src/content/pokedex.ts`).
2. **Harmful heat reactions never trigger on a Fire-type body.** Burn is the only such reaction now. Heat still builds
   up on a Fire Pokémon's thermal state (M1), so a hot Fire Pokémon resists cold longer as a result, not as a rule.
   *Canon* for Burn immunity ([Bulbapedia, Burn](https://bulbapedia.bulbagarden.net/wiki/Burn_(status_condition))).

Nothing else follows from Fire typing. A Fire Pokémon does not emit heat, ignite things on contact, absorb flames, heal
near fire, ignore smoke, walk safely through lava or control fire. A species, move, ability or active effect gives such
a capability explicitly (for example the emitter property, M2).

The baseline's separate "thermal tolerance" is merged into item 2. Reason: with Burn the only harmful heat reaction on a
body, a separate tolerance had nothing to act on, and it opened a door to a double advantage (VISION.md §5.2).

## 2. Interaction matrix

Damage columns: canonical single-type relations (Gen VI onward), not shooter numbers. SE = super effective, R =
resisted, N = neutral. Classification: **G** = follows general rules; **N\*** = no type-specific treatment (explicit
capabilities and the general rules apply). **No pairing needs a unique type-pair rule.**

| Type | Fire → type | Type → Fire | Fire's effects on it | Its effects on Fire | Class | Rules |
|---|---|---|---|---|---|---|
| Normal | N | N | Heat and material reactions, by properties. | Force can remove or scatter fuel. | G | M1, M2, M4 |
| Fire | R | R | Heat builds up; no Burn on a Fire body. Fire shots add heat to each other. | Same. | G | M1, M2, M9, F1 |
| Water | R | SE | Heat dries; fast drying makes mist; a flame shot boils a small water shot. | Moisture caps heat: no ignition, no Burn, fires and flame shots put out. Rain is moisture. | G | M3, M6, M9, M10 |
| Electric | N | N | Heat on materials by their properties. | An effect with heat output heats and can ignite. No "Overload" pair. | G | M2, M4, M5 |
| Grass | SE | R | Vegetation that is tagged as fuel dries, ignites and burns. A Grass Pokémon is not fuel. | Fuel; moisture in plants; growth restores fuel. | G | M3, M4 |
| Ice | SE | R | Melts ice materials; heat moves the shared axis up. | Cold moves the axis down: cancels heat, puts out fires, removes Burn at the Cold band. | G | M1, M3, M5, F3 |
| Fighting | N | N | Burn reduces physical damage, which most Fighting kits use. | Force can remove or scatter fuel. | G | F3, M4 |
| Poison | N | N | Substances react by their own heat properties. Heat does not remove toxicity. | A substance can be fuel, volatile or fire-suppressing, by its data. | G | M4, M5 |
| Ground | N | SE | Heat on earth materials by their properties. | Burying or removing fuel ends a fire; earth acts as a barrier and firebreak. | G | M2, M4 |
| Flying | N | N | Columns give lift to responsive airborne bodies (not by type); smoke for cover. | Airflow bends columns, radiation and clouds. | G | M2, M6, M7 |
| Psychic | N | N | Ordinary heat reactions. | Explicit matter or energy control only. | N\* | M1–M5 where applicable |
| Bug | SE | R | Tagged silk, nests and similar materials are fuel. | Generated materials and powders, by their data (some may be volatile). | G | M4, M5 |
| Rock | R | SE | Heat on rock by its properties; most rock does not melt at combat heat. | Rock is a barrier and does not burn. | G | M2, M5 |
| Ghost | N | N | Ordinary heat reactions where susceptible. | Explicit supernatural flames, with their own data. | N\* | M1–M5 where applicable |
| Dragon | R | N | Ordinary heat reactions. | Explicit breath or heat capabilities. | N\* | M1–M5 where applicable |
| Dark | N | N | Light can reduce physical darkness (inactive until darkness exists). | Explicit concealment or source disruption. | G | M4 light; M6 |
| Steel | SE | R | Heat conducts through connected materials tagged conductive. A Steel Pokémon is not conductive by type. | Conduction, insulation or shielding, by material. | G | M2 |
| Fairy | N | R | Ordinary heat reactions. | Explicit protection or cleansing. | N\* | M1–M5, M8 where applicable |

## 3. Atomic rules

Fire's own rules are F1–F3. Every other Fire behaviour is an application of a shared rule (ELEMENTS.md M1–M11).

### F1. Fire typing

- **Principle.** A type grants only what is approved for it (ELEMENTS.md "Where properties come from").
- **Applies to.** Every Pokémon with the Fire type.
- **Behaviour.** The canonical damage relations (M11). Harmful heat reactions, Burn included, never trigger on its body.
  Its thermal state still changes by M1–M3.
- **Purpose.** Canon recognition with one protection lever, and no double advantage.
- **Evidence.** Canon (§1).
- **Levers.** The damage chart's numbers (VISION.md H6). A species or ability can remove the heat protection.

### F2. Fire moves deliver heat

- **Principle.** A Fire move is a heat source with a payload, plus its own damage.
- **Applies to.** Moves of the Fire type, and any move whose data gives a heat payload.
- **Trigger.** The move's hit, area or effect reaches an entity (M2, direct pathway).
- **Behaviour.**
  - The move adds its heat payload to each entity it reaches, and deals its damage to enemies only (M11).
  - A status move (for example Will-O-Wisp) delivers heat with no damage. There is no outright status application.
  - A move's flames and shots carry their properties (M9).
- **Purpose.** One action, several uses (VISION.md §5.1): damage an enemy, ignite fuel, melt ice, dry a surface, build
  Burn.
- **Evidence.** Precedent and the owner's vision (VISION.md §5.1 table: "Flamethrower: Damage enemies; Burn vegetation,
  melt ice; Free an ally from ice").
- **Levers.** Heat payload per move, area, duration.

### F3. Burn

- **Principle.** Burn is a damage condition that sustained heat builds.
- **Applies to.** Pokémon that are not Fire-type (F1), and not protected by an ability or effect.
- **Trigger.** Overflow (D58 item 13): while a Pokémon's thermal state is at Searing, any further heat it receives fills
  its Burn meter. Leaving Searing stops the filling.
- **Behaviour.**
  - At a full meter (default 5 stacks, M8), Burn triggers.
  - Burn deals damage over time and reduces the Pokémon's physical damage output. It does not slow movement or reduce
    accuracy, healing or special damage. *Canon:* Burn drains HP and halves physical damage
    ([Bulbapedia, Burn](https://bulbapedia.bulbagarden.net/wiki/Burn_(status_condition))).
  - Burn lasts while its meter drains to 0. Overflow heat refills it (the refresh).
  - Reaching the Cold band, or a cleanse, empties the meter and ends Burn. *D79: so does becoming wet.*
  - Dropping below Searing does not end Burn by itself.
  - Burn is a damage condition, not a major one (M8). It sits alongside a major condition and grants no protection.
  - A wet Pokémon is capped at Hot (M3), so it gains no Burn stacks until it dries.
- **Purpose.** Sustained pressure that the target sees coming and can answer: break line of sight, leave the heat, or
  get cooled or wetted by an ally.
- **Levers.** Meter capacity, the fill per unit of overflow heat, drain rate, damage per second, the physical damage
  reduction, the refresh limit.
- **Hypothesis and pass mark.** Against a sustained Fire attacker, Burn lands in a share of fights that we set before
  playtesting, not in every fight. Physical attackers stay viable.

### Applications of the shared rules

| Fire behaviour | Rule |
|---|---|
| Heating and cooling, the five bands | M1 |
| Heat at a distance, spread, firebreaks, walls stopping fire, heated structures | M2 |
| Wetting as protection, drying, steam | M3 |
| Igniting, burning, putting out, regrowth, the regional cap | M4 |
| Melting ice, burning to ash or stump, bursts | M5 |
| Smoke and mist hiding sight | M6 |
| Updrafts | M7 |
| Burn's meter, grace and groups | M8 |
| Flame shots against water shots, teammates included | M9 |
| Rain and sun | M10 |
| Fire damage from a fire lit by another type | M11 |

### Interactions that need no special mechanic

Psychic, Ghost, Dragon and Fairy (N\* in §2); Fire against Normal and Fighting beyond F3; every damage relation beyond
the chart. None needs a Fire rule.

## 4. Emergent gameplay

Each scenario comes from the rules above. None is a scripted interaction.

- **The steam escape.** A Water ally soaks a patch of grass. A Fire ally heats it. The fast drying makes a mist cloud,
  and the team leaves through it (M3, M6, M9). The opponents close in to fight inside the cloud's see-through depth, or
  wait for airflow to move it.
- **The column climb.** A Fire Pokémon lights a fuel patch under a ledge. A glider rides the column up (M4, M7). The
  opponents put out the fire, or shoot the rider, who rises on a predictable path. They can also ride the same column.
- **The wet shield.** Before a fight with a Fire team, a Water ally wets the team. Nobody can be Burned until they dry,
  and the dry time is visible (M3, F3).
- **The firebreak.** A Ground Pokémon buries fuel, or a Rock Pokémon raises a wall, between a fire and the team's cover
  (M2, M4).
- **The heated bridge.** Fire on a conductive bridge heats the whole span, and every piece shows its band. Pokémon who
  stand on it heat up by contact (M2).
- **The cancel.** An Ice move on a Searing, Burned Pokémon moves it down the axis. At the Cold band its Burn ends (M1,
  F3).
- **The stolen lift.** The enemy lit the fire; your glider uses their column (M7).
- **The lasting change.** Burning a wood barrier opens a route for the match. Burning grass removes concealment only
  until it regrows (M4).
- **The lit fire, another type's damage.** An Electric effect with heat output ignites grass. The fire deals Fire damage
  to whoever stands in it (M11).

## 5. Exceptions, limitations, uncertainties and risks

**Departures from canon:**
- A Burned Pokémon can also be stunned or frozen: Burn is a damage condition, not the single status slot (D58 item 14).
- No weather damage changes for Fire: rain and sun act through moisture and ambient heat (M10). *Replaced by D79.*
- Burn only from heat build-up. No random chance, no outright application (D58 item 5).

**Accepted costs:**
- Conduction needs a world-model contract change and sim time (D58 item 3).
- An ally's water can put out your fire (M9).
- Heat is quantised to five bands, so very hot things all read the same.
- Heat does not linger in an empty space after its source ends (M2).
- The cap is a sharp simplification of soft real-world thresholds (M3).

**Balance risks:**
- Wetness may be too strong against Fire. Levers: moisture capacity and drying rate.
- Fire attackers may Burn every target in a long fight. Levers: F3's levers and transfer resistance.
- Smoke may deny too much area. Levers: see-through depth, lifetime, smoke per fuel.
- The grace rule may let an attacker shield a target from an ally's condition. Lever: which conditions are major (SC).
  *D60 (2026-12-21) replaces the grace rule (docs/STATUS.md section 7): locks no longer clear Burn. The risk becomes
  the room: 2 running Majors and a running Damage status effect refuse a new Burn (R25). Lever: the room's size.*
  *D84 (2027-01-01): one Major runs at a time, so that case is gone (docs/STATUS.md R25).*

**Playtest hypotheses and pass marks:**

| Question | Passes when |
|---|---|
| Sim cost | Fires burning on the range stay inside the `perf-sim-mesh-50` budget. |
| Burn rate | Burn lands in a share of fights set before playtesting, not in every fight. |
| Spread | The regional cap never fires in play or in bot runs. |
| Updraft | A rider at the column's top is exposed; nobody holds a column longer than its fuel lasts. |
| Smoke | Players use it on purpose; fights inside it stay readable. |
| Wetness | It counters Fire without making Fire unplayable. |
| Weather | Players explain "Fire is weak in rain" through wetness. *D79: the weather row of WATER.md section 8 replaces this.* |
| Teammate shots | Steam combos happen; accidental interference stays rare. |
| Grace | Stun followed by Burn does not feel unfair; attackers cannot sequence conditions to exploit the grace window. *D60 (2026-12-21): no grace; the "Burn refused" count replaces it (docs/STATUS.md section 7.11).* |
| Transfer of knowledge | A player predicts a Fire outcome in a situation they have not seen (VISION.md H13). |

**Deferred to other designs:**
- Damage numbers and dual types (VISION.md H6).
- Units, rates and band edges (the build's data; tuned in play).
- The full material and substance catalogue, and the map protection and restoration rules.
- The status design (row SC): the condition list, the groups, refresh limits, the on-screen display.
- Movement: flight in a column; airflow resolution.
- Light, when darkness exists.
- Friendly damage severity, scoring and credit.
- The canonical abilities (Flash Fire, Heatproof, Thick Fat, Water Bubble, Thermal Exchange, Steam Engine, Guts) as
  property changes. None is approved yet.
- How shots collide (eligibility, penetration).

**Evidence limits.** Web searches on 2026-12-20 covered the chemistry engine (press coverage, not the GDC slides), Burn
and status canon (Bulbapedia search results), and fuel moisture (the sources in ELEMENTS.md M3). The mist rule and the
Beer–Lambert law are from memory, not verified. The baseline's other sources (NIST, USGS, FAA, the Tears of the
Kingdom walkthrough) were cited by the owner's specification and not re-read.

## Decision record (D58)

Asked in five rounds on 2026-12-20. Each answer as given, then what it decided.

| # | Question | Answer | Decided |
|---|---|---|---|
| 1 | The pasted specification's status | "1a" | A baseline to stress-test; it replaces the coat pair table for heat. |
| 2 | How a thermal state is represented | "2b" | A signed number read as bands; reactions at band edges; heating and cooling on one axis. |
| 3 | Which entities carry heat; how heat moves | "3a" (my recommendation was B, minimal) | Every applicable entity; four pathways, conduction included; barriers block. |
| 4 | Fire Pokémon's protections | "4b" | Damage relations, and no harmful heat reaction on the body. |
| 5 | How Burn is applied and removed | "5 - B, with that removal rule" | Heat only; ends at the Cold band. The owner added the stack principle (M8). |
| 6 | One set of band edges, or one per material | "6 A, with five bands" | Global edges; Frigid, Cold, Mild, Hot, Searing. |
| 7 | Does open air carry heat | "7 b" | No; sphere and column around each source. |
| 8 | Moisture and heat | "8 a" | Moisture caps heat at Hot; `soakedFire` goes. |
| 9 | Does heat use the stack meter | "9 should be sepearet" | Burn has its own meter. The owner added the major and minor principle (M8). |
| 10 | What can heat its surroundings | "10 b" | Burning materials and explicit sources; Pokémon only receive. |
| 11 | Limits on spread | "11 C, with B's cap kept as a safety net" | Map-placed fuel with gaps; regional cap as a net. |
| 12 | Regrowth | "12 B and C together" | Per-material timer for fast fuels, and growth processes. |
| 13 | How heat fills the Burn meter | "13 a" plus the grace rule | Overflow at Searing. |
| 14 | Is Burn major | "14 b" plus the owner's definition of major | Two groups; Burn is a damage condition. |
| 15 | What an updraft does | "15 A, with one added bound" | Lift in the column, capped at its top. |
| 16 | How much clouds hide | "16 b" | Depth-based, for players and bots. |
| 17 | Which conditions the grace rule blocks | "17 c" | Grace from major conditions only. |
| 18 | How long Burn lasts | "18 A, offered to the status design" plus the data-driven requirement | The meter is the clock. |
| 19 | Shots reacting in flight | "19 (C) Option B between all shots, teammates included, now" | All shots, teammates included. |
| 20 | Weather and Fire damage | "20 A, and the same rule offered to each later type spec" | Weather through properties only. |
| 21 | When heat on water makes a cloud | "21 a" | Fast drying makes mist. |
| 22 | Teammates' shots and Weight | "22 a" | Only heat and moisture between teammates. |

**Changes to the baseline specification:**
- §7.1's three protections became two (item 4).
- §7.2's two Burn pathways became one (item 5). The "supernatural flame burns without heat" exception of §7.4 goes with
  it; a move that wants Burn delivers heat.
- §4's "Track accumulated thermal state" is quantised into five global bands (items 2, 6).
- §6.1's "convection" is a column around each source; open air holds no state (item 7).
- §5.4's "moisture can modify ignition" became the moisture cap (item 8).
- §6.2's "suitable water-related conditions" became the drying-rate rule (item 21).
- §7.2's Burn timer became the meter that drains (items 9, 13, 18).
- §7.3's attack collisions became M9 (items 19, 22).
- §7.4's weather damage became M10 (item 20).
