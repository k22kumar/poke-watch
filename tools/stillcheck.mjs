// A screen that stands still is not drawn again (task QM8, docs/LOAD_AUDIT.md findings 13 and 14; docs/RENDER3D.md "A
// screen that stands still"). Plays the built page in Chrome's new headless mode and counts what it draws: the title with
// and without the focus, play, a pause and everything that must still redraw one, the resume, the tab shown again, and a
// run that has ended.
//   node tools/stillcheck.mjs <build dir>
// Last, alone, the title and a match on a display of 144 Hz.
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

/** the scene's picture, to be compared byte for byte. The HUD and the menus are left out: a resize lays them out again, and
 *  the browser then paints the move tiles a little differently on some pages (docs/tasks/QM8.md "Measured") */
const scene = (p) => p.screenshot({ style: '#ui { opacity: 0 !important; }' });
/** the backdrop's turn, rad/s (src/main.ts BACKDROP_TURN) */
const TURN = 0.08;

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

/** a display of 144 Hz, which headless Chrome does not have: the page's animation frames come from a timer on that grid */
async function fast() {
  const HZ = 144;
  const p = await open('', `(${(hz) => {
    let q = new Map(), id = 0, k = 0;
    window.requestAnimationFrame = (f) => { q.set(++id, f); return id; };
    window.cancelAnimationFrame = (i) => { q.delete(i); };
    const t0 = performance.now(), chan = new MessageChannel();
    const tick = () => {
      const n = Math.floor((performance.now() - t0) * hz / 1000);
      if (n > k) { k = n; const run = q; q = new Map(); for (const f of run.values()) f(t0 + k * 1000 / hz); }
      setTimeout(() => chan.port2.postMessage(0), 1);
    };
    chan.port1.onmessage = tick; tick();
  }})(${HZ})`);
  await p.waitForTimeout(500);
  const rate = (o) => o.draws / o.s, loop = (o) => o.raf / o.s;
  const on = await over(p, 4000);
  check(loop(on) > 100 && rate(on) <= 61 && rate(on) >= 55, `at ${loop(on).toFixed(0)} Hz the title with the focus: ${rate(on).toFixed(1)} frames a second`);
  check(Math.abs(on.turn / TURN - 1) < 0.03, `its backdrop turns at ${on.turn.toFixed(4)} rad/s (${TURN})`);
  await p.evaluate(() => { document.hasFocus = () => false; });
  const off = await over(p, 4000);
  check(rate(off) <= 31 && rate(off) >= 27, `without the focus: ${rate(off).toFixed(1)} frames a second of ${loop(off).toFixed(0)}`);
  check(Math.abs(off.turn / TURN - 1) < 0.03, `its backdrop turns at ${off.turn.toFixed(4)} rad/s`);
  // a resize clears the canvas: the very next frame draws it, or the title would blink
  const late = await p.evaluate(() => new Promise((done) => {
    let n = 0, bad = 0;
    const go = () => { if (n++ === 20) { done(bad); return; } const d = window.__c.draws; window.dispatchEvent(new Event('resize')); requestAnimationFrame(() => { if (window.__c.draws === d) bad++; setTimeout(go, 13); }); };
    requestAnimationFrame(go);
  }));
  check(late === 0, `a resized title is drawn on the next frame (${20 - late} of 20)`);
  await p.evaluate(() => { delete document.hasFocus; });
  // a match, through the menus
  await p.locator('.title-actions button', { hasText: 'Play' }).first().click();
  await p.locator('.mon.hero[aria-label^="Charmander,"]').first().click();
  const pick = await over(p, 1500);
  check(rate(pick) <= 62, `the hero pick, over the same backdrop: ${rate(pick).toFixed(1)} frames a second`);
  await p.locator('.select-actions button', { hasText: 'Start' }).first().click();
  await p.waitForFunction(() => window.pokewatch.ctx && !window.pokewatch.loading && window.pokewatch.ctx.time > 0.5, null, { timeout: 60000 });
  const play = await over(p, 3000);
  check(play.sim > 2.5 && play.draws >= play.raf - 2 && loop(play) > 100, `a match started from it: every frame (${rate(play).toFixed(1)} of ${loop(play).toFixed(1)} a second)`);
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
  const one = await scene(p);
  await p.waitForTimeout(1500);
  check(one.equals(await scene(p)), 'the paused picture does not change');
  await redraws(p, 'pokewatch.redraw()', () => p.evaluate(() => window.pokewatch.redraw()));
  check(one.equals(await scene(p)), 'and drawn again it is the same picture, to the pixel');

  await redraws(p, 'a resized window', () => p.setViewportSize({ width: 1000, height: 640 }));
  const small = await spread(p, await p.screenshot());
  check(small.w === 1000 && small.h === 640 && small.sd > 8, `the picture fills the new size (${small.w} x ${small.h}, spread ${small.sd.toFixed(1)})`);
  await redraws(p, 'the old size again', () => p.setViewportSize({ width: 1280, height: 720 }));
  await quiet(p);
  check(one.equals(await scene(p)), 'back at the old size it is the first picture again, to the pixel');

  await p.getByRole('button', { name: 'Settings' }).click();
  await p.waitForTimeout(400);
  const fov0 = (await snap(p)).fov;
  await redraws(p, 'the field of view set in Settings', () => p.getByRole('radiogroup', { name: 'Field of view' }).getByRole('radio', { name: 'Wide' }).click());
  const fov1 = (await snap(p)).fov;
  check(fov1 !== fov0, `the picture took the setting (${fov0.toFixed(3)} to ${fov1.toFixed(3)} rad)`);
  await p.keyboard.press('Escape');
  await p.waitForTimeout(400);
  check(!one.equals(await scene(p)), 'and with it the picture is another one (so the comparison sees a change)');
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
try { await Promise.all([title(), pause(), why(), resume(), pad(), ended()]); await fast(); } finally { await b.close(); }
process.exit(fail ? 1 : 0);
