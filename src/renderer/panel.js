// The settings panel, for a style that exports `settings`: one control for each field,
// and whatever is changed shows at once behind it. Nothing to save or confirm.
import { IMAGE_MAX, cleanSettings } from './settings.js';

const LOGO_SIDE = 1200; // px: larger pictures are scaled down to this
const HINT_MS = 15_000;
const PICTURES = ['image/svg+xml', 'image/png', 'image/jpeg', 'image/webp'];

const make = (tag, props = {}, ...children) => {
  const el = Object.assign(document.createElement(tag), props);
  el.append(...children);
  return el;
};

function readFile(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}

// A picture file as a data URL small enough to keep in a settings file.
async function pictureFrom(file) {
  if (!PICTURES.includes(file.type)) throw new Error('That file isn’t a picture aura can use. Try a PNG, SVG or JPEG.');
  const original = await readFile(file);
  const image = new Image();
  image.src = original;
  await image.decode().catch(() => {
    throw new Error('That picture can’t be opened. Try saving it again as a PNG.');
  });
  const by = LOGO_SIDE / Math.max(image.naturalWidth, image.naturalHeight);
  if (file.type !== 'image/svg+xml' && by < 1) {
    const canvas = make('canvas', { width: Math.round(image.naturalWidth * by), height: Math.round(image.naturalHeight * by) });
    canvas.getContext('2d').drawImage(image, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL('image/png');
  }
  if (original.length > IMAGE_MAX) throw new Error('That picture is too large. Try one under 2 MB.');
  return original;
}

// `save(values)` resolves to null, or to what went wrong.
export function createPanel(spec, { values, fresh, onChange, save }) {
  let current = { ...values };
  const refresh = []; // brings each control in line with `current`
  const fields = new Map();

  const status = make('p', { className: 'panel-status', role: 'status' });
  const say = (problem) => {
    status.textContent = problem ?? 'Every change is saved as you make it.';
    status.classList.toggle('is-problem', Boolean(problem));
  };

  let saving = null;
  function set(changes) {
    current = cleanSettings(spec, { ...current, ...changes }).values;
    update();
    onChange(current);
    clearTimeout(saving);
    saving = setTimeout(async () => say(await save(current)), 300);
  }

  function update() {
    for (const each of refresh) each();
    for (const [name, { when }] of Object.entries(spec)) {
      fields.get(name).hidden = Boolean(when) && Object.entries(when).some(([key, value]) => current[key] !== value);
    }
  }

  const CONTROLS = {
    text(name, field, id) {
      const input = make('input', { id, type: 'text', maxLength: field.max ?? 200, autocomplete: 'off', spellcheck: false });
      input.addEventListener('input', () => set({ [name]: input.value }));
      refresh.push(() => input.value !== current[name] && (input.value = current[name]));
      return [input];
    },

    time(name, field, id) {
      const input = make('input', { id, type: 'time' });
      input.addEventListener('input', () => input.value && set({ [name]: input.value }));
      refresh.push(() => input.value !== current[name] && (input.value = current[name]));
      return [input];
    },

    color(name, field, id) {
      const input = make('input', { id, type: 'color' });
      const code = make('input', { type: 'text', className: 'panel-code', maxLength: 7, spellcheck: false });
      code.setAttribute('aria-label', `${field.label}, as a code`);
      input.addEventListener('input', () => set({ [name]: input.value }));
      code.addEventListener('input', () => {
        const hex = `#${code.value.trim().replace(/^#/, '')}`.toLowerCase();
        if (/^#[0-9a-f]{6}$/.test(hex)) set({ [name]: hex });
      });
      code.addEventListener('blur', () => (code.value = current[name]));
      refresh.push(() => {
        input.value = current[name];
        if (document.activeElement !== code) code.value = current[name];
      });
      const parts = [make('div', { className: 'panel-colour' }, input, code)];
      if (field.presets) {
        const buttons = field.presets.map(({ label, set: changes }) => {
          const dots = Object.values(changes).map((value) => {
            const dot = make('span', { className: 'panel-dot' });
            dot.style.background = value;
            return dot;
          });
          const button = make('button', { type: 'button' }, make('span', { className: 'panel-dots' }, ...dots), label);
          button.addEventListener('click', () => set(changes));
          refresh.push(() =>
            button.setAttribute('aria-pressed', String(Object.entries(changes).every(([k, v]) => current[k] === v))),
          );
          return button;
        });
        parts.unshift(make('div', { className: 'panel-presets' }, ...buttons));
      }
      return parts;
    },

    choice(name, field) {
      const options = Object.entries(field.of).map(([value, label]) => {
        const radio = make('input', { type: 'radio', name: `setting-${name}`, value });
        radio.addEventListener('change', () => set({ [name]: value }));
        refresh.push(() => (radio.checked = current[name] === value));
        return make('label', {}, radio, make('span', { textContent: label }));
      });
      return [make('div', { className: 'panel-choice' }, ...options)];
    },

    image(name, field, id) {
      const input = make('input', { id, type: 'file', accept: PICTURES.join(','), className: 'panel-file' });
      const choose = make('label', { className: 'panel-button', htmlFor: id });
      const remove = make('button', { type: 'button', className: 'panel-button', textContent: 'Remove' });
      input.addEventListener('change', async () => {
        const [file] = input.files;
        input.value = ''; // so the same file can be chosen again
        if (!file) return;
        try {
          set({ [name]: await pictureFrom(file) });
        } catch (err) {
          say(err.message);
        }
      });
      remove.addEventListener('click', () => set({ [name]: '' }));
      refresh.push(() => {
        choose.textContent = current[name] ? 'Replace' : 'Choose a picture';
        remove.hidden = !current[name];
      });
      return [make('div', { className: 'panel-row' }, input, choose, remove)];
    },
  };

  const form = make('form', { className: 'panel-fields' });
  form.addEventListener('submit', (event) => event.preventDefault());
  for (const [name, field] of Object.entries(spec)) {
    const id = `setting-${name}`;
    const group = field.type === 'choice';
    const head = make(group ? 'legend' : 'label', { textContent: field.label, ...(group ? {} : { htmlFor: id }) });
    const box = make(group ? 'fieldset' : 'div', { className: 'panel-field' }, head, ...CONTROLS[field.type](name, field, id));
    if (field.hint) box.append(make('p', { className: 'panel-hint', textContent: field.hint }));
    fields.set(name, box);
    form.append(box);
  }

  const heading = make('h2', { id: 'panel-heading', textContent: 'Make it yours' });
  const finish = make('button', { type: 'button', className: 'panel-button', textContent: 'Done' });
  const panel = make('aside', { className: 'panel', hidden: true }, make('header', {}, heading, finish), form, status);
  panel.setAttribute('aria-labelledby', heading.id);

  // The quiet way in, beside the ×. The other one is the S key.
  const opener = make('button', { type: 'button', className: 'setup' });
  opener.setAttribute('aria-label', 'Settings');
  opener.innerHTML =
    '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M1.5 4.5h7M12.5 4.5h2M1.5 11.5h2M7.5 11.5h7" /><circle cx="10.5" cy="4.5" r="2" /><circle cx="5.5" cy="11.5" r="2" /></svg>';

  const hint = make('p', { className: 'setup-hint', textContent: 'Press S to make it yours', hidden: !fresh });
  if (fresh) setTimeout(() => (hint.hidden = true), HINT_MS);

  function toggle(open = panel.hidden) {
    panel.hidden = !open;
    document.body.classList.toggle('is-settings', open);
    if (open) {
      hint.hidden = true;
      panel.querySelector('input')?.focus();
    } else {
      document.activeElement?.blur();
    }
  }
  opener.addEventListener('click', () => toggle(true));
  finish.addEventListener('click', () => toggle(false));

  // Before the ×, or they would take its clicks (see index.html).
  document.getElementById('close').before(hint, opener, panel);
  say(null);
  update();

  return {
    toggle,
    get open() {
      return !panel.hidden;
    },
  };
}
