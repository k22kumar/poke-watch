// Where a build's files go (task QM3). The helpers that make them (artfiles, envfiles, threebundle, rapierwasm, navwasm)
// take a `write(file, contents)`, `writeChanged` when none is given:
//   scripts/build.mjs  the disk: a file whose bytes are already there is not written, and what is stale goes last
//   scripts/dev.mjs    memory: the dev server writes nothing to the disk
import fs from 'node:fs';
import path from 'node:path';
import { writeChanged } from './writechanged.mjs';

export function diskOutput(dir) {
  const made = new Set();
  return {
    /** true when it wrote */
    write(file, contents) { made.add(path.resolve(file)); return writeChanged(file, contents); },
    /** Delete every file in these folders of `dir` that this build did not make: the folders are the build's own. Call it
     *  last, when the page names the new files */
    prune(folders) {
      /** true when something is left in it */
      const clear = (at) => {
        let left = false;
        for (const e of fs.readdirSync(at, { withFileTypes: true })) {
          const file = path.join(at, e.name);
          if (e.isDirectory() ? clear(file) : made.has(file)) left = true;
          else if (!e.isDirectory()) fs.rmSync(file);
        }
        if (!left) fs.rmdirSync(at);
        return left;
      };
      for (const f of folders) { const at = path.resolve(dir, f); if (fs.existsSync(at)) clear(at); }
    },
  };
}

/** `get` finds a file by the name a page asks for: relative to `dir`, with forward slashes */
export function memoryOutput(dir) {
  const files = new Map();
  return {
    /** true when the file is new or its bytes changed */
    write(file, contents) {
      const name = path.relative(dir, file).split(path.sep).join('/'), next = Buffer.from(contents);
      if (files.get(name)?.equals(next)) return false;
      files.set(name, next);
      return true;
    },
    get: (name) => files.get(name),
  };
}
