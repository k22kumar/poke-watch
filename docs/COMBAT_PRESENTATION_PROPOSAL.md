# Combat presentation for Poke-Watch

_Research and design proposal · 3 December 2026 · Investigation_

## Executive summary

Keep the eight-direction pixel sprites. Let the sprite communicate effort and intent, let a compact world-space effect show the attack’s direction and reach, and place the response where the simulation resolves contact. A Tauros charge should read through its lowered pose, the body closing the gap, and the target’s reaction at contact. A projectile fired uphill should retain its real 3D path even as Charizard’s sprite changes direction relative to the camera.

Build on the existing simulation events, sprite playback, three.js effect batches and signal registry. The first useful addition is an action identity and a way to carry confirmed geometry, contact outcomes and cancellation through those seams.

- All 58 selectable forms have an eight-direction general-purpose Attack clip. Three substitute Charge for Shoot, and 36 lack a dedicated Faint clip. Put production effort into shared poses and effects, with exceptions driven by play.
- Spatial shots and beams already have launch and termination data. Melee, several telegraphs and body contact still use planar or approximate information. Represent the mechanics they have today and improve the event data where a stronger visual claim needs it.
- The three.js path already has an owner-approved signal language. The unresolved PvP questions are what information players may receive through cover, and how to deliver immediate feedback while waiting for the authority to confirm the result.

Start with Tauros, Venusaur, Pichu and Charizard. Compare current presentation, a shared hybrid treatment and an authored accent on identical gameplay traces. Include guard and reflection, elevation and stacked terrain, late events and reduced effects. Use existing Hold and carry rules where they apply, and synthetic presentation fixtures for player-to-player restraints.

[Evidence, repository audit, decision scores, type treatments and validation cases](COMBAT_PRESENTATION_APPENDIX.md)

## Evidence and design method

