# SFX: sound effects as data, ready for the owner's sounds

- **Type:** gameplay experiment. The sound effects are behind a setting that is off by default. The task ends "ready to play".
- **Written:** 2027-01-02, main b49e93e.
- **Assumes:** D87; pivot Q51 (only recordings play); D72; D22; the `docs/DESIGN.md` rows "Audio" and "Hit and miss feedback"; HF is merged (the outcome list).
- **Model:** Opus 5.6 at effort high.

**Do not start before** HF is merged. HF merges once, at its end, and holds at least its stage 1. The sounds key on its outcome list.

*Checked against the code by CVR (2027-01-02, main 4ce6efb).*

## Goal

A recording that the owner puts in the sound folder plays for its cue, with no change to code. The owner assigns, replaces and tunes every sound in data.

The owner's words (2027-01-02):
- "Establish a modular, configurable, data-driven sound effects system that allows me to assign, replace, and tune recorded sounds without modifying gameplay code."
- "Use placeholders for now that fit the cries and grounded lore accurate etc, I intend to supply and refine the final sound assets later."
- "Keep sound optional during visual testing. Combat feedback must remain understandable without audio."
- "Do not modify or interfere with music, adaptive scoring, or any related systems."
- Later the same day: "ill just put in sounds my self later but you need to tell me how long each sound needs to be and what kind of sound you need so I can ask my sound design team to make something so make sure the architecture is plug and play pipeline easy to maintain and documented readable for coders etc clean code software etc".

So this task ships no recording. The owner's sound team makes the sounds from docs/SOUND_EFFECTS.md. That file names every cue, its length and its kind.

## What is known

- Every combat sound is silent. The cue methods of `Audio` are empty (`src/audio/audio.ts`: `impact`, `kill`, `hurt`, `guard`, `deflect`, `brace`, `release`, `charge`, `dash`, `jump`, `death`, `enemyShot`, `evolveDone` and the UI cues). The page already calls them (`src/main.ts`, the event handling).
- **`chest()` stands among the cue methods and is music.** It plays the accent of the adaptive score. Leave it as it is.
- **One method serves many events.** `impact` also gets burn and poison, a change of the ground, the tide and deep water. `enemyShot` also gets a throw and a spark. `brace` gets a guarded hit, and also a failed push. `deflect` gets a parry and a shot turned back.
- **The calls do not ask whether the player can see the enemy.** The picture does (`hitFeedbackShown`, `src/render/signalfill.ts`).
- **No event says that the player landed.** The page can see it: `player.grounded` changes from one tick to the next. The rules of play need no change for the cues `land.*`.
- The mixer keeps an Effects bus with its compressor for these sounds (docs/AUDIO.md "Sound effects"). `unlock()` makes the compressor and keeps no reference to it, so nothing can play into it yet. The settings already hold an effects volume and a button "Preview effect", which calls two cue methods.
- **`tests/audio.test.ts` forbids some names and calls:** a file `src/audio/sfx.ts`, an import from `./sfx`, and every oscillator. Choose another name for the module, and leave the test as it is.
- **The build sends every `.mp3` that the code imports to `dist/music/`** (`scripts/build.mjs`). The sounds need a folder and a step of their own.
- **The repository and the site are public.** Everybody can download each recording by itself, and a file stays in the history after it is removed.
- The survivor game had a table of move sounds and rules for many sounds at once (docs/AUDIO.md at the tag `survivor-final`, "Move sounds" and "Swarm mix"). Its sounds were synthesised, and Q51 removed them.
- A sound is not the fastest or the only channel. Wireless headphones delay it by 0.1 to 0.3 s, and a browser starts with its sound suspended (docs/research/combat-visuals-research.md section 10).

## Scope

1. **A sound table in data.** One plain file that the owner edits. For each cue it names the recordings, the volume, the spread of pitch, how many may play at once, the shortest gap between two plays, and the priority.
   - A cue is an outcome of HF's outcome list (a hit by strength, a knock-out, a world hit, a shot that ran out, a swing that struck nothing, a cancelled shot, a hit taken) or one of the existing cue methods.
   - One event plays each cue once. Where an outcome has a cue, it takes the place of the old call for the same event (`impact`, `kill`, `hurt`). The hit confirm and `impact_body` may sound together, as docs/SOUND_EFFECTS.md asks.
   - An attack that struck a Pokémon is not a miss, also when it then meets a wall. The count in HF's end report says so.
   - Damage that no attack made (burn, poison, a hazard) plays no hit cue.
   - A hit on an enemy that the player cannot see makes no sound. Use the same rule as the picture.
   - A row may narrow a cue by the move's type or by the attack kind. A cue with no narrower row plays its general row. A cue with no row plays its files with the default values.
   - In docs/SOUND_EFFECTS.md, `launch.<type>` narrows `launch_shot` and `impact.<type>` narrows `impact_body`. The names differ, so the table says which cue each one narrows.
   - A mistake in the file names its line, as the balance file does (docs/BALANCE_RULES.md). Under `npm run dev`, a saved change is heard without a restart.
