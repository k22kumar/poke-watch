import json, sys, random, statistics as st
rows = [json.loads(l) for l in open(sys.argv[1])]
cfgs = sorted({r['cfg'] for r in rows}, key=lambda c: ['none','all','no-greattree','no-lowplants','all-noshadow','all-again'].index(c) if c in ['none','all','no-greattree','no-lowplants','all-noshadow','all-again'] else 9)
by = {c: {r['round']: r for r in rows if r['cfg'] == c} for c in cfgs}
rounds = sorted(by['all'])
def q(xs, p): xs = sorted(xs); k = (len(xs) - 1) * p; f = int(k); return xs[f] + (xs[min(f + 1, len(xs) - 1)] - xs[f]) * (k - f)
print('config          p50 median [min..max]   p95 median [max]   tris')
for c in cfgs:
    p50 = [by[c][r]['p50'] for r in rounds]; p95 = [by[c][r]['p95'] for r in rounds]
    print(f"{c:15s} {st.median(p50):.2f} [{min(p50):.2f}..{max(p50):.2f}]   {st.median(p95):.2f} [{max(p95):.2f}]   {by[c][rounds[0]]['tris']}")
def paired(a, b, label):
    d = [by[a][r]['p50'] - by[b][r]['p50'] for r in rounds]
    random.seed(1); boots = sorted(st.median(random.choices(d, k=len(d))) for _ in range(5000))
    print(f"{label:40s} median {st.median(d):+.3f}  IQR [{q(d,.25):+.3f}, {q(d,.75):+.3f}]  range [{min(d):+.3f}, {max(d):+.3f}]  90% CI of median [{boots[250]:+.3f}, {boots[4750]:+.3f}]  over 0.6: {sum(x > 0.6 for x in d)}/{len(d)}")
paired('all', 'none', 'vegetation cost (all - none)')
paired('all-again', 'all', 'noise floor (all again - all)')
paired('all', 'no-greattree', 'great-tree group share (all - no-GT)')
paired('all', 'no-lowplants', 'low plants share (all - no-low)')
paired('all', 'all-noshadow', 'shadow pass share (all - no-shadow)')
print('load', [r['load'] for r in rows if r['cfg'] == 'all'])
