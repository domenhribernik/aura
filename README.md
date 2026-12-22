# aura

A music visualizer window for Windows and Linux: it shows what's playing — cover,
title, artist, album, time — and a smooth spectrum that rises from the bottom edge
in the cover's own colours. Every song repaints the window.

It follows whichever player is active: Spotify, browsers, mpv — anything that shows
up in the media controls of Windows or of your Linux desktop.

## Run

```sh
aura                                   # takes the terminal's place until you quit
aura -s bare                           # only the visualizer
aura -s synthwave                      # the cover as a neon sunset
aura -s tokyo                          # a getaway through Tokyo at night
aura -s vinyl                          # a record on a table, one for each song
aura -s fireplace                      # a brick hearth at Christmas, the cover on the mantel
aura -s cat                            # a brown cat that the visualizer bothers
aura -s late-night                     # coding while the town sleeps, the music in the code
aura -s dancer                         # a woman who dances to whatever you play
aura -s cafe                           # for a coffee shop's screen: its name and colours
aura -k                                # open beside the terminal instead
aura -h                                # every option
```

| Flag | Choices |
|---|---|
| `-s`, `--style` | `full` cover, title and progress (the default) · `bare` only the visualizer · `synthwave` the cover as a setting sun · `tokyo` a night drive, the cover on the dashboard's display · `vinyl` a record player from above, the cover on the label · `cat` a round brown cat sitting on the visualizer, in soft daylight · `fireplace` a fire in a brick hearth at Christmas, the cover on the mantel · `late-night` a programmer's desk at night, the music rolling through the code on the screen · `dancer` a woman dancing on a dark stage, the music a wall of light behind her · `cafe` a coffee shop's wall: its name, its colours, a calm pool |
| `-c`, `--colors` | `cover` from the album cover · `beige` clay, sand, oat · `blush` light pink, cream, peach · `sage` sage, moss, straw · `cava` blue, purple, pink · `wal` your pywal colours · `neon` pink, violet, cyan · `christmas` candlelight, amber, ember |

Every style has a visualizer made for it: the smooth curve in `full` and `bare`, a
wireframe landscape in `synthwave`, the city skyline in `tokyo`, rings around the record
in `vinyl`, a curtain of fairy lights in `fireplace`, the smooth curve again in `cat`, where it gives way under the cat's weight, lines of code that the music rolls through in `late-night`, a wall of light in `dancer`, and the surface of a pool in `cafe`. The colours go with any of them: `synthwave` and `tokyo` start in `neon`,
`fireplace` in `christmas`, `cat` in `beige`, the others in `cover`, and `-c` changes that. `aura -s synthwave -c cover` is a sunset in each
song's colours.

In `cat`, the spikes in the music set the cat's mood. Slow, gentle music nudges it and it
sulks. Rock, electronic music and anything else with big spikes frightens it, throws it in
the air and costs it its temper, and it runs to the calmest spot it can find. Every colour
is kept soft there, and purple is left out: `aura -s cat -c blush` is light pink.

In `late-night`, the code on the screen is aura's own: the functions that are drawing it at that
moment. The music rolls through it, line by line, and every beat types a few letters. Skip a song
and the cursor sweeps the old one off the screen (go back and it sweeps the other way); a song
that plays to its end scrolls off like a terminal. Pause, and the last waves roll out, the screen
dims and the town comes forward.

In `dancer`, she finds the beat by listening, so she dances to anything, from any player. She has
eleven moves for her legs and sixteen for her arms, and mixes them as she likes: easy ones
for a ballad, bigger ones for a loud chorus. When the tempo changes she needs a moment to notice and
another to get into it, as you would. She turns into every new song. Pause, and she stands and
waits. Her dress is the colour of the cover, and her hair, brown, blonde or red, is whichever
suits it.

### On a coffee shop's screen

```sh
aura -s cafe --tv                              # full screen, all day
aura -s cafe --settings ~/shops/harbour.json   # one file for each shop
aura -s cafe --settings examples/cafe/norda.json   # an example shop, with a logo
```

What you change in the panel is saved to the file you opened, the example too. Its logo is
also there by itself, in `examples/cafe/norda-logo.svg`.

`cafe` shows the shop's name or logo, the song and its cover, and a pool whose surface
moves with the music. The pool fills as the song goes on. At the next song it floods the
screen and drains off the new one. When nothing has played for a few seconds, or the music
has been paused for two minutes, the shop's sign has the screen to itself.

Press `s` (or the sliders beside the ×) to make it a shop's own. Every change shows at once
and is saved as you make it:

| Setting | What it does |
|---|---|
| Shop name, Logo | the sign. A logo takes the place of the name. A plain background is cut away, and a logo that wouldn't show on the wall is painted in one colour |
| Message | one line on the pool: the wifi, today's special, the opening hours |
| Colours from | the shop's two colours, or new ones with every song |
| Shop colour, Second colour | six ready pairs, or any others. Everything else follows from them, and the words always stay readable |
| Background | light, dark, or light by day and dark from an hour you choose until 6:00. It turns with a song, never in the middle of one |
| Lettering | plain, round or classic; all three set Japanese too |

They are kept in `~/.config/aura/cafe.json` (on Windows `%APPDATA%\aura\cafe.json`), or in the file you give to `--settings`. That file
holds the logo too, so it is all you need to move a shop to another computer. `-c` overrides
the colours while it is typed.

