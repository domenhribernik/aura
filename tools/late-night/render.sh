#!/bin/bash
# Renders the desk twice, with the screen lying and standing, and packs both into the
# style's folder. See README.md.
# usage: ./render.sh [SAMPLES] [PIXELS IN A UNIT]
set -e
cd "$(dirname "$0")"
cache=~/.cache/aura-blender
samples=${1:-48}
dense=${2:-1024}
blender=("$cache/blender/blender" -b --factory-startup --disable-autoexec)
out="$cache/night"
mkdir -p "$out"

one() {
  nice "${blender[@]}" -P scene.py -- "$out/$1.exr" --screen "$1" --samples "$samples" --dense "$dense" --threads 6 > "$out/$1.log" 2>&1
  "${blender[@]}" -P ../fireplace/read.py -- "$out/$1-0001.exr" "$out/$1.npz" >> "$out/$1.log" 2>&1
}
one wide & wide=$!
one tall & tall=$!
wait $wide
wait $tall
python3 -I pack.py "$out" ../../src/looks/styles/late-night/room
