// The HUD's check (tasks HC and HC-P, their "Pass marks"): the game's HUD against the approved mockup, in the five
// scenes that its HUD lab forces, in Chrome's new headless mode.
//   mockup     every element's place and size against docs/tasks/combat-hud/v2.1.html at 1920 × 1080: within 2 px.
//              The status row by its rule: the owner made your badges bigger after the mockup (D77; CHANGED below)
//   screens    16:9, 16:10, 4:3 and 21:9 (and 720p): nothing leaves the screen, the groups, the map's place and the free
//              ground stay clear, no two names touch, no text under 18 px at 1080p, for the scenes and the longest names
//   status     three status effects, one of them one stack away, with a name; two shields with two status effects: no part
//              touches another, the health number, the map's place or the free ground, on the four shapes. And the name over
//              a badge clears it at every value of the panel's badge slider
//   contrast   the lit part of a status ring against the ground on grass, dark and snow: at least 4.5 to 1. The maximum
//              health is printed too (the owner's check, no limit)
//   states     the five states of an action in grey: each pair differs (printed), and the picture to judge by eye
//   signals    each of docs/COMBAT_HUD.md section 5 fired in real time: no more than 3 changes to bright a second
// Prints ok / FAIL lines and exits 1 on a FAIL or a page error. The pictures hold game sprites and the mockup's: write
// them outside the repo.
// usage: node tools/hudsplit.mjs <build dir>/index.html <out dir> [mockup|screens|status|contrast|states|signals]...
import { chromium } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';

const [file0, out, ...only] = process.argv.slice(2);
if (!file0 || !out) { console.log('usage: node tools/hudsplit.mjs <build dir>/index.html <out dir> [mockup|screens|status|contrast|states|signals]...'); process.exit(2); }
const file = path.resolve(file0), want = (k) => !only.length || only.includes(k);
fs.mkdirSync(out, { recursive: true });
const b = await chromium.launch({ headless: true, channel: 'chromium', args: ['--allow-file-access-from-files', '--enable-unsafe-webgpu', '--ignore-gpu-blocklist'] });
let bad = 0;
const say = (ok, line) => { if (!ok) bad++; console.log(`${ok ? 'ok  ' : 'FAIL'} ${line}`); };
/** runs the jobs, at most n at once */
const pool = async (jobs, n) => { const q = jobs.slice(); await Promise.all(Array.from({ length: n }, async () => { while (q.length) await q.shift()(); })); };
const SCENES = ['Ready', 'Pressure', 'Critical', 'Guard', 'Rooted'];

const open = async (w, h, { species = 'charmander', scale = 1, calm = false } = {}) => {
  const p = await b.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: scale, reducedMotion: calm ? 'reduce' : 'no-preference' });
  p.on('console', (m) => { if (m.type() === 'error') say(false, `page error: ${m.text()}`); });
  p.on('pageerror', (e) => say(false, `page error: ${e}`));
  await p.goto(`file://${file}?capture=1&go=1&mode=range&species=${species}&hudlab`);
  await p.waitForFunction(() => window.pokewatch?.ready && !window.pokewatch.loading && window.pokewatch.ctx, null, { timeout: 120000 });
  await p.evaluate(() => document.fonts.ready);
  await step(p, 4); // the corner card's intro is over
  return p;
};
const step = (p, s) => p.evaluate((s) => window.pokewatch.advance(s, { frames: Math.round(s * 60) }), s);
/** waits until every signal that runs in real time is over (a name, which counts the game's time, stays) */
const settle = (p) => p.waitForFunction(() => !document.getAnimations().some((a) => a.effect?.target?.closest?.('.sp')), null, { timeout: 15000 });
/** a scene of the lab, still: its short signals run in real time and are over */
const scene = async (p, i) => { await p.evaluate(() => window.pokewatchHudLab.go({})); await step(p, 1 / 60); await p.evaluate((i) => window.pokewatchHudLab.go({ scene: i + 1 }), i); await step(p, 1); await settle(p); };

