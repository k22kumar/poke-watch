// A screen that stands still is not drawn again (task QM8, docs/LOAD_AUDIT.md findings 13 and 14; docs/RENDER3D.md "A
// screen that stands still"). Plays the built page in Chrome's new headless mode and counts what it draws: the title with
// and without the focus, play, a pause and everything that must still redraw one, the resume, the tab shown again, and a
// run that has ended.
//   node tools/stillcheck.mjs <build dir>
// The pad is a virtual one, a page's own `navigator.getGamepads`.
// Prints `ok` or `FAIL` lines; exits 1 on a FAIL. A headless page cannot be hidden, so the tab's return is the page's own
// event after a blocked main thread, and the missing focus is `document.hasFocus` answering false.
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright';

const dir = path.resolve(process.argv[2] ?? '');
if (!fs.existsSync(path.join(dir, 'index.html'))) { console.error('usage: node tools/stillcheck.mjs <build dir>'); process.exit(2); }
let fail = false;
const check = (ok, what) => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`); if (!ok) fail = true; };
const b = await chromium.launch({ headless: true, channel: 'chromium', args: ['--allow-file-access-from-files', '--enable-unsafe-webgpu', '--ignore-gpu-blocklist'] });

/** count the page's drawn frames, three's render calls (the shadow map's among them) and the loop's frames */
const HOOK = () => {
  const v = window.pokewatchThree, C = window.__c = { raf: 0, draws: 0, passes: 0, stall: 0, log: null };
  const loop = () => { C.raf++; requestAnimationFrame(loop); };
  requestAnimationFrame(loop);
  const draw = v.render;
  v.render = function (ctx, alpha, cam, dt, frame) {
    C.draws++;
    C.log?.push({ dt, t: performance.now(), sim: ctx.time, parts: window.pokewatch.renderer.px.parts.length, eye: [...cam.eye] });
    const t0 = performance.now(), out = draw.call(this, ctx, alpha, cam, dt, frame);
    if (C.stall > 0) { C.stall--; while (performance.now() - t0 < 200) { /* a slow draw */ } }
    return out;
  };
  const R = v.renderer, r0 = R.render;
  R.render = function (...a) { C.passes++; return r0.apply(this, a); };
};
const open = async (query, before) => {
  const p = await b.newPage({ viewport: { width: 1280, height: 720 } });
  if (before) await p.addInitScript(before);
  p.on('pageerror', (e) => check(false, `a page error: ${String(e).slice(0, 200)}`));
  await p.goto(`file://${path.join(dir, 'index.html')}${query}`);
  await p.waitForFunction(() => window.pokewatch?.ready && !window.pokewatch.loading && window.pokewatchThree, null, { timeout: 120000 });
  await p.evaluate(HOOK);
  return p;
};
const snap = (p) => p.evaluate(() => { const w = window.pokewatch, c = window.__c; return { raf: c.raf, draws: c.draws, passes: c.passes, now: performance.now(), parts: w.renderer.px.parts.length, yaw: w.renderer.yaw, fov: w.renderer.cam3.fov, sim: w.ctx?.time ?? 0, state: w.ctx?.state, menu: w.ui.activeMenu() }; });
/** what `ms` of the page drew */
const over = async (p, ms) => { const a = await snap(p); await p.waitForTimeout(ms); const z = await snap(p); const s = (z.now - a.now) / 1000; return { s, raf: z.raf - a.raf, draws: z.draws - a.draws, passes: z.passes - a.passes, parts: [a.parts, z.parts], turn: Math.abs(z.yaw - a.yaw) / s, sim: z.sim - a.sim, state: z.state, menu: z.menu }; };
/** `act`, then what was drawn for it, then a second in which nothing may be */
const redraws = async (p, what, act) => {
  const a = await snap(p); await act(); await p.waitForTimeout(500);
  const z = await snap(p), after = await over(p, 1000), n = z.draws - a.draws;
  check(n > 0 && after.draws === 0, `${what}: drawn again (${n} frames), then not (${after.draws} in ${after.raf} frames of the loop)`);
};
/** wait for the HUD's own CSS transitions (its opening fade; a resize moves its parts): they are the page's, not the
 *  scene's, and a loaded machine ends them late */
