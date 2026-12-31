// The gate runner end to end with small stand-in gates (task QM6, D75): a recorded result that stands for a run of documents
// only and for a merge, and a speed check over its budget that is read again. Each case has a small repository of its own
// in a temporary folder, with the real runner (scripts/gates.ts) and its own gates' table.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { checkSummary, type Reading, type Summary } from '../scripts/lib/gaterun';
import { GATES } from '../scripts/lib/gateprofiles';
import { DISTURBED_EXIT } from '../scripts/lib/machineload.mjs';
import type { RunLine } from '../scripts/lib/runcost';
import { decide, readingOf } from '../scripts/lib/speedretry';

const root = path.resolve(import.meta.dirname, '..'), skip = process.platform === 'win32';

/** the runner's table with two gates in place of the real ones; the speed check reads its next number from a list per version */
const TABLE = `
for (const k of Object.keys(GATES)) delete GATES[k];
GATES.quick = { id: 'quick', what: 'a check', from: 'here', run: ['node', 'scripts/quick.mjs'], script: 'scripts/quick.mjs', est: 1 };
GATES['perf-sim-mesh-50'] = { id: 'perf-sim-mesh-50', what: 'a speed check', from: 'here', run: ['node', 'scripts/speed.mjs'], script: 'scripts/speed.mjs', alone: true, est: 1, speed: 'perf-sim',
  note: ['^min of .*$'], retry: { numbers: { p95: '^min of 3: p95 ([\\\\d.]+)' }, over: '^gate p95: FAIL', margin: { p95: 0.5 } } };
for (const p of Object.keys(PROFILES) as ProfileName[]) PROFILES[p] = Object.keys(GATES);
`;
const QUICK = "import fs from 'node:fs'; fs.appendFileSync(process.env.STANDIN + '/quick', 'x'); console.log('ran');\n";
const SPEED = `import fs from 'node:fs';
const f = process.env.STANDIN + '/' + fs.readFileSync('version.txt', 'utf8').trim(), all = JSON.parse(fs.readFileSync(f, 'utf8')), ms = all.shift();
fs.writeFileSync(f, JSON.stringify(all));
console.log('min of 3: p95 ' + ms.toFixed(2)); console.log('machine: quiet; thermal pressure 0');
console.log('gate p95: ' + (ms <= 2 ? 'PASS' : 'FAIL')); process.exitCode = ms <= 2 ? 0 : 1;
`;

