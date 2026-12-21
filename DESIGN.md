---
name: aura
description: A music visualizer window where every song repaints the room in its own cover's colours.
colors:
  fallback-royal-blue: "#4169E1"
  fallback-blue-violet: "#8A2BE2"
  fallback-orchid: "#DA70D6"
  ink: "#FFFFFF"
  ink-soft: "rgb(255 255 255 / 0.8)"
  track: "rgb(255 255 255 / 0.2)"
typography:
  title:
    fontFamily: "M PLUS 1 Variable, Noto Sans CJK JP, sans-serif"
    fontSize: "clamp(2.25rem, 1rem + 3.6vw, 5.25rem)"
    fontWeight: 800
    lineHeight: 1.06
    letterSpacing: "-0.02em"
  title-empty:
    fontFamily: "M PLUS 1 Variable, Noto Sans CJK JP, sans-serif"
    fontSize: "clamp(2.25rem, 1rem + 3.6vw, 5.25rem)"
    fontWeight: 300
    lineHeight: 1.06
    letterSpacing: "-0.02em"
  meta:
    fontFamily: "M PLUS 1 Variable, Noto Sans CJK JP, sans-serif"
    fontSize: "clamp(1rem, 0.7rem + 0.9vw, 1.375rem)"
    fontWeight: 500
    lineHeight: 1.35
  time:
    fontFamily: "M PLUS 1 Variable, Noto Sans CJK JP, sans-serif"
    fontSize: "0.875rem"
    fontWeight: 500
    letterSpacing: "0.02em"
    fontFeature: "tnum"
rounded:
  cover: "6px"
  track: "2px"
spacing:
  title-to-meta: "0.5em"
  meta-to-progress: "1.5rem"
  progress-gap: "0.875rem"
  ridge-below-text: "24px"
components:
  cover:
    rounded: "{rounded.cover}"
    size: "min(44vh, 34vw)"
  progress-track:
    backgroundColor: "{colors.track}"
    rounded: "{rounded.track}"
    height: "3px"
  progress-fill:
    backgroundColor: "{colors.ink}"
---

# aura: design system

Recorded from the built window (2026-12-17), merged with the contract written
before the build. Where they differed, the build wins and the change is noted.

## Overview

**North Star: The room re-tints.** Each song repaints the whole window from its
own cover: a deepened, slowly drifting field made from the cover, the sharp
cover and a heavy title in white ink, and a luminous ridge of sound rising from
the bottom edge in the cover's lifted colours. No chrome, panels or borders.
It refuses the category default of a black void with a neon bar graph.

Scene: one person at a desk in a dim room in the evening, the window on a
second screen, in a tiling tile, or fullscreen. That forces a dark, saturated,
luminous field: deep enough to sit beside other windows at night, coloured
enough never to read as a black void.

## Colors

There is no fixed theme. The cover is the palette, and the owner's cava gradient
is the fallback.