const quiet = async (p) => { await p.waitForTimeout(200); await p.waitForFunction(() => document.getAnimations().every((a) => a.playState !== 'running'), null, { timeout: 10000 }); await p.waitForTimeout(200); };
/** how much a screenshot's colours vary (a blank picture is near 0) */
const spread = (p, png) => p.evaluate(async (src) => {
  const im = new Image(); im.src = src; await im.decode();
  const c = document.createElement('canvas'); c.width = 160; c.height = 90; const g = c.getContext('2d'); g.drawImage(im, 0, 0, 160, 90);
  const d = g.getImageData(0, 0, 160, 90).data; let m = 0, q = 0; const n = d.length / 4;
  for (let i = 0; i < d.length; i += 4) { const y = (d[i] + d[i + 1] + d[i + 2]) / 3; m += y; q += y * y; }
  return { w: im.naturalWidth, h: im.naturalHeight, sd: Math.sqrt(q / n - (m / n) ** 2) };
}, `data:image/png;base64,${png.toString('base64')}`);

/** two screenshots compared. The graphics chip does not repeat itself to the last bit: measured, 1 or 2 pixels of one
 *  scene drawn twice are up to 6 of 255 apart (docs/tasks/QM8.md), the code before QM8 too. More than that is a change */
const same = async (p, x, y, what) => {
  const d = await p.evaluate(async (srcs) => {
    const px = [];
    for (const src of srcs) { const im = new Image(); im.src = src; await im.decode(); const c = document.createElement('canvas'); c.width = im.naturalWidth; c.height = im.naturalHeight; const g = c.getContext('2d'); g.drawImage(im, 0, 0); px.push(g.getImageData(0, 0, c.width, c.height).data); }
    const [u, v] = px; let n = u.length === v.length ? 0 : Infinity, most = 0;
    for (let i = 0; i < u.length; i += 4) { const e = Math.max(Math.abs(u[i] - v[i]), Math.abs(u[i + 1] - v[i + 1]), Math.abs(u[i + 2] - v[i + 2])); if (e) { n++; most = Math.max(most, e); } }
    return { n, most };
  }, [x, y].map((s) => `data:image/png;base64,${s.toString('base64')}`));
  check(d.n <= 8 && d.most <= 8, `${what} (${d.n} pixels apart, by at most ${d.most} of 255)`);
};

async function title() {
  const p = await open('');
  await p.waitForTimeout(500);
  const on = await over(p, 2000);
  check(on.draws >= on.raf - 2, `the title with the focus: every frame (${on.draws} of ${on.raf})`);
  await p.evaluate(() => { document.hasFocus = () => false; });
  const off = await over(p, 3000);
  check(off.draws / off.s <= 32 && off.draws / off.s >= Math.min(25, off.raf / off.s / 3), `the title without the focus: ${(off.draws / off.s).toFixed(1)} frames a second of ${(off.raf / off.s).toFixed(1)}`);
  check(Math.abs(off.turn / on.turn - 1) < 0.15, `its backdrop turns as fast (${on.turn.toFixed(4)} and ${off.turn.toFixed(4)} rad/s)`);
  await p.close();
}

