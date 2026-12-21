// What a style lets its owner change. A style exports `settings`, one entry a field:
//   label, hint       what the panel calls it
//   type              'text' (max), 'color' ('#rrggbb'), 'choice' (of: { value: label }),
//                     'time' ('18:00') or 'image' (a data URL, '' for none)
//   default           used until it is changed, and when a saved value makes no sense
//   when              { field: value }: only shown while that other field has that value
//   presets           [{ label, set: { field: value } }]: one click, several fields
// The main process saves them, panel.js shows them, and both check them here.

const HEX = /^#[0-9a-f]{6}$/i;
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
// Only pictures, and only inline: a settings file can't make the window fetch anything.
const IMAGE = /^data:image\/(png|jpeg|webp|svg\+xml);base64,[a-z0-9+/=]+$/i;
export const IMAGE_MAX = 3_000_000;

const FITS = {
  __proto__: null,
  text: (value) => true,
  color: (value) => HEX.test(value),
  choice: (value, { of }) => Object.hasOwn(of, value),
  time: (value) => TIME.test(value),
  image: (value) => value === '' || (value.length <= IMAGE_MAX && IMAGE.test(value)),
};

const fits = (field, value) => typeof value === 'string' && FITS[field.type](value, field);

// What is wrong with a style's settings, or undefined.
export function settingsProblem(spec) {
  for (const [name, field] of Object.entries(spec)) {
    if (!FITS[field?.type]) return `the setting '${name}' has no type that aura knows`;
    if (typeof field.label !== 'string') return `the setting '${name}' needs a label`;
    if (field.type === 'choice' && !field.of) return `the setting '${name}' needs its choices in 'of'`;
    if (!fits(field, field.default)) return `the setting '${name}' has a default that doesn't fit it`;
    for (const { set } of field.presets ?? []) {
      const wrong = Object.keys(set).find((key) => !spec[key] || !fits(spec[key], set[key]));
      if (wrong) return `a preset of the setting '${name}' has a '${wrong}' that doesn't fit`;
    }
  }
}

// Every field with a value that works: one bad value never costs the others theirs.
export function cleanSettings(spec, saved) {
  const values = {};
  const refused = [];
  for (const [name, field] of Object.entries(spec)) {
    const value = saved?.[name];
    const good = fits(field, value);
    if (!good && value !== undefined) refused.push(name);
    values[name] = good ? value : field.default;
    if (field.type === 'text') values[name] = [...values[name]].slice(0, field.max ?? 200).join('');
  }
  return { values, refused };
}
