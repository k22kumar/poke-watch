# Water: one material, wherever it is

Status: **hypothesis** (D79, 2027-01-01, `/design`; nothing in this file is built, and no rule here is claimed balanced
or fun). The owner confirmed the design on 2027-01-01, and then who can swim (section 4). The
shared rules M1–M11 are in [docs/ELEMENTS.md](../ELEMENTS.md). This file applies them to Water and adds the rules only
Water needs. The model for this file is [FIRE.md](FIRE.md).

**Input.** The owner's Water foundation specification (dated 2026-12-15, pasted 2027-01-01; the paste itself is not in
the repository) was the baseline. This design keeps it except where section 8 names a change.

**Core principle.** Water is one material with an amount, a temperature and a place. Every rule asks how much water is
here, how deep it is, how warm it is and whether it is connected. No rule asks who made the water, or whether it is
called a puddle or a pond.

**Numbers.** Every number is data in `src/rules/` and on the testing panel (D58 item 18, docs/DATA.md). The owner
(2027-01-01): "all of this in genreal anything related to status / elements configurabale data drive so i can tweak the
json files". The tables are typed TypeScript that holds only JSON values. A tuning profile (DA3a) is the JSON file the
owner edits, imports and shares.

## 1. Identity and intrinsic properties

Water typing gives a Pokémon:

1. **The canonical damage relations** (M11). Water attacks are strong against Fire, Ground and Rock, and weak against
   Water, Grass and Dragon. Water Pokémon resist Fire, Water, Ice and Steel, and are weak to Electric and Grass.
   Checked against the chart in code on 2027-01-01: every pair agrees in both directions.
2. **Swimming, as starting data only.** Each Water species of today has the swimming capability on its own row. The type
   itself does not grant it (section 4).

Nothing else follows from Water typing. A Water Pokémon has no liquid body. It does not make moisture, absorb water, heal
in water or stay wet. It dries like any other Pokémon. A species, move or ability gives such a trait explicitly (for
example Water Absorb).

## 2. Interaction matrix

Damage columns: canonical single-type relations (Gen VI onward), not shooter numbers. SE = super effective, R =
resisted, N = neutral. Classification: **G** = follows general rules; **N\*** = no type-specific treatment (explicit
capabilities and the general rules apply). **No pairing needs a unique type-pair rule.** A row describes what bodies,
materials and moves often linked with the type do. The type alone never grants it.

| Type | Water → type | Type → Water | Water's effects on it | Its effects on Water | Class | Rules |
|---|---|---|---|---|---|---|
| Normal | N | N | Wets, cools or warms, and pushes a body by its properties. | Force and objects can block or redirect flow. | N\* | W2, W4, W5 |
| Fire | SE | R | Takes heat away; blocks ignition and Burn; weakens or ends fires. | Heat warms, dries and boils water; fast drying makes mist. | G | M3, M4, M6, M9 |
| Water | R | R | Amounts, heat and carried substances add together. No healing or absorption by type. | Same. | G | W2, W3, W4 |
| Electric | N | SE | Connected, deep enough water gives electricity a path. | A discharge runs through the path, within limits the Electric design sets. No charge stays in the water. | G | W6 |
| Grass | R | SE | Available water speeds growth up to a limit. It also wets, cools and pushes. No healing. | Plants can hold moisture, use it and block flow. | G | M3, M4, W8 |
| Ice | N | R | Warmer water melts ice. Water gives ice its material. | Removing heat freezes water. Ice damage alone freezes nothing. | G | M1, W7 |
| Fighting | N | N | Wets and pushes a body. No automatic interruption. | Explicit force can move water or break ice. | N\* | W2, W5 |
| Poison | N | N | Can wash off, dissolve, dilute and carry a substance, by the substance's data. Does not cure poisoning. | A substance can enter water and expose whoever touches it. | G | W9 |
| Ground | SE | N | Soil can soak up water and change, by its data (for example mud). No general weakening. | Soil absorbs water; earth walls and channels block or redirect it. | G | W3, W4 |
| Flying | N | N | Reaches a body only where the body is. A flying or hovering body above the water is not in it. Flying typing does not grant that. | Airflow moves mist. | N\* | M6, W5 |
| Psychic | N | N | Ordinary water reactions. | Explicit control of matter only. | N\* | W2–W5 where applicable |
| Bug | N | N | Ordinary water reactions, by body. No drowning rule of its own. | Silk, nests and powders, by their data. | N\* | W2–W5 where applicable |
| Rock | SE | N | Wets, cools and pushes rock. Most rock does not dissolve. | Rock holds water back or turns it. | G | W4, M1 |
| Ghost | N | N | Applies where the body can be touched. Ghost typing alone gives no intangible body. | Explicit capabilities only. | N\* | W2–W5 where applicable |
| Dragon | R | N | Resisting the damage does not stop wetting, cooling or a push. | Explicit breath or weather moves. | N\* | W2, M10 |
| Dark | N | N | Ordinary water reactions. Water cleanses nothing by type. | Explicit concealment only. | N\* | M6 |
| Steel | N | R | Wets, cools and pushes. No general rust. | Conducting, insulating or blocking, by material. Steel typing does not make a Pokémon conduct. | G | W4, W6 |
| Fairy | N | N | Ordinary water reactions. | Explicit cleansing or protection. | N\* | W2–W5 where applicable |

