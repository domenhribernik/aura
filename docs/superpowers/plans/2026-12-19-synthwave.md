# Synthwave Implementation Plan

> **For agentic workers:** executed inline (superpowers:executing-plans), task by task.

**Goal:** `aura -s synthwave`: the cover as a striped sun over a neon landscape made of the music.

**Architecture:** The view (text, time, palette) hands the cover and backdrop to an "art" module: today's look moves unchanged to `art/cover.js`, synthwave gets `art/synthwave.js` (sky, stars, sun, reflection). The landscape is an ordinary visualizer, `grid`, which takes its horizon from the `--horizon` CSS property when a style sets one.

**Tech Stack:** Electron 45, plain JS modules, Canvas 2D, `node --test`.

**Spec:** `docs/superpowers/specs/2026-12-19-synthwave-design.md`

## Global Constraints

- Plain `aura`, and every existing combination of looks, draws exactly what it drew before.
- No new dependencies. No CSS `filter` animated per frame. 60 fps.
- The sky, sun and reflection are painted once per song or resize; per frame only transforms, opacity, the stars and the visualizer.

## Review Focus

- Skipping songs quickly: one sun left on screen at the end, never two.
- Black cover: the sun still glows instead of being a hole in the sky.
- Two-line Japanese titles in a short tile (953×516): nothing runs off the bottom.
- `-s synthwave -v bars -c cover` typed in any order: typed flags win over the style's own.
- A resize while the sun is rising: the horizon still lines up in every layer.

---

### Task 1: Flags

**Files:** `src/shared/looks.js`, `src/main/options.js`; `test/options.test.js`

**Produces:** names `synthwave`, `grid`, `neon`; `STYLE_PREFERS = { synthwave: { visualizer: 'grid', colors: 'neon' } }`

- [x] Tests: `-s synthwave` → grid + neon; typed flags win in either order; other styles keep ridge + cover; help names them
- [x] Implement

### Task 2: Colour and motion helpers

**Files:** `src/renderer/palette.js`, `src/renderer/motion.js`; their tests

**Produces:** `NEON_PALETTE` (pink, violet, cyan); `tone(rgb, { L, C, turn = 0 }) → rgb`;
`createKick() → (level, nowMs, dtMs) => boolean`

- [x] Tests: tone keeps the hue, hits the lightness, stays in sRGB; a kick fires once per hit, not on a sustained level or silence
- [x] Implement

### Task 3: The landscape

**Files:** create `src/renderer/visualizers/grid.js`; modify `visualizers/index.js`, `visualizer.js`, `app.js`, `styles.css`; `test/grid.test.js`

**Produces:** `createTerrain()` with `step(view) → rows`; `view` gains `now, dt, bass, kick, horizon, calm`;
`visualizer.frame()` returns `{ bass, treble, kick }`

- [x] Tests: rows run far to near and never cross the horizon; the road stays flat; a burst moves toward the viewer; silence flattens the land; row count stays bounded after a long pause
- [x] Implement; screenshot in `full` and `bare`

### Task 4: The scene

**Files:** create `src/renderer/art/{cover,synthwave,sun,sky}.js`; modify `nowplaying.js`, `app.js`, `styles.css`; `test/synthwave.test.js`

**Produces:** an art module is `{ show(image, palette), frame({ now, bass, treble, kick }) }`;
`paintSun(canvas, image, palette)`; `sunSlits(size) → [y, height][]`; `paintSky(canvas, palette, horizon, withFloorLines)`

- [x] Tests: slits sit in the lower half, widen downwards, never touch
- [x] Move today's cover and backdrop code to `art/cover.js`; compare screenshots with the previous commit
- [x] Implement; screenshot every fixture, size and combination

### Task 5: Finish

- [x] Measure fps with nothing else running
- [x] Update README, DESIGN.md, PRODUCT.md
