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
aura -k                                # open beside the terminal instead
aura -h                                # every option
```

| Flag | Choices (first is the default) |
|---|---|
| `-s`, `--style` | `full` cover, title and progress · `bare` only the visualizer |
| `-v`, `--visualizer` | `ridge` smooth curve · `bars` dense, like cava · `wave` mirrored ribbon |
| `-c`, `--colors` | `cover` from the album cover · `cava` blue, purple, pink · `wal` your pywal colours |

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

Name it in `src/shared/looks.js`, which gives it a flag and a line in `--help`.

- **Visualizer:** add `src/renderer/visualizers/<name>.js` with `draw` and
  `drawGlow`, and list it in `index.js` there. `bars.js` is a short example.
- **Style:** add `.style-<name>` rules to `src/renderer/styles.css`.

## How it works

- `src/main/cava.js` runs cava with a generated config and reads raw frames
  from a FIFO (48 bands per channel, 60 fps).
- `src/main/playerctl.js` + `players.js` follow MPRIS via `playerctl --follow`
  and pick the player that most recently started playing.
- `src/main/artwork.js` + `nowplaying.js` turn cover URLs into data URLs and
  keep the old cover up until the new one has loaded.
- `src/main/options.js` reads the flags; `src/main/terminal.js` loads
  `kwin/swallow.js` into KWin, which swaps the terminal and aura.
- `src/renderer/` draws the window: `nowplaying.js` (cover, text, backdrop,
  song-change motion), `visualizer.js` (smoothing, palette
  and glow) with one file per look in `visualizers/`, and small tested helpers
  (`palette.js`, `motion.js`, `curve.js`, `format.js`).
