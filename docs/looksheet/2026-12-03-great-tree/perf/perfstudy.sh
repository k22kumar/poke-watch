#!/bin/zsh
# usage: perfstudy.sh <build index.html> <out.jsonl> <rounds>
B=$1; OUT=$2; N=$3
: > $OUT
CFG=("none|envplants=0" "all|" "no-greattree|envskip=great-tree,gt-knoll,gt-boulder" "no-lowplants|envskip=tuft,leaf-clump,fern,daisy" "all-noshadow|shadow=0" "all-again|")
for i in $(seq 1 $N); do
  for c in $CFG; do
    name=${c%%|*}; extra=${c#*|}
    q="mesh=artbench&backend=webgl&res=1920x1080${extra:+&$extra}"
    load=$(sysctl -n vm.loadavg | awk '{print $2}')
    node tools/s2perf.mjs $B "$q" 2>&1 | grep '^{' | python3 -c "
import json,sys; j=json.loads(sys.stdin.read())
print(json.dumps({'round': $i, 'cfg': '$name', 'load': $load, 'p50': j['gpuMs']['p50'], 'p95': j['gpuMs']['p95'], 'p99': j['gpuMs'].get('p99'), 'tris': j['triangles'], 'calls': j['calls'], 'frameP95': j['frameMs']['p95']}))" >> $OUT
  done
  echo "round $i done"
done
