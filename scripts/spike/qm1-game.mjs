// QM1 (spike): the open game in the owner's browser, state by state. It serves a private build with a counter in the
// page, says what to do, notices when it is done, reads the power counters over whole minutes, and beeps.
//   node scripts/spike/qm1-game.mjs <build dir> <out file> [--test]
import { execFileSync, spawn } from 'node:child_process';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(process.argv[2]), out = path.resolve(process.argv[3]), test = process.argv.includes('--test'), PORT = 5199;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms)), now = () => performance.now() / 1000;
const PAGE = `<script>(()=>{let raf=0,draws=0,hooked=null,t0=performance.now(),last=null;const L=()=>{raf++;requestAnimationFrame(L)};requestAnimationFrame(L);
setInterval(()=>{const v=window.pokewatchThree,p=window.pokewatch;if(v&&hooked!==v){const r=v.render;v.render=function(...a){draws++;return r.apply(this,a)};hooked=v}
const t=performance.now(),c=p&&p.ctx,sim=c?c.time:null;let parts=null;try{parts=p.renderer.px.parts.length}catch{}
fetch('/beat',{method:'POST',body:JSON.stringify({s:(t-t0)/1000,raf,draws,sim,moving:sim!==null&&last!==null&&sim!==last,run:!!c,ready:!!(p&&p.ready),vis:document.visibilityState,focus:document.hasFocus(),w:screen.width,dpr:devicePixelRatio,parts})}).catch(()=>{});last=sim;raf=draws=0;t0=t},1000)})()</script>`;
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.wasm': 'application/wasm', '.png': 'image/png', '.mp3': 'audio/mpeg', '.txt': 'text/plain', '.webp': 'image/webp' };
let beats = [];
http.createServer((q, r) => {
  if (q.method === 'POST') { let b = ''; q.on('data', (d) => { b += d; }); q.on('end', () => { try { beats.push({ at: now(), ...JSON.parse(b) }); } catch {} r.end(); }); return; }
  const f = path.join(root, decodeURIComponent(new URL(q.url, 'http://x').pathname).replace(/\/$/, '/index.html'));
  if (!f.startsWith(root + path.sep) || !fs.existsSync(f)) { r.statusCode = 404; r.end(); return; }
  r.setHeader('content-type', TYPES[path.extname(f)] ?? 'application/octet-stream'); r.setHeader('cache-control', 'no-store');
  if (f.endsWith('index.html')) r.end(fs.readFileSync(f, 'utf8').replace('</body>', () => `${PAGE}</body>`)); else fs.createReadStream(f).pipe(r);
}).listen(PORT, '127.0.0.1');

const counters = () => { const s = execFileSync('ioreg', ['-rw0', '-c', 'AppleSmartBattery'], { encoding: 'utf8', maxBuffer: 1 << 26 }), g = (k) => Number(s.match(new RegExp(`"${k}"=(\\d+)`))[1]); return { a: g('AccumulatedSystemLoad'), c: g('SystemLoadAccumulatorCount'), t: now() }; };
const tick = async () => { if (test) { await sleep(3000); return counters(); } const c0 = counters().c; for (;;) { await sleep(500); const k = counters(); if (k.c !== c0) return k; } };
const thermal = () => Number(execFileSync('notifyutil', ['-g', 'com.apple.system.thermalpressurelevel'], { encoding: 'utf8' }).trim().split(/\s+/).pop());
const mode = () => Number(execFileSync('pmset', ['-g', 'custom'], { encoding: 'utf8' }).split('AC Power')[1].match(/powermode\s+(\d)/)[1]);
let enter = false; process.stdin.on('data', () => { enter = true; });
const beep = (n) => { for (let i = 0; i < n; i++) spawn('afplay', ['/System/Library/Sounds/Glass.aiff']).on('error', () => {}); };
const lastBeat = () => { const b = beats.at(-1); return b && now() - b.at < 3 ? b : null; };

