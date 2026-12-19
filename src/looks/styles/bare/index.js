// The visualizer alone, over the cover's colours. style.css hides the rest.
import { createCoverScene } from '../../../renderer/cover.js';

export default {
  about: 'only the visualizer, filling the window',
  visualizer: 'ridge',
  colors: 'cover',
  createScene: createCoverScene,
};
