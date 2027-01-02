# Electric: energy that travels

Status: **hypothesis** (D82, 2027-01-01, `/design`; nothing in this file is built, and no rule here is claimed balanced
or fun). The owner confirmed the design on 2027-01-01 ("Yes, write it up"). The first playable part is EP1
(section 6).
The shared rules M1–M12 are in [docs/ELEMENTS.md](../ELEMENTS.md). This file applies them to Electric and adds the rules
only Electric needs. The models for this file are [FIRE.md](FIRE.md) and [WATER.md](WATER.md).

**Input.** The owner (2027-01-01): "Electricity can transmit energy through connected entities gives Electric a
mechanically distinct identity. Electricity delivers energy that can propagate through conductive entities, interact
with receivers and dissipate. I want electrictiy to be able to power things up in the environment for puzzle solving
telements challenges emergent gameplay emergent depth etc". The answers of the talk are in the decision record.

**Core principle.** Electricity is energy that moves along connected conductors. It acts on what it touches, powers what
can use it, and fades out. Every rule asks what is connected, how far the energy has come and what it reaches. No rule
asks who made the connection.

**Numbers.** Every number is data in `src/rules/` and on the testing panel (D58 item 18, docs/DATA.md). This file names
values and does not set them.

## 1. Identity and intrinsic properties

Electric typing gives a Pokémon:

1. **The canonical damage relations** (M11). Electric attacks are strong against Water and Flying, weak against Electric,
   Grass and Dragon, and do nothing to Ground. Electric Pokémon resist Electric, Flying and Steel, and are weak to
   Ground. Checked against the chart in code on 2027-01-01.
