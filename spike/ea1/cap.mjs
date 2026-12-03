// EA1 spike: capture the sample page headless (channel chromium, real GPU; F175), optionally timing the GPU.
// usage: node spike/ea1/cap.mjs <out dir> <name>=<query> [<name>=<query> ...] [--perf N]
import { chromium } from 'playwright';
import { mkdirSync, writeFileSync, existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
const argv = process.argv.slice(2);
const ci = argv.indexOf('--clip'); const clip = ci >= 0 ? argv.splice(ci, 2)[1].split(',').map(Number) : null;
const pi = argv.indexOf('--perf'); const perfN = pi >= 0 ? Number(argv.splice(pi, 2)[1]) : 0;
const [out, ...shots] = argv;
mkdirSync(out, { recursive: true });
const page = resolve('spike/ea1/out/samples.html');
const b = await chromium.launch({ headless: true, channel: 'chromium', args: ['--allow-file-access-from-files', '--enable-unsafe-webgpu', '--ignore-gpu-blocklist'] });
const repPath = `${out}/report.json`;
const rows = existsSync(repPath) ? JSON.parse(readFileSync(repPath, 'utf8')) : {};
for (const s of shots) {
  const [name, q] = s.split('=', 2).length === 2 ? [s.slice(0, s.indexOf('=')), s.slice(s.indexOf('=') + 1)] : [s, ''];
  const res = /res=(\d+)x(\d+)/.exec(q); const w = res ? +res[1] : 1280, h = res ? +res[2] : 720;
  const p = await b.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: 1 });
  const logs = []; p.on('console', (m) => { if (m.type() === 'error') logs.push(m.text()); }); p.on('pageerror', (e) => logs.push(String(e)));
  await p.goto(`file://${page}?${q}${perfN ? '&perf=1' : ''}`);
  await p.waitForFunction(() => window.ea1?.ready || window.ea1?.error, null, { timeout: 180000 });
  const err = await p.evaluate(() => window.ea1.error);
  if (err) { console.log(name, 'ERROR', err.slice(0, 800)); rows[name] = { error: err, logs }; await p.close(); continue; }
  await p.evaluate((n) => window.ea1.run(n), perfN || 20);
  if (!perfN) await p.screenshot({ path: `${out}/${name}.jpg`, type: 'jpeg', quality: 86, ...(clip ? { clip: { x: clip[0], y: clip[1], width: clip[2], height: clip[3] } } : {}) });
  const r = await p.evaluate(() => window.ea1.report());
  rows[name] = { query: q, ...r, logs: logs.slice(0, 5) };
  console.log(name, JSON.stringify(r).slice(0, 300), logs.length ? 'logs: ' + logs.slice(0, 2).join(' | ').slice(0, 300) : '');
  await p.close();
}
await b.close();
writeFileSync(repPath, JSON.stringify(rows, null, 1));
