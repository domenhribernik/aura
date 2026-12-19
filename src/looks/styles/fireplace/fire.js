// The fire: a small simulation of hot air and burning gas on the graphics card, and the
// sparks that leave it. Everything is in hearth units: x from the middle of the hearth,
// y up from the floor, 1 is the window's height.
import { program, target } from '../../../renderer/gl.js';
import { BURNERS, createBreath } from './fire-breath.js';
import { MOST, STRIDE, createEmbers } from './embers.js';
import {
  CARRY,
  EASE,
  EMBER_FRAGMENT,
  EMBER_VERTEX,
  GATHER,
  GLARE,
  GLOW,
  GRAIN,
  SETTLE,
  SMEAR,
  STIR,
  bedFragment,
} from './fire.glsl.js';

export { SWAP_MS } from './embers.js';

const region = { left: -0.33, bottom: 0, right: 0.33, top: 0.46 };
const BOX = [region.left, region.bottom, region.right - region.left, region.top - region.bottom];
const CELL = 0.0033; // of the air, units
const FINEST = 760; // cells of gas across, at most
const EASES = 18;
const LONGEST = 0.021; // s in one go; a slower frame takes more of them
const PREROLL = { first: 90, again: 24 }; // steps before it is shown, so it already burns
const WRAP = 640; // s after which the noise may start again
const BURN = 3.8; // of a sheet's gas, a second

const stepsIn = (dtMs) => Math.ceil(dtMs / 1000 / LONGEST);