// ---------------------------------------------------------------- the elements, by name, in both pages
const RECTS = (sel) => {
  const res = {};
  const put = (name, r) => { if (r && r.width > 0) res[name] = [r.left, r.top, r.width, r.height]; };
  for (const [name, s, each] of sel) {
    const list = [...document.querySelectorAll(s)].filter((e) => e.getClientRects().length);
    if (!each) { if (list[0]) put(name, list[0].getBoundingClientRect()); continue; }
    list.forEach((e, i) => put(`${name} ${i + 1}`, e.getBoundingClientRect()));
  }
  return res;
};
const PAIRS = [
  ['health bar', '#view .rail.hp', '.sp-hp'], ['health fill', '#view .rail.hp i', '.sp-hp i'], ['health mark', '#view .rail.hp em', '.sp-hp em', 1],
  ['health number', '#view .readout b', '.sp-read b'], ['maximum health', '#view .readout span', '.sp-read span'], ['alert', '#view .alert', '.sp-alert'],
  ['stamina bar', '#view .rail.stm', '.sp-st'], ['stamina fill', '#view .rail.stm i', '.sp-st i'], ['stamina mark', '#view .rail.stm em', '.sp-st em', 1],
  ['tile', '#view .move .face', '.sp-act .sp-face', 1], ['icon', '#view .move .sigil', '.sp-act .sp-sigil', 1], ['key cap', '#view .move .key', '.sp-act .sp-key', 1],
  ['name', '#view .move label', '.sp-act .sp-name', 1], ['seconds', '#view .move .face b', '.sp-act .sp-face b', 1], ['cooldown edge', '#view .move .edge rect', '.sp-act .sp-edge rect', 1],
  ['price line', '#view .cost', '.sp-cost', 1], ['Evolve', '#view .evolve', '.sp-evolve'],
];

const EXTRAS = ([name, shield, divider]) => {
  const res = {}, put = (k, e) => { if (e?.getClientRects().length) { const r = e.getBoundingClientRect(); res[k] = [r.left, r.top, r.width, r.height]; } };
  put('name over a badge', document.querySelector(name));
  document.querySelectorAll(shield).forEach((e, i) => put(`shield part ${i + 1}`, e));
  const d = document.querySelector(divider), s = d && getComputedStyle(d, '::after');
  if (s && s.content !== 'none') { const r = d.getBoundingClientRect(); res.divider = [r.right - parseFloat(s.right), r.top + parseFloat(s.top), parseFloat(s.width), parseFloat(s.height)]; }
  return res;
};

/** the two values of the status row that differ from the approved mockup (D77): the mockup's and the game's, in px */
const CHANGED = { badge: [34, 42], pitch: [52, 64] };
/** where the mockup's status row stands with the game's two values: its places spread with the distance, its parts grow
 *  with the badge, and its middle rises by half of what the badge grew. Fixed whatever the badge: the band round a shield's
 *  time bar (2 px past the bar, 8 px tall), the name's own size, and its 5.5 px over the badge at its largest. `mid`: the
 *  middle of the health bar (across) and of the mockup's row (down) */
const byRule = (A, mid) => {
  const [b0, b1] = CHANGED.badge, [p0, p1] = CHANGED.pitch, k = b1 / b0, x = (v) => mid[0] + (v - mid[0]) * (p1 / p0), y = mid[1] - (b1 - b0) / 2, out = {};
  for (const [name, v] of Object.entries(A)) {
    if (/^status \d+ width$/.test(name)) out[name] = [v[0] * k];
    else if (/^status/.test(name)) out[name] = [x(v[0]), y + (v[1] - mid[1]) * k];
    else if (/^shield/.test(name)) { const edge = v[3] < 9 ? 2 : 0, w = (v[2] - 2 * edge) * k + 2 * edge; out[name] = [x(v[0] + v[2] / 2) - w / 2, y + (v[1] + edge - mid[1]) * k - edge, w, edge ? v[3] : v[3] * k]; }
    else if (name === 'name over a badge') out[name] = [x(v[0] + v[2] / 2) - v[2] / 2, y - ((mid[1] - v[1] - v[3] - 5.5) * k + 5.5) - v[3], v[2], v[3]];
    else out[name] = v;
  }
  return out;
};

