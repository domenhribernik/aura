// Draws the room round the screen. Null without WebGL 2: then the screen stands in the dark.
import { program, texture, upload } from '../../../renderer/gl.js';
import { ROOM_FRAGMENT } from './room.glsl.js';

const MOST_PIXELS = 1920 * 1200; // drawn smaller and stretched beyond this
const LAYERS = { uL: 'scrL', uC: 'scrC', uR: 'scrR', uLamp: 'lamp', uNight: 'night' };

async function load(name) {
  const image = new Image();
  image.src = new URL(`room/${name}.webp`, import.meta.url);
  await image.decode();
  return image;
}

export function createRoom(parent) {
  const canvas = Object.assign(document.createElement('canvas'), { className: 'room' });
  const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, depth: false });
  if (!gl) return null;
  parent.append(canvas);

  let kit = null; // what lives on the graphics card
  let shown = null; // the room that is on it
  let place = null;
  const pictures = new Map(); // by room, each a promise

  function build() {
    kit = {
      paint: program(gl, 'room', ROOM_FRAGMENT),
      layers: Object.fromEntries(Object.keys(LAYERS).map((key) => [key, texture(gl, { mips: true })])),
      plain: gl.createVertexArray(),
    };
    shown = null;
    if (place) furnish(place.name);
  }

  async function furnish(name) {
    if (!pictures.has(name)) {
      pictures.set(name, Promise.all(Object.values(LAYERS).map((layer) => load(`${name}-${layer}`))));
    }
    const all = await pictures.get(name);
    if (!kit || place.name !== name || shown === name) return;
    Object.keys(LAYERS).forEach((key, i) => upload(gl, kit.layers[key], all[i], { mips: true }));
    shown = name;
    canvas.classList.add('is-lit');
  }

  build();
  // The card may be reset, for example after sleep: put everything back on it.
  canvas.addEventListener('webglcontextlost', (event) => {
    event.preventDefault();
    kit = null;
  });
  canvas.addEventListener('webglcontextrestored', build);

  return {
    resize(next) {
      place = next;
      const dpr = window.devicePixelRatio || 1;
      const scale = Math.min(dpr, Math.sqrt(MOST_PIXELS / (innerWidth * innerHeight)));
      canvas.width = Math.max(2, Math.round(innerWidth * scale));
      canvas.height = Math.max(2, Math.round(innerHeight * scale));
      if (kit) furnish(place.name);
    },

    // shine: the light of the screen's left, middle and right.
    draw({ shine, lamp, night, time }) {
      if (!kit || !shown) return;
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.bindVertexArray(kit.plain);
      kit.paint.use(
        {
          uView: [place.half, place.tall, place.base],
          uUpright: shown === 'tall' ? 1 : 0,
          uGlass: place.glass,
          'uShine[0]': shine[0],
          'uShine[1]': shine[1],
          'uShine[2]': shine[2],
          uOthers: [lamp, night],
          uTime: time,
        },
        kit.layers,
      );
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    },
  };
}
