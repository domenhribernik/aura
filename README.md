# aura

A music visualizer window for Linux, in the spirit of cava: it shows what's
playing — cover, title, artist, album, time — and a smooth spectrum that rises
from the bottom edge in the cover's own colours. Every song repaints the window.

It follows whichever player is active (Spotify, browsers, mpv — anything that
shows up in KDE's media controls), and reads audio the same way cava does.

## Run

```sh
aura                                   # takes the terminal's place until you quit
aura --style bare --visualizer bars    # looks combine freely
aura -s bare -v bars                   # the same, shorter
aura -s synthwave                      # the cover as a neon sunset
aura -s tokyo                          # a getaway through Tokyo at night
aura -k                                # open beside the terminal instead
aura -h                                # every option
```

| Flag | Choices |
|---|---|
| `-s`, `--style` | `full` cover, title and progress (the default) · `bare` only the visualizer · `synthwave` the cover as a setting sun · `tokyo` a night drive, the cover on the dashboard's display |
| `-v`, `--visualizer` | `ridge` smooth curve · `bars` dense, like cava · `wave` mirrored ribbon · `grid` wireframe landscape · `skyline` Tokyo, lit floor by floor |
| `-c`, `--colors` | `cover` from the album cover · `cava` blue, purple, pink · `wal` your pywal colours · `neon` pink, violet, cyan |

A style brings its own visualizer and colours: `ridge` and `cover` for `full` and
`bare`, `grid` and `neon` for `synthwave`, `skyline` and `neon` for `tokyo`. Type `-v` or `-c` to change either, for
example `aura -s synthwave -c cover` for a sunset in each song's colours.

`-k` is short for `--keep-terminal`, and `-h` for `--help`.

To make a look your usual one, add an alias to `~/.zshrc`, for example
`alias aura='aura --visualizer bars'`.

| Key | Does |
|---|---|
| space | play / pause |
| ← / → | previous / next |
| f | fullscreen (Esc leaves it) |
| q, or the × at the top right | quit |

Drag anywhere in the window to move it. Under a tiling script (Krohnkite) aura
gets a tile like any window; the layout adapts from narrow tiles to fullscreen.

The terminal is hidden, not closed: it comes back when aura quits, even after a
crash. Krohnkite puts new windows last, so aura lands in the terminal's own tile
when that terminal was the last window you opened. Other tabs in the same
terminal window hide with it. This needs KWin; elsewhere the terminal just stays.

## Install

Needs Node 22+, `cava`, and `playerctl`.

```sh
npm install
ln -sf "$PWD/bin/aura" ~/.local/bin/aura
```

On Ubuntu 24.04+ / KDE neon, Chromium's sandbox needs an AppArmor rule (the
same kind Ubuntu ships for VS Code and Discord). It names this folder's
Electron binary, so update the path inside it if you move the project:

```sh
sudo install -m 644 packaging/apparmor/aura-electron /etc/apparmor.d/
sudo apparmor_parser -r /etc/apparmor.d/aura-electron
```

## Develop

```sh
npm test                                              # unit + process tests
aura --screenshot out.png --size 1280x800 --after 3000  # offscreen capture
aura --fake test/fixtures/long-cjk.json               # fixed now-playing state
aura --fps                                            # log frames per second
```

Design decisions live in `DESIGN.md`; product facts in `PRODUCT.md`.

### Adding a look

Add its file under `src/looks/`. That alone gives it a flag, a line in `--help`
and a check at launch that says what is missing. Nothing else has to change.

```
src/looks/
  styles/<name>/index.js      a scene: what the window looks like
  styles/<name>/style.css     its layout; every rule starts with .style-<name>
  visualizers/<name>.js       what the music looks like
  colors/<name>.js            three colours
```

Each file has a default export with an `about` line for the help, and:

- **Style:** `visualizer` and `colors`, the names of the two it comes with
  (`-v` and `-c` replace them), and `createScene(stage)`, which returns
  `{ show(image, palette), frame(now, { bass, treble, kick }) }`. `show` runs for
  each song (`image` is null without a cover), `frame` on every frame. Draw in
  `stage.scene`, `stage.cover` and `stage.backdrop`: they always stay behind the
  ×. A scene that draws the words itself can add `song({ title, meta, playing,
  empty })` and `time({ elapsed, total, done })` (null when unknown), and one that
  places the visualizer itself finds its canvases in `stage.spectrum` and
  `stage.spectrumGlow`; `tokyo` does both. Add `horizon` (0 to 1) if the visualizer should stand on a line.
  `bare` is the shortest example; `synthwave` draws everything itself.
- **Visualizer:** `bandsPerChannel`, `draw(ctx, view)` and `drawGlow(...)`. What
  is in `view` is listed in `src/renderer/visualizer.js`. Add `ground: true` if it
  paints a landscape of its own, so styles leave theirs out. `bars.js` is a short
  example.
- **Colours:** `palette()`, returning three `[r, g, b]` colours, bass first.

Helpers for drawing and colour are in `src/renderer/` (`paint.js`, `palette.js`,
`motion.js`, `curve.js`, `cover.js`). A folder in `visualizers/` or `colors/` is
ignored, so a look's own helpers can live in one.

## How it works

- `src/main/cava.js` runs cava with a generated config and reads raw frames
  from a FIFO (48 bands per channel, 60 fps).
- `src/main/playerctl.js` + `players.js` follow MPRIS via `playerctl --follow`
  and pick the player that most recently started playing.
- `src/main/artwork.js` + `nowplaying.js` turn cover URLs into data URLs and
  keep the old cover up until the new one has loaded.
- `src/main/looks.js` finds the looks; `options.js` reads the flags.
- `src/main/terminal.js` loads `kwin/swallow.js` into KWin, which swaps the
  terminal and aura.
- `src/renderer/` draws the window. `app.js` loads the chosen style and
  visualizer, `nowplaying.js` does the text, progress and palette, and
  `visualizer.js` the smoothing and glow.
