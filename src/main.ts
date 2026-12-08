// Entry: wires sim (fixed 60 Hz), renderer, UI, audio and input together.
import { buildRecap, debugLine } from './sim/caplog';
import { Audio } from './audio/audio';
import { Input } from './input/input';
import { MODES } from './mods';
import type { Mode } from './mods/types';
import { BIOMES, STAGES } from './rules/stages';
import { withLook } from './rules/styles/looks';
import { SPECIES_BY_ID } from './rules/species';
import { Renderer } from './render/renderer';
import { aimRayOf, lookDelta, runFrame } from './render/hostframe';
import type { ViewSample } from './render/camera';
import { botInput } from './sim/bot';
import { damagePlayer, killEnemy } from './sim/combat';
import { spawnEnemy } from './sim/enemies';
import { spawnBody } from './sim/bodies';
import { applyAgent } from './sim/cells';
import { startEvolution } from './sim/evolution';
import { HABITAT_TARGETS, MESH_TARGETS, RANGE_TARGETS } from './rules/targets';
import { controlRoster, type ReadinessCheck } from './sim/playability';
import { defaultRules } from './rules/defaults';
import { bodyOf, runSizeRules } from './rules/sizing';
import { anatomyOf } from './rules/anatomy';
import { cameraDistance, FRAMING } from './rules/framing';
import { startObjective } from './sim/objectives';
import { createRun, disposeRun, startStage, step } from './sim/run';
import { memberCombat, setBalance, whyOf } from './sim/balance';
import { BalanceFile, summary as balanceSummary } from './ui/balancelive';
import { BalanceView } from './ui/balanceview';
import { bootRapier } from './physics/web';
import { bootRecast } from './nav/web';
import { bootThree } from './render/threeload';
import type { ThreeView } from './render/threehost';
import { artMetrics } from './render/metrics';
import { LOCATIONS } from './world/locations';
import { HABITATS } from './world/habitat/recipes';
import { HabitatError } from './world/habitat';
import { mapChecksum } from './world/maps';
import { loadInfo, mapErrorMessage, worldgenFromQuery } from './world/replay';
import type { InputFrame, SimContext, SimEvent } from './sim/types';
import { UI } from './ui/ui';
import { PerfHud } from './ui/perfhud';
import { CamLab, type LabStation } from './ui/camlab';
import { HudLab } from './ui/hudlab';
import { reticleSize, reticleSvg, type ReticleState } from './ui/reticle';
import type { Rig3D } from './render/rig3d';
import { CAMERA_DEFAULT, CHASE_CONFIG, RETICLE_Y, cameraPreset } from './render/camera';
import { graphicsBackend, loadSettings, SETTINGS_DEFAULT, signalsPulse } from './ui/settings';
import { pageSetup, shippedRules } from './rules/shipped';
import { deepMerge, type DeepPartial } from './core/util';
import type { Rules } from './rules/defaults';
import { worldOf } from './sim/worldquery';
import { signalLookFrom } from './rules/signals';
import { bodyPolicyFrom } from './rules/visibility';
import { teamPalettes, toHex } from './rules/teamcolours';
import { cries } from './assets/cries';
import { artLoader } from './assets/loader';
import { matchArt, wholeLine } from './sim/matchart';
import { ALL_MAP_IDS, mapById } from './rules/maps';
import { needsShapes } from './world/gen';
import { CUE_MESSAGE_RADIUS } from './rules/stationcues';
import { cueNear } from './render/world3d/present3d';
import type { ThreeWorld } from './render/threehost';

const params = withLook(new URLSearchParams(location.search));
/** The page (task X1a, the cutover; rules/shipped.ts pageSetup): with no query the game is the 3D training range on the
 *  3D stack (Rapier, the navmesh, the generated range, the three.js scene, shots from the eye). `?mesh=<map>` plays
 *  another authored 3D map (the shape test ground needs the shape switch, `?shapes=1`; task SH2). `?tiles=1` (dev only,
 *  until X1b) is the frozen tile game, where the old flags (`?mesh=`, `?physics=rapier`, `?nav=navmesh`,
 *  `?render=three`) turn the 3D pieces on as before; the tile browser gates use it. Rapier, recast and the three.js side
 *  file are fetched once at boot (createRun stays synchronous) */
const page = pageSetup(params, { has: (id) => !!mapById(id), needsShapes: (id) => needsShapes(mapById(id)!), ids: ALL_MAP_IDS });
for (const w of page.warnings) console.warn(w);
/** ?tiles=1: the frozen tile game (D8), until X1b deletes it */
const tilesPage = page.tiles;
const meshMap = page.mesh;
const physicsEngine = page.physics;
const navEngine = page.nav;
const renderEngine = page.render;
// Pokémon collision is on by default on the 3D stack (tasks PC, PC-R, PC-P): an old link's `&collide=...` is ignored
let three: ThreeView | null = null;
/** the scene's map for a run (bootThree): the station message reads its plates (G1b) */
let threeWorld: ((c: SimContext) => ThreeWorld) | null = null;
/** the station message (task G1b; owner's answer 2): near a waiting station's plate, its name and why it waits */
const stationCueTick = (c: SimContext) => {
  if (!threeWorld) return;
  const w = threeWorld(c);
  ui.stationCue(w.cues ? cueNear(w.cues, w.model, c.player.x, c.player.z, CUE_MESSAGE_RADIUS) : null);
};
/** a run being replaced or dropped frees what it owns outside the JS heap (its physics world: S1 §6) */
const dropRun = (c: SimContext | null) => { if (c) disposeRun(c); };
/** ?evolve=<seconds>: the dev Breakthrough trigger (sim/evolution.ts), once per run; -1 = none */
let evolveAt = params.has('evolve') ? Math.max(0, Number(params.get('evolve')) || 1) : -1;
const DEFAULT_SPECIES = 'charmander';
const canvas = document.getElementById('game') as HTMLCanvasElement;
const audio = new Audio();
const input = new Input(canvas);

// defaults and the migration of a saved copy (third person for new players; a camera the player picked is kept): ui/settings.ts
let savedSettings: unknown = {};
try { savedSettings = JSON.parse(localStorage.getItem('poke-watch.settings') ?? localStorage.getItem('bonklab.settings') ?? '{}'); } catch { /* storage unavailable */ }
const settings = loadSettings(savedSettings);
input.setBindings(settings.keys, settings.pad); // R6c: the player's saved bindings (input/bindings.ts)

