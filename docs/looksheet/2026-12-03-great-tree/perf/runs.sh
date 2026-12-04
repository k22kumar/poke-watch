#!/bin/zsh
# GT round 5's frame-time runs (docs/looksheet/2026-12-03-great-tree/README.md "Frame time: the investigation"): the loops
# as run for this folder's three files (setups, order, rounds). Each file's line held a few more fields than this one's
# (the README lists them); perfstats.py reads only round, cfg, p50 and p95. Run from the repository root. Each run: tools/s2perf.mjs, the art bench,
# WebGL 2, 1920 x 1080, S2's crowd, 8 s after 3 s warm-up; one JSON line per run.
#   zsh runs.sh capped    <build r4>/index.html                       > capped-8rounds-r4.jsonl
#   zsh runs.sh uncapped  <build r4, with gpuHist>/index.html         > uncapped-attribution-r4.jsonl
#   zsh runs.sh r4r5      <build r4, with gpuHist>/index.html <build r5>/index.html > uncapped-r4-r5.jsonl
# The builds: `node scripts/build.mjs --out <dir>` at 3d662b2 plus the envskip/gpuHist instrumentation (round 4), and at
# b1f460d (round 5). Then: python3 perfstats.py <file> (see its header).
set -e
mode=$1; A=$2; B=$3
run() {  # run <round> <setup> <build> <extra query> [--uncapped]
  local q="mesh=artbench&backend=webgl&res=1920x1080${4:+&$4}"
  node tools/s2perf.mjs $3 "$q" $5 2>&1 | grep '^{' | python3 -c "
import json,sys; j=json.loads(sys.stdin.read()); g=j['gpuMs']
print(json.dumps({'round': $1, 'cfg': '$2', 'p50': g['p50'], 'p95': g['p95'], 'mean': g.get('mean'), 'tris': j['triangles'], 'calls': j['calls']}))"
}
GT='envskip=great-tree,gt-knoll,gt-boulder'; LOW='envskip=tuft,leaf-clump,fern,daisy'
case $mode in
  capped)    # 8 interleaved rounds, the frame capped at 60 fps (the instrument under test)
    for i in {1..8}; do run $i none $A envplants=0; run $i all $A ''; run $i no-greattree $A $GT; run $i no-lowplants $A $LOW
      run $i all-noshadow $A shadow=0; run $i all-again $A ''; done ;;
  uncapped)  # the same setups uncapped (the GPU at full clock): 6 rounds of three, then 4 rounds of five (rounds 11-14)
    for i in {1..6}; do run $i none $A envplants=0 --uncapped; run $i all $A '' --uncapped; run $i no-greattree $A $GT --uncapped; done
    for i in {11..14}; do run $i none $A envplants=0 --uncapped; run $i all $A '' --uncapped; run $i no-lowplants $A $LOW --uncapped
      run $i all-noshadow $A shadow=0 --uncapped; run $i none-noshadow $A 'envplants=0&shadow=0' --uncapped; done ;;
  r4r5)      # round 4 against round 5, uncapped, 7 interleaved rounds (round 1 is warm-up, dropped by the analysis)
    for i in {1..7}; do run $i none $B envplants=0 --uncapped; run $i r4 $A '' --uncapped; run $i r5 $B '' --uncapped
      run $i r5-noGT $B $GT --uncapped; run $i r5-noshadow $B shadow=0 --uncapped; done ;;
esac
