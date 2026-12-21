// Paints the lines of code, each lying on its own curve, the lower ones in front. Null without
// WebGL 2.
import { program, texture, upload } from '../../../renderer/gl.js';
import { LINE_FRAGMENT, LINE_VERTEX } from './page.glsl.js';

const STEP = 3; // canvas pixels between two points of a strip

export function createPage() {
  const canvas = document.createElement('canvas');
  const gl = canvas.getContext('webgl2', { antialias: false, depth: false });
  if (!gl) return null;
  let kit = null; // what lives on the graphics card

  function build() {
    kit = { line: program(gl, 'line', LINE_FRAGMENT, LINE_VERTEX), heights: gl.createTexture(), plain: gl.createVertexArray(), sheets: new Map() };
    gl.bindTexture(gl.TEXTURE_2D, kit.heights);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
  }
  build();
  canvas.addEventListener('webglcontextlost', (event) => {
    event.preventDefault();
    kit = null;
  });
  canvas.addEventListener('webglcontextrestored', build);

  function sheetOf(pane) {
    if (!kit.sheets.has(pane.sheet)) {
      const t = texture(gl);
      upload(gl, t, pane.sheet);
      kit.sheets.set(pane.sheet, t);
    }
    return kit.sheets.get(pane.sheet);
  }

  return {
    canvas,
    tallest: gl.getParameter(gl.MAX_TEXTURE_SIZE), // a sheet can be

    // The sheets that are still open; the others leave the card.
    keep(sheets) {
      for (const [sheet, t] of kit?.sheets ?? []) {
        if (sheets.includes(sheet)) continue;
        gl.deleteTexture(t);
        kit.sheets.delete(sheet);
      }
    },

    // lines: from the top one down, each { row, foot, strips: [{ pane, line, typed }] }, in canvas
    // pixels from its lower edge. heights: `across` points for every row, 1 being `lift` high.
    draw({ width, height, row, lines, heights, across, lift, colors, dim, light, hair }) {
      if (canvas.width !== width) canvas.width = width;
      if (canvas.height !== height) canvas.height = height;
      if (!kit) return;
      gl.viewport(0, 0, width, height);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.bindVertexArray(kit.plain);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, kit.heights);
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.R32F, across, heights.length / across, 0, gl.RED, gl.FLOAT, heights);
      gl.enable(gl.BLEND);
      const [uC1, uC2, uC3] = colors.map((c) => c.map((v) => v / 255));
      const strip = (from, to, line, values, sheet) => {
        const steps = Math.max(1, Math.ceil((to - from) / STEP));
        kit.line.use(
          { uSize: [width, height], uStrip: [from, to, line.foot, row], uCurve: [line.row, across, lift, steps], uC1, uC2, uC3, ...values },
          { uHeights: kit.heights, uSheet: sheet },
        );
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 2 * steps + 2);
      };
      for (const line of lines) {
        const sheets = line.strips.map(({ pane }) => sheetOf(pane));
        gl.blendFunc(gl.ZERO, gl.ONE_MINUS_SRC_ALPHA);
        strip(0, width, line, { uLook: [1, 0, 0, 0], uText: [0, 1, 1, 0] }, sheets[0]);
        gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
        line.strips.forEach(({ pane, line: at, typed }, i) => {
          strip(
            pane.x,
            i === line.strips.length - 1 ? width : line.strips[i + 1].pane.x,
            line,
            { uLook: [0, typed === null ? dim : 0.9, light, hair], uText: [at * row, pane.sheet.width, pane.sheet.height, typed ?? pane.sheet.width] },
            sheets[i],
          );
        });
      }
      gl.disable(gl.BLEND);
    },
  };
}