let renderer: Renderer;
let ctx: SimContext | null = null;
let current: { mode: Mode; species: string; seed: number } | null = null;
let paused = false;
let acc = 0;
let hitstop = 0;
let lastFrame = performance.now();
let fps = 60, fpsAcc = 0, fpsN = 0;
let god = false;
const perf = { sim: 0, render: 0 };
// ?perf=1: the dev frame-time overlay (ui/perfhud.ts). Without the query it is never built and frame() skips it
const perfHud = params.has('perf') ? new PerfHud() : null;
// the camera lab (?camlab with ?render=three; docs/RENDER3D.md "Camera lab"): a readout of the game's camera and
// keys that restart the exercise as another Pokémon or from another start point. Absent without the parameter
const camlab = renderEngine === 'three' && params.has('camlab');
let lab: CamLab | null = null;
/** mouse look consumed this frame (|dx| + |dy|), for the overlay */
let lookMoved = 0;
const autoplay = params.has('autoplay');
// ?capture=1: the loop stops advancing on its own; tools call pokewatch.advance(seconds) to step the sim at
// exactly 60 Hz and draw one frame, and presentation randomness is seeded, so shots are repeatable.
const capture = params.has('capture');
if (capture) { let s = 0x9e3779b9; Math.random = () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const speed = Number(params.get('speed') ?? 1);

/** the signals' look (task I2c): the player's team colours and pulse choice (Settings; 'auto' follows the system's
 *  reduced-motion setting), and the look sheet's dev parameters (?sigkey, ?sigunder, ?sigpat) */
const reducedMotion = typeof matchMedia === 'function' ? matchMedia('(prefers-reduced-motion: reduce)') : null;
function applySignalStyle() {
  if (!renderer) return;
  const dev = signalLookFrom(params);
  renderer.signalStyle = { palettes: teamPalettes(params.get('team') ?? settings.teamColours, settings.ownColour, settings.hostileColour), pulse: signalsPulse(settings.signalPulse, !!reducedMotion?.matches), look: dev.look };
  renderer.telegraphPattern = dev.telegraphPattern;
  // the signal check reads full-strength strokes: no pulse (tools/three-signal.mjs); ?sigkinds draws the same grid of
  // every kind without the check's cards (the signal sheet)
  if (params.has('signalcheck') || params.has('sigkinds')) { renderer.signalCheck = true; renderer.signalStyle.pulse = false; }
}
reducedMotion?.addEventListener?.('change', () => applySignalStyle());

function ui_applySettings() {
  applyMix();
  applySignalStyle();
  input.setBindings(settings.keys, settings.pad); // R6c: the player's saved bindings (input/bindings.ts)
  if (ctx) ctx.rules.combat.mode = settings.combat;
  if (renderer) { renderer.quality = settings.quality; renderer.cam = cameraPreset(tilesPage ? settings.camera : CAMERA_DEFAULT); renderer.shakeScale = settings.shake; renderer.fovOffset = settings.fov; input.chase = renderer.chase; if (!renderer.chase) input.releaseLock(); resize(); }
  try { localStorage.setItem('poke-watch.settings', JSON.stringify(settings)); } catch { /* storage unavailable */ }
}
const ui = new UI({
  // Start / Restart run inside the button's click (a user gesture): take the mouse there, so the run starts with mouse look
  start: (mode, species, seed) => { startRun(mode, species, seed); captureForPlay(); },
  resume: (via) => resumeFromMenu(via),
  restart: () => { if (current) { startRun(current.mode, current.species, (current.seed + 1) >>> 0); captureForPlay(); } },
  quit: () => { cancelEnd(); artWait = null; ui.matchLoading(false); dropRun(ctx); ctx = null; (window as any).pokewatch.ctx = null; paused = false; audio.setPaused(false); audio.titleMusic(); input.releaseLock(); ui.title(); if (!tilesPage) makeBackdrop(); },
  portrait: (id) => renderer?.portrait(id),
  fetchPortrait: (id) => artLoader.fetchPortrait(id),
  // ahead of Start: the picked hero's line and what the mode shows (a guess at matchArt, which reads the run; Start still
  // waits for the real set)
  prefetch: (mode, species) => {
    const sp = SPECIES_BY_ID[species];
    if (!sp) return;
    const ids = [...wholeLine(sp).map((s) => s.id), ...mode.mods?.flatMap((m) => m.shows ?? []) ?? []];
    if (mode.id === 'range' || mode.id === 'range-swap') for (const set of [RANGE_TARGETS, HABITAT_TARGETS, ...Object.values(MESH_TARGETS)]) for (const t of set.targets) ids.push(t.species);
    void artLoader.ensure(ids);
  },
  sound: (k) => { audio.unlock(); if (k === 'ui' || k === 'move') audio.uiMove(); else if (k === 'back') audio.uiBack(); else if (k === 'denied') audio.uiDenied(); else audio.uiConfirm(); },
  settings,
  cry: (id) => { audio.unlock(); audio.cry(id, { volume: 0.5, gate: 0.25 }); },
  resetSettings: () => { Object.assign(settings, SETTINGS_DEFAULT, { keys: {}, pad: {} }); ui_applySettings(); },
  preview: (kind) => {
    audio.unlock();
    if (kind === 'cry') audio.cry(ctx?.player.species.id ?? 'charmander', { volume: 0.8, gate: 0 });
    else if (kind === 'sfx') { audio.release('flamethrower', 'cone', 'blaze'); setTimeout(() => audio.impact('blaze', false, 2), 220); }
    else audio.chest();
  },
  applySettings: () => ui_applySettings(),
  signals3d: renderEngine === 'three',
  tileWorld: tilesPage,

  tuning: () => ({
    rules: ctx?.rules ?? {},
    ctx,
    god: (on) => { god = on; },
    killAll: () => { if (!ctx) return; const E = ctx.enemies; for (let i = 0; i < E.hi; i++) if (E.alive[i]) killEnemy(ctx, i); },
  }),
  dev: params.has('dev'),
  roster: () => playRoster(),
  sizeRules: () => runSizeRules(ctx),
  become: (id) => become(id),
});

// the gameplay HUD's layout (task HU, docs/tasks/hud-console.md). The 3D game starts in the right console (owner,
// 2026-11-28: "keep the updated HUD for now and I change it later"; not accepted as final); the tile game keeps the HUD
// as it was. ?hud=console or ?hud=classic chooses either. ?hudlab adds keys that flip the layout in a running fight and
// force what the console shows (ui/hudlab.ts); without it nothing of the lab runs
if ((params.get('hud') ?? (renderEngine === 'three' ? 'console' : 'classic')) === 'console') ui.setLayout('console');
const hudlab = params.has('hudlab') ? new HudLab({
  layout: () => ui.layout,
  setLayout: (l) => ui.setLayout(l),
  force: () => ui.force,
  setForce: (f) => { ui.force = f; },
  reflexMax: () => (ctx ? memberCombat(ctx, ctx.player.m).reflexCharges : 2),
}) : null;
if (hudlab) (window as any).pokewatchHudLab = hudlab;

// balance rules (task BR, docs/BALANCE_RULES.md): the bundled rule file, reloaded on save under `npm run dev`. With
// `reload: now` a saved change reaches the running match at once (recorded in the run with its tick); with `reload:
// restart` it waits for the next match. ?balance=why opens the "why" view
const balanceFile = new BalanceFile();
const balanceView = params.get('balance') === 'why' ? new BalanceView() : null;
balanceFile.onChange = (p) => {
  if (p.set.reload === 'now' && ctx) { setBalance(ctx, p.set); ui.banner('Balance rules reloaded', balanceSummary(p), 3); }
  else ui.banner('Balance rules saved', `${balanceSummary(p)}. They apply when the next match starts.`, 3);
};

// developer roster (docs/PLAYABILITY.md): the sim grades every species; the browser adds that the game has its sprite
// art (the manifest lists it: the art itself loads when a match needs it)
const ART_CHECK: ReadinessCheck = { id: 'art', severity: 'block', test: (sp) => (artLoader.has(sp.id) ? null : 'no sprite art') };
function playRoster() { return controlRoster(tilesPage ? defaultRules : shippedRules(), [ART_CHECK]); }
/** restart the current run (same mode and seed) as another selectable species */
function become(id: string): boolean {
  const r = playRoster().find((x) => x.id === id);
  if (!current || !r || r.tier === 'unavailable') return false;
  startRun(current.mode, id, current.seed);
  return true;
}
/** the camera lab's restart: the same run again (mode and seed; `species` null keeps the Pokémon), so the targets walk
 *  the same paths at the same times, with the Pokémon at `st` and the view turned to its yaw at the neutral pitch */
function labRestart(species: string | null, st: LabStation): boolean {
  if (!current) return false;
  if (species && species !== current.species) { if (!become(species)) return false; }
  else startRun(current.mode, current.species, current.seed);
  const c = ctx;
  if (!c) return false;
  const P = c.player, x = c.world.spawn[0] + st.dx, z = c.world.spawn[1] + st.dz;
  P.x = P.px = x; P.z = P.pz = z; P.y = P.py = c.world.height(x, z);
  P.facing = st.yaw;
  renderer.yaw = st.yaw;
  renderer.rig.resetLook();
  renderer.rig.snapTo(P.x, P.y, P.z, st.yaw);
  return true;
}
function applyMix() { audio.mix = { master: settings.master, music: settings.music, sfx: settings.volume, cries: settings.cries, muted: settings.muted }; audio.applyVolume(); }
applyMix();

input.onAction = (a) => {
  audio.unlock();
  if (!ctx) return;
  if (a === 'pause' && ctx.state !== 'over') setPaused(!paused);
  if (a === 'tuning') ui.toggleTuning();
  if (a === 'mute') { settings.muted = !settings.muted; applyMix(); }
  // Menus own their controls.
};
window.addEventListener('pointerdown', () => audio.unlock());

/** third person with the mouse: play needs the pointer lock to look and aim (a pad turns the camera with its stick; the
 *  fixed views never lock; where the lock cannot be had at all, right-drag still looks) */
function wantsLock() { return !!renderer?.chase && !input.pad() && !input.lockUnavailable; }
/** a Resume is waiting for the browser to grant the pointer lock */
let resumePending = false;
/** after a Start / Restart click: ask for the pointer lock inside that click (the host still treats the run as live
 *  without it: a refusal leaves the lock hint up, and the next click on the game captures) */
function captureForPlay() { if (ctx && wantsLock()) { input.context = 'play'; input.capture(true); } }
/** Resume from the pause menu. In third person with the mouse the game stays paused until the lock is granted
 *  (input.onLockGained): unpausing first and capturing after left a refused request (Chrome refuses a re-lock for about a
 *  second after Esc) as a running game with a free cursor, a dead mouse look and a first click that attacked. Esc in the
 *  pause menu does not resume there: an Esc keydown carries no user activation, so its lock request is always refused, and
 *  the same Esc that released the lock could reach the menu and close it again */
function resumeFromMenu(via: 'click' | 'key') {
  if (!paused) return;
  if (!wantsLock()) { setPaused(false); return; }
  if (via === 'key') { ui.pauseNote('Click Resume (or press Enter) to capture the mouse'); return; }
  resumePending = true;
  ui.pauseNote('');
  input.capture(true);
}

function setPaused(p: boolean) {
  resumePending = false;
  paused = p;
  audio.setPaused(p);
  if (p) { ui.pause(ctx); input.releaseLock(); input.clearButtons(); } else { ui.unpause(); input.context = 'play'; input.capture(); }
}

function resize() {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  renderer.resize(window.innerWidth, window.innerHeight, dpr);
  three?.resize(window.innerWidth, window.innerHeight);
}

/** one drawn frame: the page's renderer (its camera and, on the tile renderer, the frame) and the three.js scene */
function draw(c: SimContext, alpha: number, dt: number, simDt: number) {
  renderer.render(c, alpha, dt, simDt);
  three?.render(c, alpha, renderer.cam3, dt, renderer.frame3);
}

/** World setting and ?loc= → worldgen rules. ?loc=chargestone-cave builds every region from that location;
 *  ?loc=meadow:viridian-forest,dusk:mt-moon sets them per stage biome; ?loc=river-gorge (or volcanic-ridge,
 *  river-gorge/snow) builds every region from a habitat recipe. ?mapseed=N
 *  (or Settings → World → Map seed) holds the map seed for every region, so a layout can be replayed. */
function worldgenOverrides(world: 'authored' | 'locations', loc: string | null) {
  const ms = params.get('mapseed') ?? (settings.mapSeed >= 0 ? String(settings.mapSeed) : null);
  return worldgenFromQuery({ world, loc, mapseed: ms, hv: params.get('hv'), biomes: Object.keys(BIOMES) }, (m) => console.warn(m.startsWith('unknown map') ? `${m}; known maps: ${[...Object.keys(LOCATIONS), ...Object.keys(HABITATS)].join(', ')}` : m));
}

/** the map (or a later region's map) could not be generated: nothing is left half-started, the player is told why */
let mapSum = 0;
function failMap(e: unknown) {
  console.error(e);
  cancelEnd();
  artWait = null; ui.matchLoading(false);
  dropRun(ctx); ctx = null; current = null; paused = false;
  (window as any).pokewatch.ctx = null;
  audio.setPaused(false); input.releaseLock();
  ui.error(mapErrorMessage(e));
}

/** the current match's art while it loads (docs/ROADMAP.md "Item 3: A1 plan"), and on the 3D page the scene's
 *  preparation after it (prepareScene): the sim does not step and the match is not drawn until both are done */
let artWait: Promise<void> | null = null;
function loadMatchArt(c: SimContext, mode: Mode) {
  const ids = matchArt(c, mode);
  cries.want(ids);
  const missing = ids.filter((id) => !artLoader.isLoaded(id));
  if (!missing.length) { artWait = null; ui.matchLoading(false); return; }
  const wait: Promise<void> = artLoader.ensure(missing).then(() => {
    if (artWait !== wait) return;
    artWait = null;
    ui.matchLoading(false);
    lastFrame = performance.now(); // the wait is not play time
  });
  artWait = wait;
  ui.matchLoading(true);
}

/** the 3D page (task SM-D, ROADMAP F186): a match's first frame waits, under the loading line, until the scene has built
 *  its world and compiled every pipeline its frames can draw, after the match's art (the cards need it). The tile game
 *  (?tiles=1, frozen: D8) draws as before */
function prepareScene(c: SimContext) {
  const art = artWait ?? Promise.resolve();
  const wait: Promise<void> = art.then(() => (ctx === c ? three!.prepare(c, renderer.threeFrame()) : undefined)).then(() => {
    // still frames under the loading line: the match drawn as its first frame draws it (the scene, the HUD's content,
    // the overlay's marks and numbers), with no tick, so the browser's own raster work for them is done before play
    if (ctx !== c) return;
    let n = STILL_FRAMES;
    return new Promise<void>((res) => {
      const still = () => {
        if (ctx !== c || n-- <= 0) { res(); return; }
        drawStill(c);
        requestAnimationFrame(still);
      };
      requestAnimationFrame(still);
    });
  }).then(() => {
    if (artWait !== wait) return;
    artWait = null;
    ui.matchLoading(false);
    lastFrame = performance.now(); // the wait is not play time
  });
  artWait = wait;
  ui.matchLoading(true);
}

/** SM-D: the still frames a match draws under the loading line before its first gameplay frame */
const STILL_FRAMES = 3;
/** one frame of `c` drawn as the frame loop draws it, without a tick (prepareScene) */
function drawStill(c: SimContext) {
  draw(c, 1, 0, 0);
  ui.update(c, 0, fps);
  ui.drawNumbers(renderer.numsShown(), (x, y, z) => renderer.project(x, y, z), renderer.canvas.width, renderer.canvas.height, renderer.pixelScale);
  drawAwareness(c);
}

function startRun(mode: Mode, species: string, seed: number) {
  audio.unlock();
  cancelEnd();
  audio.setPaused(false); // restarting from the pause menu must not keep the muffled pause mix
  current = { mode, species, seed };
  if (!tilesPage) { startRun3D(mode, species, seed); return; }
  // the frozen tile game (?tiles=1): the URL beats the saved settings: ?loc= names the map, and ?world=authored asks for handcrafted regions, so the
  // saved Map (Settings → World → Map) applies only when the URL says neither
  // ?map= is the same as ?loc= (a habitat recipe or a Pokémon location, `id` or `id/variant`)
  const loc = params.get('loc') ?? params.get('map') ?? (!params.has('world') && settings.map ? settings.map.replace(':', '/') : null);
  const world = loc ? 'locations' : params.get('world') === 'authored' ? 'authored' : settings.world;
  // the range Mode plays the training range arena with its target set (docs/hero-shooter-pivot.md Q16); a map named in
  // the URL (?loc=, ?world=) keeps that map, with the habitat target set anchored on a habitat map's contest
  const range = mode.id === 'range' || mode.id === 'range-swap';
  const named = !!loc || params.has('world');
  const wg = range && !named ? { ...worldgenOverrides(world, loc), arena: 'range' } : worldgenOverrides(world, loc);
  dropRun(ctx); ctx = null;
  try {
    ctx = createRun({ seed, species, mode, ruleOverrides: { combat: { mode: (params.get('combat') as typeof settings.combat) ?? settings.combat }, worldgen: wg, ...page.overrides } as never, targets: range ? (named ? HABITAT_TARGETS : (meshMap && MESH_TARGETS[meshMap]) || RANGE_TARGETS) : undefined, balance: balanceFile.parsed.set });
    // a rule the file could not read is named on screen when the match starts, not only in the console
    if (balanceFile.parsed.problems.length) ui.banner('Balance rules: a problem', balanceSummary(balanceFile.parsed), 5);
  } catch (e) {
    // a habitat seed whose every attempt and every known fallback failed: say so before any match starts
    failMap(e);
    return;
  }
  const H = ctx.world.hab;
  mapSum = H ? mapChecksum(ctx.world.map) : 0;
  if (H) console.info(`${loadInfo(H).note} checksum ${mapSum.toString(16)}`);
  matchStarted(ctx, mode, species);
}

/** the shipped game's match (task X1a): the page's rules (rules/shipped.ts) on the 3D stack. The tile-only choices (the
 *  saved map, Settings → World, ?loc=, ?world=) do not reach it; the range plays its 3D target set */
function startRun3D(mode: Mode, species: string, seed: number) {
  dropRun(ctx); ctx = null;
  // the title's backdrop run goes when a match starts (one backdrop run at a time; makeBackdrop)
  dropRun(attract); attract = null;
  const range = mode.id === 'range' || mode.id === 'range-swap';
  const overrides = deepMerge<DeepPartial<Rules>>({}, page.overrides, { combat: { mode: (params.get('combat') as typeof settings.combat) ?? settings.combat } });
  try {
    ctx = createRun({ seed, species, mode, ruleOverrides: overrides, targets: range ? MESH_TARGETS[meshMap!] ?? RANGE_TARGETS : undefined, balance: balanceFile.parsed.set });
    if (balanceFile.parsed.problems.length) ui.banner('Balance rules: a problem', balanceSummary(balanceFile.parsed), 5);
  } catch (e) {
    failMap(e);
    return;
  }
  mapSum = 0;
  matchStarted(ctx, mode, species);
}

/** a match's run was made: the view, the HUD, its art, the music */
function matchStarted(ctx: SimContext, mode: Mode, species: string) {
  renderer.setStage(ctx);
  renderer.yaw = Math.PI; // fixed views look north (-z); the third-person rig starts there too and is then turned by the player
  renderer.resetView(ctx);
  acc = 0; hitstop = 0; paused = false;
  ui.startHud(ctx);
  loadMatchArt(ctx, mode);
  if (three && !tilesPage) prepareScene(ctx);
  audio.resetMusicRun();
  audio.setBiome(ctx.world.biome);
  audio.cry(species, { volume: 0.6 });
  (window as any).pokewatch.ctx = ctx;
}

/** The title's backdrop on the 3D page (task X1a, brief item 4: at a landmark marker): one run on the shipped map, the
 *  Pokémon standing at the map's landmark marker (the range's `landmark-target-field`, in the firing field; the spawn
 *  marker on a map without one), its height from the world, while the camera turns slowly round it. It is never stepped.
 *  A new one replaces (and frees) the old; a match frees it (startRun3D) */
function makeBackdrop() {
  dropRun(attract);
  const c = createRun({ seed: 7, species: DEFAULT_SPECIES, ruleOverrides: page.overrides as never });
  attract = c;
  const mark = worldOf(c).tiles.mesh?.model.markers.find((m) => m.kind === 'landmark');
  if (mark) {
    const P = c.player, [x, , z] = mark.position;
    P.x = P.px = x; P.z = P.pz = z; P.y = P.py = c.world.height(x, z);
  }
  renderer.setStage(c);
  renderer.resetView(c);
}
/** the backdrop's turn (rad/s): one turn round the Pokémon in about 80 s */
const BACKDROP_TURN = 0.08;

/** one input frame with the aim point: the ground under the cursor, or 8 m along the right stick. In third person the
 *  aim is the crosshair ray of `view`, the frame's one view sample (render/hostframe.ts): every tick of a frame moves and
 *  aims with the same yaw, pitch and lens position */
function sampleInput(c: SimContext, view: ViewSample | null): InputFrame {
  const inp = input.sample(view ? view.yaw : renderer.yaw);
  const P = c.player;
  let aim: [number, number] | null = null;
  // third person: the camera is the aim (the reticle ray against the terrain, in the camera's yaw plane)
  if (renderer.chase) aim = renderer.chaseAim(c, view);
  else if (input.aimSource === 'mouse' && input.mouseSeen) aim = renderer.groundAt(input.mouseX, input.mouseY, P.y);
  else if (input.aimSource === 'stick') aim = [P.x + input.stickAim[0] * 8, P.z + input.stickAim[1] * 8];
  // the aiming device rides along (Phase 3, rules.aim.assist): the cursor aims directly (no magnetism), the stick or
  // touch with visible, sight-checked assistance. Chase overrides it below from the camera's own device
  if (aim && c.rules.combat.mode !== 'auto') { inp.aimX = aim[0]; inp.aimZ = aim[1]; inp.aimDev = input.aimSource === 'stick' ? 'stick' : 'mouse'; }
  // third person: the crosshair ray itself (InputFrame.aim). The sim traces it for the direct shots
  // (sim/aim.ts); every other move keeps reading aimX/aimZ
  if (renderer.chase && view && c.rules.combat.mode !== 'auto') { inp.aim = aimRayOf(view); inp.aimDev = input.pad() || input.aimSource === 'stick' ? 'stick' : 'mouse'; }
  renderer.aim.on = !!aim && c.rules.combat.mode !== 'auto' && c.state === 'play';
  if (aim) { renderer.aim.x = aim[0]; renderer.aim.z = aim[1]; }
  return inp;
}

function onEvents(c: SimContext, events: SimEvent[]) {
  renderer.handleEvents(c, events);
  for (const e of events) {
    switch (e.t) {
      case 'hitstop': hitstop = Math.max(hitstop, e.dur); break;
      case 'windup': audio.charge(e.key, e.dur); break;
      case 'cast': audio.release(e.key, e.archetype, e.element); break;
      case 'hit': audio.impact(e.element, e.crit, e.eff); break;
      case 'kill': audio.kill(); break;
      case 'playerHurt':
        ui.hurt(); audio.hurt();
        if (god) c.player.hp = Math.max(c.player.hp, c.player.maxHp * 0.5);
        break;
      case 'evolveStart': ui.evolve(e.from, e.to); audio.onEvolveStart(); audio.cry(e.from, { volume: 0.6 }); break;
      case 'evolveEnd': audio.onEvolveEnd(); audio.cry(e.species, { volume: 0.7, gate: 0 }); ui.evolveDone(e.species, Object.values(SPECIES_BY_ID).find((s) => s.evolvesTo === e.species)?.id ?? ''); audio.evolveDone(); break;
      case 'dash': audio.dash(); break;
      case 'jump': audio.jump(); break;
      case 'guard': audio.guard(); break;
      case 'deflect': case 'parry': audio.deflect(); break;
      case 'brace': audio.brace(); break;
      case 'push': if (!e.ok) audio.brace(); break;
      case 'bodyHit': audio.impact('stone', false, e.eff); break;
      case 'break': audio.impact('stone', true, 2); break;
      case 'throw': audio.enemyShot(); break;
      case 'cell': audio.impact(e.change === 'ignite' ? 'blaze' : e.change === 'freeze' || e.change === 'crack' ? 'frost' : e.change === 'charge' ? 'volt' : 'tide', e.change === 'charge', 1); break;
      case 'spark': audio.enemyShot(); break;
      case 'enemyShot': audio.enemyShot(); break;
      case 'stageStart':
        if (c.tick > 1) { ui.stageBanner(c); audio.setBiome(BIOMES[e.biome]); }
        break;
      // the faint cry is lowered, as the DS games do when a Pokémon faints
      case 'death': audio.death(); audio.onDefeat(); audio.cry(c.player.species.id, { volume: 0.7, pitch: 0.85, gate: 0 }); ui.banner(c.player.squad.length > 1 ? 'Your whole squad fainted…' : `${c.player.species.name} fainted…`, '', 1.5); break;
      // squad (blueprint section 6): the incoming Pokémon calls out as it tags in
      case 'tag': audio.dash(); audio.cry(e.to, { volume: e.free ? 0.6 : 0.4, gate: 0.25 }); break;
      case 'faint': if (!e.out) { audio.cry(e.species, { volume: 0.6, pitch: 0.85, gate: 0 }); ui.banner(`${SPECIES_BY_ID[e.species].name} fainted!`, 'The next Pokémon is coming in', 1.6); } break;
      // objectives and the director (blueprint section 9)
      case 'objective': {
        if (e.phase === 'offer') { ui.banner('Hold the pad!', 'Stand on it for 30 s', 2.6); audio.chest(); }
        else if (e.phase === 'done') { ui.banner('Pad charged!', '', 2.2); audio.onMusicClimax(); }
        else if (e.phase === 'expired') ui.banner('The objective slipped away', 'Here they come…', 1.8);
        else if (e.phase === 'failed') audio.brace();
        break;
      }
      case 'tide':
        if (e.phase === 'warn') { ui.banner('The tide is rising!', `The lower hall floods in ${Math.round(e.in)} s · only Water types and Surf swim there`, 2.6); audio.impact('tide', true, 2); }
        else if (e.phase === 'flood') { ui.banner('High water', 'The lower hall is flooded · the gallery and the tunnel stay dry', 2); audio.impact('tide', true, 1); }
        else ui.banner('Low water', 'The lower hall is dry again: the short way to the point', 1.8);
        break;
      case 'block': audio.guard(); break;
      case 'hazard':
        if (e.who === 'player') {
          if (e.phase === 'enter') { audio.impact(e.kind === 'lava' ? 'blaze' : 'tide', true, 2); ui.banner(e.kind === 'lava' ? 'Lava!' : 'Deep water!', `${c.player.species.name} can't ${e.kind === 'lava' ? 'stand it' : 'swim'}: reach solid ground within ${e.lethal} s`, Math.min(2, e.lethal)); }
          else if (e.phase === 'safe') audio.impact('tide', false, 1);
          else if (e.phase === 'ko' && e.kind === 'fall') audio.impact('stone', true, 2);
          else if (e.phase === 'recover') renderer.snapCamera(c);
        }
        break;
    }
  }
}

/** third person: mouse deltas and the right stick turn the camera (and so the aim and the move direction) */
function lookInput(dt: number, live: boolean) {
  const mouse = input.consumeMouse() as [number, number];
  lookMoved = Math.abs(mouse[0]) + Math.abs(mouse[1]);
  if (!live) return; // paused, a menu, the run over: the movement is dropped, not saved for later
  const d = lookDelta(mouse, input.lookStick(), dt, settings.sens, settings.invertY);
  if (d) renderer.look(d[0], d[1]);
}

// third person: until the browser has given us the mouse, say how to get it (gamepad players never see this)
const lockHint = document.createElement('div');
lockHint.className = 'aim-hint';
lockHint.setAttribute('role', 'status');
lockHint.style.cssText = 'border-radius:10px;background:rgba(20,28,44,.82);color:#fff;font:600 14px system-ui,sans-serif;pointer-events:none;z-index:5;display:none';
lockHint.textContent = 'Click the game to aim with the mouse · Esc pauses';
document.body.appendChild(lockHint);
// third person: a crosshair where the aim ray leaves the view (the Pokémon's shots converge on it)
const xhair = document.createElement('div');
xhair.setAttribute('aria-hidden', 'true');
xhair.style.cssText = `position:fixed;left:50%;top:${RETICLE_Y * 100}%;width:28px;height:28px;margin:-14px 0 0 -14px;pointer-events:none;z-index:4;display:none`;
xhair.innerHTML = reticleSvg('classic', 'clear');
document.body.appendChild(xhair);
function updateLockHint(c: SimContext | null) {
  const show = !!c && renderer.chase && !paused && c.state === 'play' && !input.locked && input.context === 'play' && !input.pad();
  const want = show ? 'block' : 'none';
  if (lockHint.style.display !== want) lockHint.style.display = want;
  const xh = !!c && renderer.chase && renderer.aim.on && !paused && c.state === 'play' && !ui.menuOpen() ? 'block' : 'none';
  if (xhair.style.display !== xh) xhair.style.display = xh;
  // the sim's spatial aim (ctx.aim): the crosshair turns red with a cross when cover stands between the Pokémon's muzzle
  // and what the crosshair is on (the shot will stop there), and dims when that point is past the shot's reach
  const st: ReticleState = !!c && c.aim.on ? (c.aim.blocked ? 'blocked' : c.aim.hitKind && c.aim.dist > c.aim.reach ? 'far' : 'clear') : 'clear';
  // the shape is the layout's (ui/reticle.ts): today's ticks, or the console layout's ring that opens when blocked
  const key = st + '|' + ui.layout;
  if (xhair.dataset.state !== key) {
    xhair.dataset.state = key;
    xhair.innerHTML = reticleSvg(ui.layout, st);
    xhair.style.opacity = st === 'far' ? '0.55' : '1';
    const size = reticleSize(ui.layout);
    xhair.style.width = xhair.style.height = size;
    xhair.style.margin = `calc(${size} / -2) 0 0 calc(${size} / -2)`;
  }
}

/** HUD markers that tell where things are when the low camera cannot see them: the objective arrow (also when it is
 *  behind the lens) and, in third person, chevrons on the screen edge for hostiles close by but out of frame */
function drawAwareness(c: SimContext) {
  const W = renderer.canvas.width, H = renderer.canvas.height;
  ui.objective(c, (x, y, z) => renderer.projectEdge(x, y, z), W, H, renderer.pixelScale);
  // the 3D view draws no proximity threat ring (owner, 2026-12-02: nothing reveals an enemy because it is near); its self
  // cue takes the player's own team colour (I2c). The tile game keeps both as they were until X1b (D8)
  if (renderer.chase && !paused && c.state === 'play') {
    if (renderEngine === 'three') ui.selfCue(renderer.selfCue, W, H, toHex(renderer.signalStyle.palettes.own.main));
    else { ui.threatRing(renderer.threatRing(c), W, H); ui.selfCue(renderer.selfCue, W, H); }
  }
}

let startPrev = false;
let dpadPrev = [false, false, false, false];
function frame(now: number) {
  requestAnimationFrame(frame);
  // input context: menus own the keyboard/gamepad while open; gameplay keys apply only in play
  { const next = ui.menuOpen() ? 'menu' : 'play'; if (next === 'menu' && input.context === 'play') input.clearButtons(); input.context = next; }
  ui.padTick(1 / 60);
  { const st = input.padHeld('pause'); if (st && !startPrev && ctx && ctx.state !== 'over' && (input.context === 'play' || paused)) setPaused(!paused); startPrev = st; }
  if (capture) return;
  const rawMs = now - lastFrame;
  lookMoved = 0;
  let real = Math.min(0.25, rawMs / 1000);
  lastFrame = now;
  fpsAcc += real; fpsN++;
  if (fpsAcc > 0.5) { fps = fpsN / fpsAcc; fpsAcc = 0; fpsN = 0; }
  audioTick(real);
  if (!ctx) {
    renderer.aim.on = false;
    updateLockHint(null);
    // attract mode: slowly orbit an empty meadow behind the title
    if (attract && !tilesPage) {
      // the 3D page: the camera turns slowly round the Pokémon at the map's landmark marker (the spawn marker on a map without one; makeBackdrop)
      renderer.look(BACKDROP_TURN * real, 0);
      draw(attract, 1, real, real);
    } else if (attract) {
      // drift the view slowly along the route behind the title
      const a = attract.player, t = performance.now() / 1000;
      a.px = a.x; a.pz = a.z;
      a.x = attract.world.spawn[0] + Math.sin(t * 0.07) * 14; a.z = attract.world.spawn[1] - 6 + Math.cos(t * 0.05) * 9;
      draw(attract, 1, real, real);
    }
    return;
  }
  const c = ctx;
  updateLockHint(c);
  // the match's art is still loading: no tick, no draw (the canvas keeps the last frame, the loading line is up)
  if (artWait) { acc = 0; return; }
  const tSim0 = performance.now();
  let simDt = 0;
  const simulate = !paused && c.state !== 'over';
  if (simulate) {
    let scale = speed;
    if (hitstop > 0) { hitstop -= real; scale *= c.rules.sim.hitstopScale; }
    if (c.state === 'dead') scale *= c.rules.sim.deathTimeScale;
    acc += real * scale;
    simDt = real * scale;
  }
  // the pad is polled, not evented: latch its presses every frame of play, so a press shorter than a tick is not lost
  // on a display faster than 60 Hz (most frames take no sample; Input.pollPad, docs/CONTROLS.md)
  if (simulate && input.context === 'play') input.pollPad();
  // look, then one view sample, then the due ticks (render/hostframe.ts); the render below advances the camera once
  const fr = runFrame<ViewSample | null>({
    look: () => { if (renderer.chase) lookInput(real, !paused && input.context === 'play' && c.state !== 'over'); },
    view: () => renderer.viewSample(),
    tick: (view) => {
      const inp = autoplay ? botInput(c) : sampleInput(c, view);
      let ev: SimEvent[];
      // dev trigger (docs/hero-shooter-pivot.md Q23): ?evolve=<seconds> starts a Breakthrough that far into the run
      if (evolveAt >= 0 && c.time >= evolveAt) { evolveAt = -1; startEvolution(c); }
      try { ev = step(c, inp); } catch (e) { if (e instanceof HabitatError) { failMap(e); return 'abort'; } throw e; }
      onEvents(c, ev);
      if ((c.state as string) === 'over') { onEnd(c); return 'end'; }
      return 'go';
    },
  }, acc, c.dt, Math.max(5, Math.ceil(speed * 5)), simulate);
  if (fr.aborted) return;
  acc = fr.acc;
  if (c.player.breakT <= 0) ui.show('overlay-evolve', false);
  const tSim1 = performance.now();
  const alpha = Math.max(0, Math.min(1, acc / c.dt));
  audio.intensity = Math.min(1, c.enemies.count / 500);
  draw(c, alpha, real, paused ? 0 : simDt);
  const tR = performance.now();
  perf.sim = perf.sim * 0.9 + (tSim1 - tSim0) * 0.1; perf.render = perf.render * 0.9 + (tR - tSim1) * 0.1;
  ui.update(c, real, fps);
  balanceView?.update(ctx, balanceFile.parsed, real);
  stationCueTick(c);
  ui.drawNumbers(renderer.numsShown(), (x, y, z) => renderer.project(x, y, z), renderer.canvas.width, renderer.canvas.height, renderer.pixelScale);
  if (ctx) drawAwareness(ctx);
  if (ctx && debugCaps) ui.capsDebug(ctx, (x, y, z) => renderer.project(x, y, z), renderer.canvas.width, renderer.canvas.height, renderer.pixelScale);
  if (perfHud) perfHud.frame({ t: now, frame: rawMs, sim: tSim1 - tSim0, render: tR - tSim1, ui: performance.now() - tR, ticks: fr.steps, mouse: lookMoved });
  lab?.update();
}

// music director input: how crowded the player's surroundings are (sampled 4x a second)
let nearT = 0, enemiesNear = 0;
function audioTick(dt: number) {
  const c = ctx;
  if (c && c.state !== 'over') {
    nearT -= dt;
    if (nearT <= 0) {
      nearT = 0.25;
      let n = 0; const E = c.enemies, P = c.player;
      for (let i = 0; i < E.hi; i++) if (E.alive[i]) { const dx = E.x[i] - P.x, dz = E.z[i] - P.z; if (dx * dx + dz * dz < 144) n++; }
      enemiesNear = n;
    }
    audio.tick(dt, { inRun: c.state === 'play', enemiesNear, enemies: c.enemies.count, boss: false, health: c.player.hp / Math.max(1, c.player.maxHp), objective: c.objective?.phase === 'active' });
  } else audio.tick(dt);
}

let ended = false;
let endTimer = 0;
/** a restart or quit before the end screen has appeared must cancel it */
function cancelEnd() { clearTimeout(endTimer); ended = false; }
let debugCaps = params.get('debug') === 'caps';

function onEnd(c: SimContext) {
  if (ended && c === ctx) return;
  ended = true;
  input.releaseLock();

  endTimer = setTimeout(() => { ended = false; if (c === ctx) ui.end(c); }, 600) as unknown as number;
}

let attract: SimContext | null = null;

/** capture mode: advance the run by `seconds` of sim time (bot or idle input) and draw one frame */
function advance(seconds: number, opts: { bot?: boolean; input?: Partial<InputFrame>; frames?: number } = {}) {
  const c = ctx ?? attract;
  if (!c) return;
  // a match whose art is loading does not start: tools wait until pokewatch.loading is false (tools/cap.mjs)
  if (ctx && artWait) { console.warn('pokewatch.advance: the match\'s art is still loading; nothing stepped (wait for !pokewatch.loading)'); return; }
  const frames = Math.max(1, opts.frames ?? 1);
  const per = seconds / frames;
  for (let f = 0; f < frames; f++) {
    let n = Math.round(per / c.dt);
    if (ctx) {
      // like frame(): one view sample per drawn frame, shared by its ticks
      const view = renderer.viewSample();
      while (n-- > 0 && c.state !== 'over') {
        const inp: InputFrame = opts.bot ? botInput(c) : { ...sampleInput(c, view), ...(opts.input ?? {}) } as InputFrame;
        onEvents(c, step(c, inp));
      }
    }
    audioTick(per);
    draw(c, 1, per, ctx ? per : 0);
    if (ctx) { ui.update(c, per, 60); stationCueTick(c); ui.drawNumbers(renderer.numsShown(), (x, y, z) => renderer.project(x, y, z), renderer.canvas.width, renderer.canvas.height, renderer.pixelScale); drawAwareness(c); if (debugCaps) ui.capsDebug(c, (x, y, z) => renderer.project(x, y, z), renderer.canvas.width, renderer.canvas.height, renderer.pixelScale); }
    lab?.update(true);
  }
}



/** The page cannot start (task X1a): say so plainly on the page. The 3D game never falls back to the tile game (D8) */
class BootFailure extends Error {}
function showBootFailure(message: string) {
  ui.loading(1);
  document.body.insertAdjacentHTML('beforeend', `<div role="alert" style="position:fixed;left:50%;top:40%;transform:translate(-50%,-50%);max-width:560px;padding:24px 28px;border-radius:12px;background:rgba(20,28,44,.95);color:#fff;font:15px/1.5 system-ui,sans-serif;z-index:60"><h2 style="margin:0 0 8px;font-size:20px">Poke-Watch cannot start</h2><p style="margin:0">${message}</p></div>`);
}
/** the browser offers WebGL 2 (the three.js scene's fallback backend, and the budgets' baseline) */
function hasWebGL2(): boolean {
  try { return !!document.createElement('canvas').getContext('webgl2'); } catch { return false; }
}

async function boot() {
  ui.loading(0);
  if (renderEngine === 'three' && !hasWebGL2()) throw new BootFailure('This browser does not offer WebGL 2, which the game needs to draw its 3D world. Try an up-to-date Chrome, and check that hardware acceleration is on in the browser\'s settings.');
  renderer = new Renderer(canvas);
  renderer.quality = settings.quality;
  // the fixed views retired at the cutover (D4): ?cam= picks one only in the tile game (?tiles=1)
  renderer.cam = cameraPreset(tilesPage ? params.get('cam') ?? settings.camera : CAMERA_DEFAULT);
  renderer.shakeScale = settings.shake;
  renderer.fovOffset = settings.fov;
  input.chase = renderer.chase;
  applySignalStyle();
  // the engines load side by side under the loading bar, before the first run (task X1a): Rapier, recast and the three.js
  // side file. The graphics choice picks the scene's backend (Settings → Display; ?backend= overrides it: D50)
  const jobs: Promise<void>[] = [];
  let loaded = 0;
  const one = () => { ui.loading((0.2 * ++loaded) / jobs.length); };
  const what = (name: string) => (e: unknown) => { console.error(e); throw new BootFailure(`The game's ${name} did not load. Check the connection and reload the page.`); };
  if (physicsEngine === 'rapier') jobs.push(bootRapier().then(({ ms, url }) => {
    console.info(`[boot] Rapier ${url} ready in ${ms.toFixed(1)} ms`);
    (window as any).pokewatchPhysics = { engine: physicsEngine, initMs: ms, url };
    one();
  }, what('physics engine (Rapier)')));
  if (navEngine === 'navmesh') jobs.push(bootRecast().then(({ ms, url }) => {
    console.info(`[boot] recast-navigation ${url} ready in ${ms.toFixed(1)} ms`);
    (window as any).pokewatchNav = { engine: navEngine, initMs: ms, url };
    one();
  }, what('navigation (recast)')));
  let booted: Awaited<ReturnType<typeof bootThree>> | null = null;
  if (renderEngine === 'three') {
    const threeParams = new URLSearchParams(params);
    threeParams.set('backend', graphicsBackend(settings.graphics, params.get('backend')));
    jobs.push(bootThree(canvas, threeParams, (id) => renderer.sheetInfo(id)).then((b) => { booted = b; one(); }, what('3D renderer (three.js)')));
  }
  await Promise.all(jobs);
  if (booted) {
    const { view, ms, url, world } = booted as Awaited<ReturnType<typeof bootThree>>;
    three = view;
    threeWorld = world;
    renderer.present = false;
    // the game's camera (task I2b, render/rig3d.ts; docs/CAMERA.md "The game's camera") frames the three.js scene; the
    // tile renderer keeps its ChaseRig
    // what the 3D view hides (task VR, D26): natural hiding by default, ?vis=eye for the anti-peek gate
    renderer.visibility = bodyPolicyFrom(params);
    // task JL (render/airfeet.ts): the cards rise in the air (FRAMING.airFeet.on, the owner's pick 2026-12-07); ?airfeet=0
    // draws today's anchoring for comparison, ?airfeet=1 forces it on. The tile game keeps its cards as they were (D8)
    renderer.airFeet = params.has('airfeet') ? params.get('airfeet') === '1' : FRAMING.airFeet.on;
    renderer.useRig3D((c) => world(c).model);
    if (camlab) {
      lab = new CamLab({
        rig: renderer.rig as Rig3D, physics: physicsEngine, nav: navEngine,
        playing: () => !!ctx && !paused && !ui.menuOpen() && ctx.state === 'play',
        species: () => current?.species ?? null,
        body: () => {
          if (!ctx) return null;
          const sp = ctx.player.species, an = anatomyOf(sp, ctx.rules), body = bodyOf(sp, ctx.rules.size);
          return { cls: body.className, height: an.height, eye: an.eye.up, far: cameraDistance(an.height) };
        },
        drawn: () => { const B = ctx ? renderer.subjectBox() : null; return B ? { top: B.screen.top, bottom: B.screen.bottom, fade: B.fade } : null; },
        onRange: () => ctx?.world.map.id === 'range',
        restart: labRestart,
      });
    }
    console.info(`[boot] three.js ${url} ready in ${ms.toFixed(1)} ms (${view.backend})`);
    (window as any).pokewatchThree = view;
  }
  input.onLockLost = () => { if (ctx && !paused && (ctx.state === 'play' || ctx.state === 'dead') && !ui.menuOpen()) setPaused(true); };
  input.onLockGained = () => { if (resumePending && paused) setPaused(false); };
  input.onLockError = () => {
    if (!resumePending) return;
    resumePending = false;
    // nowhere to get it from (a frame without pointer-lock permission): play on, right-drag looks
    if (input.lockUnavailable) setPaused(false);
    else ui.pauseNote('The browser did not give the mouse back yet. Click Resume again');
  };
  resize();
  window.addEventListener('resize', resize);
  (window as any).pokewatch = {
    // Phase 8a: pokewatch.debug('caps') toggles the capability overlay; pokewatch.caps(s) lists the last s seconds of
    // capability events; pokewatch.recap() is the death recap as it would read now
    debug: (what = 'caps') => { debugCaps = what === 'caps' ? !debugCaps : false; return debugCaps; },
    caps: (seconds = 3) => (ctx ? ctx.caplog.since(ctx.time - seconds).map((r) => debugLine(r, ctx!.time)) : []),
    recap: () => (ctx ? buildRecap(ctx.caplog, ctx.time, ctx.rules.caps.recapSeconds) : []),
    cries, advance, evolve: () => (ctx ? startEvolution(ctx) : false), damage: (n: number) => { if (ctx) { ctx.player.iframes = 0; damagePlayer(ctx, n, ctx.player.x + 1, ctx.player.z); } }, spawn: (id: string, dx: number, dz: number, role = 0) => { if (!ctx) return -1; artLoader.request(id); return spawnEnemy(ctx, id, ctx.player.x + dx, ctx.player.z + dz, role); }, agent: (a: 'heat' | 'wet' | 'cold' | 'charge', dx: number, dz: number, r = 1) => { if (ctx) applyAgent(ctx, a, ctx.player.x + dx, ctx.player.z + dz, r); }, body: (kind: string, dx: number, dz: number, vx = 0, vz = 0, team = 0) => ctx ? spawnBody(ctx, kind, ctx.player.x + dx, ctx.player.z + dz, vx, vz, team) : -1, perf, perfHud, renderer, ui, audio, rules: null, ctx: null, createRun, step, MODES,
    objective: (kind: 'hold' = 'hold') => !!ctx && startObjective(ctx, kind),
    // balance rules (docs/BALANCE_RULES.md): the field Pokémon's matched rules and every value against its base
    balance: () => { if (!ctx) return null; const v = whyOf(ctx); console.table(v.rows.map((r) => ({ value: r.name, now: r.value, base: r.base, unit: r.unit, rules: r.applied.map((a) => a.rule).join(', ') }))); return v; },
    // developer roster (docs/PLAYABILITY.md): pokewatch.roster() grades every species for player control (console.table
    // it); pokewatch.become('lapras') restarts the current run as that species
    roster: () => playRoster().map((r) => ({ id: r.id, tier: r.tier, opening: r.opening, reasons: r.reasons.join('; ') })),
    become,
    // third-person camera tuning, live (docs/THIRD_PERSON.md): e.g. pokewatch.chase.frame.boom = 3.2 (the back distance
    // for a 1.45 m outline), pokewatch.chase.reticle.side = 9 (degrees the Pokémon keeps left of the crosshair),
    // pokewatch.chase.lean = false; pokewatch.renderer.subjectBox() is where its drawn frame lies on screen
    chase: CHASE_CONFIG,
    // Pokémon locations (docs/LOCATIONS.md): pokewatch.loc() prints the current map's location, gates, metrics and zone
    // graph; pokewatch.locations lists what ?loc= accepts
    loc: () => {
      const g = ctx?.world.map.gen, L = g?.loc;
      if (!g || !L) return 'not a location map (?loc=' + Object.keys(LOCATIONS).join(' | ') + ')';
      return { location: L.id, map: ctx!.world.map.id, layout: g.archetype, attempts: g.attempts, ms: Math.round(g.ms), gates: g.gates.map((x) => `${x.ok ? 'ok ' : 'FAIL'} ${x.id}: ${x.value}`), metrics: L.metrics, zones: L.zones.map((z) => `${z.kind} t${z.tier} @${z.x},${z.y}${z.name ? ' ' + z.name : ''}`), links: L.links.map((l) => `${l.a}-${l.b} ${l.kind}`) };
    },
    locations: [...Object.keys(LOCATIONS), ...Object.keys(HABITATS)],
    // habitat maps (docs/HABITATS.md): recipe, seed, version, gates, metrics, rejections and the replay URL
    hab: () => {
      const H = ctx?.world.map.gen?.hab;
      if (!H) return 'not a habitat map (?loc=' + Object.keys(HABITATS).join(' | ') + ')';
      const L = loadInfo(H);
      return { map: ctx!.world.map.id, recipe: L.source, kind: L.kind, requestedSeed: L.requested, loadedSeed: L.loaded, version: L.version, attempts: L.attempts, checksum: mapSum.toString(16), replay: L.replay, layoutOnly: L.layout, fallback: H.fallback, gates: H.gates.map((x) => `${x.ok ? 'ok ' : 'FAIL'} ${x.id}: ${x.value}`), metrics: H.metrics, repairs: H.repairs, rejections: H.rejections, optional: H.optional, approaches: H.approaches };
    },
    metrics: () => (ctx ? artMetrics(renderer, ctx) : null) };
  // the art manifest and the hero sheet (docs/ROADMAP.md "Item 3: A1 plan"); species' art arrives as matches need it
  artLoader.onArt = (id, art) => { renderer.addArt(id, art); three?.addArt(id, art); };
  Object.defineProperty((window as any).pokewatch, 'loading', { get: () => !!artWait || artLoader.loading, enumerable: true });
  (window as any).pokewatch.art = artLoader;
  ui.loading(0.2);
  await artLoader.boot();
  ui.loading(0.6);
  // the title's backdrop run draws the default Pokémon
  await artLoader.ensure([DEFAULT_SPECIES]);
  console.info(`[boot] Pokémon loaded at ${Math.round(performance.now())} ms`);
  if (tilesPage) {
    // the tile game: paint the first region now; the others are painted in the background (see below)
    { const pre = createRun({ seed: 7, species: DEFAULT_SPECIES }); renderer.prepareStage(pre); ui.loading(0.97); }
    console.info(`[boot] stages ready at ${Math.round(performance.now())} ms`);
    attract = createRun({ seed: 7, species: DEFAULT_SPECIES });
    renderer.setStage(attract);
  } else if (!params.has('go')) makeBackdrop(); // the 3D page paints no tile stage: its title has one backdrop run
  ui.loading(1);
  requestAnimationFrame(frame);
  // URL shortcuts for testing: ?go=1&species=charmander&mode=range&seed=3&autoplay=1&speed=4
  if (params.has('go')) {
    const want = params.get('mode');
    const mode = MODES.find((m) => m.id === want) ?? MODES[0];
    // Hold left the game at the cutover until G2b (D9): ?mode=hold opens the range
    if (want && mode.id !== want) console.warn(`?mode=${want} is not in the game; opening ${mode.name}`);
    startRun(mode, params.get('species') ?? DEFAULT_SPECIES, Number(params.get('seed') ?? 1));
    if (tilesPage && params.has('stage') && ctx) { startStage(ctx, Number(params.get('stage'))); renderer.setStage(ctx); audio.setBiome(ctx.world.biome); }
    if (tilesPage && params.has('stageTime') && ctx) { const t = Number(params.get('stageTime')); (ctx as SimContext).stageTime = t; (ctx as SimContext).time = t; }
    if (tilesPage && params.has('tp') && ctx) { const [tx, ty] = params.get('tp')!.split(',').map(Number); const c = ctx as SimContext; const h = c.world.half; c.player.x = c.player.px = tx - h + 0.5; c.player.z = c.player.pz = ty - h + 0.5; c.player.y = c.player.py = c.world.height(c.player.x, c.player.z); renderer.setStage(c); }
    // ready means the match can start: its art has arrived
    if (artWait) await artWait;
  } else { ui.title(); audio.titleMusic(); }
  (window as any).pokewatch.ready = true;
  document.title = 'Poke-Watch';
  // the tile game: paint the remaining regions one at a time while the player is on the menus (the 3D page paints none)
  if (!tilesPage) return;
  let next = 1;
  const paintNext = () => {
    if (next >= STAGES.length) return;
    if (ctx && ctx.state === 'play') { setTimeout(paintNext, 1500); return; }
    const pre = createRun({ seed: 7, species: DEFAULT_SPECIES });
    startStage(pre, next++);
    renderer.prepareStage(pre);
    setTimeout(paintNext, 250);
  };
  setTimeout(paintNext, 600);
}

boot().catch((e) => {
  if (e instanceof BootFailure) { showBootFailure(e.message); return; }
  console.error(e);
  document.body.insertAdjacentHTML('beforeend', `<pre style="position:fixed;inset:20px;color:#fff;background:#300;padding:20px;white-space:pre-wrap;z-index:9">Poke-Watch failed to start:\n${String(e?.stack ?? e)}</pre>`);
});
