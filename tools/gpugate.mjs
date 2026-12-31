// The GPU release gate (task X1a; owner, 2026-12-07, D50): the shipped page at 1920 × 1080 with 50 Pokémon on the 3D
// range, in Chrome's new headless mode on the real GPU (channel 'chromium', no window). The WebGL 2 backend's GPU time
// stays at or under 4.0 ms p95 (docs/RENDER3D.md "Budgets": the rule on its baseline backend). The WebGPU backend's number
// is printed beside it and never judged (F123). Method: tools/s2perf.mjs's (S2's crowd frozen on its ring after half a
// second, the camera turning at 20°/s; warm 3 s, then 8 s of frames), on the shipped page with no 3D flag.
//   node tools/gpugate.mjs <build dir>/index.html [--crowd 50] [--seconds 8] [--warm 3] [--query 'k=v&…']
// Prints one `ok` or `FAIL` line for the WebGL 2 budget and one JSON line per backend; exits 1 on a FAIL (and when the
// WebGL 2 backend gives no GPU times: a gate that cannot measure is not a pass). While other programs use the graphics chip
// it gives no verdict: it prints `disturbed:` with the reason and exits with 75 (task QM7, scripts/lib/machineload.mjs). Their
// work moves the number both ways, so a number within the budget proves nothing then either (docs/tasks/QM7.md "Measured").
import { chromium } from 'playwright';
import path from 'node:path';
import { DISTURBED_EXIT, machineState, reportMachine, startWatch } from '../scripts/lib/machineload.mjs';

const argv = process.argv.slice(2);
const opt = (k, d) => (argv.includes(k) ? Number(argv[argv.indexOf(k) + 1]) : d);
const file = path.resolve(argv.find((a, i) => !a.startsWith('--') && !argv[i - 1]?.startsWith('--')) ?? '');
const CROWD_N = opt('--crowd', 50), SECS = opt('--seconds', 8), WARM = opt('--warm', 3);
// --query 'k=v&…': page parameters added to the shipped page's
const QUERY = argv.includes('--query') ? argv[argv.indexOf('--query') + 1] : '';
const BUDGET = 4.0;
/** S2's crowd (tools/s2perf.mjs): chase walkers across the size classes */
const CROWD = ['rattata', 'sandshrew', 'sentret', 'ekans', 'poliwag', 'gengar', 'geodude', 'zubat', 'cetoddle', 'centiskorch'];
const W = 1920, H = 1080;

async function measure(backend) {
  const b = await chromium.launch({ headless: true, channel: 'chromium', args: ['--allow-file-access-from-files', '--enable-unsafe-webgpu', '--ignore-gpu-blocklist'] });
  const p = await b.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
  const logs = [];
  p.on('console', (m) => { if (m.type() === 'error') logs.push(`${m.type()}: ${m.text()}`.slice(0, 300)); });
  p.on('pageerror', (e) => logs.push('pageerror: ' + String(e).slice(0, 300)));
  try {
    // the shipped page (no 3D flag): the range on the 3D stack; perf=1 turns on the GPU timestamps; speed=0 freezes the sim
    await p.goto(`file://${file}?perf=1&go=1&mode=range&species=charmander&speed=0&backend=${backend}${QUERY ? '&' + QUERY : ''}`);
    await p.waitForFunction(() => window.pokewatch?.ready && window.pokewatchThree, null, { timeout: 120000 });
    await p.evaluate(([n, crowd]) => { const G = Math.PI * (3 - Math.sqrt(5)); for (let k = 0; k < n; k++) { const a = k * G, r = 6 + 24 * ((k * 0.618034) % 1); window.pokewatch.spawn(crowd[k % crowd.length], Math.cos(a) * r, Math.sin(a) * r); } }, [CROWD_N, CROWD]);
    await p.waitForFunction(() => !window.pokewatch.loading, null, { timeout: 60000 });
    await p.evaluate(() => { const c = window.pokewatch.ctx; for (let k = 0; k < 30; k++) { c.player.iframes = 1; window.pokewatch.advance(1 / 60, { frames: 1 }); } });
    await p.evaluate(() => { let last = performance.now(); const tick = (t) => { const dt = (t - last) / 1000; last = t; window.pokewatch.renderer.look((20 * Math.PI) / 180 * dt, 0); requestAnimationFrame(tick); }; requestAnimationFrame(tick); });
    await p.waitForTimeout(WARM * 1000);
    const before = machineState(), watch = startWatch({ gpu: true }), timer = setInterval(() => watch.lap(), 1000);
    const r = await p.evaluate((s) => window.pokewatchThree.collect(s), SECS).finally(() => clearInterval(timer));
    watch.lap();
    const machine = { laps: watch.laps, states: [before, machineState()] };
    const pokemon = await p.evaluate(() => window.pokewatch.ctx.enemies.count);
    const shipped = await p.evaluate(() => { const c = window.pokewatch.ctx; return { model: c.world.model.meta.source, map: c.rules.world.map }; }); // X1b-3: the flags went; every run plays a generated model
    return { backend, actual: r.backend, res: r.res, pokemon, shipped, frames: r.frames, frameMs: r.frameMs, cpuRenderMs: r.cpuRenderMs, gpuMs: r.gpuMs, calls: r.calls, triangles: r.triangles, logs, machine };
  } catch (e) {
    return { backend, error: String(e), logs };
  } finally { await b.close(); }
}

let fail = false;
const { machine, ...gl } = await measure('webgl');
console.log(JSON.stringify(gl));
// the page did what the gate measures; a page that did not is a FAIL, whatever else the machine did
const sound = !gl.error && /WebGL/.test(gl.actual ?? '') && gl.gpuMs && gl.pokemon >= CROWD_N && gl.res === `${W}x${H}` && /^authored:/.test(gl.shipped?.model ?? '');
if (sound && reportMachine('gpu-release', machine.laps, machine.states, `WebGL 2 GPU p95 ${gl.gpuMs.p95.toFixed(2)} ms`)) process.exit(DISTURBED_EXIT);
const glOk = sound && gl.gpuMs.p95 <= BUDGET;
console.log(`${glOk ? 'ok  ' : 'FAIL'} WebGL 2 GPU p95 ${gl.gpuMs ? gl.gpuMs.p95.toFixed(2) : 'n/a'} ms <= ${BUDGET} ms at ${gl.res ?? '?'} with ${gl.pokemon ?? '?'} Pokémon on the shipped ${gl.shipped?.map ?? '?'} (${gl.actual ?? gl.error})`);
if (!glOk) fail = true;
const { machine: _, ...gpu } = await measure('webgpu');
console.log(JSON.stringify(gpu));
console.log(`reported (never judged, F123): ${gpu.actual ?? gpu.error} GPU p95 ${gpu.gpuMs ? gpu.gpuMs.p95.toFixed(2) : 'n/a'} ms at ${gpu.res ?? '?'} with ${gpu.pokemon ?? '?'} Pokémon`);
process.exitCode = fail ? 1 : 0;
