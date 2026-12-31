// The gate runner (task GR, docs/tasks/GR.md; scripts/gates.ts): its data resolves to real files, and its JSON summary
// keeps its schema. No gate is run here (the scheduler test runs tiny node processes).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { GATES, PROFILES, PROFILE_NAMES, REALISTIC_CROWD, limitOf, type ProfileName } from '../scripts/lib/gateprofiles';
import {
  FREE_CORES, JUDGES, KEEP_BUILDS, NICE, PLAYWRIGHT, buildsToPrune, checkSummary, defaultJobs, judge, limitWorkers, parseProfiles, pathLengths, planProfile,
  planProfiles, profileSlice, recordedScenarios, schedule, summarize, venvPython, type GateResult, type Job,
} from '../scripts/lib/gaterun';

const root = path.resolve(import.meta.dirname, '..');

test('gates: every script a profile names exists, or is marked not built yet (and then does not exist)', () => {
  for (const p of PROFILE_NAMES) for (const g of planProfile(p)) {
    assert.ok(g.script, `${g.id}: names no script`);
    const there = fs.existsSync(path.join(root, g.script));
    if (g.notBuilt) assert.ok(!there, `${g.id}: ${g.script} exists now; drop its notBuilt mark`);
    else assert.ok(there, `${g.id}: ${g.script} does not exist`);
    // the command's own file arguments resolve too (fixtures, setup files, scripts)
    for (const a of g.run) if (/^(\.\/)?(scripts|tests|tools)\//.test(a) && !g.notBuilt) assert.ok(fs.existsSync(path.join(root, a)), `${g.id}: ${a} does not exist`);
  }
});

test('gates: profiles hold known gates; base is the four of npm run check plus checksum; full is every other profile', () => {
  for (const p of PROFILE_NAMES) for (const id of PROFILES[p]) assert.ok(GATES[id], `${p}: no gate ${id}`);
  assert.deepEqual(PROFILES.base, ['typecheck', 'test', 'build', 'checksum']);
  for (const p of PROFILE_NAMES) for (const id of PROFILES.base) assert.ok(PROFILES[p].includes(id), `${p} lacks base gate ${id}`);
  const others = new Set(PROFILE_NAMES.filter((p) => p !== 'full').flatMap((p) => PROFILES[p]));
  assert.deepEqual(new Set(PROFILES.full), others);
  for (const g of Object.values(GATES)) assert.ok(others.has(g.id), `${g.id} is in no profile`);
});

test('gates: every stuckwatch gate runs with its known list, every perf-sim gate alone with --gate (the flags D8 named went at X1b-3)', () => {
  for (const g of Object.values(GATES)) {
    const s = g.run.join(' ');
    if (!/stuckwatch|perf-sim/.test(s)) continue;
    assert.doesNotMatch(s, /--physics|--nav /, `${g.id}: the flags went at X1b-3`);
    if (/stuckwatch/.test(s)) assert.match(s, /--known tests\/fixtures\/stuckwatch-known\.json/, g.id);
    if (/perf-sim/.test(s)) { assert.ok(g.alone, `${g.id} must run alone`); assert.match(s, /--gate/, g.id); }
    if (g.reference) assert.doesNotMatch(g.reference.run.join(' '), /--physics rapier/, `${g.id}: its reference is flag-off`);
  }
  for (const g of Object.values(GATES)) if (g.browser) assert.ok(g.needs?.includes('build'), `${g.id}: a browser gate needs the build`);
});

test('gates (D49, task PC-P): the 3D budget holds at the realistic crowd; the 500 run is a benchmark beside it', () => {
  // X1b-1: on the shipped 3D range (perf-sim-mesh-50, perf-sim-mesh); the tile meadow's pair (perf-sim-3d-50,
  // perf-sim-3d) left with the tile game
  const real = GATES['perf-sim-mesh-50'], bench = GATES['perf-sim-mesh'];
  assert.ok(real && !real.benchmark, 'the realistic gate is judged');
  assert.ok(real.run.includes(String(REALISTIC_CROWD)), `the realistic gate runs ${REALISTIC_CROWD} Pokémon`);
  assert.equal(bench.benchmark, true, 'the 500 run is a benchmark');
  assert.ok(bench.run.includes('500'), 'the benchmark runs 500 Pokémon');
  for (const p of ['movement', 'nav', 'world'] as const) for (const id of ['perf-sim-mesh-50', 'perf-sim-mesh']) assert.ok(PROFILES[p].includes(id), `${p} runs ${id}`);
});

test('gates (task X1a): the shipped 3D range\'s perf and stuck gates, the shipped page on the staged site, the GPU release gate', () => {
  const real = GATES['perf-sim-mesh-50'], bench = GATES['perf-sim-mesh'], stuck = GATES['stuckwatch-mesh'];
  assert.ok(real && !real.benchmark && real.run.includes('mesh:range') && real.run.includes(String(REALISTIC_CROWD)) && real.run.includes('--aim'), 'the mesh range is judged at the realistic crowd, with the crosshair ray');
  assert.ok(bench.benchmark && bench.run.includes('mesh:range') && bench.run.includes('500'), 'its 500 run is a benchmark');
  assert.ok(stuck.run.includes('mesh:range') && stuck.run.includes('120'), 'the watch on the mesh range, 120 s a run');
  for (const p of ['movement', 'nav', 'world'] as const) for (const id of ['perf-sim-mesh-50', 'perf-sim-mesh', 'stuckwatch-mesh']) assert.ok(PROFILES[p].includes(id), `${p} runs ${id}`);
  for (const id of ['site-3d', 'boot-3d', 'gpu-release', 'range-3d']) assert.ok(PROFILES.render.includes(id), `render runs ${id}`);
  assert.ok(!GATES['range-3d'].run.includes('--query'), 'range-3d checks the shipped page, no query');
  // X1b-1: the page has no tile game; no gate opens it (range-three left, three-signal checks the shipped page)
  for (const g of Object.values(GATES)) assert.ok(!g.run.join(' ').includes('tiles=1'), `${g.id} opens no tile game`);
  assert.ok(!GATES['three-signal'].run.includes('--query'), 'three-signal checks the shipped page, no query');
  assert.ok(!GATES['gpu-release'].benchmark, 'the GPU release gate is judged');
});

const row = (id: string, status: GateResult['status'], exit: number | null): GateResult => ({ id, status, what: id, cmd: id, script: null, exit, wallSec: exit === null ? null : 1, note: '', log: exit === null ? null : `.gates/x/logs/${id}.log` });
const head = { profile: 'base', commit: 'abc', dirty: false, base: 'abc', startedAt: '2026-11-27T00:00:00.000Z', wallSec: 1, jobs: 4 };

test('gates: the JSON summary keeps its schema; skipped and not built yet are never passes', () => {
  const s = summarize(head, [row('a', 'pass', 0), row('b', 'skipped', null), row('c', 'not built yet', null)], [{ id: 'r', gate: 'a', commit: 'abc', cached: true, status: 'ok', note: 'cached', result: 'x.json', log: 'x.log' }], [{ gate: 'a', reference: 'r@abc', text: 't' }]);
  assert.deepEqual(checkSummary(s), []);
  assert.equal(s.schema, 'gates/1');
  assert.deepEqual(s.counts, { pass: 1, fail: 0, skipped: 1, 'not built yet': 1 });
  assert.equal(s.ok, true);
  assert.equal(s.complete, false, 'a skipped or not-built gate leaves the run incomplete');
  // a JSON round trip keeps it valid
  assert.deepEqual(checkSummary(JSON.parse(JSON.stringify(s))), []);
  const f = summarize(head, [row('a', 'pass', 0), row('d', 'fail', 1)]);
  assert.equal(f.ok, false);
  assert.deepEqual(checkSummary(f), []);
  // what the check refuses
  const bad = (edit: (o: Record<string, any>) => void) => { const o = JSON.parse(JSON.stringify(s)); edit(o); return checkSummary(o); };
  assert.ok(bad((o) => { o.schema = 'gates/0'; }).length);
  assert.ok(bad((o) => { o.gates[1].status = 'passed'; }).length);
  assert.ok(bad((o) => { o.gates[1].status = 'pass'; }).length, 'a pass that never ran');
  assert.ok(bad((o) => { o.gates[1].exit = 0; }).length, 'a skipped gate that ran');
  assert.ok(bad((o) => { o.counts.pass = 3; }).length);
  assert.ok(bad((o) => { o.complete = true; }).length);
  assert.ok(bad((o) => { o.ok = false; }).length);
  assert.ok(bad((o) => { delete o.commit; }).length);
  assert.ok(bad((o) => { o.references[0].status = 'cached'; }).length);
});

test('gates: the judges read what the gates print', () => {
  const g = GATES.checksum;
  const line = (id: string, tail: string) => `${id.padEnd(18)} a b end=deadbeef ${tail}\n${''.padEnd(18)} hits=3\n`;
  assert.equal(JUDGES.checksum(0, line('one', '(as recorded)') + line('two', '(as recorded)'), g).ok, true);
  assert.equal(JUDGES.checksum(0, line('one', '(as recorded)') + line('two', '(as recorded)'), g).note, '2 of 2 as recorded');
  assert.equal(JUDGES.checksum(0, line('one', '(as recorded)') + line('two', 'MOVED'), g).ok, false);
  assert.equal(JUDGES.checksum(0, line('one', '(not recorded)'), g).ok, false);
  assert.equal(JUDGES.checksum(0, '', g).ok, false, 'no scenario ran');
  const hp = (ok: number, total: number) => `\n${ok}/${total} spawn → objective → retreat runs completed (raid party live, trainer invulnerable: pass = raiders reached the point)\n`;
  // X1b-1: the habplay-raid and navwalk-3d gates left with the tile game (habplay is G2b's skip); their judges stay in the
  // runner, read here through stand-in records
  const habplay = { ...GATES.checksum, id: 'habplay-raid', judge: 'habplay' as const, note: undefined };
  const navwalk = { ...GATES['stuckwatch-mesh'], id: 'navwalk', note: ['^known-failure gate: .*$'] };
  assert.equal(JUDGES.habplay(0, hp(12, 12), habplay).ok, true);
  assert.equal(JUDGES.habplay(0, hp(11, 12), habplay).ok, false);
  assert.equal(JUDGES.habplay(0, hp(0, 0), habplay).ok, false, '`all --raid` runs no case and exits 0');
  const nt = (fail: number) => `ℹ tests 10\nℹ suites 0\nℹ pass ${10 - fail}\nℹ fail ${fail}\nℹ cancelled 0\nℹ skipped 0\nℹ todo 1\n`;
  assert.equal(JUDGES.nodeTest(0, nt(0), GATES.test).ok, true);
  assert.equal(JUDGES.nodeTest(0, nt(0), GATES.test).note, '10 tests, 10 pass, 0 fail, 1 todo');
  assert.equal(JUDGES.nodeTest(1, nt(1), GATES.test).ok, false);
  assert.equal(JUDGES.nodeTest(0, 'no counts', GATES.test).ok, false);
  assert.equal(JUDGES.okLines(0, 'ok   a\nok   b\n', GATES['three-signal']).note, '2 of 2 ok');
  assert.equal(JUDGES.okLines(1, 'ok   a\nFAIL b\n', GATES['three-signal']).ok, false);
  assert.equal(JUDGES.exit(0, 'x\nknown-failure gate: 2 known, 0 new or different: PASS\n', navwalk).note, 'known-failure gate: 2 known, 0 new or different: PASS');
  assert.equal(JUDGES.exit(1, '', navwalk).ok, false);
});

test('gates: the checksum judge needs one row per scenario recorded in replays.json, so a scenario that stops printing fails (AU)', () => {
  const g = GATES.checksum;
  const ids = Object.keys(JSON.parse(fs.readFileSync(path.join(root, 'tests/fixtures/replays.json'), 'utf8')).scenarios);
  assert.equal(recordedScenarios(root), ids.length);
  const line = (id: string) => `${id.padEnd(18)} a b end=deadbeef (as recorded)\n${''.padEnd(18)} hits=3\n`;
  const all = ids.map(line).join(''), short = ids.slice(1).map(line).join('');
  assert.equal(judge(g, 0, all, root).ok, true, 'every recorded scenario printed');
  assert.equal(judge(g, 0, all, root).note, `${ids.length} of ${ids.length} as recorded`);
  assert.equal(judge(g, 0, short, root).ok, false, 'one recorded scenario missing');
  assert.match(judge(g, 0, short, root).note, new RegExp(`${ids.length - 1} rows for ${ids.length} recorded scenarios`));
  assert.equal(JUDGES.checksum(0, line('one') + line('two'), g, { scenarios: 3 }).ok, false);
  assert.equal(JUDGES.checksum(0, line('one') + line('two'), g, { scenarios: 2 }).ok, true);
  assert.equal(judge(GATES.typecheck, 0, '', root).ok, true, 'other judges are unchanged');
});

// ---- the runner keeps the machine usable (testing audit, 2026-12-02): free cores, lower priority, one browser at a time

test('gates: the default --jobs leaves four cores free, and never drops under one', () => {
  assert.equal(FREE_CORES, 4);
  assert.equal(defaultJobs(16), 12);
  assert.equal(defaultJobs(4), 1);
  assert.equal(defaultJobs(1), 1);
});

test('gates: the parallel phase runs niced, the alone phase at normal priority; a group never overlaps (F140)', { skip: process.platform === 'win32' }, async () => {
  for (const g of Object.values(GATES)) if (g.browser) assert.ok(!g.alone, `${g.id}: a browser gate runs in the parallel phase, in the browser group`);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'gates-sched-'));
  try {
    // each job prints its niceness, then its start and end times around a short wait
    const prog = `console.log(require('os').getPriority()); const t = Date.now(); setTimeout(() => console.log(t, Date.now()), 1000)`;
    const job = (key: string, extra: Partial<Job> = {}): Job =>
      ({ key, argv: [process.execPath, '-e', prog], cwd: dir, log: path.join(dir, `${key}.log`), slots: 1, alone: false, est: 1, after: [], ...extra });
    await schedule([job('b1', { group: 'browser' }), job('b2', { group: 'browser' }), job('p1'), job('p2'), job('solo', { alone: true })], 8, { skip: () => false });
    const read = (k: string) => {
      const [nice, span] = fs.readFileSync(path.join(dir, `${k}.log`), 'utf8').trim().split('\n');
      const [a, b] = span.split(' ').map(Number);
      return { nice: Number(nice), a, b };
    };
    const own = os.getPriority();
    // nice adds NICE to the parent's niceness, clamped at the OS maximum (19 on Linux, 20 on macOS)
    for (const k of ['b1', 'b2', 'p1', 'p2']) assert.ok(read(k).nice >= Math.min(19, own + NICE), `${k}: niced (${read(k).nice}, runner ${own})`);
    assert.equal(read('solo').nice, own, 'the alone phase keeps normal priority');
    const [b1, b2, p1, p2] = ['b1', 'b2', 'p1', 'p2'].map(read);
    assert.ok(b1.b <= b2.a || b2.b <= b1.a, 'two browser gates never run at the same time');
    assert.ok(p1.a < p2.b && p2.a < p1.b, 'ungrouped jobs still run in parallel');
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('gates: several profiles in one run hold each gate once, and each profile gets its own part (CX)', () => {
  assert.deepEqual(parseProfiles('movement,render'), ['movement', 'render']);
  assert.deepEqual(parseProfiles('base, base'), ['base']);
  assert.equal(parseProfiles('movement,nope'), null);
  assert.equal(parseProfiles(''), null);
  assert.equal(parseProfiles(undefined), null);
  const plan = planProfiles(['movement', 'render']).map((g) => g.id);
  assert.equal(new Set(plan).size, plan.length, 'a gate twice');
  for (const id of PROFILES.base) assert.equal(plan.filter((x) => x === id).length, 1, `${id} runs once`);
  assert.deepEqual(new Set(plan), new Set([...planProfile('movement'), ...planProfile('render')].map((g) => g.id)));
  for (const g of planProfiles(['movement', 'render'])) for (const n of g.needs ?? []) assert.ok(plan.indexOf(n) < plan.indexOf(g.id), `${g.id} before its need ${n}`);
  const rows = plan.map((id) => row(id, 'pass', 0));
  const part = profileSlice('movement', rows, [{ gate: 'three-signal' }, { gate: 'test' }], [{ gate: 'perf-sim-mesh' }]);
  assert.deepEqual(part.gates.map((g) => g.id), planProfile('movement').map((g) => g.id));
  assert.deepEqual(part.refs, [{ gate: 'test' }]);
  assert.deepEqual(part.diagnostics, [{ gate: 'perf-sim-mesh' }]);
});

test('gates: the builds of the newest runs stay; a run still going keeps its build (CX)', () => {
  const runs = Array.from({ length: 7 }, (_, i) => ({ dir: `r${i}`, mtimeMs: 1000 + i, finished: i !== 1 }));
  // newest first: r6 r5 r4 r3 stay; of r2 r1 r0, r1 is still going
  assert.deepEqual(buildsToPrune(runs, 4).sort(), ['r0', 'r2']);
  assert.deepEqual(buildsToPrune(runs.slice(0, 3), 4), []);
  assert.ok(KEEP_BUILDS >= 2, 'keep at least the two runs of a profile pair');
});

test('gates: the Node and the Python Playwright installs name one version (CX)', () => {
  const req = fs.readFileSync(path.join(root, 'tests/browser/requirements.txt'), 'utf8');
  assert.match(req, new RegExp(`^playwright==${PLAYWRIGHT.replaceAll('.', '\\.')}$`, 'm'));
  // every install line the docs and tools give names the version
  for (const f of ['tools/README.md', 'CLAUDE.md', 'tests/browser/requirements.txt']) {
    const text = fs.readFileSync(path.join(root, f), 'utf8');
    for (const m of text.matchAll(/npm i --no-save playwright(\S*)/g)) assert.equal(m[1].replace(/[`'),.]+$/, ''), `@${PLAYWRIGHT}`, `${f}: ${m[0]}`);
  }
});

// ---- the runner's limits are real (task QM4, docs/tasks/QM4.md); stopping a run: tests/gatestop.test.ts

const jobsOf = (profiles: ProfileName[]): Job[] => planProfiles(profiles).filter((g) => !g.notBuilt).map((g) => ({
  key: g.id, argv: g.run, cwd: root, log: '', slots: g.slots ?? 1, alone: !!g.alone, est: g.est ?? 60, after: g.needs ?? [], group: g.browser ? 'browser' : undefined,
}));

test('gates: the suite is held to its slots only where another path of the run is longer than the tests (QM4, D64)', () => {
  const cap = defaultJobs(16), limited = GATES.test.limited!;
  for (const p of ['base', 'movement', 'nav', 'world', 'hazards'] as const) {
    const jobs = jobsOf([p]), before = JSON.stringify(jobs);
    assert.equal(limitWorkers(jobs, 'test', limited, cap), null, `${p}: the tests stay as fast as they are`);
    assert.equal(JSON.stringify(jobs), before);
  }
  for (const p of [['render'], ['full'], ['movement', 'render']] as ProfileName[][]) {
    const jobs = jobsOf(p), t = jobs.find((j) => j.key === 'test')!;
    assert.equal(limitWorkers(jobs, 'test', limited, cap), GATES.test.slots, `${p}: the browser gates take longer`);
    assert.deepEqual(t.env, { TEST_WORKERS: String(GATES.test.slots) });
    assert.equal(t.est, limited.est);
  }
  const few = jobsOf(['render']);
  assert.equal(limitWorkers(few, 'test', limited, 2), 2, 'never more workers than the run has slots');
  // the variable reaches the test runner: the one definition of the suite is package.json's, for CI too
  const script = (JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8')) as { scripts: Record<string, string> }).scripts.test;
  assert.equal(script.replaceAll('TEST_WORKERS', limited.env), script);
  assert.ok(script.includes(`\${${limited.env}:+--test-concurrency=$${limited.env}} tests/*.test.ts`), 'before the file list: after it, Node takes the flag for a file');
});

test('gates: the queue starts the longest path first; the browser gates are one path, and the build leads it (QM4)', () => {
  const jobs = jobsOf(['render']), len = pathLengths(jobs), browser = jobs.filter((j) => j.group);
  assert.equal(len.get('build'), GATES.build.est! + browser.reduce((n, j) => n + j.est, 0));
  assert.equal(Math.max(...len.values()), len.get('build'));
  assert.equal(pathLengths([{ ...jobs[0], key: 'x', after: ['y'] }, { ...jobs[0], key: 'y', after: ['x'] }]).size, 2, 'a cycle ends');
  for (const g of Object.values(GATES)) if (!g.notBuilt) {
    assert.ok(g.est, `${g.id}: a measured time`);
    assert.ok(limitOf(g) >= 10 * g.est && limitOf(g) >= 900, `${g.id}: its limit is far over its time`);
  }
});

test('gates: a gate that is next keeps its slots free while it waits, so shorter ones do not hold it back (QM4)', { skip: process.platform === 'win32' }, async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'gates-hold-'));
  try {
    const started: string[] = [];
    const job = (key: string, slots: number, est: number, ms: number, extra: Partial<Job> = {}): Job =>
      ({ key, argv: ['/bin/sleep', String(ms / 1000)], cwd: dir, log: path.join(dir, `${key}.log`), slots, alone: false, est, after: [], ...extra });
    // `wide` needs 3 of the 4 slots after `need`: they stay free for it, so neither small one starts before it
    await schedule([job('small1', 1, 3, 100), job('small2', 1, 2, 100), job('wide', 3, 50, 100, { after: ['need'] }), job('need', 1, 1, 300)], 4, { skip: () => false, start: (j) => { started.push(j.key); } });
    assert.deepEqual(started, ['need', 'wide', 'small1', 'small2']);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('gates: a worktree without a .venv uses the shared checkout\'s (QM4)', () => {
  const at = (dir: string) => path.join(dir, '.venv', 'bin', 'python');
  assert.equal(venvPython('/w/task', '/w/main', () => true), at('/w/task'));
  assert.equal(venvPython('/w/task', '/w/main', (p) => p === at('/w/main')), at('/w/main'));
  assert.equal(venvPython('/w/task', '/w/main', () => false), at('/w/task'), 'neither: the message names the checkout\'s own');
  assert.equal(venvPython('/w/task', null, () => false), at('/w/task'));
});
