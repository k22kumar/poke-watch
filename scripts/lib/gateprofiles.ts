// The gate runner's data (task GR, docs/tasks/GR.md): every gate a task runs before it is called done, and the profiles
// that group them by kind of work. scripts/gates.ts runs a profile; scripts/lib/gaterun.ts holds the scheduler, the
// judges and the summary. A gate here only names a command that already exists: the runner never changes what a gate
// does (out of scope for GR).
//
// Placeholders in `run`, filled by the runner: {root} the checkout's absolute path, {run} this run's directory under
// .gates/, {build} the run's private build ({run}/build, written by the `build` gate), {python} the Python of the
// browser checks (--python, else $GATES_PYTHON, else {root}/.venv/bin/python, else the shared checkout's), {out} a
// reference's result file.
//
// Under decision D8 the movement, navigation and world gates ran with both flags on (--physics rapier --nav navmesh), a
// flag-off run only a reference (below), cached per main commit. Since X1b-1 (D52) every gate runs the 3D game: the tile
// gates and their flag-off references left the profiles (docs/tasks/X1b-1.md item 8; the last results of the deleted
// gates are in its record); X1b-3 deleted the flags, so the commands carry none. The reference mechanism stays.

import type { LIMITS } from './machineload.mjs';

/** how a gate's result is read from its exit code and output (scripts/lib/gaterun.ts JUDGES) */
export type JudgeName = 'exit' | 'nodeTest' | 'checksum' | 'navhash' | 'habplay' | 'okLines';
/** how a gate's run is compared with its flag-off reference (diagnostic only: never a pass or a fail) */
export type CompareName = 'stuckwatchTraps' | 'perfSim';

/** A flag-off reference: the same gate with its flags off, run on the main commit the branch starts from (git merge-base
 *  HEAD main) in a clean snapshot of that commit, and cached under .gates/ref/<commit>/<id>.* so every later run on the
 *  same base reuses it. It generalises stuckwatch's --save / --compare: the gate's own run is compared with it as a
 *  diagnostic. */
export interface ReferenceDef {
  id: string;
  /** the flag-off command; {out} is the cached result file (a JSON file the command writes, or none) */
  run: string[];
  /** the command writes {out} (else the cached result is its log) */
  writesOut?: boolean;
  /** runs alone, after the parallel gates (its timings must stay clean) */
  alone?: boolean;
  compare: CompareName;
}

export interface GateDef {
  id: string;
  /** one line: what it checks */
  what: string;
  /** where the gate is listed (CLAUDE.md, a ROADMAP row, a doc) */
  from: string;
  /** the command, argv form (no shell); placeholders as above */
  run: string[];
  /** the file the gate runs, relative to the repo root (the gates test checks it exists unless notBuilt) */
  script?: string;
  /** the script is planned by a later task and not written yet: listed "not built yet", never failed or run */
  notBuilt?: string;
  /** gates that must pass first (in the same run); a gate whose need failed or was skipped is skipped */
  needs?: string[];
  /** needs a browser: 'node' (the Node playwright package and its Chromium) or 'python' (the .venv's playwright) */
  browser?: 'node' | 'python';
  /** runs alone after every parallel gate, one at a time (perf-sim: its timings must stay clean) */
  alone?: boolean;
  /** CPU slots it takes in the parallel phase (default 1): about its CPU-seconds divided by its wall time (QM4). `npm
   *  test` starts its own processes, more than its slots, unless `limited` applies */
  slots?: number;
  /** wall time on the owner's machine with little else running (s), measured (QM4): it orders the queue */
  est?: number;
  /** the gate starts its own workers, and this environment variable limits them. A run sets it to the gate's slots when
   *  another path of the run is longer than `est`, the gate's wall time with that many workers (gaterun.ts limitWorkers;
   *  D64: otherwise the gate stays as fast as it is) */
  limited?: { env: string; est: number };
  /** the seconds after which the runner stops the gate and fails it (default: limitOf) */
  limit?: number;
  judge?: JudgeName;
  /** regexes (multiline sources) whose last match per pattern is the gate's one-line note */
  note?: string[];
  reference?: ReferenceDef;
  /** a speed check: it judges a time, so it reads the machine while it measures and may end "disturbed", with no verdict (QM7,
   *  D76). The name of its row in machineload.mjs LIMITS */
  speed?: keyof typeof LIMITS;
  /** a speed check over its budget is read again beside main's version (QM6, D75; scripts/lib/speedretry.ts). `numbers`: the
   *  judged numbers (ms) in the check's output, one group each (the last match counts). `over`: the line that says it is over
   *  its budget; a failure without it is an ordinary failure. `margin`: how much slower than main's reading a retry may be
   *  (ms); it is the spread of quiet readings of one version (docs/tasks/QM6.md "Measured") */
  retry?: { numbers: Record<string, string>; over: string; margin: Record<string, number> };
  /** the gate has a short form: these arguments ask for it. `est` and `slots` are the short form's, `complete` holds the
   *  complete one's. The complete form runs when `bothPlays` (scripts/lib/reuse.ts) says so (QM6, D75) */
  short?: { args: string[]; complete: { est: number; slots: number } };
  /** a benchmark (D49): it runs and prints its numbers, which are never judged; only a run that does not finish fails it.
   *  The runner prints "reported" for it, not "pass" */
  benchmark?: boolean;
}

