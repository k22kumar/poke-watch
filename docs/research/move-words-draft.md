# Moves from blocks: the first draft of the words

Status: **idea**. This is the draft of the strategy report of 2026-12-31. The owner has decided no word of it. D85 item 2 holds the owner's answer: a direction
only, and the owner brings ideas of their own in a talk first. After that talk, RC tests the words on paper (docs/ROADMAP.md row RC).

One limit is decided (D72): **no data that can express any rule.**

The same six moves were written once as rows and once as code. Both versions are saved: [prototypes/](prototypes/README.md).

## The draft

| Part | First words | Example |
|---|---|---|
| Delivery | close area (with an optional step), shot, dash; later placed area, self, chain | U-turn is a dash |
| Phases | wind-up, active, recovery | Solar Beam winds up for 1 s |
| Cost | the owner's own list ([COMBAT_RESOURCES.md](../COMBAT_RESOURCES.md) 3.3): free, magazine, timer, stored uses, stamina, full charge, earned. RC writes rows with all seven, and RW builds only the timer first | Ember has a timer |
| Effects | damage, heal, status, push or hold, put an element on the ground, timed boost, refund, count, then (one more delivery) | Leech Seed is a status that heals its maker |
| Moments | cast, hit (per body), land or miss (once per cast), end, struck, knock-out, tick | "On a miss, start counting again" |
| Conditions | every nth cast, weather, health below, contact, target has a status; chance only until the new statuses arrive | "On every third cast" |
| Numbers | taken from an attack kind by name, and changed only where the move differs | Ember is "like bolt" |

## Seven rules that keep it small

1. An unknown word stops the load with a clear message.
2. Conditions are a flat list, and all must hold. There are no loops, variables or formulas.
3. An effect from an ability, a status or an upgrade sets off nothing further, except a knock-out.
4. "Then" may not contain another "then".
5. A new word needs two waiting moves, code and a test.
6. The code that runs a row reads the Pokémon of its own side. So the partner uses every row too.
7. The rules of play never read the picture data.

## What the owner's own drafts add

- The owner's framework for kits has a small grammar: what the body does (move, touch, send out, sense, hold, attach, change state, signal), what changes (damage, movement of the
  target, control or status, information, ground, resource, state), and how the game decides (origin, target, shape, timing, how long it lasts, interruption, stacking, what
  each side sees).
- Compared with it, this draft lacks four things: **protection, information, interruption and stacking**. The ideas talk and RC decide whether each becomes a word or a
  number.
- An upgrade may also change what a move costs and how it comes back.
- Protection and information, for example to reveal an enemy, count as effects of their own.

## What the ideas talk settles

Only the rules that decide the words:
- What may an upgrade change? The report's proposal: a number, an effect, how a move travels, and a reaction to an event. The owner's document adds what the move costs and how it
  comes back.
- What stays fixed for a Pokémon? The owner's document keeps one starting move and the passive.
- What stops a combination that feeds itself? The owner's document says that an action never pays for the cost that started it.
- Which ideas are systems of their own, such as Break, and wait for their stage?

*2027-01-01 (D84): upgrades shared or for each Pokémon is open. The data that describes moves must allow both (docs/COMBAT_RULES.md section 5).*

## Four weak spots that RC tests first

1. Moves in two parts (Solar Beam).
2. Numbers from a formula (Eruption, Heavy Slam, Magnitude).
3. Moves that answer an attack (Counter, Protect, Mirror Coat).
4. Moves that change a rule for others (Disable, Light Screen).

## The 28 test ideas

They shaped the draft, so they prove nothing. Of the 28, only one could be made from data on 2026-12-31 (the report's own reading).

Flame Burst; Fire Punch that burns; Fury Cutter; U-turn; Volt Tackle; Solar Beam; Leech Seed; Stealth Rock; String Shot; Smokescreen; Protect; Light Screen; Whirlwind; Disable; Taunt;
Recover; Aqua Ring; Belly Drum; Explosion; a vine that grabs and drags; Rollout; every third cast splits; a knock-out refunds a charge; burning targets take 20 % more damage; a dash that
leaves a burning trail; the abilities Blaze, Static and Flash Fire; Rough Skin and Intimidate; Shed Skin.

## The owner's 33 moves

From the owner's decisions log.
- **In the game already (16):** Harden, Ember, Flamethrower, Fire Spin, Horn Attack, Raging Bull, Take Down, Work Up, Psystrike, Scratch, Thrash, Barrier, Swift, Rock Throw, Bubble Beam, Dig.
- **Not in the game (17):** String Shot, Stun Spore, Smokescreen, Disable, Recover, Poison Powder, Miracle Eye, Stealth Rock, Light Screen, Thunder Wave, Lock-On, Aqua Ring, Block, Belly Drum,
  Whirlwind, Protect, Taunt.

## What the two versions of the six moves taught

- The six moves: U-turn, a U-turn that slows, Fury Cutter, a Fury Cutter that heals, a shot that splits, and Leech Seed.
- Without a plan they needed about nine special blocks. With a plan the same six need six general words.
- Rows were not faster than quick code for a first try. They pay for moves that the game keeps: numbers change without code, the ability text can be written from the row, and abilities and
  upgrades use the same blocks.
- Every test run that wrote new moves missed the same signals: who made a hit, when an attack ended, and whom it struck. MK builds them.