const mockup = async () => {
  const m = await b.newPage({ viewport: { width: 1920, height: 1080 } });
  await m.goto('file://' + path.resolve('docs/tasks/combat-hud/v2.1.html'));
  await m.waitForTimeout(1200);
  await m.evaluate(() => { document.getElementById('pin').checked = true; document.getElementById('over').checked = false; document.getElementById('focus').click(); });
  const p = await open(1920, 1080);
  let worst = 0, n = 0, where = '';
  for (let i = 0; i < SCENES.length; i++) {
    // eslint-disable-next-line no-undef
    await m.evaluate((i) => choose(i), i);
    await m.waitForTimeout(120);
    await scene(p, i);
    let A = await m.evaluate(RECTS, PAIRS.map(([k, a, , e]) => [k, a, e])); const B = await p.evaluate(RECTS, PAIRS.map(([k, , g, e]) => [k, g, e]));
    // the status row: the middle and the width of each badge's ring. A badge one stack away stands at 115 % by rule
    // (docs/COMBAT_HUD.md section 5), which a still of the mockup does not show: its middle is compared
    const ring = (sel) => [...document.querySelectorAll(sel)].filter((e) => e.getClientRects().length).map((e) => { const r = e.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2, r.width]; });
    const ra = await m.evaluate(ring, '#view .badges g > circle:nth-of-type(2)'), rb = await p.evaluate(ring, '.sp-badge[data-status]:not([data-status^=shield]) circle:nth-of-type(2)');
    ra.forEach((r, k) => { A[`status ${k + 1}`] = [r[0], r[1]]; if (rb[k]) B[`status ${k + 1}`] = [rb[k][0], rb[k][1]]; if (rb[k] && Math.abs(rb[k][2] / (r[2] * CHANGED.badge[1] / CHANGED.badge[0]) - 1.15) > 0.02) { A[`status ${k + 1} width`] = [r[2]]; B[`status ${k + 1} width`] = [rb[k][2]]; } });
    // the name over a badge, the shields (the shape and its time bar's band) and the divider, each found by its own mark
    Object.assign(A, await m.evaluate(EXTRAS, ['#view .briefName rect', '#view .badges path[fill="rgba(14,18,30,.9)"], #view .badges rect[height="8"]', '#view .smallMove:nth-child(2)']));
    Object.assign(B, await p.evaluate(EXTRAS, ['.sp-pill', '.sp-badge[data-status^=shield] path[fill="rgba(14,18,30,.9)"], .sp-badge[data-status^=shield] rect[height="8"]', '.sp-divide']));
    const bar = A['health bar'];
    A = byRule(A, [bar[0] + bar[2] / 2, bar[1] - 34]);
    if (rb.length !== ra.length) say(false, `${SCENES[i]}: ${rb.length} status effects, the mockup has ${ra.length}`);
    const off = [];
    for (const k of new Set([...Object.keys(A), ...Object.keys(B)])) {
      if (!A[k] || !B[k]) { off.push(`${k} only in ${A[k] ? 'the mockup' : 'the game'}`); continue; }
      const d = Math.max(...A[k].map((v, j) => Math.abs(v - B[k][j])));
      n++; if (d > worst) { worst = d; where = `${SCENES[i]}, ${k}`; }
      if (d > 2) off.push(`${k} ${d.toFixed(1)} px (mockup ${A[k].map((v) => v.toFixed(1))}, game ${B[k].map((v) => v.toFixed(1))})`);
    }
    say(!off.length, `mockup, ${SCENES[i]}: ${off.length ? off.join('; ') : `every element within 2 px`}`);
    await m.screenshot({ path: `${out}/${i + 1}-${SCENES[i]}-mockup.png` });
    await p.screenshot({ path: `${out}/${i + 1}-${SCENES[i]}-game.png` });
  }
  console.log(`     ${n} elements compared, the largest difference ${worst.toFixed(2)} px (${where})`);
  await m.close(); await p.close();
};