- **Developer practice.** Motion Twin timed *Dead Cells* attacks around a few key poses and used VFX for movement and force. Arc System Works controlled timing and poses to retain a hand-drawn look in *Guilty Gear Xrd*. That supports pose holds and crisp accents. Both productions had more control of the viewing angle or underlying rig than Poke-Watch has. [Motion Twin’s production breakdown](https://www.gamedeveloper.com/production/art-design-deep-dive-using-a-3d-pipeline-for-2d-animation-in-i-dead-cells-i-) · [Arc System Works’ GDC slides](https://www.ggxrd.com/Motomura_Junya_GuiltyGearXrd.pdf)
- **Developer practice.** Riot ties an effect’s prominence to gameplay importance and calls out alignment between visuals and hitboxes. Housemarque changed the construction of individual effects to solve specific visual problems in *Returnal*. Use stable threat silhouettes under load and choose sprites, ribbons or meshes by the spatial problem. [Clarity in League](https://www.leagueoflegends.com/en-us/news/dev/clarity-in-league/) · [Housemarque’s Returnal VFX breakdown](https://housemarque.com/news/2021/9/15/returnal-vfx-breakdown)
- **Empirical finding.** Lin and colleagues linked hit-stop, sound coherence and camera control to reported impact feel using player comments and comparisons across action games. This gives an order for testing feedback layers. It provides no causal estimate or PvP timing target for this project. [Lin et al., impact feedback study](https://arxiv.org/html/2208.06155)
- **Engineering precedent.** Riot documents local prediction with server correction, and withholding hidden-enemy state from clients. Apply these separation principles when a PvP authority exists. The choice between Poke-Watch’s natural camera visibility and optional eye policy still needs an owner decision for PvP. [VALORANT netcode](https://www.riotgames.com/en/news/peeking-valorants-netcode) · [VALORANT Fog of War](https://www.riotgames.com/en/news/demolishing-wallhacks-valorants-fog-war)

The Osborn–Parnes process structures the work. **Clarify** the minimum information players need to act. They need to know when and where a threat becomes active, what response is possible, and whether contact happened. **Ideate** by varying geometry, timing, binding, technique and feedback independently, then discard inconsistent combinations. **Develop** by comparing alternatives on the same actions. Use TRIZ separation in time for charge and impact, in space for sprite posing and attack paths, and by condition for decorative effects and network visibility. **Implement** begins with an experiment that has explicit exit criteria and a decision before promotion. [Creative Education Foundation’s CPS model](https://www.creativeeducationfoundation.org/what-is-cps/) · [Ritchey on morphological analysis](https://www.swemorph.com/pdf/tfsc-gma-basic.pdf) · [Nakagawa on TRIZ and USIT](https://www.osaka-gu.ac.jp/php/nakagawa/TRIZ/eTRIZ/epapers/e2004Papers/eNakaJAIST0402/eNakaTRIZIntro040825.html)

## Requirements and reusable components

Use these families to discover coverage. A move can combine several rows. Application to the game depends on its approved rules.

| Requirement | Interactions covered | Information the player needs |
| --- | --- | --- |
| Body or appendage contact | Punch, kick, bite, claw, jab, peck, horn or headbutt, wing or tail sweep, tackle, charge, slam, stomp, spin, lunge, repeat and simultaneous strikes | Acting body part when pertinent, direction and breadth, start of risk, actual contact and force |
| Moving threat or continuous path | Bolt, lob, homing or bouncing shot, pierce, split, return, volley, ray, beam, stream, spray, cone, wave or remote emission | Authorized source, current path and travel time, safe side, block/end point and persistence |
| Region or surface change | Blast, shockwave, moving or expanding area, trap, wall, dome, field, destruction and environmental reactions | Layer/elevation, boundary and activation, safe side, pulse or expiry |
| Participation in a physical or magical relation | Grab, bind, pin, wrap, lift, carry, drag, push, pull, disarm, throw, escape and release | Who is affected, restraint versus movement, attachment or tether, allowed response and end |
| Movement or displacement | Dash, jump, fall, land, fly, hover, swim, burrow, climb, teleport, phase, slide, roll, knockback and knock-up | Real displacement, direction, surface or medium transition, remaining danger |
| Defence or interaction result | Guard, block, parry, deflect, reflect, redirect, dodge, absorb, armour, immunity, barrier, clash or guard/posture break | Actual result, damage or displacement if applied, new ownership of redirected threats |
| Action or actor state | Anticipate, charge, channel, aim, execute, recover, cancel, feint, interrupt, flinch, stagger, stun, knockdown, immobilize, launch, defeat or transform | Phase, viable counterplay, state and transition |
| Resource, status or identity | Generation, consumption, transfer and depletion, healing, buffs, debuffs, coats, cleansing, burns, freezing, poison, paralysis, slowing, sleep, confusion, concealment, reveal, detection, summons, duplication, illusions, copying, passives | What changed, target, threshold if relevant, duration or end, authorized identity |

A **cue** binds a visual or audio composition to a phase, confirmed outcome or state interval. A cue can include a pose, visual layers, recorded sound and optional local feedback.

| Reusable family | Parameters and uses |
| --- | --- |
| **Card** | Point highlight, pixel projectile, symbol or authored silhouette. A burst is a timed card with optional fragments. |
| **Ribbon** | Ordered points, width and cross-section. Covers lines, slash crescents, spirals, segmented tethers, trails and beams. A thin tube variant preserves form along the camera axis. |
| **Surface mark** | Reference surface and footprint. Covers strips, rings, sectors, decals and textured planes. Clip or split them according to project geometry and layer. |
| **Volume shell** | Ball, capsule, cone, box, cylinder, wall, dome or authored hull. Use a sparse rim, cap or cross-section when height and depth matter. |
| **Emission** | Count or rate, source, spread, lifetime and inherited velocity. Supports particles, debris, droplets and afterimages. |
| **Sprite pose** | Resolved clip or held frame, timing remap, bounded pivot offset or tilt, and optional separately authored appendage. Can add recoil and settle. |

Geometry defines shape. Binding defines reference frame. Timed motion defines change. Appearance defines style. Lifecycle governs visibility in time and outcomes select responses. Billboarding, distortion and batching are implementation techniques. Gameplay owns a ballistic or homing path when it determines contact. Local motion can shape a decorative fragment. A fist silhouette is card art. A punch combines a pose, optional fist card, thrust and confirmed response.

## Anatomy, animation and spatial alignment

### Body capabilities and attachments

Retain the existing body and anatomy records as sources for dimensions and the eye. Add presentation roles as moves require them. A posture/profile can publish feet, body core, eye, mouth, horn, hand, foot, claw, wing, tail, vine, shell, emitter or named sub-body roles. Use explicit IDs and side/group membership for four arms, multiple heads, independently attached parts and asymmetrical sprites. Store body-local right/up/forward coordinates in metres or normalized dimensions with one conversion at load. A capability such as emitting energy can use several physical roles. Species shape supplies defaults. Existing gameplay rules still select legal actions.

Use a validated instance anchor for a named anatomical accent. A generic body-centred cue can use a role default or body core when the meaning holds. A missing exact anchor suppresses the anatomical layer and keeps the core cue. Invalid capability/pose pairings fail authoring validation. For Tauros’s existing Wrap, try a restrained contour or a confirmed whole-body Hold treatment. A depicted tail wrapping the target would imply details absent from the current data.

The world anchor stays stable through a camera-relative row change. Optional per-direction or per-frame pins tune a local masked accent on the drawing. The pins never move the flight path, reach or contact. Resolve body-local points from the interpolated feet/root, with body yaw giving forward and right and world up giving the default third axis. Use a simulation-supplied pitch or support frame only when the action binds to it. Use an explicit mirror map for asymmetrical anchors and avoid tweening across appendage identities. Transformations switch profile on the authoritative form change. Launched threats retain their original binding unless a rule explicitly rebinds them.

| Situation | Treatment |
| --- | --- |
| Movement, body facing and aim disagree | Keep all three vectors distinct. Use committed or tracked aim for the threat. Choose the sprite row from body/action facing relative to the viewer. Hysteresis can stabilize row choices while preserving attack timing and placement. |
| Short lunge, windup, swing or stomp | Anchor the effect to the simulation transform history. Use grounded preload, brief pose hold or lean, and a settle. Pivot small sprite offsets at the feet or hover centre. Keep collision and aim on the physical transforms. |
| Pitch, air and camera-axis motion | Use the actual 3D origin and path. Use a cap, depth-separated beads or a cross-section on a foreshortened path. Add feet-to-surface shadows or allowed altitude cues when they resolve depth ambiguity. |
| Uneven floor, roof or liquid | Resolve a surface reference and normal from the mechanic. Reuse the under-overhang approach for actor marks. Project a ground-targeted cue from its intended layer. For airborne effects use a world volume and a footprint only when it communicates the correct exposure. |
| Wall, first contact or muzzle inside a collider | Draw the simulated cast and stop. Show a small obstruction response for an authorized blocked launch. If the solver reports immediate contact, use that point and suppress degenerate path geometry. A visual anchor can never advance a shot past a wall. |
| Occlusion and depth | Share the renderer’s depth test for physical layers. Preserve crisp cutout silhouettes, stipple and nearest filtering. Prefer sparse cutout masks over stacked large translucent cards. Use the existing composited signal pass where approved rules allow a cue through cover. |

Use the existing hit-frame remap for release timing. Start with a held pose, one short anticipation, controlled recoil, follow-through and occasional pixel smear. Compare small local tilt and one-pixel-scale pose offsets at the actual display distance. Use lower bounds for tiny or rigid sprites. Establish foot drift tolerance through captures. Large rotations, skew and mesh warps can damage pixel clusters and stance. Reserve layered appendages and authored key poses for common measured failures. Test fist, claw or jaw art against a simple thrust on an identical trace. Reject a fist accent if players mistake it for an independently colliding projectile.

## Visual and audio language

The current crosshair carries aiming and obstruction. The signal registry owns warnings, side traits and occlusion. Physical layers explain what acted. Preserve the two-tone keyline and the existing non-colour side traits.

| Information | Proposed treatment |
| --- | --- |
| Light/heavy, melee/ranged | Light uses a compact pose accent and short dry transient. Heavy uses a readable preload where mechanics allow, stronger follow-through and a lower impact body. Melee shows a local sweep or body closure. Ranged shows a release and travelling core or a continuous path. |
| Range, elevation and phase | When a threat needs warning, show a patterned boundary and a readable onset. Switch to a stable active core. Let the physical layer dissipate after the active outline clears. Use a boundary tied to the true footprint and altitude. Ordinary quick attacks can rely on pose, sound and path. |
| Defence and counterplay | Reuse the shield and deflection spark conventions. For unblockable, interruptible, uninterruptible, grabbable, armoured, resistant and invulnerable states, add a proven non-colour distinction when the rule exists and a player can act on it. Begin with a contour treatment or local status icon. |
| Results and material | A hit gives a compact directional impact at contact. A block compresses at the barrier. A parry uses a sharp syncopation. Absorb pulls inward. Terrain uses a surface-normal accent. A miss can finish the swing without target feedback. Distinguish clashes, immunity, displacement and redirection via their reported outcomes. |
| Sides, types and statuses | Preserve approved edge, stroke and variants. Add teammate treatment after approval. Type style combines palette, signature silhouette/motion and a texture or recorded timbre. Show status or resource changes with restrained target cues or local HUD feedback. |
| Off-screen threats and access | Give an authorized incoming threat a directional visual and audio alternative at equivalent precision and timing. Preserve the absence of a proximity locator. Keep aim steady and test optional peripheral acknowledgement for significant events. |

Use short recordings for cue start/release, material contact and optional elemental character. Anchor shared world sounds to authorized locations. Reserve local confirmation and a mix slot for urgent cues. Cap duplicate voices in dense exchanges while retaining distinct gameplay outcomes. Provide visual alternatives for important audio at the same disclosure level. The current combat audio methods are stubs. Recordings, routing and mix tests are genuine prototype work. [Project audio decisions](AUDIO.md) · [Xbox guidance on alternative channels](https://learn.microsoft.com/en-us/xbox/accessibility/xbox-accessibility-guidelines/103)

## Architecture and data contracts

The fixed tick owns action phases, targeting, attack volumes, contact and outcomes. A presentation adapter reads those facts and binds cues through the current renderer, signal registry, audio and UI. A network authority, when one exists, supplies an authorized view of the same facts. The current solo loop can drive the adapter directly.

```mermaid
flowchart LR
    accTitle: Combat facts and presentation
    accDescr: Inputs and move rules feed simulation. Simulation publishes combat facts and state, which pass through an audience policy before the presenter drives sprite, effects, signals, audio and UI.
    input["Input and move rules"] --> sim["Simulation and spatial queries"]
    sim --> facts["Action facts and active state"]
    facts --> audience["Audience and visibility policy"]
    audience --> presenter["Cue lifecycle and bindings"]
    content["Presentation profiles and presets"] --> presenter
    presenter --> world["Sprite and world effects"]
    presenter --> signals["Signals, audio and local UI"]
```

An audience policy authorizes a subset of combat facts for each viewer. The presenter combines those facts with presentation data and hands the result to existing output interfaces.

| Record | Ownership and minimum fields |
| --- | --- |
| Move and action | Keep `MoveSpec` and current mechanics. A binding relates a move/archetype and optional performer capability to a presentation preset. Gameplay chooses phase timing, targeting and volume. |
| Body presentation | Form, supported posture, stable roles and side IDs, named world anchors and optional row/frame pins. Refer to existing measured sprite/body data. Resolve by form or profile revision. |
| Preset | Typed hook, primitive family, spatial binding, pose and audio references, allowed parameter overrides, priority, audience meaning, expiry and fallback. Resolve shared family preset → element appearance → explicit move override → performer binding. Accessibility selects an equivalent treatment and scales optional layers. Reject invalid combinations on load. |
| Action phase | Match epoch, action ID, actor ID/generation, move or presentation key, phase, authoritative tick, event ordinal and optional prediction input key. Include expected release/end when known, and target or aim frame when authorized. Start, commit, phase update, end or cancel. Use a bounded reason enum for cancellation. |
| Contact result | Event and action IDs, tick, ordinal, emission/target refs where applicable, outcome, point and normal when supplied, surface/material, incoming and outgoing direction, and permitted consequences such as damage/displacement. Distinguish solver point, body estimate and unavailable. Keep movement collision and attack contact distinct. |
| Persistent state | Stable instance ID, revision, start/end tick, phase, world binding or state reference and audience. Projectiles, fields, statuses, sustained links and their looping sounds can own independent lifetimes. |

**Lifecycle.** Begin can create a pose and windup layer. Commit turns on the correct path or volume cue. Miss can show swing or termination. Contact cosmetics play once for the associated confirmed outcome. A world strike has its own contact, distinct from a damaging actor hit. Process a same-tick contact before retiring its effect. Use a small typed result vocabulary for damage, guarded/brace, parry, absorb, immune, redirect, world contact, clash and denied restraint as these results are available. A guarded response can carry reduced damage and displacement separately. Correlate current events such as `hit` and `shotEnd` before choosing feedback. Preserve separate piercing, repeated and mutual hits using stable event order. Reflection updates velocity and ownership atomically where gameplay changes them. Duration cues evaluate against displayed simulation time, with a local clock for decorative decay.

Scope instances to an action, an ongoing entity/effect or local UI. Cancel, removal or terminal phase releases action layers and stops or fades loops. Committed hazards and projectiles survive while their own sim state is active. Snapshot readers reconstruct ongoing state at elapsed time without replaying stale impacts. Pool-slot generation prevents attachment to recycled entities. A bounded dedupe and reorder window handles duplicate terminal events and delayed references. Key terminal records by instance and generation. Track state and visibility revisions so an old start cannot reopen a canceled or revoked cue. A future transport should deliver or repair semantic transitions and snapshots. Continuous cosmetic updates can be lossy. Reset or seek clears presentation state and rebuilds from authorized active records. Manifest/version matching keeps compatible definitions on network clients.

Start with the existing `windup`, `cast`, `beam`, `shotEnd`, `hit`, `parry`, `brace` and `contact` producers. Stamp correlation at gameplay producers when needed. A planar query or a damage routine that gives a body estimate can drive a general reaction. Use a marked estimate or omit precise contact detail until an accurate point is available. The adapter cannot infer impact from proximity or write gameplay state. Protect current hashes and layer boundaries.

## PvP, accessibility and performance

- **Prediction and cadence.** Predict a cheap owner-only effort pose and input acknowledgement. A soft predicted release is optional if correction can retire or rebind it and it carries no unconfirmed hit information. Reconcile the prediction key to an action ID once. Observers consume authoritative phases on the display timeline. A late warning shows the current phase without implying a grace period. Log warning-window failures for the networking/gameplay decision. At low frame rate, process all state transitions and coalesce optional feedback. Test presentation-only pose holds and contact audio while input, simulation and combat camera keep cadence. The existing solo accumulator slowdown needs a separate PvP decision.
- **Visibility.** Filter sensitive refs, coordinates, trajectories, audio and snapshots before delivery under the selected PvP policy. Apply the same authorization to shadows, particles, captions, hit numbers and sound. Keep the established attack-warning semantics. Decide what portion of an incoming threat may be readable while its source is concealed. Camera depth then controls physical occlusion. A spectator or replay viewer receives the appropriate authorized feed, including only live-player information in a player replay unless the mode grants more after the match.
- **Access.** Preserve side, timing, danger and outcome without colour or audio alone. Support reduced motion and pulse, stable outlines, suppressed flashes and particles, shake off, adjustable mixes and equivalent concise cues. Preserve spatial disclosure at all settings. Review combined worst-case footage for photosensitivity, including UI and repeated simultaneous moves. Apply Xbox XAG 118 and use the WCAG 2.3.1 general/red flash threshold method in recorded-frame checks. [XAG 103](https://learn.microsoft.com/en-us/xbox/accessibility/xbox-accessibility-guidelines/103) · [XAG 117](https://learn.microsoft.com/en-us/xbox/accessibility/xbox-accessibility-guidelines/117) · [XAG 118](https://learn.microsoft.com/en-us/xbox/accessibility/xbox-accessibility-guidelines/118) · [WCAG flash thresholds](https://www.w3.org/WAI/WCAG21/Understanding/three-flashes-or-below-threshold.html)
- **Priority and cost.** Reserve capacity for authorized imminent threats and local defence, then retain persistent hazards and important outcomes before optional trails, particles, glows, debris and duplicate sounds. Budget by time-to-danger, gameplay relevance and projected pixel coverage. Aggregate cues only where all actionable boundaries survive. Use shared atlases, instancing, bounded pools, cached presets and decorative culling. A cheap authored card can beat a CPU mesh update. A procedural ribbon earns its cost when it follows changing 3D endpoints. Start from the project’s reference 4.0 ms GPU p95 at 1080p WebGL2 and 0.64 ms effects share, then measure headroom on the accepted 3D range, a dense fight and a low-spec device. [Project render budgets](RENDER3D.md#budgets-q20-recalibrated-by-i2a) · [three.js instancing documentation](https://threejs.org/docs/pages/InstancedMesh.html)

## Example compositions and authoring

| Composition | Shared components and truth source |
| --- | --- |
| **Tauros Tackle** | Tackle is a dash with a following damage zone. With actor collision enabled, the charge can hit on touch and strikes each eligible opponent once. Use an Attack pose and body-root lean, a ribbon from real movement and one accent per confirmed result. Show the resulting displacement, including the weight-based push when variant C applies. Bind any actionable edge to the live zone. |
| **Venusaur Vine Whip** | Current strike footprint and Attack pose, plus a thrust-aligned ribbon. Compare a sparse abstract stroke with an original vine accent rooted at a validated plant anchor. The decorative root and tip follow the authored pose. Contact and threat coverage use the current strike facts. |
| **Charizard Ember and Pichu Thunder Shock** | Ember is a bolt and Charizard has Shoot. Pichu’s Thunder Shock is a chain and deliberately selects Charge. Use the bolt’s travelled path and the chain’s ordered endpoints under the current rules. Test the separate missing-Shoot fallback with Togepi’s Fairy Wind in a short range trace. Tapered Fire flecks and angular Electric branches change the theme without claiming a new trajectory or extra target. |
| **Guard, parry and reflected shot** | Registry guard/spark cues and event-specific audio. A reflected core pivots at the recorded contact, updates the side, and retires its old directional trail. |
| **Delayed area, field and beam** | Capture Togekiss’s Ancient Power as the current delayed-area case and Azurill’s Bubble Beam as the current beam case where the range exposes them. Give a delayed impact the intended surface, a field its authorized edge while live, and a beam its actual end points and width with a cap for axial views. |
| **Tauros Wrap, prop carry and synthetic restraint/throw** | Reuse existing Hold and carry where applicable. A link reads endpoints and the target’s state while the relation persists. If physical contact is approved and can be depicted, use an attachment and complementary pose. For uncertain anatomy use a contour or authorized tether. For a carry use the carrier’s declared grasp or support region and the target’s authoritative carried transform. One compatible body pose can brace against the held object. For a size mismatch keep the contact symbol and do not stretch either sprite. Release ends the link before rendering actual target flight. |

A designer uses the current move definitions and chooses a family preset, verified bindings and theme. Start with field-level overrides and a few recorded outcomes. Preview on the target species, a fallback species and a size extreme. Validate asset refs, direction coverage, possible bindings, phase and geometry bounds, visibility meaning, fallback equivalence and cleanup. Reuse the range, capture mode, signal sheets, anatomy lint and perf tools. Add a debug view for action IDs, body/attack volumes, world anchors and projected sprite pins, occlusion, pool pressure and cue timing. Scrub one input trace from several camera angles while inspecting the same event IDs in the visual and audio timelines.

Keep source, authorship, license version, credits, modifications and redistribution permissions with new assets. Use existing project art for comparison and record or commission original reusable combat audio. SpriteCollab publishes CC BY-NC 4.0 terms and credits. Review the exact entry, its provenance and underlying Pokémon rights before integrating more third-party material. Use custom effects through a typed interface that requires input facts, bounds, priority, audience, lifetime and an equivalent low-cost critical cue. [SpriteCollab license](https://github.com/PMDCollab/SpriteCollab/blob/master/LICENSE.md) · [Project asset inventory](ASSETS.md)

## Prototype, decisions and roadmap

1. **Capture the reference.** Use the current 3D range with approved camera, pixel art and signals. Record Tauros Tackle/Wrap, Venusaur Vine Whip, Charizard Ember and Pichu Thunder Shock, plus guard/deflection. Capture a direct beam and a delayed area from the range or a fixture. Use an overhang and stacked surfaces. Use Pichu versus Venusaur for a size mismatch. Add one short Togepi Fairy Wind trace to exercise the Shoot fallback and use Onix as a giant stress target without changing hero selection.
2. **Compare four treatments on identical traces.** A is current playback. B adds restrained procedural pose changes only. C adds abstract world-space cues and confirmed contact to B. D separately compares a representational vine/claw card and one shared authored key pose. Use a short synthetic hand strike to test the fist-card hypothesis if an approved contact move cannot exercise it. Test a flank, an axial view and a high pitch. Blind labels, balance order and record recognition, spatial errors, target feel and author effort. Use fixtures for unapproved player restraints, airborne steering and layered environments where they cannot be exercised as approved live mechanics.
3. **Prove lifecycle and clarity.** Exercise a beam against cover, cancel a warning, reflect a shot, transform or remove a participant, and reconstruct a field from a snapshot. Run a synthetic six-actor burst with jitter and reduced/muted settings. Advance the hybrid if it preserves authority, improves spatial understanding and earns a meaningful satisfaction gain within budget. Drop an anatomical accent if it adds little or implies incorrect reach. Prioritize better contact facts if they are the limiting variable. Simplify the preset grammar if common moves need repeated overrides. See the appendix for the gates and test matrix.
4. **Integrate on the 3D route.** With approval, land a bounded default-off experiment. Owner play determines promotion. Follow the existing X1a/X1b cutover. Do durable integration on the accepted 3D path and connect live hazards and layered environment effects through I4/G2b as those systems land. Pilot more moves before expanding to the roster. Scope network transport, generalized player restraints and production tooling when the corresponding rules or authoring workload justify them. [Roadmap and approvals](ROADMAP.md) · [Experiment process](PROCESS.md#experiments)

| Owner decision | Recommendation and consequence |
| --- | --- |
| What may a player learn through a wall? | Keep approved solo rules in the prototype. Play natural camera visibility and eye-gated visibility in the same corner encounter for PvP. Separately decide whether an allowed warning may reveal its exact origin. This governs peeking, off-screen cues and what leaves the server. |
| How literal and strong should contact look? | Start with grounded poses, short impact accents and steady aim. Compare a hand silhouette and a shared authored pose with the abstract treatment. Choose strength and permitted motion after the playable comparison. |
| Which interactions move into real play? | Start with existing range and guard. Physical player restraints, lifts, full aerial controls and new warning mechanics need their own approval. Approval to try the experiment and approval to ship it are distinct. |
| What conditions define launch performance and fairness? | Confirm target browsers, lowest supported device, match size, observer visibility and desired replay behavior before setting production limits. Use the project baseline and a synthetic six-actor fight for the first comparison. |

Test two assumptions before investing in roster-wide assets. Coarse poses with accurate world cues should read along the camera axis. Lawful threat cues should still support counterplay with reduced effects and delayed packets.
