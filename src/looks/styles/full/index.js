// The original look: the cover beside its title, in a room made of its colours.
import { createCoverScene } from '../../../renderer/cover.js';
import ridge from './ridge.js';

export default {
  about: 'cover, title and progress over the visualizer',
  visualizer: ridge,
  colors: 'cover',
  createScene: createCoverScene,
};
