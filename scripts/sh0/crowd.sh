#!/bin/sh
# SPIKE SH0 (docs/tasks/SH0.md scope 7): the crowd at 500 on the rockfield four ways (hulls, turned boxes, axis bounding
# boxes, closed meshes) and on the range, both flags on, min of 3 repeats. Raw output to docs/sh0/crowd-<map>.txt.
# usage: sh scripts/sh0/crowd.sh
for m in rockfield-box rockfield-tbox rockfield rockfield-mesh range; do
  PERF_RULES="{\"world\":{\"source\":\"mesh\",\"map\":\"$m\"}}" npx tsx scripts/perf-sim.ts 500 --repeat 3 --physics rapier --nav navmesh > docs/sh0/crowd-$m.txt 2>&1
done
