// Interleaved frame-cost rounds (task VS, docs/tasks/VS.md; the method of GT round 5, docs/looksheet/2026-12-03-great-tree
// "Frame time: the investigation"): every setup once per round, in the same order, each run tools/s2perf.mjs uncapped
// on the art bench at 1920 × 1080 on WebGL 2 (Chrome's new headless mode), one JSON line per run on stdout. Round 1 is
// the warm-up: drop it in the analysis (`python3 docs/looksheet/2026-12-03-great-tree/perf/perfstats.py <file> --drop 1`).
//   node tools/vsperf.mjs <rounds> <run: orbit|walk> <setup> [<setup> …] [--seconds n] [--warm n] [--map id]
// A setup is `name=<build dir>/index.html` or `name=<build dir>/index.html?<query>` (the query goes to the page, after
// the bench's own: mesh=artbench&backend=webgl&res=1920x1080). The `walk` run is s2perf's walk=bench (20 s a loop by
// default); the `orbit` run is S2's orbit (8 s). Each line: round, cfg, the GPU p50/p95/p99/max, the frame interval's
// p95 and max, the load average (start, end), the draw calls, triangles and the shadow pass.
import { execFileSync } from 'node:child_process';

const argv = process.argv.slice(2);
const opt = (k, d) => (argv.includes(k) ? argv[argv.indexOf(k) + 1] : d);
const pos = argv.filter((a, i) => !a.startsWith('--') && !argv[i - 1]?.startsWith('--'));
const [roundsS, run, ...setups] = pos;
const rounds = Number(roundsS);
if (!rounds || !['orbit', 'walk'].includes(run) || !setups.length) {
  console.error('usage: node tools/vsperf.mjs <rounds> <orbit|walk> name=<build>/index.html[?query] … [--seconds n] [--warm n] [--map id]');
  process.exit(2);
}
const secs = opt('--seconds', run === 'walk' ? '20' : '8'), warm = opt('--warm', '3'), map = opt('--map', 'artbench');
if (run === 'walk' && map !== 'artbench') { console.error('vsperf: the walk run has a route on the art bench only'); process.exit(2); }
const S = setups.map((s) => { const [name, rest] = s.split(/=(.*)/s); const [file, query = ''] = rest.split('?'); return { name, file, query }; });
for (let r = 1; r <= rounds; r++) {
  for (const s of S) {
    const q = [`mesh=${map}`, 'backend=webgl', 'res=1920x1080', run === 'walk' ? 'walk=bench' : '', s.query].filter(Boolean).join('&');
    let line;
    try { line = execFileSync('node', ['tools/s2perf.mjs', s.file, q, secs, warm, '--uncapped'], { encoding: 'utf8', maxBuffer: 1 << 24 }).split('\n').find((l) => l.startsWith('{')); }
    catch (e) { line = JSON.stringify({ error: String(e).slice(0, 300) }); }
    const j = JSON.parse(line ?? '{}');
    if (j.error || !j.gpuMs) { console.log(JSON.stringify({ round: r, cfg: s.name, error: j.error ?? 'no GPU timings', logs: j.logs })); continue; }
    const g = j.gpuMs, f = j.frameMs;
    console.log(JSON.stringify({ round: r, cfg: s.name, run, p50: g.p50, p95: g.p95, p99: g.p99, max: g.max, mean: g.mean, frameP95: f.p95, frameMax: f.max, frames: j.frames, load: j.load, calls: j.calls, tris: j.triangles, shadow: j.shadowPass }));
  }
}
