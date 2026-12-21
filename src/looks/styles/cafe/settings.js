// What a shop can change, in a shop owner's words. Few on purpose: none of these can
// make the screen ugly or hard to read.
export default {
  name: { label: 'Shop name', type: 'text', max: 40, default: 'Your Coffee Shop' },
  logo: { label: 'Logo', hint: 'Takes the place of the name.', type: 'image', default: '' },
  message: {
    label: 'Message',
    hint: 'The wifi, today’s special, the opening hours.',
    type: 'text',
    max: 60,
    default: '',
  },
  colours: {
    label: 'Colours from',
    type: 'choice',
    of: { shop: 'The shop', song: 'Each song' },
    default: 'shop',
  },
  colour: {
    label: 'Shop colour',
    type: 'color',
    default: '#2f5d4a',
    when: { colours: 'shop' },
    presets: [
      { label: 'Eucalyptus', set: { colour: '#2f5d4a', accent: '#e2b565' } },
      { label: 'Harbour', set: { colour: '#2b566f', accent: '#e9b98f' } },
      { label: 'Marigold', set: { colour: '#ebb04e', accent: '#f8e0ae' } },
      { label: 'Blossom', set: { colour: '#eec6bf', accent: '#d9614c' } },
      { label: 'Cherry', set: { colour: '#a3282f', accent: '#f0b7a4' } },
      { label: 'Espresso', set: { colour: '#33302d', accent: '#c08a58' } },
    ],
  },
  accent: { label: 'Second colour', type: 'color', default: '#e2b565', when: { colours: 'shop' } },
  light: {
    label: 'Background',
    type: 'choice',
    of: { auto: 'Automatic', day: 'Light', evening: 'Dark' },
    default: 'auto',
  },
  evening: { label: 'Dark from', type: 'time', default: '18:00', when: { light: 'auto' } },
  letters: {
    label: 'Lettering',
    type: 'choice',
    of: { plain: 'Plain', round: 'Round', classic: 'Classic' },
    default: 'plain',
  },
};
