// Stopping a gate with everything it started (task QM4; docs/LOAD_AUDIT.md finding 9). A signal to the gate alone is not
// enough: npm, tsx, a browser tool and its Chromium are separate processes, a browser has a process group of its own, and
// a tool can go on after a termination signal. So the processes are found by their parents and by a mark in their
// environment, asked to end, and killed when they are still there after a short wait. The mark finds a process whose
// parent ended first: a stopped background command signals all its processes at once, and the parent may be the quicker. POSIX only: on Windows the caller kills the gate's own process.
import { spawnSync } from 'node:child_process';

export interface Proc { pid: number; ppid: number; start: string; marked: boolean }

/** The environment variable that holds a gate's mark. */
export const MARK = 'GATES_JOB';

/** Read `ps` rows of pid, ppid, state, start time (24 characters) and the command with its environment. `mark` is the start of
 *  the marks looked for. A process that has ended and waits for its parent (a zombie) is left out. */
export function parsePs(text: string, mark: string | null = null): Proc[] {
  const out: Proc[] = [];
  for (const l of text.split('\n')) {
    const m = /^\s*(\d+)\s+(\d+)\s+(\S+)\s+(\S.{23})(.*)$/.exec(l);
    if (m && !m[3].startsWith('Z')) out.push({ pid: Number(m[1]), ppid: Number(m[2]), start: m[4], marked: !!mark && m[5].includes(` ${MARK}=${mark}`) });
  }
  return out;
}
// macOS shows the environment with -E, Linux with the BSD option e; both show it for the user's own processes only. It is
// read when a gate is stopped, compared with the mark, and kept nowhere
const PS = [process.platform === 'darwin' ? '-axwwE' : 'axwwe', '-o', 'pid=,ppid=,stat=,lstart=,command='];
const table = (mark: string | null) => parsePs(spawnSync('ps', PS, { encoding: 'utf8', maxBuffer: 64 << 20, env: { ...process.env, LC_ALL: 'C' } }).stdout ?? '', mark);

/** The processes under `roots`, the roots included. */
export function under(roots: Iterable<number>, procs: Proc[]): Proc[] {
  const kids = new Map<number, Proc[]>();
  for (const p of procs) kids.set(p.ppid, [...(kids.get(p.ppid) ?? []), p]);
  const byPid = new Map(procs.map((p) => [p.pid, p])), seen = new Map<number, Proc>();
  const walk = (p: Proc) => { if (seen.has(p.pid)) return; seen.set(p.pid, p); for (const k of kids.get(p.pid) ?? []) walk(k); };
  for (const r of roots) { const p = byPid.get(r); if (p) walk(p); }
  return [...seen.values()];
}

/** How long a stopped gate may take to end by itself, before it is killed (ms). */
export const GRACE_MS = 2000;

const signal = (pid: number, s: NodeJS.Signals) => { try { process.kill(pid, s); } catch { /* it has ended */ } };
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Stop the processes under `roots`, those that carry `mark`, and all under them. Each gets a termination signal; what is left after `grace` ms is killed, with what it
 *  started meanwhile. A process keeps its place in the list when its parent ends first. `spare` gets no termination signal
 *  (a gate's `time`, which ends with the gate and then writes its reading); it is killed with the rest. Resolves when none is
 *  left, or after five rounds of kills. */
export async function stopTree(roots: number[], { grace = GRACE_MS, spare = [] as number[], mark = null as string | null } = {}): Promise<void> {
  // by pid and start time, so a number that the system gives to a new process is never taken for the old one
  const known = new Map<number, string>();
  const sweep = (): number[] => {
    const now = table(mark), same = now.filter((p) => p.marked || known.get(p.pid) === p.start).map((p) => p.pid);
    const live = under(known.size ? same : [...roots, ...same], now);
    for (const p of live) known.set(p.pid, p.start);
    return live.map((p) => p.pid);
  };
  let live = sweep();
  for (const pid of live) if (!spare.includes(pid)) signal(pid, 'SIGTERM');
  for (const end = performance.now() + grace; live.length && performance.now() < end;) { await wait(50); live = sweep(); }
  for (let round = 0; live.length && round < 5; round++) { for (const pid of live) signal(pid, 'SIGKILL'); await wait(50); live = sweep(); }
}
