// When a recorded gate result stands for another run (task QM6, D75; scripts/lib/reuse.ts), and what keeps the rule safe: each
// of its conditions broken alone, the documents that a check may read, the variables that change a gate, the files that decide
// how the page loads. The runner itself is played end to end with small stand-in gates in tests/gatereuse.test.ts.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import ts from 'typescript';
import { GATES, PAGE_FILES } from '../scripts/lib/gateprofiles';
import { checkSummary, defaultJobs, limitWorkers, planProfile, summarize, type GateResult, type Job, type Summary } from '../scripts/lib/gaterun';
import { bothPlaysAsked, runnerFindings } from '../scripts/lib/prereview';
import { bothPlays, findReuse, importsOf, reusedSummary, type Ask } from '../scripts/lib/reuse';
import { GATE_ENV, gateEnv, type RunInputs } from '../scripts/lib/runcost';
import { reuseReport } from '../scripts/lib/loadstats.mjs';

const root = path.resolve(import.meta.dirname, '..');
const inputs: RunInputs = { treeNoDocs: 'a'.repeat(40), node: 'v24.0.0', platform: 'p a 1', packages: 'b'.repeat(16), playwright: { node: '1', python: '1' }, env: [] };
const LOGS: Record<string, string> = {
  typecheck: '> tsc\n', test: 'ℹ tests 10\nℹ pass 10\nℹ fail 0\nℹ cancelled 0\n', build: 'out/index.html 1500 KB\n', checksum: 'one a end=dead (as recorded)\n',
  'range-3d': 'form: short\nPASS\n',
};
const NOTES: Record<string, string> = { typecheck: 'exit 0', test: '10 tests, 10 pass, 0 fail', build: 'out/index.html 1500 KB', checksum: '1 of 1 as recorded', 'range-3d': 'PASS' };

/** a checkout with one recorded run of `ids`; `edit` breaks it */
function checkout(ids: string[], edit: (s: Summary, dir: string) => void = () => {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'gates-reuse-'));
  fs.mkdirSync(path.join(dir, 'tests/fixtures'), { recursive: true });
  fs.writeFileSync(path.join(dir, 'tests/fixtures/replays.json'), JSON.stringify({ scenarios: { one: 1 } }));
  add(dir, ids, 'aaaaaaaaaaaa', '2026-12-31T10:00:00.000Z', edit);
  return dir;
}
function add(dir: string, ids: string[], commit: string, startedAt: string, edit: (s: Summary, dir: string) => void = () => {}) {
  const logs = `.gates/${commit}-base/logs`;
  fs.mkdirSync(path.join(dir, logs), { recursive: true });
  const gates = ids.map((id): GateResult => { fs.writeFileSync(path.join(dir, logs, `${id}.log`), LOGS[id]); return { id, status: 'pass', what: id, cmd: id, script: null, exit: 0, wallSec: 1, note: NOTES[id], log: `${logs}/${id}.log`, ...(id === 'range-3d' ? { form: 'short' as const } : {}) }; });
  const machine = { energyMode: null, thermalPressure: null };
  let s = summarize({ profile: 'base', commit, dirty: false, base: null, startedAt, wallSec: 50, jobs: 4, context: { tree: 't', treeNoDocs: inputs.treeNoDocs, node: inputs.node, packages: {}, playwright: inputs.playwright, machine: { start: machine, end: machine }, inputs: structuredClone(inputs), end: { commit, dirty: false } } }, gates);
  edit(s, dir);
  s = summarize(s, s.gates);
  assert.deepEqual(checkSummary(s), [], 'the broken run is still a valid summary: the rule refuses it, not the schema');
  fs.writeFileSync(path.join(dir, `.gates/${commit}-base.json`), JSON.stringify(s));
}
const BASE = ['typecheck', 'test', 'build', 'checksum'];
const ask = (o: Partial<Ask> = {}): Ask => ({ ids: BASE, inputs, bothPlays: false, ...o });

