# Looks and Flags Implementation Plan

> **For agentic workers:** executed inline (superpowers:executing-plans), task by task.

**Goal:** aura takes the terminal's place, gains a × button, and offers styles, visualizers and colours behind flags.

**Architecture:** Flag names live in one shared list. The main process validates them and passes the result to the window in its URL. The visualizer keeps one engine (smoothing, palette, glow) and delegates drawing to one file per visualizer. The terminal swap is a KWin script.

**Tech Stack:** Electron 45, plain JS modules, Canvas 2D, KWin scripting through `busctl`, `node --test`.

**Spec:** `docs/superpowers/specs/2026-12-18-looks-and-flags-design.md`

## Global Constraints

- Plain `aura` draws exactly what it drew at commit d8f969c, apart from the ×.
- No new dependencies. No CSS `filter` animated per frame.
- Screenshots never touch the owner's windows.

## Review Focus

- aura killed with SIGKILL: the terminal still comes back.
- `aura` typed in an editor's terminal, or outside KDE: nothing is hidden, aura still opens.
- `--style` as the last argument with no value: prints the valid names.
- `--colors wal` with a missing or broken pywal file: says so, opens nothing.
- pywal palettes that are entirely grey: falls back to the owner's gradient.

---

### Task 1: Flags

**Files:** create `src/shared/looks.js`, `src/main/options.js`; modify `src/main/main.js`; test `test/options.test.js`

**Produces:** `STYLES`, `VISUALIZERS`, `COLORS` as `{ name: description }`;
`appArgs(argv) → string[]`; `parseOptions(args) → { options } | { help } | { error }`; `helpText() → string`

- [ ] Tests: defaults; `--style bare` and `--style=bare`; unknown name and missing value list the choices; unknown flag; help names every look
- [ ] Implement, run `npm test`, commit

### Task 2: Visualizers, colours, bare style, ×

**Files:** create `src/renderer/visualizers/{index,ridge,bars,wave}.js`, `src/main/wal.js`; modify `src/renderer/{visualizer,nowplaying,palette,app,curve}.js`, `index.html`, `styles.css`; tests `test/{looks,wal,bars,markup}.test.js`

**Produces:** each visualizer is `{ bandsPerChannel, draw(ctx, view), drawGlow(ctx, view) }`;
`readWalColors(path) → string[]` (throws with a readable message); `paletteFromHex(string[]) → rgb[3]`

- [ ] Tests: every listed visualizer is implemented; bar geometry stays inside the canvas at any width; wal parsing and failures; × is present and labelled
- [ ] Move the ridge drawing unchanged; compare its canvas calls with d8f969c
- [ ] Implement the rest, screenshot every combination, commit

### Task 3: Terminal swap

**Files:** create `src/main/terminal.js`, `src/main/kwin/swallow.js`; modify `src/main/main.js`; test `test/terminal.test.js`

**Produces:** `ancestorPids(pid, readStat) → number[]`; `hideTerminal({ auraPid, ancestors, run }) → Promise<boolean>`

- [ ] Tests: ancestor walk; process names containing spaces and brackets; resolves false when D-Bus fails
- [ ] Test live with a throwaway kitty window: quit and SIGKILL both restore it
- [ ] Commit

### Task 4: Finish

- [ ] Measure fps per visualizer, with nothing else running
- [ ] Update README, DESIGN.md, PRODUCT.md; commit
