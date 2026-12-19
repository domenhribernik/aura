# aura: the synthwave style

Date: 2026-12-19
Status: approved in conversation (the cover becomes the sun)

## Intent

The owner wants a synthwave look with a new visualizer and a new treatment of
the album art: more extra than anything aura has, and beautiful.

## Goals

- `aura -s synthwave`: a full scene. The cover is a striped sun on the horizon;
  the music is a neon wireframe landscape rolling toward the viewer; a violet
  sky with stars; a chrome title on the road; a wet reflection of the sun.
- Bass swells and flares the sun and sends light down the grid; treble shimmers
  the stars; a rare shooting star on a big hit.
- Song change: the old sun sets, the new cover rises. Paused: the land flattens
  to a slow glide and the sun dims. No cover: a plain striped sun.
- Neon colours by default; `-c cover|cava|wal` recolours the scene.
- The landscape works alone in the other styles: `-v grid`.
- 60 fps on the owner's integrated GPU; effects go before smoothness does.

## Non-goals

- Changing the default look, or any existing look.
- A retro script font (none has kana; the title keeps M PLUS 1, in chrome).

## Approaches

1. **The cover is the sun.** Most striking; loses the cover's corners and some
   of its lower half. *Chosen by the owner.*
2. **Square, neon-framed cover in front of a plain sun.** Easier to recognise,
   less striking. *Not chosen.*

## Builder's calls

- Drawn with Canvas 2D and CSS like the rest of aura, no new dependency.
- A style may name the visualizer and colours it looks best with; they apply
  unless the flag is typed. synthwave → `grid` and `neon`.
- `neon` is an ordinary `--colors` choice, so it combines with every style.
- `-s synthwave -v bars` (and the rest) must still look intentional.
- `prefers-reduced-motion`: the sun cross-fades, no swell, no shooting stars,
  and the landscape rolls slowly.
