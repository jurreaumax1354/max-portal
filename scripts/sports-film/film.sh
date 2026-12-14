#!/usr/bin/env bash
set -euo pipefail
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
out=${1:?provide output directory}
mkdir -p "$out"
g++ -O3 -std=c++17 -fopenmp scripts/sports-film/render.cpp -o "$work/trace"
for sport in nfl nba; do
 node scripts/sports-film/pose.mjs "$sport" | OMP_NUM_THREADS=3 "$work/trace" "$sport" | ffmpeg -v error -f rawvideo -pix_fmt rgb24 -s 640x360 -r 24 -i - -an -c:v libvpx-vp9 -threads 2 -speed 4 -crf 20 -b:v 0 -pix_fmt yuv420p "$out/wp021-$sport-film.webm"
done