const screens = async () => {
  // the scenes, and the kits whose names are longest or whose slots are fewest
  const HEROES = ['charmander', 'corviknight', 'tauros'];
  const SHAPES = [['16:9', 1920, 1080], ['16:10', 1728, 1080], ['4:3', 1440, 1080], ['21:9', 2520, 1080], ['720p', 1280, 720]];
  await pool(SHAPES.flatMap((s) => HEROES.map((species) => async () => {
      const [name, w, h] = s;
      const p = await open(w, h, { species });
      const off = [];
      for (let i = 0; i <= SCENES.length; i++) {
        if (i === SCENES.length) { await p.evaluate(() => window.pokewatchHudLab.go({ low: 1, status: 4 })); await step(p, 1); await settle(p); } else if (species === 'charmander') await scene(p, i); else continue;
        const at = i === SCENES.length ? 'its own kit' : SCENES[i];
        const R = await p.evaluate(() => {
          const zoom = document.querySelector('.sp-view').getBoundingClientRect().height / 1080, box = (e) => { const r = e.getBoundingClientRect(); return [r.left, r.top, r.right, r.bottom]; };
          const seen = (s) => [...document.querySelectorAll(s)].filter((e) => e.getClientRects().length && e.textContent !== undefined);
          const texts = seen('.sp-read b, .sp-read span, .sp-alert, .sp-key, .sp-name, .sp-pill, .sp-evolve, .sp-face b').map((e) => { let k = 1; for (let q = e; q && !q.classList.contains('sp-view'); q = q.parentElement) { const t = getComputedStyle(q).transform; if (t !== 'none') k *= new DOMMatrix(t).d; } return [e.textContent, parseFloat(getComputedStyle(e).fontSize) * k]; });
          const M = window.pokewatchHudLab.map, H = window.innerHeight;
          return { zoom, texts, names: seen('.sp-name').map((e) => [e.textContent, ...box(e)]), all: seen('.sp-health *, .sp-acts *').filter((e) => !e.closest('.sp-status svg') || e.tagName === 'circle').map((e) => [e.className.baseVal ?? e.className, ...box(e)]),
            left: Math.max(...seen('.sp-hp, .sp-status circle').map((e) => box(e)[2])), right: Math.min(...seen('.sp-face, .sp-name, .sp-st, .sp-cost').map((e) => box(e)[0])),
            survival: seen('.sp-health *').map(box), map: M && [M.left * zoom, H - (M.bottom + M.size) * zoom, (M.left + M.size) * zoom, H - M.bottom * zoom], w: window.innerWidth, h: H };
        });
        const clear = 206 * R.zoom;
        for (const [c, l, t, r, bot] of R.all) if (l < -0.5 || t < 0 || r > R.w + 0.5 || bot > R.h + 0.5) off.push(`${at}: ${c || 'a part'} leaves the screen (${[l, t, r, bot].map((v) => v.toFixed(0))})`);
        for (const [t, s] of R.texts) if (s < 17.99) off.push(`${at}: "${t}" is ${s.toFixed(1)} px`);
        for (let k = 1; k < R.names.length; k++) { const gap = R.names[k][1] - R.names[k - 1][3]; if (gap < 1) off.push(`${at}: "${R.names[k - 1][0]}" and "${R.names[k][0]}" are ${gap.toFixed(1)} px apart`); }
        if (R.w / 2 - R.left < clear - 1.5 || R.right - R.w / 2 < clear - 1.5) off.push(`${at}: the free ground is ${(R.w / 2 - R.left).toFixed(0)} and ${(R.right - R.w / 2).toFixed(0)} px, not ${clear.toFixed(0)}`);
        const X = R.map; if (!X || X[0] < 0 || X[1] < 0) off.push(`${at}: no place for the map`); else for (const q of R.survival) if (q[2] > q[0] && q[0] < X[2] && q[2] > X[0] && q[1] < X[3] && q[3] > X[1]) { off.push(`${at}: the map's place meets the health group`); break; }
      }
      await p.screenshot({ path: `${out}/screen-${name.replace(':', 'x')}-${species}.png` });
      say(!off.length, `screen ${name}, ${species}: ${off.length ? [...new Set(off)].slice(0, 6).join('; ') : 'inside, clear, no names touch, text 18 px or more'}`);
      await p.close();
  })), 3);
};

/** in the page: a drawn shape's box with its line's width, which the browser's own box leaves out */
const INKED = `(e) => { const r = e.getBoundingClientRect(), b = e.getBBox(), s = getComputedStyle(e), w = s.stroke === 'none' ? 0 : (parseFloat(s.strokeWidth) / 2) * (b.width ? r.width / b.width : r.height / b.height); return [r.left - w, r.top - w, r.right + w, r.bottom + w]; }`;

