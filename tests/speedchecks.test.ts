// The speed checks beside other programs (task QM7, D76; scripts/lib/machineload.mjs, scripts/lib/gaterun.ts): what counts as
// another program's work, what makes a reading disturbed, and the runner's repeats. No speed check is run here: the gates are
// small stand-ins.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { GATES } from '../scripts/lib/gateprofiles';
import { checkSummary, isDisturbed, repeats, schedule, summarize, whenQuiet, type GateResult, type Job } from '../scripts/lib/gaterun';
import { DISTURBED_EXIT, LIMITS, REPEAT, disturbance, gpuBetween, otherCores, parseGpuClients, quietest, readings, startWatch, treeOf, type Lap } from '../scripts/lib/machineload.mjs';
import { reuseOf } from '../scripts/lib/prereview';

const lap = (cores: number | null, gpu: number | null = null, sec = 1): Lap => ({ sec, cores, gpu });

test('speed checks: another program\'s graphics time is told from the check\'s own, by process', () => {
  const text = (a: number, b: number) => `+-o AGXDeviceUserClient  <class AGXDeviceUserClient, id 0x10a, !registered>
    {
      "AppUsage" = ({"API"="Metal","lastSubmittedTime"=5,"accumulatedGPUTime"=${a}},{"API"="Metal","lastSubmittedTime"=0,"accumulatedGPUTime"=7})
      "IOUserClientCreator" = "pid 30, a program"
    }

+-o AGXDeviceUserClient  <class AGXDeviceUserClient, id 0x10b, !registered>
    {
      "AppUsage" = ({"API"="Metal","lastSubmittedTime"=5,"accumulatedGPUTime"=${b}})
      "IOUserClientCreator" = "pid 99, another"
    }
`;
  const before = parseGpuClients(text(100, 1000)), after = parseGpuClients(text(150, 1300));
  assert.deepEqual(before.get('0x10a'), { pid: 30, ns: 107 }, 'the parts of one client add up; no name is kept');
  const own = treeOf(10, ' 10 1\n 20 10\n 30 20\n 99 1\n');
  assert.deepEqual([...own].sort((a, b) => a - b), [10, 20, 30]);
  assert.deepEqual(gpuBetween(before, after, own), { own: 50, other: 300 });
  after.set('0x10c', { pid: 99, ns: 40 }); before.set('0x10d', { pid: 99, ns: 5000 });
  assert.deepEqual(gpuBetween(before, after, own), { own: 50, other: 340 }, 'a new client counts whole, an ended one not at all');
});

test('speed checks: a reading over its limit is disturbed, one that could not be read is not', () => {
  assert.equal(disturbance([lap(1.5, 0.02), lap(3, 0.12)], { cores: 4, gpu: 0.1 }), null, 'the graphics share is the mean');
  assert.match(disturbance([lap(1), lap(4.1)], { cores: 4 })!, /4\.1 processor cores busy \(limit 4\)/, 'the cores are the busiest lap');
  assert.match(disturbance([lap(null, 0.2)], { gpu: 0.1 })!, /graphics chip 20 % of the time \(limit 10 %\)/);
  assert.equal(disturbance([lap(null, null)], { cores: 4, gpu: 0.1 }), null);
  assert.equal(disturbance([lap(9, 0.9)], {}), null, 'only what the check has a limit for');
  assert.deepEqual(readings([lap(null, 0, 1), lap(null, 0.5, 3)]), { cores: null, gpu: 0.375, gpuPeak: 0.5 }, 'weighted by time');
  // a short load moves a p95 (its slowest 5 % of frames) while the mean stays low
  const burst = [0, 0, 0.3, 0.3, 0, 0, 0, 0].map((g) => lap(null, g)), both = LIMITS['gpu-release'];
  assert.ok(readings(burst).gpu! < both.gpu!);
  assert.match(disturbance(burst, both)!, /graphics chip 30 % of one second \(limit 20 %\)/);
  assert.equal(disturbance([...Array(8).fill(lap(null, 0.05)), lap(null, 0.5, 0.1)], both), null, 'the rest of a second is no busiest second');
  // one second of light work can put the number over the budget: a fail needs a chip that was quiet all the time
  const light = [0, 0.09, 0, 0, 0, 0, 0, 0].map((g) => lap(null, g)), idle = [0, 0.02, 0, 0.01, 0, 0, 0, 0].map((g) => lap(null, g));
  assert.equal(disturbance(light, both), null, 'within the budget: a verdict');
  assert.match(disturbance(light, both, [], true)!, /graphics chip 9\.0 % of one second \(limit 3 % for a number over the budget\)/);
  assert.equal(disturbance(idle, both, [], true), null, 'a slow build on a quiet chip fails');
  assert.ok(both.gpuPeakOver! < both.gpuPeak!, 'the stricter limit never lets more through');
  // the machine itself slowed down
  assert.match(disturbance([lap(0)], { cores: 4 }, [{ energyMode: 'automatic', thermalPressure: 0 }, { energyMode: 'automatic', thermalPressure: 2 }])!, /thermal pressure 2/);
  assert.match(disturbance([lap(0)], { cores: 4 }, [{ energyMode: 'low', thermalPressure: 0 }])!, /low power mode/);
  assert.equal(disturbance([lap(0)], { cores: 4 }, [{ energyMode: 'high', thermalPressure: 0 }, { energyMode: null, thermalPressure: null }]), null);
});