export function createFire(gl, { calm = false } = {}) {
  const breath = createBreath({ calm });
  const embers = createEmbers({ calm });
  const count = BURNERS.length;
  const shaders = {
    bed: program(gl, 'fire bed', bedFragment(count)),
    stir: program(gl, 'fire stir', STIR),
    gather: program(gl, 'fire gather', GATHER),
    ease: program(gl, 'fire ease', EASE),
    settle: program(gl, 'fire settle', SETTLE),
    carry: program(gl, 'fire carry', CARRY),
    smear: program(gl, 'fire smear', SMEAR),
    glow: program(gl, 'fire glow', GLOW),
    glare: program(gl, 'fire glare', GLARE),
    embers: program(gl, 'embers', EMBER_FRAGMENT, EMBER_VERTEX),
  };
  const plain = gl.createVertexArray();
  const swarm = gl.createVertexArray();
  const buffer = gl.createBuffer();
  const seenEmbers = new Float32Array(MOST * STRIDE);
  gl.bindVertexArray(swarm);
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  gl.bufferData(gl.ARRAY_BUFFER, seenEmbers.byteLength, gl.DYNAMIC_DRAW);
  for (const at of [0, 1]) {
    gl.enableVertexAttribArray(at);
    gl.vertexAttribPointer(at, 4, gl.FLOAT, false, STRIDE * 4, at * 16);
    gl.vertexAttribDivisor(at, 1);
  }
  gl.bindVertexArray(null);
  gl.bindBuffer(gl.ARRAY_BUFFER, null);

  const airSize = [Math.round(BOX[2] / CELL), Math.round(BOX[3] / CELL)];
  const airCell = airSize.map((v) => 1 / v);
  const pair = (...args) => [target(gl, ...args), target(gl, ...args)];
  const blank = (t) => {
    t.bind();
    t.textures.forEach((_, i) => gl.clearBufferfv(gl.COLOR, i, [0, 0, 0, 0]));
  };
  let air = pair(...airSize, 2); // flow; heat and curl
  let press = pair(...airSize);
  const still = target(gl, ...airSize); // flow with the pressure taken out
  const bed = target(gl, 1024, 4);
  [...air, ...press, still].forEach(blank);

  const grain = target(gl, 512, 512);
  gl.disable(gl.BLEND);
  gl.bindVertexArray(plain);
  pass(grain, program(gl, 'fire grain', GRAIN), {}, {});
  gl.bindVertexArray(null);
  gl.bindTexture(gl.TEXTURE_2D, grain.textures[0]);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.REPEAT);
  const noise = { uGrain: grain.textures[0], uBed: bed.textures[0] };

  let sheets = null;
  let glow = null; // the flames alone
  let seen = null; // and with the lens's glare
  let gasCell = null;
  const burners = new Float32Array(count * 4);
  let time = 0;

  function pass(to, shader, values, textures) {
    to.bind();
    shader.use(values, textures);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  function advance(dt) {
    time = (time + dt) % WRAP;
    const common = { uBox: BOX, uDt: dt, uTime: time, uCell: airCell, uLively: calm ? 0.5 : 1 };
    pass(bed, shaders.bed, { ...common, uBurners: burners }, { uGrain: grain.textures[0] });
    pass(air[1], shaders.stir, common, {
      ...noise,
      uFlow: still.textures[0],
      uHot: air[0].textures[1],
    });
    air.reverse();
    pass(press[1], shaders.gather, common, { uFlow: air[0].textures[0], uPress: press[0].textures[0] });
    press.reverse();
    for (let i = 0; i < EASES; i++) {
      pass(press[1], shaders.ease, common, { uPress: press[0].textures[0] });
      press.reverse();
    }
    pass(still, shaders.settle, common, { uFlow: air[0].textures[0], uPress: press[0].textures[0] });
    pass(sheets[1], shaders.carry, { ...common, uCell: gasCell, uBurn: BURN }, {
      ...noise,
      uSheets: sheets[0].textures[0],
      uFlow: still.textures[0],
    });
    sheets.reverse();
  }

  function simulate(dtMs, heat) {
    const steps = stepsIn(dtMs);
    gl.bindVertexArray(plain);
    for (let i = 0; i < steps; i++) {
      breath.step(dtMs / steps, heat);
      BURNERS.forEach((b, n) => burners.set([b.x, b.y, b.wide, breath.strength[n]], n * 4));
      advance(dtMs / 1000 / steps);
    }
  }

  return {
    region,
    light: breath.light,
    get texture() {
      return seen.textures[0];
    },
    resize(pixelsPerUnit) {
      const size = Math.min(FINEST, Math.max(160, Math.round(BOX[2] * pixelsPerUnit)));
      const high = Math.round((size * BOX[3]) / BOX[2]);
      if (glow?.width === size) return;
      const steps = glow ? PREROLL.again : PREROLL.first;
      sheets?.forEach((t) => t.free());
      glow?.free();
      seen?.free();
      sheets = pair(size, high);
      sheets.forEach(blank);
      glow = target(gl, size, high, 1, { mips: true });
      seen = target(gl, size, high);
      gasCell = [1 / size, 1 / high];
      gl.disable(gl.BLEND);
      for (let i = 0; i < steps; i++) simulate(1000 / 60, breath.heat || 1);
      gl.bindVertexArray(null);
    },
    step(dtMs, { heat }) {
      gl.disable(gl.BLEND);
      const dt = Math.min(100, Math.max(1, dtMs));
      simulate(dt, heat);
      embers.step(dt, { heat });
      // The spare sheets hold the smeared ones; the next step writes over them.
      pass(sheets[1], shaders.smear, { uBox: BOX, uDt: dt / 1000 / stepsIn(dt) }, {
        uSheets: sheets[0].textures[0],
        uFlow: still.textures[0],
      });
      pass(glow, shaders.glow, { uBox: BOX, uCell: gasCell, uTime: time }, {
        ...noise,
        uSheets: sheets[1].textures[0],
      });
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, glow.textures[0]);
      gl.generateMipmap(gl.TEXTURE_2D);
      pass(seen, shaders.glare, { uCell: gasCell }, { uFire: glow.textures[0] });
      gl.bindVertexArray(null);
    },
    burst() {
      breath.flare();
      embers.burst();
    },
    drawEmbers({ half, tall, base, height }) {
      const n = embers.project(seenEmbers, { tall, base });
      if (!n) return;
      gl.bindVertexArray(swarm);
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, seenEmbers, 0, n * STRIDE);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE);
      shaders.embers.use({ uView: [half, tall, base], uPixel: tall / height });
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, n);
      gl.disable(gl.BLEND);
      gl.bindVertexArray(null);
      gl.bindBuffer(gl.ARRAY_BUFFER, null);
    },
    free() {
      [...air, ...press, still, bed, grain, ...(sheets ?? []), glow, seen].forEach((t) => t?.free());
      gl.deleteVertexArray(plain);
      gl.deleteVertexArray(swarm);
      gl.deleteBuffer(buffer);
    },
  };
}
