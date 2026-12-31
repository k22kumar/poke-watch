// A gate run that is stopped leaves nothing behind, and a gate that hangs ends (task QM4, docs/tasks/QM4.md;
// scripts/lib/proctree.mjs, scripts/lib/gaterun.ts). No gate runs here: the jobs are tiny node processes.
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { STOP_SIGNALS, schedule, type Job } from '../scripts/lib/gaterun';
import { parsePs, readPs, stopTree, under } from '../scripts/lib/proctree.mjs';

const root = path.resolve(import.meta.dirname, '..');
const alive = (pid: number) => { try { process.kill(pid, 0); return true; } catch { return false; } };
const until = async (ok: () => boolean, what: string) => { for (let i = 0; i < 800; i++) { if (ok()) return; await new Promise((r) => setTimeout(r, 25)); } assert.fail(what); };
const pidsIn = (log: string) => (fs.existsSync(log) ? (fs.readFileSync(log, 'utf8').match(/^pid \d+$/gm) ?? []).map((l) => Number(l.slice(4))) : []);

// A gate as bad as the browser tools: it ignores the signal, and its child is in a process group of its own (as Chromium is)
// and ignores it too. Each prints its pid.
const deaf = `for (const s of ['SIGTERM', 'SIGINT', 'SIGHUP']) process.on(s, () => {}); console.log('pid ' + process.pid); setTimeout(() => {}, 60000);`;
const stubborn = `require('child_process').spawn(process.execPath, ['-e', ${JSON.stringify(deaf)}], { detached: true, stdio: 'inherit' }); ${deaf}`;

test('gatestop: the process list is read, and a tree holds the roots and all under them', () => {
  const procs = parsePs('    1     0 Ss   Thu Dec 31 00:00:00 2026\n   10     1 S+   Thu Dec 31 00:00:01 2026 node x\n   11    10 R    Thu Dec 31 00:00:02 2026\n   12    11 Z    Thu Dec 31 00:00:03 2026\n   20     1 S    Thu Dec 31 00:00:04 2026\n');
  assert.deepEqual(procs.map((p) => p.pid), [1, 10, 11, 20], 'a zombie is left out');
  assert.equal(procs[1].start, 'Thu Dec 31 00:00:01 2026');
  const marked = parsePs('   30     1 S    Thu Dec 31 00:00:05 2026 node a.mjs HOME=/x GATES_JOB=7-1:test; A=b\n   31     1 S    Thu Dec 31 00:00:05 2026 node GATES_JOB=77-1:test;\n', '7-1:');
  assert.deepEqual(marked.map((p) => p.marked), [true, false]);
  assert.deepEqual(under([10], procs).map((p) => p.pid), [10, 11]);
  assert.deepEqual(under([99], procs), []);
});

