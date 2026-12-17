# aura

A music visualizer window for Linux, in the spirit of cava: it shows what's
playing — cover, title, artist, album, time — and a smooth spectrum that rises
from the bottom edge in the cover's own colours. Every song repaints the window.

It follows whichever player is active (Spotify, browsers, mpv — anything that
shows up in KDE's media controls), and reads audio the same way cava does.

## Run

```sh
aura                 # open the window
aura --verbose       # also print diagnostics (audio frames/s, palette, window size)
aura & disown        # give the terminal back
```

| Key | Does |
|---|---|
| space | play / pause |
| ← / → | previous / next |
| f | fullscreen (Esc leaves it) |
| q | quit |

Drag anywhere in the window to move it. Under a tiling script (Krohnkite) aura
gets a tile like any window; the layout adapts from narrow tiles to fullscreen.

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

## How it works

- `src/main/cava.js` runs cava with a generated config and reads raw frames
  from a FIFO (48 bands per channel, 60 fps).
- `src/main/playerctl.js` + `players.js` follow MPRIS via `playerctl --follow`
  and pick the player that most recently started playing.
- `src/main/artwork.js` + `nowplaying.js` turn cover URLs into data URLs and
  keep the old cover up until the new one has loaded.
- `src/renderer/` draws the window: `nowplaying.js` (cover, text, backdrop,
  song-change motion), `visualizer.js` (the ridge), and small tested helpers
  (`palette.js`, `motion.js`, `curve.js`, `format.js`).
