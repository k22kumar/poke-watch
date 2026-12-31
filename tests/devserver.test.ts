// The dev server's rules (task QM3, scripts/dev.mjs): only the page asks for a build, and a build that changes nothing
// writes nothing. Headless: a small folder over HTTP on a free port, no esbuild.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import type { AddressInfo } from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { devServer } from '../scripts/lib/devserve.mjs';
import { diskOutput, memoryOutput } from '../scripts/lib/output.mjs';
import { writeChanged } from '../scripts/lib/writechanged.mjs';

const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'pw-dev-'));

test('dev server: only a request for the page asks for a build, and the page waits for it', async (t) => {
  const top = tmp(), dir = path.join(top, 'dist');
  t.after(() => fs.rmSync(top, { recursive: true, force: true }));
  fs.mkdirSync(path.join(dir, 'art'), { recursive: true });
  fs.writeFileSync(path.join(top, 'secret.txt'), 'outside');
  fs.writeFileSync(path.join(dir, 'balance.txt'), 'one');
  fs.writeFileSync(path.join(dir, 'art/a.wasm'), 'wasm');
  let builds = 0, fail = '';
  const server = devServer(dir, async () => {
    builds++;
    await new Promise((r) => setTimeout(r, 20));
    if (fail) throw new Error(fail);
    fs.writeFileSync(path.join(dir, 'index.html'), `build ${builds}`);
  });
  await new Promise<void>((ok) => server.listen(0, '127.0.0.1', ok));
  t.after(() => { server.closeAllConnections(); server.close(); });
  const get = async (p: string) => { const r = await fetch(`http://127.0.0.1:${(server.address() as AddressInfo).port}/${p}`); return { status: r.status, type: r.headers.get('content-type'), text: await r.text() }; };

  for (let i = 0; i < 5; i++) assert.equal((await get(`balance.txt?t=${i}`)).text, 'one');
  fs.writeFileSync(path.join(dir, 'balance.txt'), 'two');
  assert.equal((await get('balance.txt')).text, 'two', 'a saved file is served at once');
  assert.equal((await get('art/a.wasm')).type, 'application/wasm');
  for (const p of ['nope', 'art', '%2e%2e%2fsecret.txt']) assert.equal((await get(p)).status, 404, p);
  assert.equal((await get('%zz')).status, 400);
  assert.equal(builds, 0, 'no file request builds');

  assert.equal((await get('?go=1')).text, 'build 1');
  assert.equal((await get('index.html')).text, 'build 2');
  fail = 'main.ts: expected ;';
  const broken = await get('');
  assert.deepEqual([broken.status, broken.text], [503, fail], 'a source error is shown, not the last good page');
});

test('writeChanged: the same bytes are not written again', (t) => {
  const dir = tmp(), file = path.join(dir, 'sub/out.txt');
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  assert.equal(writeChanged(file, 'abc'), true);
  const old = new Date(1000);
  fs.utimesSync(file, old, old);
  assert.equal(writeChanged(file, 'abc'), false);
  assert.equal(fs.statSync(file).mtimeMs, old.getTime());
  assert.equal(writeChanged(file, 'abd'), true, 'the same length, other bytes');
  assert.equal(fs.readFileSync(file, 'utf8'), 'abd');
});

test('the dev server serves from memory: hashed files are kept by the browser, the rest is never stored', async (t) => {
  const dir = path.join(tmp(), 'dist'), files = memoryOutput(dir);
  t.after(() => fs.rmSync(path.dirname(dir), { recursive: true, force: true }));
  assert.equal(files.write(path.join(dir, 'balance.txt'), 'one'), true);
  assert.equal(files.write(path.join(dir, 'balance.txt'), 'one'), false, 'the same bytes are no change');
  // one name of each kind that the build makes
  const hashed = ['art/mr-mime.0123456789.png', 'art/env/oak.89abcdef01.eam', 'three/scene.0a1b2c3d.js', 'physics/rapier3d-deterministic.89abcdef.wasm', 'nav/recast-navigation.00bafffb.wasm', 'music/pulse.N4FQZPVH.mp3'];
  for (const name of hashed) files.write(path.join(dir, name), name);
  const server = devServer(files, async () => { files.write(path.join(dir, 'index.html'), 'page'); });
  await new Promise<void>((ok) => server.listen(0, '127.0.0.1', ok));
  t.after(() => { server.closeAllConnections(); server.close(); });
  const get = async (p: string) => { const r = await fetch(`http://127.0.0.1:${(server.address() as AddressInfo).port}/${p}`); return { status: r.status, cache: r.headers.get('cache-control') ?? '', text: await r.text() }; };
  for (const name of hashed) { const r = await get(name); assert.equal(r.text, name); assert.match(r.cache, /immutable/, name); }
  for (const name of ['', 'index.html', 'balance.txt?t=1', 'nope', 'art/plain.png']) assert.equal((await get(name)).cache, 'no-store', name);
  files.write(path.join(dir, 'balance.txt'), 'two');
  assert.equal((await get('balance.txt')).text, 'two');
  assert.equal((await get('../secret.txt')).status, 404);
  assert.equal(fs.existsSync(dir), false, 'nothing is on the disk');
});