async function pause() {
  const p = await open('?go=1&autoplay=1&seed=3');
  await p.waitForTimeout(4000);
  const play = await over(p, 2000);
  check(play.draws >= play.raf - 2, `play: every frame (${play.draws} of ${play.raf})`);
  await p.keyboard.press('KeyP');
  await p.waitForTimeout(500);
  const still = await over(p, 4000);
  check(still.menu === 'screen-pause' && still.sim === 0, 'the game is paused');
  check(still.draws === 0 && still.passes === 0, `a pause: ${still.draws} frames and ${still.passes} render passes in 4 s (the loop ran ${still.raf})`);
  check(still.parts[0] === still.parts[1], `a pause makes no particle (${still.parts.join(' to ')})`);
  await p.waitForFunction(() => !document.querySelector('#hud.intro'), null, { timeout: 10000 });
  await quiet(p);
  const one = await p.screenshot();
  await p.waitForTimeout(1500);
  const two = await p.screenshot();
  check(one.equals(two), 'the paused picture does not change');
  await redraws(p, 'pokewatch.redraw()', () => p.evaluate(() => window.pokewatch.redraw()));
  await same(p, two, await p.screenshot(), 'and drawn again it is the same picture');

  await redraws(p, 'a resized window', () => p.setViewportSize({ width: 1000, height: 640 }));
  const small = await spread(p, await p.screenshot());
  check(small.w === 1000 && small.h === 640 && small.sd > 8, `the picture fills the new size (${small.w} x ${small.h}, spread ${small.sd.toFixed(1)})`);
  await redraws(p, 'the old size again', () => p.setViewportSize({ width: 1280, height: 720 }));
  await quiet(p);
  await same(p, one, await p.screenshot(), 'back at the old size it is the first picture again');

  await p.getByRole('button', { name: 'Settings' }).click();
  await p.waitForTimeout(400);
  const fov0 = (await snap(p)).fov;
  await redraws(p, 'the field of view set in Settings', () => p.getByRole('radiogroup', { name: 'Field of view' }).getByRole('radio', { name: 'Wide' }).click());
  const fov1 = (await snap(p)).fov;
  check(fov1 !== fov0, `the picture took the setting (${fov0.toFixed(3)} to ${fov1.toFixed(3)} rad)`);
  await p.keyboard.press('Escape');
  await p.waitForTimeout(400);
  await redraws(p, 'the tab shown again', () => p.evaluate(() => { document.dispatchEvent(new Event('visibilitychange')); }));

  await p.getByRole('button', { name: 'Tuning panel' }).click();
  await p.waitForTimeout(300);
  const panel = await over(p, 1500);
  check(panel.draws >= panel.raf - 2 && panel.parts[0] === panel.parts[1], `the testing panel over a pause: drawn live (${panel.draws} of ${panel.raf}), no particle made (${panel.parts.join(' to ')})`);
  await p.keyboard.press('Backquote');
  await p.waitForTimeout(400);
  const shut = await over(p, 1000);
  check(shut.draws === 0, `the panel closed: the pause stands again (${shut.draws} frames)`);

  await p.close();
}

/** the balance rules' "why" text is read in a pause (the rule file is edited beside the game): it follows on without a draw */
async function why() {
  const p = await open('?go=1&autoplay=1&seed=3&balance=why');
  await p.waitForTimeout(2000);
  await p.keyboard.press('KeyP');
  await p.waitForTimeout(500);
  let seen = 0;
  for (let k = 0; k < 4; k++) {
    // what a saved rule file does to a run (setBalance, and the frames onChange owes)
    await p.evaluate((name) => { window.pokewatch.ctx.balance.fp = name; window.pokewatch.redraw(); }, `check-${k}`);
    await p.waitForTimeout(1000);
    if ((await p.locator('#balance-why').textContent()).includes(`check-${k}`)) seen++;
  }
  const still = await over(p, 1000);
  check(seen === 4 && still.draws === 0, `the balance rules changed in a pause: the "why" text shows ${seen} of 4 within a second, and the pause stands (${still.draws} frames drawn)`);
  await p.close();
}

async function resume() {
  const p = await open('?go=1&autoplay=1&seed=3');
  await p.waitForTimeout(4000);
  await p.keyboard.press('KeyP');
  await p.waitForTimeout(4000);
  // the first frames after a pause are frames of play, no longer and no fuller
  const before = await snap(p);
  await p.evaluate(() => { window.__c.log = []; });
  await p.keyboard.press('KeyP');
  await p.waitForTimeout(200);
  if ((await snap(p)).menu) { await p.getByRole('button', { name: 'Resume' }).click(); await p.waitForTimeout(1500); }
  await p.waitForTimeout(500);
  const log = (await p.evaluate(() => window.__c.log)).filter((q) => q.dt > 0).slice(0, 30);
  check(log.length >= 20, `play goes on (${log.length} frames read)`);
  if (log.length) {
    const first = log[0], most = Math.max(...log.slice(1).map((q, i) => q.sim - log[i].sim));
    check(first.sim - before.sim < 0.06, `the first frame plays ${((first.sim - before.sim) * 1000).toFixed(0)} ms, the longest of the next ${(most * 1000).toFixed(0)} ms (no jump)`);
    check(first.parts <= before.parts + 12, `no burst: ${before.parts} particles before, ${first.parts} on the first frame`);
  }
  // a first draw that is slow after standing still (0.2 s, forced): not a jump in play
  await p.keyboard.press('KeyP');
  await p.waitForTimeout(500);
  const slow0 = (await snap(p)).sim;
  await p.evaluate(() => { window.__c.log = []; window.__c.stall = 2; });
  await p.getByRole('button', { name: 'Resume' }).click();
  await p.waitForFunction(() => window.__c.log.filter((q) => q.dt > 0).length > 8, null, { timeout: 10000 });
  const slow = (await p.evaluate(() => window.__c.log)).filter((q) => q.dt > 0), step = Math.max(slow[0].sim - slow0, ...slow.slice(1, 8).map((q, i) => q.sim - slow[i].sim));
  check(step <= 0.051, `two draws of 200 ms on the resume: the longest step of play is ${(step * 1000).toFixed(0)} ms`);
  // away and back while it plays: a main thread that stood still for 0.4 s, then the page's own event
  const jump = await p.evaluate(() => new Promise((done) => {
    const c = window.pokewatch.ctx, t0 = performance.now(), s0 = c.time;
    while (performance.now() - t0 < 400) { /* the time away */ }
    document.dispatchEvent(new Event('visibilitychange'));
    const back = performance.now();
    let n = 0;
    const frame = () => { if (++n < 12) requestAnimationFrame(frame); else done({ play: c.time - s0, wall: (performance.now() - back) / 1000 }); };
    requestAnimationFrame(frame);
  }));
  check(jump.play > 0 && jump.play <= jump.wall + 1 / 30, `the tab shown again in play: ${(jump.play * 1000).toFixed(0)} ms of play in the ${(jump.wall * 1000).toFixed(0)} ms since, none of the 400 ms away`);
  await p.close();
}