/** a shared checkout on main and a task's worktree on a branch that changes the code */
function repository(numbers: { task: number[]; main: number[] }, branch: (task: string) => void = () => {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'gates-e2e-')), shared = path.join(dir, 'shared'), task = path.join(dir, 'task'), standin = path.join(dir, 'standin');
  const git = (cwd: string, ...a: string[]) => { const r = spawnSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@localhost', '-c', 'commit.gpgsign=false', '-c', 'core.hooksPath=/dev/null', ...a], { cwd, encoding: 'utf8' }); assert.equal(r.status, 0, `git ${a.join(' ')}: ${r.stderr}`); return r.stdout.trim(); };
  const write = (at: string, f: string, text: string) => { fs.mkdirSync(path.dirname(path.join(at, f)), { recursive: true }); fs.writeFileSync(path.join(at, f), text); };
  fs.mkdirSync(path.join(shared, 'scripts'), { recursive: true }); fs.mkdirSync(standin);
  fs.cpSync(path.join(root, 'scripts/lib'), path.join(shared, 'scripts/lib'), { recursive: true });
  fs.copyFileSync(path.join(root, 'scripts/gates.ts'), path.join(shared, 'scripts/gates.ts'));
  fs.appendFileSync(path.join(shared, 'scripts/lib/gateprofiles.ts'), TABLE);
  for (const f of ['package.json', 'package-lock.json', 'tsconfig.json', 'content/balance.txt']) write(shared, f, fs.readFileSync(path.join(root, f), 'utf8'));
  write(shared, 'scripts/quick.mjs', QUICK); write(shared, 'scripts/speed.mjs', SPEED);
  write(shared, 'version.txt', 'main\n'); write(shared, 'docs/a.md', '1\n'); write(shared, '.gitignore', '.gates/\nnode_modules\nsrc\n');
  const link = (at: string) => { for (const f of ['node_modules', 'src']) fs.symlinkSync(fs.realpathSync(path.join(root, f)), path.join(at, f)); };
  link(shared);
  git(shared, 'init', '-q', '-b', 'main'); git(shared, 'add', '-A'); git(shared, 'commit', '-qm', 'main');
  git(shared, 'worktree', 'add', '-q', '-b', 'task', task); link(task);
  write(task, 'version.txt', 'task\n'); branch(task);
  const commit = (at: string, m: string) => { git(at, 'add', '-A'); git(at, 'commit', '-qm', m); };
  commit(task, 'the task');
  for (const [k, v] of Object.entries(numbers)) fs.writeFileSync(path.join(standin, k), JSON.stringify(v));
  const env: NodeJS.ProcessEnv = { ...process.env, STANDIN: standin };
  for (const k of ['PERF_RULES', 'NODE_OPTIONS', 'NODE_TEST_CONTEXT', 'GATES_PYTHON']) delete env[k];
  /** the runner in a checkout: its exit code, what it printed, and the summary of its commit */
  const gates = (at: string, ...args: string[]) => new Promise<{ code: number | null; out: string; s: Summary }>((resolve) => {
    const c = spawn(process.execPath, ['--import', 'tsx', 'scripts/gates.ts', ...(args.includes('--profile') ? [] : ['--profile', 'base']), '--wait', '0', ...args], { cwd: at, env });
    let out = '';
    c.stdout.on('data', (d) => { out += d; }); c.stderr.on('data', (d) => { out += d; });
    c.on('close', (code) => {
      const f = path.join(at, '.gates', `${git(at, 'rev-parse', '--short=12', 'HEAD')}-base.json`);
      const s = JSON.parse(fs.existsSync(f) ? fs.readFileSync(f, 'utf8') : 'null') as Summary;
      if (s) assert.deepEqual(checkSummary(s), [], out);
      resolve({ code, out, s });
    });
  });
  return { dir, shared, task, git, write, commit, gates, ran: () => fs.readFileSync(path.join(standin, 'quick'), 'utf8').length, end: () => fs.rmSync(dir, { recursive: true, force: true }) };
}
const speed = (s: Summary) => s.gates.find((g) => g.id === 'perf-sim-mesh-50')!;

test('runner: a commit of documents and a merge of the same content reuse the fresh run and name it; code, --fresh and a dirty checkout run', { skip }, async () => {
  const r = repository({ task: [1, 1, 1, 1], main: [] });
  try {
    const first = await r.gates(r.task);
    assert.equal(first.code, 0, first.out);
    assert.match(first.out, /not reused: no run is recorded in this checkout/);
    assert.equal(first.s.context!.end!.dirty, false);
    r.write(r.task, 'docs/a.md', '2\n'); r.commit(r.task, 'a record');
    const t0 = performance.now(), docs = await r.gates(r.task), sec = (performance.now() - t0) / 1000;
    assert.equal(docs.code, 0, docs.out);
    assert.deepEqual([docs.s.reused?.commit, docs.s.ok, r.ran()], [first.s.commit, true, 1], 'nothing ran');
    assert.match(docs.out, new RegExp(`reused, nothing ran\\. The fresh run: ${first.s.commit}`));
    assert.match(docs.out, /^quick\s+reused /m, 'the table never says only "pass"');
    assert.doesNotMatch(docs.out, /^\S+\s+pass /m);
    assert.ok(sec < 10, `${sec.toFixed(1)} s`);
    // the merge, while another task's file lies in the shared checkout: the result does not see it, the notice names it
    r.git(r.shared, 'merge', '-q', '--no-ff', '-m', 'Merge', 'task');
    r.write(r.shared, 'content/balance.txt', 'rule half done\n  on\n'); r.write(r.shared, 'scripts/quick.mjs', 'process.exit(1);\n');
    r.git(r.task, 'merge', '-q', '--ff-only', 'main');
    const merged = await r.gates(r.task);
    assert.deepEqual([merged.code, merged.s.reused?.commit, r.ran()], [0, first.s.commit, 1], merged.out);
    assert.match(merged.out, /not committed: content\/balance\.txt in the shared checkout differs/);
    // the run log says it
    const log = fs.readFileSync(path.join(r.shared, '.git', 'gate-runs.jsonl'), 'utf8').trim().split('\n').map((l) => JSON.parse(l) as { reused?: string; inputs: string });
    assert.deepEqual(log.map((l) => l.reused ?? null), [null, first.s.commit, first.s.commit]);
    assert.equal(new Set(log.map((l) => l.inputs)).size, 1);
    const fresh = await r.gates(r.task, '--fresh');
    assert.deepEqual([fresh.code, fresh.s.reused, r.ran()], [0, undefined, 2], fresh.out);
    r.write(r.task, 'version.txt', 'task \n');
    const dirty = await r.gates(r.task);
    assert.match(dirty.out, /not reused: the checkout has uncommitted changes/);
    r.commit(r.task, 'code');
    const code = await r.gates(r.task);
    assert.match(code.out, /not reused: the closest recorded run, \w+ \(base\): the files outside docs\/ differ/);
    assert.equal(r.ran(), 4);
  } finally { r.end(); }
});

