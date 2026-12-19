# aura: looks as modules

Date: 2026-12-19
Status: approved in conversation

## Intent

Adding synthwave touched a dozen shared files. The owner expects to add more
styles like it, so adding a look should mean adding files, not changing the app.
A style comes with a visualizer and colours; the owner can swap either.

## Goals

- `src/looks/{styles,visualizers,colors}/` holds every look. Adding a file there
  gives it a flag value, a `--help` line and its place in error messages.
- A style names its default visualizer and colours; `-v` and `-c` replace just
  that one, in any order.
- Nothing outside `src/looks/` names a look, except `full` as the default style.
- Styles draw in a layer of their own that is always behind the ×.
- A look that can't work (no such visualizer, missing function) stops aura at
  launch with a message naming the file.

## Non-goals

- Any visible change to an existing look.
- Switching looks while aura runs, saved settings, looks from outside the repo.

## Approaches

1. **Discover looks from their folders.** Nothing to edit per look; the order in
   `--help` is alphabetical after the default. *Chosen by the owner.*
2. **A hand-kept list of looks.** Slightly simpler, one more file to edit every
   time. *Not chosen.*

## Contract

| Kind | Where | Default export |
|---|---|---|
| Style | `styles/<name>/index.js` + `style.css` | `about`, `visualizer`, `colors`, `createScene(stage)`, optional `horizon` (0..1 of the height) |
| Visualizer | `visualizers/<name>.js` | `about`, `bandsPerChannel`, `draw`, `drawGlow`, optional `ground: true` (it paints its own opaque ground) |
| Colours | `colors/<name>.js` | `about`, and `palette()` returning three rgb colours, or no `palette` to take them from the cover |

`createScene({ backdrop, scene, cover, visualizer, reducedMotion })` returns
`{ show(image, palette), frame(now, levels) }`.

## Builder's calls

- Colours run in the main process (pywal reads a file), which hands the window a
  finished palette.
- Only the chosen style's `style.css` is loaded, so styles can't affect each other.
- Helpers more than one look uses stay in `src/renderer/`.
- The window asks for the current song once its look has loaded, instead of
  main guessing when that is.
