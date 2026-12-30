// QM1 (spike): a .cpuprofile's self time and inclusive time by function.   node scripts/spike/qm1-prof.mjs <file>
import fs from 'node:fs';
const P = JSON.parse(fs.readFileSync(process.argv[2], 'utf8')), by = new Map(P.nodes.map((n) => [n.id, n])), self = new Map();
P.samples.forEach((id, i) => self.set(id, (self.get(id) ?? 0) + P.timeDeltas[i] / 1000));
for (const n of P.nodes) for (const c of n.children ?? []) by.get(c).parent = n;
const key = (n) => `${n.callFrame.functionName || '(anon)'} ${n.callFrame.url.replace(/^.*\/(src|tests|node_modules)\//, '$1/')}:${n.callFrame.lineNumber + 1}`;
const S = new Map(), I = new Map(); let total = 0;
for (const [id, ms] of self) { total += ms; let n = by.get(id); S.set(key(n), (S.get(key(n)) ?? 0) + ms); const seen = new Set(); for (; n; n = n.parent) { const k = key(n); if (!seen.has(k)) { seen.add(k); I.set(k, (I.get(k) ?? 0) + ms); } } }
const show = (t, m, n) => { console.log(t); for (const [k, v] of [...m].sort((a, b) => b[1] - a[1]).slice(0, n)) console.log(`${(v / 1000).toFixed(2)} s ${(100 * v / total).toFixed(0)} %  ${k}`); };
console.log(`total ${(total / 1000).toFixed(1)} s`); show('SELF', S, 14); show('INCLUSIVE', I, 32);
