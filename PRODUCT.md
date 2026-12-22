# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Stack

delegated: Electron 45 window with plain HTML/CSS/Canvas 2D (no framework). Chosen because Chromium renders canvas and blur reliably on KDE Plasma Wayland and Node was already installed; stated to the owner on 2026-12-17.

## Users

One person: the owner, on their own Linux desktop (KDE Plasma, Wayland, kitty terminal) and, from 2026-12-21, on a Windows 11 PC, listening mostly through Spotify. aura runs while they listen, on screen beside or behind their work, sometimes fullscreen. It is glanced at, rarely touched.

From 2026-12-20 also coffee shops, as paying clients of the owner: one style, `cafe`, made for a TV on their wall. It runs all day in a bright room, is read from 3 to 6 metres by guests who ask "what song is this?", and is set up once by someone who is no programmer. There the shop leads, not aura: its name and colours, and nothing that says aura.

## Product Purpose

A music visualizer in its own window: it shows what's playing (cover, title, artist, album, time) and moves with the music. Success: it looks good enough to leave open all evening, the song is readable at a glance from across the desk, and the motion feels designed, not diagnostic.

## Positioning

It reads the "now playing" signal the desktop's own media controls use (MPRIS on Linux, the system media controls on Windows) and hears what the computer plays, so it follows whatever player is active with no setup, and every song recolours the whole window from its own cover.

## Operating Context

Started by typing `aura` in a terminal, whose place it takes until it quits. Runs alongside Spotify (primary), browsers and mpv. Evening use in a dim room is typical. Integrated AMD Radeon Vega GPU: effects must stay cheap. Keys: space play/pause, ←/→ previous/next, f fullscreen, s settings (in a style that has them), q quit; a faint × also quits.

## Capabilities and Constraints

- Follows the most recently started playing MPRIS player; falls back to the most recent paused one.
- Audio spectrum in stereo, 48 bands per channel, 60 fps: from cava on Linux, from aura's own ears on Windows, where nothing else has to be installed (the owner's call, 2026-12-21).
- On Windows covers are at most what the player hands to the system: 300 × 300 from Spotify.
- Covers arrive as https (Spotify CDN) or file:// URLs, or not at all (ads, podcasts).
- Titles are often Japanese (e.g. 須田景凪, 私以外私じゃないの); kana, kanji and Latin must all render well.
- Looks are chosen by flag (`--style`, `--colors`); the original look is the default. Each style has one visualizer, made for it; colours combine with all of them (the owner's call, 2026-12-19). `synthwave`, `tokyo`, `vinyl`, `fireplace`, `cat`, `late-night`, `dancer` and `cafe` have scenes of their own.
- A style can have settings, saved as they are changed; only `cafe` does. `--tv` is for a screen on a wall.
- aura hears and reads the computer it runs on: music from a phone or another box doesn't reach it.
- Not yet: synced lyrics, a compact corner mode, starting by itself with the computer, several messages in turn.

## Brand Commitments

- Name: aura (lowercase).
- The owner's cava gradient is part of their taste and is aura's fallback palette: #4169E1 → #8A2BE2 → #DA70D6.
- Pinned composition (owner-approved): blurred, darkened cover backdrop filling the window; sharp square cover; large title in a clean typeface; artist · album beneath; thin progress line with time; smooth mirrored spectrum curve coloured from the cover; bass makes it glow brighter and the cover breathe; ≈1 s cross-fade on song change; calm breathing line when paused; quiet "Nothing playing" state.

## Evidence on Hand

Real content arrives live from the owner's player; no stored assets. Test fixtures in `test/fixtures/` use a real Spotify cover URL.

## Product Principles

1. The song leads: cover and title are the loudest things on screen; everything else recedes.
2. Ambient first: nothing blinks, nothing demands attention, nothing needs a click.
3. Every song brings its own colour (in `cafe` the shop does, unless it wants the songs'); the owner's gradient is the fallback, never a theme on top.
4. Smooth over busy: motion flows; jitter is a bug.
5. Cheap on the GPU: a visualizer that drops frames has failed at its one job.
