// QM1 (spike): system power, thermal pressure, busy cores, CPU time and memory of each load, on a quiet machine.
//   node scripts/spike/qm1-power.mjs <out dir> [state ...]
// Each state starts on a tick of the battery controller's counters (they move once a minute) and is read to the first
// tick after its end. A two-minute pause follows each load. The run stops at any thermal pressure above nominal.
import { spawn, execFileSync, execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const out = path.resolve(process.argv[2]), want = process.argv.slice(3);
fs.mkdirSync(out, { recursive: true });
const suite = (n) => `npx tsx --test --test-concurrency=${n} $(ls tests/*.test.ts | grep -v runcost)`; // QM2 added runcost.test.ts after the first runs
const STATES = {
  idle: { hold: 120 },
  w15: { cmd: suite(15) }, w11: { cmd: suite(11) }, w8: { cmd: suite(8) }, w4: { cmd: suite(4) },
  ecores: { cmd: `taskpolicy -b ${suite(15)}`, max: 180 },
  navcount: { cmd: suite(15), env: { QM1_NAVLOG: path.join(out, 'nav.jsonl') } },
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms)), now = () => performance.now() / 1000;
const counters = () => {
  const s = execFileSync('ioreg', ['-rw0', '-c', 'AppleSmartBattery'], { encoding: 'utf8', maxBuffer: 1 << 26 });
  const g = (k) => Number(s.match(new RegExp(`"${k}"=(\\d+)`))[1]);
  return { a: g('AccumulatedSystemLoad'), c: g('SystemLoadAccumulatorCount') };
};
const thermal = () => Number(execFileSync('notifyutil', ['-g', 'com.apple.system.thermalpressurelevel'], { encoding: 'utf8' }).trim().split(/\s+/).pop());
const tick = async () => { const c0 = counters().c; for (;;) { await sleep(500); const k = counters(); if (k.c !== c0) return { ...k, t: now() }; } };
const rssOf = (pgid) => execSync('ps -axo pgid=,rss=', { encoding: 'utf8' }).split('\n').reduce((n, l) => { const [g, r] = l.trim().split(/\s+/).map(Number); return g === pgid ? n + r : n; }, 0) / 1048576;

let stop = null;
const mean = (a) => a.reduce((x, y) => x + y, 0) / Math.max(1, a.length);
/** wait for a minute with under 2.5 busy cores: another session's checks spoil a reading (10 minutes at most) */
async function quiet() { for (let i = 0; i < 40; i++) { let ok = true; for (let k = 0; k < 4 && ok; k++) ok = await new Promise((r) => { const p = spawn('iostat', ['-n', '0', '-w', '15', '-c', '2']); let t = ''; p.stdout.on('data', (d) => { t += d; }); p.on('close', () => r((100 - Number(t.trim().split('\n').pop().trim().split(/\s+/)[2])) * 0.16 < 2.5)); }); if (ok) return; } stop = 'the machine never got quiet'; }
async function measure(name) {
  await quiet(); if (stop) return;
  const S = STATES[name], s0 = await tick(), row = { name };
  const io = spawn('iostat', ['-n', '0', '-w', '1']); const busy = [];
  io.stdout.on('data', (d) => { for (const l of String(d).split('\n')) { const v = l.trim().split(/\s+/).map(Number); if (v.length >= 6 && v.every(Number.isFinite)) busy.push(100 - v[2]); } });
  let end = false, peak = 0, worst = 0, log = '', kid = null;
  if (S.cmd) {
    kid = spawn('/usr/bin/time', ['-l', 'sh', '-c', S.cmd], { detached: true, env: { ...process.env, ...S.env } });
    kid.stdout.on('data', (d) => { log += d; }); kid.stderr.on('data', (d) => { log += d; });
    kid.on('close', () => { end = true; row.wall = now() - s0.t; });
  }
  while (!end) {
    await sleep(1000);
    worst = Math.max(worst, thermal());
    if (kid) peak = Math.max(peak, rssOf(kid.pid));
    const over = now() - s0.t > (S.hold ?? S.max ?? 300);
    if (worst > 0) stop = `thermal pressure ${worst} in ${name}`;
    if (over || stop) { if (kid && !end) { row.stoppedAt = now() - s0.t; process.kill(-kid.pid, 'SIGTERM'); while (!end) await sleep(100); } end = true; }
  }
  row.wall ??= now() - s0.t;
  row.busyCores = busy.slice(1).map((b) => +(b * 0.16).toFixed(1));
  io.kill();
  const s1 = await tick();
  worst = Math.max(worst, thermal());
  row.window = s1.t - s0.t; row.meanW = (s1.a - s0.a) / (s1.c - s0.c) / 1000; row.samples = s1.c - s0.c;
  row.thermalWorst = worst; row.peakGB = peak;
  const m = log.match(/([\d.]+) real\s+([\d.]+) user\s+([\d.]+) sys/);
  if (m) row.cpuS = Number(m[2]) + Number(m[3]);
  for (const k of ['tests', 'pass', 'fail', 'todo']) { const q = log.match(new RegExp(`^\\S+ ${k} (\\d+)`, 'm')); if (q) row[k] = Number(q[1]); }
  row.otherCoreS = +(mean(row.busyCores) * row.wall - (row.cpuS ?? 0)).toFixed(0);
  row.disturbed = kid ? !!row.cpuS && row.otherCoreS > 0.15 * row.cpuS : mean(row.busyCores) > 2.5;
  row.finished = (log.match(/^✔|^✖/gm) ?? []).length;
  fs.writeFileSync(path.join(out, `${name}.log`), log);
  fs.appendFileSync(path.join(out, 'rows.jsonl'), JSON.stringify(row) + '\n');
  if (kid && name !== 'navcount') { const p = await tick(), q = await tick(); fs.appendFileSync(path.join(out, 'rows.jsonl'), JSON.stringify({ name: `after ${name}`, meanW: (q.a - p.a) / (q.c - p.c) / 1000 }) + '\n'); }
}
for (const n of want) { if (stop) break; await measure(n); }
console.log(stop ?? 'done');
