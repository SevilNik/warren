import { $, h, s, iconButton } from './dom.js';

/** A small drawing of a look, made with that look's own lines and colors. */
function preview(look, dark) {
  const t = look[dark ? 'dark' : 'light']; const boxes = [[12, 34, 44, 44], [108, 12, 40, 28], [108, 70, 40, 28]];
  const end = (y) => ({ x: 107, y, dx: 1, dy: 0 }); const from = (y) => ({ x: 57, y, dx: 1, dy: 0 });
  const svg = s('svg', { viewBox: '0 0 160 110', 'aria-hidden': 'true' }, s('rect', { width: 160, height: 110, fill: t.bg }));
  boxes.forEach(([x, y, w, h2], i) => svg.append(s('rect', { x, y, width: w, height: h2, rx: look.id === 'paper' || look.id === 'metro' ? 1 : 5, fill: '#fff', stroke: i ? t.colors[i - 1] : t.main, 'stroke-width': look.id === 'metro' ? 3 : 1.5 })));
  [[48, 26, 0], [64, 84, 1]].forEach(([a, b, c]) => { for (const [tag, attrs] of look.edge(from(a), end(b), t.colors[c])) svg.append(s(tag, { fill: 'none', ...attrs, ...(tag === 'circle' && attrs.r ? { r: attrs.r * 0.6 } : {}), 'stroke-width': (attrs['stroke-width'] ?? 0) * (look.id === 'metro' ? 0.55 : 0.8) })); });
  return svg;
}

export function createSettings(app) {
  const { state, LOOKS, darkMode, ask } = app; const dlg = $('#settings'); const spaceDlg = $('#space-dialog');
  const head = (id, title, d) => h('header', {}, h('h2', { id }, title), iconButton('close', 'Close', () => d.close()));
  for (const d of [dlg, spaceDlg]) d.addEventListener('click', (e) => { if (e.target === d) d.close(); });

  function looks(name, value, onpick, withDefault) {
    const pick = (id, ...inside) => h('label', { class: `look${id ? '' : ' plain'}` }, h('input', { type: 'radio', name, checked: value === id, onchange: () => onpick(id) }), ...inside);
    return h('div', { class: 'looks', role: 'radiogroup', 'aria-label': 'Look' },
      ...LOOKS.map((l) => pick(l.id, preview(l, darkMode.matches), h('b', {}, l.name), withDefault ? null : h('small', {}, l.about))),
      withDefault ? pick(null, h('b', {}, 'Same as my default')) : null);
  }

  return {
    open() {
      const set = state().settings;
      const closing = h('select', { onchange: () => ask('settings', { values: { closing: closing.value } }) }, ...[['reconnect', 'Connect them to the tab before'], ['branch', 'Close them too'], ['leave', 'Leave them unconnected']].map(([v, t]) => h('option', { value: v, selected: set.closing === v }, t)));
      const shots = h('input', { type: 'checkbox', class: 'switch', checked: set.previews, onchange: async () => { shots.checked = await app.setPreviews(shots.checked); } });
      dlg.replaceChildren(head('settings-title', 'Settings', dlg),
        h('h3', {}, 'Look'), looks('look', set.look, (look) => ask('settings', { values: { look } })),
        h('p', { class: 'hint' }, 'Any window can use a different look. Click the current window’s name to change it.'),
        h('h3', {}, 'Tabs'),
        h('label', { class: 'line' }, h('span', {}, h('b', {}, 'When you close a tab'), h('small', {}, 'What happens to the tabs opened from it. This applies in the browser too, not only on the map.')), closing),
        h('label', { class: 'line' }, h('span', {}, h('b', {}, 'Show previews'), h('small', {}, 'Small pictures of tabs you have looked at. They stay on this computer, and turning this off deletes them.')), shots),
        h('p', { class: 'hint' }, 'To move or close many tabs at once, hold Shift on the map and drag a box around them. Cmd + Shift + T (Ctrl + Shift + T) brings them all back.'),
        h('h3', {}, 'Privacy'), h('p', { class: 'hint first' }, 'Warren saves the titles and addresses of your open tabs, and which tab opened which, to draw the map. Everything stays on this computer. Nothing is sent anywhere, and private windows are ignored.'));
      dlg.showModal();
    },
    openSpace(space, title) {
      const name = h('input', { value: space.name, placeholder: title, maxlength: 40 });
      name.addEventListener('change', () => ask('space', { id: space.id, name: name.value.trim() }));
      name.addEventListener('keydown', (e) => { if (e.key === 'Enter') spaceDlg.close(); });
      spaceDlg.replaceChildren(head('space-title', 'This window', spaceDlg), h('label', { class: 'line' }, h('b', {}, 'Name'), name),
        h('h3', {}, 'Look'), looks('space-look', space.look, (look) => ask('space', { id: space.id, look }), true));
      spaceDlg.showModal(); name.select();
    },
  };
}
