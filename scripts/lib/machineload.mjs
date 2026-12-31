// What other programs do while a speed check measures (task QM7, D76; docs/LOAD_AUDIT.md finding 15). A speed check judges a
// time, and a busy computer makes a good build look slow. So each check reads the machine while it measures. "Other" is
// everything that the check did not start itself. A check whose reading is over a limit is disturbed: it gives no verdict and
// exits with DISTURBED_EXIT, and the gate runner repeats it (scripts/lib/gaterun.ts). Only numbers leave this file, never the
// name of a program (D63 item 4). A reading that the platform cannot give is null, and null never disturbs a check.
import { spawnSync } from 'node:child_process';
import os from 'node:os';

/** The exit code of a check that gives no verdict because the machine was disturbed (sysexits: a temporary failure). */
export const DISTURBED_EXIT = 75;

/** What other programs may use while a speed check measures (docs/tasks/QM7.md "Measured"). `gpu`: the share of the time that
 *  their work holds the graphics chip, 0 to 1. `gpuPeak`: the same in the busiest second. The check judges its slowest frames, so
 *  a short load moves the number while the mean stays low. `gpuPeakOver`: the limit in place of `gpuPeak` when the number is over
 *  its budget: a fail needs a chip that was quiet in every second, because a second of light work can make one. `cores`: the processor cores that they keep busy. The key is a
 *  gate's `speed`. */
export const LIMITS = {
  'gpu-release': { gpu: 0.1, gpuPeak: 0.2, gpuPeakOver: 0.03 },
  'perf-sim': { cores: 8 },
  shapechange: { cores: 5 },
};
/** The runner's repeats of a disturbed check: the longest wait of a run for a quiet machine (minutes; `--wait`), how many quiet
 *  readings in a row a check waits for, and the length of one (s). */
export const REPEAT = { waitMin: 30, readings: 3, sec: 5 };
/** a lap shorter than this (s) is the rest of a measurement: it counts in the mean, not as a busiest second */
const WHOLE_LAP = 0.5;

const read = (cmd, ...args) => { const r = spawnSync(cmd, args, { encoding: 'utf8', timeout: 5000, maxBuffer: 64 << 20 }); return r.status === 0 ? r.stdout : ''; };

/** The graphics clients in what `ioreg -rc AGXDeviceUserClient` prints: each one's process and its graphics time so far (ns). */
export function parseGpuClients(text) {
  const out = new Map();
  for (const part of text.split(/^\+-o /m).slice(1)) {
    const id = /\bid (0x[0-9a-f]+)/.exec(part), pid = /"IOUserClientCreator" = "pid (\d+)/.exec(part);
    if (!id || !pid) continue;
    let ns = 0;
    for (const m of part.matchAll(/"accumulatedGPUTime"=(\d+)/g)) ns += Number(m[1]);
    out.set(id[1], { pid: Number(pid[1]), ns });
  }
  return out;
}

/** The processes under `root`, itself included, from rows of pid and parent pid. */
export function treeOf(root, text) {
  const kids = new Map();
  for (const l of text.split('\n')) { const m = /^\s*(\d+)\s+(\d+)/.exec(l); if (m) kids.set(Number(m[2]), [...(kids.get(Number(m[2])) ?? []), Number(m[1])]); }
  const seen = new Set(), walk = (p) => { if (seen.has(p)) return; seen.add(p); for (const k of kids.get(p) ?? []) walk(k); };
  walk(root);
  return seen;
}

/** The graphics time between two readings, split into the check's own processes and all others (ns). A client that ended
 *  takes its last part with it; a new one counts whole. */
export function gpuBetween(a, b, own) {
  const out = { own: 0, other: 0 };
  for (const [id, c] of b) out[own.has(c.pid) ? 'own' : 'other'] += Math.max(0, c.ns - (a.get(id)?.ns ?? 0));
  return out;
}

/** `pmset -g` prints the settings in use on the present power source. */
export function parseEnergyMode(text) {
  const m = /^\s*powermode\s+(\d)\s*$/m.exec(text);
  return m ? ['automatic', 'low', 'high'][Number(m[1])] ?? null : null;
}
export function parsePressure(text) {
  const m = /thermalpressurelevel\s+(\d+)/.exec(text);
  return m ? Number(m[1]) : null;
}
/** The energy mode and the thermal pressure now (0 is nominal). */
export function machineState() {
  if (process.platform !== 'darwin') return { energyMode: null, thermalPressure: null };
  return { energyMode: parseEnergyMode(read('pmset', '-g')), thermalPressure: parsePressure(read('notifyutil', '-g', 'com.apple.system.thermalpressurelevel')) };
}

/** The cores that other processes kept busy between two readings of all cores' busy time and the check's own (ms). */
export const otherCores = (a, b) => Math.max(0, (b.busy - a.busy - (b.own - a.own)) / Math.max(1, b.at - a.at));

const cpuBusyMs = () => os.cpus().reduce((n, c) => n + c.times.user + c.times.nice + c.times.sys + c.times.irq, 0);
const gpuClients = () => { if (process.platform !== 'darwin') return null; const m = parseGpuClients(read('ioreg', '-rc', 'AGXDeviceUserClient', '-d', '1', '-w0')); return m.size ? m : null; };

