# Elements: the shared interaction model

Status: **hypothesis** (D58, 2026-12-20, `/design`; nothing in this file is built). The owner confirmed this model on
2026-12-20 ("1 confirmed"). The Fire design that produced it: [docs/elements/FIRE.md](elements/FIRE.md).
D79 (2027-01-01) changed M3 and M10 with the Water design: [docs/elements/WATER.md](elements/WATER.md).
D82 (2027-01-01) added M12 and widened "Light" with the Electric design: [docs/elements/ELECTRIC.md](elements/ELECTRIC.md).
D86 (2027-01-02) filled in the cold side of M1, and added snow to M6 and M10, with the Ice design:
[docs/elements/ICE.md](elements/ICE.md).

This file holds the rules that every type uses. A type's design (`docs/elements/<TYPE>.md`) applies these rules and adds
only what its type needs. A later type design reuses these rules. If it needs a different rule, it raises the conflict
through `/design` and does not redefine the rule here silently.

**Core principle.** A source supplies an influence (heat, moisture, force). An entity reacts by its properties and its
state. A reaction can start a process, use up a resource and produce further influences.

## How to read this file

- A rule here states structure: which states exist, which events change them and what each band or threshold does.
- The numbers are not here. Every number is data in `src/rules/` (decision D58 item 18). The data names below are
  proposals for the task that builds them.
- Each rule gives its evidence label: *canon*, *real-world*, *precedent*, *proposal*, *assumption* or *hypothesis*.

## Where properties come from

Read an entity's properties from three places, in this order. A later place adds to or overrides an earlier place.

1. **Type membership.** Only the intrinsic characteristics a type design approves. Fire's are in FIRE.md §1.
2. **Species or material.** Anatomy, composition, mass, movement capabilities, thermal response.
3. **Moves, abilities and active effects.** Outputs, temporary property changes, specialized reactions.

Do not infer a physical property from a type, an appearance or an attack class. A Flying type does not mean flight. A
Grass type does not mean combustible. A Steel type does not mean conductive.

## The rules

### M1. Thermal state

- **Principle.** Heating and cooling move one shared state. Equal properties and conditions give equal reactions,
  whatever the source's type.
- **Applies to.** Pokémon, tagged materials, shots and heat sources. Open air holds no thermal state (M2).
- **State.** One signed number per entity. It reads as five global bands: **Frigid, Cold, Mild, Hot, Searing**. The band
  edges are the same for every entity (D58 item 6).
- **Materials differ in three ways only:**
  - transfer resistance: how fast heat enters or leaves them;
  - settle rate: how fast they drift back to the ambient value;
  - reaction bands: which band triggers which reaction (for example, dry grass ignites at Hot, wood at Searing).
- **Settling.** Every entity drifts toward the ambient value. Weather and conditions set the ambient value (M10). An
  initiating effect that ends does not reset the state.
- **Kept apart.** Heat output, thermal state, damage, transfer resistance, thermal tolerance and status are separate
  quantities. Thermal state never subtracts HP by itself.