const status = async () => {
  const SHAPES = [['16:9', 1920, 1080], ['16:10', 1728, 1080], ['4:3', 1440, 1080], ['21:9', 2520, 1080]];
  /** every part of the row as drawn, and what it must not touch */
  const READ = (inked) => {
    const ink = (0, eval)(inked), box = (e) => { const r = e.getBoundingClientRect(); return [r.left, r.top, r.right, r.bottom]; }, seen = (e) => e && e.getClientRects().length, H = innerHeight, zoom = document.querySelector('.sp-view').getBoundingClientRect().height / 1080;
    const union = (l) => l.reduce((a, b) => [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[2], b[2]), Math.max(a[3], b[3])]);
    const parts = [...document.querySelectorAll('.sp-badge[data-status]')].map((e) => [e.dataset.status, union([...e.querySelectorAll('circle, path, rect')].map(ink))]);
    const pill = document.querySelector('.sp-pill'), M = window.pokewatchHudLab.map;
    return { parts, name: seen(pill) ? [pill.textContent, box(pill)] : null, others: [['the health bar', box(document.querySelector('.sp-hp'))], ['the health number', box(document.querySelector('.sp-read b'))], ['maximum health', box(document.querySelector('.sp-read span'))],
      ["the map's place", [M.left * zoom, H - (M.bottom + M.size) * zoom, (M.left + M.size) * zoom, H - M.bottom * zoom]], ['the free ground', [innerWidth / 2 - 206 * zoom, 0, innerWidth / 2 + 206 * zoom, H]]] };
  };
  /** the room between two boxes; negative: they meet */
  const room = (a, c) => Math.max(a[0] - c[2], c[0] - a[2], a[1] - c[3], c[1] - a[3]);
  const row = async (p, from, to, off, at) => {
    await p.evaluate((from) => window.pokewatchHudLab.go(from), from); await step(p, 3); await settle(p); // the name is gone
    await p.evaluate((to) => window.pokewatchHudLab.go(to), to); await step(p, 1 / 60); await settle(p);
    let least = [Infinity, ''], name = null;
    // over one breath of a badge that is one stack away
    for (let i = 0; i < 12; i++) {
      const R = await p.evaluate(READ, INKED), all = [...R.parts, ...(R.name ? [[`the name "${R.name[0]}"`, R.name[1]]] : [])];
      name ??= R.name?.[0] ?? null;
      for (let a = 0; a < all.length; a++) for (const [n, q] of [...all.slice(a + 1), ...R.others]) { const d = room(all[a][1], q); if (d < least[0]) least = [d, `${all[a][0]} and ${n}`]; }
      await step(p, 1 / 12);
    }
    if (least[0] <= 0) off.push(`${at}: ${least[1]} meet (${least[0].toFixed(1)} px)`);
    if (!name) off.push(`${at}: no name showed`);
    return `${at} ${least[0].toFixed(1)} px (${least[1]})`;
  };
  await pool(SHAPES.map(([shape, w, h]) => async () => {
    const p = await open(w, h), off = [], res = [];
    res.push(await row(p, { status: 1 }, { status: 2 }, off, 'one stack away'));
    await p.screenshot({ path: `${out}/status-${shape.replace(':', 'x')}-near.png` });
    res.push(await row(p, { status: 3 }, { status: 4 }, off, 'two shields'));
    await p.screenshot({ path: `${out}/status-${shape.replace(':', 'x')}-shields.png` });
    say(!off.length, `status row ${shape}: ${off.length ? off.join('; ') : `nothing touches; the least room: ${res.join(', ')}`}`);
    await p.close();
  }), 2);
  // the slider: the name and the badge under it, at every size
  const p = await open(1920, 1080);
  let least = [Infinity, 0];
  for (let size = 20; size <= 60; size++) {
    await p.evaluate((v) => { window.pokewatchHudLab.tune('Badge size (px)', v); window.pokewatchHudLab.go({ status: 1 }); }, size); await step(p, 1 / 60);
    await p.evaluate(() => window.pokewatchHudLab.go({ status: 2 })); await step(p, 1 / 60); await settle(p);
    // a quarter of a breath on, the badge is at its largest
    await step(p, 14 / 60);
    const d = await p.evaluate((inked) => { const ink = (0, eval)(inked), up = Math.min(...[...document.querySelectorAll('.sp-badge[data-status=stun]')].flatMap((e) => [...e.querySelectorAll('circle, path, rect')]).map((e) => ink(e)[1])), n = document.querySelector('.sp-pill').getBoundingClientRect(); return n.height ? up - n.bottom : -Infinity; }, INKED);
    if (d < least[0]) least = [d, size];
  }
  say(least[0] > 0, `the name over a badge at 20 to 60 px: at least ${least[0].toFixed(1)} px of room (at ${least[1]} px)`);
  await p.close();
};

