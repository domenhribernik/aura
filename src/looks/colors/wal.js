// The current pywal palette.
import { readWalColors } from '../../main/wal.js';
import { paletteFromHex } from '../../renderer/palette.js';

export default {
  about: 'your current pywal colours',
  palette: () => paletteFromHex(readWalColors()),
};