2. **No paralysis.** Static never paralyzes an Electric body (E7). *Canon* since Generation VI
   ([PokéBase](https://pokemondb.net/pokebase/351619/can-electric-types-and-ground-type-pokemon-be-paralyzed)).

Nothing else follows from Electric typing. An Electric Pokémon does not conduct, charge the water it stands in, power a
machine by touch, draw in electricity, attract metal or give light. A species, move or ability gives such a trait
explicitly (for example Lightning Rod, section 5).

Ground typing gets one protection in this design: E8.

## 2. Interaction matrix

Damage columns: canonical single-type relations (Gen VI onward), not shooter numbers. SE = super effective, R =
resisted, N = neutral, 0 = none. Classification: **G** = follows general rules; **T** = a protection that the type
grants; **N\*** = no type-specific treatment (explicit capabilities and the general rules apply). A row describes what
bodies, materials and moves often linked with the type do. The type alone never grants it, except in the **T** rows.

| Type | Electric → type | Type → Electric | Electricity's effects on it | Its effects on electricity | Class | Rules |
|---|---|---|---|---|---|---|
| Normal | N | N | Static and pulses, as for any body. | Force can move a conductor into or out of a path. | N\* | E3, E5 |
| Fire | N | N | Powerful bolts carry heat. | Heat dries water, which cuts a path. Fire does not conduct. | G | M3, E3, E10 |
| Water | SE | N | Ordinary static. The body is not a conductor. | Water makes paths; a wet body gains static faster. | G | M12, W6, E5 |
| Electric | R | R | Static without paralysis. | More energy on the same path. Pulses do not merge. | T | E4, E7 |
| Grass | R | N | Dry grass can ignite from a powerful bolt. | Plants do not conduct by type. | G | E3, E10 |
| Ice | N | N | Ordinary static. | Freezing water cuts its path. Ice does not conduct. | G | W7, E3 |
| Fighting | N | N | Paralysis stops its approach. | Force can move or break a conductor. | N\* | E3, E6 |
| Poison | N | N | Ordinary static. | A substance can conduct or insulate, by its data. | G | E3, W9 |
| Ground | 0 | SE | No damage and no static. | The body absorbs what reaches it. Earth and soil cut a path. | T | E3, E8 |
| Flying | SE | R | A body in the air does not touch the path. Flying typing does not grant that. | Airflow does not move electricity. | G | E4 |
| Psychic | N | N | Ordinary static. | Explicit control of matter only. | N\* | E3–E6 |
| Bug | N | N | Ordinary static. | Silk and webs, by their data (for example Electroweb). | G | E2, E3 |
| Rock | N | N | Ordinary static. | Rock does not conduct. It cuts a path and blocks a shot. | G | E3 |
| Ghost | N | N | Applies where the body can be touched. | Explicit capabilities only. | N\* | E3–E6 |
| Dragon | R | N | Resisting the damage does not stop static. | Explicit breath or weather moves. | N\* | E5 |
| Dark | N | N | Light matters when darkness exists. | Explicit concealment only. | N\* | E10 |
| Steel | N | R | Ordinary static. A Steel Pokémon does not conduct by type. | Metal objects conduct and carry power. | G | M12, E3, E9 |
| Fairy | N | N | Ordinary static. | Explicit protection or cleansing. | N\* | E3–E6 |

## 3. Atomic rules

Each rule keeps the format of ELEMENTS.md. The owner confirmed them on 2027-01-01, except the points marked *proposal*.

### E1. Electric typing

- **Principle.** A type grants only what is approved for it.
- **Behaviour.** Section 1.

### E2. Electric moves deliver electricity

- **Principle.** An Electric move is a source of energy with a payload, plus its own damage.
- **Applies to.** Any move whose data gives an electric payload, whatever its type. An Electric-type move without a
  payload delivers none.
- **Behaviour.**
  - Damage, static, strength along a path, reach along a path, heat and light are separate values of a move. None is
    derived from another, or from the type.
  - The attack enters a path where it touches a conductor: a shot that lands in the water, a beam that meets a rail.
  - A move can jump through the air from target to target only if its own data says so, with its own range and number of
    jumps. That is a trait of the move. It is not conduction.
- **Who it reaches.** Damage goes to enemies only (M11). Static: E5.

### E3. Conductors and paths

- **Principle.** Electricity travels only through conductors that touch.
- **Conductors.** Enough connected water (WATER.md W6) and metal. Any material can be tagged as a conductor.
- **Not conductors.** Dry ground, damp ground, a thin film of water, soil, rock, wood, plants, ice and mist.
- **Bodies.** A Pokémon receives electricity. It never passes it on to another Pokémon, to water or to an object. This is
  the rule that M2 has for heat. Reason: one hit must not stun a whole group.
- **Consequence.** A hit on a Pokémon that stands in water does not charge the water. The attack must touch the water.
- **Cutting a path.** Dry the water, freeze it, drain it, put earth or rock in it, or move the metal piece away.
- **One query.** The path comes from the query that WATER.md W6 defines. Water, metal and every later conductor answer
  the same question.

### E4. The pulse

- **Principle.** A pulse races along the path, where players can see it.
- **Behaviour.**
  - It starts where the electricity entered, and spreads along every branch at a set speed.
  - It weakens with the distance along the path, by the material. It ends at its maximum reach. It never charges a whole
    connected body of water without that limit.
  - It acts once on each Pokémon that touches the path as the front passes. Touching means: in the water, or standing on
    or against the metal.
  - A Pokémon that is in the air at that moment is not hit. A jump is the answer, and distance gives the time for it.
  - It acts on everyone: enemies, teammates and the Pokémon that fired it (VISION.md §5.3: hazards affect everyone).
  - It deals Electric damage (M11) and gives static. Both follow the strength that is left.
  - It gives less static than a direct hit. One pulse alone never fills an empty meter.
- **Afterwards.** It leaves no charge behind. A path stays dangerous only while a source keeps feeding it: a move that is
  held, a running generator, a broken cable. Such a source sends pulses at a set interval.
- **Credit.** The pulse records who sent it, and who made the path when that is known (M11).
- **Purpose.** Preparation, a shared danger, and a skill test for both sides.
- **Evidence.** Precedent: in *Tears of the Kingdom* metal and water close circuits, and water shocks
  ([Turakamik](https://gamespot.com/articles/zelda-tears-of-the-kingdom-turakamik-shrine-puzzle-guide/1100-6514353/),
  [Mogawak](https://www.destructoid.com/mogawak-shrine-location-and-solution-for-tears-of-the-kingdom-totk/)). *Divinity:
  Original Sin 2* has a middle step, Shocked, before Stunned ([wiki](https://divinityoriginalsin2.wiki.fextralife.com/Stun)).
  The visible front is a proposal.
- **Levers.** Speed, loss per metre by material, maximum reach, damage and static of a pulse, the interval of a source.

### E5. Static

- **Principle.** Static is the meter that electricity fills, on every Pokémon.
- **Behaviour.**
  - Only electricity fills it (docs/STATUS.md S2). There is no random chance.
  - It fades after a pause (S4). Leaving the fight sheds it.
  - *D86 (2027-01-02): static that can paralyze does not build while a Major status effect runs, or in the safe window after a lock
    (docs/STATUS.md section 7.2).*
  - **A wet Pokémon gains static faster** from every electric source. The damage does not change. Wet is M3's state.
  - **Teammates.** A teammate's direct attack gives no static (S9), except to an Electric Pokémon. A pulse in water or
    metal is the world, and gives static to everyone.
- **Levers.** Static per move, the factor for a wet body, the meter's capacity, the pause and the drain.

### E6. Paralysis

- **Principle.** Paralysis is a full stun that electricity causes.
- **Behaviour.**
  - It triggers when static is full, on a Pokémon that is neither Electric nor Ground.
  - The Pokémon cannot move or act. It lasts while the meter drains. Nothing extends it (S7).
  - It is a Major status effect with the atoms of Stun. It takes the Movement and Action axes, and the safe window of
    D60 follows (docs/STATUS.md R5, R15).
  - Paralysis and Stun are two meters with one effect. Moves of other types fill Stun. Electricity fills static.
- **Departure from canon.** The main games halve Speed and stop a quarter of the actions at random
  ([PokéBase](https://pokemondb.net/pokebase/351619/can-electric-types-and-ground-type-pokemon-be-paralyzed)). The owner chose the
  full stun over a short lock with a slow, and over a slow only.
- **Cures.** Rest (D62). Moves, abilities and items that cure paralysis come with their own designs.

### E7. Electric bodies

- **Behaviour.** An Electric Pokémon gains static from any electricity: an enemy, charged water, a machine, its own attack
  that comes back through a path, or a teammate's direct attack. A full meter does not paralyze it.
- **Cost.** A charge from an enemy or from a path also deals its damage. A teammate's direct attack deals none.
- **Now.** A full meter does nothing more.
- *Proposal:* static on an Electric body is not a status effect. It takes no place in the room (docs/STATUS.md R19).
  Otherwise an Electric Pokémon could hold a place on purpose and keep real status effects out.
- **Parked: what a full meter gives.** The owner (2027-01-01): "I like the idea of burst with a risk if overfilled but not
  sure how to trigger it so torn between that and idea of only when it gets filled up it gets some bonus and yes
  automatic speed bonus its just free and maybe we need something similiar for each type (can comeback later for other
  types at the very end once all types gone through). I think lets recoord this cuz i like both and maybe we circle back
  later as something we can add on top once other foundational elements and systems are solidified."

| Version | What happens at a full meter | Open |
|---|---|---|
| A. Automatic bonus | A burst of speed until the meter drains. | The player does not choose the moment. |
| B. Burst with a risk | The same burst. More electricity on top forces a discharge that hurts the Pokémon and everyone near it. | What triggers it, and how a player reads the danger. |

- **Return to it** when every type has its foundation design. Then ask for each type whether its own element gives its
  body something similar.
- **Limit to design then.** Two Electric teammates could charge each other for free.
- **Floating bodies.** Tynamo, Eelektrik and Eelektross hover (3 of the 9 Electric heroes), so a path on the ground never
  reaches them. Only direct attacks can charge them.
- **Evidence.** Canon: the ability Motor Drive raises Speed when an Electric move hits
  ([The PokéPedia](https://thepokepedia.com/pokemon-abilities/motor-drive)). Raichu becomes aggressive with too much electricity, and
  discharges it through its tail ([Pokédex entries](https://pokemondb.net/pokedex/raichu)).

### E8. Ground bodies absorb electricity

- **Principle.** Electricity that reaches a Ground Pokémon ends there.
- **Behaviour.**
  - An electric attack deals no damage to it: zero, not the small share that other immune matchups leave today
    (`rules.damage.immuneMult`).
  - It gains no static.
  - An electric shot, beam or jump that hits it ends there, a piercing one included. The body protects what is directly
    behind it.
  - A pulse ends at the part of the path that it touches. In a narrow stream that can stop the pulse. In a wide pond the
    current flows around it.
  - An area attack does nothing to it. The rest of the area stays as it is.
  - It absorbs energy only. Heat and light of the attack follow their own rules.
- **Evidence.** Canon for the damage. Absorbing for others is a proposal; the owner asked for it ("completely absorbing and
  nullifying an electric projectile/attack/source/beam").
- **Data.** A trait on the Ground row of the type table. The sim reads the trait, never the type's name.

### E9. Machines: receivers and generators

- **Principle.** A receiver turns delivered energy into a function. It does not ask who sent the energy.
- **Receiver.**
  - It collects the energy that reaches it, by a direct attack or along a path, and stores it up to a capacity.
  - It runs while it has enough, and the store runs down.
  - It can be a gate, a lift, a lamp, a fan or another object whose data names its function.
  - Both teams can power it, use it and cut its path.
- **Another way.** Each receiver also has a slower way that needs no Electric Pokémon, for example a wheel turned by
  flowing water or by a push. VISION.md anti-goal 4: no single Pokémon is required.
- **Never the only route.** No area, objective or exit depends on a machine alone. The map's checks cover both states of
  each machine.
- **Generator.** A source that turns another force into electricity: flowing water, a push, wind. It feeds a path as E4
  says. A running generator is a lasting source.
- **No puzzles to order.** A machine is an opportunity during a fight (VISION.md §5.1, anti-goal 3).
- **Levers.** Capacity, the amount needed to run, the rate it runs down, the output of each generator.

### E10. Heat and light

- **Heat.** Each electric move has a heat value. Only powerful moves have one above zero, for example Thunder. Small ones
  such as Thunder Shock have none. Delivered heat follows M1 to M4: it can bring dry fuel to its ignition band. The fire
  then deals Fire damage (M11).
- **Wet fuel** does not ignite (M3).
- **Light.** Any move, fire, machine or body can have a light value (ELEMENTS.md "Light"). Powerful bolts light up their
  surroundings for a moment; a powered lamp lights them while it runs. Light is part of the picture first. It changes
  play only when dark places exist.

### E11. What a player must see

- Water and metal that conduct look different from wet ground and from dead objects, before anyone fires.
- The front of a pulse is visible, and its direction is clear.
- A path that a source keeps feeding looks different from a quiet one.
- Static shows by the badge and gauge rules of docs/STATUS.md section 7.9.
- A machine shows how full it is and whether it runs.
- A Ground Pokémon that absorbs an attack shows it.
- A move that can ignite looks hot.
- **Left to prototypes.** The look. The owner picks it from mockups.

### Applications of the shared rules

| Electric behaviour | Rule |
|---|---|
| Conductors, paths, limits | M12, W6 |
| Igniting dry fuel | M1, M2, M4 |
| Drying or freezing a path shut | M3, W7 |
| Static and paralysis | M8, docs/STATUS.md |
| Rain and sun | M10: the Electric cells stay empty (×1). Rain helps by making puddles and wet bodies. |
| Damage of a pulse, and who caused it | M11 |

## 4. Emergent gameplay

Each scenario comes from the rules above. None is a scripted interaction.

- **The prepared stream.** Squirtle fills a low spot. Pikachu shoots its far end. The enemies see the front coming and jump,
  or they have already cut the stream with a rock (E3, E4).
- **The careless shot.** Pikachu charges the pond while its own teammate wades there (E4).
- **The bodyguard.** Diglett steps in front of Squirtle and absorbs the Thunderbolt (E8).
- **The dry run.** A wet team knows that static builds faster now. It dries at a fire before it meets Pikachu (E5, M3).
- **The stolen lift.** One team powers the lift. The other team jumps on, or cuts the cable while the enemy rides (E9).
- **The cut.** An Ice Pokémon freezes the water between the generator and the gate. The gate closes when its store is
  empty (E3, E9, W7).
- **The lit cover.** Thunder misses, lands in dry grass and burns the cover away (E10, M4).

## 5. Abilities and traits for later

None is approved. DA4b takes them as input.

- **Lightning Rod against the Ground trait.** The owner (2027-01-01): "there is an ability called lightning rod maybe need to
  double check how to buff that or differentiate what else it can do if you have it etc like maybe lightning rod takes up
  all the electricty i duno need to experiment test".
  - In the main games it draws in Electric moves, takes no damage and raises Special Attack
    ([PokémonDB](https://pokemondb.net/ability/lightning-rod)).
  - The proposed difference: Ground **blocks** what reaches the body. Lightning Rod **pulls in** electricity within a radius
    and strengthens its owner's next attack.
  - A Ground Pokémon with Lightning Rod gets both. In the main games it does too, since Generation VII
    ([Bulbapedia](https://bulbapedia.bulbagarden.net/wiki/Lightning_Rod_(Ability))).
  - Test it when abilities are built.
- **Static** (the ability) fills static on contact and replaces today's 30 % chance (F370).
- **Motor Drive, Volt Absorb, Electromorphosis** wait for the parked part of E7.
- **Magnetism** (moving metal, Magnet Rise) is a separate system and belongs to the Steel design.

## 6. The simulation approach and the order of work

- **The path.** A pulse is a front that spreads over the conductors, one query for water cells, bodies of water and metal
  pieces. Only the cells at the front are updated. Order is fixed, with no randomness, and the state is part of the
  replay hash.
- **The sim decides, the picture follows.** Sparks are drawn from the front's position.
- **Metal.** A conducting piece needs material and connection data in the world model. That is a `MODEL_VERSION` change, the
  same one as M2's conduction of heat. Run `/grilling` before it is built, and build both on one set of data.
- **Measured (2027-01-01, a throwaway script, not in the repository):** fronts that advance one cell every tick on 16 384
  ground cells that all conduct, two runs, 1 000 ticks each. The larger p95 of the two runs:

| Pulses at the same time | Reach | p95 per tick |
|---|---|---|
| 1 | 15 m | 0.005 ms |
| 12 | 15 m | 0.022 ms |
| 12 | 30 m | 0.043 ms |

  For comparison, the whole sim tick at 50 Pokémon has p95 0.197 ms (gate `perf-sim-mesh-50`). **Not measured:** which
  Pokémon touch the front, water and metal together, machines, the drawing.

**Order of work:**
1. WD (depth in the range's pond). Electricity needs a pond that answers W6.
2. **EP1**, the first playable part: the charged pond ([docs/tasks/EP1.md](../tasks/EP1.md)). The pulse, the jump, static and a
   stand-in for paralysis.
3. **EP2**, directly after EP1 is kept: a metal strip and one lift. It brings the connection data for metal.
4. Paralysis, with the status system (ST).
5. Heat and ignition, with fire (I4).
6. Machines on maps, with the map designs. Light as a rule, when dark places exist.
7. The parked part of E7, after the last type design.

**A gap to settle in play:** a Pokémon that floats in deep water cannot jump, so it has no answer to a pulse except to stay out. EP1 carries a variant
for it.

## 7. Exceptions, changes, risks and tests

**Changes to shared rules and earlier records:** ELEMENTS.md gets M12 and a wider "Light". docs/STATUS.md gets Paralysis and the
Electric exception to S9. WATER.md W6 points here.

**What this replaces in the code** (when it is built):
- Conduct and Overload, the Charge coat (`src/rules/reactions.ts`, `src/sim/coats.ts`, `rules.reactions.conduct`, `overload`).
- The flood over 30 wet cells, the pulse's own stun, and the discharge that an Electric Pokémon gives off at random while it
  stands on wet ground (`src/sim/cells.ts`).
- The random stun chance of Electric moves (`ailment: 'stun'` in `src/rules/elements.ts`).
- The player's paralysis, half speed on a timer (`paraT`). The player and the enemies get the same rule.

**Departures from canon:** paralysis is a full stun; a Ground body protects others; your own pulse can hurt you.

**Risks:**
- **Stun chains in water.** Many pulses in a row could hold a group. Levers: static per pulse, the fade, the safe window.
- **Water and Electric together are too strong,** more so in rain. Levers: the wet factor, the reach.
- **Teammates paralyze each other.** That is an accepted cost of "everyone". Levers: static per pulse. Count it.
- **Zero damage against Ground.** A kit with only Electric attacks cannot hurt a Ground Pokémon at all (F376).
- **One Ground Pokémon shuts Electric out.** Levers: kits, and the size of the protected area, which is the body only.
- **Machines become chores or decide a match.** Levers: the other way, the store, where maps place them.

**Playtest hypotheses and pass marks:**

| Question | Passes when |
|---|---|
| Travelling energy | Players use a path on purpose, and say before they fire who it will reach. |
| The jump | Players who see the front from a distance avoid it more often than players close to its start. |
| Fairness | A player who is paralyzed can say what filled the meter. |
| Own pulses | Players call being hit by their own side's pulse their mistake, not the game's. |
| Wet targets | Players wet a target on purpose before an Electric attack. Dry targets still get paralyzed. |
| Ground | Ground Pokémon step in front of teammates on purpose. Electric Pokémon still have something useful to do. |
| Machines | Both teams use the same machine in one match. Nobody calls it a chore. |
| Sim cost | `perf-sim-mesh-50` holds with pulses running. |

**Deferred to other designs:** walkable ice and Freeze (Ice); soil and mud (Ground); magnetism (Steel); thunderstorms (weather);
darkness (TD, caves); machines on real maps (map designs); scoring and friendly-damage severity.

**Evidence limits.** Web searches on 2027-01-01 gave the sources above as search results. Bulbapedia refused to be read
directly. Ice as a poor conductor is from memory, not verified.

## Decision record (D82)

Asked in three rounds on 2027-01-01. Answers as given; a plain label means that the owner picked that option.

| # | Question | Answer | Decided |
|---|---|---|---|
| 1 | What a full meter does for an Electric Pokémon | In full in E7. | Parked; both versions kept (E7). |
| 2 | Which electricity may charge an Electric Pokémon | "Any electricity" | E7, the exception in E5. |
| 3 | What paralysis does to the others | "Full stun" (the recommendation was a short lock, then a slow) | E6. |
| 4 | What powers a machine | "Electricity, plus another way" | E9. |
| 5 | Who is hurt in charged water | "Everyone in it, you too" | E4. |
| 6 | How a pulse moves | "It races along, visibly" | E4. |
| 7 | What protects Ground Pokémon | "I like second option so no static as well as it completely absorbing and nullifying an electric projectile/attack/source/beam that is coming towards like it can block it. there is an ability called lightning rod maybe need to double check how to buff that or differentiate what else it can do if you have it etc like maybe lightning rod takes up all the electricty i duno need to experiment test" | E8, section 5. |
| 8 | Whether electric attacks ignite dry grass | "Only the powerful ones" | E10. |
| 9 | Damage against Ground | "Zero damage" | E8. |
| 10 | Whether a wet Pokémon gains static faster | "Yes, faster static, same damage" | E5. |
| 11 | The first test on the range | "could you explain so i can make informed decision for this question? why need small test instead of just building everything whats the risk?" Then, after the explanation and the proposal to build the charged pond first: "yes I approve" | EP1, then EP2 (section 6). |
| 12 | The confirmation of the 14-point summary | "Yes, write it up" | This design. |