### Fallback (the owner's cava gradient)
- **Royal Blue** (#4169E1), **Blue Violet** (#8A2BE2), **Orchid** (#DA70D6):
  used unlifted for the ridge and backdrop when there is no cover. A black and
  white cover gives silver and grey instead (the Palette Rule).

### Neutral
- **Ink** (#FFFFFF): title, progress fill.
- **Ink Soft** (white at 80 %): artist · album, times, empty-state hint.
- **Track** (white at 20 %): progress track.

### Named Rules
**The Backdrop Rule.** The backdrop is the cover drawn into a 64 × 64 canvas and
stretched to cover the window (the bilinear upscale is the blur; no CSS filter
runs per frame), scaled 1.3 and drifting. Recipe, in order: `blur(4px)
saturate(1.6)` draw; a 30 % `color` wash of two palette pools (top-left colour
1, bottom-right colour 3); on dark covers a `screen` of the same pools at
`0.5 × clamp((0.25 − meanLuminance) / 0.25)`; finally `multiply` by
rgb(97 97 97). The brightest possible pixel is 97/255, so Ink holds ≥ 6:1
and Ink Soft ≥ 4.5:1 on every cover. *(The build added the wash and the
dark-cover lift: cream covers read muddy grey and black covers read as a void
without them.)*

**The Palette Rule.** From a 64 × 64 draw of the cover: a pixel is colourful at
OKLCH C ≥ 0.06 and 0.25 ≤ L ≤ 0.92, and **1 %** of them is enough (3 % dropped
the gold outline of a black-and-gold cover). With fewer, look again for faint
tints: C ≥ 0.015 and L ≤ 0.98, at least **5 %** of the pixels (Eve's おとぎ, a
drawing on white, gives terracotta and mint). Still too few → the cover is black
and white: colour 1 is silver (L 0.92), colour 3 grey (L 0.72), and colour 2 lies
between them where the cover's median lightness lies between its 10th and 90th
percentiles. A grey has no hue, so every tone made from it is grey too. Otherwise pixels vote into 24
hue buckets weighted by chroma; take up to 3 hues ≥ 30° apart (derive missing
ones at ±28°); lift each to L 0.72–0.90, C 0.08–0.20, gamut-mapped by chroma.
Order: dominant first.

**The Ridge Colour Rule.** Horizontal gradient mirrored about the centre:
colour 1 at the bass (centre), colour 2 at 30 % out, colour 3 at the edges.

## Typography

One family sets kana, kanji and Latin: **M PLUS 1** (variable 100–900, self-hosted
from `@fontsource-variable/m-plus-1`, loaded per Unicode range), fallback
Noto Sans CJK JP. Most of the owner's music has Japanese titles; one face at
matching weight beats a Latin face beside a mismatched system fallback.

### Hierarchy
- **Title** (800, `clamp(2.25rem, 1rem + 3.6vw, 5.25rem)`, 1.06, −0.02em):
  `text-wrap: balance`, two lines then ellipsis. Japanese titles get
  `lang="ja"` and `word-break: auto-phrase`, so they break between phrases.
- **Meta** (500, `clamp(1rem, 0.7rem + 0.9vw, 1.375rem)`, 1.35): one line then
  ellipsis; artist · album, skipping whichever is missing.
- **Time** (500, 0.875rem, +0.02em, tabular numerals).
- **Empty title** (300): "Nothing playing", with the hint "Play something in
  Spotify or any media player." in Meta.

## Layout

**Wide (≥ 900 px and landscape).** Cover side `min(44vh, 34vw)`, left edge 9vw,
centred at 42 % height. The text block starts 4vw right of the cover, ends 6vw
from the right edge, and its bottom aligns with the cover's bottom: title →
meta → progress (elapsed, track, total).

**Narrow or portrait** (including half-screen tiling tiles). Cover side
`min(62vw, 40vh)`, centred, top 9vh; text centred 2.5rem below it, width
`min(32rem, 84vw)`.

**No cover** (ads, files without art) **and nothing playing.** The cover slot is
empty and the text block takes the cover's place, vertically centred on 42 %
(36vh when narrow). No stand-in square. While a new cover is still loading
the slot is kept, so the text never jumps when the cover lands.

**The Ridge Ceiling Rule.** The ridge canvas is 40vh tall (28vh narrow); its
peaks reach at most 95 % of that and never above 24px below the text block's
bottom edge, with a floor of 30 % of the canvas. *(The contract had peaks
passing behind the cover; live peaks hit the 14px times, so legibility won.)*

## Elevation & Depth

Flat field, one lifted object. The cover alone casts a shadow
(`0 2.4vmin 6vmin rgb(0 0 0 / 0.45)`, offset plus soft blur, no border), drawn
on the image itself so an empty slot casts nothing. Depth otherwise comes from
the ridge's glow: the same shape at quarter resolution with `blur(3px)`,
stretched, blended `plus-lighter` at opacity `(0.3 + 0.5 × bass) × presence`.

## Shapes

Cover radius 6px; progress track 3px tall, radius 2px, no knob (keys only).
The ridge is a smooth curve through the band points (quadratic midpoints),
closed to the bottom edge; fill alpha 0.55 at its top fading to 0.1 at the
bottom; 2px edge stroke in the ridge colours mixed 25 % toward white at 0.95.

## Components

- **Cover:** stacked image layers; a new cover enters with the focus pull
  (below) over the old one, which is removed when the entrance ends. Paused:
  `saturate(0.75) brightness(0.85)` over 400 ms. Bass: `scale(1 + 0.014 × bass)`.
- **Ridge:** 48 bands per channel, mirrored (left treble at x = 0, bass meeting
  in the centre, right treble at x = width). Per band: gate at 0.04, then
  approach with attack 35 ms and release 180 ms, toward
  `max(audio, breathing line)`, where breathing is
  `0.05 + 0.025 × (0.5 + 0.5 sin(2πt / 5.5 s + 3x))`. Not playing → presence
  eases to 0.7. No frames for 250 ms → audio targets drop to zero.
- **Bare style** (`--style bare`): the visualizer takes the whole window over the
  usual backdrop; cover, text and progress are hidden.
- **Fixed colours** (`--colors cava|wal`): replace the cover's palette in the
  visualizer and the backdrop wash. pywal colours are lifted by the Palette Rule.
- **Grid** (`synthwave`): a wireframe landscape in perspective, 44 columns
  a side. The far row is the live spectrum (bass beside the road, treble at the
  edges, left channel on the left); rows then roll to the front edge at 6.5 a
  second. Peaks colour 3, floor colour 1, land in colour 1's dusk hue. The four
  columns beside the centre stay flat. A kick sends a band of light down it in
  850 ms. Paused: 0.9 rows a second, sinking flat (1.2 s time constant).
- **Skyline** (`tokyo`): a night city, one band a building, bass in
  the middle, left channel on the left. Windows light from the roofline beside the road up, in whole
  floors, colour 1 at the foot to colour 3 at the top; 13 % of their light is always
  on. Tokyo Tower in the centre climbs with the bass and is always orange.
- **Ripple** (`vinyl`): 24 bands per channel bent into one closed line,
  bass at the two sides, treble at the top and bottom, smoothed until it has no corners.
  A kick (or 1.3 s without one) sends out a copy that spreads for 5.2 s, easing into a
  circle and fading from colour 1 to 3.
- **Lights** (`fireplace`): a curtain of fairy lights on the chimney breast, 24 wires a side,
  one a band, bass beside the picture and treble at the ends, left channel on the left. Each
  wire lights from the mantel up, so the lit tops draw one wave across the wall (rise 25 ms,
  fall 260 ms on top of the engine's, neighbours blended twice). Colour 1 at the bass to
  colour 3 at the ends; unlit bulbs keep 3.5 %. The bulbs light the bricks behind them.
- **Ridge by daylight** (`cat`): the Ridge above, in the same motion, filled 0.8 fading to 0.3 with
  a 2px edge in a deeper tone, at most 36 % of the window high. It flattens by 85 % under the
  cat, over about a cat's width, so the cat rests on it. Its glow multiplies instead of adding.
- **Code** (`late-night`): a page of code, every line on a curve of its own, bass in the middle. The
  sound comes in at the lowest lines and rolls up, 46 ms a line; the lowest three move with the
  beat itself. A line rises at most 52 % of the code’s height and 16 % of its width, half that at the top, and the one
  being typed only 16 % of it, so that it can be read. Lines in front hide what is behind them.
  Flat code is at 42 %; where it is lifted it is at full light, tinted with the song's colour, on a
  1.5px line with a little light below it. In silence it is an ordinary page of code.
- **Wall of light** (`dancer`): the curve of the Ridge as light on the wall behind her, its bands
  leaning on each other so it has no corners, bass where she stands. Rises in 25 ms, falls in 60.
  A bright line, light under it, a haze above, all of it again in the polished floor. It is also
  what lights her edges: treble, bass, treble, from three sides.
- **Pool** (`cafe`): the 48 bands averaged to 12 swells a side, bass in the middle, treble lifted
  up to 1.7 times, smoothed twice with their neighbours and once more in time (rise 80 ms, fall
  420 ms). Two slow waves (23 s and 37 s) keep it alive in silence. Opaque: a lip 1.6vh thick in
  the second colour, the pool below it. No glow, no gradient. Only the band it moves in is a
  canvas (40vh); a flood lifts that band with a plain block below it.
- **Settings panel** (a style with `settings`; only `cafe`): a white sheet, 24rem wide, at the
  right. Changes show at once behind it. Opened with `s` or the sliders beside the ×.
- **Close (×):** 48px target in the top right corner, 16px glyph, ink at 0.45,
  full ink on hover or keyboard focus. The one on-screen control.
- **Progress:** extrapolated from the last position while Playing; hidden when
  length or position is unknown.

### The synthwave scene (`--style synthwave`)

The one look that is a place rather than the cover's room. Its visualizer is the
grid, its colours `neon` (#FF2E93, #9D5CFF, #2DE2FF) unless `-c` is typed.

- **Horizon** at 60 % height, set in the style's `index.js`; the sky, the sun's
  clip, the visualizer and the reflection all follow it.
- **Sun:** the cover as a disc `min(52vh, 62vw)` across, a tenth of it below the
  horizon. Clear above 34 %, melting through colour 1 turned +50° into colour 1;
  seven gaps from 57 % down, widening. Dark covers are screened with sunlight, so
  a black one still glows. No cover: the sunlight alone. Bass: scale +3.5 %, halo
  +12 % and brighter. Paused: 62 % opacity.
- **The Dusk Rule.** Night colours are colour 1 turned toward blue-violet (OKLCH
  hue 285), by 70° at most, so no palette gives a brown or maroon sky.
- **Text** sits centred on the road 4vh below the horizon, over a soft dark pool.
  The title is chrome (white, ice blue, pink), repeated per line, capped at 7.4vh
  so two lines and the progress still fit a 480 × 320 window.
- **Stars** answer to the treble; a shooting star on a big hit, at most one every 11 s.
- **Song change:** the old sun sets in 800 ms, the new one rises in 1700 ms.
- **Reduced motion:** suns cross-fade; no swell, pulses or shooting stars; the land
  only glides.

### The tokyo scene (`--style tokyo`)

You are driving an 80s Japanese coupe on a wet expressway, and the police are
behind you. It brings `skyline` and `neon`. Real light on drawn shapes: lamps and
beacons move over a 3D cabin, whose folds are inked and whose shadows fall half in steps.

- **The display** is flat, black and flush with the dashboard, one sheet of gloss trim
  with the dials. Like them it is vacuum fluorescent: teal and amber on black, times in
  seven segments, the title in pale teal. It shows cover, title (up to three lines,
  shrinking before it is cut), artist · album, time, and 再生 or 一時停止.
  *(The owner turned down a first version, a CRT in a box, on 2026-12-19.)*
- **Right-hand drive.** Display left of centre, wheel and dials right.
- **The car ahead** is 3D too (`coupe.glsl.js`): an orange wide-body with a wing, four
  ring lamps and neon under its sills. It slides through the bends and smokes its tyres.
- **The Solid Building Rule.** Roadside buildings are boxes with every wall you could see
  from the road, a gap to the next one, and often a hut on the roof. Lamps warm the side
  toward the road; the wall facing you has the dusk hue. Every sign hangs on a wall or stands on a
  roof. *(The owner turned down flat fronts on 2026-12-20.)*
- **The Open Skyline Rule.** The visualizer shows over the roofs: the road is an expressway
  on stilts, so buildings stand one to three floors above it, never more. A test
  keeps three quarters of the city's width moving in view. Only the city plays the music:
  a third of the near windows are lit, and they never change. *(The owner could not see the
  visualizer past taller buildings, and found near windows lighting to it too much, 2026-12-20.)*
- **The Fogged Mirror Rule.** Nothing in the mirror has a shape. It is misted glass with
  red and blue soaking through it, spilling a little onto the roof.
- **The charm** on the mirror is a 交通安全 omamori, "traffic safety", with a brass
  bell. It swings with the bends and the kick; lamps behind it glow through the cloth.
- **Music is the chase.** Playing: about 165 to 210 km/h with the bass, red and blue over
  the cabin, and a patrol car on the shoulder now and then. Paused: an easy 25 km/h, and
  the lights fade from the mirror.
- **The Beacon Rule.** Police light is a rotating beacon, a soft sweep 1.15 times a
  second per colour. Never a strobe: three flashes a second is the safety limit.
- **Fixed colours:** lamps are amber, police red and blue, display and dials teal and
  amber, the car ahead orange. Sky, haze, signs and city follow the palette.
- **Song change:** the display fills in cell by cell from the left in 900 ms, and a green
  expressway sign names the song as the next exit.
- **Reduced motion:** a slow drive; no cell effect, bumps, slides, sign or roadside patrol car.

**Windows of any shape** (`cabin.js`). Wide windows are sized by their height. Below
6:5 (width : height) the scene is sized by its width, so nothing is cropped, and the
height to spare is shared: a third to the sky, where the city also stands taller, and
two thirds to the dashboard. The display grows to the full width as the wheel slides
out of view. From about 5:8 the dials move to the console under the display, and the
words move under the cover beside a large clock. Nothing jumps while a window is
dragged, except the dials' one move.

**How it stays cheap.** The cabin's shape is ray-marched once per window size, 16
samples over 16 frames; each frame only lights it. Only the car ahead is marched live,
in the small part of the window it covers. `roadside.js` lists 24 plots a side, and the
street shader meets them as plain boxes, nearest first. Without WebGL 2 the window falls back to
the `full` look.

### The vinyl scene (`--style vinyl`)

A tabletop from above with one record on it, and nothing else. It brings `ripple` and
`cover`. *(The owner asked for simple and minimal: tokyo has too much going on,
2026-12-19.)* There is no case around the platter: the table is the deck.

- **The table** is matte, in colour 1's hue: L 0.5 under the lamp to 0.27 far from it,
  C about 0.06, with a fine grain. Never lighter, so white words stay legible.
- **The record** is `min(28.5vh, 37vw)` in radius, centred at 41.5 %. The cover is its
  label, 43 % across (a real one is a third; the cover has to be recognised). Without a
  cover the label is two halves in the song's colours.
- **One lamp**, top left. The two fans of light on the grooves stay still and only the
  label turns, as on a real record.
- **The Arm Rule.** The arm is the progress bar: first groove at 0:00, last groove at
  the end. Only the two times are written down.
- **Speed:** a turn takes 5.4 s, a third of 33⅓ rpm, so it is calm to sit beside.
- **Song change:** the arm lifts and swings clear, the record is carried off to the left
  (650 ms), the next is set down (950 ms), and the arm lowers. It waits for its cover.
  Every new title is another record, even from the same album.
- **Paused:** the record slows to a stop and the arm lifts off it. **Nothing playing:** the
  bare platter, the arm at rest.
- **Reduced motion:** records cross-fade in place and turn at a quarter of the speed.

### The fireplace scene (`--style fireplace`)

A brick hearth in a dark room on a winter evening, seen from the front. It brings `lights` and
the `christmas` colours: candlelight #FFCF8F, amber #FFB270 and ember #FF9A78. *(Two drawn
versions were turned down, one as too cartoonish and the pastel one as uglier still; the owner
asked for real brick, a hyper-realistic fire with sparks, a few Christmas things and a
visualizer that is not the fire, 2026-12-19.)*

- **The Photograph Rule.** A frame should pass for a still from a film. The room is not drawn
  but path-traced from real materials (`tools/fireplace`); whatever is added live (fire,
  flames, bulbs, embers) is added as light, before the film curve, never as a shape on top.
- **The room comes in layers of light:** the fire's left and right, the candles and the little
  lights, the curtain, the night from a window. The shader mixes them as bright as each is at
  that moment, so the fire lights real brick. Warm and dim; the night is the only cool thing.
- **The fire** never goes out: banked when paused or with nothing playing, full when playing,
  a little higher with loudness. The music is in the curtain, not in the flames.
- **Christmas, but not cluttered:** a fir garland with steady tiny lights, cones and baubles,
  two knitted stockings, two candles, a lantern. No tree.
- **The Candle Rule.** The two candles are the progress bar: tall at 0:00, low at the end.
  Only the two times are written down.
- **The cover** is a print in a walnut frame leaning on the bricks. It takes the room's light,
  but only a quarter of its tint, so its colours stay its own. Without one a wreath hangs there.
- **`-c`** colours the curtain and what it lights. Fire, candles and room stay as they are.
- **The words** lie on the dark boards below the hearth, white, ≥ 4.5:1 at the fire's brightest.
- **Song change:** about 900 embers burst out of the fire and fly up past the mantel. After
  800 ms they are thickest, and only then does the old cover burn away from the new one
  (1.3 s, from below, with a glowing edge) and do the words change; the candles grow back.
- **Windows of any shape:** at least 0.92 of a window height is shown across. A narrow window
  has fewer wires that share all the bands, a larger picture and larger words. Past what was
  rendered, the room fades into the dark.
- **Reduced motion:** a slower fire, no burst; cover and words cross-fade.
- **How it stays cheap:** the light of the room was worked out once, by Blender. A frame is the
  fire's simulation, one full-window pass and the bulbs. Without WebGL 2 the window falls back
  to the `full` look.

### The cat scene (`--style cat`)

The `full` style in soft daylight, with a round brown tabby on the curve. It brings `beige`.
*(A first version was a flat cartoon, with a fat outlined wave and an orange cat. The owner
found the wave too cartoonish, the colours flashy and the cat clunky, 2026-12-20.)*

- **Only the cat is a cartoon.** Ink outline, flat fur, three stripes on the forehead, two on the
  back, a ringed tail. It is a cat of its own in the manner of Pusheen. Wall, cover, words and
  curve are those of `full`, light instead of dark, moved up to leave it room to jump.
- **The Quiet Colour Rule.** Whatever `-c` or a cover brings is kept to its hue: wall L 0.89 to
  0.95 at C ≤ 0.042, curve L 0.76 at C ≤ 0.07. Never purple: hues 272 to 350 become dusty blue or
  light pink, and where pink would meet blue the second becomes sand (tested for every pair).
- **Dark words.** Ink is #4A3A30, ≥ 4.5:1 on every wall (tested).
- **The Spike Rule** (`ear.js`). A spike is the spectrum jumping above where it was 160 ms ago,
  by more than 1.5 × what is usual. *Storm* is how much it has been rising over 4 s. Measured
  through cava on 23 recordings: piano and strings 0.02 to 0.04, folk 0.09, anything with drums
  0.12 to 0.21. Real genres are future work, with the Spotify API (the TODO in `ear.js`).
- **Feelings** (`feelings.js`) are never set by hand. Storm wears on its nerves, a big spike
  frightens it for a moment, each throw costs it some temper, and all of that heals. They
  give ten moods: asleep, dozing, bothered, content, relieved, watchful, startled, scared,
  cross, and hit. A face is numbers, so one turns into the next.
- **Gentle:** it lies there, bothered, glancing at what nudged it. After too much of that it gets
  up and lies down somewhere quieter.
- **Lively:** spikes throw it, away from where they are and never into the words. It runs to the
  calmest valley and keeps off places it was thrown. Left alone for 3 s it creeps back to look.
- **The Weight Rule** (`body.js`). Nothing moves by itself. Every foot stands on its own spot and
  steps when left behind, never more than two at once; the body hangs over them on a spring;
  head, ears and tail follow late. It turns its head, it is never mirrored or squeezed flat.
- **Song change:** it is startled, and the cover comes into focus as in `full`.
- **Reduced motion:** it walks away slowly; it is never thrown, tilted or ducked.

### The late-night scene (`--style late-night`)

A programmer's desk, late: it is quiet, no one else is awake, and the music is on. It brings
`cover`. *(The owner asked for late-night coding, with a way of its own to pause and to skip.
A Claude jumping on the curve was tried and taken out: something that jumps on the curve is what
`cat` is. The code itself plays the music instead, 2026-12-21.)*

- **The Screen Rule.** The song and the music are on the screen and nowhere else. They are
  drawn as a screen draws them, so they can be flat; everything round the
  screen is a photograph (path-traced, `tools/late-night`), as in the fireplace.
- **The screen lights the room**, in three upright strips in the song's colours, each as bright as
  what is on it: treble, bass, treble. The lamp and the town keep still.
- **The town is asleep:** about one window in twenty is lit, and none ever changes.
- **The code is aura's own**, read back from the running functions. Up to three files side by side,
  always the same ones for a song. One line is being typed, six
  letters at once on every beat.
- **Skipped:** the cursor grows as tall as the screen (130 ms) and sweeps once round it, out at one
  side and in at the other (780 ms). The code heaps up before it, and the old song goes out in a
  stretch of light and loose characters. To the song before: the other way. The room goes dark
  behind it. **Played to its end:** the old song scrolls off in 720 ms. Then the title is typed, the
  cover loads in twelve steps and the code comes down (900 ms).
- **Paused:** the last waves roll out at the top and the code lies flat. The screen dims to a fifth of
  its light and the night outside comes forward, as it does when eyes get used to the dark. INSERT
  becomes NORMAL and the cursor breathes. **Nothing playing:** the same.
- **Type:** M PLUS 1 Code, the usual face's fixed-width sister, so Japanese titles fit in.
- **Windows of any shape:** below 0.72 (width : height) the monitor stands upright, in a room
  rendered for it. Height left over goes to the desk and the sky.
- **Reduced motion:** the lines move together, less than half as high; songs cross-fade; no sweep,
  scroll, flying letters or typed titles.
- Without WebGL 2 the screen stands in the dark, without code.

### The dancer scene (`--style dancer`)

A woman dances on a dark, polished stage, in a dress of the song's first colour. It
brings `cover`. *(The owner asked for a beautiful woman whose dance fits every song, slow or
fast, with the song out of her way, 2026-12-21. The first one was a realistic body with cloth and
hair that swung by physics. It was taken out the same day: she twitched when she stood, moved
wildly to fast music and was not pretty.)*

- **She is drawn, not rendered:** an anime-like grown woman with eyes of an ordinary size, an
  ordinary figure, shoes, and a bodice and skirt to below the knee. Flat colours in two tones, a soft step
  between them, a ring of light on her hair, the wall's light at her edges. No shadows fall on
  her; hers falls on the floor. Her skin keeps its
  own colour. **Her hair is brown, blonde or red, chosen to suit the dress** *(the owner's
  call, 2026-12-21; hair in the dress's own hue was tried and taken out)*: blonde to red, orange,
  blue and violet, brown to pink and yellow, red to green, teal and grey. Never the one the dress is
  like. Her brows go with it. Hair and dress change over 700 ms, together.
- **She dances like someone at a party, not on a stage** *(the owner's call, 2026-12-21: the recorded
  dancers of the first version, ballet and salsa cut into phrases, were "so stiff and so
  unrealistic")*. Loose, chill, a little playful: hips first, heels that lift, soft hands with the
  palms down. No ballet arms, no poses held, nothing wild.
- **The Flow Rule** (`moves.js`, `dance.js`). There are no clips. Every move is a closed curve over 1 to
  8 beats without a corner in it, and she always does all of them, most with a weight of 0. To change
  is to let one weight sink while another rises, over about two beats. Eleven moves for the legs and
  sixteen for the arms change at different times, so they mix. Nothing may ever be set at once: what
  has to change goes through a `glide`.
- **One part after the other:** ribs come 0.14 beats after the hips, hands 0.17, the head 0.24, and a
  hand trails its forearm. She lingers where a movement ends. That is what makes her soft.
- **The Reaction Rule** (`groove.js`). She has a beat of her own. A new tempo reaches her as it would
  anyone: hardly at all in the first quarter second, half way after one, there after three. How
  lively she is follows in the same way, a little slower. If the ear hops to twice or half the beat she
  goes on as she was, and if it loses the beat she keeps hers for a while. Above 168 a minute she
  takes every other beat.
- **Her weight is real.** A foot stands still or steps, one at a time, off the leg that rests; her hips
  ride on whichever foot carries her and come up only as high as both legs reach.
- **Now and then the music takes her:** for four or eight beats she dances up to 30 % larger, then lets go
  again, at least twelve beats apart.
- **Energy** makes her moves larger and picks others (`fit`), it never makes them jerky. In the
  tests (new songs, pauses, jumps of tempo) no part of her trunk is accelerated by more than 30 m/s²
  (the recorded version: 98).
- **The Stillness Rule.** Nothing on her is simulated. The skirt's shape is worked out from her
  pose in every frame (`dress.js`): it goes round her legs and never through them, makes a round over
  a raised knee, has eleven folds and opens when she turns. The ponytail turns toward where it would
  hang. When she stands still, everything does; she only breathes and blinks.
- **Nothing goes through anything** (`poise.js`): her arms are held off her body, gently, and her
  hands stay out of the way to her face.
- **The ear** (`pulse.js`) finds tempo and beat in the last eight seconds. The count of beats never
  jumps: it catches up. No beat, no guess: about 72 a minute. On 38 songs of known tempo it was right
  for 28 and at half or double for 6 more. It takes about four seconds to notice that a song has changed its tempo.
- **Song change:** on the next beat she turns round into it, about two and a half seconds, while the
  colours change (700 ms). Now and then she turns without a reason.
- **Paused, or nothing playing:** she comes to rest within two seconds, breathes, and the light sinks.
- **The words** are at the left, the cover above them, where she never comes; the light is dimmed
  behind them. Below 1.2 (width : height) they are below her feet.
- **Reduced motion:** at most a third of the energy, smaller moves, and she never turns round.
- Without WebGL 2: cover and words where they were, over the cover's colours, with the Ridge.

### The cafe scene (`--style cafe`)

For clients: a wall painted in the shop's colour, on a TV. It looks like the shop's own sign,
not like an app, so it reverses aura's first rule: the shop colours the room, and a song's
colours stay inside its cover (a setting gives them the room).

- **Size:** everything in `--u`, a hundredth of the height of the largest 16:9 picture that
  fits. Title 10 (down to 5.8 for long ones, three lines at most), sign 6, artist 4.6, message
  3.8: nothing a guest can't read from across the room. Margins 7vw.
- **Layout:** sign top left, cover (50) right, the words' foot level with the cover's at 60vh.
  Upright screens stack them. No cover: the words take the width.
- **Shades:** made in OKLCH from the shop's two colours. A deep one (L < 0.6) is the pool, under
  a wall of its own hue at L 0.875; a light one is the wall, over a pool at L 0.34, with yellows
  turned toward red so that they don't go olive. By day the shop's colour is used exactly. In
  the evening the wall is L 0.24 and the pool L 0.45 to 0.57. Ink ≥ 4.5:1 and the message ≥ 3:1
  for every colour; a test walks through them all. No purple from songs.
- **The pool is the progress:** its surface rests at 86 % of the window's height as a song
  starts and at 77 % as it ends. No bar, no times, no album.
- **The flood** is the song change: up in 1.7 s, 0.35 s full while the wall is repainted, down in
  2.6 s. The sign turns to the wall's colour where the pool covers it. It waits up to 1.5 s for a
  cover. The evening and the closed sign come with a flood too.
- **Closed:** 4 s of nothing or 2 min of pause, and the sign stands alone, up to 2.9 times larger.
- **Lettering:** Figtree, Nunito or Besley, each with a Zen face for Japanese. *(The Zen faces
  alone had no č, š or ž.)*
- **All day:** sign, words and cover wander by up to 0.7 of `--u` over 12 minutes.
- **Left out on purpose:** beans, cups, steam, paper, clocks, QR codes.
- **Reduced motion:** the wall fades instead of flooding; the surface only swells.

### Motion

The one authored moment is the song change: **the song comes into focus.**

| Moment | Spec |
|---|---|
| New cover | `blur(18px) scale(1.06) opacity 0` → sharp, 900 ms `cubic-bezier(0.16, 1, 0.3, 1)` |
| New title | karaoke wipe, `clip-path: inset(0 100% 0 0)` → `inset(0)`, 700 ms, same curve, 150 ms delay |
| New meta | opacity, 400 ms ease-out, 230 ms delay |
| Backdrop | cross-fade 1200 ms |
| Palette | linear-light blend, 300 ms time constant (≈ 1 s) |
| Drift | `scale(1.3)` ±2 % translate, ±1.5° rotate, 48 s alternate |

`prefers-reduced-motion`: cover and title change by opacity only (400 ms), no
cover pulse, no drift; the ridge keeps moving (it is the content) with release
300 ms.

## Do's and Don'ts

- **Do** take every colour from the cover (a fixed palette only when asked for by flag, or by the synthwave, tokyo, fireplace, cat and cafe styles); a black and white cover gives silver and grey; fall back to the owner's gradient only when there is no cover.
- **Do** keep every effect cheap: per frame, one device-resolution canvas, one quarter-resolution glow canvas, and transforms. Measured: 60 fps; renderer ≈ 12 % of one core on the AMD Vega iGPU. The synthwave scene, offscreen at 1080p: 60 fps, renderer ≈ 22 % and GPU process ≈ 46 % of one core (ridge, same test: 13 % and 25 %). The tokyo scene at 1080p: 60 fps, with 7.7 ms of GPU time a frame (cabin 4.6, car ahead 1.8, city and road 0.8, bloom 0.5); 8.7 ms in a 960 × 1080 tile. Solid roadside buildings (2026-12-20) then added 0.7 ms to city and road at 1080p, and 0.2 ms in the tile. The vinyl scene, offscreen at 1080p: 60 fps, renderer 18 % and GPU process 32 % of one core (`full`, same test: 22 % and 40 %). The fireplace scene, same test: 60 fps, renderer 13 % and GPU process 31 % of one core (`full`, same test: 21 % and 39 %). The cat scene, offscreen at 1080p: 60 fps, renderer 24 % and GPU process 40 % of one core (`full`, same test: 21 % and 37 %). The cafe scene, offscreen at 4K: 59 fps, and 60 while it floods (`full`, same test: 58); with a canvas as large as the window it was 37. The late-night scene, offscreen at 1080p: 60 fps, also while a song is swept away, renderer 28 % and GPU process 47 % of one core (`full`, same test: 22 % and 42 %). The dancer scene, offscreen at 1080p: 60 fps, renderer 36 % and GPU process 38 % of one core (`full`, same test: 16 % and 34 %).
- **Do** keep text legible over anything (`cat` has its own rule): the backdrop ceiling (≤ 97/255) and the ridge ceiling are what guarantee it.
- **Don't** add on-screen controls, panels, borders or labels beyond the × (asked for by the owner, 2026-12-18); the song leads. The one exception is a style with settings, which has sliders beside the ×; `--tv` hides both.
- **Don't** change the default look to add a new one: a new look is its own file in `src/looks/` (README, Adding a look).
- **Don't** stand in for a missing cover with a gradient tile; let the text take its place.
- **Don't** offer visualizers apart from their style: each is made for one scene and looks wrong in the others. `bars`, `wave` and the `--visualizer` flag were removed for this (the owner, 2026-12-19).
- **Don't** animate CSS `filter` or `backdrop-filter` per frame; the focus pull runs once per song.