test('runner: a speed check over its budget is read three times more: a confirmed regression, a pass after a retry, no verdict', { skip }, async () => {
  const cases = await Promise.all([
    [{ task: [3, 3.1, 3.2], main: [1] }], [{ task: [3, 1.2, 1.3], main: [1] }], [{ task: [3, 1, 1], main: [] }, (task: string) => fs.appendFileSync(path.join(task, 'scripts/speed.mjs'), '// changed\n')],
  ].map(async ([n, branch]) => { const r = repository(n as { task: number[]; main: number[] }, branch as ((t: string) => void) | undefined); try { return await r.gates(r.task); } finally { r.end(); } }));
  const [regression, retry, changed] = cases, got = (c: typeof regression) => [c.code, speed(c.s).status, speed(c.s).verdict];
  assert.deepEqual(got(regression), [1, 'fail', 'confirmed regression'], regression.out);
  assert.deepEqual(speed(regression.s).readings!.map((x) => [x.version, x.numbers.p95, x.result, x.thermalPressure]), [['this', 3, 'over', 0], ['this', 3.1, 'over', 0], ['main', 1, 'within', 0], ['this', 3.2, 'over', 0]]);
  assert.match(regression.out, /reading 3 of perf-sim-mesh-50: main \(\w{12}\): p95 1\.00 ms, within; quiet/);
  assert.deepEqual(got(retry), [0, 'pass', 'pass after a retry'], retry.out);
  assert.match(speed(retry.s).note, /the first reading was over the budget, cause not established/);
  assert.doesNotMatch(speed(retry.s).note, /machine|other programs/);
  assert.equal(speed(retry.s).readings!.length, 4, 'the first reading is kept');
  assert.deepEqual(got(changed), [1, 'fail', 'inconclusive'], changed.out);
  assert.match(speed(changed.s).note, /the branch changes the check itself: scripts\/speed\.mjs/);
});

test('runner: --again reads only the inconclusive check again, keeps every reading, and stops after two repeats', { skip }, async () => {
  const passes = repository({ task: [3, 3, 1, 1, 1], main: [1, 1] }), never = repository({ task: [3, 3, 1, 3, 1, 3, 1, 3, 1], main: [1, 1, 1, 1] });
  try {
    const one = (async () => {
      const a = await passes.gates(passes.task);
      assert.deepEqual([a.code, speed(a.s).status, speed(a.s).verdict], [1, 'fail', 'inconclusive'], a.out);
      assert.match(a.out, /Read them again with --again \(2 of 2 left\)/);
      const b = await passes.gates(passes.task, '--again');
      assert.deepEqual([b.code, speed(b.s).verdict, speed(b.s).readings!.length, speed(b.s).repeated, passes.ran()], [0, 'pass after a retry', 7, 1, 1], b.out);
      const c = await passes.gates(passes.task);
      assert.match(c.out, /reused, nothing ran/, 'its result now stands');
      const d = await passes.gates(passes.task, '--again');
      assert.equal(d.code, 2, 'nothing left to repeat');
    })();
    const two = (async () => {
      await never.gates(never.task);
      const again = [await never.gates(never.task, '--again'), await never.gates(never.task, '--again'), await never.gates(never.task, '--again')];
      assert.deepEqual(again.map((x) => [x.code, speed(x.s).readings!.length, speed(x.s).repeated]), [[1, 7, 1], [1, 10, 2], [1, 10, 2]], 'the third takes no reading');
      assert.match(again[2].out, /inconclusive after 2 repeats: perf-sim-mesh-50\. Stop, and give the owner the readings/);
      assert.equal(never.ran(), 1, 'no other gate runs again');
    })();
    await Promise.all([one, two]);
  } finally { passes.end(); never.end(); }
});

