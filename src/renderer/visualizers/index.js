// Each visualizer draws one frame from the same `view`:
//   left, right  smoothed bands, bass → treble, 0..1
//   w, h, maxH   canvas size and the tallest a peak may be, in device px
//   dpr          device pixels per CSS px
//   colors       three rgb colours, bass first
//   presence     0.7 when paused … 1 when playing
// draw() clears and paints the sharp canvas. drawGlow() paints the same shape on a
// small canvas (gw × gh) that the engine has cleared, and blurs and stretches.
import { ridge } from './ridge.js';
import { bars } from './bars.js';
import { wave } from './wave.js';

export const visualizers = { ridge, bars, wave };
