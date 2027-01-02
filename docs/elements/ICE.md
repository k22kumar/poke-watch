# Ice: cold that slows, freezes and builds

Status: **hypothesis** (D86, 2027-01-02, `/design`; nothing in this file is built, and no rule here is claimed balanced
or fun). The owner confirmed the design on 2027-01-02. The first playable part is chosen (section 6). It is not queued.
The shared rules M1–M12 are in [docs/ELEMENTS.md](../ELEMENTS.md). This file applies them to Ice and adds the rules only
Ice needs. The models for this file are [FIRE.md](FIRE.md), [WATER.md](WATER.md) and [ELECTRIC.md](ELECTRIC.md).

**Input.** The owner's Ice foundation specification (dated 2026-12-20; the paste itself is not in the repository) was the
baseline, and every part of it was open to challenge. This design keeps it except where section 7 names a change. The
answers of the talk are in the decision record.

**Core principle.** Cold is heat taken away, and ice is water in its solid state. Every rule asks how cold a body is, how
much ice is here and what it can bear. No rule asks who made the ice.

**Method.** The owner (2027-01-01): "In general game design should lean toward buildup framework with independently
authored contributions, rather than a growing collection of universal restrictions based on “light,” “strong,” or
elemental labels." An attack's damage, its cold, its Frost, the ice it leaves and its push are separate values. None is
derived from another.

**Numbers.** Every number and every name is data in `src/rules/` and on the testing panel (D58 item 18, docs/DATA.md).
This file names values and does not set them. Section 6 lists the tables.

**Rule names.** The rules are IC1 to IC12. "I4" is a task, so this file does not use I1, I2 and so on.

## 1. Identity and intrinsic properties

Ice typing gives a Pokémon:

1. **The canonical damage relations** (M11). Ice attacks are strong against Grass, Ground, Flying and Dragon, and weak
   against Fire, Water, Ice and Steel. Ice Pokémon resist Ice, and are weak to Fire, Fighting, Rock and Steel. Checked
   against the chart in code on 2027-01-01: every pair agrees in both directions.