const URL0 = `http://localhost:${PORT}`;
const playing = (b) => b?.run && b.moving && b.vis === 'visible';
const STEPS = [
  ['no tab', 'Open Chrome with no game tab. Leave its window in front.', () => false, 1],
  ['title', `Open this address in Chrome, on the laptop's screen, in a full-size window:\n   ${URL0}/\nWait for the title. Do not click in the page.`, (b) => b?.ready && b.vis === 'visible' && b.focus, 1],
  ['play', `In the same tab, open:\n   ${URL0}/?go=1&autoplay=1\nThe game plays by itself. Do not click in the page.`, (b) => playing(b) && b.focus, 1],
  ['visible without focus', 'Click once on this Terminal window. Keep the game visible beside it or behind it.', (b) => b?.run && b.vis === 'visible' && !b.focus, 1],
  ['covered', 'Make this Terminal window cover the whole game window.', () => false, 1],
  ['tab hidden', 'Bring Chrome to the front. Open a new empty tab in the same window, so the game tab is hidden.', () => false, 1],
  ['paused', 'Go back to the game tab. Press Esc once, so the pause menu shows. Leave it there for ten minutes.', (b) => b?.run && !b.moving && b.vis === 'visible' && b.focus, 9],
  ['play, external screen', `Move the Chrome window to the external screen and make it full-size there. Open:\n   ${URL0}/?go=1&autoplay=1\nDo not click in the page.`, (b) => playing(b) && b.focus && b.w === 2560, 1],
  ['play, Automatic energy mode', `Open System Settings, Battery, and set the energy mode on the power adapter to Automatic. Close System Settings.\nThen move Chrome back to the laptop's screen and open:\n   ${URL0}/?go=1&autoplay=1`, (b) => playing(b) && b.focus && b.w !== 2560 && mode() === 0, 1],
];
for (const [i, [name, text, ready, minutes]] of STEPS.entries()) {
  console.log(`\nStep ${i + 1} of ${STEPS.length}: ${name}\n${text}\n${ready(null) === false && String(ready) === '() => false' ? 'When it is so, press Enter here, then put the windows as described and leave the computer alone.' : 'I notice it by myself. (If nothing happens in 20 s, press Enter here.)'}`);
  enter = false; let held = 0;
  while (!enter && held < (test ? 1 : 5)) { await sleep(1000); held = ready(lastBeat()) ? held + 1 : 0; }
  if (enter && !test) await sleep(8000);
  console.log(`   Reading for ${minutes + 1} to ${minutes + 2} minutes. Hands off the computer until the sound.`);
  const rows = [];
  let a = await tick(); if (!test) await sleep(1000);
  for (let m = 0; m < minutes; m++) {
    const io = spawn('iostat', ['-n', '0', '-w', '1']); let t = ''; io.stdout.on('data', (d) => { t += d; });
    const b = await tick(); io.kill();
    const busy = t.split('\n').map((l) => l.trim().split(/\s+/).map(Number)).filter((v) => v.length >= 6 && v.every(Number.isFinite)).slice(1).map((v) => (100 - v[2]) * 0.16);
    const B = beats.filter((x) => x.at > a.t && x.at <= b.t), sum = (k) => B.reduce((n, x) => n + x[k], 0), sec = sum('s') || 1;
    rows.push({ W: +((b.a - a.a) / (b.c - a.c) / 1000).toFixed(1), busyCores: +(busy.reduce((x, y) => x + y, 0) / Math.max(1, busy.length)).toFixed(1), rafPerS: +(sum('raf') / sec).toFixed(1), drawsPerS: +(sum('draws') / sec).toFixed(1), parts: B.at(-1)?.parts ?? null, beats: B.length, visible: B.filter((x) => x.vis === 'visible').length, focus: B.filter((x) => x.focus).length, moving: B.filter((x) => x.moving).length, px: B.at(-1) ? `${B.at(-1).w}@${B.at(-1).dpr}` : null });
    a = b;
  }
  const th = thermal();
  fs.appendFileSync(out, `${JSON.stringify({ name, mode: mode(), thermal: th, minutes: rows })}\n`);
  console.log(`   Done: ${rows.map((r) => r.W).join(', ')} W`); beep(1); beats = beats.slice(-5);
  if (th > 0) { console.log('The computer reports thermal pressure: stopped. Tell Claude.'); process.exit(1); }
}
console.log('\nAll steps done. Close the game tab, leave the energy mode on Automatic, and tell Claude "done".'); beep(3);
process.exit(0);
