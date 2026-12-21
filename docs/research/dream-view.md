# The dream view: rendering and gameplay techniques (research)

Date: 2026-12-20. Status: research input for `/design`, for the D60 proposal ([status-d60.md](status-d60.md)).
Nothing here is decided. No value is picked. Every number marked "measured" comes from the repo's records. Every number
marked "estimate" is mine and must be measured before anyone relies on it.

The goal: show the world to a player whose Pokémon is asleep (forced Sleep) or resting (voluntary Rest) as a black
world of faint, soft white outlines. The outlines brighten on a slow heartbeat. Nearby disturbances that the sleeper
could plausibly sense briefly show up. The view must not work as a wallhack. The owner's concept image is
[dream-view-reference.png](dream-view-reference.png).

---

## 0. Summary

- **The renderer already has most of the outline machinery.** The shipped `ink` pass finds depth and normal edges.
  It uses a 4-neighbour test on the scene pass's depth and on its MRT normal target, and the normal target's alpha
  carries a per-role "ink share". It costs about +0.15 ms (measured). A "dream" variant of that pass draws white
  lines on black in place of dark lines over colour. This is the cheapest way to get the concept image's look, and it
  fits the existing pipeline best.
- **The glow must not depend on bloom.** WORLDGEN3D Q23.5 says "Glow never depends on bloom". Bloom also costs
  +1.3 ms p95 on WebGL 2 even at quarter resolution (measured). The release frame is 2.38 ms p95 against a 4.0 ms
  rule, which leaves about 1.6 ms of headroom. So the softness has to come from the line itself (a soft profile
  across two radii) or from a small blur of the line mask at reduced resolution. Bloom can be an optional extra.
- **The dream frame can pay for itself.** It can skip the shadow pass (measured −0.11 to −0.23 ms on WebGL 2), the lit
  shading of the world, and the cards of every Pokémon the sleeper does not perceive. My estimate is that the dream
  frame costs no more than today's awake frame. This needs measuring.
- **The pulse is a cheap uniform. The design risk is the feel, not the cost.** A global intensity curve costs nothing.
  A travelling wave is the option that looks most like the "radar scan" the owner wants to avoid. A "breathing
  perception radius", where the near world is clearer and the clear zone swells and shrinks with each beat, is a
  spatial alternative with no visible moving front.
- **The sensory model must live in the sim, and it is new.** docs/VISIBILITY.md records "Sensing: nothing tests
  it" (F192). Today enemies know where the player is at any range. A sleeper's percepts are the first sensing model
  in the game, and bots must read the same percepts as players. So the model is deterministic and runs in Node. The
  sim keeps a short percept list for each sleeper and emits events. Render only draws percepts. This is a contract
  other systems will read, so CLAUDE.md asks for `/grilling` before it is committed.
