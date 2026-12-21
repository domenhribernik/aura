# The late-night desk

`src/looks/styles/late-night/room/` is rendered, not drawn, like the fireplace. To render it again:

1. Set up Blender and its cache as in [../fireplace/README.md](../fireplace/README.md), with the
   assets below.
2. Run `./render.sh` (about six minutes on 12 threads). `./render.sh 24 400` is a quick, rough one.

| File | Does |
|---|---|
| `scene.py` | builds the desk, the room and the town, and renders each light as a layer of its own |
| `pack.py` | from Blender's layers to the WebP files the window loads |

It is rendered twice: with the monitor lying down (`wide`), and standing upright for tall windows
(`tall`). Geometry helpers, surfaces and `read.py` are the fireplace's.

Sizes and places are also in `desk.js` of the style, and the scale of each layer in `room.glsl.js`;
change both.

## Assets

All from [Poly Haven](https://polyhaven.com), licence [CC0](https://polyhaven.com/license).

| Asset | Used for |
|---|---|
| [natural_walnut_veneer](https://polyhaven.com/a/natural_walnut_veneer) (4K) | the desk |
| [desk_lamp_arm_01](https://polyhaven.com/a/desk_lamp_arm_01) (2K) | the lamp, its head turned down |
| [potted_plant_04](https://polyhaven.com/a/potted_plant_04) (2K) | the plant |

The monitor, keyboard, mug, window and town are modelled in `scene.py`.