test('reuse: a run with identical inputs stands for another; each condition broken alone makes a run instead', () => {
  const dirs: string[] = [];
  const why = (edit: (s: Summary, dir: string) => void, a: Ask = ask(), ids = a.ids) => { const d = checkout(ids, edit); dirs.push(d); const r = findReuse(d, a); return 'why' in r ? r.why : 'reused'; };
  const now = (o: Partial<RunInputs>) => why(() => {}, ask({ inputs: { ...inputs, ...o } }));
  try {
    assert.equal(why(() => {}), 'reused');
    assert.equal(why(() => {}, ask({ ids: ['typecheck', 'test'] }), BASE), 'reused', 'a larger run holds the gates of a smaller profile');
    // the inputs
    assert.match(now({ treeNoDocs: 'c'.repeat(40) }), /files outside docs\/ differ/);
    assert.match(now({ node: 'v24.0.1' }), /Node was v24\.0\.0, now v24\.0\.1/);
    assert.match(now({ platform: 'p a 2' }), /the platform was p a 1/);
    assert.match(now({ packages: 'd'.repeat(16) }), /installed packages differ/);
    assert.match(now({ playwright: { node: '2', python: '1' } }), /Playwright of Node/);
    assert.match(now({ playwright: { node: '1', python: '2' } }), /Playwright of Python/);
    // nobody knows an input: never equal, also when both are unknown
    assert.match(why((s) => { s.context!.inputs!.packages = null; }, ask({ inputs: { ...inputs, packages: null } })), /could not be read/);
    assert.match(why((s) => { s.context!.inputs!.treeNoDocs = null; }, ask({ inputs: { ...inputs, treeNoDocs: null } })), /could not be read/);
    // a variable that changes a gate, now and then
    assert.match(now({ env: ['PERF_RULES'] }), /PERF_RULES is set/);
    assert.match(why((s) => { s.context!.inputs!.env = ['STUCK_HOLD']; }), /ran with STUCK_HOLD set/);
    // the recorded run: fresh, clean at both ends, one commit, all gates, all passed, all logs
    assert.match(why((s) => { s.reused = { commit: 'x', profile: 'base', startedAt: 'x', file: 'x' }; }), /itself a reused result/);
    assert.match(why((s) => { s.dirty = true; }), /uncommitted changes at its start/);
    assert.match(why((s) => { s.context!.end!.dirty = true; }), /uncommitted changes at its end/);
    assert.match(why((s) => { s.context!.end!.commit = 'bbbbbbbbbbbb'; }), /the commit changed during the run/);
    assert.match(why((s) => { delete s.context!.inputs; }), /does not hold its inputs/);
    assert.match(why((s) => { s.gates.pop(); }), /did not hold checksum/);
    assert.match(why((s) => { Object.assign(s.gates[1], { status: 'fail', exit: 1 }); }), /failed there: test/);
    assert.match(why((s) => { Object.assign(s.gates[1], { status: 'skipped', exit: null }); }), /test: skipped/);
    assert.match(why((s, d) => { fs.rmSync(path.join(d, s.gates[1].log!)); }), /test: its log is gone/);
    assert.match(why((s, d) => { fs.writeFileSync(path.join(d, s.gates[1].log!), LOGS.test.replace('fail 0', 'fail 1')); }), /its log does not support a pass/);
    assert.match(why((s, d) => { fs.writeFileSync(path.join(d, s.gates[1].log!), LOGS.test.replaceAll('10', '9')); }), /its log says "9 tests/);
    // the short play never stands for the complete one
    assert.equal(why(() => {}, ask({ ids: ['range-3d'] })), 'reused');
    assert.match(why(() => {}, ask({ ids: ['range-3d'], bothPlays: true })), /short form, and this run needs the complete one/);
    assert.match(why((s) => { s.gates[0].form = 'complete'; }, ask({ ids: ['range-3d'], bothPlays: true })), /its log does not say that the complete form ran/);
    assert.equal(why((s, d) => { s.gates[0].form = 'complete'; fs.writeFileSync(path.join(d, s.gates[0].log!), 'form: complete\nPASS\n'); }, ask({ ids: ['range-3d'] })), 'reused', 'a complete one stands for a short one');
    // a later failure on the same inputs is not hidden by an earlier pass; an earlier failure is settled by a later pass
    const fail = (s: Summary) => { Object.assign(s.gates[1], { status: 'fail', exit: 1 }); };
    const d1 = checkout(BASE), d2 = checkout(BASE, fail); dirs.push(d1, d2);
    add(d1, BASE, 'bbbbbbbbbbbb', '2026-12-31T11:00:00.000Z', fail); add(d2, BASE, 'bbbbbbbbbbbb', '2026-12-31T11:00:00.000Z');
    const r1 = findReuse(d1, ask()), r2 = findReuse(d2, ask());
    assert.ok('why' in r1 && /bbbbbbbbbbbb .*same inputs: failed there: test/.test(r1.why));
    assert.ok('s' in r2 && r2.s.commit === 'bbbbbbbbbbbb');
    // the summary of a reused run is valid, names the fresh run, and is never a source itself
    const u = reusedSummary(r2, 'base', { commit: 'cccccccccccc', base: null, startedAt: 'now', tree: 'u', wallSec: 1 });
    assert.deepEqual(checkSummary(JSON.parse(JSON.stringify(u))), []);
    assert.deepEqual([u.commit, u.reused!.commit, u.ok, u.gates.length], ['cccccccccccc', 'bbbbbbbbbbbb', true, planProfile('base').length]);
  } finally { for (const d of dirs) fs.rmSync(d, { recursive: true, force: true }); }
});

test('reuse: an empty checkout and a damaged summary give a run, not an error', () => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'gates-reuse-'));
  try {
    assert.deepEqual(findReuse(d, ask()), { why: 'no run is recorded in this checkout' });
    fs.mkdirSync(path.join(d, '.gates')); fs.writeFileSync(path.join(d, '.gates', 'x-base.json'), '{"schema":');
    assert.ok('why' in findReuse(d, ask()));
  } finally { fs.rmSync(d, { recursive: true, force: true }); }
});

