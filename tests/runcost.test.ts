// What a gate run costs (task QM2, D63; scripts/lib/runcost.ts, scripts/lib/loadstats.mjs): the reading stays out of the
// gate's log and exit code, a record holds no absolute path, and the load statistics count what ran. No gate runs here.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { schedule, type Job } from '../scripts/lib/gaterun';
import { heavyByWeek, heavyRuns, heavyScan, parseRunLog, repeats, weekOf } from '../scripts/lib/loadstats.mjs';
import { canMeasure, cpuNote, installed, parseEnergyMode, parsePressure, parseTime, recordPath, recordText, treeHashes, type RunLine } from '../scripts/lib/runcost';

const root = path.resolve(import.meta.dirname, '..');

test('runcost: a gate keeps its log, its exit code and its signal; the reading is beside them, null where there is none', { skip: process.platform === 'win32' }, async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'runcost-'));
  try {
    const job = (key: string, prog: string, extra: Partial<Job> = {}): Job => ({ key, argv: [process.execPath, '-e', prog], cwd: dir, log: path.join(dir, `${key}.log`), slots: 1, alone: false, est: 1, after: [], ...extra });
    // the work is in a child process, so the reading must cover what the gate starts
    const spin = `require('child_process').spawnSync(process.execPath, ['-e', 'const t = process.cpuUsage(); while (process.cpuUsage(t).user < 4e5);'])`;
    const jobs = [
      job('both', `console.log('out'); console.error('err'); ${spin}`),
      job('fails', `console.error('bad'); process.exit(7)`, { alone: true }),
      job('killed', `process.stdout.write('dying', () => process.kill(process.pid, 'SIGTERM')); setTimeout(() => {}, 5000)`),
    ];
    await schedule(jobs, 3, { skip: () => false });
    const [both, fails, killed] = jobs.map((j) => ({ ...j.done!, log: fs.readFileSync(j.log, 'utf8') }));
    assert.equal(both.log, 'out\nerr\n', 'both streams, in order, and nothing of the reading');
    assert.equal(both.exit, 0);
    assert.deepEqual([fails.exit, fails.signal, fails.log], [7, null, 'bad\n']);
    assert.deepEqual([killed.exit, killed.signal, killed.log], [null, 'SIGTERM', 'dying']);
    assert.deepEqual(fs.readdirSync(dir).sort(), ['both.log', 'fails.log', 'killed.log'], 'no reading left behind');
    if (canMeasure()) {
      assert.ok(both.cpuSec! >= 0.4 && both.cpuSec! < 5, `the child's work counts (${both.cpuSec} s)`);
      assert.ok(both.peakMemMB! > 5 && both.peakMemMB! < 2000, `${both.peakMemMB} MB`);
    } else for (const d of [both, fails, killed]) assert.deepEqual([d.cpuSec, d.peakMemMB], [null, null]);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('runcost: an interrupt to the runner stops the gate itself, not only its `time`', { skip: process.platform === 'win32' }, async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'runcost-int-'));
  const log = path.join(dir, 'long.log');
  const alive = (pid: number) => { try { process.kill(pid, 0); return true; } catch { return false; } };
  const until = async (ok: () => boolean, what: string) => { for (let i = 0; i < 400; i++) { if (ok()) return; await new Promise((r) => setTimeout(r, 25)); } assert.fail(what); };
  let gate = 0;
  // a runner of one long job: the job prints its pid, then waits
  const job = { key: 'long', argv: [process.execPath, '-e', 'console.log(process.pid); setTimeout(() => {}, 60000)'], cwd: dir, log, slots: 1, alone: false, est: 1, after: [] };
  const lib = pathToFileURL(path.join(root, 'scripts', 'lib', 'gaterun.ts')).href;
  const runner = spawn(process.execPath, ['--import', 'tsx', '--input-type=module', '-e', `const { schedule } = await import(${JSON.stringify(lib)}); await schedule([${JSON.stringify(job)}], 1, { skip: () => false });`], { cwd: root, stdio: 'ignore' });
  try {
    const ended = new Promise<number | null>((resolve) => runner.on('exit', (code) => resolve(code)));
    await until(() => fs.existsSync(log) && /^\d+\n/.test(fs.readFileSync(log, 'utf8')), 'the job never started');
    gate = Number(fs.readFileSync(log, 'utf8'));
    assert.ok(alive(gate));
    runner.kill('SIGINT');
    assert.equal(await ended, 130);
    await until(() => !alive(gate), 'the gate outlived its runner');
  } finally {
    runner.kill('SIGKILL');
    if (gate && alive(gate)) process.kill(gate, 'SIGKILL');
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('runcost: the system readings are parsed, and an unknown answer is null', () => {
  assert.deepEqual(parseTime('       44.30 real       530.21 user        48.79 sys\n           761446400  maximum resident set size\n'), { cpuSec: 579, peakMemMB: 726 });
  assert.deepEqual(parseTime(''), { cpuSec: null, peakMemMB: null });
  assert.equal(parseEnergyMode(' lowpowermode         0\n powermode            2\n'), 'high');
  assert.equal(parseEnergyMode(' powermode            0\n'), 'automatic');
  assert.equal(parseEnergyMode('Currently in use:\n sleep 1\n'), null);
  assert.equal(parsePressure('com.apple.system.thermalpressurelevel 0\n'), 0);
  assert.equal(parsePressure(''), null);
});

test('runcost: the tree without docs/ ignores a record, and moves with code and with docs/OWNER_PATHS', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'runcost-git-'));
  try {
    const git = (...a: string[]) => { const r = spawnSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@localhost', '-c', 'commit.gpgsign=false', ...a], { cwd: dir, encoding: 'utf8' }); assert.equal(r.status, 0, r.stderr); };
    const commit = (file: string, text: string) => { fs.mkdirSync(path.dirname(path.join(dir, file)), { recursive: true }); fs.writeFileSync(path.join(dir, file), text); git('add', file); git('commit', '-qm', file); return treeHashes(dir); };
    git('init', '-q');
    commit('src/a.ts', '1'); commit('docs/OWNER_PATHS', 'x');
    const first = commit('docs/log é.md', '1'), record = commit('docs/log é.md', '2'), owner = commit('docs/OWNER_PATHS', 'y'), code = commit('src/a.ts', '2');
    assert.match(first.treeNoDocs!, /^[0-9a-f]{40}$/);
    assert.notEqual(record.tree, first.tree);
    assert.equal(record.treeNoDocs, first.treeNoDocs);
    assert.notEqual(owner.treeNoDocs, record.treeNoDocs);
    assert.notEqual(code.treeNoDocs, owner.treeNoDocs);
    assert.equal(spawnSync('git', ['status', '--porcelain'], { cwd: dir, encoding: 'utf8' }).stdout, '', 'the checkout and its index are untouched');
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
  const v = installed(root, path.join(root, 'no-venv', 'bin', 'python'));
  assert.equal(v.node, process.version);
  assert.match(v.packages.three ?? '', /^\d+\./);
  assert.equal(v.playwright.python, null);
});