2. **A folder for the recordings.** The owner drops a file in. A file whose name starts with a cue's name plays for that cue with the default values, with no edit of the table (`hit_normal_01.wav` plays for `hit_normal`). The table only tunes a cue, or points it at other files. The build writes the recordings beside the page as fetched files, as it does for the music and the cries. They are not part of `dist/index.html`. They get a folder of their own there. That folder joins the lists that know the others: `prune` in `scripts/build.mjs`, the hashed names in `scripts/lib/devserve.mjs`, and the staged files and the file types in `tools/sitecheck.mjs`.
3. **The player.** It fills the existing cue methods from the table and plays on the Effects bus. It loads a recording on first use and never blocks a frame. A sound starts on the frame of its outcome.
4. **Limits for a crowd.** The table's limits hold with 50 Pokémon in a fight: a cap on sounds at once, the gap for each cue, and the priority when the cap is reached.
5. **The setting.** "Sound effects" on or off, in Settings, in the testing panel and in the link. Off by default. The effects volume that exists stays. "Preview effect" also plays while the setting is off, because the player asked for it.
6. **No recording ships with this task.** The cues are those of docs/SOUND_EFFECTS.md, mapped onto HF's outcome list and onto the cue methods. A cue with no file is silent, and the page of item 7 names it as missing. The tests use a short test recording under `tests/fixtures/`, which the build never ships.
   - The table may hold one line of credit for a file. The Credits screen shows it.
7. **A page to listen.** Under `npm run dev`, a list of the cues with a button that plays each one.
8. **Update docs/AUDIO.md** ("Coverage", "Sound effects") and docs/DATA.md section 3 (the row "Sound and input feel"). Write the steps "add a sound", "replace a sound" and "tune a sound" in docs/AUDIO.md and in docs/CUSTOMISING.md. Update docs/SOUND_EFFECTS.md where a cue's name or the folder changed.
9. **Code that the next coder can read.** One module owns the sound effects, behind a small interface: load the table, play a cue, stop everything. No other file knows a file name or a volume. Each exported function says in a short comment what it does and why. Follow the patterns of `src/assets/cries.ts` and of the balance file (`src/rules/balancefile.ts`).

## Out of scope

- **The music.** Do not change `src/audio/adaptive.ts`, `src/audio/adaptive-score.ts`, the music director, `chest()` and the ducking in `src/audio/audio.ts`, or anything under `content/music/`. In `src/audio/audio.ts`, change only the empty cue methods and what gives them the Effects bus. A sound effect never ducks the music. The cries keep their own rules.
- Synthesised sounds (Q51).
- Final sounds: the owner supplies them.
- A sound for every move, and the official move sounds of the games.
- Any change to the rules of play, to the picture, or to the outcome list.
- A picture of a sound for players who cannot hear it. The picture already carries every outcome (HF).

## Data

- **New:** the sound table and the list of recordings, under `content/` (a folder of its own, beside `content/music/` and not inside it). The task adds their row to docs/DATA.md section 3.
- **New:** the setting "Sound effects" (`src/ui/settings.ts`).
- **Touched:** nothing in `src/rules/` that changes play.

## Records to read

- docs/SOUND_EFFECTS.md, all of it; docs/AUDIO.md, all of it; `git show survivor-final:docs/AUDIO.md` "Move sounds" and "Swarm mix".
- docs/research/combat-visuals-research.md sections 1 and 10.
- docs/DATA.md sections 3, 4 and 10; docs/BALANCE_RULES.md (a plain file with live reload, D28).
- docs/tasks/HF.md "The structure" and its record.
- `src/audio/audio.ts`, `src/assets/cries.ts` (loading on first use, the limit on cries), `src/main.ts` (the calls of the cue methods), `scripts/build.mjs` (how the music is written), `tools/audiocheck.mjs`.
- `tests/audio.test.ts`, `tests/adaptive-audio.test.ts`.

## Open questions

- **Decide now:** none. The owner answered on 2027-01-02: the owner's sound team supplies the sounds.
- **Can wait:** which cues get a sound of their own for each type. The table allows it, and the first sounds do not need it.
- **Needs play:** the lines under "What to look for".

## The experiment

- **Hypothesis:** a hit that can be heard is easier to notice and more satisfying, and the owner can change every sound without help.
- **Variants:** sound effects on and off.
- **Flag:** the setting "Sound effects", off by default.
- **What to look for:**
  1. Do you hear a hit and a miss as different, with your eyes off the target?
  2. Does any sound tire you in a long fight, or cover the music or a cry?
  3. Can you replace one sound and change its volume, from the file alone?
- **Decide-by:** two play sessions or 14 days after the first sounds of the owner are in the folder.

## Done when

1. With the setting off, the page fetches no recording and adds no sound node to the Effects bus that exists today, except for "Preview effect". A test proves it.
2. Every file in the folder belongs to a cue of docs/SOUND_EFFECTS.md or to a row of the table, and the page of item 7 names each cue with no file. A test reads the folder, the table and that list.
3. The owner's three actions work with no change to code: assign a recording to a cue, replace a recording, change a volume. The report shows each as steps.
4. With 50 Pokémon in a fight, the number of sounds at once never passes the table's cap. The crowd of `scripts/lib/crowd.ts` gives the fight.
5. The music's level, measured on the Music bus, and its states are the same with the sound effects on and off, in the same replay. `tools/audiocheck.mjs` or the mixer's meters give the numbers.
6. Every replay prints "as recorded".
7. `dist/index.html` stays under its budget. On the staged site, a recording in the folder is fetched and played; a private build with the test recording shows it.
8. HF's pass marks hold with the sound off.
9. One hit plays its hit cue once, and a hit on an enemy that the player cannot see plays none. A test proves both.

## Gate profile

`render`. It holds the page opened from the disk and the staged site, and this task changes what the build writes.

## Stop conditions

- A change to a file of the music would be needed.
- A recording of a third party would be committed.
- A sound would carry something that no feedback row of HF can show. A sound follows the outcome, not HF's switches. So a shot that runs out may be heard while its picture is switched off, and that is no stop. Judge the sounds with HF's signals on.
- A path under `docs/OWNER_PATHS` would change.

F- and D-numbers: take the next free ones across `main` and the branches in flight.

Set the row to its end state on the branch.