test('npm run dev writes no file: a start, the page and its files with writing forbidden to it', { timeout: 60_000 }, async (t) => {
  // Node's permission model refuses every write of the process; esbuild, its child, is told `write: false`
  const p = spawn(process.execPath, ['--permission', '--allow-fs-read=*', '--allow-child-process', '--allow-addons', '--allow-worker', 'scripts/dev.mjs'], { env: { ...process.env, DEV_PORT: '0', NODE_OPTIONS: '' }, stdio: ['ignore', 'pipe', 'pipe'] });
  t.after(() => p.kill());
  let said = '';
  const url = await new Promise<string>((ok, fail) => {
    const hear = (x: Buffer) => { said += x; const m = said.match(/http:\/\/localhost:\d+/); if (m) ok(m[0]); };
    p.stdout.on('data', hear); p.stderr.on('data', hear);
    p.once('exit', (code) => fail(new Error(`the server ended (${code}): ${said.slice(-600)}`)));
  });
  const page = await (await fetch(url)).text();
  assert.match(page, /<canvas/, 'the page');
  for (const kind of [/art\/manifest\.[0-9a-f]{10}\.json/, /three\/scene\.[0-9a-f]{8}\.js/, /physics\/[\w-]+\.[0-9a-f]{8}\.wasm/, /nav\/[\w-]+\.[0-9a-f]{8}\.wasm/, /music\/\w+\.\w{8}\.mp3/]) {
    const name = page.match(kind)?.[0];
    assert.ok(name, `the page names ${kind}`);
    const r = await fetch(`${url}/${name}`);
    assert.equal(r.status, 200, name); assert.ok((await r.arrayBuffer()).byteLength > 1000, name);
  }
  assert.ok((await (await fetch(`${url}/balance.txt`)).text()).length > 0, 'the rule file');
  assert.doesNotMatch(said, /ERR_ACCESS_DENIED|balance rules:/);
});

test('a build writes only what changed and deletes only its own stale files, last', (t) => {
  const dir = tmp(), at = (f: string) => path.join(dir, f), old = new Date(1000);
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const build = (files: Record<string, string>) => { const out = diskOutput(dir); const n = Object.entries(files).filter(([f, s]) => out.write(at(f), s)).length; return { n, prune: () => out.prune(['art', 'three', 'nav']) }; };
  const first = { 'index.html': 'names a.1', 'art/a.1.png': 'a', 'art/env/oak.1.eam': 'oak', 'nav/n.1.wasm': 'n', 'three/scene.1.js': 's' };
  const one = build(first); one.prune();
  assert.equal(one.n, 5);
  fs.writeFileSync(at('notes.txt'), 'not the build\'s'); fs.mkdirSync(at('mine')); fs.writeFileSync(at('mine/x.txt'), 'x');
  for (const f of Object.keys(first)) fs.utimesSync(at(f), old, old);
  const again = build(first); again.prune();
  assert.equal(again.n, 0, 'the same build writes nothing');
  for (const f of Object.keys(first)) assert.equal(fs.statSync(at(f)).mtimeMs, old.getTime(), f);
  // another scene, no nav file, one environment file more: a cut-off file of the right name is written again
  fs.writeFileSync(at('art/a.1.png'), '');
  const { 'nav/n.1.wasm': _, 'three/scene.1.js': __, ...kept } = first;
  const next = build({ ...kept, 'index.html': 'names scene.2', 'art/env/fir.1.eam': 'fir', 'three/scene.2.js': 's2' });
  assert.equal(next.n, 4);
  assert.ok(fs.existsSync(at('three/scene.1.js')), 'the old file stays until the page names the new one');
  next.prune();
  const list = (d: string): string[] => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? list(path.join(d, e.name)) : [path.relative(dir, path.join(d, e.name))])).sort();
  assert.deepEqual(list(dir), ['art/a.1.png', 'art/env/fir.1.eam', 'art/env/oak.1.eam', 'index.html', 'mine/x.txt', 'notes.txt', 'three/scene.2.js']);
  assert.equal(fs.existsSync(at('nav')), false, 'an empty folder goes too');
});