test('runcost: a record holds no absolute path (D63)', () => {
  const at = '/Users/someone/code/game';
  assert.equal(recordPath(`${at}/.venv/bin/python`, at), '.venv/bin/python');
  assert.equal(recordPath('/Users/someone/code/other/.venv/bin/python', at), '../other/.venv/bin/python');
  assert.equal(recordPath('/private/tmp/x-Users-someone/bin/python3', at), '(outside)/python3');
  assert.equal(recordPath(at, at), '.');
  assert.equal(recordPath('/Users/someone', at), '(outside)', 'a home folder is the account name');
  assert.equal(recordText(`error:/Users/someone/x/a.ts and file://${at}/b.ts, home /Users/someone.`, at), 'error:(outside)/a.ts and b.ts, home (outside).');
  const text = recordText(`${at}/build/index.html 12 KB; no Python at /Users/someone/venv/bin/python (README); see ${at}: https://x.test/usr/bin 2/3 a/tmp/b`, at);
  assert.equal(text, 'build/index.html 12 KB; no Python at (outside)/python (README); see .: https://x.test/usr/bin 2/3 a/tmp/b');
});

const line = (o: Partial<RunLine> & { cpu?: number | null; status?: string }): RunLine => ({
  at: '2026-12-30T00:00:00Z', checkout: 'x', commit: 'c1', dirty: false, tree: 't1', treeNoDocs: 'd1', profile: 'base', jobs: 12, ok: true, wallSec: 60,
  gates: { test: { status: o.status ?? 'pass', wallSec: 40, cpuSec: o.cpu === undefined ? 500 : o.cpu } }, ...o,
});