/** The lap that counts of each `n` in a row: the quietest. For a check that times the same work `n` times and keeps the
 *  fastest: one quiet pass is enough. */
export function quietest(laps, n) {
  const out = [];
  for (let i = 0; i < laps.length; i += n) out.push(laps.slice(i, i + n).reduce((a, b) => ((b.cores ?? 0) < (a.cores ?? 0) ? b : a)));
  return out;
}

/** What the laps say: the busiest lap's cores, the mean graphics share and the busiest lap's. Null: not read. */
export function readings(laps) {
  const c = laps.filter((l) => l.cores !== null), g = laps.filter((l) => l.gpu !== null), sec = g.reduce((n, l) => n + l.sec, 0);
  return { cores: c.length ? Math.max(...c.map((l) => l.cores)) : null, gpu: sec ? g.reduce((n, l) => n + l.gpu * l.sec, 0) / sec : null, gpuPeak: g.length ? Math.max(0, ...g.filter((l) => l.sec >= WHOLE_LAP).map((l) => l.gpu)) : null };
}

/** a share as a number of percent, with a decimal where it is small */
const percent = (x) => (100 * x).toFixed(x < 0.1 ? 1 : 0);

/** Why a reading is disturbed, or null. Low power mode and thermal pressure slow the machine itself, so they count too. `over`:
 *  the number is over its budget, and the stricter limit holds. That never helps a slow build: a disturbed check is no pass. */
export function disturbance(laps, limit, states = [], over = false) {
  const r = readings(laps), why = [], strict = over && limit.gpuPeakOver !== undefined, peak = strict ? limit.gpuPeakOver : limit.gpuPeak;
  if (limit.gpu !== undefined && r.gpu !== null && r.gpu > limit.gpu) why.push(`other programs held the graphics chip ${percent(r.gpu)} % of the time (limit ${100 * limit.gpu} %)`);
  else if (peak !== undefined && r.gpuPeak !== null && r.gpuPeak > peak) why.push(`other programs held the graphics chip ${percent(r.gpuPeak)} % of one second (limit ${100 * peak} %${strict ? ' for a number over the budget' : ''})`);
  if (limit.cores !== undefined && r.cores !== null && r.cores > limit.cores) why.push(`other programs kept ${r.cores.toFixed(1)} processor cores busy (limit ${limit.cores})`);
  if (states.some((s) => s.energyMode === 'low')) why.push('the computer was in low power mode');
  const hot = Math.max(0, ...states.map((s) => s.thermalPressure ?? 0));
  if (hot > 0) why.push(`thermal pressure ${hot} (0 is nominal)`);
  return why.length ? why.join('; ') : null;
}

/** The two lines of a speed check: `machine:` with its readings and, when it was disturbed, `disturbed:` with the reason and
 *  the number that it does not judge. `over`: that number is over its budget. Returns the reason, or null. */
export function reportMachine(check, laps, states, measured, over = false) {
  const r = readings(laps), limit = LIMITS[check], hot = Math.max(...states.map((s) => s.thermalPressure ?? -1));
  const said = [
    limit.gpu !== undefined && `graphics chip ${r.gpu === null ? 'not read' : `${percent(r.gpu)} %`} (limit ${100 * limit.gpu} %)`,
    limit.gpuPeak !== undefined && r.gpuPeak !== null && `at most ${percent(r.gpuPeak)} % in a second (limit ${100 * (over ? limit.gpuPeakOver ?? limit.gpuPeak : limit.gpuPeak)} %)`,
    limit.cores !== undefined && `${r.cores === null ? 'cores not read' : `${r.cores.toFixed(1)} cores`} (limit ${limit.cores})`,
  ].filter(Boolean).join(', ');
  console.log(`machine: other programs' use: ${said}; thermal pressure ${hot < 0 ? 'not read' : hot}`);
  const why = disturbance(laps, limit, states, over);
  if (why) console.log(`disturbed: ${why}; no verdict on ${measured}`);
  return why;
}

/** Reads the machine from one `lap` to the next. `cores`: the processor cores that other processes keep busy; this process
 *  is the check, so it fits a check that works in this process alone. `gpu`: the share of the time (0 to 1) that other
 *  programs' work held the graphics chip; the check is this process and all under it. */
export function startWatch({ cores = false, gpu = false } = {}) {
  const take = () => { const u = process.cpuUsage(); return { at: performance.now(), busy: cores ? cpuBusyMs() : 0, own: (u.user + u.system) / 1000, clients: gpu ? gpuClients() : null }; };
  let last = take();
  const laps = [];
  return {
    laps,
    lap() {
      const now = take(), ms = Math.max(1, now.at - last.at), row = { sec: ms / 1000, cores: null, gpu: null };
      if (cores) row.cores = otherCores(last, now);
      if (gpu && last.clients && now.clients) row.gpu = gpuBetween(last.clients, now.clients, treeOf(process.pid, read('ps', '-axo', 'pid=,ppid='))).other / 1e6 / ms;
      last = now;
      laps.push(row);
      return row;
    },
  };
}