2. **No harmful reaction to cold.** Cold never slows an Ice Pokémon, and Frost never freezes it (IC1). *Canon* for Freeze
   since Generation III ([Bulbapedia, Ice](https://bulbapedia.bulbagarden.net/wiki/Ice_(type))). The protection against
   the slow is a proposal.

Nothing else follows from Ice typing. An Ice Pokémon does not give off cold, make ice, control ice, heal in snow or grip
ice because of its type. It still gets cold, and heat still warms it. A species, move or ability gives such a trait
explicitly.

| Term | Meaning |
|---|---|
| Cold | Heat taken away (M1). It is not damage. |
| Chill | How cold a body is, and the slower walk that follows from it. Not a meter and not a status effect. |
| Frost | The meter that leads to Freeze. |
| Freeze | The status effect: the Pokémon is locked inside ice. |
| The ice around a Pokémon | The ice that Freeze makes. It takes a share of each hit. |
| Surface ice | A thin layer on the ground, or a sheet on water. |
| Solid ice | A block, a pillar or a wall. |

## 2. Interaction matrix

Damage columns: canonical single-type relations (Gen VI onward), not shooter numbers. SE = super effective, R =
resisted, N = neutral. Classification: **G** = follows general rules; **T** = a protection that the type grants; **N\*** =
no type-specific treatment (explicit capabilities and the general rules apply). A row describes what bodies, materials
and moves often linked with the type do. The type alone never grants it, except in the **T** row. **No pair of types
needs a rule of its own.**

| Type | Ice → type | Type → Ice | Cold and ice: effects on it | Its effects on cold and ice | Class | Rules |
|---|---|---|---|---|---|---|
| Normal | N | N | Chill and Frost, as for any body. | Hits and pushes break ice. | N\* | IC3–IC8 |
| Fire | R | SE | Cold moves it down the axis, weakens fires, and ends Burn at the Cold band. | Heat warms, removes Frost and melts ice. | G | M1, M4, M5, IC4 |
| Water | R | N | Cold freezes water, up to the heat taken away. | Wetness makes Frost build faster. Water gives ice its material. Warmer water melts it. | G | M3, W7, IC4, IC8 |
| Electric | N | N | Ordinary Chill and Frost. Freezing water cuts a path. | Ice does not conduct. Powerful bolts carry heat, which melts ice. | G | M12, E3, E10 |
| Grass | SE | N | Plants in the cold react by their own data. No general withering. | Plants can hold up, block or cover ice. | G | M1, IC8 |
| Ice | R | R | No slow and no Freeze. It still gets cold. | More cold and more ice, by the same rules. No healing and no bonus for meeting ice. | T | IC1 |
| Fighting | N | SE | Chill slows its approach. Dashes stay as they are. | Heavy hits break ice, by the value of the move. | G | IC3, IC6, IC8 |
| Poison | N | N | Freezing holds a substance in place. It does not clean it. | Substances act on ice by their own data. | G | W7, W9 |
| Ground | SE | N | Surface ice covers ground. Earth does not crack from cold. | Earth holds ice up, and blocks or cuts it. | G | IC7, IC8 |
| Flying | SE | N | A body that does not touch the ice does not slide. Flying typing does not grant that. | Wind moves snow in the air. | G | M6, IC9, IC10 |
| Psychic | N | N | Ordinary Chill and Frost. | Explicit control of matter can move or break ice. | N\* | IC3–IC8 |
| Bug | N | N | Ordinary Chill and Frost. No special weakness to cold. | Silk and powders act by their data. | N\* | IC3–IC8 |
| Rock | N | SE | Stone does not crack from cold. | Rocks hold ice up, and hits break it, by their values. | G | IC8 |
| Ghost | N | N | Applies where the body can be touched. | Explicit capabilities only. | N\* | IC3–IC8 |
| Dragon | SE | N | A damage weakness does not mean more Chill or more Frost. | Explicit breath or weather moves. | N\* | IC2, IC4 |
| Dark | N | N | Ice and snow affect sight by their own data. | Explicit concealment only. | N\* | M6, IC10 |
| Steel | R | SE | Metal does not become brittle. Resisting the damage does not stop Frost. | Metal conducts heat and cold by its data. Hits break ice. | G | M2, IC4, IC8 |
| Fairy | N | N | Ordinary Chill and Frost. | Explicit protection or cleansing. It removes the status effect, not ice on the map. | N\* | IC4, IC5 |

## 3. Atomic rules

Each rule keeps the format of ELEMENTS.md. The owner confirmed them on 2027-01-02, except the points marked *proposal*.

### IC1. Ice typing

- **Principle.** A type grants only what is approved for it.
- **Behaviour.** Section 1. An Ice Pokémon exchanges heat like every other body. Cold does not slow it, and Frost does
  not build on it, whatever the source.
- **Purpose.** An Ice Pokémon is at home in the cold that it makes for others.
- **Data.** A trait on the Ice row of the type table. The sim reads the trait, never the type's name.

### IC2. Ice attacks deliver cold

- **Principle.** An Ice attack takes heat away, plus its own damage.
- **Applies to.** Any move whose data gives one of the values below, whatever its type. An Ice-type move without these
  values deals damage only. Ice damage alone never cools, slows or freezes anything.
- **Behaviour.** Each attack has five separate values: damage, cold, Frost, the ice it leaves (IC7) and push.
- **Who it reaches:**

| Value | Enemies | Teammates | World |
|---|---|---|---|
| Damage | yes | no (M11) | by the material |
| Cold | yes | yes, as heat and water do (FIRE.md F2, WATER.md W2) | yes |
| Frost | yes | no (docs/STATUS.md S9) | no |
| The ice it leaves | usable by both teams | usable by both teams | yes |

- **Consequences.** A teammate's Ice attack can slow you. It can also end your Burn, once you are at the Cold band. Cold
  weakens fires (M4) and freezes water (W7).
- **Purpose.** One action, several uses (VISION.md §5.1): slow or freeze an enemy, cross water, close a route, put out a
  fire.
- **Levers.** The five values per attack.

### IC3. Chill

- **Principle.** A cold body walks more slowly.
- **Applies to.** Every Pokémon that is not an Ice type.
- **State.** The thermal state of M1. Chill has no meter of its own and no second temperature.
- **Behaviour.**
  - The colder the body, the slower it walks, smoothly and up to a set limit.
  - Dashing, jumping, aiming, attacking and cooldowns do not change.
  - It ends as the body warms: by heat, or by settling back to the temperature around it (M1).
  - It takes no place in the room (docs/STATUS.md R19), like wetness.
  - It does not turn into Freeze. Cold alone never freezes a Pokémon.
- **The source does not matter.** An attack, ground, water and weather move the same state.
- **Kept apart from grip** (IC9). A Pokémon can slide without being cold, and be cold on ground with good grip.
- **Purpose.** Ice matters in every fight before anyone is frozen, and the target keeps its ways out.
- **Evidence.** Precedent: Overwatch 2 took the freeze out of Mei's main attack and left a slow. Its director said that
  the crowd control of the first game "felt like you were in a pinball machine"
  ([Kotaku](https://kotaku.com/overwatch-2-mei-cassidy-grenade-crowd-control-season-5-1850511922)).
- **Levers.** The temperature where the slow starts, its curve and its limit, cold per source, the settle rate.
- *Proposal:* one lower limit for walking speed when Chill, deep water (W5) and Slow act together. Without it, three
  small slows can add up to a lock.

### IC4. Frost

- **Principle.** Frost is the meter that leads to Freeze. Each source brings the amount that its data gives.
- **Behaviour.**
  - Any attack, hazard or ability can carry Frost. Its damage, its strength, its type and the chance in the main games
    never set the amount. That chance can only inform a move's identity.
  - Light attacks can fill the whole meter. The owner (2027-01-01): "Light attacks can eventually freeze someone through
    sustained successful application. Do not impose a universal rule that light attacks cannot complete Frost buildup."
  - One ability or one kit can ask for a strong finishing hit. That is its own rule, not a general one.
  - It fades after a pause (docs/STATUS.md S4). Leaving the fight sheds it.
  - **A wet Pokémon gains Frost faster.** The damage does not change. This is the rule of static (ELECTRIC.md E5).
  - **Heat removes Frost.** Each source of heat removes its own set amount, which can be zero. Being hot does not clear
    Frost by itself.
  - Ordinary ice, snow and cold weather add no Frost. A hazard or an ability can add it if its data says so, by the same
    rules.
  - No Frost builds while a Major status effect runs, or in the safe window after a lock (docs/STATUS.md section 7.2).
- **Its place.** Frost takes a place in the room with its first stack. Freeze takes over the same place. The place is
  free when Freeze ends. In a full room the rules R21 to R24 decide, and the hit shows "blocked" when Frost is refused.
  Unfinished Frost can lose its place. A running Freeze cannot.
- **Purpose.** The target sees a freeze coming and can answer: leave, warm up, break the line of sight.
- **Evidence.** The owner's build-up principle (M8). Precedent for a visible bar that several sources fill: Guild Wars 2's
  Defiance, in boss fights ([ArenaNet](https://www.guildwars2.com/en-gb/news/meet-the-wyvern-in-guild-wars-2-heart-of-thorns/);
  cited by the specification, not re-read). It does not prove that this is fair between players.
- **Levers.** Frost per source, how often a source can add it, the factor for a wet body, the capacity, the pause, the
  fade, the Frost that each heat source removes.
- **Left to later.** An upgrade that trades Chill for Frost belongs to the upgrade design.

### IC5. Freeze

- **Principle.** A full Frost meter locks the Pokémon inside ice for a limited time.
- **Trigger.** All four hold: the meter is full, the Pokémon is not an Ice type, no other Major status effect runs, and the
  ice fits into the space (IC6).
- **Behaviour.**
  - The Pokémon cannot move or act. The player can still look around and communicate. Cooldowns keep running.
  - It is a Major status effect with the atoms of Stun, written as Capability (docs/STATUS.md R5, R6). It stops actions in
    progress as Stun does (R47). Shots already in the air go on.
  - It lasts while its meter drains. More cold never extends it (S7).
  - Pushes and throws still move the frozen Pokémon, because they are not status effects (R3). In the air it falls.
- **It ends when:**
  - its time is over;
  - the ice is used up by hits, or melted by heat (IC6);
  - the Pokémon Rests, which always works (docs/STATUS.md section 8). Rest breaks the ice, and the sleeper lies there
    without it;
  - a cleanse, evolving or fainting ends it (R27).
- **Afterwards.** The ice opens and falls off. Opening does no damage and pushes nobody. The safe window follows (R15).
- **No bonus hit.** Breaking the ice gives no extra damage. Today's double damage goes.
- **Purpose.** Freeze takes a rival out of the fight for a moment, and Paralysis leaves a rival open:

| | You cannot act | Hits on you |
|---|---|---|
| Paralysis | yes | full damage |
| Sleep | yes, and you heal | the first hit wakes you |
| Freeze | yes | reduced, and each hit cracks the ice |

- **Departure from canon.** In the main games a hit does not crack the ice, and damaging Fire moves thaw the target
  ([Bulbapedia, Freeze](https://bulbapedia.bulbagarden.net/wiki/Freeze_(status_condition))).
- **Levers.** The drain time of Freeze, the safe window, the values of IC6.
- **Hypothesis and pass mark.** Section 7.

### IC6. The ice around a frozen Pokémon

- **Principle.** The ice takes a share of every hit, and the Pokémon takes the rest.
- **Behaviour.**
  - Freeze makes a set amount of real ice around the body. The amount is limited, and it counts as material (W3).
  - Each hit is split by one share. The ice's part uses the ice up. When nothing is left, it breaks and the Pokémon is
    free. The kind of attack, physical or special, does not matter.
  - A teammate's attack acts on the ice only. It frees the Pokémon without hurting it.
  - Heat melts the ice, whoever brings it. The type of an attack is not enough: it must carry heat.
  - *Proposal:* heat melts the ice first, and reaches the Pokémon when the ice is gone.
- **Room for the ice.** The ice has the size of the body and follows the space near walls and slopes. If it cannot fit, no
  Freeze starts. The Frost stays, fades as usual, and the next hit that carries Frost checks again. Nothing is reserved.
- **What stays.** Broken ice leaves pieces as material. Melted ice leaves its water, so the Pokémon is wet. Broken ice
  leaves it dry.
- **The picture.** Clear, light blue ice, with the Pokémon visible inside. It is no wall of its own.
- **In water.** A Pokémon frozen under water becomes an ice block and floats up. Only bodies that dive get there, and
  diving is not in the game yet. **While the ice holds, deep water does not hurt the Pokémon** (an exception to W5). The
  loss starts when the ice ends.
- **Purpose.** Attackers choose: hurt the target now, which also frees it, or leave it locked and fight its team.
- **Evidence.** Canon: the ice on Eiscue's head protects it and breaks
  ([Eiscue](https://swordshield.pokemon.com/en-us/pokemon-galar-region/eiscue/); cited by the specification, not re-read).
  The share is a proposal.
- **Levers.** The share, the amount of ice, the heat it takes to melt, what a teammate's hit does to it.

### IC7. What an attack leaves

- **Principle.** An attack leaves the ice that its data names, and no other.

| It leaves | Starting suggestion | Result |
|---|---|---|
| Surface ice (the default) | sprays, splashes, beams | Slippery ground, or a sheet on water (IC8, IC9). |
| Solid ice | falling pillars, icicles | A block. Several side by side make a wall. |
| Nothing | contact attacks, for example Ice Punch | No ice. |

- **Amounts.** The ice is a set amount, and it needs no water nearby. Cold on existing water freezes only as much as the
  heat taken away allows (W7).
- **Where.** Solid ice appears only in free space (W7). It never pushes, crushes or hurts by appearing. No ice forms in a
  spawn barrier, a staging area or an objective area (WORLDGEN3D Q21.7).
- **Both teams** use the ice and can remove it.
- **Purpose.** Routes, cover and danger that a player places on purpose.
- **Levers.** The kind and the amount per attack.

### IC8. Ice that carries and breaks

- **Principle.** Ice holds what its thickness can bear, and goes only for a reason.
- **Behaviour.**
  - A sheet on water carries a Pokémon when it can bear the load. Thickness and the body's weight decide.
  - A sheet under too much load shows it before it breaks.
  - Ice melts when it gets warm enough and enough heat reaches it (M1, M5). In ordinary weather it warms slowly and melts.
    In snowy weather it lasts longer (IC11). Near fire it melts fast.
  - Hits break ice, by the value that the attack has for structures.
  - **No timer removes ice.** The owner (2027-01-01): "Do not add unconditional disappearance or melting timers."
  - When the ground under a body goes, the shared rules for falling and for water decide (W5).
  - Melted ice gives back its water (W3).
- **No permanent wall.** Every Pokémon that can be picked has an attack that breaks ice. A check on the kits proves it.
- **See-through, not shoot-through.** Solid ice lets sight pass and stops shots and bodies. Each material can set this.
- **Ice does not conduct** (ELECTRIC.md E3). Freezing water cuts a path, unless water is left beside or under the ice.
- **Purpose.** Crossings that a heavy enemy breaks, and cover that both sides can read and remove.
- **Evidence.** VISION.md §5.1 already has Ice Beam freeze water to cross it. The load rule is a proposal.
- **Levers.** Load per thickness, the melting band, the settle rate of ice, strength against hits.
- **Changes** WORLDGEN3D Q21.7: ice does not need an expiry time.

### IC9. Footing

- **Principle.** A slippery surface changes how a body starts, stops and turns. It does not change its speed.
- **Applies to.** Bodies that touch the surface. The owner (2027-01-01): "A hovering Pokémon avoids surface traction
  effects while it has no relevant contact with that surface."
- **Behaviour.**
  - On ice a body speeds up, brakes and turns slowly. It never falls over, and it can always act.
  - **The body decides its footing**, as for swimming (WATER.md section 4). It is a value per species. Today's Ice species
    start with good footing. Any species can gain or lose it.
- **Purpose.** Sliding can be learned and used, and the edge of a ledge becomes dangerous.
- **Evidence.** Real-world: grip on ice depends on temperature, pressure and speed
  ([Physical Review X 11, 011025](https://doi.org/10.1103/PhysRevX.11.011025); cited by the specification, not re-read).
  One value per surface and one per body is a simplification.
- **Levers.** Grip per surface, footing per species.
- **Now.** Ice already scales the acceleration on the ground to 0.2 for everyone (`F_ICE`, `src/sim/cells.ts`).

### IC10. Snow in the air

- **Principle.** Thick snow hides what is behind it, like smoke and mist.
- **Behaviour.**
  - Snow is an airborne substance of M6: one number for the depth you can see through, the same for players and bots, moved
    by wind. It blocks sight only.
  - Each attack and each weather sets how much snow it makes. Light snowfall is picture only.
  - Snow in the air does not damage, slow or add Frost by itself.
- **Purpose.** Cover for an escape or an approach, with the answers that M6 already has.
- **Levers.** See-through depth, amount per source, lifetime.

### IC11. Snowy weather

- **Principle.** Weather acts through two layers, the world and the damage (M10). Each can be switched off alone.
- **The world.** Snowy weather lowers the temperature that things settle toward (M1):
  - Pokémon that are not Ice types get a small slow, by IC3. Its limit in snow is small.
  - Puddles freeze, and ice lasts longer.
  - A roof, a fire or a warm place helps.
  - It adds no Frost and does no damage.
- **The damage.** Ice Pokémon have more physical defense. The start value is the main games': Defense × 1.5, since
  Generation IX ([Bulbapedia, Snow](https://bulbapedia.bulbagarden.net/wiki/Snow_(weather_condition))). The cells of M10 for the
  damage of moves stay empty (×1).
- **A consequence to watch.** A burning Pokémon that settles at the Cold band loses its Burn (FIRE.md F3). Snowy weather
  therefore works against Burn, as rain does.
- **Replaces.** Today's hail, which only freezes wet ground. The older hail of the main games, which hurts everyone who is
  not an Ice type, is not used.
- **Levers.** The temperature in snow, the defense factor, and each layer's switch.

### IC12. What a player must see

- How cold you are, and that it slows you. It looks different from Frost.
- Frost on yourself and on the target, by the badge and gauge rules of docs/STATUS.md section 7.9 and D84.
- How much of the ice around a Pokémon is left, and that a teammate can break it.
- Which ground is slippery.
- How much a sheet can still bear. It cracks before it breaks.
- Why no Freeze started: the "blocked" mark also shows when the ice has no room.
- Where thick snow hides, and where snow is picture only.
- **Left to prototypes.** The look. The owner picks it from mockups.

### Applications of the shared rules

| Ice behaviour | Rule |
|---|---|
| Cold on bodies and materials | M1, M2 |
| Weakening and ending fires, ending Burn | M4, FIRE.md F3 |
| Freezing water, melting ice | M5, W3, W7 |
| Shots of cold in the air, teammates included | M9 |
| Cutting a path for electricity | M12, ELECTRIC.md E3 |
| Snow in the air | M6 |
| Snowy weather | M10 |
| The meter, its place and the safe window | M8, docs/STATUS.md |
| Falling through ice | WATER.md W5 |

### Interactions that need no special mechanic

Normal, Psychic, Bug, Ghost, Dragon, Dark and Fairy (N\* in section 2). Every damage relation beyond the chart. Cold does
not make stone, metal or plants brittle. Frozen ground does not rise. Cold does not wash off poison. Ice does not stick
bodies to surfaces, bend beams or act as a mirror.

## 4. Emergent gameplay

Each scenario comes from the rules above. None is a scripted interaction.

- **The crossing.** Bergmite freezes a sheet over the pond. Two light teammates run across. Snorlax follows, and the sheet
  cracks and breaks (IC7, IC8, W5).
- **The choice.** Your rival is frozen with little health. Hit it, and the ice cracks and may free it. Leave it, and your
  team fights one enemy less for a moment (IC5, IC6).
- **The rescue.** Charmander's flame melts a frozen teammate free. The teammate is wet now, so it gains Frost faster (IC4,
  IC6, M3).
- **The ice block in the pond.** A push sends a frozen rival into deep water. It floats, unhurt, until the ice ends. Then it
  has to reach the bank (IC5, IC6, W5).
- **The cut.** A sheet of ice ends the path between the generator and the gate (ELECTRIC.md E3).
- **The cold cure.** A teammate's Icy Wind takes you down to the Cold band. Your Burn ends, and you are slow for a moment
  (IC2, IC3, FIRE.md F3).
- **The slide.** A Pokémon enters the ice at full speed, cannot turn, and slides past the enemy's shot, or off the ledge
  (IC9).
- **The wrong pair.** Fire and Ice teammates shoot at the same enemy. The heat takes away the Frost (IC4).
- **The white exit.** A snow cloud covers the retreat. Wind blows it back into the team that made it (IC10, M6).
- **The wet plan.** Squirtle wets a target. Now Frost and static both build faster on it, and only one of the two can lock
  it (IC4, ELECTRIC.md E5, D84).

## 5. Abilities and traits for later

None is approved. The design of abilities (UP) takes them as input. The main-game effects are from memory, not verified.

- **Magma Armor** (cannot be frozen): no Frost builds. Today it stops the chill (`src/rules/abilities.ts`).
- **Snow Cloak, Ice Body, Slush Rush** (better in snow): each could read snowy weather.
- **Thick Fat** (less Fire and Ice damage): damage only. Cold and Frost stay separate values.
- **Ice as a tool of a species:** control over ice, ice on contact, cold given off by a body. Each needs its own row.
- **The parked bonus** of a Pokémon filled with its own element (ELECTRIC.md E7) gets its question for Ice after the last
  type design.

## 6. Data, the simulation approach and the order of work

**Data.** Every value has one home (docs/DATA.md section 3):

| Value | Table |
|---|---|
| Damage, cold, Frost, ice left, push, value against structures, snow: per attack | The moves (`src/rules/moves.ts`; rows after RW) |
| Capacity, pause, fade, wet factor, Freeze time, safe window | The table of statuses (today `rules.damage`; one table with ST) |
| No slow and no Freeze for Ice types | A trait in the type table (`src/rules/elements.ts`) |
| Cold resistance and footing per species | `src/rules/profiles.ts` |
| Ice and snow as materials: melting, load, strength, grip, see-through | `src/rules/materials.ts` |
| The share, the amount and the heat resistance of the ice around a Pokémon | The same table of statuses |
| The Chill curve and its limit | One block in `src/rules/defaults.ts` |
| Snowy weather | The weather table of M10 |

**The simulation.**
- Chill reads the thermal state. It adds no state of its own.
- Frost and Freeze use the status table that Burn and Paralysis use. The ice around a Pokémon is one amount on that Pokémon.
- Surface ice and sheets sit on the ground cells that hold water (WATER.md section 5).
- A sheet that carries bodies and a solid block are temporary objects of I4 (WORLDGEN3D Q21.6, Q21.7). Navigation reads them
  as temporary areas and obstacles.
- The sim decides, and the picture follows. No rule uses randomness, and the state is part of the replay hash.
- **Not measured:** the cost of temporary objects in navigation, and of melting over many cells.

**Order of work.** The order of D85 holds.
1. The sparring partner (SP), so that a freeze happens to the player too.
2. EP1, the charged pond. It builds a simple meter, a lock and the protection, and gives Paralysis to compare with.
3. EL: heat on bodies, and a slow with its own strength.
4. **The first playable part of Ice** (the owner, 2027-01-01: "4a"): Chill, Frost and Freeze on dry ground, the ice that shares
   hits, breaking out, and rescue by a teammate or by heat. It is stage 5 work of D85. Bergmite plays it with real Ice
   attacks. It learns Powder Snow, Icy Wind, Avalanche and Blizzard by level, so its kit only has to use them (F391).
   **No brief is written and no row is queued. It waits for the owner's word.**
5. Surface ice and footing on land. Then sheets on water, after WD and the temporary objects.
6. Solid ice, snow in the air and snowy weather.

## 7. Exceptions, changes, risks and tests

**Changes to the baseline specification:**

| Specification | Here |
|---|---|
| D13: the ice adds a flat amount of Physical Defense | The ice takes a share of every hit, physical or special (IC6). |
| D15: the ice absorbs nothing | It absorbs its share, and that share uses it up (IC6). |
| D4, D5, D8, D9: thermal Chill, several ways into Freeze | Chill is the temperature. Frost is the one meter that leads to Freeze (IC3, IC4). |
| 2.2: no bonus for wet targets | A wet Pokémon gains Frost faster, with the same damage (IC4). |
| 5.1: no defense bonus in snow | Ice Pokémon get the main games' bonus, as a switch (IC11). |
| D20: some ice hides, some does not | Solid ice is see-through by default. Each material can set it (IC8). |

**Changes to shared rules and earlier records.** Each carries a dated note.

| Record | Change |
|---|---|
| docs/STATUS.md S2 | No status effect takes its starting amount from the main games' chance. Each source has its own amount. Freeze fills from sources that carry Frost. |
| docs/STATUS.md section 7.2, R10, R15 | No Major builds while a Major runs, or in the safe window after a lock. This holds for every Major status effect. |
| docs/STATUS.md section 7.10 | Freeze joins the starter set. |
| docs/ELEMENTS.md | M1, M6 and M10 get their Ice parts. The contracts are filled in. |
| WATER.md W5, W7 | Deep water does not hurt a Pokémon inside ice. Sheets and freezing are designed here. |
| WORLDGEN3D Q21.7 | Ice has no expiry time. It melts or breaks. |

**What this replaces in the code** (when it is built):
- Freeze and Shatter between coats, the Cold coat and their times (`src/rules/reactions.ts`, `src/sim/coats.ts`,
  `rules.reactions.freeze`).
- The lock of 1.2 s on creatures when the wet ground under them freezes, and the 12 s of ice (`src/sim/cells.ts`).
- The chill that halves an enemy's speed for 2.5 s, and its random chance (`src/sim/enemies.ts`, `rules.damage.statusTime`).
- The half speed that cold gives the player (`paraT`). The player and the enemies get the same rule.
- Hail as weather (`src/sim/weather.ts`).

**Trade-offs that the owner accepted:**
- Freeze takes a Pokémon out of the fight, and its ice also protects it.
- Fire and Ice teammates undo each other's work on the same target.
- A teammate's root or stun stops your Frost from building. Your damage and your Chill still count.
- A teammate's Ice attack can slow you.

**Open: what a Block stops.** The owner (2027-01-02): "2 c (im leaning towards damage part is blocked but not status build
up)". It is a question for every status effect, so it stands in docs/COMBAT_RULES.md section 7. Until it is decided, no
rule here assumes an answer.

**Risks:**
- **Cold and Frost together.** The slow keeps you in range while Frost builds. Levers: the slow's limit, Frost per hit, the
  fade.
- **Several attackers.** Frost from three Pokémon adds up fast. Levers: how often a source can add Frost, the capacity.
- **Frozen again and again.** Melting leaves you wet, and a wet Pokémon gains Frost faster. Levers: the safe window, the
  wet factor, the water that melted ice leaves.
- **Wet teams.** Rain and a Water teammate help both Ice and Electric. Levers: the two wet factors.
- **Water from nothing.** Freeze, melt, freeze again could fill a hollow. Lever: the amount of ice that Freeze makes.
- **Ice everywhere.** Without timers, walls and sheets can pile up. Levers: amounts, the settle rate, strength against hits.
- **Snow that nobody can avoid.** Lever: the slow in snow stays small. A roof and heat help.
- **Ice Pokémon gain twice in snow.** Levers: the two switches.
- **Accidental slows from teammates.** Lever: cold per attack. Count them.
- **Freeze as a shield.** Freezing someone who is about to faint can save them. Levers: the share, the amount of ice.

**Playtest hypotheses and pass marks:**

| Question | Passes when |
|---|---|
| Seeing it coming | A frozen player can say what filled the meter, and name one thing they could have done. |
| Different from Paralysis | Players describe the two locks differently without being asked, and attackers act differently on each. |
| The choice | Attackers sometimes leave a frozen Pokémon alone on purpose, and sometimes break the ice on purpose. |
| Light attacks | Light attacks alone freeze someone in some fights, not in most. Test one attacker, then several. |
| Chill and Frost together | A chilled player still gets away with a dash. Test with and without icy ground. |
| Freezing again | Players act between two freezes. Nobody calls it a chain. |
| Rescue | Teammates free a frozen Pokémon on purpose. |
| Ice on the map | Players say which sheet will hold whom. No wall stays because nobody can remove it. |
| Snowy weather (compare: both layers, only the cold, only the defense) | Pokémon that are not Ice types still have useful plans. The owner picks the set. |
| Sim cost | `perf-sim-mesh-50` holds with ice on the ground and frozen Pokémon. |

**How sure each part is:**
- **Strong:** cold as the other end of heat; separate values per attack; Frost as a visible meter; a limited Freeze; no generic
  bonus for breaking ice; ice that does not conduct. They reuse approved rules, or rest on canon or precedent.
- **Needs play first:** the share of each hit; faster Frost on wet bodies; Chill and Frost in one attack; sheets that break
  by weight; no timers on ice.
- **Speculative:** the proposals in IC3 and IC6, the list in section 5, and both layers of snowy weather together.

**Deferred to other designs:** diving (after X1c); wind (Flying); substances in ice (Poison); soil and frozen ground (Ground);
plants in the cold (Grass); abilities and upgrades (UP); the look and the sounds.

**Evidence limits.** The web searches of 2027-01-01 gave the Bulbapedia, Kotaku and weather facts as search results, not full
pages. The specification's other sources were cited by it and not re-read. No source shows that this model is fair between
players. That is for play to answer.

## Decision record (D86)

Asked in four rounds on 2027-01-01 and a last check on 2027-01-02. Answers as given; a plain label means that the owner picked
that option.

| # | Question | Answer | Decided |
|---|---|---|---|
| 1 | Does getting cold slow a Pokémon? | "1.a" | IC3. |
| 2 | Which icy attacks can freeze? | "a full freeze should be a condition that builds up and most if not all ice attacks can apply some lets call it 'frost' (name subject to change please keep anythign variable datadriven configurable etc) … some attacks apply less some more and maybe upgrade options allow for more status build up … or maybe we need seperate condition for slows being applied from ice attacks i duno what to call it maybe chill?" | IC3, IC4. It replaced the recommendation, a lowest temperature per attack. |
| 3 | Is a frozen Pokémon an easy target, or out of the fight? | "3 a" (the ice takes a share of every hit) | IC5, IC6. |
| 4 | Does an icy attack leave ice on dry ground? | "4 a. It depends on the attack." | IC7. |
| 5 | Can light attacks freeze someone on their own? | "1b — Light attacks can eventually freeze someone through sustained successful application. Do not impose a universal rule that light attacks cannot complete Frost buildup. Keep buildup contribution, application frequency, recovery, resource limits, and control safeguards configurable. A strong-finisher requirement can belong to a particular capability or kit. Separate Chill and Frost values do not by themselves prevent oppressive combinations. Test their combined effect, including multiple attackers and repeated freezing." | IC4, section 7. It replaced the recommendation, a part-way limit for light attacks. |
| 6 | Does being wet make you freeze sooner? | "2 a" | IC4. |
| 7 | What can ice on the map do? | "3 a and b for sure i like both but maybe Use surface ice as the default attack output but not every attack maybe it depends like frost ranged or splash atacks vs a contact or pillar of ice falling down … A frozen sheet supports a Pokémon only when its structure can support the relevant load. Ice melts when applicable thermal conditions and sufficient heat transfer permit it. Do not add unconditional disappearance or melting timers. Eligible structural interactions can break it. Loss of support uses the shared falling and immersion rules." | IC7, IC8. |
| 8 | Who keeps their footing on ice? | "4 a A hovering Pokémon avoids surface traction effects while it has no relevant contact with that surface." | IC9. |
| 9 | What sets the amount of Frost | "Give each attack an independently configured Frost contribution where applicable. Damage or an attack’s “strength” must not automatically determine that contribution. Consider application frequency when evaluating buildup. Main-game Freeze chance can inform identity. Do not treat it as a direct conversion formula for real-time Frost buildup." | IC4. S2's starting amounts go for every status effect; the owner was told and did not object. |
| 10 | Frost from the surroundings | "Ordinary ice and snow need not automatically add Frost. Explicit hazards or capabilities may supply Frost through the same shared buildup rules." | IC4. |
| 11 | Freezing under water | "its possible to freeze someone underwater then they turn into iceblock and float up" | IC6. |
| 12 | The specification's defense bonus | "Record that the hit-sharing casing described as settled in round 1 replaces the earlier flat Physical Defense model. Preserve the bounded Freeze duration, breakage and melting routes, material accounting, and valid-space requirements unless we explicitly revise them." | IC5, IC6, section 7. |
| 13 | Do Frost and Freeze share one status place? | "1a Frost occupies the place while building. Successful activation changes it to Freeze. Ending Freeze clears that place." | IC4. |
| 14 | Freeze on a Pokémon that is already rooted | "If the root ends while Freeze remains, the Pokémon remains fully Frozen. If Freeze ends while the root remains, the Pokémon is still rooted." | **Replaced the same day by D84**, which the owner pointed to: "Only one major status runs at a time now." The two never run together. |
| 15 | What does heat do to Frost? | "3 a" | IC4. |
| 16 | Does a teammate's Ice attack cool you? | "4 a" | IC2. |
| 17 | Does deep water hurt you while you are frozen in it? | "1a" (no) | IC6. |
| 18 | Can snow in the air hide Pokémon? | "2a" (yes, when it is thick enough) | IC10. |
| 19 | What does snowy weather do? | "3a" (the cold, and the defense bonus) | IC11. |
| 20 | What to play first | "4a" (Frost and Freeze on dry ground, after the charged pond) | Section 6. |
| 21 | Can one major status build up while another runs? | "1 a, for every major status" | IC4, docs/STATUS.md section 7.2. |
| 22 | Does a Block stop Frost? | "2 c (im leaning towards damage part is blocked but not status build up)" | Open: docs/COMBAT_RULES.md section 7. |
| 23 | The confirmation of the 16 rules, the assumptions and the trade-offs | "confirmed" | This design. |