test('speed checks: of the passes that time the same work, one quiet one is enough', () => {
  const laps = [lap(15), lap(14), lap(1), lap(2), lap(15), lap(15)];
  assert.deepEqual(quietest(laps, 3).map((l) => l.cores), [1, 2]);
  assert.equal(disturbance(quietest(laps, 3), { cores: 4 }), null);
  assert.ok(disturbance(quietest(laps, 1), { cores: 4 }), 'without repeats every pass counts');
  assert.ok(disturbance(quietest([...laps, lap(9), lap(8), lap(9)], 3), { cores: 4 }), 'each run needs its own quiet pass');
});

test('speed checks: the check\'s own work is never another program\'s, so a slow build still fails', () => {
  const from = { at: 0, busy: 500, own: 100 };
  // a second in which the check keeps three cores busy, and others half a core
  assert.equal(otherCores(from, { at: 1000, busy: 4000, own: 3100 }), 0.5);
  assert.equal(otherCores(from, { at: 1000, busy: 1400, own: 1200 }), 0, 'the two clocks differ a little: never below nothing');
  // the live reading has both parts (a machine without the graphics reading says null)
  const l = startWatch({ cores: true, gpu: true }).lap();
  assert.ok(l.cores !== null && Number.isFinite(l.cores) && (l.gpu === null || Number.isFinite(l.gpu)));
});

test('speed checks: the gates that judge a time are marked and have a limit; the benchmark is not one', () => {
  const marked = Object.values(GATES).filter((g) => g.speed);
  assert.deepEqual(marked.map((g) => g.id).sort(), ['gpu-release', 'perf-sim-mesh-50', 'shapechange']);
  assert.deepEqual(marked.map((g) => g.speed).sort(), Object.keys(LIMITS).sort());
  for (const g of marked) { const l = LIMITS[g.speed!]; assert.ok((l.gpu ?? l.cores ?? 0) > 0, `${g.id}: a limit`); assert.ok(!g.benchmark); }
  assert.equal(isDisturbed(GATES.test, DISTURBED_EXIT), false, 'the code of a disturbed check means nothing from another gate');
  assert.equal(isDisturbed(GATES.shapechange, 1), false);
});

const head = { profile: 'world', commit: 'abc123abc123', dirty: false, base: null, startedAt: '2026-12-31T00:00:00.000Z', wallSec: 1, jobs: 4 };
const row = (id: string, status: GateResult['status'], exit: number | null): GateResult => ({ id, status, what: id, cmd: id, script: null, exit, wallSec: 1, note: `${status} note`, log: `${id}.log` });

test('speed checks: a disturbed gate is not a pass and not a fail; the run is not ok and is never reused', () => {
  const s = summarize(head, [row('test', 'pass', 0), { ...row('shapechange', 'disturbed', DISTURBED_EXIT), earlier: [{ note: 'n', wallSec: 1, log: 'l' }] }]);
  assert.deepEqual(checkSummary(JSON.parse(JSON.stringify(s))), []);
  assert.deepEqual([s.counts.pass, s.counts.fail, s.counts.disturbed, s.ok, s.complete], [1, 0, 1, false, false]);
  const r = reuseOf(s, 'abc123abc123', []);
  assert.equal(r.reusable, false);
  assert.match(r.why, /^disturbed: shapechange/);
  assert.doesNotMatch(r.why, /failed/);
  assert.equal('disturbed' in summarize(head, [row('test', 'pass', 0)]).counts, false, 'a run without one keeps its form');
  assert.ok(checkSummary(summarize(head, [row('test', 'disturbed', DISTURBED_EXIT)])).length, 'only a speed check can be disturbed');
  assert.ok(checkSummary(summarize(head, [row('shapechange', 'fail', DISTURBED_EXIT)])).length, 'and it is not called a fail');
  assert.ok(checkSummary({ ...s, ok: true }).length);
});