/** The crowd the 3D stack's cost budget (p95 <= 2 ms, p99 <= 3 ms) holds at: the owner's "realistic gameplay conditions"
 *  (D49, 2026-12-07). Today's largest fight is the Hold's raid party of 5 with the player, a 3v3 with raid parties stays
 *  under 20; 50 leaves more than twice that and stays below the crowds deferred to co-op waves (docs/tasks/PC-P.md Scope
 *  item 8). perf-sim's --gate judges the bar on the 3D stack up to this crowd; above it the run is a benchmark */
export const REALISTIC_CROWD = 50;

const TSX = ['npx', 'tsx'];

/** A gate's time limit (s): far over its own time, so only a gate that hangs meets it, also beside other work. */
export const limitOf = (g: Pick<GateDef, 'est' | 'limit'>) => g.limit ?? Math.max(900, 10 * (g.est ?? 0));

export const GATES: Record<string, GateDef> = {
  typecheck: {
    id: 'typecheck', what: 'TypeScript types (tsc --noEmit)', from: 'CLAUDE.md Commands; npm run check',
    run: ['npm', 'run', 'typecheck'], script: 'tsconfig.json', est: 6, note: ['^.*error TS\\d+.*$'],
  },
  test: {
    id: 'test', what: 'every test suite, headless (npm test)', from: 'CLAUDE.md Commands; npm run check',
    run: ['npm', 'test'], script: 'package.json', slots: 4, est: 45, limited: { env: 'TEST_WORKERS', est: 125 }, judge: 'nodeTest',
  },
  build: {
    id: 'build', what: 'the production build into the run\'s private directory (the 3 MB page budget)',
    from: 'CLAUDE.md Commands ("npm run check"; a private --out build: "Parallel sessions")',
    run: ['node', 'scripts/build.mjs', '--out', '{build}'], script: 'scripts/build.mjs', est: 1,
    note: ['^.*index\\.html.*$'],
  },
  checksum: {
    id: 'checksum', what: 'every replay scenario prints its recorded hashes', from: 'CLAUDE.md Commands (replay baseline)',
    run: [...TSX, 'scripts/checksum.ts', 'all'], script: 'scripts/checksum.ts', est: 10, judge: 'checksum',
  },
  'stuckwatch-shapes': {
    id: 'stuckwatch-shapes', what: 'live deadlock watch on the shape test ground (mesh:shapeground): no TRAPPED',
    from: 'ROADMAP SH2 (docs/tasks/SH2.md scope 10: the watch on the test ground)',
    run: [...TSX, 'scripts/stuckwatch.ts', 'mesh:shapeground', '3', '--known', 'tests/fixtures/stuckwatch-known.json'],
    script: 'scripts/stuckwatch.ts', est: 8, note: ['^player stuck episodes \\d+ .*?TRAPPED \\d+', '^known-site gate: .*$'],
  },
  'stuckwatch-mesh': {
    // the known list has no site on the range: for mesh:range it is empty, and adding one needs the owner
    id: 'stuckwatch-mesh', what: 'live deadlock watch on the shipped 3D range (mesh:range), seeds 1-3, both partners: no TRAPPED (no known site on the range)',
    from: 'ROADMAP X1a (docs/tasks/X1a.md item 11)',
    run: [...TSX, 'scripts/stuckwatch.ts', 'mesh:range', '3', '120', '--known', 'tests/fixtures/stuckwatch-known.json'],
    script: 'scripts/stuckwatch.ts', est: 7, note: ['^player stuck episodes \\d+ .*?TRAPPED \\d+', '^known-site gate: .*$'],
  },
  jumptiming: {
    // X1b-1: on the 3D range (the defaults); it was jumptiming-rapier, the tile range on the physics flag
    id: 'jumptiming', what: 'jump input latency on the 3D range, the character controller', from: 'ROADMAP I1b (docs/OVERHAUL_3D.md "Movement (I1b)"); X1b-1',
    run: [...TSX, 'scripts/jumptiming.ts'], script: 'scripts/jumptiming.ts', est: 38,
    note: ['^(PASS|FAIL).*$'],
  },
  navhash: {
    id: 'navhash', what: 'the navigation hash of the authored 3D maps matches its fixture', from: 'ROADMAP I3 (docs/OVERHAUL_3D.md "Navigation (I3)"); X1b-1 (the authored maps)',
    run: [...TSX, 'scripts/navhash.ts', '--check'], script: 'scripts/navhash.ts', est: 1, judge: 'navhash',
  },
  worldcheck: {
    id: 'worldcheck', what: 'the generator\'s gate classes A and C, the golden map hashes and real walkers on the generated maps', from: 'ROADMAP G1a (D13)',
    run: [...TSX, 'scripts/worldcheck.ts'], script: 'scripts/worldcheck.ts', est: 115, note: ['^worldcheck: .*$'],
  },
  'three-signal': {
    id: 'three-signal', what: 'signal colours survive grade, fog and bloom (Chrome\'s new headless mode on the real GPU, both backends)',
    // X1b-1: on the shipped page (the 3D range); it ran on the tile game's range (?tiles=1) from X1a to X1b
    from: 'ROADMAP I2a; X1a; X1b-1', run: ['node', 'tools/three-signal.mjs', '{build}/index.html'], script: 'tools/three-signal.mjs',
    needs: ['build'], browser: 'node', slots: 2, est: 31, judge: 'okLines',
  },
  'vis-3d': {
    id: 'vis-3d', what: 'natural hiding on the 3D range: a half-hidden Snorlax draws its visible part at full opacity, its marks show, and solid cover never fades for the camera (Chrome\'s new headless mode on the real GPU)',
    from: 'ROADMAP VR; docs/tasks/VR.md scope 5; D61 item 2 (TW3-P)', run: ['node', 'tools/vischeck.mjs', '{build}/index.html', '{run}/vis-3d', 'check'], script: 'tools/vischeck.mjs',
    needs: ['build'], browser: 'node', slots: 2, est: 8, judge: 'okLines',
  },
  'range-3d': {
    id: 'range-3d', what: 'the shipped page opened from the disk, no query (X1a): Rapier and recast loaded and used, the generated 3D range with colliders, the three.js scene drawing it; it stops before the first shot, and plays the whole merge check when the way the page loads changed (QM6)',
    from: 'ROADMAP G1b, X1a; docs/tasks/X1a.md item 12; CLAUDE.md Browser checks',
    run: ['{python}', '-I', 'tests/browser/range.py', '{build}/index.html', '{run}/range-3d'],
    script: 'tests/browser/range.py', needs: ['build'], browser: 'python', slots: 3, est: 28, note: ['^(PASS|FAILED: .*)$'],
    short: { args: ['--short'], complete: { est: 73, slots: 6 } },
  },
  'site-3d': {
    id: 'site-3d', what: 'the build staged as the deploy stages it, served over HTTP under a Pages-style subpath (/poke-watch/), and the shipped page\'s merge check there',
    from: 'ROADMAP X1a; D50 (owner, 2026-12-07); docs/tasks/X1a.md item 12',
    run: ['node', 'tools/sitecheck.mjs', '{build}', '{run}/site-3d', '--python', '{python}'],
    script: 'tools/sitecheck.mjs', needs: ['build'], browser: 'python', slots: 6, est: 98, judge: 'okLines',
  },
  'still-3d': {
    id: 'still-3d', what: 'a screen that stands still is not drawn again: a pause and an ended run draw nothing and make no particle, each thing that changes a pause redraws it, the resume has no jump and no burst, the title keeps to its rates and its speed of turn, play draws every frame, on a 144 Hz display too (Chrome\'s new headless mode on the real GPU)',
    from: 'ROADMAP QM8; docs/tasks/QM8.md', run: ['node', 'tools/stillcheck.mjs', '{build}'], script: 'tools/stillcheck.mjs',
    needs: ['build'], browser: 'node', est: 43, judge: 'okLines',
  },
  'boot-3d': {
    id: 'boot-3d', what: 'the shipped page\'s boot failures: Rapier, recast or the three.js side file refused, or WebGL off, shows a plain message and starts nothing (headless, SwiftShader)',
    from: 'ROADMAP X1a; docs/tasks/X1a.md item 2',
    run: ['node', 'tools/bootcheck.mjs', '{build}'], script: 'tools/bootcheck.mjs',
    needs: ['build'], browser: 'node', slots: 2, est: 12, judge: 'okLines',
  },
  'gpu-release': {
    id: 'gpu-release', what: 'the GPU release gate: the shipped page at 1920 x 1080 with 50 Pokémon on the 3D range, WebGL 2 GPU p95 <= 4.0 ms (Chrome\'s new headless mode on the real GPU); WebGPU reported, never judged (F123)',
    from: 'ROADMAP X1a; D50 (owner, 2026-12-07); docs/RENDER3D.md "Budgets"',
    run: ['node', 'tools/gpugate.mjs', '{build}/index.html'], script: 'tools/gpugate.mjs',
    needs: ['build'], browser: 'node', est: 26, judge: 'okLines', note: ['WebGL 2 GPU p95 \\S+ ms', '^machine: .*$'], speed: 'gpu-release',
    retry: { numbers: { p95: '^(?:ok  |FAIL|disturbed:.*verdict on) WebGL 2 GPU p95 ([\\d.]+) ms' }, over: '^FAIL WebGL 2 GPU p95 [\\d.]+ ms', margin: { p95: 0.2 } },
  },
  // task TW3-P: the game's camera's own clearance gate (its GPU cost is gpu-release's, solid cover against its fade vis-3d's)
  rigstats: {
    id: 'rigstats', what: 'the game\'s camera rides every replay track: the lens never rests within its clearance of a solid (0 frames)',
    from: 'ROADMAP I2b (F130); docs/tasks/TW3.md', run: [...TSX, 'scripts/rigstats.ts', '--gate'], script: 'scripts/rigstats.ts',
    est: 13, note: ['^all .*$', '^(PASS|FAILED: .*)$'],
  },
  holdplay: {
    id: 'holdplay', what: 'the Hold played on the 3D Hold map', from: 'ROADMAP G2b (D13)',
    run: [...TSX, 'scripts/holdplay.ts'], script: 'scripts/holdplay.ts', notBuilt: 'G2b writes it',
  },
  shapechange: {
    id: 'shapechange', what: 'shape objects changing at run time on the shape test ground (mesh:shapeground, the shape switch on) with a crowd of 50 and a change every 2 s: tick p95 <= 2 ms, p99 <= 3 ms, min of 3',
    from: 'ROADMAP SH4 (docs/SHAPES.md 3.12, 5.4)',
    run: [...TSX, 'scripts/shapechange.ts', '50', '--repeat', '3', '--gate'], script: 'scripts/shapechange.ts',
    alone: true, est: 44, note: ['^tick, changing: .*$', '^machine: .*$', '^GATE .*$'], speed: 'shapechange',
    retry: { numbers: { p95: '^tick, changing: .*?p95 ([\\d.]+)', p99: '^tick, changing: .*?p99 ([\\d.]+)' }, over: '^GATE FAIL: tick p9', margin: { p95: 0.13, p99: 0.1 } },
  },
  'shapes-3d': {
    id: 'shapes-3d', what: 'the change yard on the page (?mesh=shapeground&shapes=1): each change asked is drawn again, no console error (Chrome\'s new headless mode on the real GPU)',
    from: 'ROADMAP SH4 (docs/SHAPES.md 3.12)', run: ['node', 'tools/shapechange.mjs', '{build}/index.html', '{run}/shapes-3d'], script: 'tools/shapechange.mjs',
    needs: ['build'], browser: 'node', slots: 2, est: 3, judge: 'okLines',
  },
  'perf-sim-mesh-50': {
    id: 'perf-sim-mesh-50', what: `sim cost per tick at ${REALISTIC_CROWD} Pokémon on the shipped 3D range (mesh:range, the shipped rules: the player's shots along the crosshair's line, D51) with the crosshair ray (p95 <= 2 ms, p99 <= 3 ms, min of 3)`,
    from: 'ROADMAP X1a (docs/tasks/X1a.md item 11); D49',
    run: [...TSX, 'scripts/perf-sim.ts', String(REALISTIC_CROWD), 'mesh:range', '--aim', '--repeat', '3', '--gate'], script: 'scripts/perf-sim.ts',
    alone: true, est: 53, note: ['^min of \\d+: .*$', '^machine: .*$', '^gate .*$'], speed: 'perf-sim',
    retry: { numbers: { p95: '^min of \\d+: .*?p95 ([\\d.]+)', p99: '^min of \\d+: .*?p99 ([\\d.]+)' }, over: '^gate \\(.*: FAIL', margin: { p95: 0.02, p99: 0.03 } },
  },
  'perf-sim-mesh': {
    // LE (D56): one raw run, no --repeat. The three repeats took 203.5 s of a 299.5 s movement run for numbers nobody
    // judges; one run takes about 66 s and prints the same percentiles, a little noisier
    id: 'perf-sim-mesh', what: 'sim cost per tick at 500 Pokémon on the shipped 3D range (mesh:range) with the crosshair ray: the scalability benchmark (D49), one raw run, printed, never judged',
    from: 'ROADMAP X1a (docs/tasks/X1a.md item 11); D49; LE (D56)',
    run: [...TSX, 'scripts/perf-sim.ts', '500', 'mesh:range', '--aim', '--gate'], script: 'scripts/perf-sim.ts',
    alone: true, est: 71, note: ['^p50 .*$', '^machine: .*$', '^benchmark .*$'], benchmark: true,
  },
};