test('runcost: the note compares the test gate with the median of the last recorded passes, and needs three', () => {
  const log = [500, 520, 480].map((cpu) => line({ cpu }));
  assert.equal(cpuNote(600, log), null, '20 % is not past 20 %');
  assert.match(cpuNote(610, log)!, /610 CPU-seconds, 22 % over the median 500 of the last 3/);
  assert.equal(cpuNote(900, log.slice(1)), null, 'too few runs');
  assert.equal(cpuNote(900, [...log.slice(1), line({ cpu: 500, status: 'fail' }), line({ cpu: null })]), null, 'a failed or unmeasured run is no baseline');
  assert.equal(cpuNote(null, log), null);
  assert.match(cpuNote(610, [...Array.from({ length: 10 }, () => line({ cpu: 5000 })), ...Array.from({ length: 10 }, () => line({ cpu: 500 }))])!, /median 500 of the last 10/);
});

test('loadstats: repeats count once, under the closest match; a dirty run is no repeat', () => {
  const log = [
    line({}), line({}), line({ dirty: true }), line({ profile: 'render' }),
    line({ commit: 'c2' }), line({ commit: 'c3', tree: 't3' }), line({ commit: 'c4', tree: 't4', treeNoDocs: 'd4' }),
  ];
  const r = repeats(log);
  assert.deepEqual([r.runs, r.clean], [7, 6]);
  assert.deepEqual(r.sameCommit, { runs: 1, wallSec: 60, cpuSec: 500 });
  assert.equal(r.sameTree.runs, 1);
  assert.equal(r.sameButDocs.runs, 1);
  assert.equal(parseRunLog(`${JSON.stringify(line({}))}\n{"at":"cut`).length, 1);
});

test('loadstats: a heavy command is one that runs, never one that is named (docs/LOAD_AUDIT.md "How to measure again")', () => {
  const runs: [string, string[]][] = [
    ['npx tsx scripts/gates.ts --profile base 2>&1 | tail -20', ['gates']],
    ['cd ../x && nice -n 10 npx tsx scripts/gates.ts --profile render', ['gates']],
    ['for p in base nav; do npx tsx scripts/gates.ts --profile $p; done', ['gates']],
    ['FOO=1 npm test > out.log', ['suite']],
    ['npm run check && npm run build', ['suite']],
    ['npx tsx --test --test-concurrency=4 tests/*.test.ts', ['suite']],
    ['npm test; npx tsx scripts/gates.ts --profile base', ['suite', 'gates']],
    ['npx tsx scripts/gates.ts --profile base --list', []],
    ['npx tsx --test tests/gates.test.ts', []],
    ['grep -n "npm test" docs/x.md; git log -- scripts/gates.ts', []],
    ["git commit -m 'run npm test; npm run check'", []],
    ['echo npm test', []],
    ['cat > notes.md <<\'EOF\'\nnpm test\nnpx tsx scripts/gates.ts --profile base\nEOF\nls', []],
    ['while pgrep -f gates.ts; do sleep 5; done # npm test', []],
    ['npm run typecheck', []],
  ];
  for (const [cmd, want] of runs) assert.deepEqual(heavyRuns(cmd), want, cmd);
});

test('loadstats: a command ends at its result, a background one at its end notice; weeks and overlap', () => {
  const T = (m: number) => new Date(Date.UTC(2026, 11, 30, 0, m)).toISOString();
  const use = (id: string, m: number, command: string) => ({ type: 'assistant', timestamp: T(m), message: { content: [{ type: 'tool_use', id, name: 'Bash', input: { command } }] } });
  const result = (id: string, m: number, content: string) => ({ type: 'user', timestamp: T(m), message: { content: [{ type: 'tool_result', tool_use_id: id, content }] } });
  const scan = heavyScan('task-reviewer');
  for (const r of [
    use('a', 0, 'npx tsx scripts/gates.ts --profile base'), result('a', 60, 'GATES PASS'),
    use('b', 30, 'npm test'), result('b', 30, 'Command running in background with ID: b1.'),
    { type: 'queue-operation', operation: 'enqueue', timestamp: T(90), content: '<task-notification>\n<tool-use-id>b</tool-use-id>\n<status>completed</status>\n</task-notification>' },
    use('c', 100, 'npm test'),
  ]) scan.add(r);
  const [w, ...rest] = heavyByWeek(scan.runs());
  assert.equal(rest.length, 0);
  assert.equal(weekOf(T(0)), '2026-12-28');
  assert.deepEqual(w, { week: '2026-12-28', gateRuns: 1, gateHours: 1, suiteRuns: 2, suiteHours: 1, reviewerGateRuns: 1, reviewerGateHours: 1, noEnd: 1, busyHours: 1.5, overlapHours: 0.5 });
});
