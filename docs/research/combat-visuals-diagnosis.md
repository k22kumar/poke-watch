# Combat visuals: what the game shows today (diagnosis, 2027-01-02)

## 0. What this is

This record says what the game draws, plays and reports when an attack starts, flies, hits, misses or is taken. It is a diagnosis: it designs no fix. Every file reference is for commit 027bab8 of `main`, except the references to `docs/research/combat-visuals-brief.md`, which is newer.

**How it was made.**
- Code reading at 027bab8, and a private build of that commit driven in headless Chromium at 1920 × 1080 (device pixel ratio 1, the WebGPU backend), one tick per frame: 2,240 frames of 22 staged attacks from the game's own camera, and pixel counts on them.
- Node probes that step the real sim (`createRun` and `step`, default rules, `rules.hitBody.shape` = `today`): one press traced tick by tick, held fire on the shipped range, the aim swept past a body.
- A per-frame trace of the page's own loop, with its animation frames on a 60, 120 and 144 Hz timer. The trace, the table of 3.3 and the pixel counts of 4.6 and 5.2 ran on a private build of 9fc0b7e (2026-12-31); the files that draw effects are the same in both commits.
- One early capture, of a Snorlax at 10 m, ran at 1280 × 720 on the WebGL 2 backend. No size in this record comes from it.

**The check.** Two independent checkers re-checked 82 confirmed claims against the code and by running the probes again. 52 held as written, 30 held with a corrected number or line, none was refuted. This record carries the corrected values and the checkers' own findings.

**Status words.** CONFIRMED: read in code (the file and line) or measured (the number, and the method: *probe* = a node probe on the real sim, *capture* = frames of the private build, *trace* = the per-frame trace, *record* = a repository record). PLAUSIBLE: inferred; the line says what would confirm it. UNKNOWN: not established. A status at a heading covers the lines under it, unless a line gives its own.

**Limits.**
- Capture mode is the best case for motion: it draws exactly one tick per frame and has no hit-stop (`src/main.ts:726-750`). It does not draw the crosshair (`src/main.ts:600`); the crosshair's pictures here are the game's own markup for the sim's own state. No real screen was measured: the 120 and 144 Hz results are the page's own loop on a timer in headless Chromium.
- The frames hold game sprites and the probes were scratch scripts. Neither is kept; section 12 says how to make them again.
- The owner's comparison in `docs/tasks/HB-V.md` part B is blind and not finished. Every number here is for today's default hit body, and this record says nothing about the settings of that test.

**Words.** A tick is 1/60 s. The *picture* is a Pokémon's sprite card. The *burst* is the hit's impact sprite (`impact`, `impactBig`). A *shot* is a projectile. The *lens* is the camera's place. *Test B1* is the owner's test of 2027-01-01 (`docs/playtests/2027-01-01-hit-shapes.md:94-105`): Squirtle with Water Gun on left click; a near row that stands (Azurill, Corviknight, Eelektrik, Chandelure, Charmeleon) and a far row that walks; health × 40, no push from shots, the range's three loose rocks removed. Its result in the record: "no verdict". In the table of section 1, rows 1 and 5 quote a playtest record. The words of the other four rows come from the owner's brief (`docs/research/combat-visuals-brief.md:232`, `:234`).

## 1. The short answer

| The owner's word | What was found | Status |
|---|---|---|
| Cannot tell a hit from a miss. "It is sometimes difficult to determine whether an attack successfully hit another Pokémon." (2026-12-17, `docs/playtests/2026-12-17-test-ground.md:102`) | A hit and a near miss show the same shot on the same line for the same 63 frames: the shot does not end at a hit (3.1). Everything that marks a hit is at the target, short, and mostly covered. The burst stands at the body's top centre, behind the target's own picture: none of it showed on Corviknight in B1 (3.2, 3.3). The shot and its trail cover 90 to 96 % of the target while the burst is up (3.4). Nothing changes at the crosshair, nothing is heard, nothing pauses, and no enemy has a health bar (3.5) | CONFIRMED (code, capture, probe). That these are why the owner could not tell: PLAUSIBLE; a B1 page with one cause removed at a time would confirm it |
| "a moving or periodically redrawn circle" | Three things draw it. The Water shot is one still round picture, and its trail is 1 to 6 copies of that picture, made by chance on each drawn frame, each turned differently (4.2). The shot is drawn at the tick's place only: on a 120 Hz screen each place is held for 2 frames, on a 144 Hz screen for 2 or 3, while everything else moves on every frame (4.3). Seen from behind, the shot moves 1.5 to 3.4 px a frame at the target and mostly shrinks (4.4) | CONFIRMED as what is drawn (code, capture, trace). Which of the three the owner means: PLAUSIBLE for each; a page with the trail off, or with the shot drawn between ticks, would tell |
| "stiff" | Every effect is one still picture on a square of fixed size: no frames, no growth, no stretch (4.1). A hit target shows one still hurt picture (3.5). A close attack draws no swing (3.7). No attack has a recovery phase (7.5) | CONFIRMED (code, capture) |
| "pixelated" | Not the render resolution. Pixel art on screen: the bursts (16 × 16 texels, each 5.5 to 22 px wide at 5 to 10 m), the damage numbers (a layer of one third of the resolution) and the Pokémon themselves (by decision D3). Smooth 64 × 64 shots are drawn beside them (5.4, 5.5) | CONFIRMED (code, capture). Which of them the owner means: UNKNOWN |
| Glitchy. "the projectile and the visual effects / visual hit feedback / not really clear seem glitchy" (2027-01-01, `docs/playtests/2027-01-01-hit-shapes.md:102`) | Faults that are on screen: a thin dark line round every shot and particle (5.1); soft effects that fade to a dark ghost (5.2); effects cut by the ground on a straight line and hidden by a wall (5.3); trail copies larger than the shot, and a full-size bubble that leaves the target after a hit (3.4); a fireball whose tail leads (5.6); the player's own Pokémon blinking after it is hit (section 10) | CONFIRMED each (capture, code). Which of them the owner means: UNKNOWN |
| "slow" | From the press to the hit at 9 m: Water Gun 0.38 s, Bubble 0.72 s. Five measured main attacks repeat 0.82 to 1.62 times a second; of the 58 heroes' main attacks none is faster (7.5). A Water Gun stays on screen for 45 frames after its hit (3.1) | CONFIRMED (probe, capture). What the owner calls slow: UNKNOWN |

