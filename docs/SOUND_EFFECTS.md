# Sound effects: the list for the sound team

What sounds the game needs, how long each one is, and what kind of sound it is. The owner's sound team makes them. Task SFX (docs/tasks/SFX.md) builds the part of the
game that plays them.

- **Status:** a request, written on 2027-01-02 (ROADMAP D87). Every length and count is a starting value. The owner decides what is made.
- **The owner's words (2027-01-02):** "you need to tell me how long each sound needs to be and what kind of sound you need so I can ask my sound design team to make
  something"; "Use placeholders for now that fit the cries and grounded lore accurate etc"; "Combat feedback must remain understandable without audio."
- **Nothing plays yet.** Every combat sound is silent until task SFX is merged and a file is in the folder.

## 1. The game, for the sound team

A third-person shooter in a browser. The player is one Pokémon and fights other Pokémon with its moves. The camera is behind the Pokémon. Fights are fast: the quickest
main attack fires 1.6 times a second, and a volley puts five shots in the air within 0.2 s. The music follows the fight, and each Pokémon has its recorded cry.

## 2. Rules for every sound

1. **It starts at once.** The sound begins within the first 5 ms of the file. Leave no silence at the start. An attack's warning is only 0.06 to 0.14 s long.
2. **It is short and dry.** No long tail and no room reverb. A tail hides the next hit.
3. **It is grounded.** Use natural, physical sources: water, air, stone, wood, a body. The sounds must sit beside the recorded cries. Use no chip tune and no synthetic
   tone for a thing in the world.
4. **The hit confirm is the one exception.** It is a neutral signal to the player, the same for every type. It must cut through the music, and it must not seem to come
   from a Pokémon (documented practice of other shooters: docs/research/combat-visuals-research.md section 1).
5. **A hit given, a hit taken and a miss differ in character, not in loudness.** A player must tell them apart with closed eyes.
6. **It can repeat.** Give each frequent sound several takes. Use no melody and no clear musical pitch. The game also shifts the pitch a little on each play.
7. **It leaves room.** Do not cover a cry (0.24 to 1.9 s, at most three at once) or the music. The game sets the final volume of each sound.
8. **The picture works without it.** No sound carries something that the picture does not show.

## 3. How to deliver a file

| Point | Value |
|---|---|
| Format | WAV, 48 kHz, 16 or 24 bit, mono |
| Start | trimmed to the first sample of the sound |
| End | faded to silence; no click |
| Level | peaks between -6 and -3 dBFS; keep the natural balance inside a family (a weak hit is quieter than a strong one) |
| Name | the cue, then the take: `hit_normal_01.wav`, `hit_normal_02.wav` |
| A version for one type | the cue, a dot, the type: `impact.water_01.wav` |
| A loop | seamless, named `_loop`; its start and its end as files of their own: `area_loop.wav`, `area_start.wav`, `area_end.wav` |

The name decides the cue. A file named `hit_normal_01.wav` plays for the cue `hit_normal` with no other step.

## 4. The list

"Takes" is the number of different versions of one sound.

### First: what a fight needs (14 cues, about 40 files)

| Cue | When it plays | Length | Takes | What kind of sound |
|---|---|---|---|---|
| `hit_normal` | your attack hurts a Pokémon | 60 to 120 ms | 4 | the hit confirm: a short, bright, neutral knock or tick; no type, no tail |
| `hit_strong` | a critical or a super effective hit | 120 to 200 ms | 3 | the same family, fuller and brighter, with a second layer |
| `hit_weak` | a resisted hit | 50 to 100 ms | 3 | the same family, duller and lower |
| `hit_none` | a hit with no effect | 80 to 150 ms | 2 | a dead, hollow knock that says "nothing happened" |
| `knockout` | your hit makes a Pokémon faint | 300 to 500 ms | 2 | the confirm with a low, final accent; the faint cry follows it |
| `impact_body` | an attack lands on a body | 100 to 250 ms | 4 | a soft thud on a body; it plays under the hit confirm |
| `impact_world` | a shot meets the ground, a rock or a wall | 100 to 250 ms | 4 | a dull hit on earth or stone; clearly no body |
| `shot_fizzle` | a shot runs out in the air | up to 150 ms | 2 | a faint fade; it may stay silent |
| `swing_miss` | a close attack strikes nothing | 120 to 250 ms | 3 | air only: a swish with no contact |
| `hurt` | your Pokémon is hit | 150 to 300 ms | 3 | a low, close thump, as if on you; unlike every hit confirm |
| `guard_hit` | a hit lands on your guard | 100 to 200 ms | 3 | a blunt, damped thud |
| `parry` | a guard at the right moment | 150 to 300 ms | 2 | a bright deflect with a short ring |
| `shot_cancel` | your shot cancels an enemy's shot | 100 to 200 ms | 2 | two forces meet: a short burst |
| `enemy_shot` | an enemy fires at you | 100 to 200 ms | 3 | a launch that warns; unlike your own launch |