// each test mostly waits, so they run side by side
describe('gatestop', { concurrency: true }, () => {
for (const sig of ['SIGTERM', 'SIGHUP', 'SIGINT'] as const) test(`gatestop: ${sig} to the runner ends every gate and what it started, also what ignores the signal`, { skip: process.platform === 'win32' }, async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'gatestop-'));
  const job = (key: string, prog: string): Job => ({ key, argv: [process.execPath, '-e', prog], cwd: dir, log: path.join(dir, `${key}.log`), slots: 1, alone: false, est: 1, after: [] });
  // `later` waits for a slot: it must not start when the stopped gates free theirs
  const jobs = [job('deaf', stubborn), job('plain', `console.log('pid ' + process.pid); setTimeout(() => {}, 60000)`), { ...job('later', `console.log('pid ' + process.pid)`), est: 0 }];
  const lib = pathToFileURL(path.join(root, 'scripts', 'lib', 'gaterun.ts')).href;
  const runner = spawn(process.execPath, ['--import', 'tsx', '--input-type=module', '-e',
    `const { schedule } = await import(${JSON.stringify(lib)}); await schedule(${JSON.stringify(jobs)}, 2, { skip: () => false, end: (j) => console.log('end ' + j.key), stop: (s, all) => console.log('stop ' + s + ' ' + all) });`], { cwd: root, stdio: ['ignore', 'pipe', 'ignore'] });
  let said = '', pids: number[] = [];
  runner.stdout.on('data', (d) => { said += String(d); });
  try {
    const ended = new Promise<number | null>((resolve) => runner.on('close', (code) => resolve(code)));
    await until(() => { pids = [...pidsIn(jobs[0].log), ...pidsIn(jobs[1].log)]; return pids.length === 3; }, 'the gates never started');
    runner.kill(sig);
    assert.equal(await ended, STOP_SIGNALS[sig]);
    assert.deepEqual(pids.filter(alive), [], 'none is left when the runner has exited');
    assert.equal(said, `stop ${sig} true\n`, 'a stopped gate is no result');
    assert.equal(fs.existsSync(jobs[2].log), false, 'no gate starts while the run is stopped');
  } finally {
    runner.kill('SIGKILL');
    for (const p of pids) if (alive(p)) process.kill(p, 'SIGKILL');
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('gatestop: a process whose parent ended first is found by its mark (a stopped background command signals them all at once)', { skip: process.platform === 'win32' }, async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'gatestop-stray-'));
  const log = path.join(dir, 'gate.log');
  // the gate starts a deaf child in a process group of its own, and exits at once at a signal. (A gate that a signal ends is
  // swept there and then: the SIGTERM test on the process group below)
  const prog = `require('child_process').spawn(process.execPath, ['-e', ${JSON.stringify(deaf)}], { detached: true, stdio: 'inherit' }); process.on('SIGTERM', () => process.exit(1)); setTimeout(() => {}, 60000);`;
  const wait: Job = { key: 'wait', argv: [process.execPath, '-e', 'setTimeout(() => {}, 60000)'], cwd: dir, log: path.join(dir, 'wait.log'), slots: 1, alone: false, est: 1, after: [] };
  const jobs = [{ ...wait, key: 'gate', argv: [process.execPath, '-e', prog], log }, wait];
  const lib = pathToFileURL(path.join(root, 'scripts', 'lib', 'gaterun.ts')).href;
  const runner = spawn(process.execPath, ['--import', 'tsx', '--input-type=module', '-e', `const { schedule } = await import(${JSON.stringify(lib)}); await schedule(${JSON.stringify(jobs)}, 2, { skip: () => false, end: (j) => console.log('end ' + j.key) });`], { cwd: root, stdio: ['ignore', 'pipe', 'ignore'] });
  let said = '', child = 0;
  runner.stdout.on('data', (d) => { said += String(d); });
  try {
    const ended = new Promise<number | null>((resolve) => runner.on('close', (code) => resolve(code)));
    await until(() => { child = pidsIn(log)[0] ?? 0; return child > 0; }, 'the gate never started');
    process.kill(Number(spawnSync('ps', ['-o', 'ppid=', '-p', String(child)], { encoding: 'utf8' }).stdout), 'SIGTERM');
    await until(() => said === 'end gate\n', 'the gate did not end');
    assert.ok(alive(child), 'the child has lost its parent and goes on');
    runner.kill('SIGTERM');
    assert.equal(await ended, STOP_SIGNALS.SIGTERM);
    assert.equal(alive(child), false);
  } finally {
    runner.kill('SIGKILL');
    if (child && alive(child)) process.kill(child, 'SIGKILL');
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

// The way a session and a terminal do it: `npx tsx`, and a signal to the whole process group. tsx kills the runner when it is
// slow to confirm the signal, so the stop must not need the runner. SIGKILL makes that case certain. `again`: a second signal while the stop runs.
for (const [sig, again] of [['SIGINT', false], ['SIGTERM', false], ['SIGINT', true], ['SIGKILL', false]] as const) test(`gatestop: ${sig} to the process group of npx tsx${again ? ', twice,' : ''} leaves nothing`, { skip: process.platform === 'win32' }, async () => {
  const lib = pathToFileURL(path.join(root, 'scripts', 'lib', 'gaterun.ts')).href;
  const once = async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'gatestop-npx-')), log = path.join(dir, 'gate.log'), file = path.join(dir, 'run.mts');
    const job: Job = { key: 'gate', argv: [process.execPath, '-e', stubborn], cwd: dir, log, slots: 1, alone: false, est: 1, after: [] };
    fs.writeFileSync(file, `import { schedule } from ${JSON.stringify(lib)};\nawait schedule([${JSON.stringify(job)}], 1, { skip: () => false });\n`);
    const npx = spawn('npx', ['tsx', file], { cwd: root, stdio: 'ignore', detached: true });
    const group = (s: NodeJS.Signals) => { try { process.kill(-npx.pid!, s); } catch { /* the group has ended */ } };
    let pids: number[] = [];
    try {
      await until(() => { pids = pidsIn(log); return pids.length === 2; }, 'the gate never started');
      group(sig);
      if (again) { await new Promise((r) => setTimeout(r, 700)); group(sig); }
      await until(() => !pids.some(alive), 'a process of the gate is left');
    } finally {
      group('SIGKILL');
      for (const p of pids) if (alive(p)) process.kill(p, 'SIGKILL');
      fs.rmSync(dir, { recursive: true, force: true });
    }
  };
  await Promise.all([once(), once(), once()]);
});

