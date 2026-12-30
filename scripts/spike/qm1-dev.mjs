// QM1 (spike), suspicion S1: the dev server's builds with no page, with the game page open, and after it closes.
//   node scripts/spike/qm1-dev.mjs [seconds with the page] [seconds without]
import { spawn, execSync } from 'node:child_process';
import fs from 'node:fs';
import { chromium } from 'playwright';
const on = Number(process.argv[2] ?? 60), off = Number(process.argv[3] ?? 15), sleep = (s) => new Promise((r) => setTimeout(r, s * 1000));
const srv = spawn('node', ['scripts/dev.mjs'], { detached: true }); let log = '';
srv.stdout.on('data', (d) => { log += d; }); srv.stderr.on('data', (d) => { log += d; });
const builds = () => (log.match(/rebuilt dist/g) ?? []).length;
const cpu = () => execSync('ps -axo pgid=,time=', { encoding: 'utf8' }).split('\n').reduce((n, l) => { const [g, t] = l.trim().split(/\s+/); if (Number(g) !== srv.pid) return n; const p = t.split(':').map(Number); return n + p.reduce((a, b) => a * 60 + b, 0); }, 0);
const stats = () => new Map(fs.readdirSync('dist', { recursive: true }).map((f) => [String(f), fs.statSync(`dist/${f}`)]).filter(([, s]) => s.isFile()));
try {
  for (let i = 0; i < 60 && !/dev server/.test(log); i++) await sleep(0.5);
  if (!/dev server/.test(log)) throw new Error(log);
  await sleep(2);
  const phase = async (name, s) => {
    const b = builds(), c = cpu(), f0 = stats(), t = performance.now(); await sleep(s); const wall = (performance.now() - t) / 1000, n = builds() - b;
    const wrote = [...stats()].filter(([f, x]) => f0.get(f)?.mtimeMs !== x.mtimeMs).map(([f, x]) => ({ f, mb: +(x.size / 1e6).toFixed(2) }));
    console.log(JSON.stringify({ name, wall: +wall.toFixed(1), builds: n, cpuS: +(cpu() - c).toFixed(2), wrote, mbWritten: +(n * wrote.reduce((a, w) => a + w.mb, 0)).toFixed(0) }));
  };
  await phase('no page', off);
  const br = await chromium.launch({ headless: true, channel: 'chromium' }), pg = await br.newPage();
  await pg.goto('http://localhost:5173/'); await sleep(3);
  await phase('page open', on);
  await br.close(); await sleep(2);
  await phase('page closed', off);
} finally { process.kill(-srv.pid, 'SIGTERM'); }
