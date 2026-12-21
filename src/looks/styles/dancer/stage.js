// Draws the stage and her on it. A frame is: her shadow, her reflection, the room, herself
// (with smooth edges, only in the part of the window where she is), what glows, and the film.
import { program, target, texture, upload } from '../../../renderer/gl.js';
import { BODY_FRAGMENT, BODY_VERTEX, DRESS_FRAGMENT, DRESS_VERTEX, SHADOW_FRAGMENT, forShadow } from './her.glsl.js';
import { FILM_FRAGMENT, GLOW_FRAGMENT, ROOM_FRAGMENT } from './stage.glsl.js';
import { cross, dot, sub, unit } from './bones.js';

const MOST_PIXELS = 1920 * 1200; // drawn smaller and stretched beyond this
const SHADOW = 1024;
const REACH = 1.28; // metres to either side of her that are drawn
export const WAVE = 256;

async function load(name) {
  const image = new Image();
  image.src = new URL(`her/${name}.webp`, import.meta.url);
  await image.decode();
  return image;
}

// Null without WebGL 2.
export async function createStage(parent, body, dress) {
  const canvas = Object.assign(document.createElement('canvas'), { className: 'stage-light' });
  const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, depth: false, powerPreference: 'high-performance' });
  if (!gl?.getExtension('EXT_color_buffer_float')) return null;
  parent.append(canvas);
  const picture = await load('her');
  let kit = null;
  let size = null;

  function buffer(kind, data, use = gl.STATIC_DRAW) {
    const b = gl.createBuffer();
    gl.bindBuffer(kind, b);
    gl.bufferData(kind, data, use);
    return b;
  }

  function build() {
    kit = {
      body: program(gl, 'body', BODY_FRAGMENT, BODY_VERTEX),
      dress: program(gl, 'dress', DRESS_FRAGMENT, DRESS_VERTEX),
      bodyShadow: program(gl, 'body shadow', SHADOW_FRAGMENT, forShadow(BODY_VERTEX)),
      dressShadow: program(gl, 'dress shadow', SHADOW_FRAGMENT, forShadow(DRESS_VERTEX)),
      room: program(gl, 'room', ROOM_FRAGMENT),
      glow: program(gl, 'glow', GLOW_FRAGMENT),
      film: program(gl, 'film', FILM_FRAGMENT),
      plain: gl.createVertexArray(),
      picture: texture(gl, { mips: true }),
    };
    upload(gl, kit.picture, picture, { mips: true });

    kit.her = gl.createVertexArray();
    gl.bindVertexArray(kit.her);
    const attribute = (at, data, count, type, normal, whole = false) => {
      buffer(gl.ARRAY_BUFFER, data);
      gl.enableVertexAttribArray(at);
      if (whole) gl.vertexAttribIPointer(at, count, type, 0, 0);
      else gl.vertexAttribPointer(at, count, type, normal, 0, 0);
    };
    attribute(0, body.points, 3, gl.FLOAT, false);
    attribute(1, body.normals, 4, gl.BYTE, false, true);
    attribute(2, body.uvs, 2, gl.UNSIGNED_SHORT, true);
    attribute(3, body.joints, 4, gl.UNSIGNED_BYTE, false, true);
    attribute(4, body.weights, 4, gl.UNSIGNED_BYTE, true);
    attribute(5, body.blinks, 4, gl.SHORT, true);
    buffer(gl.ELEMENT_ARRAY_BUFFER, body.triangles);

    kit.skirt = gl.createVertexArray();
    gl.bindVertexArray(kit.skirt);
    kit.cloth = buffer(gl.ARRAY_BUFFER, dress.grid, gl.DYNAMIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 24, 0);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 24, 12);
    buffer(gl.ELEMENT_ARRAY_BUFFER, dress.triangles);

    gl.bindVertexArray(null);

    const numbers = (wide, high, linear) => {
      const t = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, t);
      gl.texStorage2D(gl.TEXTURE_2D, 1, linear ? gl.RGBA16F : gl.RGBA32F, wide, high);
      for (const [key, value] of [[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_MIN_FILTER, linear ? gl.LINEAR : gl.NEAREST], [gl.TEXTURE_MAG_FILTER, linear ? gl.LINEAR : gl.NEAREST]]) gl.texParameteri(gl.TEXTURE_2D, key, value);
      return t;
    };
    kit.wave = numbers(WAVE, 1, true);

    kit.shadow = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, kit.shadow);
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, SHADOW, SHADOW);
    for (const [key, value] of [[gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE], [gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL], [gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, key, value);
    kit.shadowOn = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, kit.shadowOn);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, kit.shadow, 0);
    gl.drawBuffers([gl.NONE]);
    if (size) allocate();
  }

  // A picture with depth: smooth ones have four samples a pixel and are copied out.
  function solid(wide, high, samples) {
    const store = (format) => {
      const r = gl.createRenderbuffer();
      gl.bindRenderbuffer(gl.RENDERBUFFER, r);
      if (samples) gl.renderbufferStorageMultisample(gl.RENDERBUFFER, samples, format, wide, high);
      else gl.renderbufferStorage(gl.RENDERBUFFER, format, wide, high);
      return r;
    };
    const depth = store(gl.DEPTH_COMPONENT24);
    const flat = target(gl, wide, high);
    let on = null;
    let colour = null;
    if (samples) {
      colour = store(gl.RGBA16F);
      on = gl.createFramebuffer();
      gl.bindFramebuffer(gl.FRAMEBUFFER, on);
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, colour);
    } else flat.bind();
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, depth);
    return {
      texture: flat.textures[0],
      bind() {
        flat.bind();
        if (on) gl.bindFramebuffer(gl.FRAMEBUFFER, on);
      },
      done() {
        if (!on) return;
        flat.bind();
        gl.bindFramebuffer(gl.READ_FRAMEBUFFER, on);
        gl.blitFramebuffer(0, 0, wide, high, 0, 0, wide, high, gl.COLOR_BUFFER_BIT, gl.NEAREST);
        gl.bindFramebuffer(gl.READ_FRAMEBUFFER, null);
      },
      free() {
        flat.free();
        gl.deleteRenderbuffer(depth);
        if (colour) gl.deleteRenderbuffer(colour);
        if (on) gl.deleteFramebuffer(on);
      },
    };
  }

  function allocate() {
    for (const t of kit.targets ?? []) t.free();
    const { width: w, height: h } = canvas;
    const part = Math.min(w, Math.ceil(2 * REACH * size.view.lens[0] * 0.5 * w * 1.06));
    kit.part = part;
    kit.sharp = solid(part, h, 4);
    kit.mirror = solid(Math.ceil(part / 2), Math.ceil(h / 2), 0);
    kit.roomOn = target(gl, Math.ceil(w * 0.75), Math.ceil(h * 0.75));
    kit.glowOn = target(gl, Math.ceil(w / 4), Math.ceil(h / 4), 1, { mips: true });
    kit.targets = [kit.sharp, kit.mirror, kit.roomOn, kit.glowOn];
  }

  build();
  canvas.addEventListener('webglcontextlost', (event) => {
    event.preventDefault();
    kit = null;
  });
  canvas.addEventListener('webglcontextrestored', build);

  return {
    canvas,
    // view: { eye: [x, y, distance], lens: [x, y, shift x, shift y] }
    resize(view) {
      size = { view };
      const dpr = window.devicePixelRatio || 1;
      const scale = Math.min(dpr, Math.sqrt(MOST_PIXELS / (innerWidth * innerHeight)));
      canvas.width = Math.max(2, Math.round(innerWidth * scale));
      canvas.height = Math.max(2, Math.round(innerHeight * scale));
      if (kit) allocate();
    },

    draw({ view, bones, cloth, blink, wave, light, she, tint, dye, hair, quiet, time }) {
      if (!kit) return;
      const { width: w, height: h } = canvas;
      const { eye, lens } = view;
      const cam = [...eye, 0];

      // The part of the window she is in.
      const middle = ((she[0] - eye[0]) * lens[0] * eye[2]) / (eye[2] - she[2]) + lens[2];
      const wide = kit.part / w;
      const where = Math.max(-1 + wide, Math.min(1 - wide, middle));
      const crop = [1 / wide, 1, -where / wide, 0];

      const ahead = unit(sub(light.keyAt, [she[0], 0.95, she[2]]));
      const right = unit(cross([0, 1, 0], ahead));
      const up = cross(ahead, right);
      const centre = [she[0], 0.95, she[2]];
      const sun = new Float32Array([right, up, ahead.map((v) => -v)].flatMap((axis, i) => {
        const k = 0.5 / (i < 2 ? 1.35 : 2.4);
        return [axis[0] * k, axis[1] * k, axis[2] * k, 0.5 - dot(axis, centre) * k];
      }));

      gl.bindBuffer(gl.ARRAY_BUFFER, kit.cloth);
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, cloth);
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
      gl.bindTexture(gl.TEXTURE_2D, kit.wave);
      gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, WAVE, 1, gl.RGBA, gl.FLOAT, wave);

      const shape = (part) => gl.drawElements(gl.TRIANGLES, body.parts[part][1], gl.UNSIGNED_SHORT, body.parts[part][0] * 2);

      // Her shadow.
      gl.bindFramebuffer(gl.FRAMEBUFFER, kit.shadowOn);
      gl.viewport(0, 0, SHADOW, SHADOW);
      gl.enable(gl.DEPTH_TEST);
      gl.depthMask(true);
      gl.clear(gl.DEPTH_BUFFER_BIT);
      gl.disable(gl.BLEND);
      gl.bindVertexArray(kit.her);
      kit.bodyShadow.use({ 'uBone[0]': bones, 'uSun[0]': sun, uBlink: 0 });
      shape('solid');
      gl.bindVertexArray(kit.skirt);
      kit.dressShadow.use({ 'uSun[0]': sun, uGrid: [dress.wide, dress.down] });
      gl.drawElements(gl.TRIANGLES, dress.triangles.length, gl.UNSIGNED_SHORT, 0);

      const shared = {
        uCam: cam,
        uLens: lens,
        uCrop: crop,
        uKeyAt: light.keyAt,
        'uBack[0]': light.back[0],
        'uBack[1]': light.back[1],
        'uBack[2]': light.back[2],
        uMood: light.mood,
        uDress: dye,
        'uHair[0]': hair[0],
        'uHair[1]': hair[1],
        'uHair[2]': hair[2],
        'uHair[3]': hair[3],
        uFace: body.face,
        uLift: body.lift,
      };

      const her = (mirror) => {
        gl.clearColor(0, 0, 0, 0);
        gl.enable(gl.DEPTH_TEST);
        gl.depthMask(true);
        gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
        gl.disable(gl.BLEND);
        gl.bindVertexArray(kit.skirt);
        kit.dress.use({ ...shared, uMirror: mirror, uGrid: [dress.wide, dress.down] });
        gl.drawElements(gl.TRIANGLES, dress.triangles.length, gl.UNSIGNED_SHORT, 0);
        gl.bindVertexArray(kit.her);
        kit.body.use({ ...shared, uMirror: mirror, 'uBone[0]': bones, uBlink: blink }, { uHer: kit.picture });
        shape('solid');
        // What is drawn on her face.
        gl.enable(gl.BLEND);
        gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
        gl.depthMask(false);
        shape('drawn');
        gl.depthMask(true);
      };

      kit.mirror.bind();
      her(-1);
      kit.sharp.bind();
      her(1);
      kit.sharp.done();
      gl.disable(gl.DEPTH_TEST);
      gl.disable(gl.BLEND);

      gl.bindVertexArray(kit.plain);
      kit.roomOn.bind();
      const foot = 0.5 + 0.5 * ((-eye[1] * lens[1]) / ((eye[2] + light.wall) / eye[2]) + lens[3]);
      kit.room.use(
        {
          uCam: cam,
          uLens: lens,
          uCrop: crop,
          uFoot: foot,
          uTall: light.tall,
          uGlow: light.glow,
          uPool: light.pool,
          uKey: light.key,
          uKeyAt: light.keyAt,
          'uTint[0]': tint[0],
          'uTint[1]': tint[1],
          'uTint[2]': tint[2],
          uSize: [w, h],
          uMid: 0.5 + lens[2] / 2,
          uShe: [she[0], she[2]],
          'uSun[0]': sun,
        },
        { uWave: kit.wave, uHer: kit.mirror.texture, uShadow: kit.shadow },
      );
      gl.drawArrays(gl.TRIANGLES, 0, 3);

      const [room] = kit.roomOn.textures;
      kit.glowOn.bind();
      kit.glow.use({ uCrop: crop }, { uRoom: room, uHer: kit.sharp.texture });
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      gl.bindTexture(gl.TEXTURE_2D, kit.glowOn.textures[0]);
      gl.generateMipmap(gl.TEXTURE_2D);

      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.viewport(0, 0, w, h);
      kit.film.use({ uCrop: crop, uSize: [w, h], uQuiet: quiet, uTime: time }, { uRoom: room, uHer: kit.sharp.texture, uGlowing: kit.glowOn.textures[0] });
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    },
  };
}