test('runner: a confirmed regression or an inconclusive result stands: no plain or fresh run turns it into a pass', { skip }, async () => {
  // the reading that would follow is a good one (1): it is never taken
  const cases = ([[[3, 3, 3, 1, 1], 'confirmed regression', /Fix the code/], [[3, 3, 1, 1, 1], 'inconclusive', /the same command with --again \(2 of 2 left\)/]] as const).map(async ([task, verdict, step]) => {
    const r = repository({ task: [...task], main: [1] });
    try {
      const a = await r.gates(r.task);
      assert.deepEqual([a.code, speed(a.s).verdict], [1, verdict], a.out);
      const same = await r.gates(r.task), fresh = await r.gates(r.task, '--fresh');
      r.write(r.task, 'docs/a.md', '4\n'); r.commit(r.task, 'a record');
      const later = await r.gates(r.task), laterFresh = await r.gates(r.task, '--fresh');
      for (const x of [same, fresh, later, laterFresh]) {
        assert.equal(x.code, 1, x.out);
        assert.match(x.out, new RegExp(`^${verdict}: perf-sim-mesh-50, on the same files, in the run of ${a.s.commit}`, 'm'));
        assert.match(x.out, step);
      }
      assert.deepEqual([r.ran(), later.s, same.s.gates], [1, null, a.s.gates], 'nothing ran, and the readings are still there');
      assert.ok(speed(a.s).readings!.every((x) => fs.existsSync(path.join(r.task, x.log))), 'and their logs');
      r.write(r.task, 'version.txt', 'task \n'); r.commit(r.task, 'a fix');
      const fixed = await r.gates(r.task);
      assert.deepEqual([fixed.code, speed(fixed.s).status], [0, 'pass'], fixed.out);
    } finally { r.end(); }
  });
  await Promise.all(cases);
});

test('runner: after a run of several profiles, --again counts for the check, not for a profile, and a pass runs nothing else', { skip }, async () => {
  const never = repository({ task: [3, 3, 1, 3, 1, 3, 1, 1, 1], main: [1, 1, 1, 1] }), passes = repository({ task: [3, 3, 1, 1, 1], main: [1, 1] });
  const got = (r: typeof never) => ['base', 'render'].map((p) => { const g = speed(JSON.parse(fs.readFileSync(path.join(r.task, '.gates', `${r.git(r.task, 'rev-parse', '--short=12', 'HEAD')}-${p}.json`), 'utf8')) as Summary); return [g.verdict, g.readings!.length, g.repeated]; });
  try {
    await Promise.all([(async () => {
      const a = await never.gates(never.task, '--profile', 'base,render');
      assert.equal(a.code, 1, a.out);
      await never.gates(never.task, '--profile', 'base', '--again');
      const b = await never.gates(never.task, '--profile', 'render', '--again');
      assert.match(b.out, /inconclusive after 2 repeats/);
      for (const p of ['base', 'render', 'base,render']) {
        const c = await never.gates(never.task, '--profile', p, '--again');
        assert.equal(c.code, 1, c.out);
        assert.match(c.out, /inconclusive after 2 repeats/);
        assert.match((await never.gates(never.task, '--profile', p)).out, /It was repeated 2 times: stop, and give the owner the readings/);
      }
      assert.deepEqual(got(never), [['inconclusive', 10, 2], ['inconclusive', 10, 2]], 'no other profile gets more readings');
      assert.equal(never.ran(), 1);
    })(), (async () => {
      await passes.gates(passes.task, '--profile', 'base,render');
      const b = await passes.gates(passes.task, '--profile', 'base,render', '--again'); // the same command, as the runner says
      assert.equal(b.code, 0, b.out);
      assert.match(b.out, /read again: perf-sim-mesh-50, nothing else ran/);
      for (const p of ['base', 'render', 'base,render']) assert.match((await passes.gates(passes.task, '--profile', p)).out, /reused, nothing ran/);
      assert.deepEqual(got(passes), [['pass after a retry', 7, 1], ['pass after a retry', 7, 1]], 'the readings stay in both');
      assert.equal(passes.ran(), 1);
    })()]);
  } finally { never.end(); passes.end(); }
});