- **"Valid sensory basis" can be made concrete.** Each percept has a channel (sound, ground vibration, vegetation,
  close presence), a received strength (the source's level, its distance, occlusion and masking), and a
  position uncertainty that grows with distance and weakness. Strength gates what render may show: a vague bloom, a
  brightened bush, a ripple, and at most a silhouette when the source is close. One rule keeps the view from being a
  wallhack: the dream view never shows more than the same Pokémon could hear awake.
- **One "perceived world" system can serve Blind and the dream view.** They can share the mechanism and use
  different data. The policies differ in ways that matter. Blind is a combat state with a moving camera and a
  deliberate "show enemies at pulses" exception (STATUS.md §2). The dream view is passive and needs a sensory basis.
  Share the renderer, the pulse and the percept list. Keep the information rule per status.
- **Precedents back the risks and offer no measured answers.** The evidence is almost all PRACTICE and OPINION.
  Detective Vision's art director said of its strength: "We're going to try not to do that mistake again" (Kotaku).
  Perception's echolocation "wears off" after about an hour (PC Gamer review). Lion's scan in Rainbow Six Siege is
  beaten by standing still, a clean counterplay model (PC Gamer). Stifled draws its world as white lines revealed by
  sound and calls the look cheap to render (Road to VR).
- **Three candidate prototypes** are in §6. They should run as one-variable A/B steps: the line technique, then the
  pulse model, then the disturbance and sensory models.

---

## 1. What the project already has, and what limits the choice

| Fact | Where | Why it matters |
|---|---|---|
| Pass order: world depth pre-pass → scene pass (MRT normal target only when a built pass needs it) → registry passes (`ink`, `bloom`) → output → grading and vignette → own silhouette → FXAA/SMAA → signal composite | docs/RENDER3D.md "Pass order"; `src/render/three/passes.ts` | A dream pass slots in as a registry pass. Signals are composited after it, so they stay unaffected unless a rule hides them. |
| `ink` is a 4-neighbour Laplacian on linear depth plus a normal-difference sum, with hard thresholds (`select(1, 0)`). Its weight is multiplied by the normal target's alpha, which is the role's ink share. Lines are 1 CSS pixel. Lines take the fog of their surface. | `src/render/three/passes.ts` `ink`; `src/rules/styles/profiles.ts` (share 0.35; `petal`, `worn`, `foam`, `fall`, `far`, `berry`, `glyph` at 0: "a line round a petal or a cloud is noise") | Most of the edge detector exists. The per-role share is the "marking" that keeps lines clean, as Obra Dinn did (§5). Hard thresholds alias and shimmer; a dream variant wants soft thresholds. |
| The shipped profile builds `ink` at weight 1, so the MRT normal target and depth already exist every frame | profiles.ts `passes: ['ink', 'bloom']`, `ink.weight: 1` | A dream pass adds no new scene target. |
| Cost: ink +0.15 ms; bloom at quarter resolution +0.8 ms p50 / +1.3 ms p95 on WebGL 2; shadows +0.16 to 0.24 ms; strokes 20k (240k triangles) +0.36 ms p95; particle cards 1,000 +0.25 ms | docs/RENDER3D.md "Budgets" (measured, M3 Max, 1080p) | These are the anchors for every estimate below. |
| The rule: ≤ 4.0 ms GPU p95 on WebGL 2 at 1080p. The release scene is 2.38 ms p95 since TW2-P. | RENDER3D "Budgets", "The picture rule's rows" | About 1.6 ms of headroom. Bloom alone would use most of it. |
| "Glow never depends on bloom. … Bloom is optional and scalable." | docs/WORLDGEN3D.md Q23.5 | The dream glow must hold with bloom off. |
| A world depth pre-pass of the solid world meshes exists (`scene.overrideMaterial = depthOnly`). It includes dressing and excludes cards, water, effects and fading twins. | `src/render/three/view.ts` `worldDepth` | A depth-only dream path could read it and skip the scene's shading (option B in §2.1). |
| Changing anti-aliasing "builds the pipeline again (a short stall)". SM-D compiles every pipeline before a match starts. | RENDER3D "The clean picture", "Preparing the pipelines" | Entering sleep mid-match must not rebuild the pipeline. The dream graph must be compiled in `prepare` and switched without a rebuild. |
| Pokémon are camera-facing cards. They draw at the picture rule's depth, and their ink share is 0 (normal alpha 0). | RENDER3D "Actors and effects", "The picture rule" | Cards get no outline today. They need their own outline (alpha edge) or a non-zero share in the dream variant. |
| Dressing (tufts, clumps, flowers) is "visual-only … no collider, never enters gameplayHash, own RNG stream". Foliage colliders (`kind: 'foliage'`) exist in the world model. | `src/world/gen/dress.ts` header; `src/world/model.ts`, `src/world/ir.ts` | The sim can know that a body moves through a foliage collider. It must not read dressing, or every dressing change would move replay hashes. Render can brighten whatever dressing lies near a percept. |
| The range's dressing is merged into map-wide meshes | RENDER3D "The clean picture" (twins) | Per-object highlighting (an object-ID buffer, three's `OutlineNode` "selected objects") does not fit. Region highlighting does. |
| Sensing: "Nothing tests it. Enemies always know where the player is." | docs/VISIBILITY.md "The layers"; ROADMAP F192 | The percept model is new, and it is the first piece of D26's sensing layer. |
| "The rules apply the same way to the player, to bots and to enemies." Blind: "Bots follow the same rule as players". | docs/STATUS.md "How to read this file", §2 | Bots asleep read the same percept list. |
| Rest: "slow heal, dark screen, audio and damage cues stay, about 0.75 s to wake". The owner's latest message: Rest allows the 0.75 s wake only after mandatory recovery; forced Sleep ends on a qualifying hit or when its meter expires; periodic damage does not wake before the minimum sleep time. | docs/STATS_GROWTH_TARGET.md "Rest and the dream shop"; the owner's message | Gameplay purpose: in Rest, "wake now or keep resting / shop?"; in Sleep, anticipation only. The dream view replaces "dark screen". |
| No sound effects exist; only cries and music. Pause low-passes the score to 900 Hz at 45 %. | docs/AUDIO.md | Percepts cannot piggyback on game audio; the sim must model sound. The pause low-pass is a precedent for a muffled dream mix. |
| Signals: attacks aimed at the player are always visible (CL-Q7). The pulse "never carries meaning alone". Signal pulsing: Auto (follows reduced motion), On, Off. A mark is a signal or an environment cue (`ENV_CUES`). | RENDER3D "Signals (I2c)" | The dream pulse needs a reduced-motion path. Percept marks need a classification (signal or cue) for the lint. |
| Prototype scope: "Out: per-species senses, signatures, passive Abilities". VISION.md asks for "distinctive lore-grounded characteristics". | VISION.md's table of records in tension | Species-based perception is outside prototype scope. Rest versus Sleep and generic body facts (weight, speed) are not. |
| Species weight exists as data (`weightKg`) | `src/content/pokedex.ts` (generated) | A source's loudness can scale with weight without new data. |
| Move input is analog (`mx`, `mz`, length ≤ 1). There is no walk or sneak key. | `src/sim/types.ts` `InputFrame` | Quiet movement is possible on a stick but not on a keyboard. |
| Look values are the owner's to pick. Variants are built behind dev parameters. Feel work: smallest playable A/B, one variable at a time. | project memory (I2a, G1c, feel work) | §6 proposes variants, not values. |

---

## 2. Rendering (question 1)

### 2.1 The outline world