**Not the cause.**
- Render resolution. Render scale 1 and dynamic resolution off are the defaults (`src/rules/picture.ts:36`). CONFIRMED (code). The owner's saved Display settings were not read: UNKNOWN.
- Hit-stop on the player's own hits. None exists: `hitstop` is emitted only by a parry and by damage to the player (`src/sim/combat.ts:231`, `:253`). CONFIRMED (code; 0 `hitstop` in 10 s of held fire for five heroes, probe).
- Shot speed against sprite size. Water Gun moves 0.58 of its drawn diameter a tick and Bubble 0.27, so consecutive places overlap. CONFIRMED (probe).
- The hit test itself. A shot's whole step is swept forward each tick against every body where it stands in that tick (`src/sim/attacktrace.ts:385-413`); nothing tunnels, and the crosshair's prediction and the attack share one trace. CONFIRMED (code; in the probe's traces every release that the prediction called a hit was one).
- Network. The page runs the sim itself at fixed ticks. `src/` holds no code that talks to another player or to a game server; its only requests load files. CONFIRMED (search).

**Not known.** Which screen, backend and Display settings the owner plays with. Which of 4.2, 4.3 and 4.4 the owner calls redrawn, and which fault the owner calls glitchy. Frame pacing on a real 120 or 144 Hz screen (F187, `docs/ROADMAP.md:3504`, open). Which candidate of 8.4 made the crosshair red for the owner. The effects' GPU cost in play (9.3). Whether B1's private page differed from `main` in anything but the record's list. How much of a hit's flying particles shows past the target's picture, and the burst's visible share from the side.

## 2. Every feedback channel today

CONFIRMED (code at the cited lines) for every row. Sizes in px are from the capture at 1920 × 1080.

| A hit given | What happens | Size and place | Lasts | Code |
|---|---|---|---|---|
| Burst | `impact`, or `impactBig` on a critical or super effective hit | One square that faces the lens, 1 m (big: 2 m), a 16 × 16 pixel-art star. On the target's middle axis, 0.3 m under the top of its hit height, whatever point was touched. 70 px (big: 141 px) wide at 12.5 m from the lens | 0.10 s (big: 0.16 s) of sim time. Drawn for at most 5 frames (big: 9) at 60 Hz, because it is aged once before its first draw; opaque for the first 55 % | `src/render/renderer.ts:354-357`; `src/sim/combat.ts:158`; `src/render/pixelfx.ts:98`, `:106` |
| Particles | 2 of the element's particle kinds (4 on a critical hit). Water: one `drop` at 0.55 size and one `bubble`, the shot's own picture at full size | From the burst's point: ±4 m/s sideways, 2 to 5 m/s up, gravity 14, spin up to 8 rad/s | 0.25 to 0.45 s | `src/render/renderer.ts:358-359` |
| Number | `39` white; `39!` critical, yellow; `39+` super effective, orange; `(39)` resisted, grey | Page text in a pixel font, two sizes only, at any distance: plain and resisted 21 px high (a two-digit number is about 30 px wide), critical and super effective 42 px high (102 to 117 px wide). 0.2 m over the hit height's top, ±0.3 m sideways at random. Numbers do not stack: two hits close in time overlap | 0.75 s of real time; rises 1.6 m/s; blinks for the last 0.2 s. At most 50; above 24 only critical hits and 1 in 5 of the rest | `src/render/renderer.ts:360-365`, `:665-671`; `src/ui/ui.ts:1071-1093`; `src/render/signalfill.ts:169-173` |
| The target's picture | Its hurt picture, mixed 85 % to white: the whole picture, not the place that was hit | | 0.12 s of sim time: 8 frames at 60 Hz | `src/sim/combat.ts:147`; `src/render/renderer.ts:751-754` |
| Push and tint | The kind's `knock` along the shot's heading, from the tick after the hit: 0.61 m for a bolt or an orb, 1.06 m for a strike (off in B1). A coat or an ailment tints the picture afterwards | A push of 0.6 m moved a target 7 px on screen. The wet tint changed 51 % of the target's pixels | push: 90 % within 20 ticks | `src/sim/capabilities.ts:212-217`; `src/render/renderer.ts:736-745` |
| The shot, the crosshair, sound, hit-stop, the camera, an enemy health bar | The shot does not end while it has a pierce left (3.1). The others: none (3.5) | | | `src/sim/attacktrace.ts:408`; `src/main.ts:562-565`; `src/audio/audio.ts:116-122` |

| A miss, or a hit that gives less | Event | What the player gets | Code |
|---|---|---|---|
| The shot ends in the air, at its reach | `shotEnd`, `range` | Nothing. The shot's picture is removed | `src/render/renderer.ts:466-469` |
| The shot meets a wall or the ground | `shotEnd`, `world` | The same `impact` burst as a hit (1 m, 0.10 s) and 3 particles, at the contact point; no number. The surface hides it: none of it showed at a wall, its top half on the ground (5.3) | `src/render/renderer.ts:468` |
| The shot passes beside the target | none | Nothing at the target. The shot flies on to its reach (27.7 m for Water Gun) | probe, capture |
| A close attack meets nothing | the same `cast` | Strike: the same ring and 2 m burst as a hit. Charge: the run only. Cone: the same particles (3.7) | `src/render/renderer.ts:521-534` |
| Resisted by type. An enemy has no guard or block: `enemyGuard` is the Defence or Sp. Defence divisor | `hit` | A normal hit. The number is `(N)` in grey, at the plain size | `src/render/signalfill.ts:170`; `src/ui/ui.ts:1083`; `src/sim/combat.ts:121` |
| Immune by ability (Levitate against Ground, Flash Fire against Fire) | `hit` with amount 0 | The number reads `(1)`, the small burst shows, the picture does not flash | `src/sim/combat.ts:100-105`; `src/render/signalfill.ts:172` |
| Absorbed (Water Absorb, Dry Skin against Water) | none | Nothing is drawn; the ability's name 1 time in 4 when it healed | `src/sim/combat.ts:106-110` |
| The player's shot and an enemy's shot cancel | `block` | A pale ring on the ground, 0.9 m, 0.2 s. The player's shot is removed with no `shotEnd` | `src/sim/capabilities.ts:321`; `src/render/renderer.ts:430` |
| The Pokémon's eye sees less than half of the enemy | `hit` | No burst and no number (the information gate). The white flash stays on the picture where it is drawn | `src/render/renderer.ts:354`; `src/render/signalfill.ts:128` |

**A knock-out.** The last hit's feedback, then the faint clip for 0.55 to 0.6 s (white for the first 0.08 s, dissolving over the last 0.18 s), 5 `dust` and 3 element particles (`src/render/renderer.ts:368-378`, `:772-778`). No text, sound, hit-stop or crosshair change. A knock-out by burn or poison emits `kill` alone.

| A hit taken | What happens | Lasts | Code |
|---|---|---|---|
| Own picture | 90 % white with the hurt picture; not drawn on every other 50 ms (section 10) | flash 0.25 s; blink for the 0.55 s of invulnerability | `src/sim/combat.ts:245-246`; `src/render/renderer.ts:789-793`, `:856` |
| Number, screen edge, HUD bar | `-N` in red at the large size, 2 m over the feet. A red glow at the screen's edge. On the HUD's health bar the lost part stays bright, then shrinks | 0.8 s; 0.18 s | `src/render/renderer.ts:451-453`; `src/ui/ui.ts:611-613`; `src/ui/hudsplit.ts:147-152` |
| Hit-stop and push | The sim runs at 0.08 speed. The Pokémon is pushed 9 m/s away from the attacker | 0.08 s of real time | `src/sim/combat.ts:248-253`; `src/rules/defaults.ts:743`, `:61`; `src/main.ts:646` |
| Camera, sound, the attacker's direction | None. `playerHurt` carries the amount and the player's own place only | | `src/sim/combat.ts:251`; `src/audio/audio.ts:122` |
| Parry; brace | A white ring of 1.6 m for 0.25 s and a hit-stop of 0.05 s; a blue ring of 1.3 m for 0.2 s | | `src/sim/combat.ts:230-237`; `src/render/renderer.ts:470-472`, `:491-493` |

## 3. Why a hit is hard to see, most important first

**3.1 The shot does not end. CONFIRMED (code, probe, capture).**
- A shot ends only on the body that takes its last pierce (`src/sim/attacktrace.ts:408`). A bolt has pierce 2 and an orb pierce 1 (`src/rules/defaults.ts:523`, `:521`); a boomerang passes every body. At a body that a shot passes through, the only event is `hit`. The attacks that pass through: B1's move (Water Gun, a bolt) and the main attack of 17 of the 58 heroes (bolt 10, orb 7); three more main attacks are boomerangs.
- Capture, Water Gun at a target 9 m away: the shot is alive from frame 15 to frame 77 in the hit and in the near miss alike, and ends at its reach (27.7 m) in both, with nothing drawn. The hit is on frame 32; the shot flies on for 45 more frames. Probe, the shipped range, Ember at the first dummy 8 m away: hit at tick 20; the shot's only end picture is where it meets the ground 12.9 m behind the dummy, 32 ticks later. In 20 s, of 22 shot ends 9 were on the world, 10 at reach and 3 on a body.
- One rule, two pictures. After a centred hit the shot that flies on is hidden behind the target's picture from about 5 ticks after the hit: the picture's depth is one footprint nearer the lens, and the shot's sprite tests depth. What stays over the target is trail copies (3.4). So a centred shot looks as if it ended in the target, and an off-centre one visibly flies on.
- Implication: the strongest difference between a hit and a miss, the shot ending, is absent for 17 main attacks; whether a shot passes or stops is the kind's `pierce` value, a rule of play and not only a picture.

**3.2 The hit is reported and drawn at the body's top centre, not at the contact. CONFIRMED (code, probe, capture).**
- `hit` carries the enemy's centre and the top of its hit height (`src/sim/combat.ts:158`). The burst is drawn 0.3 m under that (`src/render/renderer.ts:357`), the number 0.2 m over it.
- Probe, 9 m, today's hit body: from the shot's centre at contact to the drawn burst, sideways and upward, it is 0.01 m (Rattata) to 0.89 m (Corviknight) for a Water Gun aimed at the middle, 0.62 to 1.37 m for a Water Gun at the edge and 0.89 to 1.58 m for a Bubble at the edge. Along the line of fire the burst lies a further 0.38 to 1.54 m deeper, on the body's axis. Capture: the burst opens 67 px from the ball for a grazing Water Gun, 88 px for a grazing Bubble, and 31 px above the ball for a centred hit.
- A shot with pierce 0 (a volley's, a homing one, a drain) is removed in the tick of contact: its last drawn place is 0.09 to 0.34 m short of the contact, and the burst appears 0.87 to 1.12 m from it, most of that in depth (probe, Arm Thrust). A wide shot's damage comes before its picture arrives: Bubble's `hit` lands with the shot's centre 0.67 m before the body's front, 3.4 ticks early; Water Gun's 0.04 m.
- Implication: a burst that is not where the shot was reads as an effect without a cause. The sweep computes each contact's point and normal and drops them (7.2).

**3.3 The target's own picture hides the burst. CONFIRMED (code; capture: the pixels the burst changed with the picture drawn, against the same frame with the Pokémon hidden).** The burst stands on the target's axis. Every Pokémon's picture is drawn one footprint radius nearer the lens (`src/rules/framing.ts:46`; `src/render/three/billboard.ts:84-89`; `src/render/renderer.ts:904-907`) and writes depth; the burst tests depth (`src/render/three/effects.ts:149-156`).

| B1's near row, standing | Small burst shown | Big burst shown | Which applied in B1 (Water Gun) |
|---|---|---|---|
| Corviknight, 10.1 m and 17.5 m from the lens | 0 %, 0 % | 4 %, 5 % | small (a neutral hit): 0 %. Big only on a critical hit, chance 6 % |
| Charmeleon, 9.6 m and 17.0 m | 21 %, 22 % | 61 %, 54 % | big (Fire: every hit is super effective): 54 to 61 % |
| Chandelure, 11.9 m | 27 % | 74 % | big (Fire): 74 % |
| Azurill, 10.4 m and 17.7 m | 36 %, 49 % | 76 %, 76 % | small: 36 to 49 % |
| Eelektrik, 9.9 m | 58 % | 87 % | small: 58 % |

- The range's dummies, 8 and 12 m from the player, small burst (big burst): Snorlax 0.0 and 0.6 % (21.7 and 22.1 %), Gastly 1.3 and 7.6 % (33.8 and 36.4 %), Geodude 35.7 and 38.8 % (67.2 and 69.2 %), Rattata 45.6 and 47.0 % (80.5 and 81.3 %). The same burst moved toward the lens by the footprint shows 41 % on Corviknight and 81 % on Charmeleon; by the footprint and 0.2 m, about all of it on both.
- In B1 the same Water Gun gave different bursts per target, because the burst's size depends only on a critical hit or a type advantage (`src/render/renderer.ts:356`). On Corviknight a hit showed no burst at all.
- The white marks over a hit target's head belong to its hurt picture, not to the burst: they stay when every particle is removed (capture, Snorlax). The hit's particles start at the same hidden point; how much of them shows: UNKNOWN.

**3.4 The shot and its trail cover the target at the hit. CONFIRMED (capture, Water Gun on Charmeleon at 9 m).**
- The shot and its trail cover 52 % of the target's picture on the frame before the hit, and 90 to 96 % for the 8 frames of the hit. The target's 0.12 s white flash lies under the 0.16 s big burst.
- Seen from behind, a trail copy is nearer the lens than the shot, so it is drawn bigger: the largest fully opaque copy was 172 px against the shot's 102 px. On the hit frame 6 copies stand before the target. On a thin target (Eelektrik, 35 px wide) the stack of balls hides the whole target for 7 frames before the hit, and the 70 px burst is behind the copies: the number is the clear cue.
- One of a Water hit's two particles is a full-size `bubble`, the shot's own picture. It flies up and away from the target for about 24 frames and reads as the shot bouncing off.
- Implication: the moment of the hit is the moment the target is least visible.

**3.5 Nothing at the crosshair, no sound, no health bar, no pause, a still hurt picture. CONFIRMED (code, searches, probe).**
- The crosshair reads only `ctx.aim.on` and `ctx.aim.state` (`src/main.ts:562-565`); `src/ui/reticle.ts` has four states and no hit state. `charge`, `release`, `impact`, `kill` and `hurt` are empty sound functions (`src/audio/audio.ts:116-122`). Nothing in `src/render`, `src/ui` or `src/main.ts` reads an enemy's health: in the capture a free Charmeleon lost 24 % of its health (228 to 174) and only the number showed it. The player's own hits emit no `hitstop` and no `shake` (0 of each in 10 s of held fire for five heroes). `shake` has six emitters and no reader; third person never shakes (`src/render/renderer.ts:563-564`; `docs/THIRD_PERSON.md:185-187`).
- The hurt picture is still: the Hurt clip is two frames of the same cell for 237 of the 239 species that have one, and 5 of 244 have none (counted by script in `src/content/art.json`). A hit moves nothing on the target but the push. In B1 (health × 40, no push) the whole sign of a hit was the burst where it showed, the 8-frame white hurt picture, two particles and one number.

**3.6 A hit against a near miss, in pixels. CONFIRMED (capture).** Changed pixels in a 200 × 200 px box round the target, each run against the same staging with no shot. The near miss is aimed 1.06 m beside the target's middle; red ends at 0.96 m.

| Frame | Hit | Near miss | Note |
|---|---|---|---|
| 20 | 4,855 | 4,001 | the shot and its trail only |
| 32 | 19,133 | 7,465 | the hit frame: 48 % of the box |
| 40 | 13,479 | 5,381 | the burst is gone; the number, a particle, the tint |
| 64 | 5,049 | 5,136 | alike again |

- The two differ for about 24 frames (0.4 s) and strongly for 9, by the burst, the number, the white flash under the burst, two particles and a darker target afterwards. They do not differ in what the shot does, at the crosshair, in sound or in the camera. A 0.16 m change of aim (11 px) is the whole difference between the last red aim, which hits, and the near miss.
- The feedback comes 0.38 s after the press at 9 m, and Water Gun fires again every 0.62 s. That this makes it hard to tie a flash to a shot: PLAUSIBLE; a recording of a play session would confirm it.

**3.7 Close attacks draw the same thing hit or miss, or nothing. CONFIRMED (code, capture).**
- Strike. The ring, the 2 m burst and 5 particles come from the `cast` event, which holds no result (`src/render/renderer.ts:521-527`). A Scratch that hits and a Scratch into the air show the same burst for 7 frames; the hit adds the white flash and a number. The burst stands at the blow (0.75 of the way to a target, 0.6 of the range in the open). In a wide target it is behind the target's picture (0.26 m behind on Snorlax); on a narrower one it shows. No swing is drawn.
- Charge. Nothing is drawn for the 1.5 m circle that hurts (`src/render/renderer.ts:982`). All 12 particles of a Tackle's cast were inside the 5 m rule (4.6). At a hit on a target 5 m away every hit particle was inside it too: the white flash and the number were the whole feedback. On a Snorlax at 6 m the burst was queued on 2 of its 6 frames, and there the target's picture hides it. A miss shows the run only.
- Cone, nova, aura. A cone's damage is on the cast tick; none of Dragon Breath's particles was drawn for 7 frames, and they appeared after the target's white flash had ended. The particles, and a nova's or an aura's ring, are drawn from the cast and are the same hit or miss.

**3.8 Hits from elsewhere. CONFIRMED (probe, capture).** On the shipped range a loose cobble lies 0.5 m beside the line from the spawn to the first dummy, inside a shot's swept width. A Bubble pushes it and the cobble hits the dummy: two `hit` events of one shape (208 from the Bubble, 4.9 from the cobble), on later casts the cobble's 3 ticks before the Bubble's. The cobble also spends the Bubble's one pierce, so that Bubble ends on the dummy. A shot that passes through a target also hits whatever stands behind it. After a Bubble Beam on an Eelektrik the wet ground under the target turned yellow with dozens of sparkles 45 frames after the hit: by area far more than the hit's own feedback. `hit` names no move and no maker (7.2), so the picture cannot tell these hits apart.

## 4. Why a shot looks stiff or redrawn

**4.1 One static picture. CONFIRMED (code).** A shot is one sprite of its element's kind on a 1 m square, or a 2 m square when it is hostile, its hit radius is over 0.8 m or it is a lob. It has alpha 1 for its whole life, no frames, no stretch and no change of size (`src/render/renderer.ts:1026-1040`). `leaf`, `star`, `shard` and `metal` spin at 14 rad/s; `fireball` and `wind` take a direction guess; every other kind, `bubble` included, never turns (`:1038-1039`). A particle is one static picture that moves, turns and fades; it is opaque until 45 % of its life is left (`src/render/pixelfx.ts:71-108`).

**4.2 The trail is copies of the shot, made by chance per drawn frame, each turned differently. CONFIRMED (code, capture).**
- The trail particle is the element's third kind. For 8 of 18 elements (Water, Ice, Poison, Ground, Flying, Psychic, Rock, Steel) it is the same kind as the shot (`src/render/pixelart.ts:186-191`; Water at `:187`). `bubble` is drawn at full size and is fully opaque for 0.136 s of its 0.25 s. Fire's trail kind is `ember`, a small spark, and an Ember reads as one thing. A copy is made when `Math.random() < 0.25`, once per drawn frame per shot (`src/render/renderer.ts:1041`): 15 copies a second at 60 frames a second, 36 at 144 (F344, `docs/ROADMAP.md:2330`). A copy stays where it was made and drifts at up to 0.5 m/s. It starts at a random angle and spins at up to 4 rad/s (`src/render/pixelfx.ts:73`), while the Water shot never turns. The bubble's picture has a fixed highlight at its top left (`src/render/fxsmooth.ts:59`), so the overlapping copies show the highlight at different, turning places.
- Capture, Bubble seen from the side: the shot's own place moves 13.0 px on every frame for 86 frames. Each frame shows the shot and 1 to 6 copies (about 4 on average), and the width of the group jumps between 214 and 592 px from frame to frame.
- Implication: a trail made of the shot's own picture cannot be told from the shot.

**4.3 No drawing between ticks. CONFIRMED (code, trace).** The frame loop hands the draw the share of a tick that has passed (`src/main.ts:674`). Enemies are drawn between their last two ticks (`src/render/renderer.ts:729`); the own Pokémon and the camera are carried forward to the frame's moment (`:556`, `:569`). A shot's sprite and halo read the tick's place as it is (`:1040`, `:1057`; the function ends `void alpha`, `:1065`), and the shot pool keeps no previous place (`src/sim/pools.ts:150-175`; the enemy pool does, `:39`). Zones are drawn at the tick's place too (`src/render/renderer.ts:975-991`).

| Screen | Frames | Ticks in a frame | Shot drawn at the same place as the frame before | Frames per drawn place | Own Pokémon held | Walking enemy held |
|---|---|---|---|---|---|---|
| 60 Hz | 600 | 1 in 599 of 599 | 0 of 583 | 1 | 0 of 598 | 0 of 544 |
| 120 Hz | 1,201 | 0 in 600, 1 in 600 | 600 of 1,184 (50.7 %) | 2 | 0 of 1,199 | 0 of 1,100 |
| 144 Hz | 1,441 | 0 in 840, 1 in 600 | 840 of 1,424 (59.0 %) | 2 (359 times), 3 (240 times) | 0 of 1,199 | 0 of 1,322 |

- On a 120 or 144 Hz screen a shot advances 60 times a second (0.200 m a step for Bubble, 0.433 m for Water Gun) while the rest of the picture advances 120 or 144 times; on a 144 Hz screen the pattern is uneven. The records show play at 120 and 144 draws a second (`docs/LOAD_AUDIT.md:365-371`). Which screen B1 ran on: UNKNOWN. That this is what looked redrawn: PLAUSIBLE; a slow-motion capture of a real screen, or a comparison with the shot drawn between ticks, would confirm it. The spike of 2026-12-02 called drawing between ticks "Not a cause" (`docs/spikes/SM-smoothness.md:53-65`); it measured the player's place, at 60 Hz with one tick in every frame.
- A long frame removes the shortest feedback. An effect made by a tick is aged by the whole frame before its first draw (`src/render/renderer.ts:643-646`), and a frame over 83 ms runs 5 ticks and drops the rest (`src/render/hostframe.ts:63-71`). The small burst (0.10 s) never appears in a frame of 100 ms; the big one needs 160 ms. How often a real screen has such a frame: UNKNOWN.
- Hit-stop freezes the player's own shots: when the player is hurt, 0.08 s of real time is 6.4 ms of sim time, less than a tick, while trail copies are still made. On the shipped range it happened 7 times in 20 s at the spawn (Squirtle, probe); B1's first stage had no shooter. Effects run on three clocks (shots on ticks; particles on sim time; rings, ribbons, numbers and the own attack pose on real frame time), which differ only while time is scaled or a frame is long.

**4.4 Seen from behind, the shot shrinks in place. CONFIRMED (capture).** Water Gun moved 24 px on its first frame and 3.4 px a frame at a target 12.6 m from the lens; Bubble 13 px, falling to 1.5 px. Over the 17 frames to a target 9 m away the shot travels 175 px up the screen and its square shrinks from 205 px to 76 px. No stretch or streak carries the speed. That this reads as a circle redrawn smaller: PLAUSIBLE.

**4.5 The launch is hidden. CONFIRMED (capture, code).** The shot starts at the mouth, and the own picture's depth is one footprint nearer the lens, so the ball rises out from behind the own Pokémon's head over about 6 frames. A shot moves one step in the tick it is made (`src/sim/run.ts:63`): Water Gun is first drawn 0.43 m past its origin, and at 1.2 m the hit is in the cast tick, before the shot was ever drawn. A volley's shots 2 to 5 emit no event, so they have no launch flash, and each strays by up to ±12.6° (`src/sim/moves.ts:822-832`).

**4.6 The 5 m rule. CONFIRMED (code, capture).**
- Every particle nearer than 5 m to the lens is skipped, with no fade (`src/render/pixelfx.ts:105`). Measured: 0 px of a burst at 2, 3, 4 and 4.9 m; 16,629 px at 5.1 m. Shots, halos, ribbons and ground marks are not under the rule. Lens to the own feet: Caterpie 2.95 m, Charmander 3.63 m, Squirtle 3.95 m, Totodile 4.12 m, Blastoise 6.10 m, Tauros 6.39 m.
- So for small and medium heroes the game never draws: the launch flash of an aimed attack and its three particles; a charge's and a buff's particles; dash and jump dust; a cone's particles until each has left the 5 m sphere; a shot's trail for about its first 1.3 m; a burst on a target within 1.3 m (Squirtle) to 2.2 m (Caterpie) ahead. Tauros and Blastoise stand outside the sphere.

## 5. Why effects look dirty or pixelated

**5.1 The outline pass draws a line round every effect. CONFIRMED (capture, code).**
- Every shot carries a thin dark ring the size of its halo: 1.9 m across for Water Gun, 3.3 m for Bubble. The ring was on 194 of 211 samples at the halo's radius, and on 0 of 211 with `?ink=0`. Near the ground it is a dome with a flat bottom. Mechanism: the scene pass writes a normal target for the ink pass (`src/render/three/passes.ts:146`). Every blended effect material writes into it, so the ink pass (`:48-80`) finds an edge where the effect's pixels end. Each smooth sprite gets the line, and the line does not fade with the sprite: a bubble at alpha 0.1 over grass has an edge 22 of 255 darker with ink on, and 7.6 with `?ink=0`.
- Implication: the ring is the world's outline applied to an effect, not part of any effect's picture.

**5.2 Soft effects are multiplied by their alpha twice. CONFIRMED (the package's source, capture).**
- The project's shaders return colour already multiplied by alpha (`src/render/three/effects.ts:143`, `:196`, `:220`) and set `premultipliedAlpha` (`:180`). three 0.187.0 multiplies a material with that flag by its alpha again (its `NodeMaterial.js:1206-1222`).
- One sprite alone against the sky, anti-aliasing off: of the pixels a white or glowing sprite changed, 20 to 59 % became darker in all three channels (by at most 18 of 255), which white laid over a pixel cannot do. The halo at a player's shot's alpha (0.22) darkens 55 % of its pixels and brightens by at most 7 of 255, where the written maths gives 48. The sprites measured the same on both backends.
- It acts on the whole sprite during every particle's fade, the last 45 % of its life: colour falls with alpha squared while cover falls with alpha. Trail copies and hit particles fade to a dark ghost, not to clear: with ink off, a light blue bubble at alpha 0.1 darkens the grass under it by 6.8 of 255. With 5.1, a player's shot's halo adds almost no light and shows mainly as the dark ring.

**5.3 The ground and walls cut effects. CONFIRMED (capture).**
- Effect squares test depth against the world. A burst on the ground shows its top half only, cut on a straight line; the shot and its ring are cut the same way. A Bubble sinks into the grass as it flies: its centre falls from 0.65 m to 0.08 m above the ground. About half of a small burst on Azurill is under the ground: its centre is 0.31 m over the feet and the square is 1 m.
- At a wall none of the burst showed. The shot is gone at once and two trail copies fade at the crosshair for 12 frames, so a wall hit and a shot at the end of its reach look alike. Cause: PLAUSIBLE, the square is centred on the contact point, so the wall's face hides it; reading back the depth would confirm it.

**5.4 Two art resolutions in one effect. CONFIRMED (code, capture).** Every shot and particle comes from the smooth atlas (64 × 64 cells, filtered). The bursts, and so the launch flash and the wall puff, and the loose rocks come from the pixel atlas (16 × 16 cells, nearest, texels under alpha 0.5 cut away) (`src/render/three/effects.ts:149-155`, `:162-174`; `src/render/pixelfx.ts:93-99`). At 5, 10 and 20 m from the lens one texel of a small burst is 11.0, 5.5 and 2.75 px wide, of a big burst 22.0, 11.0 and 5.5 px, and of a smooth shot 2.75, 1.38 and 0.69 px; at device pixel ratio 2 every figure doubles. A shot 4.1 to 4.9 m from the lens has soft texels of 3.4 to 2.8 px, beside bursts whose texels are hard squares. The burst fades by a smooth alpha on a hard-edged sprite: in its last frames it is a blocky olive shape.

**5.5 The numbers' layer. CONFIRMED (code, capture).** Numbers are drawn on a page canvas of 400 lines, stretched by a whole number with `image-rendering: pixelated` (`src/render/renderer.ts:53`; `src/ui/ui.ts:1071-1093`): 640 × 360 stretched 3 times at 1080p. A number's place is rounded to that canvas, so it moves in steps of 3 px. It blinks at 15 Hz in its last 0.2 s.

**5.6 The fireball's tail. CONFIRMED (capture, code).** For a shot that flies away from the lens the tail points up and to the right, ahead of the ball. The cell paints the ball at (9, 9) and the tail at (3, 4) (`src/render/fxsmooth.ts:56`), and the turn is a screen-space guess plus π (`src/render/renderer.ts:1034-1039`). The guess carries the sine of the view pitch, so it flips when the pitch crosses level: CONFIRMED in code, not captured.

**5.7 The scale keyed by sprite kind. CONFIRMED (code).** The 0.55 scale for weather and air particles is picked by the sprite's kind, not by its source (`src/render/pixelfx.ts:40`, `:106`; `src/render/renderer.ts:646`). Combat particles that share a kind with weather are drawn at 55 %, for example Water's `drop`, Electric's `spark`, Ice's `snow`, Ghost's `wisp`, Fire's `ember`, and the `dust` of Normal, Ground, Rock and Fighting hits. A Water hit throws one 0.55 m drop and one full-size copy of the shot.

## 6. Drawn size against damaging size

The owner has ruled on this. D70 item 2 (2026-12-31, `docs/tasks/TW4.md:186-191`): "Keep the effective collision volume consistent with the attack's visual representation." and "Make the shot's appearance match that behaviour as closely as practical." The projectile task TW5 owns it, with continuous shot movement and ground effects (`docs/ROADMAP.md:153`, `:1328-1331`). CONFIRMED (record).

**6.1 Shots. CONFIRMED (code; the painted part of each sprite cell measured from the atlas).** Drawn radius is the painted part, doubled on a 2 m square. Hit radius is the radius the flight sweeps with; the target's own body adds to it.

| Shot | Sprite | Drawn radius (m) | Hit radius (m) | Drawn / hit |
|---|---|---|---|---|
| Water Gun (bolt, Water) | `bubble` | 0.376 | 0.4 | 0.94 |
| Ember (bolt, Fire) | `fireball` | 0.36 by area; 0.51 to the tail's tip | 0.4 | 0.90 |
| Bubble, Water Pulse (orb, Water); Confusion, Psychic (orb) | `bubble`; `psi` | 0.376 | 0.7 | 0.54 |
| Other orbs (11 groups); other bolts (7 groups) | by element | 0.19 to 0.36; 0.19 to 0.35 | 0.7; 0.4 | 0.27 to 0.51; 0.47 to 0.88 |
| Homing (8 groups); drain (6 groups) | by element | 0.19 to 0.38 | 0.55; 0.6 | 0.34 to 0.68; 0.31 to 0.63 |
| Barrage (8 groups) | by element | 0.19 to 0.36 | 0.35 | 0.53 to 1.02 |
| Boomerang (Razor Leaf) | `leaf` on a 2 m square | 0.48 by area | 0.9 | 0.54 |
| Lob, in flight | by element, 2 m square | 0.37 to 0.69 | it bursts over 3.0 | 0.12 to 0.23 |
| Enemy shot | by element, 2 m square | 0.38 to 0.75 | 0.45 | 0.8 to 1.7: larger than what hurts for round sprites |

- The drawn size is one of two and never reads the hit radius (`src/render/renderer.ts:1032`, `:1040`). Water Gun and Bubble draw the same 0.75 m ball; Bubble's hit volume is 1.4 m wide and as tall (`src/sim/spatial.ts:331`). Only the halo follows the hit radius: its half-width is 0.94 m for Water Gun and 1.64 m for Bubble (`src/render/renderer.ts:1054-1057`), at alpha 0.22. At the true hit radius its alpha is about 0.06, and 5.2 removes most of its light.
- Probe and capture, today's hit body: a Bubble aimed 0.94 m beside Azurill's centre (body radius 0.32 m) hits. The crosshair stays red until the aim is 1.26 m from a Charmeleon's middle with Bubble and 0.96 m with Water Gun. When Bubble's hit lands, its painted edge is 0.32 m short of the target's body; Water Gun's 0.02 m.

**6.2 Everything else. CONFIRMED (code; capture as in 3.7).** The hit burst's own place is 3.2.

| Attack | Drawn | What hurts | Drawn against what hurts |
|---|---|---|---|
| Strike | a ground ring to 1.7 m; a 2 m burst at the blow | a ball of 1.9 m at the blow | ring 0.89 of the radius; nothing for the swing |
| Charge | nothing for the zone | a circle of 1.5 m riding on the Pokémon for 0.29 s, and the body's touch | nothing drawn for a region that hurts |
| Cone | particles within ±0.8 rad that fly 1.8 to 4.7 m | ±0.9 rad, 7 m | reach 0.25 to 0.67, angle 0.89 |
| Beam | a band of half-width 1.08 m, its brightness falling in a line to 0 at the edge; the length is exact | 0.9 m round the core | outer edge 1.2; the part at half brightness or more 0.6 |
| Chain | a ribbon of half-width 0.22 m to each struck target's middle | first target within 0.4 m of the line; jumps within 6 m | the struck targets are shown; the jump range is not |
| Nova; aura; spin, vortex, trap, trail; meteor; a lob's landing | a ring or ground mark of the zone's own radius | the same | 1.0 in size. Nothing falls for a meteor; a lob has no mark before it lands |
| Smite | a ring of 2.4 m | 1.8 m | 1.33 (no move uses it) |

**6.3 The timing gaps. CONFIRMED (code, capture).** A cone's picture comes after its damage: the damage is on the cast tick, and the first particle of a small hero's cone was drawn 7 frames later, after the target's white flash had ended. A nova's ring arrives after its damage: the damage is on the cast tick over the whole 4.8 m, and the ring reaches 4.8 m 0.45 s later (`src/sim/moves.ts:627-637`; `src/render/renderer.ts:994-1002`). A strike's ring grows for 0.18 s after its damage in the same way, and a lob's ring is drawn only after its blast.

## 7. What the rules of play report

CONFIRMED (code: the event union is `src/sim/types.ts:293-367`; probes for the counts). An event lives for one tick.

**7.1 The events an attack emits, and the moments that emit none.**

| Moment | Event and what it carries | Emitter |
|---|---|---|
| The button is accepted; the wind-up starts | `windup`: kind, element, slot, the rule's length, the ground aim, the move | `src/sim/moves.ts:952` |
| Release | `cast`: kind, element, the player's place, where it is aimed, the move. An aimed kind adds `o`: the origin, the aim point, what the crosshair was on, and the attack check's answer at the release | `src/sim/moves.ts:366-369`, `:383-387` |
| A beam, a chain, an area | `beam` (both ends, width, why it ended, how many bodies it hurt); `chain` (its points); `ring` (a nova, a lob's landing, a meteor's blast); `telegraph` (a meteor); `smite` | `src/sim/types.ts:312-322` |
| Damage to an enemy; a knock-out | `hit` (7.2); `kill`: place, species, the fallen Pokémon's first type | `src/sim/combat.ts:158`, `:193` |
| An aimed shot ended | `shotEnd`: why (`world`, `actor`, `range`), what it ended on, the shot's centre there, element. No surface normal | `src/sim/effects.ts:146` |
| The player is hurt, or guards | `playerHurt`, `shake`, `hitstop`; `parry`, `brace` | `src/sim/combat.ts:230-253` |

No event exists for: a shot that is made (one `cast` stands for a whole fan, and a volley's shots 2 to 5 emit nothing: one `cast` for five shots, probe); a shot that passes through a body (only the `hit`), or through a target in its first 0.25 s (`src/sim/spatial.ts:262`); the end of an out-and-back shot that came home, of a lob, of an orbit ball, of any shot from input without the crosshair's ray, and of an enemy's shot; a strike, cone, chain or area that ended without a hit, and the end of a zone; a status applied (the picture tints the body from the pool's timers); a near miss; an enemy's block (no such rule exists); a hit that the player's invulnerability ignored. `shotEnd` has one reader, which draws only `world`. `shake` has no reader.

**7.2 What a hit event carries and lacks.**

| Needed for feedback | In `hit` today | Where the knowledge stops |
|---|---|---|
| The contact point | No: the body's centre and the top of its hit height | The sweep computes each contact's point and normal (`src/sim/spatial.ts:181-192`); the flight hands on only what was touched (`src/sim/attacktrace.ts:407`) |
| The direction or normal | No, in no event | The knock direction goes into the push and stops there (`src/sim/combat.ts:152`) |
| The damage | Yes: the amount after every multiplier, critical, effectiveness. Not: health left, whether it was lethal | |
| The move | No, nor in `kill`, `shotEnd`, `beam`, `chain`, `ring`, `playerHurt` | A shot or a zone reports its source as the literal `'fx'` (`src/sim/effects.ts:88`) |
| The maker | No event names who attacked | A hostile shot knows its shooter's species and passes it to the death recap only |

**7.3 What the picture already receives and never reads. CONFIRMED (search of `src/render`, `src/ui`, `src/main.ts`, `src/audio`).**
- The cast's answer from the attack check: `cast.o.state`, `o.kind` and `o.id` (`src/sim/types.ts:299`). The renderer reads only the origin `o.o` (`src/render/renderer.ts:517`). A beam's hit list: `beam.hits` is never read, and `beam.why` is read only to draw a puff where the beam met cover (`:395`).
- The same-tick `hit` events of an instant attack: a strike that hits emits `hit` and then `cast` in one tick; one that misses emits the same `cast` alone (probe). The crosshair's own facts: the list of enemies the attack would hit, the blocked share and the point where a blocked attack stops (`src/sim/attackcheck.ts:29-38`); the page reads the state alone (`src/main.ts:565`).
- Implication: hit against miss for a strike, cone, chain or beam has facts to read today; what is missing is one explicit end signal, a contact point, the move and the maker.

**7.4 The 23 kinds.** Rows: `src/rules/defaults.ts:517-541`. Code: `src/sim/moves.ts:390-790`, `src/render/renderer.ts:380-546`. Wind-up in ticks: measured for strike, orb, bolt, barrage and chain, computed for the rest. A "launch flash" is a 1 m `impact` for 0.08 s and 3 particles at the origin (4.6 hides it for small heroes). No move is an orbit, a smite or a trap today (census of the 399 moves).

| Kind | Wind-up | What hurts | What is drawn |
|---|---|---|---|
| strike | 7 | on the release tick, a ball of radius 1.9 m on the attack's line: at 0.75 of the way to the body under the crosshair, else 2.76 m ahead | launch flash; a ring to 1.7 m; a 2 m burst; 5 particles. No swing |
| dash | 4 | the body charges 5.76 m in 0.24 s; a circle of 1.5 m rides on it, asked every 0.08 s, and the body's touch counts; each Pokémon once | launch flash; 8 particles; the own picture moves. Nothing for the circle |
| orb, bolt, boomerang | 6, 5, 5 | a swept shot. Orb: radius 0.7 m, pierce 1, 12 m/s. Bolt: 0.4 m, pierce 2, 26 m/s. Boomerang: 0.9 m, every body, the same body again after 0.45 s, out at 16 m/s and back | launch flash; one sprite on a 1 m square (boomerang: 2 m) |
| homing, drain | 5, 5 | a swept shot that steers, pierce 0. Homing: radius 0.55 m, 13 m/s and faster with age. Drain: 0.6 m, 12 m/s, heals 35 % of the damage | launch flash; one sprite on a 1 m square |
| barrage | 5 | 5 shots, one every 2 ticks: radius 0.35 m, pierce 0, 22 m/s; shots 2 to 5 stray by up to ±0.22 rad | 5 sprites; a launch flash for the first only |
| lob, meteor | 7, 9 | a blast on the ground. Lob: nothing in flight, then a circle of 3 m where it lands. Meteor: a warning of 0.65 s, then a circle of 3.4 m | lob: one sprite on a 2 m square on an arc 4.5 m high, a ring after it lands. Meteor: a warning mark, then a ring; nothing falls |
| beam, chain | 8, 8 | instant. Beam: a band of half-width 0.9 m round a core ray of 15 m, every body the core can see. Chain: the first body within 0.4 m of the line up to 13 m, then up to 4 more within 6 m each | launch flash. Beam: a ribbon for 0.4 s, 12 particles, a puff at cover. Chain: per link 3 jagged ribbon pieces for 0.22 s |
| cone | 7 | instant: half-angle 0.9 rad, reach 7 m | launch flash; 22 particles from the origin |
| nova, aura, spin | 7, 7, 5 | round the player. Nova: instant, 4.8 m. Aura: instant, 3.0 m. Spin: a zone of 2.8 m on the body for 1.3 s, damage every 0.2 s | nova: a ring that grows to 4.8 m in 0.45 s. Aura: a ring of 3 m for 0.3 s, 5 particles. Spin: a swirl under the Pokémon |
| vortex, trap, trail | 8, 7, 4 | a zone on the ground. Vortex: 3.6 m for 2.6 s, damage every 0.3 s, pulls. Trap: 3.0 m for 3 s, every 0.5 s, roots. Trail: 1.5 m, dropped at the feet every 0.22 s for 2.5 s | vortex: launch flash, a swirl. Trap: a green swirl. Trail: a soft disc per zone |
| orbit, smite | 7, 8 | orbit: 3 balls of radius 0.8 m, 2.8 m out, for 3.2 s. Smite: the enemy with most health within 7 m of the aim, and a circle of 1.8 m round it | orbit: 3 shot sprites. Smite: a ribbon 14 m tall and a ring of 2.4 m |
| buff, weather | 8, 8 | no damage | 20 rising particles; rain while the weather is Water |

**7.5 No recovery phase, and the wind-up lengths.**
- The phases are accept, wind-up, release, travel or a zone's life, cooldown. No kind has a recovery phase: the one field that could hold the player after a release (`MoveSpec.selfRoot`, `src/sim/types.ts:96`) is never set. The wind-up does not root or slow the player, and nothing is drawn during it but the own Pokémon's attack pose. Wind-up rules are 0.06 to 0.14 s (`src/rules/defaults.ts:749`). The real length is the rule rounded up to ticks, and 0.10 s lasts 7 ticks. The `windup` event carries the rule, not the real length. The wind-up is refunded from the cooldown (`src/sim/moves.ts:928`).
- Ticks between casts with the button held: Ember 37 (1.62 a second), Vine Whip 45, Bubble 52, Arm Thrust 62 (5 shots), Thunder Shock 73 (0.82 a second). The 58 heroes' main attacks by kind: strike 17, dash 12, bolt 10, orb 7, boomerang 3, nova 3, chain 2, barrage 1, homing 1, lob 1, cone 1. A shot's reach is not its row's `range` but `range × 1.25 + speed × 0.2` (`src/sim/aim.ts:88-90`): 27.7 m for Water Gun, 22.4 m for Bubble.

## 8. The crosshair as built

**8.1 States and shapes. CONFIRMED (code, capture).** The crosshair is page markup at the exact centre of the view, in a box of `max(30px, 4.6vh)`: 49.7 px at 1080p (`src/ui/reticle.ts:18-39`). Every line has a dark edge, and every state has a centre dot. The shapes are placeholders until the owner's design (TW7). On a red target (Charmeleon) the red ring is hard to see and its dark edge carries it: a judgement on the frames.

| State | Shape | Colour | When (`src/sim/attackcheck.ts:39-41`) |
|---|---|---|---|
| `plain` | a whole ring, 24.8 px across (2.3 % of the screen's height) | white | everything else: empty space, a wall aimed at, a shot that passes, a move with no aimed path |
| `target` | a smaller ring, 16.6 px, and four ticks that point in (35 px tip to tip) | red `#ff5a4a` | the attack would hit at least one enemy that counts |
| `blocked` | four arcs of an open ring and a diagonal bar | white | no such enemy, and at least half of the attack's paths stop short of the aim |
| `far` | the plain ring at 55 % opacity | white | no such enemy, and the one under the crosshair is past the move's reach |

**8.2 Exactly when it is red. CONFIRMED (code).** On every tick the sim resolves the aim of the move the player is about to use (the one winding up, else a queued press, else the held button that is ready soonest, else the main attack) and follows the real attack (`src/sim/moves.ts:973-989`). Red is "the list of hits is not empty" (`src/sim/attackcheck.ts:39`). The attack is followed from the Pokémon's own origin, not from the lens, along the launch to the aim point on the crosshair's line, with the shot's whole width, its reach, its pierce and the world in the way (`src/sim/attacktrace.ts:79-82`, `:678-685`). It is followed against every enemy where it stands on this tick, counting only an enemy that can be hurt and that the Pokémon's eye and the lens both see a point of.

So red means: the next attack, as wide as it is, from the Pokémon, would touch a visible enemy that does not move. It does not mean that the crosshair is on an enemy. This is D81 (2027-01-01, `docs/ROADMAP.md:1499-1507`): "I want the reticle to indicate whether the selected attack could hit a visible enemy along its actual resolved trajectory, assuming the enemy remains in its current position. Include valid grazing hits and hits on appendages." The shown state lags: it is read before the frame's ticks (`src/main.ts:638` against `:655`), so it is one frame old, and a state stays 0.06 s after the aim has left it (`src/ui/reticle.ts:43-60`).

**8.3 Why it can be red beside the picture.**

| Cause | Size | Status |
|---|---|---|
| The shot's width | Red reaches one shot radius beside the hit body: 0.40 m with Water Gun, 0.70 m with Bubble, with no gap. On screen at 10 m: 2.4 % of the height (Water Gun) and 4.3 % (Bubble); at 5 m: 3.9 % and 6.8 %; about 5 % at 3 m (Water Gun). The plain ring is 2.3 % across. Today's hit body is an upright cylinder (`src/rules/defaults.ts:316-320`), so red also shows where the picture has no pixel inside the cylinder | CONFIRMED (probe, today's hit body; code) |
| Over the head, more | 0.43 to 0.59 m with Water Gun and 0.75 to 0.96 m with Bubble: the shot rises from the mouth, so it meets the body's front lower than the crosshair's point. | CONFIRMED (probe, today's hit body) |
| The record's measurement | Up to 5.7 % of the screen's height for Corviknight and Charmeleon at 3, 5, 8 and 12 m, standing still (`docs/playtests/2027-01-01-hit-shapes.md:111-113`). The shot's radius alone gives about 5 % at 3 m, so the two agree | CONFIRMED (record) |

**8.4 Red during movement while not targeting anything: the candidates.** The owner (2027-01-01, `docs/playtests/2027-01-01-hit-shapes.md:102`): "sometimes during movement not sure which one but the reticule would turn into the hitttable one even though it looks like im not targeting anything". Which candidate the owner saw: UNKNOWN. A trace of the crosshair's state, its hit list and the view, recorded while the owner plays, would settle it.

| # | Candidate | Measured size | Status as a mechanism |
|---|---|---|---|
| 1 | The shot's width, swept past a body while strafing | the sim's state is red from 0.40 m before the body's edge | CONFIRMED (probe) |
| 2 | The hold and the frame of lag. A red of one tick is shown for at least 0.06 s | strafing at 5.75 m/s past a body 10 m away, the view not turned: the crosshair still shows red until its line is 0.70 m past the body's edge with Water Gun (4.3 % of the height) and 1.08 m with Bubble (6.6 %); 0.78 m at 144 frames a second. It turns red about 0.10 m late on the way in | CONFIRMED (probe, code) |
| 3 | An enemy walks into the shot's path. The prediction asks again on every tick, so a walking enemy turns a still crosshair red. B1's far row walked from side to side | by rule | CONFIRMED as a rule (code); PLAUSIBLE as what the owner saw |
| 4 | A nearer enemy takes the shot. The shot leaves the mouth, under the crosshair's line. B1 had a near row and a far row | with the crosshair on a far enemy and its line 0.13 to 0.47 m over a near one's head, both are hit. With nothing behind, the crosshair is red up to 0.6 m over the near one's head (5.8 % of the height) | CONFIRMED (probe); D81's amendment makes it intended (`docs/ROADMAP.md:1507`) |
| 5 | Own movement changes the origin or the prediction | sideways at most 0.096 m off the crosshair's line while strafing (0.032 m at 144 frames a second); in a jump the origin is 0.71 to 1.26 m under the line (0.89 m at rest). A charge's prediction copies the Pokémon's own velocity (`src/sim/attacktrace.ts:598`), only while a charge is the move in use; B1 fired Water Gun | CONFIRMED (probe, code), and small |
| 6 | The origin snaps at a wall. A wall between the body's middle line and the origin puts the origin back on the middle line (`src/sim/aim.ts:141`); a solid overhead pulls it down (`:134-137`). The owner was "alongside wall edge" | not measured | CONFIRMED (code); its size UNKNOWN |
| 7 | Red while nothing of the Pokémon is drawn, at a wall's corner | with today's hit body: none of 768 aims at one corner. The rest is in F389 (`docs/ROADMAP.md:2167`) | CONFIRMED (record) |

**8.5 Nothing shows which Pokémon red means. CONFIRMED (search).** The sim writes the list of enemies the attack would hit. Nothing in `src/render`, `src/ui`, `src/main.ts` or `src/audio` reads it. There is no outline, bracket, ring or name on the enemy; the only enemy mark tied to a cast is the aim-assist ring for stick and touch (`src/render/renderer.ts:384`). The code's note: "no aim preview [...] the crosshair alone carries the shot's feedback" (`src/render/signalfill.ts:100-101`).

**8.6 The shot's line against the crosshair's line. CONFIRMED (probe).** Every bolt and orb leaves the mouth, with no side offset, so the shot's line differs from the crosshair's line in height only, and nothing shows it but the shot. Squirtle (small, 0.91 m tall): the mouth is 0.66 m up and 0.28 m ahead, the lens 3.35 to 3.41 m behind, and the origin lies 0.85 to 1.15 m under the crosshair's line. Feraligatr (large, 2.29 m): 1.65 m up and 0.62 m ahead, the lens 5.9 to 6.5 m behind, the origin 1.26 to 2.68 m under the line. The two lines meet only at the aim point. The first table is the crosshair on an enemy 10 m away: the lines meet at that enemy. The second is the crosshair on a point with no enemy near it: the aim point is what the crosshair rests on.

| On an enemy 10 m away, the shot runs under the line by | at 1 m | at 3 m | at 5 m | at 8 m | Lower than 0.61 m (an Azurill's height) | Lower than 1.28 m (a Charmeleon's height) |
|---|---|---|---|---|---|---|
| Squirtle (origin 0.89 m under the line) | 0.80 m | 0.62 m | 0.45 m | 0.18 m | nearer than 3.1 m | never |
| Feraligatr (origin 2.68 m under) | 2.41 m | 1.88 m | 1.34 m | 0.54 m | nearer than 7.7 m | nearer than 5.2 m |

| On a point, the shot passes under it by | Squirtle | Feraligatr |
|---|---|---|
| 0.5 m up, 3 to 20 m ahead | 0.28 to 0.34 m (4.2 % of the screen's height at 3 m, 1.0 % at 20 m) | 0.26 to 0.33 m |
| 1.5 m up, 10 m ahead | 0.75 m (4.6 %) | 0.88 m (4.3 %) |
| 3 m up, 10 m ahead (open sky behind) | 0.98 m (5.9 %) | 1.67 m (8.2 %) |

## 9. The rendering stack

**9.1 What it is. CONFIRMED (code).**
- three 0.187.0, pinned exactly, with no other render dependency (`package.json:25`, `:33`). One renderer class: WebGPU where the browser has it, else its own WebGL 2 backend (`src/render/three/backend.ts:20-26`). Every material is a TSL node material, and the same node graph runs on both backends. Defaults: render scale 1, anti-aliasing Automatic (MSAA on WebGPU, FXAA on WebGL 2), dynamic resolution off (`src/rules/picture.ts:36`).
- The frame (`src/render/three/passes.ts`): a depth pre-pass of the world's solid meshes; the scene pass (half-float colour, a normal target for ink, 4 samples with MSAA); `ink`; the output with no tone mapping, so a value over 1 clips; grading; the own silhouette; FXAA or SMAA when chosen; the signal scene over the graded frame. `bloom` is wired and off (`src/rules/styles/profiles.ts:174`).
- Effects are five instance lists drawn as instanced squares: ground marks, top marks, effect sprites, halos, ribbons. Measured: a frame on the range is 70 draw calls, 74 with a halo and a ribbon; each effect mesh costs 2. The one hard cap is 2,500 particles (`src/render/pixelfx.ts:72`). A material can read one depth texture today, the world's pre-pass with no Pokémon in it; the pictures read it, the effect materials do not (`src/render/three/effects.ts:22-25`).

**9.2 The budget and its newest recorded readings. CONFIRMED (record).**

| What | Number | Source |
|---|---|---|
| The rule and its shares | WebGL 2, 1920 × 1080, pixel ratio 1: GPU time ≤ 4.0 ms p95 on the reference machine. Terrain 1.28, actors 0.96, effects 0.64, shadows 0.64, post 0.48 ms | `docs/RENDER3D.md:286-290`; `src/rules/styles/budgets.ts:10-14` |
| Particle cards | ≤ 1,000 cards about 1.2 m across within 12 m of the lens: +0.25 ms p95 on WebGL 2, +0.5 on WebGPU. "Overdraw, not count, is the cost" | `docs/RENDER3D.md:297` |
| Gate `gpu-release`, 2026-12-31 | 1.99 to 2.63 ms on a quiet machine; 1.87 to 9.04 ms beside other work | `docs/tasks/QM7.md:100-116` |
| Headroom in the judged case | 4.0 − (1.99 to 2.63) = 1.4 to 2.0 ms p95 | arithmetic on the record |
| A 120 Hz screen at its full resolution, 2026-12-20 | WebGPU p95 10.70 ms, then 7.19 ms, against 8.3 ms a frame; WebGL 2 5.75 and 5.74 ms. That frames miss there: PLAUSIBLE (the runs were paced at 60 Hz) | `docs/tasks/TW2.md:235-248`; `docs/tasks/TW2-P.md:157-160` |

**9.3 No gate measures an effect in play. CONFIRMED (code; the gate's set-up replayed).** The gate's page runs with `speed=0` (`tools/gpugate.mjs:34`), so the sim does not step: no shot flies and no combat particle is made. Its frozen scene holds 0 shots, 0 halos, 0 ribbons, 3 ambient petals and the range's rocks. The one record of the shots' cost in play is TW2's: "within the noise" (2026-12-20, `docs/tasks/TW2.md:251-253`). The effects' GPU cost in play today: UNKNOWN.

**9.4 What the stack supports for effects with no new dependency.** CONFIRMED that each named part exists in the code or in the installed three 0.187.0. The grade (small or large) is an estimate and was not checked by building.

| Grade | Techniques | Basis |
|---|---|---|
| Supported today | Instanced squares that face the lens, with a place, size, atlas cell, turn, alpha and flash per instance. A straight beam. A glow without bloom (with the fault of 5.2). A flash or tint on the hit Pokémon's own picture | `src/render/three/effects.ts:124-224`; `src/sim/combat.ts:147` |
| Small addition | Flipbook sprites (the instance already carries its atlas cell). Mesh effects with scrolling or eroding noise, and a rim on them (the water already scrolls a shared noise tile on both backends). A continuous trail, and a square stretched along the velocity (the ribbon is a strip between two world points; no path history is kept for a shot). A depth fade against the world, or a highlight where an effect meets the ground or a wall (the world's depth texture is drawn every frame and the pictures read it). An outline in the picture or the shader. Smooth edges on alpha-tested sprites under MSAA (WebGPU only by default). Particle motion worked out in the vertex shader | the named parts exist; none is built |
| Large addition | A depth fade against a Pokémon (the pictures are not in the pre-pass; three's depth copy cost WebGPU p95 2.30 → 3.86 ms at 1080p on 2026-12-20). Distortion (it needs the scene's colour as a texture; not measured). An outline as a pass ("a pass costs about 1 ms on WebGPU at 1080p"). GPU particles with compute (nothing here uses compute; the WebGL 2 fallback path is untested) | `docs/tasks/TW2-P.md:146-151`; `src/render/three/passes.ts:135-136` |
| In the registry, off | Bloom: over its budget on both backends; the owner decides before it is turned on | F108, `docs/ROADMAP.md:1910` |

**9.5 The build's limits. CONFIRMED (code, the private build).**
- `dist/index.html` may hold at most 3,000,000 bytes, or the build fails (`scripts/build.mjs:19`, `:63`). The private build of 027bab8 is 2,123,682 bytes (70.8 %). three and `src/render/three/` are a side file of 1,305,416 bytes, outside that limit. Only `src/render/three/` imports three; the page and the scene talk through instance lists (`src/render/threehost.ts:48-62`), so a new kind of effect data needs a new list or new floats there.
- Effect art is made in code: both atlases are painted with Canvas 2D at page start, and the rule is "No authored image textures for world surfaces or atmospheric effects. Pokémon sprite art is exempt." (`docs/WORLDGEN3D.md:2002`). Effects use `Math.random` and the render clock; capture mode seeds it (`src/main.ts:146`), play does not repeat.

**9.6 The tests and records a change to hit effects must name. CONFIRMED (code, record).**
- `tests/cleanpicture.test.ts:44-48` keeps the hit impacts in the pixel atlas: it asserts that `impact` and `impactBig` are not smooth kinds ("the hit impacts stay pixel art (TW6's)"). It pins where they are drawn from, not their pixels. When a contract changes, "the brief names the exact assertions that change" (`docs/PROCESS.md:97-98`).
- The signal lint's list, `ENV_CUES` (`src/rules/signals.ts:188-210`; `scripts/lib/signallint.ts:107-113`; run by `tests/signals.test.ts:42-46`). The lint checks only what each of the ten hand-kept entries declares (the station cue, rings, zones, surface states, steam, coats, thrown bodies). Shots, bursts, ribbons and particles are not in the list, and nothing inspects what is drawn. "A new cue [...] joins this list" (`src/rules/signals.ts:192`).
- The data home (`docs/DATA.md:77` lists "Hit effects" as code, with no doc yet); the information gate (a hit on an enemy that the Pokémon's eye does not see draws nothing, `src/render/renderer.ts:353-354`); D70 item 2 and the row of TW5 (section 6); D81 for the crosshair (8.2).

## 10. The player's own Pokémon

**When it is hit. CONFIRMED (capture of the shipped range, with the hit-stop played as the frame loop plays it at a steady 60 Hz; code).** On the frame of `playerHurt` the screen's edge goes red, `-N` appears in red, and the own Pokémon is not drawn. For 21 frames it is either not drawn or plain white, 3 frames each: the 0.25 s white flash and the 5 frames of hit-stop. The blink of 3 frames on and 3 frames off goes on for the whole 0.55 s of invulnerability, about 38 frames; after the flash the drawn frames show its own colours. The blink runs at 20 Hz on the renderer's clock (`src/render/renderer.ts:792-793`). One tick stays on screen for 6 frames. Nothing says where the hit came from after it lands (7.2); before it, an enemy's shot carries the `incoming` mark. The enemy's shot is a ball with 5 or 6 copies of itself behind it (4.2), on a 2 m square, larger than what hurts (6.1).

**The own Pokémon covering the target. CONFIRMED (capture).** The own Pokémon stands between the lens and the target. Azurill's attack hop covers the crosshair and the target for 14 frames round a beam's hit. Typhlosion is drawn faded over a target 3 m ahead for the length of its nova. In a Scratch at 2.5 m the own head covers the target's lower third; in a Tackle the own picture covers the middle of the target.

## 11. Dead or unread drawing code

CONFIRMED (search, and the census of the 399 moves) for every row.

| What | Evidence |
|---|---|
| `class Particles` and `Renderer.parts`, a pool of 6,000 glow particles (`src/render/renderer.ts:78-105`, `:115`) | nothing calls its `add`; its update and the halo loop run on an empty pool on every frame (`:647`, `:1059-1064`) |
| The `shake` events and `rules.feel.shakePlayerHurt`, `shakeNova` | six emitters (`src/sim/combat.ts:252`, `src/sim/moves.ts:633`, `src/sim/effects.ts:350`, `:358`, `src/sim/bodies.ts:279`, `:393`); no reader |
| `FEEDBACK_TONES['own-feedback']` (`src/rules/signals.ts:172`) | the renderer types `#ff5a5a` and `#7dff8a` itself (`src/render/renderer.ts:452`, `:455`) |
| 24 of the 27 pixel effect cells: every `fxSprite` case but `impact`, `impactBig` and `rockChunk` (`src/render/pixelart.ts:149-176`) | all 27 are painted into the atlas at start (`src/render/pixelfx.ts:53`); a kind with a smooth cell is drawn from the smooth atlas (`:94`). `oran` and `xp` are spawned nowhere |
| The `smite` drawing, the orbit and trap kinds, and the hostile branch of the `telegraph` event (`src/render/renderer.ts:433`) | no move is one of those kinds today; both `telegraph` emitters send `hostile: false` (`src/sim/moves.ts:735`, `:744`) |
| The own meteor's warning mark is pushed twice (a duplicate, not dead) | `src/render/renderer.ts:431-434` and `src/render/signalfill.ts:107` |
| `shotEnd` with `actor` or `range` | emitted (`src/sim/effects.ts:162`); drawn as nothing (`src/render/renderer.ts:468`) |

## 12. How to make the frames again

Make a private build with `node scripts/build.mjs --out <folder>`; it writes nothing to `dist/`. Open its `index.html` in headless Chromium at 1920 × 1080 with `?capture=1&go=1&mode=range&species=<hero>` (`tools/README.md` gives the browser set-up). Stage one target: remove the range's targets and loose rocks, spawn the target, and put it back in its place after every tick. Call `pokewatch.advance(1/60, {frames: 1})` once per saved frame, so that each frame is one tick, and save a screenshot after each call. For a hit and its near miss change only the aim, and compare both with a run that fires nothing. The probes need no browser: a node script builds a run as the tests do (`tests/setup/physics.ts`, `tests/setup/nav.ts`), steps it with `step`, and prints the events and the shot's place on every tick.
