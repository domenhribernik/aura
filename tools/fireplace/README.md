# The fireplace room

`src/looks/styles/fireplace/room/` is rendered, not drawn. To render it again:

1. Unpack [Blender 4.5 LTS](https://download.blender.org/release/Blender4.5/) (checked against
   its published sha256) and the assets below into `~/.cache/aura-blender/blender` and
   `~/.cache/aura-blender/assets/<name>/`. Maps are named `Diffuse.jpg`, `Rough.jpg`,
   `nor_gl.jpg` and `Displacement.png`; models are the `.blend` with its `textures/`.
2. Run `./render.sh` (a quarter of an hour on 12 threads). `./render.sh 24` is a quick,
   rough one.

| File | Does |
|---|---|
| `scene.py` | builds the room and renders each light as a layer of its own |
| `props.py`, `shapes.py`, `materials.py` | logs, fir, stockings, candles; geometry and noise; surfaces |
| `bricks.py` | finds the single bricks in the photographed wall |
| `read.py`, `pack.py` | from Blender's layers to the WebP files the window loads |

Sizes and places are also in `room.js` of the style; change both. `scene.py` prints the corners of
the print, which belong in `PICTURES` there.

## Assets

All from [Poly Haven](https://polyhaven.com), licence [CC0](https://polyhaven.com/license).

| Asset | Used for |
|---|---|
| [red_brick_03](https://polyhaven.com/a/red_brick_03) (4K) | every brick |
| [rough_wood](https://polyhaven.com/a/rough_wood) (4K) | the mantel beam, split logs |
| [pine_bark](https://polyhaven.com/a/pine_bark) (4K) | the logs |
| [dark_wooden_planks](https://polyhaven.com/a/dark_wooden_planks) (4K) | the floor |
| [rock_surface](https://polyhaven.com/a/rock_surface) (2K) | the hearth |
| [white_plaster_rough_01](https://polyhaven.com/a/white_plaster_rough_01) (4K) | the wall beside the breast |
| [wood_table_worn](https://polyhaven.com/a/wood_table_worn) (4K) | the picture frame |
| [wooden_lantern_01](https://polyhaven.com/a/wooden_lantern_01) (2K) | the lantern |
| [Rockingchair_01](https://polyhaven.com/a/Rockingchair_01) (2K) | the chair in wide windows |

The fir, cones, stockings, baubles, candles, bow, logs and grate are modelled in `props.py` and
`scene.py`.
