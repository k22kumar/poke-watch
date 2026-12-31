// Stopping a gate with everything it started (task QM4; docs/LOAD_AUDIT.md finding 9). A signal to the gate alone is not
// enough: npm, tsx, a browser tool and its Chromium are separate processes, a browser has a process group of its own, and
// a tool can go on after a termination signal. So the processes are found by their parents and by a mark in their
// environment, asked to end, and killed when they are still there after a short wait. The mark finds a process whose
// parent ended first: an interrupt in a terminal reaches all processes at once, and the parent may be the quicker.
//
// The runner cannot do this alone. tsx kills its child, the runner, when that does not confirm a signal within 60 ms, which
// a busy machine can miss, and a kill signal gives the runner no chance at all. So two processes help it, each in a process group of its
// own, where a second interrupt does not reach them or their `ps`:
// - `watchRunner` starts with the run, waits without work, and stops all that carry the run's mark when the runner is gone,
//   whatever ended it (its end of a pipe closes);
// - `startStop` does one stop and says whether anything may be left.
//   node scripts/lib/proctree.mjs <json: { roots, mark, grace, spare, watch }>
// Exits 0 when no process is left, 3 when one may be. POSIX only: on Windows the caller kills the gate's own process.
import { spawn, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

/** The environment variable that holds a gate's mark. */
export const MARK = 'GATES_JOB';
/** How long a stopped gate may take to end by itself, before it is killed (ms). */
export const GRACE_MS = 2000;

/** Read `ps` rows of pid, ppid, state, start time (24 characters) and the command with its environment. `mark` is the start of
 *  the marks looked for. A process that has ended and waits for its parent (a zombie) is left out. */
export function parsePs(text, mark = null) {
  const out = [];
  for (const l of text.split('\n')) {
    const m = /^\s*(\d+)\s+(\d+)\s+(\S+)\s+(\S.{23})(.*)$/.exec(l);
    if (m && !m[3].startsWith('Z')) out.push({ pid: Number(m[1]), ppid: Number(m[2]), start: m[4], marked: !!mark && m[5].includes(` ${MARK}=${mark}`) });
  }
  return out;
}

// macOS shows the environment with -E, Linux with the BSD option e; both show it for the user's own processes only. It is
// read when a gate is stopped, compared with the mark, and kept nowhere
const PS = [process.platform === 'darwin' ? '-axwwE' : 'axwwe', '-o', 'pid=,ppid=,stat=,lstart=,command='];
/** The process list, or null when it cannot be read whole: a failed reading never means that no process is left. */
export function readPs(mark) {
  const r = spawnSync('ps', PS, { encoding: 'utf8', maxBuffer: 64 << 20, timeout: 10000, env: { ...process.env, LC_ALL: 'C' } });
  if (r.error || r.status !== 0) return null;
  const procs = parsePs(r.stdout, mark);
  return procs.some((p) => p.pid === process.pid) ? procs : null; // this process is always in a whole list
}

/** The processes under `roots`, the roots included. */
export function under(roots, procs) {
  const kids = new Map();
  for (const p of procs) kids.set(p.ppid, [...(kids.get(p.ppid) ?? []), p]);
  const byPid = new Map(procs.map((p) => [p.pid, p])), seen = new Map();
  const walk = (p) => { if (seen.has(p.pid)) return; seen.set(p.pid, p); for (const k of kids.get(p.pid) ?? []) walk(k); };
  for (const r of roots) { const p = byPid.get(r); if (p) walk(p); }
  return [...seen.values()];
}

const signal = (pid, s) => { try { process.kill(pid, s); } catch { /* it has ended */ } };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

/** Stop the processes under `roots`, those that carry `mark`, and all under them. Each gets a termination signal; what is
 *  left after `grace` ms is killed, with what it started meanwhile. `spare` gets no termination signal (a gate's `time`,
 *  which ends with the gate and then writes its reading); it is killed with the rest. Resolves to true when a whole process
 *  list shows none left, else to false. When no list can be read, the roots and their children get both signals. */
export async function stopTree(roots, { grace = GRACE_MS, spare = [], mark = null, read = readPs } = {}) {
  // by pid and start time, so a number that the system gives to a new process is never taken for the old one
  const known = new Map();
  let live = null; // the processes left, by the last whole list; null: none was read yet
  const sweep = () => {
    const now = read(mark);
    if (!now) return false;
    const same = now.filter((p) => p.marked || known.get(p.pid) === p.start).map((p) => p.pid);
    const found = under(live ? same : [...roots, ...same], now);
    for (const p of found) known.set(p.pid, p.start);
    live = found.map((p) => p.pid);
    return true;
  };
  /** true when the last reading was whole and shows none */
  const none = () => sweep() && live.length === 0;
  for (let i = 0; i < 3 && !sweep(); i++) await wait(100);
  if (!live) {
    const all = (s) => { for (const r of roots) { spawnSync('pkill', [`-${s.slice(3)}`, '-P', String(r)]); if (s === 'SIGKILL' || !spare.includes(r)) signal(r, s); } };
    all('SIGTERM'); await wait(grace); all('SIGKILL'); await wait(50);
    // a late list can still show what is left; an empty one proves nothing here, for the links to the roots are gone
    if (sweep()) for (const pid of live) signal(pid, 'SIGKILL');
    return false;
  }
  if (!live.length) return true;
  for (const pid of live) if (!spare.includes(pid)) signal(pid, 'SIGTERM');
  for (const end = performance.now() + grace; performance.now() < end;) { await wait(50); if (none()) return true; }
  for (let round = 0; round < 20; round++) { for (const pid of live) signal(pid, 'SIGKILL'); await wait(50); if (none()) return true; }
  return false;
}

/** This file as a process of its own, in a process group of its own. */
function helper(options, stdin) {
  const env = { ...process.env };
  delete env[MARK]; // a runner inside another run's gate: its helper is not a part of that gate
  return spawn(process.execPath, [fileURLToPath(import.meta.url), JSON.stringify(options)], { detached: true, stdio: [stdin, 'ignore', 'ignore'], env });
}

/** Watch the calling process: when it ends without calling the function returned here, all that carry `mark` are stopped. The
 *  watcher does not keep the caller alive. */
export function watchRunner(mark) {
  const c = helper({ roots: [], mark, watch: true }, 'pipe');
  c.on('error', () => { /* no watcher: the runner's own handler still works */ });
  c.stdin?.on('error', () => { /* it has ended */ });
  c.unref(); c.stdin?.unref?.();
  return () => { c.stdin?.end('done'); };
}

/** Start `stopTree` as a process of its own, at once: it goes on when the caller ends. Resolves to its answer. */
export function startStop(roots, { grace = GRACE_MS, spare = [], mark = null } = {}) {
  return new Promise((resolve) => {
    const c = helper({ roots, grace, spare, mark }, 'ignore');
    c.on('error', () => { void stopTree(roots, { grace, spare, mark }).then(resolve); });
    c.on('exit', (code) => resolve(code === 0));
  });
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  for (const s of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(s, () => {});
  const { roots, watch, ...opts } = JSON.parse(process.argv[2]);
  if (watch) {
    let said = '';
    try { for await (const d of process.stdin) said += d; } catch { /* a broken pipe is an end too */ }
    if (said === 'done') process.exit(0);
  }
  process.exit((await stopTree(roots, opts)) ? 0 : 3);
}
