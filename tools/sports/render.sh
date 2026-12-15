#!/usr/bin/env bash
set -euo pipefail
out=${WORKSPACE_ROOT:?}/output
mkdir -p "$out"
g++ -O3 -std=c++17 tools/sports/render.cpp -o /tmp/twin-render
for league in NBA NFL; do
 for branch in baseline opponent; do
  key=$league-$branch
  /usr/bin/time -f "$key seconds=%e maxRSS_KiB=%M" /tmp/twin-render "$league" <"/tmp/$key.frames" | ffmpeg -v error -f rawvideo -pix_fmt rgb24 -s 640x360 -r 12 -i - -c:v libvpx-vp9 -threads 3 -deadline realtime -cpu-used 6 -b:v 550k -pix_fmt yuv420p -y "$out/$key.webm"
  ffprobe -v error -count_frames -show_entries stream=width,height,nb_read_frames,r_frame_rate "$out/$key.webm"
  ffmpeg -xerror -v error -i "$out/$key.webm" -f null -
  printf "%s %s\n" "$(cat /tmp/"$key".identity)" "$(sha256sum "$out/$key.webm" | cut -d" " -f1)" > "$out/$key.webm.receipt"
 done
done