`--tv` works with every style: it opens full screen, keeps the screen awake, and hides the
pointer and the × until the mouse moves. In `cafe` the sign and the words also wander a few
pixels, so nothing stands on the same spot all day.

`-k` is short for `--keep-terminal`, and `-h` for `--help`.

To make a look your usual one, add an alias to `~/.zshrc`, for example
`alias aura='aura -s vinyl'`. In PowerShell, add `function aura { aura.cmd -s vinyl @args }`
to the file that `$PROFILE` names.

| Key | Does |
|---|---|
| space | play / pause |
| ← / → | previous / next |
| f | fullscreen (Esc leaves it) |
| s | settings, in a style that has them (`cafe`) |
| q, or the × at the top right | quit |

Drag anywhere in the window to move it. Under a tiling script (Krohnkite) aura
gets a tile like any window; the layout adapts from narrow tiles to fullscreen.

The terminal is hidden, not closed: it comes back when aura quits, even after a
crash. Krohnkite puts new windows last, so aura lands in the terminal's own tile
when that terminal was the last window you opened. Other tabs in the same
terminal window hide with it. This needs KWin; elsewhere, Windows included, the terminal just stays.

## Install

### Windows

Needs Windows 10 or 11 and Node 22+, nothing else. In the project's folder:

```sh
npm install
npm link
```

Then type `aura` in any terminal. The first start downloads Electron, and the first
`tokyo` takes a few seconds while the graphics card gets ready. After a `git pull`,
run `npm install` again if `package.json` has changed.

### Linux

Needs Node 22+, `cava`, and `playerctl`.

```sh
npm install
npx install-electron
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
  styles/<name>/<any>.js      its visualizer, and whatever else it needs
  colors/<name>.js            three colours
```

Each file has a default export with an `about` line for the help, and:

- **Style:** `visualizer` (below), `colors`, the name of the ones it starts in, and `createScene(stage)`, which returns
  `{ show(image, palette), frame(now, { bass, treble, kick }) }`. `show` runs for
  each song (`image` is null without a cover), `frame` on every frame. Draw in
  `stage.scene`, `stage.cover` and `stage.backdrop`: they always stay behind the
  ×. A scene that draws the words itself can add `song({ title, meta, artist, playing,
  empty, artPending })` and `time({ elapsed, total, done })` (null when unknown), and one that
  places the visualizer itself finds its canvases in `stage.spectrum` and
  `stage.spectrumGlow`; `tokyo` does both. Add `horizon` (0 to 1) if the visualizer should stand on a line.
  Add `focus()`, returning `{ x, y, r }` in window pixels, if the visualizer runs around
  something in the scene.
  Add `settings` if its owner can change it: aura then gives it a panel, a file and the
  `s` key, and the scene gets the values in `stage.settings` and every change in
  `settings(values)`. The kinds of field are listed in `src/renderer/settings.js`.
  `stage.ownColors` is false when the colours were typed with `-c`.
  `bare` is the shortest example; `synthwave` draws everything itself.
- **Visualizer:** an object the style imports, with `bandsPerChannel`, `draw(ctx, view)`
  and `drawGlow(...)`. What is in `view` is listed in `src/renderer/visualizer.js`.
  `styles/full/ridge.js` is a short example, and any style can import it.
- **Colours:** `palette()`, returning three `[r, g, b]` colours, bass first.

The rooms in `fireplace` and `late-night` were rendered with Blender. The README in
`tools/fireplace/` and `tools/late-night/` says how to do that again, and lists the free textures
and models they use. The woman in `dancer` is made of open data: free characters of
the VRoid Project; see `tools/dancer/README.md`.

Helpers for drawing and colour are in `src/renderer/` (`paint.js`, `palette.js`,
`motion.js`, `curve.js`, `cover.js`). A folder in `colors/` is
ignored, so helpers can live in one.

## How it works

- `src/main/platforms/` holds what differs between systems: who hears the music, who
  knows the song, and whether the terminal can make way. `index.js` says what a system
  has to bring, and everything else in aura is shared.

On Windows:

- `src/renderer/ears.js` listens to what the computer plays, and `spectrum.js` turns it
  into bands. Nothing is recorded, and the screen isn't captured.
- `src/main/windows/players.ps1` watches Windows' media controls, in the PowerShell that
  comes with Windows. `players.js` turns that into the same states as on Linux.

On Linux:

- `src/main/cava.js` runs cava with a generated config and reads raw frames
  from a FIFO (48 bands per channel, 60 fps).
- `src/main/playerctl.js` + `players.js` follow MPRIS via `playerctl --follow`
  and pick the player that most recently started playing.
- `src/main/terminal.js` loads `kwin/swallow.js` into KWin, which swaps the
  terminal and aura.

On both:

- `src/main/artwork.js` + `nowplaying.js` turn cover URLs into data URLs and
  keep the old cover up until the new one has loaded.
- `src/main/looks.js` finds the looks; `options.js` reads the flags.
- `src/main/settings.js` keeps a style's settings; `src/renderer/panel.js` shows them.
- `src/renderer/` draws the window. `app.js` loads the chosen style, `nowplaying.js` does the text, progress and palette, and
  `visualizer.js` the smoothing and glow.

### macOS, one day

aura doesn't run there yet. macOS isn't Linux underneath, so it needs a file of its own in
`src/main/platforms/`: a way to hear the computer (the window's own ears may do, once
Electron can capture the system's sound there) and a way to read what's playing, which is
the harder part, as Apple keeps that to itself. The window, the looks and the `aura`
command wouldn't change.