- **Purpose.** One readable gauge for heat and cold. A build-up gives the target time to answer.
- **Evidence.** Precedent: Breath of the Wild's chemistry engine (elements change the state of materials; materials do
  not change each other) ([GamesBeat](https://gamesbeat.com/the-legend-of-zelda-breath-of-the-wild-makes-chemistry-just-as-important-as-physics/),
  [Thumbsticks](https://www.thumbsticks.com/gdc-17-breath-of-the-wild-science-lies); press coverage of the GDC 2017
  talk). The five bands are a proposal.
- **Levers.** Band edges, transfer resistance and settle rate per material, the ambient value per condition.
- **Cross-type contract.** Cold is negative heat on this axis. The Ice design uses M1 and does not add a second
  temperature.
- *D86 (2027-01-02):* a cold Pokémon walks more slowly, smoothly and up to a limit (Chill, ICE.md IC3). Cold alone never
  freezes a Pokémon. Ice melts by this state and by M5, never by a timer (ICE.md IC8).

### M2. Heat transfer

- **Principle.** Heat moves by four pathways. Barriers and insulation interrupt them.
- **Pathways:**
  1. **Direct.** A move's hit or area delivers its heat payload to each entity it reaches.
  2. **Radiation.** An emitter heats eligible entities inside a sphere around it.
  3. **Convection.** An emitter heats eligible entities inside a column above it. The column is also the updraft (M7).
  4. **Conduction.** Heat flows between connected materials, and from a material into a Pokémon in contact with it.
- **Emitters.** Only these emit radiation and convection: a burning material (M4), and an explicit source (a move's
  effect, lava, a vent, a species or ability with the emitter property).
- **Pokémon.** A Pokémon receives heat by every pathway. It never passes heat to another Pokémon or to a material,
  unless it has the emitter property. Reason: this stops Burn from spreading through teammates and Pokémon collisions.
- **Barriers.** A solid collider between an emitter and a target blocks radiation and convection to that target.
  Insulating materials reduce conduction. A wall can therefore stop a fire's spread.
- **Airflow.** Airflow bends the radiation sphere and the convection column. Airflow does not create or remove heat by
  itself.
- **Open air.** It holds no state. When a source ends, its radiation and column end. Heat does not linger in an empty
  space.
- **Purpose.** Spread, firebreaks, heat sources at a distance and heated structures, each tied to a visible source.
- **Evidence.** Real-world: the pathways of fire heat transfer ([NIST, Fire Dynamics](https://www.nist.gov/el/fire-research-division-73300/firegov-fire-service/fire-dynamics),
  cited by the owner's baseline, not re-read here). Shapes and the emitter rule are proposals.
- **Levers.** Emitter output, sphere radius, column height and width, conduction rate per connection, barrier and
  insulation factors.
- **Requirements for the build.**
  - Conduction needs connection and material data in the world model. That is a `MODEL_VERSION` change. Run
    `/grilling` before it is built.
  - Every conducting piece shows its band. Heat that arrives by conduction is never invisible.
- **Hypothesis.** Conduction and emission stay inside the `perf-sim-mesh-50` budget with fires burning on the range.

### M3. Moisture caps heat

- **Principle.** Water must boil away before a wet thing gets hotter.
- **Applies to.** Every entity that can hold moisture: Pokémon, tagged materials, shots.
- **State.** Moisture is a separate amount per entity. It is independent of thermal state.
- **Wet.** An entity is wet while its moisture is above its dry limit. The limit is data per material and may be 0.
- **Rules** (D79, 2027-01-01; rules 1, 2 and 4 are D58's, and the rest is new):
  1. While an entity is wet, its thermal state cannot rise above Hot.
  2. Heat that would raise it above Hot removes moisture instead (drying).
  3. Arriving water exchanges heat with the entity, by the water's amount and temperature. The entity moves toward the
     water's temperature, never past it. On an entity above Hot, the water boils first: that takes more heat and uses
     the water up. A little water cools a little.
  4. Drying faster than a set rate makes a mist cloud (M6). Its amount matches the moisture removed. Slower drying (for
     example sun) makes no cloud.
  5. A wet material does not ignite, whatever its ignition band. Fire must first dry it, and then bring it to its band.
     *(D58 left a gap: dry grass ignites at Hot, and a wet entity can reach Hot.)*
  6. Water ends a fire by M4: the fire ends where its sustaining conditions fail. No water has to be left over. Less
     water weakens it. Water acts where it lands, so it can put out part of a fire.
  7. A Pokémon that becomes wet stops burning: its Burn meter empties. Water that boils away completely does not make it
     wet. This is a switch in the data; play decides whether it stays.
- **Consequences:**
  - A wet Pokémon gains no Burn stacks (FIRE.md F3).
  - Water at Mild cools a Hot Pokémon toward Mild. It cannot bring it to Cold.
  - The source of the water does not matter: a move, rain, a puddle or a pond.
- **Replaced by D79** (D58's text, kept): "3. Wetting an entity that is above Hot drops it to Hot and uses up moisture."
  "Cooling and wetting are separate. Wetting cools only an entity that is above Hot."
- **Purpose.** Wetting before an attack protects against it. Drying time is a visible window to respond. Steam appears
  where heat meets water. All of this happens without a type-pair rule.
- **Evidence.** Real-world: a fuel's moisture absorbs heat as latent heat before the fuel heats further and ignites
  ([arXiv 2412.04517](https://arxiv.org/html/2412.04517v1); [NC State](https://cnr.ncsu.edu/news/2021/12/explainer-how-wildfires-start-and-spread);
  [NWCG](https://www.nwcg.gov/publications/pms425-1/11-weather-and-fuel-moisture)). The real threshold is soft: about
  10 % of the moisture remains at ignition ([JFSP report](https://www.firescience.gov/ords/prd/jf_jfsp/file/getfile/FINAL_REPORT/531)).
  The sharp cap is a proposal. Visible mist only from fast drying is real-world from memory, not verified here.
- **Levers.** Moisture capacity per material, drying rate, the mist rate threshold, mist per unit of moisture.
- **Cross-type contract.** The Water design owns how moisture accumulates, is held and spreads (WATER.md W3, W4). Another
  design changes these rules only through `/design`.

### M4. Combustion

- **Principle.** Fuel burns while its conditions hold. Burning uses up the fuel and turns it into a heat source.
- **Applies to.** Materials tagged as fuel. A Pokémon is never fuel by its type.
- **Ignition.** Tagged fuel ignites when its thermal state reaches its ignition band.
- **Sustaining.** It burns while all three conditions hold: its state is at or above its sustaining band, it has fuel
  left, and moisture does not cap it below that band (M3). The ignition band and the sustaining band can differ.
- **While burning:**
  - it uses up fuel;
  - it is an emitter (M2). Its heat output follows its thermal state, so cooling weakens the fire (D79);
  - it produces smoke by its fuel's smoke property (M6), and light (inactive until darkness exists; see "Light").
- **Ending.** It ends when a sustaining condition fails: cooling, wetting, fuel used up, fuel removed or buried.
  Leftover heat stays. Finished material changes stay. Reignition needs the ignition conditions again.
- **Spread.** Only through M2. A burning fuel heats nearby fuel. That fuel ignites if it reaches its band.
- **Bounds:**
  1. Only tagged fuel burns. The map places fuel in patches with gaps, and the gaps act as firebreaks.
  2. Protected structures never burn. A tree can burn without losing a protected function.
  3. A cap per region limits the share of fuel burning at once. It is a safety net.
- **Regrowth:**
  - A fast fuel (for example grass) regrows after a time set per material.
  - A slow fuel (for example wood) stays burnt for the match.
  - A growth process (for example a Grass move, in the Grass design) can restore fuel.
- **Externally sustained flames.** A flame that a move or source keeps alive needs that source, not fuel. A move,
  ability or upgrade can change its sustaining conditions. The other rules still apply.
- **Purpose.** Lasting and temporary map changes that players can predict and counter.
- **Evidence.** Real-world: ignition, growth and extinction of fires (NIST, as cited in M2). The bounds are proposals.
  The old tile game needed a 40 % cover cap and a reachability watchdog (docs/SYSTEMIC.md).
- **Levers.** Ignition and sustaining bands per fuel, fuel amount and burn rate, smoke property, regrowth time, the
  regional cap, the fuel placement rules of the generator.
- **Hypothesis.** In playtests and bot runs the regional cap never triggers. If it triggers, fix the fuel layout or the
  losses, not the cap.

### M5. Material changes

Conditional reactions at a material's reaction band. Each is a property of a material, never of a type pair.

| Reaction | Condition | Result |
|---|---|---|
| Melting | An eligible solid reaches its melting band. | The material becomes liquid. |
| Vaporization | An eligible liquid reaches its band. | The material becomes gas. Visible mist only by M3 rule 4. |
| Drying | Heat beyond the moisture cap (M3). | Moisture goes down. |
| Fuel use | Combustion (M4). | The material changes as its data says (ash, stump, gone). |
| Heat damage | A heat-sensitive material reaches its band. | The material loses or changes a function. |
| Burst | A volatile material ignites. | It bursts instead of burning: it uses all its fuel at once and outputs heat, damage, impulse or airborne substances, as its data says. |

- Not every solid melts at combat heat. Not every fuel is fully destructible.
- A melted obstruction is restored only by a restoring process (for example cooling, when enough material remains and
  placement is valid) or by map policy.
- Toxicity, combustibility, volatility and heat stability are independent properties. Heat does not remove toxicity.
- The burst replaces the old "Overload" pair reaction (Heat + Charge). No volatile material is authored until a map or
  move needs one.

### M6. Airborne substances

- **Principle.** A cloud hides what is behind it by its depth.
- **Applies to.** Smoke (from combustion) and mist (from fast drying, M3). Other types may add substances.
  *D86 (2027-01-02): thick snow in the air is one (ICE.md IC10). Light snowfall is picture only.*
- **Rules:**
  - Sight passes through up to a set depth of a substance. Each substance has one number: the depth you can see through.
  - The rule is the same for players and bots.
  - The source sets the amount. The substance sets the lifetime. Airflow moves the cloud.
  - The picture draws the same density the rule uses (D57's picture rule: what you see matches what blocks sight).
  - A cloud blocks sight only. It does not block shots or bodies.
  - Sight-blocking feeds the signal rule: a mark on an enemy the eye does not see hides with it (I2c).
- **Not a condition.** Standing in a cloud is the environment. It is not a major "cannot see" condition and does not
  start the grace rule (M8).
- **Purpose.** Concealment for escapes and approaches, with counterplay by distance, airflow and close fighting.
- **Evidence.** Real-world: visibility through smoke falls with density times path length (Beer–Lambert law; from
  memory, not verified here). Depth as the rule is a proposal.
- **Levers.** See-through depth, amount per source, lifetime, airflow response.
- **Hypothesis.** Players use clouds on purpose, and fights inside them stay readable.

### M7. Updraft

- **Principle.** Rising air lifts what responds to it, and only inside the column.
- **Applies to.** Airborne bodies inside a convection column (M2).
- **Rules:**
  - Lift is upward acceleration, scaled by the body's airflow responsiveness. Mass alone does not decide
    responsiveness. A Flying type does not decide it.
  - A glider (the `glider` capability, LOCOMOTION.md) rises while it holds glide.
  - Any other airborne body gets a longer, higher jump.
  - A grounded body gets no lift.
  - Lift never raises a body above the column's top. The source's size sets the column's height.
  - Leaving the column ends the lift.
  - The column lasts as long as its source. Fuel, extinguishing and regrowth bound it.
  - Both teams use a column.
- **Flight.** Sustained flight is reserved (LOCOMOTION.md `fly`). It gets its own limit in a column when it is built.
- **Purpose.** Vertical traversal from fire that both teams can use and counter.
- **Evidence.** Real-world: gliders gain altitude in rising air ([FAA Glider Flying Handbook](https://www.faa.gov/regulations_policies/handbooks_manuals/aviation/glider_handbook)).
  Precedent: Tears of the Kingdom's campfire updrafts (the owner's baseline). The column bound is a proposal.
- **Levers.** Lift strength, responsiveness per species, column height per source size, column width.
- **Hypothesis.** A rider at the column's top is exposed, and nobody holds a column longer than its fuel lasts.

### M8. Conditions (offered to the status design, row SC)

*Refined by D59 (2026-12-20): [docs/STATUS.md](STATUS.md) is the status design and wins where it differs. A major
condition cannot be extended (S7). Damage conditions are their own group (S5). Build-up fades after a pause (S4). A
safe window follows a major condition (S8). Hits add set stacks, with no random rolls (S2). The text below is kept as
D58 wrote it.*

*Refined by D60 (2026-12-21): [docs/STATUS.md](STATUS.md) section 7. "Exclusivity and grace" below is replaced: only
full locks compete, each agency axis (Movement, Action, Sight) on its own, and a safe window follows per axis. The
groups come from the atoms; Root is Major. One room of 3 places, ranked Major > Damage > Minor, holds the status
effects. Rest (D62, STATUS.md section 8) is a cleanse that is always available.*

- **Principle.** A significant condition builds up on a meter before it takes effect.
- **The owner's words (2026-12-20):** "i want in general alot of significant status conditions or things like hard cc to
  be accumalted by x stacks i am thinking maybe 5 as the global default max threshold to reach for anything"; "every
  major condition should be independent"; "once a maojr conditoin is met then only one always being triggered whatever
  is first and rest stacks get cleared … maybe minor ones that dont do much their own but can combnine with others is ok
  to stack together".
- **Meter.** Each condition has its own meter. The default capacity is 5 stacks. A species, ability or upgrade can
  change it.
- **Trigger and duration.** The condition triggers when its meter is full. It lasts while the meter drains to 0. Input
  of the same kind refills the meter (this is the refresh). Removal (a cleanse or a counter) empties it.
- **Groups:**
  - **Major:** a condition that removes significant agency. The owner's examples: a stun, "can't see anything on
    screen", silence ("maybe … need to experiment and playtest to decide").
  - **Damage:** for example Burn. It removes no agency.
- **Exclusivity and grace.** While a major condition drains:
  - no new condition of either group applies;
  - the other meters do not fill;
  - the stacks already on the other meters clear when the major condition triggers.

  A damage condition grants no protection. Reason: a self-inflicted Burn must not shield against crowd control.
- **Minor states.** A state that does little alone and changes other rules can sit alongside anything. Moisture (M3)
  is one. *D79 (2027-01-01): moisture is not a status effect. It takes no place in the room (docs/STATUS.md R19).*
- **Left to the status design:** the full list and group of each condition, the limit on refreshes, any immunity after
  a condition ends, and how several meters show on screen (the owner: "would need to think and figure out best ux").
- **Evidence.** Canon: a Pokémon carries one non-volatile status at a time; volatile conditions stack
  ([Bulbapedia, Status condition](https://bulbapedia.bulbagarden.net/wiki/Status_condition)). The two groups and the
  grace rule depart from canon for the shooter format.
- **Levers.** Capacity, fill rate per source, drain rate per condition, refresh limit.
- **Hypothesis.** Players do not feel a stun followed by Burn as unfair, and attackers cannot sequence conditions to
  exploit the grace window.

### M9. Shots carry their properties

- **Principle.** A shot is an entity, and the same rules apply to it in the air as on the ground.
- **Rules:**
  - A flame shot is a heat source. A water shot carries moisture.
  - When shots overlap, M1–M5 decide. Enough moisture puts out a flame shot (M3). A flame shot boils away a small water
    shot, and makes mist by M3 rule 4.
  - Heat and moisture reactions happen between all shots, teammates included.
  - Weight cancellation (docs/SYSTEMIC.md "Projectiles as light bodies") applies only between opponents.
- **The owner's purpose (2026-12-20):** "a fire team mate and water teammate aim together to create enough steam to let
  their team escape and hide".
- **Accepted cost.** An ally's water shot can put out your flame shot.
- **Purpose.** Cooperative plays and skill duels without a type-pair table.
- **Levers.** Payloads per shot, overlap radius, the per-tick interception budget.
- **Hypothesis.** Steam combos happen, and accidental interference stays rare.

### M10. Weather changes properties and damage

*Changed by D79 (2027-01-01). D58's rule is kept at the end.*

- **Principle.** Weather acts through two independent layers: the world's properties, and the damage of moves. Each layer
  is data and can be tuned or switched off alone. Weather is no special exception: VISION.md §5.2 holds for it as for
  every system. Effects may add up when the result gives depth, clear cause and effect, counterplay and balance.
- **Properties:**
  - Rain is a source of moisture.
  - Sun raises the ambient value that things settle toward (M1).
  - Snow lowers it (D86, 2027-01-02): a small slow for Pokémon that are not Ice types, frozen puddles, and ice that lasts
    longer. It adds no Frost and does no damage (ICE.md IC11).
- **Damage.** A table gives a multiplier per weather and type. It supports increases and reductions. The start values are
  the main games' ([Bulbapedia, Weather](https://bulbapedia.bulbagarden.net/wiki/Weather)):

| Weather | Water moves | Fire moves |
|---|---|---|
| Rain | ×1.5 | ×0.5 |
| Sun | ×0.5 | ×1.5 |

  Every value is provisional. Comparative playtests pick the set: no damage change, increases only, or increases and
  reductions.
- **Independent of type effectiveness** (M11). Both multipliers apply.
- **Other weather and types.** Each type design fills its own cells. An empty cell is ×1.
- **Snow** (D86, 2027-01-02) changes no move's damage. It gives Ice Pokémon more physical defense, with the main games' × 1.5 as
  the start value (ICE.md IC11). It has its own switch, like the table.
- **For Fire:** rain halves its damage, and wetness still blocks ignition and Burn, ends Burn and weakens fires (M3).
- **Hypothesis.** Fire players still name useful actions in rain, and players can tell the damage change from the
  wetness.
- **Replaced by D79** (D58 item 20, kept): "Weather changes damage only where no property already gives that advantage
  (VISION.md §5.2: no double advantage)." "For Fire: the matching-type weather boost goes (today ×1.3 in
  `src/sim/combat.ts`). Rain applies no damage penalty to Fire."

### M11. Damage is a separate layer

- The type chart stays as it is in the code today (`src/rules/elements.ts`, `rules.damage`). Its numbers are VISION.md
  H6, an open decision.
- A direct attack's damage takes its attack's type.
- Environmental damage takes its classification from the damaging phenomenon, not from the attack that started it. A
  fire that an Electric attack lit deals Fire damage.
- Direct attacks hit enemies only. Hazards affect everyone (VISION.md §5.3, experimental).
- Every phenomenon records who contributed to it: ignition, fuel, sustaining, redirection, suppression. The scoring
  design decides credit. Attribution never changes a phenomenon's behaviour.
- Resistance to damage does not prevent a physical or environmental effect.
- *D82 (2027-01-01):* a Ground body is the exception for electricity. It takes no damage and no static, and absorbs what
  reaches it (ELECTRIC.md E8).

### M12. Electricity moves along connected conductors

*Added by D82 (2027-01-01). The details: ELECTRIC.md E3 and E4.*

- **Principle.** Electricity travels only through conductors that touch, weakens on the way and ends.
- **Applies to.** Water by WATER.md W6, and every material tagged as a conductor.
- **Rules:**
  - Conducting electricity is a property of a material. It is separate from conducting heat (M2), and both use the same
    connection data.
  - A pulse moves along the path at a visible speed, up to a maximum reach. It acts once on everyone who touches the path.
  - It leaves no charge behind. A lasting danger needs a lasting source.
  - A Pokémon receives electricity. It never passes it on.
  - Receivers store delivered energy and run on it (ELECTRIC.md E9).
- **Purpose.** Prepared ground, shared danger and powered objects, without a type-pair rule.
- **Levers.** Loss per metre by material, speed, reach.

## Light

*D82 (2027-01-01):* light is a value that any move, fire, machine or body can have. Powerful electric attacks have one, as
fire does. It is part of the picture first. The rest of this section holds for its effect on play.

Combustion and some sources output light. The game has one fixed time of day (D12) and no darkness. Light does nothing
until darkness exists (the TD task, or caves). It gets its own round then. It never reveals through solid barriers and
never removes invisibility.

## Data-driven (D58 item 18)

The owner (2026-12-20): "please ensure the architecture is module data dtiven so i can tweak everything until it feels
right".

- Every band edge, meter capacity, fill and drain rate, material property, see-through depth, lift strength, column size
  and cap is data in `src/rules/`.
- Each condition, each material and each substance is a data record, not code.
- Each value is reachable from the live testing-values panel (TW2) for tuning in play.

## What this replaces in the code (when I4 builds it)

- The Heat column of the coat pair table, and Overload (`src/rules/reactions.ts`, `src/sim/coats.ts`).
- `rules.reactions.soakedFire`.
- The random burn chance (`defaultAilmentChance` and the burn roll in `src/sim/combat.ts`).
- The one weather boost for every matching type (`rules.damage.weatherBoost` in `src/sim/combat.ts`, and the unused
  `weatherNerf`). The table of M10 replaces it (D79).
- Burn's fixed timer (`rules.damage.statusTime.burn`).

The Water design (D79) replaces the Wet coat, the Push that the Water type gives, and the two timers of wet ground (WATER.md
W2, W3). The Electric design (D82) replaces the Charge coat, Conduct and the charge that floods wet ground (ELECTRIC.md
section 7). The Ice design (D86) replaces the Cold coat, Freeze and Shatter, the chill and the timers of ice (ICE.md section 7).

## Contracts for later type designs

| Contract | Owner of the detail |
|---|---|
| Cold is negative heat on M1's axis. Burn is removed at the Cold band. | Ice design: done (D86; ICE.md IC2, IC3) |
| Water: amounts, flow, immersion, connected water, and what each later design fills in (WATER.md section 3). | Water design: done (D79) |
| A connected path through water or another conductor (WATER.md W6): reach, limits, weakening, damage, duration, counterplay. | Electric design: done (D82; M12, ELECTRIC.md E3, E4) |
| Ice made from water keeps its amount; solid ice forms only in free space (WATER.md W7). | Ice design: done (D86; ICE.md IC6 to IC8) |
| Water speeds growth up to a limit; no team needs it (WATER.md W8). | Grass design |
| Substances that water can wash off, dissolve, dilute and carry (WATER.md W9). | Poison design |
| Freeze, Conduct, Overload are not pair reactions. Any of them returns only as a property rule. | Ice: done (D86); Freeze is a status effect with its own meter, and Shatter does not return. Electric: done (D82); neither Conduct nor Overload returns |
| An Electric effect with heat output heats by M2 and can ignite by M4. | Electric design: done (D82). Only powerful moves carry heat (ELECTRIC.md E10) |
| Ice and frozen water do not conduct, so freezing cuts a path (ELECTRIC.md E3). | Ice design: done (D86; ICE.md IC8) |
| Plants in the cold, and frozen ground, react by their own data (ICE.md section 2). | Grass and Ground designs |
| Soil and earth cut a path. A Ground body absorbs electricity (ELECTRIC.md E8). | Ground design |
| Metal conducts. A Steel Pokémon does not by its type. Magnetism is not designed (ELECTRIC.md section 5). | Steel design |
| What a body gets when its own element fills it (parked, ELECTRIC.md E7). | After the last type design |
| Growth restores fuel (M4). | Grass design |
| Airflow bends columns and clouds (M2, M6, M7). | Flying and wind designs |
| Conditions follow M8. | Status design (row SC) |
| Weather follows M10: its properties, and its cells of the damage table. | Each type design |