/** the pixels of a screenshot, read in the page itself */
const pixels = async (p, clip) => {
  const png = (await p.screenshot({ clip })).toString('base64');
  return p.evaluate(async (png) => { const im = new Image(); im.src = 'data:image/png;base64,' + png; await im.decode(); const c = document.createElement('canvas'); c.width = im.width; c.height = im.height; const x = c.getContext('2d'); x.drawImage(im, 0, 0); return { w: im.width, h: im.height, d: Array.from(x.getImageData(0, 0, im.width, im.height).data) }; }, png);
};
const lum = (r, g, bl) => { const f = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(bl); };
const ratio = (a, c) => (Math.max(a, c) + 0.05) / (Math.min(a, c) + 0.05);
const GROUNDS = { grass: '#8fc66c', dark: '#24392a', snow: '#f0f5fc' };
/** the HUD alone over one flat colour */
const over = (p, colour) => p.evaluate((colour) => { for (const e of document.querySelectorAll('canvas')) e.style.visibility = 'hidden'; document.documentElement.style.background = document.body.style.background = colour; for (const e of document.querySelectorAll('#ui, #hud')) e.style.background = 'none'; document.getElementById('hudlab').style.display = 'none'; }, colour);

const contrast = async () => {
  const K = 4, p = await open(1920, 1080, { scale: K, calm: true });
  await p.evaluate(() => window.pokewatchHudLab.go({ status: 3 }));
  await step(p, 1); await settle(p);
  for (const [name, colour] of Object.entries(GROUNDS)) {
    await over(p, colour);
    // the picture stands over the colour, or the reading is of something else
    const bare = await pixels(p, { x: 960, y: 700, width: 1, height: 1 }), hex = '#' + bare.d.slice(0, 3).map((v) => v.toString(16).padStart(2, '0')).join('');
    if (hex !== colour) { say(false, `contrast on ${name}: the ground is ${hex}, not ${colour}`); continue; }
    const rings = await p.evaluate(() => [...document.querySelectorAll('.sp-badge[data-status]')].map((e) => { const r = e.querySelector('circle').getBoundingClientRect(); return [e.dataset.status, r.left + r.width / 2, r.top + r.height / 2, Number(e.querySelector('svg').getAttribute('width')) / 2]; }));
    const res = [];
    for (const [id, x, y, r0] of rings) {
      const R = Math.ceil(r0 * 1.4), I = await pixels(p, { x: x - R, y: y - R, width: 2 * R, height: 2 * R }), at = (r, a) => { const i = (Math.round((R + r * Math.sin(a)) * K) + Math.round((R - r * Math.cos(a)) * K) * I.w) * 4; return lum(I.d[i], I.d[i + 1], I.d[i + 2]); };
      // the lit part starts at the top; the band is what the eye sees beside it, outside the ring
      res.push([id, ratio(at(r0, 0.35), at(r0 * 1.19, 0.35))]);
    }
    const least = Math.min(...res.map((r) => r[1]));
    say(least >= 4.5, `contrast on ${name}: ${res.map(([id, r]) => `${id} ${r.toFixed(1)}`).join(', ')} (at least 4.5)`);
    for (const shaded of [false, true]) {
      await p.evaluate((on) => document.querySelector('.sp-view').classList.toggle('shaded', on), shaded);
      const r = await p.evaluate(() => { const q = document.querySelector('.sp-read span').getBoundingClientRect(); return { x: q.left - 2, y: q.top - 2, width: q.width + 4, height: q.height + 4 }; });
      const I = await pixels(p, r), L = []; for (let i = 0; i < I.d.length; i += 4) L.push(lum(I.d[i], I.d[i + 1], I.d[i + 2]));
      // the letters' brightest against what stands right beside them: every pixel within 2 px of a letter that is not one
      const top = L.slice().sort((x, y) => y - x)[Math.floor(L.length * 0.01)], letter = L.map((v, i) => { const c = i % I.w, q = i * 4; return I.d[q] > 225 && I.d[q + 1] > 225 && I.d[q + 2] > 225 ? c >= 0 : false; }), near = [], reach = 2 * K;
      for (let y = reach; y < I.h - reach; y += 2) for (let x = reach; x < I.w - reach; x += 2) { const i = y * I.w + x; if (letter[i]) continue; if (letter[i - reach] || letter[i + reach] || letter[i - reach * I.w] || letter[i + reach * I.w]) near.push(L[i]); }
      near.sort((x, y) => x - y);
      console.log(`     maximum health on ${name}${shaded ? ', darker shadow' : ''}: ${near.length ? ratio(top, near[Math.floor(near.length / 2)]).toFixed(1) : 'not read'} to 1 (the owner's check)`);
    }
    await p.evaluate(() => document.querySelector('.sp-view').classList.remove('shaded'));
    await p.screenshot({ path: `${out}/ground-${name}.png`, clip: { x: 400, y: 860, width: 1300, height: 220 } });
  }
  await p.close();
};