test('gatestop: a process list that cannot be read is not an empty one', { skip: process.platform === 'win32' }, async () => {
  const start = async () => {
    const c = spawn(process.execPath, ['-e', deaf], { stdio: ['ignore', 'pipe', 'ignore'] });
    await new Promise((r) => c.stdout.once('data', r));
    return c;
  };
  const [a, b] = await Promise.all([start(), start()]);
  try {
    let n = 0;
    // every reading but the first and each fifth fails: the process is still known, and killed
    assert.equal(await stopTree([a.pid!], { grace: 300, read: (m) => (n++ % 5 ? null : readPs(m)) }), true);
    assert.equal(alive(a.pid!), false);
    // no reading at all: the root is killed all the same, and the answer is not "none left"
    assert.equal(await stopTree([b.pid!], { grace: 100, read: () => null }), false);
    await until(() => !alive(b.pid!), 'the root is left');
  } finally { a.kill('SIGKILL'); b.kill('SIGKILL'); }
});

test('gatestop: a gate over its time limit is stopped with what it started; the next one runs', { skip: process.platform === 'win32' }, async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'gatestop-limit-'));
  const job = (key: string, prog: string, limitSec: number): Job => ({ key, argv: [process.execPath, '-e', prog], cwd: dir, log: path.join(dir, `${key}.log`), slots: 1, alone: false, est: 1, after: [], limitSec });
  let pids: number[] = [];
  try {
    // the gate ignores the signal only once it runs, and prints its pids then. On a busy machine (GitHub's) that can take longer
    // than the limit: such a try is checked too, and the next one has a longer limit
    for (const limitSec of [1, 5, 20]) {
      const jobs = [job('hangs', stubborn, limitSec), job('next', `console.log('fine')`, 60)];
      await schedule(jobs, 1, { skip: () => false });
      pids = pidsIn(jobs[0].log);
      assert.equal(jobs[0].done!.overLimit, true);
      assert.notEqual(jobs[0].done!.exit, 0);
      assert.deepEqual(pids.filter(alive), []);
      assert.deepEqual([jobs[1].done!.exit, jobs[1].done!.overLimit, fs.readFileSync(jobs[1].log, 'utf8')], [0, undefined, 'fine\n']);
      assert.deepEqual(fs.readdirSync(dir).sort(), ['hangs.log', 'next.log'], 'no reading left behind');
      if (pids.length === 2) break;
    }
    assert.equal(pids.length, 2, 'the gate and its child both ran');
  } finally {
    for (const p of pids) if (alive(p)) process.kill(p, 'SIGKILL');
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
});
