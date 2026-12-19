// The app changes the words the moment a song changes, but here that is when the embers
// are thickest. Until then a copy of the old words stays, and style.css hides the new.
export function createWords(scene, { swapMs }) {
  const text = Object.assign(document.createElement('div'), { className: 'text before' });
  const title = Object.assign(document.createElement('p'), { className: 'title' });
  const meta = Object.assign(document.createElement('p'), { className: 'meta' });
  text.append(title, meta);
  scene.append(text);
  const { body } = document;
  let timer = null;
  let said = null;

  return {
    say(now, turned) {
      if (turned && swapMs && said && timer === null) {
        title.textContent = said.title;
        meta.textContent = said.meta;
        body.classList.add('is-turning');
      }
      if (turned && swapMs) {
        clearTimeout(timer);
        timer = setTimeout(() => {
          timer = null;
          body.classList.remove('is-turning');
        }, swapMs);
      }
      said = { title: now.title, meta: now.meta };
    },
  };
}