/** The files that decide how the page is built, loaded or fetched, the play script, the site check and the deploy (QM6, D75):
 *  a branch that changes one runs the complete play from the disk too. A value that ends in / is a folder.
 *  tests/reuse.test.ts fails when a file of src/ that fetches or reads the page's protocol, or a script of the build, is
 *  missing. `src/main.ts` is not here: it only starts the loaders below, and both forms go through the whole start. */
export const PAGE_FILES = [
  'index.html', 'package.json', 'package-lock.json', '.nvmrc', 'tsconfig.json', '.github/workflows/deploy.yml',
  'scripts/build.mjs', 'scripts/lib/artfiles.mjs', 'scripts/lib/envfiles.mjs', 'scripts/lib/fonts.mjs', 'scripts/lib/navwasm.mjs',
  'scripts/lib/output.mjs', 'scripts/lib/png.mjs', 'scripts/lib/rapierwasm.mjs', 'scripts/lib/threebundle.mjs', 'scripts/lib/writechanged.mjs',
  'src/assets/cries.ts', 'src/assets/loader.ts', 'src/audio/adaptive.ts', 'src/nav/recast.ts', 'src/nav/web.ts', 'src/physics/rapier.ts',
  'src/physics/web.ts', 'src/render/three/envassets.ts', 'src/render/threeload.ts', 'src/ui/balancelive.ts',
  'tests/browser/', 'tools/sitecheck.mjs',
];
/** The files of the runner itself: a change to one, or to a gate's own script, needs a fresh `base` by the reviewer (QM6). */
export const RUNNER_FILES = [
  'scripts/gates.ts', 'scripts/prereview.ts', 'scripts/lib/gateprofiles.ts', 'scripts/lib/gaterun.ts', 'scripts/lib/machineload.mjs',
  'scripts/lib/prereview.ts', 'scripts/lib/proctree.mjs', 'scripts/lib/reuse.ts', 'scripts/lib/runcost.ts', 'scripts/lib/speedretry.ts',
];
/** how often `--again` may repeat an inconclusive speed check; then the owner reads the readings (QM6, D75) */
export const AGAIN_LIMIT = 2;

