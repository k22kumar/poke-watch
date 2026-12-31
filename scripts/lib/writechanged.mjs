// Writes a build's output only when its bytes differ from the file on disk (task QM3): a rebuild that changes nothing
// writes nothing. It reads the disk, not a memory of the last write, because `npm run build` writes the same dist/.
import fs from 'node:fs';
import path from 'node:path';

/** true when it wrote */
export function writeChanged(file, contents) {
  const next = Buffer.from(contents);
  try { if (fs.statSync(file).size === next.length && next.equals(fs.readFileSync(file))) return false; } catch { /* no such file yet */ }
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, next);
  return true;
}
