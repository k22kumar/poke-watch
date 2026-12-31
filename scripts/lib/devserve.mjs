// The dev server's HTTP side (task QM3): the build's files, from memory (lib/output.mjs memoryOutput) or from a folder.
// Only a request for the page itself asks for a build. esbuild's own server builds on every request, so a game page that reads balance.txt once a second made it
// build and write the page once a second (docs/LOAD_AUDIT.md S1).
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';

const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.json': 'application/json', '.txt': 'text/plain; charset=utf-8', '.wasm': 'application/wasm', '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg', '.png': 'image/png', '.webp': 'image/webp' };

/** a file named after its own content (art/bulbasaur.<hash>.png) never changes, so the browser keeps it: without that it
 *  fetched and stored about 50 MB again on every load of the page. Anything else is not stored at all */
const HASHED = /^(art|music|nav|physics|three)\/.+\.([0-9a-f]{8}|[0-9a-f]{10}|[A-Z0-9]{8})\.\w+$/;
const cacheRule = (name) => (HASHED.test(name) ? 'public, max-age=31536000, immutable' : 'no-store');

/** a folder's files by name, whole, and none outside it */
const folder = (dir) => {
  const root = path.resolve(dir);
  return { get(name) { const file = path.resolve(root, name); if (file.startsWith(root + path.sep)) try { return fs.readFileSync(file); } catch { /* not there */ } return undefined; } };
};

/** `source`: a folder, or `{ get(name) }`. `freshPage` runs before the page is served; when it rejects, the page request
 *  gets its message with a 503 */
export function devServer(source, freshPage) {
  const files = typeof source === 'string' ? folder(source) : source;
  return http.createServer(async (req, res) => {
    const plain = (code, text) => { res.writeHead(code, { 'content-type': TYPES['.txt'], 'cache-control': 'no-store' }).end(text); };
    let rel;
    try { rel = decodeURIComponent((req.url ?? '/').split('?')[0]).replace(/^\/+/, '') || 'index.html'; } catch { return plain(400, '400 - Bad Request'); }
    if (rel === 'index.html') try { await freshPage(); } catch (e) { return plain(503, e.message); }
    // the whole file at once: a build that replaces it cannot tear the answer
    const body = files.get(rel);
    if (!body) return plain(404, '404 - Not Found');
    res.writeHead(200, { 'content-type': TYPES[path.extname(rel)] ?? 'application/octet-stream', 'content-length': body.length, 'cache-control': cacheRule(rel) }).end(body);
  });
}
