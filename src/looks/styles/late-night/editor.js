// The visualizer: an editor whose code is the music. Every line lies on a curve of its own, and
// the sound rolls up through them, line by line. In silence it is a page of code, lying flat. In
// one of the panes a line is always being typed, faster on the beat.
import { mixRgb } from '../../../renderer/motion.js';
import { WHITE, css } from '../../../renderer/paint.js';
import { filesFor, lengthOf } from './code.js';
import { createPage } from './page.js';
import { createSwell } from './swell.js';

const FONT = '"M PLUS 1 Code Variable", "Noto Sans Mono CJK JP", monospace';
const PANE = 50; // letters a pane needs
const DIM = 0.42;
const TYPED_MS = 78; // a letter, at an easy pace
const BURST = 6; // letters that come with a beat,
const BURST_MS = 15; // each in this time
const SLIDE_MS = 240;
const HIGHEST = 0.52; // of the code,
const STEEPEST = 0.16; // and of its width: steeper than that it cannot be read
const CALM = 0.45; // of that, with reduced motion

const mod = (a, n) => ((a % n) + n) % n;
const font = (px) => `500 ${px}px ${FONT}`;

// The open files, each painted once on a sheet of its own; a frame only takes lines from them.
function openPage(title, colors, { width, letter, row, size, tallest }) {
  const count = Math.max(1, Math.min(3, Math.floor(width / (PANE * letter))));
  const across = Math.floor(width / count);
  const inks = {
    keyword: css(mixRgb(colors[0], WHITE, 0.1)),
    string: css(mixRgb(colors[1], WHITE, 0.15)),
    number: css(mixRgb(colors[1], WHITE, 0.15)),
    call: css(mixRgb(colors[2], WHITE, 0.2)),
    comment: 'rgb(255 255 255 / 0.5)',
    plain: 'rgb(255 255 255 / 0.86)',
  };
  const panes = filesFor(title, count).map(({ name, lines: all }, i) => {
    const lines = all.slice(0, Math.floor(tallest / row));
    const sheet = document.createElement('canvas');
    sheet.width = across;
    sheet.height = lines.length * row;
    const ctx = sheet.getContext('2d');
    ctx.font = font(size);
    ctx.textBaseline = 'middle';
    const fits = Math.floor(across / letter) - 3;
    lines.forEach((line, n) => {
      let col = 0;
      for (const [kind, text] of line) {
        if (col >= fits) break;
        ctx.fillStyle = inks[kind];
        ctx.fillText(text.slice(0, fits - col), (col + 1) * letter, (n + 0.55) * row);
        col += text.length;
      }
    });
    return { name, lines, sheet, x: i * across, fits, line: Math.min(lines.length - 1, 24 + 9 * i) };
  });
  // The panes scroll together, so that the curves run through all of them.
  return { title, panes, active: panes[Math.floor(count / 2)], col: 0, slide: 1 };
}