### Second: the attack and the body (12 cues, about 35 files)

| Cue | When it plays | Length | Takes | What kind of sound |
|---|---|---|---|---|
| `launch_shot` | you fire a shot | 100 to 250 ms | 4 | a neutral release: a push of air |
| `launch_strike` | a close attack swings | 100 to 200 ms | 4 | a swing with effort |
| `launch_beam` | a beam fires | 300 to 400 ms | 2 | one sustained rush; the beam shows for 0.4 s |
| `launch_charge` | a charge starts | 200 to 300 ms | 3 | a rush forward; the charge lasts 0.24 s |
| `launch_burst` | a blast around the body | 300 to 500 ms | 2 | a burst that moves outward; its ring grows for 0.45 s |
| `launch_throw` | a thrown attack leaves | 150 to 250 ms | 2 | a heave |
| `land_blast` | a thrown attack lands | 300 to 500 ms | 2 | a blast on the ground |
| `area` | a lasting area: a whirl, a trap | loop of 1.5 to 3 s; start up to 300 ms; end up to 400 ms | 1 | a bed that can run for 1.3 to 3 s |
| `dash` | the dodge | 150 to 250 ms | 3 | quick movement of air |
| `jump` | the take-off | 80 to 150 ms | 3 | a light push |
| `land.light`, `land.medium`, `land.heavy` | a landing, by the Pokémon's weight | 80 to 200 ms | 3 each | feet or a body on the ground |

### Third: a layer for each type (start with Water, Fire, Electric, Grass and Normal)

Two cues for each type, three takes each: `launch.<type>` (150 to 300 ms) and `impact.<type>` (150 to 350 ms). They replace `launch_shot` and `impact_body` for moves of
that type. The hit confirm stays the same for every type.

| Type | Launch | Impact |
|---|---|---|
| Normal | a plain push of air | a plain thump |
| Fire | a whoosh with a crackle | a short flare |
| Water | a spurt under pressure | a splash |
| Electric | a sharp snap | a crackling discharge |
| Grass | a swish of leaves | a rustle and a smack |
| Ice | a brittle crack | a small shatter |
| Fighting | a fist through air | a dry punch |
| Poison | a wet gulp | a bubbling splat |
| Ground | a scrape of earth | a burst of dirt |
| Flying | a wing beat | a slap of air |
| Psychic | a soft swell of pressure | a muffled pop |
| Bug | a click of shell | a buzz and a snap |
| Rock | a stone that breaks loose | a crack of rock |
| Ghost | a breath | a hollow chill |
| Dragon | a deep breath | a heavy flare |
| Dark | a muffled swing | a dull blow |
| Steel | a ring of metal | a clang |
| Fairy | a soft, glassy chime | a light shimmer |

### Later

Sounds for the menus (move, confirm, back, refused: 30 to 200 ms each), for burning, charged and frozen ground (loops), for status effects, and for an evolution (about
2 s). The cries and the music already mark an evolution and a faint.

## 5. How a file gets into the game

After task SFX is merged:

1. Put the file in the sound folder. Task SFX names the folder in docs/AUDIO.md.
2. Open the game with the setting "Sound effects" on. The file plays for the cue in its name.
3. To change the volume, the pitch spread, the shortest gap between two plays or the files of a cue, edit that cue's line in the sound table. No code changes.

A cue with no file is silent. The page that lists the cues shows which ones have no file yet.

## 6. Not wanted

- Music, and anything that changes the music.
- Cries. The game has a recorded cry for each Pokémon.
- Sounds taken from the Pokémon games or from any other product.
- Voices and words.

## 7. Where the numbers come from

- The warning before an attack is 0.06 to 0.14 s (`rules.feel.windup`, `src/rules/defaults.ts`). So a launch sound cannot build up first.
- The quickest main attack repeats 1.6 times a second. A volley fires five shots, one every 1/30 s. So a hit confirm is far shorter than 0.2 s.
- A hit flashes its target for 0.12 s. After a hit on the player, no second hit counts for 0.55 s.
- A beam shows for 0.4 s, a charge lasts 0.24 s, a burst's ring grows for 0.45 s, and a lasting area runs for 1.3 to 3 s (`rules.archetypes`).
- A cry is 0.24 to 1.9 s long. At most three cries play at once, and each lowers the music for its length (docs/AUDIO.md "Cries").
- The names of the cues follow the outcome list of task HF. If HF changes a name, task SFX changes it here.

## 8. Open

- Whether a strong hit is told by a second layer or by a higher pitch: the sound team proposes, and the owner decides by ear.
- Which types come first after the five named above.
- Whether an enemy's hit on another enemy makes a sound. Today the game has one player.