const at = (key: string, log = ''): Job => ({ key, argv: [], cwd: '', log, slots: 1, alone: false, est: 1, after: [] });

test('speed checks: the wait ends after some quiet readings in a row, or when its time is over', async () => {
  let clock = 0;
  const run = (loads: (string | null)[], waitSec: number, keys = ['shapechange']) => {
    let n = 0; const said: string[] = [];
    clock = 0;
    const pick = whenQuiet({ disturbed: () => true, waitSec, now: () => clock, say: (j, w) => { said.push(`${j.key} ${w}`); },
      busy: async (jobs) => { clock += REPEAT.sec * 1000; const w = loads[Math.min(n++, loads.length - 1)]; return new Map(jobs.map((j) => [j.key, j.key === 'gpu-release' ? 'a game' : w])); } });
    return pick(keys.map((k) => at(k))).then((j) => ({ key: j?.key ?? null, n, said }));
  };
  assert.deepEqual(await run(['busy', null, 'busy', null], 600), { key: 'shapechange', n: 3 + REPEAT.readings, said: ['shapechange busy'] }, 'a busy reading starts the count again, and is said once');
  assert.deepEqual(await run(['busy'], 60), { key: null, n: 60 / REPEAT.sec, said: ['shapechange busy'] });
  assert.equal((await run([null], 0)).n, 0, 'no waiting time: no repeat');
  assert.equal((await run([null], 600, ['gpu-release', 'shapechange'])).key, 'shapechange', 'a load on the graphics chip does not hold a check that needs the processor');
});

/** Runs one stand-in speed check whose tries exit with `codes`, one after the other, beside a gate that must end first. */
async function standIn(codes: number[], waitSec: number) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'gates-speed-'));
  try {
    const count = path.join(dir, 'n'), results = new Map<string, GateResult>(), order: string[] = [];
    fs.writeFileSync(count, '0');
    const prog = `const fs=require('fs');const n=+fs.readFileSync(${JSON.stringify(count)});fs.writeFileSync(${JSON.stringify(count)},String(n+1));console.log('try',n+1);process.exit(${JSON.stringify(codes)}[n])`;
    const job = (key: string, argv: string[]): Job => ({ ...at(key, path.join(dir, `${key}.log`)), argv, cwd: dir });
    let clock = 0;
    const repeat = repeats(results, { waitSec, now: () => clock, busy: async () => { clock += REPEAT.sec * 1000; return new Map(); } });
    await schedule([job('shapechange', [process.execPath, '-e', prog]), job('other', [process.execPath, '-e', 'setTimeout(()=>{},400)'])], 4, {
      skip: () => false, start: (j) => { order.push(j.key); }, again: repeat.again,
      end: (j) => {
        const exit = j.done!.exit, status = isDisturbed({ speed: j.key === 'shapechange' ? 'shapechange' : undefined }, exit) ? 'disturbed' : exit === 0 ? 'pass' : 'fail';
        results.set(j.key, { ...row(j.key, status, exit), log: path.basename(j.log), note: fs.readFileSync(j.log, 'utf8').trim(), ...(repeat.earlier(j.key) ? { earlier: repeat.earlier(j.key) } : {}) });
      },
    });
    const s = summarize(head, [...results.values()].sort((a, b) => (a.id < b.id ? -1 : 1)));
    assert.deepEqual(checkSummary(s), []);
    return { r: results.get('shapechange')!, ok: s.ok, order };
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
}

test('speed checks: the runner repeats a disturbed check until it gets a verdict, and keeps every try', { skip: process.platform === 'win32' }, async () => {
  const D = DISTURBED_EXIT;
  const [pass, fail, over] = await Promise.all([standIn([D, D, 0], 600), standIn([D, 1], 600), standIn([D, D, D, D, D], 2 * REPEAT.readings * REPEAT.sec)]);
  assert.deepEqual([pass.r.status, pass.ok, pass.r.note, pass.r.log], ['pass', true, 'try 3', 'shapechange.try3.log']);
  assert.deepEqual(pass.r.earlier!.map((a) => [a.note, a.log]), [['try 1', 'shapechange.log'], ['try 2', 'shapechange.try2.log']]);
  assert.deepEqual(pass.order.slice(2), ['shapechange', 'shapechange'], 'the repeats come after every other gate');
  assert.deepEqual([fail.r.status, fail.ok, fail.r.earlier!.length], ['fail', false, 1], 'a verdict over the budget is a fail, and is not repeated');
  assert.deepEqual([over.r.status, over.ok, over.r.earlier!.length], ['disturbed', false, 2], 'the waiting time over: no verdict');
});
