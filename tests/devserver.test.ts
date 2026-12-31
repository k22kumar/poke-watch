// The dev server's rules (task QM3, scripts/dev.mjs): only the page asks for a build, and a build that changes nothing
// writes nothing. Headless: a small folder over HTTP on a free port, no esbuild.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import type { AddressInfo } from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { devServer } from '../scripts/lib/devserve.mjs';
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
