"""GT round 5's frame-time analysis: per setup, the GPU p50 and p95 medians over the rounds and their spread; per pair
of setups, the median of the per-round differences of the p50, its range, a bootstrap 90 % interval of that median and
how many rounds exceed a limit.
    python3 perfstats.py <file.jsonl> [--drop <round,...>] [--pairs a-b,c-d] [--limit 0.6]
Defaults: no round dropped; every setup against the first (`none`). The README's tables:
    python3 perfstats.py capped-8rounds-r4.jsonl --pairs all-none,all-again-all,all-no-greattree,all-no-lowplants,all-all-noshadow
    python3 perfstats.py uncapped-attribution-r4.jsonl --drop 1 --pairs all-none,all-no-greattree,all-no-lowplants,all-all-noshadow
    python3 perfstats.py uncapped-r4-r5.jsonl --drop 1 --pairs r5-none,r4-none,r5-r4,r5-r5-noGT,r5-r5-noshadow,r5-noshadow-none
"""
import json, random, statistics as st, sys
a = sys.argv[1:]
arg = lambda k, d=None: a[a.index(k) + 1] if k in a else d
rows = [json.loads(l) for l in open(a[0])]
drop = {int(x) for x in arg('--drop', '').split(',') if x}
rows = [r for r in rows if r['round'] not in drop]
cfgs = list(dict.fromkeys(r['cfg'] for r in rows))
by = {c: {r['round']: r for r in rows if r['cfg'] == c} for c in cfgs}
limit = float(arg('--limit', '0.6'))
q = lambda xs, p: sorted(xs)[min(len(xs) - 1, max(0, round(p * (len(xs) - 1))))]
print('setup            rounds  p50 median [min..max]   p95 median [max]')
for c in cfgs:
    x = [r['p50'] for r in by[c].values()]; y = [r['p95'] for r in by[c].values()]
    print(f"{c:16s} {len(x):6d}  {st.median(x):.2f} [{min(x):.2f}..{max(x):.2f}]   {st.median(y):.2f} [{max(y):.2f}]")
def split(p):  # 'all-again-all' -> ('all-again', 'all'): the longest setup name that leaves a setup name
    for c in sorted(cfgs, key=len, reverse=True):
        if p.startswith(c + '-') and p[len(c) + 1:] in cfgs:
            return c, p[len(c) + 1:]
    raise SystemExit('perfstats: no pair %r among %s' % (p, cfgs))
pairs = [split(p) for p in arg('--pairs', '').split(',') if p] if '--pairs' in a else [(c, cfgs[0]) for c in cfgs[1:]]
for x, y in pairs:
    R = sorted(set(by[x]) & set(by[y]))
    d = [by[x][r]['p50'] - by[y][r]['p50'] for r in R]
    random.seed(1)
    bs = sorted(st.median(random.choices(d, k=len(d))) for _ in range(5000))
    print(f"{x + ' - ' + y:30s} n={len(d)} median {st.median(d):+.3f} range [{min(d):+.3f}, {max(d):+.3f}] 90% [{bs[250]:+.3f}, {bs[4750]:+.3f}] over {limit}: {sum(v > limit for v in d)}/{len(d)}")
