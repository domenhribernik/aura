# aura — design

Date: 2026-12-17
Status: approved in conversation ("I love that, aura sounds nice, build it in its own window")

## Intent

A music visualizer in the spirit of cava, but in its own window and built to be
looked at: it shows what's playing (cover art, title, artist, album) and moves
with the music in a way that feels designed rather than diagnostic. It's ambient
eye-candy left on screen while listening — mostly watched, rarely touched.

The owner already runs cava tuned dense, fast and vibrant (500 bars, 120 fps,
blue→purple→pink gradient). That is the taste to respect: lively, saturated,
smooth.

## Goals

- Type `aura` in a terminal → a window opens and comes alive with the music.
- Backdrop: the current cover art, heavily blurred and darkened, filling the
  window, so every song sets its own mood.
- Foreground: the sharp cover as a square, the title large in a real typeface,
  artist · album beneath, a thin progress line with time.
- Visualizer: a smooth, mirrored spectrum curve (not bars), colored with a
  gradient taken from the cover. Bass hits make it glow slightly brighter; the
  cover breathes very slightly with the kick. Motion flows; it does not jitter.
- Song change: art, text and palette cross-fade over about a second.
- Paused: the curve settles into a calm, slowly breathing line.
- Nothing playing: a quiet "Nothing playing" state.
- Follows whichever player is active (the same one KDE's media tab shows):
  Spotify, browsers, mpv, anything on MPRIS.
- Keys: space play/pause, ←/→ previous/next, f fullscreen, q quit.
- Japanese/CJK titles render properly (e.g. 須田景凪).

## Non-goals (for now)

- Synced lyrics, a compact corner mode (noted as later ideas).
- Settings UI, themes picker, config files beyond the minimum.
- Packaging for other distros/desktops; this targets the owner's machine.

## Anti-goals (failure even if it "works")

- Looks like a generic dashboard or a default Electron app.
- Jittery, flickery or laggy motion; dropped frames on the AMD Vega iGPU.
- Visualizer that's dead when music plays, or noisy when it doesn't.
- Text that's unreadable over bright covers.

## Constraints

- KDE Plasma on Wayland, PipeWire (with pulse compat), kitty terminal.
- Integrated AMD Radeon Vega GPU: keep per-frame GPU work modest. Blur is
  applied to a static backdrop (composited once per track), never per frame.
- Spotify is the main player; its art URLs are `https://i.scdn.co/...`. Other
  players may give `file://` art or none.
- Available: Node 22, cava 2.4.1, playerctl, Noto Sans CJK fonts.

## Approaches

1. **In kitty, like cava** — the terminal itself becomes aura. Sharp art via
   kitty's image protocol; curve drawn in truecolor braille. Cheap and familiar,
   but no glow/blur and type is fixed to the terminal font. *Not chosen.*
2. **Its own window** — launched from the terminal, opens a GPU-rendered window
   that can go fullscreen, with real typography, blur and glow. *Chosen by the
   owner.*
3. **KDE Plasma widget/wallpaper** — lives on the desktop. QML-only, tied to
   Plasma, awkward to make an ambient fullscreen piece. *Dropped.*

## How it's built (builder's calls, stated to the owner)

- **Shell:** Electron. Chromium gives reliable canvas/CSS blur on Wayland, and
  Node is already installed. (pywebview/WebKitGTK: weaker canvas performance;
  PySide6/QML: large download, harder typography.)
- **Audio:** cava spawned as a child process with a generated config, raw ASCII
  output on stdout, stereo. cava 2.4.1's stereo raw layout was verified on this
  machine: the first half of each frame is the left channel ordered bass→treble,
  the second half is the right channel ordered treble→bass. aura normalizes this
  into `left[]` and `right[]`, both bass→treble, values 0..1.
- **Now playing:** `playerctl --all-players metadata --follow --format …`
  streams one line per player on every change and once per second with the
  position. aura keeps a table of players and picks the active one: the most
  recently *Playing* player; if none is playing, the most recently updated
  paused one; else nothing.
- **Artwork:** fetched in the main process (http(s) via `fetch`, `file://` via
  disk) and handed to the window as a data URL, so the window can read pixels
  for the palette and `file://` art works.
- **Controls:** `playerctl -p <player> play-pause|next|previous`.
- **Launch:** `aura` on PATH via a symlink in `~/.local/bin`.

## Edge cases

- No player / player closes → "Nothing playing", curve idles.
- Player without art or art fetch fails → backdrop falls back to a gradient in
  the owner's blue→purple→pink; palette falls back to the same.
- Unknown length (live streams) → progress line hidden.
- Long titles → wrap to two lines, then ellipsis.
- cava missing or crashes → the window still shows now-playing; curve idles;
  restart cava with backoff.
- Window resizes from small to fullscreen; layout adapts (narrow → stacked).

## Left to the builder

The visual world — typeface, exact layout, palette extraction rules, curve
shape and glow, easing curves — is settled during the build with the
impeccable design skill, within the goals above.
