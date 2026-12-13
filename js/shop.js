import { store } from './store.js';

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const STORES = [
  { name: 'Checkers', url: 'https://www.checkers.co.za/specials', c: '#00a6a6' },
  { name: 'Pick n Pay', url: 'https://www.pnp.co.za/specials', c: '#e3262c' },
  { name: 'Woolworths', url: 'https://www.woolworths.co.za/content/campaign/food-promotions', c: '#1d1d1b' },
  { name: 'SPAR', url: 'https://www.spar.co.za/region-and-national-specials', c: '#00843d' },
  { name: 'Grocify', url: 'https://grocifyapp.co.za', c: '#ff7a2f', sub: 'Compare prices' },
];

// Store specials links: hidden for now. Set to true to bring the section back.
const SHOW_SPECIALS = false;
const specials = () => `
    <h2 class="section-title">This week's specials</h2>
    <div class="stores">${STORES.map((s) => `<a class="store" href="${s.url}" target="_blank" rel="noopener" style="--c:${s.c}"><b>${s.name}</b><small>${s.sub || 'Specials'} ↗</small></a>`).join('')}</div>`;

const norm = (s) => s.trim().toLowerCase();

// Adds items that aren't on the list yet. "note" says what they're for, e.g. "Sat 19 Dec braai";
// "day" (YYYY-MM-DD) links them to that braai so cancelling it can take them off again.
export function addItems(names, note = '', day = '') {
  const list = store.shopping();
  const have = new Set(list.map((i) => norm(i.name)));
  let added = 0;
  for (const n of names) if (n.trim() && !have.has(norm(n))) { list.push({ id: crypto.randomUUID?.() || String(Math.random()), name: n.trim(), done: false, ...(note ? { for: note } : {}), ...(day ? { day } : {}) }); have.add(norm(n)); added++; }
  store.setShopping(list);
  return added;
}
// Takes a cancelled braai's items off the list (the ones still to buy). Older items only have the note.
export function removeFor(day, notes = []) {
  const list = store.shopping();
  const keep = list.filter((i) => i.done || !(i.day === day || (!i.day && i.for && notes.includes(i.for))));
  store.setShopping(keep);
  return list.length - keep.length;
}
// Which of these names are already on the list (and not ticked off as bought).
export function onList(names) {
  const want = new Set(store.shopping().filter((i) => !i.done).map((i) => norm(i.name)));
  return names.filter((n) => want.has(norm(n)));
}

export function renderShop(view) {
  const list = store.shopping();
  const todo = list.filter((i) => !i.done), done = list.filter((i) => i.done);
  const item = (i) => `<li class="${i.done ? 'done' : ''}">
      <label><input type="checkbox" data-tick="${i.id}" ${i.done ? 'checked' : ''}><span class="box"></span><span class="nm">${esc(i.name)}</span></label>
      <button class="icon-btn" data-del="${i.id}" aria-label="Remove ${esc(i.name)}">✕</button></li>`;
  // Still to buy, grouped by the braai it's for ("Sat 19 Dec braai"); anything else under "Other items".
  const groups = new Map();
  for (const i of todo) { const k = i.for || ''; if (!groups.has(k)) groups.set(k, []); groups.get(k).push(i); }
  const order = [...groups.keys()].sort((a, b) => (a === '') - (b === ''));
  const title = (k) => k ? `🔥 ${esc(k.replace(/ braai$/, ''))} braai` : (groups.size > 1 ? '🛒 Other items' : '');
  view.innerHTML = `
    <h1 class="page-title">Shopping list</h1>
    <form class="add" id="addForm"><input id="addIn" placeholder="Add an item…" autocomplete="off" enterkeyhint="done"><button class="btn btn-fire" aria-label="Add">+</button></form>
    ${list.length ? `
      ${order.map((k) => `<div class="shop-group">${title(k) ? `<h3 class="shop-for">${title(k)} <small>${groups.get(k).length} to buy</small></h3>` : ''}<ul class="list">${groups.get(k).map(item).join('')}</ul></div>`).join('')}
      ${!todo.length ? '<p class="empty">✓ All bought. Lekker braai!</p>' : ''}
      ${done.length ? `<h3 class="label">In the basket (${done.length})</h3><ul class="list">${done.map(item).join('')}</ul>` : ''}
      <div class="row end"><button class="btn" id="clearDone" ${done.length ? '' : 'disabled'}>Clear ticked</button><button class="btn ghost" id="clearAll">Clear all</button></div>`
      : '<p class="empty">Your list is empty. Plan a braai on the Me tab (tap a day in your braai calendar) and the food you pick shows up here, or add items above.</p>'}
    ${SHOW_SPECIALS ? specials() : ''}`;

  const rerender = () => renderShop(view);
  const mutate = (fn) => { store.setShopping(fn(store.shopping())); rerender(); };
  view.querySelectorAll('[data-tick]').forEach((c) => c.onchange = () => mutate((l) => l.map((i) => i.id === c.dataset.tick ? { ...i, done: c.checked } : i)));
  view.querySelectorAll('[data-del]').forEach((b) => b.onclick = () => mutate((l) => l.filter((i) => i.id !== b.dataset.del)));
  view.querySelector('#addForm').onsubmit = (e) => { e.preventDefault(); const v = view.querySelector('#addIn').value; addItems([v]); rerender(); view.querySelector('#addIn').focus(); };
  const cd = view.querySelector('#clearDone'); if (cd) cd.onclick = () => mutate((l) => l.filter((i) => !i.done));
  const ca = view.querySelector('#clearAll'); if (ca) ca.onclick = () => { if (confirm('Clear the whole list?')) mutate(() => []); };
}