| | Technique | The look | GPU cost at 1080p, WebGL 2 | Fit with the renderer | Risks |
|---|---|---|---|---|---|
| **A** | **Screen-space edges on the scene pass's depth and normals** (a dream variant of `ink`: white on black, soft thresholds, a per-role dream share, distance falloff) | Silhouettes, creases and inner detail, as in the concept image (stairs, ring patterns, bush spikes). Width in pixels. | 4-tap kernel ≈ ink's +0.15 ms (measured). A Sobel 3×3 (8 taps on two textures) is about 2× that: +0.2 to 0.35 ms (estimate). | Best. Same targets, same registry, same per-role share. | Foliage makes many small edges: noise at distance. Hard thresholds shimmer as the camera moves, so use soft thresholds and fade with distance. Grazing ground can trip the depth test; ink scales its threshold by depth, which helps. Under MSAA the pass reads resolved targets, as ink does today. |
| **B** | **Depth-only edges from the world depth pre-pass, with normals rebuilt from depth** (skip the lit scene pass for the world) | As A, slightly rougher creases (rebuilt normals are noisy at depth discontinuities). No per-role share unless written elsewhere. | The cheapest frame: no lit shading, no shadow pass. Edge pass ≈ A plus a normal rebuild (estimate +0.1 ms). Net saving likely (estimate). | Medium. The pre-pass exists, but it uses one override material, so role shares are lost. Restoring them needs a share in a second target or a stencil per role. | Normal rebuild artifacts at edges. Loses Obra Dinn-style marking, which Pope found matters for clean lines (§5). |
| **C** | **Mesh feature edges** (`EdgesGeometry` at a crease angle, built at load, drawn as fat lines with `LineSegments2` + `Line2NodeMaterial`, depth-tested against the world) | Stable lines fixed in world space: no shimmer. Soft profile across the width is possible. No view-dependent silhouettes of curved surfaces; the faceted low-poly world has few. | 6 triangles per segment (three's `LineSegmentsGeometry`, checked). 10k to 25k crease edges on the range (estimate) → 60k to 150k triangles. The strokes budget is ≤ 120k triangles (+0.36 ms p95 at 240k, measured). Plain 1-pixel `LineSegments` are far cheaper but aliased, with no soft width (WebGL ignores `linewidth`). | Low to medium. A new builder per chunk, a load-time cost, memory, and a rebuild on SH4 `objectChanged`. | Missing silhouettes where a ridge's dihedral angle is under the threshold. Line count grows with dressing. Z-fighting with its own faces needs an offset. |
| **D** | **Crease lines inside the world material** (barycentric distance to flagged crease edges, width from `fwidth`) | Like C, drawn in the surface's own pixels: stable, soft, constant pixel width. No silhouettes. | No post pass. Some ALU and one attribute. World meshes are indexed (`view.ts` `setIndex`), so flagging edges means de-indexing: up to 3× vertices (the range: about 30k → 90k, small). | Medium. A material variant per role, compiled in `prepare`. | No silhouettes against the sky. The variant switch must not stall. |
| **E** | **Rim / fresnel** (brightness from 1 − \|n·v\|) | On smooth normals, a glow at silhouettes. On flat-shaded facets, whole faces glow at grazing angles, not lines. | Near zero (estimate). | Poor. The world is flat-shaded (`normal: 'flat'` for every role). | Reads as lit faces, not outlines. Best kept as a subtle fill under the lines, not as the line itself. |
| **F** | **Inverted hull** (three's `ToonOutlinePassNode`: back faces pushed out along normals) | Silhouettes of a set world thickness. No interior creases. | Doubles drawn world triangles (the range: about 53k → 106k, estimate +0.1 to 0.2 ms). | Poor. Only for `MeshToonNodeMaterial`. Flat normals split the hull at hard edges. Terrain chunks have no meaningful hull. | Gaps at hard edges; terrain looks wrong; foliage gets messy. |
| **G** | **Sprite cards: alpha-edge outline in the card shader** (sample the atlas alpha at 4 to 8 offsets, line = neighbour max − own alpha, offset in screen pixels via derivatives) | A clean soft outline of the Pokémon's shape, like the concept image's silhouette. | Small: 4 to 8 extra atlas taps on card pixels only (estimate under +0.05 ms for a few cards). | Good. `LitCardMaterial` is TSL, and its depth step is already custom. | Pixel art at small sizes gives a stair-stepped outline. The alternative, a non-zero share in the dream pass so the card's depth edge is found, outlines the card's picture-rule depth, which may cut wings at walls the way the picture rule decides. |

**What a dream frame can drop to pay for itself** (estimates, to measure): the shadow pass (measured −0.11 to
−0.23 ms on WebGL 2); the cards of every Pokémon the sleeper does not perceive (the live crowd on the player costs
about +0.5 ms p50 and +0.8 to +2.0 ms p95 over the frozen crowd, measured in three runs; that includes effects, not
only cards); effect sprites that are not percepts; lit shading. Lit shading can go only with option B, a
material variant, or a uniform branch in `worldmat`. A uniform branch avoids a recompile, but GPUs may still pay
for both sides. Measure before relying on it.

### 2.2 Glow and softness

| Technique | The look | Cost (WebGL 2, 1080p) | Q23.5 ("glow never depends on bloom") | Risks |
|---|---|---|---|---|
| **A soft line profile in the edge pass** (edge strength from smoothstep thresholds at two radii: a 1 to 2 px core and a 3 to 5 px halo) | Soft, ethereal lines with a narrow halo. No separate pass. | 8 to 12 more taps on full-resolution depth and normals: +0.1 to 0.3 ms (estimate). | Meets it strictly. | A wide halo needs many taps. |
| **A blur of the line mask only** (single channel at half or quarter resolution: separable Gaussian, `GaussianBlurNode`; or dual Kawase, custom passes; or `hashBlur`, one noisy pass) | A wider, softer halo, like the concept image's bushes. | Quarter-resolution, single channel, 2 to 6 small passes: +0.1 to 0.3 ms (estimate). Bloom's measured cost comes from a full-colour mip chain, which this avoids. | A question for the owner: it is not bloom, but it is a post blur. | `hashBlur` grain can shimmer. More passes means more pipeline state to compile in `prepare`. |
| **Bloom** (three's `BloomNode`) | The widest, most "dreamy" glow. | +0.8 ms p50 / +1.3 ms p95 at quarter resolution (measured). | Only as an optional extra. | Eats most of the 1.6 ms headroom. 2 to 3× worse on WebGPU (F108). |
| **Temporal afterimage** (`AfterImageNode`: blend this frame with a damped copy of the last) | Persistence: lines and disturbances leave fading trails "for free". | One full-resolution target and a blend: +0.1 to 0.2 ms (estimate). | Meets it. | Camera motion smears the whole world. This suits a still or slowly orbiting sleep camera, not Blind (the player moves). It can apply to the disturbance layer alone. |

### 2.3 The pulse

The owner's strip shows rest (0.0 s), rising (0.5 s), pulse (1.0 s), falling (1.5 s), rest (2.0 s), "repeats every
~2–3 seconds". Every model below costs one to three uniforms. The real question is how each one feels.

| Model | What it does | Look and feel | Risk |
|---|---|---|---|
| **Global intensity curve** | One brightness multiplier for every line: floor → peak → floor. Shape options: smooth symmetric (the strip), asymmetric (quicker rise, long fall), or "lub-dub" (two peaks close together, then rest). | Calm if the floor stays above zero and the rise is not sharp. | A large, sharp change reads as a flash. A fixed period reads as mechanical; a small per-beat jitter (render-only, hashed from the beat number) makes it organic. |
| **Breathing perception radius** | Brightness = curve × falloff(distance from the sleeper ÷ R), where R swells and shrinks with the beat. The near world is always clearer; far geometry sinks to the floor. | Spatial and organic. No visible front, so no radar. Reinforces "limited awareness". | Falloff that is too tight hides the structure the owner wants kept. |
| **Travelling wave** | A soft brightness front moves outward (or inward) from the sleeper on each beat. | Reads as sonar: Dishonored 2's Dark Vision pulses, Splinter Cell's sonar, Stifled's pings (§5). | The owner explicitly asked to avoid "a mechanical radar scan". It is worth one A/B only to confirm it is rejected. |
| **Slow world-space noise** | Multiplies line brightness by a drifting low-frequency noise field (a 3D noise texture lookup or hashed ALU). | Outlines drift in and out unevenly, "perceived rather than seen". | Can look like flicker if the field moves fast. |
| **Heart rate linked to arousal** | The period shortens while strong percepts are near and relaxes again afterwards. | A subtle "something is near" without direction. | It carries information, so it must come from the sim's percepts, never from true positions. Signals rule: a pulse "never carries meaning alone". |

**Photosensitivity.** WCAG 2.3.1 defines a flash as "a pair of opposing changes in relative luminance" of "10% or
more", and allows "no more than three general flashes" in any second (w3.org, fetched). A beat every 2 to 3 s is far
below that rate, and on a mostly black screen the bright area is small. The pulse should still follow the game's
existing "Signal pulsing" setting (Auto follows reduced motion). With pulsing off, it should hold a steady mid
intensity.

**Audio pairing (optional).** A muffled mix, like the pause's 900 Hz low-pass, plus a soft heartbeat in time with the
visual beat. The game has no sound effects yet, so this needs a recording. Dishonored 2's audio lead on Dark Vision's
sound: "over the long term it became annoying because it is too loud and aggressive. … That's why the new 'Dark
Vision' sound is way more ethereal" (A Sound Effect, fetched).

### 2.4 Disturbance manifestations

The sim gives render a short list of percepts: position, channel, strength, uncertainty radius, age and duration
(§3). Render draws each percept in one of these ways.

| Manifestation | How | Cost | Fit | Risk |
|---|---|---|---|---|
| **Region highlight** ("the bush brightens") | The dream pass rebuilds world position from depth (ink already does this for fog) and brightens edges within the percept's radius. The radius grows with uncertainty. | N distance checks per pixel. N = 8 to 16 at 1080p: under +0.05 ms (estimate). | Good. It needs no object IDs, so merged dressing works. | It brightens anything near the point, including a wall behind the bush. Usually that is acceptable. |
| **Per-object highlight** (object ID buffer, or three's `OutlineNode` on "selected objects") | Brightens exactly one object. | `OutlineNode` renders the selected objects again and blurs (cost unknown; estimate 0.2 to 0.5 ms). | Poor. Dressing is merged map-wide, so there is no object to select. | — |
| **Ripple** | A soft ring in world space around the percept point: profile(\|p − c\| − speed × age) × decay(age). On the ground for vibration, a sphere shell for sound. | Same pass, a few ALU per percept. | Good. | Overused, it becomes the radar ping the owner does not want. A small radius and a soft profile help. |
| **Fading trail** | (a) World-space soft sprites along the percept track (the sim gives successive percepts of one source). (b) An afterimage buffer for the disturbance layer only. | (a) Inside the particle-card budget (≤ 1,000 cards; +0.25 ms at 1,000, measured). (b) See §2.2. | (a) Good: it uses the effect sprites' path. (b) Camera smear. | A trail that is too exact traces the path: a wallhack by another name. Space its points by uncertainty, not by the true path. |
| **Ghost silhouette of the source** (the concept image's walking Pokémon) | The card's alpha-edge outline (§2.1 G) drawn at the percept position, faint, only above a high strength. | Small. | Good. | The most informative manifestation. It reveals identity (species) and exact place. Gate it by strength and distance (§3.4). |

**Switching in and out.** Fade over a short time with a mix uniform; both looks run only during the fade. Compile
the dream graph in SM-D's `prepare`. Swapping a `RenderPipeline`'s output node may recompile. Measure whether a
swap between two graphs compiled in advance stalls. If it does, keep the dream pass in the graph behind a uniform
and accept its cost while awake, or find another way.

### 2.5 Rendering risks in one list

- Foliage noise: many small edges on leaf clumps at distance. Mitigate with a per-role dream share, distance fade
  and soft thresholds.
- Shimmer under camera motion (screen-space options A and B). Mitigate with soft thresholds and distance fade. The
  geometry options (C and D) avoid it.
- Thin lines: 1 CSS pixel lines at device pixel ratio 2 are 2 device pixels. The halo carries visibility.
- Readability of the floor intensity: "barely visible" between beats must still preserve "the spatial structure".
  This is a look check for the owner, not a number.
- The dream shop panel covers part of the screen. The world and its percepts must stay visible beside it.
- The sky becomes black. Fog becomes the dream pass's own distance fade.

---

## 3. Gameplay and senses (question 2)

### 3.1 The principle

- The sim decides what a sleeper perceives. Render draws only percepts. Bots read the same percepts.
- **The parity rule** (a proposal): the dream view never shows more than the same Pokémon could hear and feel awake.
  Without it, Rest becomes a scouting tool. Detective Vision's lesson applies: players kept a stronger-than-normal
  view on all the time (§5). Here the cost of Rest (mandatory recovery, vulnerability) limits it, but through-wall
  information can still be worth the cost in a competitive match.
- Percepts are snapshots of sensed events. They are never live tracks of true positions.

### 3.2 Channels

| Channel | Sources (sim facts that exist today) | Distance falloff | Walls | Position precision | Counterplay |
|---|---|---|---|---|---|
| **Sound** | Footsteps (move speed × weight class, `weightKg`); casts and wind-ups (`cast`, `windup`, `enemyShot`); impacts (`shotEnd` on the world, `hit`, `bodyHit`, `break`, `contact`); reactions (`react`, `cell` ignite) | A sound-like law (a set loss per doubling of distance) to a hard range | Lose a set amount per blocking solid (one segment test, the same query kinds as sight). Foliage loses little. | Medium. Uncertainty grows with distance and with each wall. | Move slowly (stick); avoid loud moves |
| **Ground vibration** | Heavy footsteps, landings, impacts on the ground, Ground-type moves | Shorter range; scales with weight | Ignores walls. Needs both bodies on the ground: a flying or hovering source, or an airborne sleeper, gives nothing. | Low: an area, not a point | Light or flying species; stay off the ground |
| **Vegetation** | A body moving inside a foliage collider (`kind: 'foliage'` in the world model) | As sound, with a boost | As sound | High: anchored to the foliage | Avoid bushes, or cross them slowly |
| **Close presence** (touch, warmth, breath) | Any body within a very short radius | Very short | None | High, only very near | Distance only |
| **Smell** (optional) | A trail behind movers; Poison clouds; heat from Fire | Slow, decays over seconds | Blocked by walls (a choice) | Low: a trail shape | Not obvious; may be cut |

Sources the sim does not know: dressing (visual only). The sim must not read it (§1). Render may brighten dressing
near a vegetation or sound percept.

### 3.3 Received strength (structure, not values)

1. **Source level** by kind: footsteps from speed and weight; a set level per event kind (a cast, an impact, a
   break).
2. **Distance loss** by channel.
3. **Occlusion loss**: one segment test per candidate, only for candidates still above the threshold without it.
4. **Masking**: loud nearby events and weather (`src/sim/weather.ts`) raise the threshold for quiet ones.
5. **The sleeper's threshold**: by status (Rest lighter than Sleep is one option). Later, by species or ability,
   which is outside prototype scope today (§1).
6. **The result**: a percept with channel, strength (received − threshold), uncertainty radius (grows with
   distance, walls and weakness), duration (short for impacts, medium for rustles, repeating for footsteps), and the
   source's side and identity, held back by the rule in §3.4.

### 3.4 What strength reveals

| Level | Shown | Example |
|---|---|---|
| 1. Presence | A soft bloom over the uncertainty radius | A footstep behind two walls |
| 2. Place | A region highlight or ripple at a narrower spot | A Pokémon pushing through the bush beside you |
| 3. Shape | A faint ghost silhouette at the percept position | A heavy Pokémon walking a few metres away |
| 4. Identity (open) | Species or side | Probably never in the dream view, or only at touch range |

### 3.5 Rules that keep it from being a wallhack

- A percept needs a channel and a received strength above the threshold. Nothing is shown "because it is there".
- Position comes with uncertainty. Render draws the uncertainty; it never draws a sharp point for a weak percept.
- Percepts are sampled, not continuous: on the source's own events (each footstep, each impact), or only at the
  heartbeat (a snapshot model, §6 candidate C).
- A still, silent Pokémon gives no percept. That is the counterplay, as with Lion's scan (§5).
- No percept reveals an entity that is hidden from every channel (for example a hovering, still Pokémon behind a
  wall).
- Other Pokémon's cards are not drawn in the dream view. They appear only through their percepts. This also removes
  third-person peeking while asleep.

### 3.6 Determinism, bots, replays and cost

- **State and events.** Each sleeper keeps a short ring of percepts with expiry in sim state, which bots read. The
  sim also emits a percept event, which render reads. In a future networked mode, a server would send each viewer
  only its own percepts (T2).
- **No new randomness needed.** Position jitter can come from a hash of (tick, source, sleeper), so it draws nothing
  from the `combat` or `ai` streams. A stream of its own is the other option (CLAUDE.md: one stream per system).
- **Bots.** A resting bot's "wake after mandatory recovery?" decision reads only its percepts. A sleeping bot has no
  choice to make. `src/sim/bot.ts` has no status handling yet.
- **Cost.** The model runs only for sleepers. For each evaluation: a broadphase query around the sleeper, a level
  check per candidate, and at most K segment tests for candidates still above the threshold. Evaluate on events or
  at a fixed rate (for example 10 Hz, to measure). The gate is `perf-sim` with a new crowd variant that includes
  sleepers (today's 50-crowd baseline: p95 0.197 ms).
- **Flags and replays.** Land behind a flag that defaults off, with a scenario that keeps the baseline (CLAUDE.md).
- **Where the numbers live.** The sensory numbers are in `ctx.rules`: bots read them, so they are hashed. The look
  numbers (pulse, lines, glow, manifestation shapes) go in a standalone render constant, as `PICTURE` and
  `VISIBILITY` do, so they never move a replay. Both sets go on the testing panel (D58 item 18).

### 3.7 Quiet and loud play

- A stick can move slowly. A keyboard cannot: there is no walk key (§1). Without one, keyboard players cannot sneak
  up on a sleeper. This is an open question.
- Flying and hovering Pokémon make no ground vibration. This follows the project rule "Flying type must not imply
  flight": it is a property of the body's locomotion, not of its type.
- Loud baiting (a deliberate noise away from the real approach) is a natural tactic. It is a feature, as long as
  the uncertainty radius keeps the bait from looking like a precise mark.

---

## 4. One "perceived world" system for Blind and the dream view?

| Part | Shareable? | Notes |
|---|---|---|
| The outline world (§2.1) | Yes | The same pass with different data. |
| The pulse (§2.3) | Yes | Blind: outlines only at pulses (floor 0, "every x seconds"). Dream: a barely visible floor and a heartbeat. |
| The manifestation layer (§2.4) | Yes | Blind wants side colours (red for enemies, allied colour); the dream view is white in the concept. |
| The percept list in the sim (§3) | Yes, as a mechanism | Bots read it in both. |
| The information rule | **No, not as written** | Blind's concept: "faint red pulses wherever enemy is in those x seconds" (STATUS.md §2). That is a positional reveal with no sensory basis, and STATUS.md already calls it a deliberate exception to the signal rule. The dream view must have a sensory basis. |
| Camera and motion | Partly | A blind player moves and aims, so screen-space lines must hold up under fast motion, and afterimage trails are unsuitable. A sleeper's camera is slow or still. |
| Combat signals | Partly | A blind player fights; whether incoming attacks show is a Blind question. A sleeper cannot act (Sleep), or can only wake (Rest). |
| Own Pokémon | Open | Blind: drawn normally ("except the players pokemon"). Dream: open. |

**Options to put to the owner (not a recommendation to decide):**
1. One mechanism, two policies. Blind keeps its pulse reveal; the dream view uses the sensory model.
2. One mechanism, one policy. Blind also uses the sensory model: sight is gone, hearing is kept. This makes Blind
   consistent with the dream view, but it departs from the owner's Blind concept.
3. Two systems. This costs more and has no clear gain.

The shared parts are worth building once whichever option is chosen. The information rule should be per-status
data.

---

## 5. Precedents (question 3)

Tags: **EMPIRICAL** (a study), **PRACTICE** (what a shipped game does), **OPINION** (a designer, reviewer or
player view). "(snippet)" means the claim rests on a search result only, not the page itself.

| Game | What it shows and how it limits information | Tag | Source |
|---|---|---|---|
| **The Last of Us** (2013), Listen Mode | "Listen Mode allows players to discover the position of enemies and characters by displaying their outline through walls"; it lets the player "locate enemies through a heightened sense of hearing and spatial awareness". | PRACTICE | https://en.wikipedia.org/wiki/The_Last_of_Us_(video_game) |
| | Bruce Straley: Listen mode came in about halfway through development; "We were trying to ground it, in that it is something a human can do"; on the hardest setting "you can't have listen mode". | OPINION (snippet; the page refused with 403) | https://gamesbeat.com/flamethrowers-and-super-hearing-the-gameplay-decisions-in-the-last-of-us-interview/ |
| | Erin Daly (multiplayer): a balance "between giving you some information about where the enemies are at and also forcing you to kind of move more slowly". | OPINION (snippet) | https://gameinformer.com/games/the_last_of_us/b/ps3/archive/2013/06/03/naughty-dog-breaks-down-the-last-of-us-multiplayer.aspx |
| | Factions: a perk makes a player "invisible to enemy Listen Mode while crouch-walking". Only one fan guide says this. | PRACTICE (snippet, single source) | https://gamertagmythras.com/blog/the-last-of-us/the-last-of-us-factions-multiplayer-guide |
| **Perception** (2017) | "when echolocation isn't in effect, Perception's map is entirely black. It's only when an object makes a noise that a light is spawned", with "a number of post-processing effects". | PRACTICE | https://www.pcgamesn.com/perception/perception-release-steam |
| | Footsteps, dripping water and wind give glimpses; a cane tap gives "a complete view of any given room"; "If the player taps too much", the Presence "may kill them". | PRACTICE | https://en.wikipedia.org/wiki/Perception_(video_game) |
| | Bill Gardner: "We're not doing a hardcore simulation"; the aim is "to capture the feeling of echolocation". | OPINION (snippet; the Unreal Engine interview refused with 403) | https://www.unrealengine.com/developer-interviews/navigating-the-sound-of-darkness-in-perception |
| | Review: "After about an hour, though, the appeal of using echolocation … pretty much wears off"; the dark palette makes it "much harder to convey a sense of place". | OPINION | https://www.pcgamer.com/perception-review |
| **Stifled** (2017) | A "wire mesh monochrome world". Your voice sends pings that draw surroundings as white lines; the monster's pings are "blood-red lines". Noise draws enemies in. Justin Ng: the game is cheap in graphical resources. | PRACTICE; OPINION | https://roadtovr.com/?p=166683 |
| **Scanner Sombre** (2017) | The LIDAR emits "a few thousand rays per second"; colour encodes distance; it replaces conventional lighting. Chris Delay: railings "stand out from the background far more than the staircase itself does". Sound suggests movement the player did not cause: creaking wood, splashing water. | PRACTICE; OPINION | https://gamedeveloper.com/audio/how-scanner-sombre-immerses-players-in-a-pitch-black-cave-sound-and-lasers |
| | Delay: "the eerie, static point cloud"; points "can easily be millions by the end of the game". | OPINION | https://techcrunch.com/2017/04/24/scanner-sombre-arms-you-with-lidar-for-a-gorgeous-creepy-explore-em-up |
| **Dishonored / Dishonored 2**, Dark Vision | Lets the player "see enemies through walls, their field of view and highlights interactive objects"; it costs mana. | PRACTICE | https://en.wikipedia.org/wiki/Dishonored |
| | Dishonored 2: "it sends out three pulses eight seconds apart"; "the next pulse happens from your new location". | PRACTICE | https://gameinformer.com/b/features/archive/2016/05/09/breaking-down-the-new-and-enhanced-powers-of-dishonored-2.aspx |
| | Dishonored 2 shows a representation of the noise the player makes. | PRACTICE (snippet; the wiki refused with 402) | https://dishonored.fandom.com/wiki/Dark_Vision |
| | Thomas Mitton (audio lead): the old sound "became annoying because it is too loud and aggressive. … the new 'Dark Vision' sound is way more ethereal". | OPINION | https://asoundeffect.com/dishonored-2-sound |
| **Batman: Arkham Asylum**, Detective Vision | Tints the world blue; shows the number of enemies, their status and awareness; armed enemies as "red x-ray images"; footprints and odours. | PRACTICE | https://en.wikipedia.org/wiki/Batman:_Arkham_Asylum |
| | David Hego (Develop 2010) on its strength: "We're going to try not to do that mistake again"; the sequel's mode designed "more like augmented reality". Some players kept it on the whole game. | OPINION | https://kotaku.com/the-way-you-played-batman-arkham-asylum-made-one-man-v-5587286 |
| | It gave a major advantage but hid the art direction. | OPINION (snippet; the page refused with 403) | https://www.gamespot.com/news/6269025.html |
| **Splinter Cell: Blacklist**, sonar goggles | "night-vision and sonar goggles to detect enemies in darkness and see through walls". | PRACTICE | https://en.wikipedia.org/wiki/Tom_Clancy%27s_Splinter_Cell:_Blacklist |
| | Spies vs. Mercs: a class with sonar vision; a Merc disruption field jams Spy gadgets. No developer statement on wallhack concerns was found; the PC Gamer interview text was cut before its goggles part. | PRACTICE (snippet) | https://godisageek.com/2013/08/splinter-cell-blacklist-spies-vs-mercs-preview-force-vs-finese/ ; https://www.pcgamer.com/splinter-cell-blacklist-game-director-talks-stealth-goggles-abusive-insta-fail-missions/ |
| **Hellblade** (2017) and **Hellblade II** (2024) | Binaural voices; players listen for cues such as the voices' warnings in combat. | PRACTICE (snippet; the Vice page did not resolve) | https://thump.vice.com/en/article/j5d5vy/playing-hellblade-senuas-sacrifice-with-newly-restored-hearing |
| | David Garcia Diaz (audio director, Hellblade II): "We are not just recreating a sound, we are creating a character's reality"; "the voices are something that Senua cannot switch off". | OPINION | https://news.xbox.com/en-us/2024/05/17/hellblade-2-audio-design-is-like-nothing-youve-ever-heard/ |
| **Rainbow Six Siege**, Lion's EE-ONE-D | "Three times per round, Lion can scan the entire map for enemy movement". Enemies who move during the 4 s scan are outlined for his team. Standing still defeats it; Mute's jammers cancel it near them. | PRACTICE | https://pcgamer.com/rainbow-six-siege-lion-meta |
| **Fortnite**, Visualize Sound Effects | An accessibility option showing footsteps, chests and gunshots. Guides call it a competitive edge (its display range is said to exceed normal hearing). Reports say Epic considered removing it from competitive modes; critics called the change a handicap for deaf players. | PRACTICE; OPINION (snippet; Epic's help page refused with 403) | https://www.timesofgames.com/news/fortnite-visual-audio-debate/ ; https://www.sportskeeda.com/fortnite/news-fortnite-s-visualized-audio-effects-nerfed |
| **Return of the Obra Dinn** (rendering precedent) | Lucas Pope: "Clear outlines on the geometry like this make understanding the 3D space much easier"; "You wouldn't want these if obscuring things was important", and distant outlines can "clutter the view". | OPINION | https://blog.playstation.com/archive/2019/10/17/lucas-pope-on-return-of-the-obra-dinns-art-style |
| | Clean outlines came from "the relatively art-heavy burden of marking each object with a special color to define how it should generate edges"; edges from depth and colour alone are "a little less precise". | OPINION | https://dukope.itch.io/mars-after-midnight/devlog/285964/working-in-one-bit |
| **SoundVizVR** (research) | Tested sound indicators above sound-making objects, on a map only, and both, for deaf and hard-of-hearing users; chose both for further development. The news page gives no data. | EMPIRICAL (thin: method and results not on the page) | https://www.rit.edu/computing/spotlights/soundvizvr-sound-indicators-accessible-sounds-virtual-reality-deaf-or-hard-hearing-users (paper: doi 10.1145/3517428.3544817) |
| Jain et al., CHI 2015 | Head-mounted visualizations of sound direction for deaf and hard-of-hearing users. | EMPIRICAL (snippet; the PDF downloaded but could not be read here) | https://soundability.eecs.umich.edu/img/portfolio/Jain_GlassEar_CHI2015.pdf |

**Lessons for the dream view:**
- A view that is better than normal vision gets used all the time (Detective Vision). The dream view is tied to
  Rest and Sleep, so the risk becomes "Rest to scout". The parity rule in §3.1 addresses it.
- Noise as a cost (Perception, Stifled) and stillness as a counter (Lion) are proven, readable rules. They match
  "quiet versus loud movement".
- Expanding pings and pulses are the genre's default (Dark Vision, sonar goggles, Stifled). That is why a travelling
  wave risks the "radar" feel the owner wants to avoid.
- An all-dark palette tires players within about an hour (Perception review). The dream view lasts only as long as
  a Rest or Sleep, so this is less of a risk.
- Clean outlines come from marking what should outline (Obra Dinn). The per-role ink share is that marking.
- Calm sound matters as much as the visuals ("way more ethereal", Dishonored 2).
- No shipped precedent found gives measured evidence on wallhack perception or on calm pulse rates. The pass marks
  will have to come from this game's own playtests.

**Pages that refused or could not be read:** gamesbeat.com (403), unrealengine.com (403), gamespot.com (403),
thelastofus.fandom.com and dishonored.fandom.com (402), epicgames.com help (403), bgolus.medium.com "The Quest for
Very Wide Outlines" (403), thump.vice.com (DNS failure), web.archive.org (not fetchable by the tool), the CHI 2015 PDF
(binary; no PDF tool on this machine), tomshardware.com (no article body). I did not guess their content.

---

## 6. Candidates for the smallest playable A/B (question 4)

Each candidate is a combination. They should run as **one-variable steps** (the feel-work rule), in this order:
1. The line technique (A against C), with the pulse fixed.
2. The pulse model (global, breathing radius, wave), with the lines fixed.
3. The disturbance and sensory model.

A look-only first build may fake percepts from true positions behind a dev parameter, only to judge the look. It
must never ship. Define the percept data shape first, so the sim model later replaces the source without touching
render.

### Candidate A: "Ink, inverted" (cheapest; closest to the concept image)

| Part | Choice |
|---|---|
| Lines | A dream variant of the `ink` pass (§2.1 A): white on black, soft thresholds, the role's ink share reused as its dream share, distance fade. Own Pokémon: alpha-edge outline or normal card (a variant). Other cards hidden. Shadow pass off. |
| Glow | A soft line profile at two radii (§2.2), no extra pass. Meets Q23.5 strictly. |
| Pulse | A global intensity curve with a small per-beat jitter. |
| Disturbances | Region highlights from a list of up to N percepts. No ripples, no silhouettes. |
| Senses | Sound only: footsteps from speed × weight, plus event sounds (casts, impacts). Distance loss, one occlusion test, a threshold by status. |
| Cost | GPU: +0.2 to 0.4 ms over the ink it replaces, minus shadows and hidden cards; likely at or below today's frame (estimate). Sim: per sleeper, at most K segment tests per evaluation. |
| Tunables (data) | Edge thresholds, the core and halo radii, per-role shares, floor and peak intensity, the curve's shape, the period, the jitter, the distance fade, N, the highlight radius, sound levels, the distance law, the wall loss, thresholds, the evaluation rate. |
| What to look for | Is the structure legible at the floor intensity? Is foliage noisy? Do lines shimmer when the camera orbits? Does the beat feel calm or like a flash? Can players say roughly where a disturbance was, and do they wake from Rest at sensible moments? |

### Candidate B: "Breathing awareness" (spatial pulse, richer disturbances)

| Part | Choice |
|---|---|
| Lines | As A. |
| Glow | As A, plus a single-channel blur of the line mask at quarter resolution for a wider halo. Whether this meets Q23.5 is a question for the owner. |
| Pulse | A breathing perception radius: the near world is clearer, and the clear zone swells and shrinks with the beat, plus slow world-space noise. No visible front. |
| Disturbances | Region highlight plus a soft ripple, plus a fading trail of percept points as effect sprites. Each mark is spread by its percept's uncertainty. |
| Senses | Sound plus ground vibration (weight-driven, ignores walls, needs ground contact, low precision). Percepts carry an uncertainty radius. |
| Cost | GPU: A plus the blur (+0.1 to 0.3 ms, estimate) plus trail cards (inside the particle budget). Sim: a second channel, no extra segment tests for vibration. |
| Tunables (data) | A's, plus the radius range and its phase relative to the beat, the noise scale and drift, ripple speed, width and life, trail spacing and life, vibration levels and range. |
| What to look for | Does the near-clear, far-dim world feel like "subconscious awareness", or does it hide too much? Do ripples read as radar? Do players learn the difference between "heard" (sound) and "felt" (vibration)? Do trails give away paths too exactly? |

### Candidate C: "Stable strokes" (geometry lines, snapshot senses)

| Part | Choice |
|---|---|
| Lines | Mesh feature edges built at load as soft fat lines, depth-tested against the world depth pre-pass (§2.1 C). Cards as alpha-edge outlines. |
| Glow | A soft profile across the line's width (alpha falloff), no post pass. |
| Pulse | The global curve (the same as A, so that step 1 compares only the lines). |
| Disturbances | Line brightness raised near percept points, in the line material. Ghost silhouettes at the highest strength only. |
| Senses | As A, but percepts refresh only at the heartbeat: snapshots that stay until the next beat. This is the model Blind would share. |
| Cost | GPU: 6 triangles per segment; the range's crease edges are an estimated 60k to 150k triangles against the strokes budget of 120k. Load time to build the edges, and a rebuild on `objectChanged`. |
| Tunables (data) | The crease angle, the line width and falloff, line shares per role, A's pulse values, the snapshot rate (tied to the beat), the silhouette threshold. |
| What to look for | Is stability worth the missing silhouettes and the load cost, compared with A? Does the snapshot rhythm feel natural, and does it read as less of a wallhack than continuous percepts? |

---

## 7. Open questions

1. Are other Pokémon ever drawn in the dream view, or only their percepts? Is the concept image's walking
   silhouette a percept (strength level 3), and at what distance?
2. How is the own Pokémon drawn: normally, as an outline, or hidden?
3. Are teammates perceived like anyone else, or always shown (as in the Blind concept's allied pulses)?
4. Is the view monochrome only, or do percepts take side colours?
5. Which signals stay in the dream view? CL-Q7 keeps attacks aimed at the player always visible. Are percept marks
   signals (registry and lint) or environment cues (`ENV_CUES`)?
6. Does a hit during Rest create a percept at its source, or show a direction?
7. The parity rule (§3.1): should the dream view ever show more than an awake Pokémon could hear?
8. Quiet movement on a keyboard: is a walk modifier wanted?
9. Per-species perception: prototype scope excludes per-species senses, and VISION.md wants lore-grounded traits.
   Which applies to the sleeper's perception, and when?
10. Continuous percepts or snapshots at the beat?
11. Audio: a heartbeat sound and a muffled mix? Both need recordings; the game has no sound effects.
12. Glow: does a blur of the line mask alone count as "depending on bloom" under Q23.5?
13. The camera while asleep: free orbit, slow automatic orbit, or fixed? The answer affects shimmer and whether
    afterimage trails are usable.
14. The dream shop panel: where does it sit, so that the world and its percepts stay visible?
15. Blind: does it keep the owner's "pulses wherever enemies are" concept, or adopt the sensory model (§4)?
16. Is the sleeper's sensing model the start of D26's sensing layer, which enemy AI may later use (F192)? If yes, it
    is a contract other systems read: `/grilling` before it is built.
17. Is smell in or out?
18. With "Signal pulsing" off (reduced motion), what does the dream pulse do: hold steady, or slow down?
19. A future networked mode: percepts are per viewer, so a server must send each player only their own (T2).
20. Is a pipeline swap between two graphs compiled in advance free of stalls on both backends? This must be measured
    before the switching design is chosen.
