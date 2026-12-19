#!/bin/bash
# Renders the fireplace room and packs it into the style's folder. See README.md.
# usage: ./render.sh [SAMPLES] [PART…]   parts: room tall wreath candleL candleR
set -e
cd "$(dirname "$0")"
cache=~/.cache/aura-blender
samples=${1:-96}
shift || true
parts=${*:-room tall wreath candleL candleR}
blender=("$cache/blender/blender" -b --factory-startup --disable-autoexec)
mkdir -p "$cache/out"
python3 -I bricks.py "$cache/assets" "$cache/out/bricks.json"

declare -A options=(
  [room]="--width 2560"
  [tall]="--width 2560 --crop -0.27 0.44 0.27 1.06 --over tall"
  [wreath]="--width 2560 --crop -0.27 0.44 0.27 1.06 --over wreath"
  [candleL]="--width 5120 --crop -0.275 0.462 -0.197 0.66 --only candles"
  [candleR]="--width 5120 --crop 0.197 0.462 0.275 0.66 --only candles"
)
for part in $parts; do
  echo "── $part"
  nice "${blender[@]}" -P scene.py -- "$cache/out/$part.exr" --bricks "$cache/out/bricks.json" --samples "$samples" ${options[$part]} > "$cache/out/$part.log" 2>&1
  grep PRINT "$cache/out/$part.log" || true
  "${blender[@]}" -P read.py -- "$cache/out/$part-0001.exr" "$cache/out/$part.npz" >> "$cache/out/$part.log" 2>&1
done
python3 -I pack.py "$cache/out" ../../src/looks/styles/fireplace/room
