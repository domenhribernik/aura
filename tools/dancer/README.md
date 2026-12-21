# The dancer

`src/looks/styles/dancer/her/` is made of open data: a drawn woman put together from three of
VRoid's free characters. To make it again (Python 3 with NumPy and Pillow):

```sh
cd tools/dancer
python3 fetch.py                                    # about 50 MB, to ~/.cache/aura-dancer
python3 body.py  ../../src/looks/styles/dancer/her  # her body and its picture
```

| File | Does |
|---|---|
| `fetch.py` | downloads what `body.py` reads |
| `body.py` | puts her together, makes her blonde and grown up, dresses her, writes `body.bin` and `her.webp` |
| `vrm.py` | reads VRoid's characters |

**Her moves** are not made here: they are numbers in the style's `moves.js`, legs and arms apart, and
its first lines say how to add one. Give it a `fit` (how lively the music should be), look at it at a slow
and a fast tempo, and run `test/dancer*.test.js`: they try everything she knows for jerks, for hands
in her body or before her face, and for feet that slide.

**Her looks** are at the top of `body.py`: how blonde (`BLONDE`), how large her head is (`HEAD`),
how long her legs are (`LONGER`), where the skirt begins (`WAIST`).

The skirt and the light are not in these files. They are worked out in the window (`dress.js`,
`her.glsl.js`). The top of the dress is painted into her picture as clear pixels, which the window
dyes; its edge is drawn by the shader from the same lines, so change `dressed()` in both.

## Sources and licences

| What | From | Licence |
|---|---|---|
| Face, body, hair | AvatarSample_F by pixiv's [VRoid Project](https://vroid.com), from [OpenGameArt](https://opengameart.org/content/vroid-studio-cc0-models) | listed there as CC0; the file itself allows commercial use, changes and redistribution, without credit |
| Shoes, irises, lashes, brows | AvatarSample_G, same place | the same |
| Skin, ponytail | HairSample_Female, same place | CC0, also in the file itself |