export type ProfileName = 'base' | 'movement' | 'nav' | 'world' | 'render' | 'hazards' | 'full';

const BASE = ['typecheck', 'test', 'build', 'checksum'];

/** Each profile is base plus the gates its kind of work lists (docs/tasks/GR.md; the mapping is in the GR report). */
export const PROFILES: Record<ProfileName, string[]> = {
  base: BASE,
  // I1b's gates, on the 3D stack (X1b-1: the shipped range's watch and cost; the tile maps' walkers, watch and crowd left)
  movement: [...BASE, 'stuckwatch-mesh', 'jumptiming', 'perf-sim-mesh-50', 'perf-sim-mesh'],
  // I3's and I1c's
  nav: [...BASE, 'stuckwatch-mesh', 'navhash', 'perf-sim-mesh-50', 'perf-sim-mesh'],
  // G1a's: the generator's own gate (its walkers: every size class on every authored map), the watch and the cost on what
  // it generates
  // (SH4: shape objects that change, their cost with a crowd)
  world: [...BASE, 'worldcheck', 'stuckwatch-shapes', 'stuckwatch-mesh', 'navhash', 'shapechange', 'perf-sim-mesh-50', 'perf-sim-mesh'],
  // I2a's; G1b's 3D range and its lints; X1a's shipped page on the staged site and the GPU release gate
  // (SH4: the change yard drawn again on each change)
  // (TW3: the camera's clearance on every replay track)
  render: [...BASE, 'three-signal', 'vis-3d', 'range-3d', 'site-3d', 'boot-3d', 'shapes-3d', 'gpu-release', 'rigstats'],
  // G2b's Hold (X1b-1: the tile habitats' habplay-raid and hazplay are named skips for G2b and I4, tests/x1bskips.test.ts)
  hazards: [...BASE, 'holdplay'],
  full: [],
};
// (QM8) on its own line, so a branch that edits the render list above merges with this one
PROFILES.render.push('still-3d');
PROFILES.full = [...new Set(Object.entries(PROFILES).filter(([k]) => k !== 'full').flatMap(([, v]) => v))];

export const PROFILE_NAMES = Object.keys(PROFILES) as ProfileName[];
