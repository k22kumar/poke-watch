// The dev server's HTTP side (task QM3): plain files from the build's folder. Only a request for the page itself asks for
// a build. esbuild's own server builds on every request, so a game page that reads balance.txt once a second made it
// build and write the page once a second (docs/LOAD_AUDIT.md S1).
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';

const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.json': 'application/json', '.txt': 'text/plain; charset=utf-8', '.wasm': 'application/wasm', '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg', '.png': 'image/png', '.webp': 'image/webp' };

/** `freshPage` runs before the page is served; when it rejects, the page request gets its message with a 503 */
export function devServer(dir, freshPage) {
  const root = path.resolve(dir);
  return http.createServer(async (req, res) => {
    const plain = (code, text) => { res.writeHead(code, { 'content-type': TYPES['.txt'], 'cache-control': 'no-cache' }).end(text); };
    let rel;
    try { rel = decodeURIComponent((req.url ?? '/').split('?')[0]).replace(/^\/+/, '') || 'index.html'; } catch { return plain(400, '400 - Bad Request'); }
    const file = path.resolve(root, rel);
    if (!file.startsWith(root + path.sep)) return plain(404, '404 - Not Found');
    if (rel === 'index.html') try { await freshPage(); } catch (e) { return plain(503, e.message); }
    // read whole, in this process's one thread: a build that rewrites the file cannot tear the answer
    let body;
    try { body = fs.readFileSync(file); } catch { return plain(404, '404 - Not Found'); }
    res.writeHead(200, { 'content-type': TYPES[path.extname(file)] ?? 'application/octet-stream', 'content-length': body.length, 'cache-control': 'no-cache' }).end(body);
  });
}
