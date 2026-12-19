# Modular Looks Implementation Plan

> **For agentic workers:** executed inline, task by task.

**Goal:** Adding a style, visualizer or colour set means adding files under `src/looks/`.

**Architecture:** The main process discovers and checks the looks, reads the flags against them and resolves the palette. The window imports only the chosen style and visualizer, and loads that style's CSS. Everything a style draws sits in a stage that is stacked, and placed in the page, before the ×.

**Tech Stack:** Electron 45, plain JS modules, Canvas 2D, `node --test`.

**Spec:** `docs/superpowers/specs/2026-12-19-modular-looks-design.md`

## Global Constraints

- Every existing combination draws exactly what it drew before.
- No new dependencies.
- Nothing outside `src/looks/` names a look, except `full`.

## Review Focus

- The song arrives before the style has loaded: it must still show.
- The default style's layout must not flash before another style's CSS is in.
- A style naming a visualizer that doesn't exist: a message, not a blank window.
- Missing or broken pywal colours: still one clear line and exit code 2.
- Stray files in a looks folder (editor backups, helper folders) are not looks.

---

### Task 1: Discovery and flags

**Files:** create `src/main/looks.js`, `src/looks/colors/*.js`; move `visualizers/*` to `src/looks/visualizers/`, `paint.js` to `src/renderer/`; modify `options.js`; delete `src/shared/looks.js`, `visualizers/index.js`. Test: `test/looks.test.js`, `test/options.test.js`

**Produces:** `DEFAULT_STYLE`; `findLooks(dir?: URL) → Promise<{ style, visualizer, colors }>`, each `{ name: look }`, sorted; `parseOptions(args, looks)`; `helpText(looks)`

- [x] Tests: a style, visualizer and colours dropped into a temp folder are found, accepted as flags and listed in help; stray files are ignored; each kind of broken look is refused by path; every real look passes
- [x] Implement

### Task 2: Styles

**Files:** create `src/looks/styles/{full,bare,synthwave}/`, `src/renderer/cover.js`; modify `index.html`, `styles.css`, `app.js`, `visualizer.js`, `nowplaying.js`, `main.js`, `preload.cjs`; delete `src/renderer/art/`. Test: `test/markup.test.js`, `test/synthwave.test.js`

**Produces:** the `createScene` contract in the spec; `window.aura.ready()`; body classes `style-<name>` and `has-ground`

- [x] Tests: the stage closes before the ×; nothing outside `src/looks/` names a style or visualizer
- [x] Implement

### Task 3: Proof and docs

- [x] Every combination, fixture and size: pixels match the old code
- [x] Real clicks on the × in each style
- [x] A throwaway style, visualizer and colour set run without touching the app
- [x] README (adding a look), DESIGN.md
