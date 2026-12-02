// The browser tools never open a window unless asked (testing audit, 2026-12-02; docs/TESTING.md "Browsers"). A headed
// Chromium on macOS takes focus and pulls the owner's Space, and gates and capture tools run it many times per task. So
// every Chromium launch in the repository is headless; a tool may offer a visible window only behind its own --headed
// flag, and a tool that needs the real GPU (WebGPU) uses Chrome's new headless mode (channel 'chromium'), since
// Playwright's default headless shell has no GPU. A text scan: nothing is launched here.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..');
const DIRS = ['tools', 'scripts', 'tests/browser'];
const EXT = /\.(mjs|js|ts|py)$/;

function files(dir: string): string[] {
  const abs = path.join(root, dir);
  if (!fs.existsSync(abs)) return [];
  return fs.readdirSync(abs, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? files(path.join(dir, e.name)) : EXT.test(e.name) ? [path.join(dir, e.name)] : []);
}

/** each launch call's argument text: from `chromium.launch(` to its closing parenthesis */
function launches(src: string): string[] {
  const out: string[] = [];
  for (let i = src.indexOf('chromium.launch('); i >= 0; i = src.indexOf('chromium.launch(', i + 1)) {
    let depth = 0, j = i + 'chromium.launch'.length;
    for (; j < src.length; j++) { if (src[j] === '(') depth++; else if (src[j] === ')' && --depth === 0) break; }
    out.push(src.slice(i, j + 1));
  }
  return out;
}

const SOURCES = DIRS.flatMap(files).filter((f) => f !== 'tests/headless.test.ts').map((f) => ({ f, src: fs.readFileSync(path.join(root, f), 'utf8') }));

test('headless: the scan finds the browser tools (a moved folder would make it pass by finding nothing)', () => {
  const found = SOURCES.filter((s) => launches(s.src).length).map((s) => s.f);
  for (const f of ['tools/cap.mjs', 'tools/three-signal.mjs', 'tools/range3d.mjs', 'tests/browser/range.py']) assert.ok(found.includes(f), `${f} launches Chromium`);
});

test('headless: no Chromium launch is headed by default; a visible window only behind the tool\'s own --headed flag', () => {
  const bad: string[] = [];
  for (const { f, src } of SOURCES) for (const call of launches(src)) {
    if (/headless\s*[:=]\s*(false|False)\b/.test(call)) bad.push(`${f}: headless false`);
    else if (/headless/.test(call) && !/headless\s*[:=]\s*(true|True)\b/.test(call) && !src.includes("'--headed'")) bad.push(`${f}: headless set from something other than a --headed flag`);
  }
  assert.deepEqual(bad, [], 'open a window only on request: headless: !argv.includes(\'--headed\') (docs/TESTING.md "Browsers")');
});

test('headless: a tool that asks for WebGPU launches Chrome\'s new headless mode (the headless shell has no GPU)', () => {
  const bad = SOURCES.filter(({ src }) => src.includes('--enable-unsafe-webgpu'))
    .flatMap(({ f, src }) => launches(src).filter((call) => !/channel\s*[:=]\s*['"]chromium['"]/.test(call)).map(() => f));
  assert.deepEqual(bad, [], "add channel: 'chromium' to the launch");
});
