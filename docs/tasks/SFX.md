# SFX: sound effects as data, with placeholder recordings

- **Type:** gameplay experiment. The sound effects are behind a setting that is off by default. The task ends "ready to play".
- **Written:** 2027-01-02, main b49e93e.
- **Assumes:** D87; pivot Q51 (only recordings play); D72; D22; the `docs/DESIGN.md` rows "Audio" and "Hit and miss feedback"; HF stage 1 is merged (the outcome list).
- **Model:** Opus 5.6 at effort high.

**Do not start before** stage 1 of HF is merged. The sounds key on its outcome list.

## Goal

A hit, a miss and a hit taken can be heard. The owner assigns, replaces and tunes every sound in data, with no change to code.

The owner's words (2027-01-02):
- "Establish a modular, configurable, data-driven sound effects system that allows me to assign, replace, and tune recorded sounds without modifying gameplay code."
- "Use placeholders for now that fit the cries and grounded lore accurate etc, I intend to supply and refine the final sound assets later."
- "Keep sound optional during visual testing. Combat feedback must remain understandable without audio."
- "Do not modify or interfere with music, adaptive scoring, or any related systems."

## What is known

- Every combat sound is silent. The cue methods of `Audio` are empty (`src/audio/audio.ts`: `impact`, `kill`, `hurt`, `guard`, `deflect`, `brace`, `release`, `charge`, `dash`, `jump`, `death`, `enemyShot` and the UI cues). The page already calls them (`src/main.ts`, the event handling).
- The mixer keeps an Effects bus with its compressor for these sounds (docs/AUDIO.md "Sound effects"). The settings already hold an effects volume.
- The survivor game had a table of move sounds and rules for many sounds at once (docs/AUDIO.md at the tag `survivor-final`, "Move sounds" and "Swarm mix"). Its sounds were synthesised, and Q51 removed them.
- A sound is not the fastest or the only channel. Wireless headphones delay it by 0.1 to 0.3 s, and a browser starts with its sound suspended (docs/research/combat-visuals-research.md section 10).

## Scope

1. **A sound table in data.** One plain file that the owner edits. For each cue it names the recordings, the volume, the spread of pitch, how many may play at once, the shortest gap between two plays, and the priority.
   - A cue is an outcome of HF's outcome list (a hit by strength, a knock-out, a world hit, a shot that ran out, a swing that struck nothing, a cancelled shot, a hit taken) or one of the existing cue methods.
   - A row may narrow a cue by the move's type or by the attack kind. A cue with no narrower row plays its general row. A cue with no row is silent.
   - A mistake in the file names its line, as the balance file does (docs/BALANCE_RULES.md). Under `npm run dev`, a saved change is heard without a restart.
2. **A folder for the recordings.** The owner drops a file in and names it in the table. The build writes the recordings beside the page as fetched files, as it does for the music and the cries. They are not part of `dist/index.html`.
3. **The player.** It fills the existing cue methods from the table and plays on the Effects bus. It loads a recording on first use and never blocks a frame. A sound starts on the frame of its outcome.
4. **Limits for a crowd.** The table's limits hold with 50 Pokémon in a fight: a cap on sounds at once, the gap for each cue, and the priority when the cap is reached.
5. **The setting.** "Sound effects" on or off, in Settings, in the testing panel and in the link. Off by default. The effects volume that exists stays.
6. **Placeholder recordings** for these cues first: a hit (normal, strong, weak, no effect), a knock-out, a world hit, a swing that struck nothing, a hit taken, a guarded hit, a parry. Then the launch of a shot and of a close attack, if the session allows.
   - Each recording has a line in a list: its source, its licence and the cue it serves. The Credits screen shows what a licence requires.
7. **A page to listen.** Under `npm run dev`, a list of the cues with a button that plays each one.
8. **Update docs/AUDIO.md** ("Coverage", "Sound effects") and docs/DATA.md section 3 (the row "Sound and input feel").

## Out of scope

- **The music.** Do not change `src/audio/adaptive.ts`, `src/audio/adaptive-score.ts`, the music director and the ducking in `src/audio/audio.ts`, or anything under `content/music/`. A sound effect never ducks the music. The cries keep their own rules.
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

- docs/AUDIO.md, all of it; `git show survivor-final:docs/AUDIO.md` "Move sounds" and "Swarm mix".
- docs/research/combat-visuals-research.md sections 1 and 10.
- docs/DATA.md sections 3, 4 and 10; docs/BALANCE_RULES.md (a plain file with live reload, D28).
- docs/tasks/HF.md "The structure" and its record.
- `src/audio/audio.ts`, `src/assets/cries.ts` (loading on first use, the limit on cries), `src/main.ts` (the calls of the cue methods), `scripts/build.mjs` (how the music is written), `tools/audiocheck.mjs`.
- `tests/audio.test.ts`, `tests/adaptive-audio.test.ts`.

## Open questions

- **Decide now: where do the placeholder recordings come from?** Q51 allows recordings only.
  1. Free recordings (a licence that allows use with no fee, such as CC0). The task lists each one with its source and licence, and the owner approves the list before a file is committed. Recommended: it is the only way to real recorded sounds before the owner's own.
  2. Cuts from the cries that the game already has.
  3. The owner brings a first set.
- **Can wait:** which cues get a sound of their own for each type. The table allows it, and the placeholders do not need it.
- **Needs play:** the lines under "What to look for".

## The experiment

- **Hypothesis:** a hit that can be heard is easier to notice and more satisfying, and the owner can change every sound without help.
- **Variants:** sound effects on and off.
- **Flag:** the setting "Sound effects", off by default.
- **What to look for:**
  1. Do you hear a hit and a miss as different, with your eyes off the target?
  2. Does any sound tire you in a long fight, or cover the music or a cry?
  3. Can you replace one sound and change its volume, from the file alone?
- **Decide-by:** two play sessions or 14 days.

## Done when

1. With the setting off, the page fetches no recording and makes no sound node for effects. A test proves it.
2. Every row of the table names a recording that exists, and every recording is in the list with its source and licence. A test reads both.
3. The owner's three actions work with no change to code: assign a recording to a cue, replace a recording, change a volume. The report shows each as steps.
4. With 50 Pokémon in a fight, the number of sounds at once never passes the table's cap. The crowd of `scripts/lib/crowd.ts` gives the fight.
5. The music's level and its states are the same with the sound effects on and off, in the same replay. `tools/audiocheck.mjs` or the mixer's meters give the numbers.
6. Every replay prints "as recorded".
7. `dist/index.html` stays under its budget, and the staged site plays a hit sound.
8. HF's pass marks hold with the sound off.

## Gate profile

`render`. It holds the page opened from the disk and the staged site, and this task changes what the build writes.

## Stop conditions

- A change to a file of the music would be needed.
- A recording's licence is unclear, or asks for more than a credit.
- The owner has not approved the list of placeholder recordings.
- A sound would carry something that the picture does not show.
- A path under `docs/OWNER_PATHS` would change.

F- and D-numbers: take the next free ones across `main` and the branches in flight.

Set the row to its end state on the branch.