test('pre-review: it reads the recorded result again itself: complete, valid, for the head\'s inputs', { skip }, async () => {
  const r = repository({ task: [1, 1], main: [] }, (task) => {
    fs.copyFileSync(path.join(root, 'scripts/prereview.ts'), path.join(task, 'scripts/prereview.ts'));
    fs.cpSync(path.join(root, '.claude/hooks'), path.join(task, '.claude/hooks'), { recursive: true });
    fs.writeFileSync(path.join(task, 'docs/OWNER_PATHS'), '/owner/\n');
    fs.mkdirSync(path.join(task, 'docs/tasks')); fs.writeFileSync(path.join(task, 'docs/tasks/ZZ.md'), '# ZZ\n\n## Gate profile\n\n`base`.\n');
  });
  try {
    const line = (check: string) => { const o = spawnSync(process.execPath, ['--import', 'tsx', 'scripts/prereview.ts', 'ZZ'], { cwd: r.task, encoding: 'utf8' }); return o.stdout.split('\n').find((l) => new RegExp(`^(ok|FAIL|note)\\s+${check}\\b`).test(l)) ?? `none in:\n${o.stdout}${o.stderr}`; };
    const first = await r.gates(r.task);
    assert.match(line('evidence'), /^ok .*a fresh run: all 2 gates of base are there/);
    assert.match(line('runner'), /^note .*--profile base --fresh/, 'the branch changes the runner\'s own files');
    r.write(r.task, 'docs/a.md', '3\n'); r.commit(r.task, 'a record');
    assert.match(line('gates'), /^FAIL .*no result for the head/);
    await r.gates(r.task);
    assert.match(line('evidence'), new RegExp(`^ok .*reused from ${first.s.commit}`));
    // what another run said about the same files stays visible, whatever the recorded pass says
    assert.match(line('earlier'), /^none in:/);
    const runs = path.join(r.shared, '.git/gate-runs.jsonl'), whole = fs.readFileSync(runs, 'utf8'), was = JSON.parse(whole.split('\n')[0]) as RunLine;
    const said = (g: object) => fs.writeFileSync(runs, whole + JSON.stringify({ ...was, ok: false, gates: { 'perf-sim-mesh-50': { status: 'fail', wallSec: 1, cpuSec: 1, ...g } } }) + '\n');
    for (const verdict of ['confirmed regression', 'inconclusive']) { said({ verdict }); assert.match(line('earlier'), new RegExp(`^FAIL .*perf-sim-mesh-50: ${verdict} in the run of ${first.s.commit} \\(base\\), on the same files`)); }
    fs.writeFileSync(runs, whole);
    // a log that no longer supports the status
    const log = path.join(r.task, speed(first.s).log!), text = fs.readFileSync(log, 'utf8');
    fs.writeFileSync(log, text.replace('p95 1.00', 'p95 1.50'));
    assert.match(line('evidence'), /^FAIL .*its log says "min of 3: p95 1\.50"/);
    fs.writeFileSync(log, text);
    // the runner says "pass" for other inputs: the check does not take its word
    const f = path.join(r.task, '.gates', `${first.s.commit}-base.json`), s = JSON.parse(fs.readFileSync(f, 'utf8')) as Summary;
    s.context!.inputs!.treeNoDocs = 'f'.repeat(40); fs.writeFileSync(f, JSON.stringify(s));
    assert.match(line('evidence'), /^FAIL .*the files outside docs\/ differ/);
    // an ordinary failure: the newest result of its gate, then with a pass after it
    said({}); assert.match(line('earlier'), /^FAIL .*perf-sim-mesh-50: fail in the run of .*it has not passed since/);
    const rerun = await r.gates(r.task);
    assert.match(rerun.out, /not reused: the run of \w+ \(base\) had the same inputs: failed there: perf-sim-mesh-50/, 'the runner does not reuse the older pass either');
    assert.match(line('earlier'), /^note .*perf-sim-mesh-50: fail in the run of .*it passed in a later run/);
    assert.match(line('evidence'), /^ok .*a fresh run/);
  } finally { r.end(); }
});

