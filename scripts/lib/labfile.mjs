// The move lab's try file (task ML, docs/LAB.md): read and checked for the dev server (scripts/dev.mjs) and the report (scripts/lab.ts).
import * as esbuild from 'esbuild';
import fs from 'node:fs';

/** ignored by git; from the repository root */
export const TRY_FILE = 'lab/try.mjs';

/** The file's text, and its first mistake in the language itself with its line ('' when there is none). No file: no text and no mistake. What the
 *  versions say is checked where they are read (src/lab/try.ts readTry) */
export async function readTryFile(file = TRY_FILE) {
  let text;
  try { text = fs.readFileSync(file, 'utf8'); } catch { return { text: '', error: '' }; }
  const noImport = { name: 'no-import', setup(b) { b.onResolve({ filter: /.*/ }, () => ({ errors: [{ text: 'a try file cannot import anything. Take what it needs from the kit (docs/LAB.md)' }] })); } };
  try {
    await esbuild.build({ stdin: { contents: text, sourcefile: file, loader: 'js' }, bundle: true, format: 'esm', write: false, logLevel: 'silent', plugins: [noImport] });
  } catch (e) {
    const q = e.errors?.[0];
    return { text, error: q ? `${q.location ? `line ${q.location.line}: ` : ''}${q.text}` : e.message };
  }
  return { text, error: '' };
}

/** what a try file's text exports, in Node (the page has its own: src/ui/movelab.ts). The name keeps the file's line in an error */
export const tryModule = async (text) => (await import(`data:text/javascript;charset=utf-8,${encodeURIComponent(`${text}\n//# sourceURL=lab/try.mjs`)}`)).default;
