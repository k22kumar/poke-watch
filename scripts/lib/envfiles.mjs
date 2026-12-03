// The environment art's asset files (task EA2b; docs/RENDER3D.md "Environment art (EA2b)"): every committed
// content/env/*.eam is copied to <out>/art/env/<family>.<hash>.eam, content-hashed like the Pokémon art, and fetched at
// load. Never inside dist/index.html. Call it AFTER writeArt: that replaces <out>/art whole. Returns the manifest the
// side file is built with (`__ENV_ART__`): family id → the file's path relative to the page.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

export function writeEnvArt(outDir, srcDir = 'content/env') {
  const dir = path.join(outDir, 'art', 'env');
  fs.rmSync(dir, { recursive: true, force: true });
  const manifest = {};
  let bytes = 0;
  if (fs.existsSync(srcDir)) {
    fs.mkdirSync(dir, { recursive: true });
    for (const f of fs.readdirSync(srcDir).filter((n) => n.endsWith('.eam')).sort()) {
      const buf = fs.readFileSync(path.join(srcDir, f));
      const family = f.slice(0, -4), name = `${family}.${crypto.createHash('sha256').update(buf).digest('hex').slice(0, 10)}.eam`;
      fs.writeFileSync(path.join(dir, name), buf);
      manifest[family] = `art/env/${name}`;
      bytes += buf.length;
    }
  }
  return { manifest, files: Object.keys(manifest).length, bytes };
}
