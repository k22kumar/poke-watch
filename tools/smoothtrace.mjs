// SM spike (docs/spikes/SM-smoothness.md): what the compositor did with the page's frames. Records a Chrome trace of
// <seconds> of play and reads the frame pipeline's reports (PipelineReporter, category benchmark): per frame its final
// state (presented, partially presented, dropped) and its duration from the begin frame to presentation (the latency
// the compositor adds after the page's rAF). Headless (Chrome's new headless mode, channel chromium, the real GPU).
//
//   node tools/smoothtrace.mjs <html> <label> "<query>" [seconds=6] [--uncapped] [--size=w,h] [--keep=<trace.json>]
import { chromium } from 'playwright';
import { writeFileSync } from 'node:fs';

const args = process.argv.slice(2);
const [file, label, query, secArg] = args.filter((a) => !a.startsWith('--'));
const opt = (k) => args.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3);
const uncapped = args.includes('--uncapped');
const [vw, vh] = (opt('size') ?? '1920,1080').split(',').map(Number);
const seconds = Number(secArg ?? 6);

const b = await chromium.launch({
  headless: true, channel: 'chromium',
  args: ['--allow-file-access-from-files', '--disable-renderer-backgrounding', '--disable-background-timer-throttling', '--autoplay-policy=no-user-gesture-required', '--enable-unsafe-webgpu',
    ...(uncapped ? ['--disable-gpu-vsync', '--disable-frame-rate-limit'] : [])],
});
const p = await b.newPage({ viewport: { width: vw, height: vh } });
await p.goto('file://' + file + (query.startsWith('?') ? query : '?' + query));
await p.waitForFunction(() => window.pokewatch?.ready && window.pokewatch.ctx && !window.pokewatch.loading, null, { timeout: 180000 });
await p.waitForTimeout(4000);
// a steady turn, as smooth.mjs does
await p.evaluate(() => { const raf = window.requestAnimationFrame.bind(window); let last = 0; const f = (now) => { if (last) window.pokewatch.renderer.look(1.2 * Math.min(0.1, (now - last) / 1000), 0); last = now; raf(f); }; raf(f); });
await b.startTracing(p, { categories: ['benchmark', 'viz', 'cc', 'gpu', 'disabled-by-default-devtools.timeline.frame', 'devtools.timeline', 'blink'] });
await p.waitForTimeout(seconds * 1000);
const buf = await b.stopTracing();
await b.close();
if (opt('keep')) writeFileSync(opt('keep'), buf);
const ev = JSON.parse(buf.toString()).traceEvents ?? JSON.parse(buf.toString());

// PipelineReporter: async begin/end pairs per frame; the begin carries args.chrome_frame_reporter.state
const begins = new Map(), frames = [];
for (const e of ev) {
  if (e.name !== 'PipelineReporter') continue;
  const key = `${e.pid}:${e.id ?? e.id2?.local ?? ''}`;
  if (e.ph === 'b') begins.set(key, e);
  else if (e.ph === 'e' && begins.has(key)) {
    const s = begins.get(key); begins.delete(key);
    const r = s.args?.frame_reporter ?? s.args?.chrome_frame_reporter ?? {};
    frames.push({ pid: s.pid, ms: (e.ts - s.ts) / 1000, state: (r.state ?? 'unknown') + (r.frame_type ? '/' + r.frame_type : ''), reason: r.frame_drop_reason ?? null, highLatency: !!r.has_high_latency, t: s.ts });
  }
}
// the renderer process's own frames (the main frame) and the browser's (viz) are separate reporters: count by process
const byPid = new Map();
for (const f of frames) { const a = byPid.get(f.pid) ?? []; a.push(f); byPid.set(f.pid, a); }
const q = (a, x) => { const s = [...a].sort((m, n) => m - n); return s.length ? +s[Math.min(s.length - 1, Math.floor(x * (s.length - 1) + 0.5))].toFixed(2) : null; };
const procs = [...byPid].map(([pid, fs]) => {
  const st = {}; for (const f of fs) st[f.state] = (st[f.state] ?? 0) + 1;
  const rs = {}; for (const f of fs) if (f.reason) rs[f.reason] = (rs[f.reason] ?? 0) + 1;
  const pres = fs.filter((f) => /PRESENTED_ALL/.test(f.state) && !/FORKED/.test(f.state)).map((f) => f.ms);
  // presented frames' spacing (ms between consecutive presented frame starts)
  const ts = fs.filter((f) => /PRESENTED/.test(f.state) && !/FORKED/.test(f.state)).map((f) => f.t).sort((a, b2) => a - b2), gap = [];
  for (let i = 1; i < ts.length; i++) gap.push((ts[i] - ts[i - 1]) / 1000);
  return { pid, frames: fs.length, states: st, highLatency: fs.filter((f) => f.highLatency).length, dropReasons: rs, latencyMs: { p50: q(pres, 0.5), p95: q(pres, 0.95), max: q(pres, 1) }, presentGapMs: { p50: q(gap, 0.5), p95: q(gap, 0.95), max: q(gap, 1) } };
}).sort((a, b2) => b2.frames - a.frames);
console.log(JSON.stringify({ label, uncapped, seconds, reporters: frames.length, procs }));
