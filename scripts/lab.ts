// The move lab's report (task ML; docs/LAB.md): plays versions A and B of a try against the same targets and prints uses, hits, damage and the time to
// a knock-out. Headless, no page. Without --try it reads the try file of the page, lab/try.mjs.
// usage: npx tsx scripts/lab.ts [--try <file | ready try>] [--seconds 20] [--runs 3] [--scenes near,foes]
import fs from 'node:fs';
import { READY_TRIES } from '../src/lab/data';
import { KIT } from '../src/lab/kit';
import { errorText, readTry, type Try } from '../src/lab/try';
import { TRY_FILE, readTryFile, tryModule } from './lib/labfile.mjs';
import { SCENES, labReport, table } from './lib/labreport';

const argv = process.argv.slice(2), arg = (name: string, other: string) => { const i = argv.indexOf(name); return i < 0 ? other : argv[i + 1] ?? ''; };
function stop(text: string): never { console.error(text); process.exit(1); }

const name = arg('--try', TRY_FILE), seconds = Number(arg('--seconds', '20')), runs = Number(arg('--runs', '3')), only = arg('--scenes', '');
if (!(seconds > 0) || !(runs >= 1)) stop('--seconds and --runs are numbers above 0');
const scenes = only ? SCENES.filter((s) => only.split(',').includes(s.id)) : SCENES;
if (!scenes.length) stop(`--scenes: ${SCENES.map((s) => s.id).join(', ')}`);

const ready = READY_TRIES.find((t) => t.id === name);
const tri = ready ?? await fromFile(name);
if (ready) console.log(ready.says);
console.log(`${tri.title}: ${runs} fight${runs === 1 ? '' : 's'} of at most ${seconds} s for each line. The player stands still and holds the button.\n`);
const lines = labReport(tri, { seconds, seeds: Array.from({ length: runs }, (_, k) => k + 1), scenes });
console.log(table(tri, lines));
const wrong = new Set(lines.flatMap((l) => l.fights.flatMap((f) => f.errors.map((e) => `Version ${l.which}: its quick code stopped. ${errorText(e)}`))));
if (wrong.size) stop('\n' + [...wrong].join('\n'));

async function fromFile(file: string): Promise<Try> {
  if (!fs.existsSync(file)) stop(`There is no file ${file}. The ready tries: ${READY_TRIES.map((t) => t.id).join(', ')}`);
  const { text, error } = await readTryFile(file);
  if (error) stop(`${file}: ${error}`);
  let source: unknown;
  try { source = await tryModule(text); } catch (e) { stop(`${file}: ${errorText(e)}`); }
  const { tri, problems } = readTry(source, KIT);
  return tri ?? stop([`${file}:`, ...problems].join('\n'));
}