function createEditor() {
  const swell = createSwell();
  let painter; // made with the first frame; null without WebGL 2
  let page = null;
  let old = null;
  let wanted = { title: null, colors: null };
  let made = '';
  let box = { w: 1, h: 1, top: 0, foot: 1, row: 20, letter: 7 };
  let wait = 0;
  let burst = 0;
  let cursor = { x: 0, y: 0, w: 1, h: 1 };
  let breath = 0;

  const editor = {
    // Set by the scene: where the words end, in window pixels from the top of the screen;
    // what is left of the old page; how much of the new one is there; 0 paused … 1 playing;
    // how loud the music may be; what lifts the code from below, see swell.js.
    words: 0,
    left: null,
    scrolled: 0,
    here: 1,
    awake: 0,
    swell: 1,
    push: null,
    colors: null,
    bands: { left: new Float32Array(48), right: new Float32Array(48) },

    open(title, colors) {
      wanted = { title, colors };
      made = '';
    },
    // The old page stays while it is being cleared.
    leave() {
      old = page;
      page = null;
      wanted = { title: null, colors: null };
    },
    gone() {
      old = null;
    },
    fontReady() {
      made = '';
    },
    get box() {
      return box;
    },
    // Where the cursor is, in canvas pixels.
    get cursor() {
      return cursor;
    },
  };

  function type(it, dt, kick) {
    it.slide = Math.min(1, it.slide + dt / SLIDE_MS);
    if (editor.awake < 0.5 || editor.here < 1) return;
    if (kick) {
      burst = BURST;
      wait = Math.min(wait, 0);
    }
    wait -= dt;
    while (wait <= 0) {
      const pane = it.active;
      const all = Math.min(pane.fits, lengthOf(pane.lines[pane.line]));
      if (it.col >= all) {
        for (const each of it.panes) each.line = (each.line + 1) % each.lines.length;
        const next = pane.lines[pane.line];
        // The indent is there at once, as in any editor.
        it.col = next.length ? next[0][1].length - next[0][1].trimStart().length : 0;
        it.slide = 0;
        burst = 0;
        wait += 240 + 200 * Math.random();
      } else {
        it.col++;
        burst = Math.max(0, burst - 1);
        wait += burst ? BURST_MS : TYPED_MS * (0.45 + 1.1 * Math.random());
      }
    }
  }

  // The lines in view, the top one first. Row 0 is the one being typed.
  function linesOf(it, rows, { off, up, shown, under }) {
    const lines = [];
    for (let r = rows - 1; r >= 0; r--) {
      if (rows - 1 - r >= rows * shown) continue;
      lines.push({
        row: r,
        foot: under + (r - off) * box.row + up,
        strips: it.panes.map((pane) => ({
          pane,
          line: mod(pane.line - r, pane.lines.length),
          typed: r === 0 && pane === it.active ? (it.col + 1) * box.letter : null,
        })),
      });
    }
    return lines;
  }

  editor.visualizer = {
    bandsPerChannel: 48,

    draw(ctx, view) {
      const { w, h, dpr, colors, presence, dt, left, right, kick, calm } = view;
      painter ??= createPage();
      editor.colors = colors;
      editor.bands = { left, right };
      const size = Math.max(8.5 * dpr, Math.min(h, w * 1.1) * 0.0212);
      const row = Math.round(size * 1.55);
      const foot = Math.round(h - row * 1.9);
      const top = Math.min(foot - row * 3, Math.round(editor.words * dpr));
      box = { w, h, top, foot, row, size, letter: size / 2 };

      const key = `${w} ${h} ${size}`;
      if (wanted.colors && made !== key) {
        made = key;
        const kept = page?.title === wanted.title ? [page.col, page.panes.map((pane) => pane.line)] : null;
        page = openPage(wanted.title, wanted.colors, { width: w, letter: size / 2, row, size, tallest: painter?.tallest ?? 4096 });
        if (kept?.[1].length === page.panes.length) {
          page.col = kept[0];
          page.panes.forEach((pane, i) => (pane.line = kept[1][i]));
        }
        painter?.keep([page, old].flatMap((it) => it?.panes.map((pane) => pane.sheet) ?? []));
      }
      if (page) type(page, dt, kick);
      swell.step(dt, left, right, editor.swell * (calm ? CALM : 1));

      ctx.clearRect(0, 0, w, h);
      const it = page ?? old;
      const quiet = 0.5 + 0.5 * editor.awake;
      if (it && painter) {
        const rows = Math.ceil((foot - top) / row) + 1;
        const off = (1 - it.slide) ** 3;
        const lift = Math.min((foot - top) * HIGHEST, w * STEEPEST);
        const heights = swell.rows(rows, { up: -off, push: editor.push, still: calm });
        const under = Math.ceil(row * 1.2); // of the canvas, below the last line's foot
        painter.draw({
          width: w,
          height: foot - top + under,
          row,
          lines: linesOf(it, rows, {
            off,
            up: page ? 0 : Math.round(editor.scrolled * (foot - top)),
            shown: page ? Math.min(1, editor.here * 1.5) : 1,
            under,
          }),
          heights,
          across: swell.across,
          lift,
          colors,
          dim: DIM,
          light: quiet * (0.3 + 0.7 * presence),
          hair: 1.5 * dpr,
        });

        ctx.save();
        ctx.beginPath();
        if (!page && editor.left) for (const [a, b] of editor.left) ctx.rect(a * w, top, (b - a) * w, foot + 2 * dpr - top);
        else ctx.rect(0, top, w, foot + 2 * dpr - top);
        ctx.clip();
        ctx.drawImage(painter.canvas, 0, top);
        ctx.restore();

        const x = it.active.x + (it.col + 1) * box.letter;
        cursor = {
          x: Math.round(x),
          y: Math.round(foot - row * 0.92 - swell.at(heights, 0, x / w) * lift),
          w: Math.ceil(box.letter),
          h: Math.round(row * 0.84),
        };
      }

      // The code goes under the words, not up against them.
      ctx.globalCompositeOperation = 'destination-out';
      const fade = ctx.createLinearGradient(0, top, 0, top + row * 2.4);
      fade.addColorStop(0, '#000');
      fade.addColorStop(1, 'transparent');
      ctx.fillStyle = fade;
      ctx.fillRect(0, top, w, row * 2.4);
      ctx.globalCompositeOperation = 'source-over';

      paintLine(ctx, view);
    },

    drawGlow(glow, view, gw, gh) {
      const s = gw / view.w;
      const { top, foot } = box;
      if (foot > top) glow.drawImage(view.canvas, 0, top, view.w, foot - top, 0, top * s, gw, (foot - top) * s);
    },
  };

  // The cursor, and the editor's last line: writing, or not.
  function paintLine(ctx, { h, w, dt, calm }) {
    const { row, size, letter, foot } = box;
    breath += dt;
    ctx.font = font(size);
    ctx.textBaseline = 'middle';
    const y = (foot + h) / 2 + row * 0.1;
    const playing = editor.awake > 0.5;
    ctx.fillStyle = `rgb(255 255 255 / ${0.3 + 0.28 * editor.awake})`;
    ctx.fillText(playing ? '-- INSERT --' : '-- NORMAL --', letter, y);
    if (!page || editor.here < 1) return;
    const where = `${page.active.name}  ${page.active.line + 1},${page.col + 1}`;
    ctx.textAlign = 'right';
    ctx.fillText(where, w - letter * 1.5, y);
    ctx.textAlign = 'left';
    const seen = playing || calm ? 0.9 : 0.2 + 0.5 * (0.5 + 0.5 * Math.cos(breath / 640));
    ctx.fillStyle = `rgb(255 255 255 / ${seen})`;
    ctx.fillRect(cursor.x, cursor.y, cursor.w, cursor.h);
  }

  return editor;
}

export default createEditor();