// ---------------------------------------------------------------- the code that the gates run

const walk = (dir: string): string[] => fs.readdirSync(path.join(root, dir), { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(`${dir}/${e.name}`) : /\.(ts|mjs|js|py|sh)$/.test(e.name) && !e.name.endsWith('.d.mts') ? [`${dir}/${e.name}`] : []));
const read = (f: string) => fs.readFileSync(path.join(root, f), 'utf8');
/** src/, scripts/, tests/ and the hooks whole; and each tool that a gate or this code runs or imports, with all it imports */
const gateCode = (async () => {
  const all = ['src', 'scripts', 'tests', '.claude/hooks'].flatMap(walk);
  const named = all.flatMap((f) => [...read(f).replace(/^\s*(?:\/\/|\*|\/\*).*$/gm, '').matchAll(/['"`](?:\.\.\/)*(tools\/[\w./-]+)['"`]/g)].map((m) => m[1]));
  const tools = [...new Set([...named, ...Object.values(GATES).map((g) => g.script ?? '')])].flatMap((f) => [f, `${f}.ts`, `${f}.mjs`]).filter((f) => /^tools\/.*\.(ts|mjs)$/.test(f) && fs.existsSync(path.join(root, f)));
  return [...new Set([...all, ...await importsOf(root, tools)])].filter((f) => /\.(ts|mjs|js|py|sh)$/.test(f));
})();

/** The strings of a file that name a path under docs/: a whole string, or one inside a command that the code starts. A comment is
 *  no string. A sentence that names a document for the reader is not a path: it has spaces and no program gets it. */
function docsPaths(file: string, text: string): string[] {
  const names = /(?:^|[^\w-])docs(?:\/|$)/;
  if (file.endsWith('.py') || file.endsWith('.sh')) return text.split('\n').map((l) => l.replace(/#.*/, '')).flatMap((l) => [...l.matchAll(/(['"])((?:(?!\1).)*)\1/g)].map((m) => m[2])).filter((s) => names.test(s) && !/\s/.test(s));
  const found: string[] = [], src = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true);
  const started = (n: ts.Node): boolean => { for (let p = n.parent; p; p = p.parent) if (ts.isCallExpression(p)) { if (/(?:spawn|exec|fork)/i.test(p.expression.getText(src))) return true; } else if (ts.isBlock(p)) return false; return false; };
  const visit = (n: ts.Node) => {
    if (ts.isStringLiteralLike(n) || ts.isTemplateExpression(n)) {
      const s = ts.isTemplateExpression(n) ? n.head.text + n.templateSpans.map((x) => `\${}${x.literal.text}`).join('') : n.text;
      if (names.test(s) && !/^https?:/.test(s) && (!/\s/.test(s) || started(n))) found.push(s);
    }
    ts.forEachChild(n, visit);
  };
  visit(src);
  return found;
}

/** Each place that names a path under docs/, and why a changed document cannot change a gate through it. */
const DOCS_PLACES: Record<string, { paths: string[]; why: string }> = {
  '.claude/hooks/guard.mjs': { paths: ['docs/PROCESS.md'], why: 'the guard compares a path with it; its tests write their own file' },
  '.claude/hooks/lib.mjs': { paths: ['/docs/OWNER_PATHS', 'docs', 'docs/OWNER_PATHS'], why: 'docs/OWNER_PATHS is an input of the rule' },
  'scripts/anatomy-lint.ts': { paths: ['docs/anatomy-lint.md'], why: 'a report that it writes; no gate runs it' },
  'scripts/lib/prereview.ts': { paths: ['docs/OWNER_PATHS', 'docs/'], why: 'it sorts the changed paths' },
  'scripts/lib/runcost.ts': { paths: ['docs/', 'docs/OWNER_PATHS'], why: 'the rule itself: it leaves docs/ out of the tree' },
  'scripts/prereview.ts': { paths: ['docs/tasks/${}.md', '${}:docs/PROCESS.md', 'HEAD:docs/PROCESS.md', 'HEAD:docs/ROADMAP.md', 'docs/ROADMAP.md', 'main:docs/ROADMAP.md', 'docs'], why: 'the pre-review check reads records; it is no gate' },
  'tests/guards.test.ts': { paths: ['docs/OWNER_PATHS', 'docs/PROCESS.md', 'docs'], why: 'files of the test\'s own folder' },
  'tests/prereview.test.ts': { paths: ['docs/OWNER_PATHS', 'docs/PROCESS.md', 'docs/x.md', 'docs/ROADMAP.md', 'docs/tasks/LE.md', 'docs/looksheet/a.jpg'], why: 'docs/OWNER_PATHS is an input; the others are names in lists and files of the test\'s own folder' },
  'tests/runcost.test.ts': { paths: ['docs/OWNER_PATHS', 'docs/log é.md'], why: 'files of the test\'s own folder' },
};

test('reuse: no check reads a document, except where the list says why it is safe (a changed document ends no reuse)', async () => {
  const odd: string[] = [], code = await gateCode;
  for (const f of code) if (f !== 'tests/reuse.test.ts' && f !== 'tests/gatereuse.test.ts') {
    for (const s of new Set(docsPaths(f, read(f)))) if (!DOCS_PLACES[f]?.paths.includes(s)) odd.push(`${f}: "${s}"`);
  }
  assert.deepEqual(odd, [], 'a check that reads a document must keep it as an input (scripts/lib/runcost.ts treeHashes), or the list needs the reason');
  for (const f of ['tools/gpugate.mjs', 'tools/sitecheck.mjs', 'tests/browser/range.py', 'src/main.ts', '.claude/hooks/guard.mjs']) assert.ok(code.includes(f), `${f} is read`);
  // the search finds a read, and leaves a comment and a sentence alone
  const found = (code: string, f = 'a.ts') => docsPaths(f, code);
  assert.deepEqual(found("fs.readFileSync('docs/DATA.md')"), ['docs/DATA.md']);
  assert.deepEqual(found("path.join(root, 'docs', 'x.md')"), ['docs']);
  assert.deepEqual(found('read(`${root}/docs/tasks/${id}.md`)'), ['${}/docs/tasks/${}.md']);
  assert.deepEqual(found("execSync('cat docs/x.md | wc')"), ['cat docs/x.md | wc']);
  assert.deepEqual(found("// see 'docs/x.md'\nassert.ok(a, 'the rule (docs/x.md)')"), []);
  assert.deepEqual(found("open('docs/x.md')  # 'docs/y.md'", 'a.py'), ['docs/x.md']);
});

test('reuse: every environment variable that the code reads is one that changes a gate, or is known to be harmless', async () => {
  const HARMLESS: Record<string, string> = {
    SHOW: 'a test prints more', DEV_PORT: 'the dev server\'s port', GATES_PYTHON: 'its Playwright version is an input', CLAUDE_PROJECT_DIR: 'the folder of a snapshot',
    TEST_WORKERS: 'how many files run side by side', TORCH_HOME: 'a music tool\'s folder', HF_HOME: 'a music tool\'s folder', STANDIN: 'the stand-in gates of tests/gatereuse.test.ts',
  };
  const names = new Set<string>();
  for (const f of await gateCode) for (const m of read(f).matchAll(/process\.env\.(\w+)|process\.env\[['"](\w+)|os\.environ(?:\.\w+\(|\[)['"](\w+)/g)) names.add(m[1] ?? m[2] ?? m[3]);
  for (const m of (JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8')) as { scripts: Record<string, string> }).scripts.test.matchAll(/\$\{?(\w+)/g)) names.add(m[1]);
  assert.ok(names.has('PERF_RULES') && names.has('TEST_WORKERS'));
  assert.deepEqual([...names].filter((n) => !GATE_ENV.test(n) && !(n in HARMLESS)), []);
  assert.deepEqual(gateEnv({ PERF_RULES: '1', STUCK_HOLD: '1', MESHWALK_RULES: '1', PATH: 'x', TEST_WORKERS: '4' }), ['MESHWALK_RULES', 'PERF_RULES', 'STUCK_HOLD']);
});

// ---------------------------------------------------------------- the two plays

test('plays: both are complete when the way the page loads changed, when nobody can tell, or when asked', () => {
  const need = (files: string[] | null, asked = false) => bothPlays(files && { files }, asked).need;
  assert.equal(need(['src/sim/moves.ts', 'docs/x.md']), false);
  for (const f of ['src/physics/web.ts', 'scripts/build.mjs', 'tests/browser/range.py', 'tools/sitecheck.mjs', '.github/workflows/deploy.yml', 'index.html']) assert.equal(need(['src/sim/moves.ts', f]), true, f);
  assert.equal(need(null), true, 'the runner cannot tell');
  assert.equal(need([]), true, 'a commit of main itself');
  assert.equal(need(['src/sim/moves.ts'], true), true, '--both-plays');
  assert.equal(bothPlaysAsked('# X\n## Scope\n`--both-plays`\n## Gate profile\n`render`\n'), false);
  assert.equal(bothPlaysAsked('# X\n## Gate profile\n`render`, with `--both-plays`\n'), true);
});

test('plays: with the short play the browser checks are still a render run\'s longest path, so the suite keeps to its slots (QM4)', () => {
  const jobs = planProfile('render').map((g): Job => {
    const { est = 60, slots = 1 } = g.short ?? g;
    return { key: g.id, argv: g.run, cwd: root, log: '', slots, est, alone: !!g.alone, after: g.needs ?? [], group: g.browser ? 'browser' : undefined };
  });
  const { est, slots, short } = GATES['range-3d'];
  assert.ok(short!.est < est! && short!.slots < slots!, 'the short play is the smaller one');
  assert.equal(limitWorkers(jobs, 'test', GATES.test.limited!, defaultJobs(16)), GATES.test.slots);
});

test('plays: the list of files that decide how the page loads holds every loader of src/ and every script of the build', async () => {
  for (const f of PAGE_FILES) assert.ok(fs.existsSync(path.join(root, f)), `${f} is gone`);
  const loads = walk('src').filter((f) => /\bfetch\(|location\.protocol/.test(fs.readFileSync(path.join(root, f), 'utf8')));
  assert.ok(loads.length >= 6, loads.join(', '));
  assert.deepEqual(loads.filter((f) => !PAGE_FILES.includes(f)), [], 'it fetches or reads the page\'s protocol: add it to PAGE_FILES');
  const build = (await importsOf(root, ['scripts/build.mjs'])).filter((f) => f.startsWith('scripts/'));
  assert.deepEqual(build.filter((f) => !PAGE_FILES.includes(f)), []);
  assert.ok(build.includes('scripts/lib/threebundle.mjs'));
});

test('pre-review: a branch that changes the runner or a gate\'s own check asks its reviewer for a fresh base', () => {
  const own = new Map([['perf-sim-mesh-50', ['scripts/perf-sim.ts', 'scripts/lib/crowd.ts']]]);
  assert.deepEqual(runnerFindings(['src/a.ts', 'docs/x.md'], own), []);
  for (const f of ['scripts/lib/reuse.ts', 'scripts/lib/crowd.ts', 'tests/browser/range.py']) { const r = runnerFindings([f], own); assert.equal(r[0]?.level, 'note'); assert.match(r[0].text, /--fresh/); }
});

test('loadstats: the runs that were reused, and a gate with a pass and a fail on identical inputs', () => {
  const run = (o: object, status = 'pass', form?: string) => ({ dirty: false, inputs: 'k', gates: { a: { status, ...(form ? { form } : {}) } }, ...o });
  const r = reuseReport([run({}), run({ reused: 'x' }, 'reused'), run({}, 'fail'), run({ inputs: 'l' }, 'fail'), run({ dirty: true, inputs: 'l' }), run({ inputs: undefined }, 'fail')]);
  assert.deepEqual(r, { reused: 1, both: [{ gate: 'a', inputs: 'k', pass: 1, fail: 1 }] });
  assert.deepEqual(reuseReport([run({}, 'pass', 'short'), run({}, 'fail', 'complete')]).both, [], 'the two forms are two checks');
});