const states = async () => {
  // one move in the five states, over grass, in grey: the mean difference of the tile, its key cap and its price line
  const K = 2, p = await open(1920, 1080, { scale: K, calm: true });
  await over(p, GROUNDS.grass);
  const kit = { kit: ['a', 'b', 'c'].map(() => ({ name: 'Ember', art: 'ember', colour: '#ff9c59' })), effects: [], shields: [], evolve: false };
  const prices = { dash: 4, guard: 4, moves: [3, 3, 3] }, rich = { value: 12, max: 12 }, broke = { value: 2, max: 12 }, off = [null, null, null, null, null], cool = [null, null, ...[0, 0, 0].map(() => ({ gone: 0.4, seconds: 6 }))], quick = [null, null, ...[0, 0, 0].map(() => ({ gone: 0.4, seconds: 0.9 }))];
  const STATES = { ready: { stamina: rich, states: ['ready', 'ready', 'ready', 'ready', 'ready'] }, cooling: { stamina: rich, cooling: cool, states: off }, 'fast cooldown': { stamina: rich, cooling: quick, states: off }, 'cannot pay': { stamina: broke, states: off, cooling: [null, null, null, null, null] }, 'cooling, cannot pay': { stamina: broke, cooling: cool, states: off }, locked: { stamina: rich, states: ['locked', 'locked', 'locked', 'locked', 'locked'] }, 'in use': { stamina: rich, states: ['use', 'use', 'use', 'use', 'use'] } };
  const shots = {};
  for (const [name, f] of Object.entries(STATES)) {
    await p.evaluate((f) => window.pokewatchHudLab.force(f), { ...kit, prices, ...f });
    await step(p, 1); await settle(p);
    const r = await p.evaluate(() => { const q = document.querySelectorAll('.sp-move')[1].getBoundingClientRect(); return { x: q.left, y: q.top - 4, width: q.width, height: q.height + 30 }; });
    shots[name] = await pixels(p, r);
    shots[name].png = (await p.screenshot({ clip: r })).toString('base64');
  }
  const names = Object.keys(shots), grey = names.map((k) => { const g = []; for (let i = 0; i < shots[k].d.length; i += 4) g.push(0.299 * shots[k].d[i] + 0.587 * shots[k].d[i + 1] + 0.114 * shots[k].d[i + 2]); return g; });
  let least = [Infinity, ''];
  // the share of the tile's pixels whose grey changes by more than an eighth of the scale
  for (let i = 0; i < names.length; i++) for (let j = i + 1; j < names.length; j++) { let n = 0; for (let k = 0; k < grey[i].length; k++) if (Math.abs(grey[i][k] - grey[j][k]) > 32) n++; const s = n / grey[i].length; if (s < least[0]) least = [s, `${names[i]} / ${names[j]}`]; }
  say(least[0] > 0.01, `states in grey: the two most alike are ${least[1]}, ${(least[0] * 100).toFixed(1)} % of the pixels differ`);
  const s = await b.newPage({ viewport: { width: 130 * names.length, height: 190 } });
  await s.setContent(`<body style="margin:0;display:flex;font:13px sans-serif;background:#ddd">${names.map((k) => `<div style="width:130px;text-align:center"><img style="filter:grayscale(1);width:100px;margin:8px" src="data:image/png;base64,${shots[k].png}"><br>${k}</div>`).join('')}</body>`);
  await s.screenshot({ path: `${out}/states-grey.png` });
  await s.close(); await p.close();
};