## 3. Atomic rules

Each rule keeps the format of ELEMENTS.md. All are proposals the owner confirmed on 2027-01-01 unless a line says
otherwise.

### W1. Water typing

- **Principle.** A type grants only what is approved for it.
- **Behaviour.** The damage relations of section 1. Swimming is a capability of the species (section 4).
- **Evidence.** Canon ([type chart](https://ph.portal-pokemon.com/game/type-chart/), cited by the baseline; the chart in
  code comes from PokéAPI).

### W2. Water moves deliver water

- **Principle.** A Water move is a water source with a payload, plus its own damage.
- **Applies to.** Any move whose data gives a water payload, whatever its type. A Water-type move without a payload
  delivers no water.
- **Behaviour.**
  - Damage, water amount, temperature and push are four separate values of a move. None is derived from another, or
    from the type.
  - The water reaches every entity in its path, teammates included, as heat does (FIRE.md F2). Damage goes to enemies
    only (M11). A push follows VISION.md §5.3.
  - A move needs no water nearby. The amount it supplies is a set number.
  - A push goes through the shared force rules. It promises no knockback, stagger or interruption.
- **Replaces.** The Push that `derivePush` (`src/rules/capabilities.ts`) gives to every Water move because of its type.
  A move's push becomes its own value. The first values reproduce today's pushes, so the move to data changes no play.

### W3. One amount, several holders

- **Principle.** Water is never lost without a reason, and never appears twice.
- **Holders.**

| Holder | What it stores |
|---|---|
| Ground cell | The water on 1 m of ground: a film, a puddle or a filled hollow. Its depth is its amount over its area. |
| Body of water | A pond, a river reach or a basin: one volume, one surface level, one bed. |
| Moisture (M3) | The water in or on a Pokémon or a material. |
| Shot (M9) | The payload in flight. |
| Ice, mist | Water in another state (M5, M6, W7). |

- **Transfer.** Water moves between holders by delivery, contact, flow, soaking in, drying, freezing and melting. The
  amount that leaves one holder arrives in another, or goes to a named sink (the soil, the air, a drain, the map's
  edge).
- **No timers.** Water has no expiry time. It goes by soaking in, drying and draining, at rates that are data.
- **No transfer between damp bodies.** Touching a wet Pokémon does not wet you. Touching free water does.
- **Carried quantities.** An amount carries its heat with it. It can later carry a substance (W9).
- **Consequence.** Melted ice gives back the water that froze, and it dries by the same rule as other water. This
  replaces today's two timers for wet ground (F365).

### W4. Flow

- **Principle.** Water runs to lower ground, fills hollows, spills over and is stopped by what is in the way.
- **Behaviour.**
  - Ground that is full for its material holds the rest as free water.
  - Free water moves to a neighbour whose water surface is lower. Walls, earth and other solids block it. An opening
    lets it pass.
  - Floors above each other are separate ground. Water falls from an edge to the ground below it.
  - Water that reaches a body of water joins it.
- **Bodies of water, in the first implementation.** Their level stays fixed. Inflow and outflow are counted in the
  body's record, and the level does not use that count yet.
- **Bodies of water, in the long term.** The volume sets the level through the shape of the bed. Bodies marked as
  suitable can fill, drain and overflow. A marked body has a lowest and a highest level, and the map's checks cover
  both (WORLDGEN3D Q9.9).
- **Limits.** Water never changes solid ground, collision or the navigation mesh. Navigation reads depth as a cost
  (WORLDGEN3D Q21.6). No pressure is simulated, and a map cannot flood without bounds.
- **Evidence.** Real-world: infiltration, accumulation and runoff (the baseline's source S7, not re-read).
- **Levers.** What each material holds, soak, dry and drain rates, flow speed, spill depth, the bounds of each body.

### W5. Immersion

- **Principle.** Water hinders a body by how much of it is under water and by how it moves. Being wet never does.
- **State.** Immersion is the water's depth at the body over the body's height.
- **Behaviour.**
  - Wet ground and shallow water do not slow anyone.
  - The movement penalty starts when immersion reaches the legs and grows smoothly to a set bound.
  - The body's shape, size and capabilities (wading, swimming, floating, hovering) set how the penalty applies. They are
    reusable rows, never a species name in code.
  - Out of its depth, a body without `dive` floats at the surface (WORLDGEN3D Q9).
  - A body that is not in the water is not affected.
  - The penalty belongs to the place, not to the Pokémon. It is not the Slow status effect, it takes none of the three
    places (docs/STATUS.md R19), and it ends when the body leaves the water.
  - **Deep water costs health** for a body that does not survive there. Full rate knocks out in 8 s. The 8 s is a
    provisional balance value (owner, 2027-01-01). The loss scales with depth (WORLDGEN3D Q9.1). There is no breath
    meter.
  - Who survives deep water, and who is slowed in it: the table of section 4.
  - *D86 (2027-01-02): deep water does not hurt a Pokémon that is frozen, while its ice holds. The ice block floats. The loss
    starts when the ice ends (ICE.md IC6).*
- **Credit.** A push into deep water records who pushed (M11). The scoring design decides what it is worth.
- **Levers.** The immersion where the penalty starts, its curve and bound, the float threshold, the health loss curve,
  each capability's factors.

### W6. Connected water

- **Principle.** Electricity needs a path. Water is a path where there is enough of it, without a gap.
- **What Water supplies.** For any two points: whether water or another conductor connects them, and how good the path
  is. The answer comes from the material, the depth, the contact and insulation. It does not come from the words
  "puddle", "stream" or "pond".
- **Behaviour.**
  - Damp ground and a thin film give no useful path.
  - Enough continuous water conducts.
  - Two wet Pokémon with a gap between them are not connected. Mist is not a path.
  - A pulse that ends leaves no charge in the water. A lasting danger needs a lasting source.
  - Water that conducts looks clearly different from ground that is only wet.
  - Other conductors and insulators use the same query.
- *D82 (2027-01-01): the Electric design fills this in: [ELECTRIC.md](ELECTRIC.md) E3 and E4.*
- **Left to the Electric design.** Reach, the limit per pulse, weakening with distance, damage, duration, effects and
  counterplay. The owner (2027-01-01): "Do not automatically electrify an entire connected body of water without
  limits."
- **Replaces.** The jump through the air between Soaked creatures (`conduct` in `src/sim/coats.ts`).

### W7. Ice from water

- **Principle.** Freezing and melting move water between two holders.
- **Behaviour.**
  - Freezing needs water and enough heat removed. It freezes only the amount that the removed heat allows.
  - New solid ice appears only in free space. Where a body stands, the water stays liquid, and its condition is checked
    again later. No ice is owed to that place.
  - Forming ice does not push, crush or hurt by itself. Freezing the water on a Pokémon does not freeze the Pokémon.
- **Left to the Ice design.** Freeze, slipperiness, and how ice that carries a body is built and ends. WORLDGEN3D Q21.6
  and Q21.7 stay in force.
- *D86 (2027-01-02): the Ice design fills this in: [ICE.md](ICE.md) IC4 to IC9. Ice has no expiry time: it melts or breaks. Q21.7
  carries the change. Freezing the water on a Pokémon still does not freeze the Pokémon: only a full Frost meter does.*

### W8. Water and growth

- **Principle.** Plants grow by shared growth rules, and water is one of their conditions.
- **Behaviour.**
  - Vegetation that can regrow does so by itself on ordinary playable ground. No team needs a Water Pokémon for it.
  - Available water speeds regrowth up to a set limit.
  - There is no special rule for a Water move on burnt grass. Rain, a puddle and a move count alike.
  - Seeds, organisms and other living things can use available moisture when their own conditions hold. Water alone
    promises no growth and no healing.
- **Left to the Grass design.** Growth rates, water needs and other conditions.

### W9. Carried substances

- **Principle.** Water can move a substance. It does not make it vanish.
- **Behaviour, in the long term.** Washing off, dissolving, diluting, carrying and depositing are separate reactions. Each
  substance's data says which apply. The substance travels with the flow of W4, by the same calculation.
- **Now.** Nothing is built. The holders of W3 must be able to gain a carried substance without being replaced. No
  chemistry is simulated.
- **Left to the Poison design** and to each later design that brings a substance.

### W10. What a player must see

- **On the ground.** Wet ground, water that conducts and deep water look different from each other.
- **On a Pokémon.** The body shows that it is wet (for example drips and shine). A small indicator shows how wet it is,
  or which threshold it has passed. It is not a countdown: the drying rate changes with the surroundings.
- **Not a status.** Wetness takes no status place. The indicator belongs to one visual language for conditions of the
  body and the material (heat and moisture first), not to a separate sign for each.
- **On a fire.** Weakening, going out, boiling off and remaining moisture each have a cue.
- **Left to prototypes.** The look, the place and when it shows. The owner picks them from mockups.

### Applications of the shared rules

| Water behaviour | Rule |
|---|---|
| Cooling, warming, drying, mist, blocking ignition, ending Burn | M3 |
| Weakening and ending fires | M3, M4 |
| Water shots against flame shots | M9 |
| Rain and sun, wetness and damage | M10 |
| Damage from a phenomenon, and who caused it | M11 |

## 4. Who can swim

**Decided by the owner on 2027-01-01: candidate B below ("b").** The body decides, and a move can lend the capability.

- **The capability.** Swimming is data on each species (`traversalOf`, `src/rules/profiles.ts`). The 24 Water types of
  today hold it at the start. Any other species can be given it, and a Water type can lose it. The simulation reads the
  capability, never the type.
- **Lending by a move.** It lasts while the move is in the Pokémon's current move set. The move need not be used, and its
  cooldown does not matter. Each row of the table is data:

| The Pokémon | Slow by immersion | Health loss in deep water |
|---|---|---|
| Swims by its body, or has Surf or Dive | none | none |
| Has only Waterfall or Whirlpool | yes | none |
| None of these | yes | yes |
| Is not in the water (flies or hovers above it) | none | none |

- **Not included.** Having Dive does not let a Pokémon go under water. That is the `dive` capability, after X1c.

The rest of this section is the check that came before the decision. The owner had asked (2027-01-01): "Check whether
tying survival to Water moves reflects an earlier explicit decision, explain the reasoning, and leave that rule pending
my confirmation."

**What the records show:**

| Date | Record | What it says |
|---|---|---|
| 2026-11-14 | Commit `046a5b5`: `rules.hazards.water`, docs/HAZARDS.md, docs/Pokemon_Environment_Interaction_Specification.md "Hazard access" | The Water type, or Surf in the move set, swims safely. The specification calls it "the current prototype plan". No owner answer is recorded for it. |
| 2026-11-16 | docs/LOCOMOTION.md "Capabilities" (the owner: a Flying type must not imply flight) | Movement capabilities never read the elemental type or a named ability. Swimming was left as the exception: a default from the Water type, and Surf. |
| 2026-11-23 | WORLDGEN3D Q9(5), accepted by the owner | "Rules map type and abilities to per-liquid capabilities." It names no move. |
| 2026-12-15 | The owner's Water specification, D4 and D20 | Water typing grants no universal swimming. Immersion depends on the body. |
| 2026-12-20 | ELEMENTS.md "Where properties come from" (D58) | Do not infer a physical property from a type. Moves and abilities can add a property. |
| 2027-01-01 | The owner's answers in this design talk | First: Surf, Waterfall or the Water type. Then: Surf or Dive to avoid slow and health loss; Waterfall "maybe no hp loss but slowed". |

**Finding.** No earlier explicit owner decision ties survival to a Water move. The rule came into the code as a
prototype rule. The answers of 2027-01-01 are the first explicit ones, and the owner then put the rule on hold. Chats
from before 2026-11-29 were not available for this check.

**For the move rule.** It follows the main games' travel moves (HMs), so a player can guess it. The player can see the
reason in the kit.

**Against it.** A body swims, not an attack. It can spend a move slot on a permission. Today it changes almost nothing:
Surf belongs to Lapras, Tentacool and Tentacruel, and Dive to Wailmer, Wailord and Wishiwashi, all Water types. No
Pokémon in the game has Waterfall. Whirlpool's only user that is not a Water type is Dhelmise.

**The candidates** (the owner chose B):

| | Rule | Effect today |
|---|---|---|
| A | The body decides: swimming is a capability of each species. The 24 Water types hold it at the start, and any other species can be given it. Moves do not matter. | None |
| **B** | As A, and a move can lend the capability while the Pokémon has it: Surf and Dive fully, Waterfall and Whirlpool in part (no health loss, still slowed). | None, except Dhelmise |
| C | The type or the move decides, as in the code today, with Dive added. | None |

B fits VISION.md pillar 1, D58's order of properties and the owner's answers together. The code already has both halves:
a swim row per species (`traversalOf`) and a list of lending moves (`safeMoves`). All three are data, so the choice does
not change the architecture.

## 5. The simulation approach

The owner asked for the simplest architecture that meets the needs, a correct long-term foundation, and measured costs.

**The approaches compared:**

| Approach | For | Against |
|---|---|---|
| **Hybrid: ground cells and body records** (chosen) | Thin water follows the ground. A pond is one record, so its level can change at once. Both answer one query. | Two representations must hand water over exactly. |
| Ground cells only | One representation. | A deep pond needs many updates to settle, and its level ripples. |
| Shallow-water equations | Natural waves and currents. | More state per cell, small steps for stability, and little that a player can use. |
| Particles | Splashes and falls look right. | The cost grows with the amount, and it is hard to keep equal between machines. |

**The architecture:**
- **One query.** Every system asks the same thing of the world: the depth, the surface, the temperature and the
  connection of water at a point. No system reads a cell or a pond record directly.
- **The sim decides, the picture follows.** Splashes, ripples and drips are drawn from the sim's amounts. They decide
  nothing.
- **Cost.** Only cells that hold water are updated, at a fixed slower rate, spread over ticks.
- **Determinism.** Fixed order, no randomness, and the state is part of the replay hash. This is what multiplayer needs
  later. Netcode itself stays out of scope (D6).

**Measured (2027-01-01, a throwaway script, not in the repository):** one update of a simple flow rule on the range's
16 384 ground cells, 600 updates per case, run twice.

| Case | Cells with water | p95 per update |
|---|---|---|
| 12 sources, each on one spot | about 1 900 | 0.03 ms |
| 64 sources that move every 3 s | about 11 000 | 0.24 ms |
| Rain on every cell | 16 384 | 0.24 ms |

For comparison, the whole sim tick at 50 Pokémon has p95 0.197 ms (gate `perf-sim-mesh-50`). Ten updates a second,
spread over six ticks, would add about 0.04 ms a tick in the worst case. That figure is a calculation, not a
measurement.

**Not measured:** walls between cells, floors above each other (the range has none), Pokémon reading the water, the
drawing, and a match map.

**Known facts for the build:**
- A change of level needs no rebuild of the map. A liquid is a query-only box with its own level, apart from the solid
  colliders (`src/physics/world.ts`). The 16–23 ms of F57 is the cost of rebuilding the whole map.
- The model already has ground cells per space, with a floor height (`SurfaceCells`, `src/world/model.ts`). The sim does
  not read them yet: it uses one flat grid (`src/sim/cells.ts`).
- Floors made by shape objects have no ground cells yet (SH3). Water cannot run over them until they do.

**Budget.** Water, rain on every cell included, stays inside the `perf-sim-mesh-50` gate. The build brief adds a worst
case with rain and every Pokémon spraying, and sets its number before the work starts.

## 6. Order of work

1. **WD**, the first playable part: depth, immersion, movement and pushes in the range's pond
   ([docs/tasks/WD.md](../tasks/WD.md)). It waits for the sparring partner.
2. The Electric design, which fills in W6. *Done on paper, 2027-01-01 (D82).*
3. Surface water: cells, flow, puddles. Then water against fire, when burning exists (I4).
4. Later: ponds that fill and drain, ice, growth, substances, each after its own design.

Step 3 starts only after the owner has played step 1 and judged readability, counterplay and fairness.

## 7. Emergent gameplay

Each scenario comes from the rules above. None is a scripted interaction.

- **The prepared path.** Squirtle sprays a low spot until it conducts. Pikachu waits. The opponents see the water and go
  around, drain it or jump (W4, W6).
- **The ring-out.** A push carries a non-swimmer into deep water. It floats, slow and losing health, and heads for the
  bank. A teammate covers the bank or pushes it back in (W5).
- **The rescue.** A Burned Charizard runs through the pond. Its Burn ends, and it is wet and slow for a moment (M3,
  W5).
- **The wrong helper.** Your ally's water reaches the enemy you just Burned, and the Burn ends (M3, W2).
- **The two-step fire.** A small splash only weakens a large fire and makes steam. A second player finishes it, or uses
  the steam to leave (M3, M6).
- **The regrown cover.** Fire clears the tall grass. The defenders water it and have cover back sooner (W8).
- **The rain plan.** Rain is coming. The Water team prepares hollows, and the Fire team looks for a roof (M10, W4).

## 8. Exceptions, changes, risks and tests

**Changes to the baseline specification:**

| Specification | Here |
|---|---|
| D4, D20: no swimming by type, no universal penalty | Immersion hinders every body that is not adapted to it (W5). The species' body decides who is adapted, and a move can lend it (section 4). |
| R7: no drowning system | Deep water costs health (W5). There is still no breath meter and no oxygen. |
| 3.1: water does not automatically cleanse Burn | Becoming wet ends Burn (M3 rule 7). Owner, 2027-01-01: "wet should also put out the burn condition not sure if that helps". It is a switch, and play decides. |
| Weather damage left to the damage system | Rain and sun change the damage of Water and Fire moves (M10). |
| R9–R11: substances in the foundation | Supported by the architecture, built later (W9). |
| D10: basins change depth | Supported by the architecture. Fixed levels first (W4). |

**Changes to shared rules and earlier records:** ELEMENTS.md M3 and M10, VISION.md §5.2, FIRE.md, docs/STATUS.md S10,
WORLDGEN3D Q9. Each carries a dated note.

**Departures from canon:** water reaches teammates, and wetness ends Burn. In the main games Sparkling Aria heals burns (from memory,
not verified).

**Risks:**
- **Fire in rain.** Half damage, no new Burn, running Burns end, and fires go out. Levers: the weather multipliers,
  moisture capacity, rain's rate, and the Burn switch.
- **Water shuts Fire out.** One splash ends a Burn that took long to build. Lever: how much water makes a Pokémon wet.
- **A team undoes its own Burn.** Lever: the same, and the switch.
- **Preparation becomes a chore.** Levers: soak and dry rates, amounts.
- **Small Pokémon suffer more in water.** That is intended. Levers: the bound of the penalty, the map's depths.
- **Deep water is an instant loss.** Levers: the health loss curve, exits, the bank height.

**Playtest hypotheses and pass marks:**

| Question | Passes when |
|---|---|
| Typing against material | Players explain an outcome by the water's depth, warmth or path, not by the type. |
| Weather (compare three sets: no damage change, boosts only, boosts and reductions) | Fire players still name useful actions in rain, and rain and sun both change plans. The owner picks the set. |
| Burn and water | Ending Burn with water feels like a good answer, and Burn still matters in fights near water. |
| Conducting water | Players point at the ground that will carry electricity before it does. |
| Immersion | Players predict who can wade where. Nobody calls the slow arbitrary. |
| Pushes into water | A pushed player has a way out, and the one who pushed feels rewarded. |
| Sim cost | Section 5's budget holds. |

**Deferred to other designs:** the limits of electricity (Electric); Freeze and walkable ice (Ice); growth (Grass); mud
(Ground); substances (Poison); wind on mist (Flying); Water Absorb, Dry Skin, Torrent and similar abilities (DA4b); how
hits on Pokémon in water look (WR); diving (after X1c); friendly-damage severity and scoring.

**Evidence limits.** Two web searches on 2027-01-01 covered the travel moves
([HM](https://bulbapedia.bulbagarden.net/wiki/HM), [Dive](https://bulbapedia.bulbagarden.net/wiki/Dive)) and weather damage
([Weather](https://bulbapedia.bulbagarden.net/wiki/Weather)), from search results. The baseline's other sources (S1–S16) were cited by
the owner's specification and not re-read.

## Decision record (D79)

Asked in three rounds on 2027-01-01, then confirmed with changes. Answers as given.

| # | Question | Answer | Decided |
|---|---|---|---|
| 1 | What deep water does to a Pokémon that cannot swim | "in addition to your recommendation, if pokeon dont have surf or waterfall or if they dont have water type then they automatically get a noticable slow applied as they traverse through water" (the recommendation: "It hurts, slowly") | W5. Who is exempt: answer 14. |
| 2 | Where water goes after a move | "Use Option 1 for the initial implementation, with an architecture that supports Option 2." In full below. | W3, W4, section 5. |
| 3 | Which water carries electricity | "Use a unified, bounded, connectivity-based electrical conduction system." In full below. | W6. |
| 4 | Whether water carries substances now | "Establish substance transport, washing, dissolution, dilution and deposition as supported long-term material interactions." In full below. | W9. |
| 5 | Who moves freely in water | "my rule and also I forgot the move dive as well, not sure if there are other water traversal hm moves (is whilrpool one?? not sure). also I think deep water to not apply slow or hp drain and your not water type then you must have atleast surf or dive since those are clearly water travesal but waterfall is more like goin up so maybe if it has somehting like waterfall and not water type maybe no hp loss but slowed?" | Refined by answer 14 (section 4). |
| 6 | How deep before it slows | "Use Option 1. Wetness and shallow surface water must not inherently impose movement penalties." In full below. | W5. |
| 7 | Rain and Water damage | "keep the extra damage in additon to the other recomendation stuff you said like wetting everything and preparing electricity etc and it should be 50% more damage also all of this in genreal anything related to status / elements configurabale data drive so i can tweak the json files etc" | M10. |
| 8 | How much water puts out a fire | "Use Option 1, with a modification. Determine extinguishing through the shared thermal transfer system." In full below. | M3. |
| 9 | Sun and Fire | "Full main-game rule" | M10. |
| 10 | Burnt grass | "Option 1. Regenerable vegetation grows back naturally under suitable environmental conditions. Available water can accelerate its regrowth up to a defined limit." In full below. | W8. |
| 11 | How wetness shows | "Modified Option 1. Communicate wetness through both character visual effects and a compact gameplay indicator." In full below. | W10. |
| 12 | What to play first | "Option 1. Follow the established development order and complete the sparring partner first." In full below. | WD. |
| 13 | The confirmation | In full below. | The design, without section 4; VISION.md §5.2; M10; M3 rule 7. |
| 14 | Who can swim: A the body, B the body and a move can lend it, C the type or a move only | "b" | Section 4. |

**Answer 2 in full:** "In general Prioritize emergent gameplay, player agency, competitive fairness, readability,
counterplay and environmental manipulation over physical realism. Establish the correct long-term architectural
foundation now. Implement and validate capabilities incrementally. Do not introduce temporary architectural restrictions
that unnecessarily constrain future gameplay. Treat performance, responsiveness, scalability and multiplayer consistency
as fundamental requirements. Separate authoritative gameplay state from visual effects. Establish measurable performance
budgets and validate candidate implementations against representative and worst-case multiplayer workloads. Select the
simplest architecture that satisfies the justified gameplay and technical requirements. Use Option 1 for the initial
implementation, with an architecture that supports Option 2. Establish a unified water gameplay model. Do not treat
player-generated water and permanent bodies of water as fundamentally unrelated systems. Support accumulation, volume,
depth, downhill flow, pooling, obstruction, redirection, overflow, drainage, dissipation and elemental interactions
through consistent rules. The long-term system must support dynamic water levels, including filling and draining suitable
bodies of water. Keep existing pond levels fixed during the initial implementation if appropriate. Evaluate suitable
simulation approaches, including hybrid solutions. Different water representations may use different computational
methods if they interoperate through consistent gameplay rules. Account for relevant map geometry, including slopes,
depressions, barriers and vertically overlapping terrain. Avoid expensive terrain, collision or navigation rebuilds for
routine water-level changes. Establish how water transfers between dynamic surface water and fixed-level bodies of water
during the initial implementation."

**Answer 3 in full:** "Use a unified, bounded, connectivity-based electrical conduction system. Determine whether water
can propagate electricity from its material properties, continuity, quantity and other relevant conditions. Do not base
conductivity on arbitrary classifications such as puddle, stream or pond. Damp ground must not provide meaningful
electrical propagation across terrain. Sufficiently accumulated, continuous water can conduct electricity when it
provides a valid conductive path. Players must be able to distinguish conductive surfaces from nonconductive wet
surfaces. Do not automatically electrify an entire connected body of water without limits. Establish propagation limits,
attenuation, damage, duration and associated counterplay during the Electric foundation design. Support future
interactions with other conductive and insulating materials through reusable rules. Avoid unnecessary water-specific or
Pokémon-specific exceptions."

**Answer 4 in full:** "Establish substance transport, washing, dissolution, dilution and deposition as supported
long-term material interactions. Design the Water foundation to accommodate these interactions without requiring
substantial architectural replacement. Implement specific substance behaviours incrementally when the relevant substance
systems are defined. Reuse water movement calculations where appropriate. Do not automatically destroy substances on
contact with water. Do not assume that all substances dissolve in water or behave identically. Do not implement a
comprehensive substance transport or chemical simulation before its gameplay requirements are established."

**Answer 6 in full:** "Use Option 1. Wetness and shallow surface water must not inherently impose movement penalties.
Determine water-induced movement penalties from relative immersion depth and the Pokémon's locomotion capabilities.
Increase the penalty progressively as immersion interferes with its current locomotion mode. Account for differences in
body size, morphology, wading, swimming, floating and hovering capabilities through reusable rules. Use a smooth,
bounded movement-speed modifier. Integrate transitions into swimming or floating with the established locomotion rules.
Prioritize intuitive interactions, competitive fairness, readability and environmental gameplay over physical realism.
Determine immersion thresholds, movement penalties and transition conditions through gameplay testing."

**Answer 8 in full:** "Use Option 1, with a modification. Determine extinguishing through the shared thermal transfer
system. Account for water quantity, temperature, fire intensity, affected material and affected area. Water removes heat
and may evaporate during the interaction. Extinguish the fire when its combustion conditions are no longer satisfied. Do
not require residual liquid water for extinguishing. Insufficient water may reduce fire intensity without extinguishing
it. Sufficient water can extinguish part or all of a fire, depending on its distribution and coverage. Material moisture
must inhibit ignition. Fire must remove sufficient moisture and establish the required ignition conditions before the
affected material can ignite or reignite. Apply consistent rules regardless of whether water comes from moves, rain or
environmental sources. Provide clear visual feedback for weakening, extinguishing, evaporation and remaining moisture.
Determine interaction rates and thresholds through gameplay testing."

**Answer 10 in full:** "Option 1. Regenerable vegetation grows back naturally under suitable environmental conditions.
Available water can accelerate its regrowth up to a defined limit. Use shared vegetation growth rules rather than a
special interaction between Water moves and burnt grass. Preserve natural regrowth on ordinary playable terrain so that
teams do not require a Water Pokémon to restore environmental cover. Determine growth rates, water requirements and
environmental modifiers during the Grass foundation design."

**Answer 11 in full:** "Modified Option 1. Communicate wetness through both character visual effects and a compact gameplay
indicator. The character visual effects should make wetness recognizable without requiring players to inspect the UI. The
gameplay indicator should communicate relevant moisture levels or thresholds. Do not use a fixed countdown because
environmental conditions and subsequent interactions can change the drying rate. Wetness must remain separate from
status effects and must not occupy a status effect slot. Establish the required information now. Determine the final
visual representation, placement and visibility rules through HUD prototyping and gameplay testing. Prefer a consistent
visual language for material and environmental conditions rather than creating unrelated indicators for each condition."

**Answer 12 in full:** "Option 1. Follow the established development order and complete the sparring partner first. Then
prototype water depth, immersion, locomotion transitions and displacement into water using the training range. Implement
these behaviours through the intended long-term water and locomotion architecture rather than pond-specific logic. Test
different body sizes, locomotion capabilities, entry and exit transitions, forced displacement, movement penalties,
deep-water damage and recovery opportunities. Evaluate readability, counterplay, competitive fairness and multiplayer
consistency before proceeding to dynamic surface water and elemental interactions."

**Answer 13 in full:** "wet should also put out the burn condition not sure if that helps. Choose a modified A.
Prioritize the optimal long-term system design rather than limiting the design to the simplest initial gameplay
configuration. Keep type effectiveness, weather damage modifiers, and physical environmental interactions independent and
configurable. Allow their effects to coexist when they serve justified gameplay purposes. Revise the vision principle
to: Avoid redundant mechanical effects that do not provide meaningful gameplay value. Allow distinct effects to interact
and compound when their combined consequences support strategic depth, intuitive interactions, meaningful counterplay,
and competitive balance. Support both weather damage increases and reductions. Treat their exact values, including the
canonical Pokémon weather modifiers, as provisional balance parameters. Determine the optimal configuration through
comparative playtesting. Treat the eight-second drowning duration as a provisional balance value subject to data driven
configural design. Do not classify weather as a special exception. Apply this general design principle consistently
across all types and environmental systems. Confirm the remaining Water design except for deep-water survival
eligibility. Check whether tying survival to Water moves reflects an earlier explicit decision, explain the reasoning,
and leave that rule pending my confirmation. Treat the eight-second drowning duration as a provisional balance value.
Proceed with the confirmed documentation updates. Clearly record the swimming question as unresolved. Update the shared
weather rule to match the revised principle and chosen modifiers. Save the changes to the local main branch without
uploading anything."
