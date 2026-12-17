// Every look aura knows, by flag. The first name in each list is the default.
// To add one: name it here, then write its file (src/renderer/visualizers/) or
// its `.style-<name>` rules (src/renderer/styles.css).

export const STYLES = {
  full: 'cover, title and progress over the visualizer',
  bare: 'only the visualizer, filling the window',
};

export const VISUALIZERS = {
  ridge: 'a smooth, glowing curve',
  bars: 'dense bars, like cava',
  wave: 'a ribbon mirrored around the middle',
};

export const COLORS = {
  cover: 'from the album cover, new with every song',
  cava: 'blue, purple and pink, always',
  wal: 'your current pywal colours',
};

export const defaultOf = (names) => Object.keys(names)[0];
