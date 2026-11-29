// The version discipline for map fingerprints (docs/WORLDGEN3D.md Q19.6(b) and its "Notes for G1"; owner, G1a answer 7):
// a commit that changes a golden gameplayHash in tests/fixtures/worldhashes.json (a moved value, or a map's first record)
// must also change MODEL_VERSION (src/world/model.ts) or WORLD_VERSION (src/world/gen/version.ts), or the map's
// requirements stamp in the same record, and its message must carry a line `gameplayHash: <reason>`. A commit that only
// adds a map's first record needs the reason line alone. Checked for every commit in a range; exit 1 on a breach. Run by
// .github/workflows/worldhash.yml on pushes and pull requests.
// usage: npx tsx scripts/hashrule.ts <base> <head>
import { execFileSync } from 'node:child_process';

const FIX = 'tests/fixtures/worldhashes.json', VERSIONS = [['src/world/model.ts', /MODEL_VERSION = (\d+)/], ['src/world/gen/version.ts', /WORLD_VERSION = (\d+)/]] as const;
const git = (...a: string[]) => execFileSync('git', a, { encoding: 'utf8' });
const show = (rev: string, path: string): string | null => { try { return execFileSync('git', ['show', `${rev}:${path}`], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }); } catch { return null; } };
const [base, head] = process.argv.slice(2);
if (!base || !head) { console.log('usage: npx tsx scripts/hashrule.ts <base> <head>'); process.exit(2); }
const commits = git('rev-list', '--reverse', `${base}..${head}`).split('\n').filter(Boolean);
let bad = 0;
for (const c of commits) {
  const parent = git('rev-list', '--parents', '-n', '1', c).trim().split(' ')[1];
  if (!parent) continue;
  const before = JSON.parse(show(parent, FIX) ?? '{}'), after = JSON.parse(show(c, FIX) ?? '{}');
  const moved = Object.keys(after).filter((id) => before[id] && before[id].gameplayHash !== after[id].gameplayHash);
  const added = Object.keys(after).filter((id) => !before[id]);
  if (!moved.length && !added.length) continue;
  const msg = git('log', '-1', '--format=%B', c), reason = /^gameplayHash: \S/m.test(msg);
  const bumped = VERSIONS.some(([p, re]) => (show(parent, p)?.match(re)?.[1] ?? '') !== (show(c, p)?.match(re)?.[1] ?? ''));
  const stamped = moved.every((id) => before[id].requirementsHash !== after[id].requirementsHash);
  const ok = reason && (!moved.length || bumped || stamped);
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${c.slice(0, 7)} ${moved.length ? `moved ${moved.join(', ')}` : ''}${added.length ? ` recorded ${added.join(', ')}` : ''}${reason ? '' : ': no "gameplayHash: <reason>" line'}${moved.length && !bumped && !stamped ? ': no version bump and no new requirements stamp' : ''}`);
  if (!ok) bad++;
}
console.log(bad ? `hashrule: ${bad} commits break the rule` : `hashrule: ${commits.length} commits checked`);
process.exit(bad ? 1 : 0);
