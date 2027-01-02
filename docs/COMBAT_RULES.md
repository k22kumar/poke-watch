# Combat rules

The shared rules of a fight: the actions every Pokémon has, what each one beats, and what hits build up. The owner's
direction (D84, `/design`, 2027-01-01).

Status: **hypothesis**. Nothing in this file is built or played. **Every number here is a starting value, not a
decision.** Each one is data the owner can change (docs/DATA.md).

- **The input.** The owner's context document, a snapshot from 1 January 2027, unchanged:
  [research/combat-context.md](research/combat-context.md). Where it differs from this file, this file wins.
- **Numbering.** The snapshot numbers its decisions D1 to D23. They are not the roadmap's D-numbers. In this repository
  they are MR1 to MR23.
- **Changed since the snapshot.** Its D15 (MR15, one shared status meter) is **replaced** by section 4. Its D16 (MR16,
  separate dodge and block charges) is **reopened**, not replaced: section 3.
- **The owner's answers, as given:** docs/ROADMAP.md D84.
- **Details live elsewhere.** Stamina: docs/COMBAT_RESOURCES.md. Status effects and their display: docs/STATUS.md.

## 1. Five actions

| Action | What it is | In the game today |
|---|---|---|
| Strike | An attack that needs contact. | yes |
| Shot | An attack that works at a distance. | yes |
| Dodge | The dash. | yes |
| Block | The Guard. | yes, from every side |
| Grab | Take hold of an opponent. | no; only objects can be carried |

What beats what depends on the distance:

| Distance | Relations |
|---|---|
| Close | Strike beats Dodge and Grab. Dodge beats Grab. Grab beats Block and Shot. Block beats Strike and Shot. Shot beats Dodge. Strike and Shot trade. |
| Far | Shot beats Dodge. Block beats Shot. Strike and Grab do not reach. |

- **Dodge against Block.** Dodging past a Block gives a better angle, not a full win. Grab is what punishes a Block.
- The other relations come from the snapshot (MR19, MR23). They are the ones to test.

## 2. Block covers the front

A Block stops attacks from the front only. Without this rule a better angle has no value. How wide the front is stays
open.

## 3. Stamina

Open. The owner decides after playing: one shared bar, or separate dodge and block charges.

The test is one on/off setting: **shots cannot use the last dodge's worth of stamina**. The price of a shot is the same
in both positions. A shot price of zero is not the test, because it makes shots free.

## 4. What hits build up

- **The body meter.** Hits that shake the body fill one meter. A full meter leads to a stun, a hold or a throw.
- It is the meter that docs/STATUS.md planned for Stun. It is not an extra one.
- Burn, Sleep and the other status effects keep their own meters. Body hits do not fill them.
- **The display.** A meter shows only while it fills.
- **One Major at a time.** While one Major status effect runs, a second one does not start.
- **No Major builds during a lock** *(D86, 2027-01-02)*. While a Major runs, and in the 2 seconds of protection after a lock, no
  Major's meter fills. This holds for the body meter too (docs/STATUS.md section 7.2).

## 5. Upgrades

Open: shared upgrades limited by the body, upgrades written for each Pokémon, or both. Until the owner decides, the data
that describes moves must allow both.

## 6. Settings for the first fight

The first fight is a throwaway fight against one opponent that fights back. It is task SP0 (docs/tasks/SP0.md, D85), and
its brief takes these settings from here.

| Setting | Starting value |
|---|---|
| Grab | on/off: play the same fight with and without it |
| The better angle from dodging past a Block | 0.5 of a won exchange |
| A won Grab | 1.25 times any other won exchange |
| Shots cannot use the last dodge's worth of stamina | on/off: play both |
| The price of a shot | no value yet; the same in both positions |
| Warning before an attack | longer than today's 0.06 to 0.14 s; no value yet |
| One committed attack at a time | on |

- A "won exchange" is a unit of the paper model. The brief must say what it is in the game, for example damage or body
  meter. *(SP0 uses damage.)*
- **Look for:** do you see attacks coming? Does Grab make you stop blocking? Does getting close feel earned?
- **Compare with:** the snapshot's target, each action in 10 to 30 % of exchanges.
- **The paper model** (close range, rewards varied by 25 %): with both values above, Grab is 9 % of choices and Dodge
  29 %. With a won Grab at 1 it is 4 % and 35 %. With a won Grab at 1.75 it is 19 % and 11 %. A model shows possible
  problems. It does not show whether a fight is fun.

## 7. Open

- The button for Grab (docs/CONTROL_SCHEME_TARGET.md).
- How a Pokémon without arms grabs.
- Which hits fill the body meter, and what decides between a stun, a hold and a throw.
- ~~Whether another Major's meter can fill while one Major runs.~~ *No (D86, 2027-01-02; section 4).*
- **What a Block stops besides damage** *(asked with the Ice design, 2027-01-02)*. An attack can also build up a status effect and
  bring cold, heat, water or a push. The options were: a Block stops all of it, a part gets through, or decide after the first
  fight. The owner: "2 c (im leaning towards damage part is blocked but not status build up)".
  - The leaning has a consequence. A Pokémon that only blocks can still be frozen or paralyzed. Its answers are then to dodge, to
    move away or to grab.
  - SP0 has no status system. It shows how strong a Block against damage is. The answer itself needs a fight with a meter: EP1 is the
    first one. Ask the owner in its brief, and build it as a setting with both positions.
- Whether the body meter takes a place in the room (docs/STATUS.md R19 to R25). Most hits fill it. If it counted as the
  one Major while it fills, Sleep could rarely build.
- How a running status effect shows, and whether a meter that is draining again still shows. Until the owner decides,
  docs/STATUS.md section 7.9 stands.
- Three places where the snapshot differs from the records. The records stand until the owner decides:
  - Rest: the snapshot lets a hit wake the player and refills stamina (MR17). D62 and D65 do not.
  - Closing the distance: the snapshot says it must not be free. 12 of today's 58 heroes have a lunge as main attack,
    limited only by its timer.
  - Strength: the snapshot's models use equal Pokémon. In this game some are stronger on purpose.
- Every number.
