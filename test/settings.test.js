import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { openSettings, settingsPath } from '../src/main/settings.js';
import { IMAGE_MAX, cleanSettings, settingsProblem } from '../src/renderer/settings.js';

const SPEC = {
  name: { label: 'Name', type: 'text', max: 5, default: 'Shop' },
  colour: { label: 'Colour', type: 'color', default: '#112233' },
  light: { label: 'Light', type: 'choice', of: { day: 'Day', night: 'Night' }, default: 'day' },
  from: { label: 'From', type: 'time', default: '18:00' },
  logo: { label: 'Logo', type: 'image', default: '' },
};
const USUAL = { name: 'Shop', colour: '#112233', light: 'day', from: '18:00', logo: '' };

function folder(t) {
  const dir = mkdtempSync(join(tmpdir(), 'aura-settings-'));
  t.after(() => rmSync(dir, { recursive: true }));
  return dir;
}

test('one bad value never costs the others theirs', () => {
  const { values, refused } = cleanSettings(SPEC, { name: 'Bean', colour: 'red', light: 'toString', from: '25:00', extra: 1 });
  assert.deepEqual(values, { ...USUAL, name: 'Bean' });
  assert.deepEqual(refused, ['colour', 'light', 'from']);
  assert.deepEqual(cleanSettings(SPEC, null).values, USUAL);
});

test('a long name is cut between characters, and an empty one is allowed', () => {
  assert.equal(cleanSettings(SPEC, { name: '☕️🍰🥐🫖🍵🍩' }).values.name, [...'☕️🍰🥐🫖🍵🍩'].slice(0, 5).join(''));
  assert.equal(cleanSettings(SPEC, { name: '' }).values.name, '');
});

test('a picture has to be inline, a picture, and not huge', () => {
  const logo = (value) => cleanSettings(SPEC, { logo: value }).values.logo;
  assert.equal(logo('data:image/png;base64,AAAA'), 'data:image/png;base64,AAAA');
  for (const bad of ['https://example.com/a.png', 'file:///etc/passwd', 'data:text/html;base64,AAAA', `data:image/png;base64,${'A'.repeat(IMAGE_MAX)}`]) {
    assert.equal(logo(bad), '', bad.slice(0, 40));
  }
});

test('settings that cannot work are named', () => {
  assert.equal(settingsProblem(SPEC), undefined);
  assert.match(settingsProblem({ a: { label: 'A', type: 'number', default: '1' } }), /'a' has no type/);
  assert.match(settingsProblem({ a: { type: 'text', default: '' } }), /'a' needs a label/);
  assert.match(settingsProblem({ a: { label: 'A', type: 'color', default: 'red' } }), /'a' has a default/);
  const presets = [{ label: 'P', set: { colour: 'red' } }];
  assert.match(settingsProblem({ colour: { ...SPEC.colour, presets } }), /preset/);
});

test('what is saved comes back, from a folder that may not exist yet', (t) => {
  const file = join(folder(t), 'deep', 'shop.json');
  const first = openSettings(SPEC, file);
  assert.deepEqual([first.values, first.fresh, first.problem], [USUAL, true, null]);
  assert.equal(first.save({ ...USUAL, name: 'Beanery' }).name, 'Beane');
  const again = openSettings(SPEC, file);
  assert.deepEqual([again.values.name, again.fresh], ['Beane', false]);
  assert.deepEqual(readdirSync(join(file, '..')), ['shop.json']);
});

test('a broken file is reported, and kept when something is saved over it', (t) => {
  const file = join(folder(t), 'shop.json');
  writeFileSync(file, '{ "name": "Bean", }');
  const settings = openSettings(SPEC, file);
  assert.deepEqual([settings.values, settings.fresh], [USUAL, false]);
  assert.ok(settings.problem.includes(file));
  assert.ok(!existsSync(`${file}.broken`));
  settings.save(USUAL);
  assert.equal(readFileSync(`${file}.broken`, 'utf8'), '{ "name": "Bean", }');
  assert.match(openSettings(SPEC, file).values.name, /Shop/);
});

test('each style keeps its settings in the usual place', () => {
  const at = (...args) => settingsPath('x', ...args).replaceAll('\\', '/');
  assert.equal(at({ XDG_CONFIG_HOME: '/c' }, 'linux'), '/c/aura/x.json');
  assert.match(at({}, 'linux'), /\/\.config\/aura\/x\.json$/);
  assert.equal(at({ APPDATA: 'C:/Users/me/AppData/Roaming' }, 'win32'), 'C:/Users/me/AppData/Roaming/aura/x.json');
});