/** a gamepad has no event for a press: it is polled on the loop, which runs on in a pause */
async function pad() {
  const p = await open('?go=1&autoplay=1&seed=3', () => {
    window.__pad = Array(17).fill(false);
    navigator.getGamepads = () => [{ id: 'virtual', index: 0, connected: true, mapping: 'standard', timestamp: 0, axes: [0, 0, 0, 0], buttons: window.__pad.map((x) => ({ pressed: x, touched: x, value: x ? 1 : 0 })) }];
  });
  await p.waitForTimeout(3000);
  /** press a button, and the frames of the loop until `done` holds */
  const press = (button, done) => p.evaluate(([i, src]) => new Promise((res) => {
    const ok = new Function(`return (${src})()`); let n = 0; window.__pad[i] = true;
    const look = () => { n++; if (ok() || n > 60) { window.__pad[i] = false; requestAnimationFrame(() => requestAnimationFrame(() => res(ok() ? n : -1))); } else requestAnimationFrame(look); };
    requestAnimationFrame(look);
  }), [button, String(done)]);
  const START = 9, DOWN = 13;
  const paused = await press(START, () => window.pokewatch.ui.activeMenu() === 'screen-pause');
  await p.waitForTimeout(500);
  const still = await over(p, 1500);
  check(paused > 0 && paused <= 3 && still.draws === 0, `the pad's Start pauses after ${paused} frames of the loop, and the pause stands (${still.draws} frames drawn)`);
  const was = await p.evaluate(() => document.activeElement?.textContent);
  await press(DOWN, () => true);
  await p.waitForTimeout(200);
  const now = await p.evaluate(() => document.activeElement?.textContent);
  check(was !== now, `the pad moves through the standing menu (${was} to ${now})`);
  const back = await press(START, () => window.pokewatch.ui.activeMenu() === null);
  const play = await over(p, 1000);
  check(back > 0 && back <= 3 && play.draws >= play.raf - 2 && play.sim > 0.9, `Start plays on after ${back} frames of the loop (${play.draws} of ${play.raf} drawn)`);
  await p.close();
}

async function ended() {
  const p = await open('?go=1&autoplay=1&seed=3');
  await p.waitForTimeout(3000);
  await p.evaluate(() => { window.pokewatch.ctx.rules.hero.respawn = 0; window.pokewatch.damage(99999); });
  await p.waitForFunction(() => window.pokewatch.ctx.state === 'over', null, { timeout: 20000 });
  const settle = await over(p, 1500);
  check(settle.draws >= settle.raf - 2, `a run just ended: its last effects play out (${settle.draws} of ${settle.raf} frames)`);
  await p.waitForTimeout(2500);
  const still = await over(p, 4000);
  check(still.menu === 'screen-end' && still.draws === 0 && still.passes === 0, `the end screen: ${still.draws} frames and ${still.passes} render passes in 4 s (the loop ran ${still.raf})`);
  check(still.parts[0] === still.parts[1], `the end screen makes no particle (${still.parts.join(' to ')})`);
  await p.close();
}

// each on a page of its own, side by side: what is counted is each page's own frames
try { await Promise.all([title(), pause(), why(), resume(), pad(), ended()]); } finally { await b.close(); }
process.exit(fail ? 1 : 0);