const signals = async () => {
  // each signal's own animations as the page plays them: how often its light rises within one second
  const p = await open(1920, 1080);
  const F = { hp: { value: 200, max: 208 }, stamina: { value: 12, max: 12 }, prices: { dash: 4, guard: 4, moves: [0, 0, 0] }, effects: [], shields: [], evolve: false };
  const stun = (n, left = null) => ({ id: 'stun', name: 'Stun', colour: '#ffd84a', stacks: n, of: n === null ? 0 : 5, left, next: false });
  const go = async (f) => { await p.evaluate((f) => window.pokewatchHudLab.force(f), { ...F, ...f }); await step(p, 1 / 60); };
  const watch = async (name, before, after, press) => {
    await go(before); await settle(p);
    // the change and the reading in one call: a short signal cannot end in between on a busy machine
    const A = await p.evaluate(({ f, press }) => {
      if (f) { window.pokewatchHudLab.force(f); window.pokewatch.advance(1 / 60, { frames: 1 }); }
      if (press) window.pokewatchHudLab.press({ dash: true, guard: false });
      return document.getAnimations().filter((a) => a.effect?.target?.closest?.('.sp')).map((a) => { const t = a.effect.getComputedTiming(), light = a.effect.getKeyframes().filter((k) => /brightness\((?!1\))/.test(k.filter ?? '')).length; return { ms: t.activeDuration, rises: light * t.iterations, on: a.effect.target.className }; });
    }, { f: after && { ...F, ...after }, press: !!press });
    const rate = Math.max(0, ...A.map((a) => a.rises / Math.max(1, a.ms / 1000)));
    say(A.length > 0 && rate <= 3, `signal, ${name}: ${A.length ? A.map((a) => `${a.on} ${a.ms.toFixed(0)} ms, ${a.rises} flash(es)`).join('; ') : 'nothing moved'}`);
  };
  await watch('a hit of 10 %', {}, { hp: { value: 179, max: 208 } });
  await watch('health turns critical', {}, { hp: { value: 40, max: 208 } });
  await watch('a dash refused', { stamina: { value: 2, max: 12 } }, null, true);
  await watch('enough stamina again', { stamina: { value: 2, max: 12 } }, { stamina: { value: 5, max: 12 } });
  await watch('a stack arrives', { effects: [stun(1)] }, { effects: [stun(2)] });
  await watch('a trigger', { effects: [stun(4)] }, { effects: [stun(null, 1)] });
  await p.close();
  const q = await open(1920, 1080, { calm: true });
  await q.evaluate((F) => window.pokewatchHudLab.force(F), F); await step(q, 1 / 60);
  await q.evaluate((F) => window.pokewatchHudLab.force({ ...F, hp: { value: 30, max: 208 } }), F); await step(q, 1 / 60);
  const still = await q.evaluate(() => ({ n: document.getAnimations().filter((a) => a.effect?.target?.closest?.('.sp')).length, low: !!document.querySelector('.sp-view.low .sp-alert') }));
  say(still.n === 0 && still.low, `reduced motion: ${still.n} animations, the critical state ${still.low ? 'shows' : 'does not show'}`);
  await q.close();
};

/** the sections side by side, a few pages at a time: no reading here is a time */
const sections = { mockup, screens, status, contrast, states, signals };
await Promise.all(Object.keys(sections).filter(want).map((k) => sections[k]().catch((e) => say(false, `${k}: ${e}`))));
await b.close();
console.log(bad ? `${bad} FAIL` : 'all ok');
process.exit(bad ? 1 : 0);