test('speed checks: what the readings say together (the table of docs/tasks/QM6.md)', () => {
  const at = (ms: number, result?: Reading['result']): Reading => ({ version: 'this', commit: 'x', result: result ?? (ms <= 2 ? 'within' : 'over'), numbers: { p95: ms }, machine: '', thermalPressure: null, wallSec: 1, cpuSec: 1, log: '' });
  const say = (a: Reading, b: Reading, m: Reading | string) => decide([a, b], m, { p95: 0.5 }).verdict;
  assert.equal(say(at(3), at(3), at(1)), 'confirmed regression');
  assert.equal(say(at(1.2), at(1.5), at(1)), 'pass after a retry');
  assert.equal(say(at(0.5), at(0.6), at(1)), 'pass after a retry', 'faster than main');
  for (const [a, b, m] of [
    [at(1.2), at(1.6), at(1)], // slower than main by more than the margin
    [at(3), at(1), at(1)], [at(1), at(3), at(1)], [at(3), at(3), at(3)], [at(1), at(1), at(3)],
    [at(1), at(1), at(1, 'disturbed')], [at(1, 'disturbed'), at(1), at(1)], [at(3), at(3), at(1, 'none')], [at(3), at(3), 'no merge base'], [at(1), at(1), 'no merge base'],
  ] as const) assert.equal(say(a, b, m), 'inconclusive', JSON.stringify([a.numbers, b.numbers, m]));
});

test('speed checks: each real check\'s output gives its numbers, and only a number over the budget is read again', () => {
  const machine = "machine: other programs' use: 1.2 cores (limit 8); thermal pressure 0\n";
  const of = (id: string, exit: number, out: string) => { const r = readingOf(GATES[id], exit, machine + out, { version: 'this', commit: 'x', wallSec: 1, cpuSec: 1, log: '' }); return [r.result, r.numbers, r.thermalPressure]; };
  assert.deepEqual(Object.values(GATES).filter((g) => g.speed).map((g) => [g.id, Object.keys(g.retry!.margin).join()]), Object.values(GATES).filter((g) => g.speed).map((g) => [g.id, Object.keys(g.retry!.numbers).join()]), 'every judged number has its margin');
  const gpu = (s: string, ms: number) => `${s} WebGL 2 GPU p95 ${ms.toFixed(2)} ms <= 4 ms at 1920x1080 with 54 Pokémon on the shipped range (WebGL 2)\nreported (never judged, F123): WebGPU GPU p95 9.99 ms\n`;
  assert.deepEqual(of('gpu-release', 0, gpu('ok  ', 2.49)), ['within', { p95: 2.49 }, 0]);
  assert.deepEqual(of('gpu-release', 1, gpu('FAIL', 4.51)), ['over', { p95: 4.51 }, 0]);
  assert.deepEqual(of('gpu-release', DISTURBED_EXIT, 'disturbed: other programs held the graphics chip 12 % of the time (limit 10 %); no verdict on WebGL 2 GPU p95 2.48 ms\n'), ['disturbed', { p95: 2.48 }, 0]);
  assert.equal(of('gpu-release', 1, 'FAIL WebGL 2 GPU p95 n/a ms <= 4 ms at ? with ? Pokémon (Error)\n')[0], 'none', 'a page that did not run is an ordinary failure');
  assert.equal(readingOf(GATES['gpu-release'], 1, gpu('FAIL', 4.32).replace('1920x1080', '3072x1728'), { version: 'this', commit: 'x', wallSec: 1, cpuSec: 1, log: '' }).result, 'none', 'so is a wrong scene, which gives a number without the machine\'s line');
  const perf = (p95: number, p99: number) => `p50 0.3 ms  p95 9.000 ms  p99 9.000 ms  max 9 ms\nmin of 3: p50 0.270 ms  p95 ${p95.toFixed(3)} ms  p99 ${p99.toFixed(3)} ms  max 0.575 ms\ngate (min of 3) p95 <= 2 ms: ${p95 <= 2 ? 'PASS' : 'FAIL'}   p99 <= 3 ms: ${p99 <= 3 ? 'PASS' : 'FAIL'}\n`;
  assert.deepEqual(of('perf-sim-mesh-50', 0, perf(0.387, 0.445)), ['within', { p95: 0.387, p99: 0.445 }, 0]);
  assert.deepEqual(of('perf-sim-mesh-50', 1, perf(1, 3.2)), ['over', { p95: 1, p99: 3.2 }, 0]);
  const shape = (p99: number, end: string) => `tick, no change:   p50 0.2  p95 0.900  p99 1.000  max 2 ms\ntick, changing:    p50 0.268  p95 1.101  p99 ${p99.toFixed(3)}  max 3.113 ms\n${end}\n`;
  assert.deepEqual(of('shapechange', 0, shape(2.545, 'GATE PASS')), ['within', { p95: 1.101, p99: 2.545 }, 0]);
  assert.deepEqual(of('shapechange', 1, shape(3.4, 'GATE FAIL: tick p99 3.400 > 3 ms')), ['over', { p95: 1.101, p99: 3.4 }, 0]);
});
