import { store } from './store.js';

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const BASKETS = [
  { name: 'Classic braai', emoji: '🥩', items: ['Lamb chops', 'Boerewors', 'Charcoal', 'Firelighters', 'Braai rolls', 'Potato salad', 'Green salad'] },
  { name: 'Chicken braai', emoji: '🍗', items: ['Chicken pieces', 'Peri-peri basting', 'Charcoal', 'Firelighters', 'Braai rolls', 'Coleslaw'] },
  { name: 'Wors & rolls', emoji: '🌭', items: ['Boerewors', 'Hotdog rolls', 'Tomato & onion relish', 'Charcoal', 'Firelighters'] },
  { name: 'Fire kit', emoji: '🔥', items: ['Charcoal', 'Briquettes', 'Firelighters', 'Matches', 'Foil'] },
];
const QUICK = ['Lamb chops', 'Boerewors', 'Chicken pieces', 'Charcoal', 'Firelighters', 'Braai rolls', 'Potato salad', 'Green salad', 'Garlic bread', 'Mielies', 'Ice'];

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

// Adds items that aren't on the list yet. "note" says what they're for, e.g. "Sat 19 Dec braai".
export function addItems(names, note = '') {
  const list = store.shopping();
  const have = new Set(list.map((i) => norm(i.name)));
  let added = 0;
  for (const n of names) if (n.trim() && !have.has(norm(n))) { list.push({ id: crypto.randomUUID?.() || String(Math.random()), name: n.trim(), done: false, ...(note ? { for: note } : {}) }); have.add(norm(n)); added++; }
  store.setShopping(list);
  return added;
}
// Which of these names are already on the list (and not ticked off as bought).
export function onList(names) {
  const want = new Set(store.shopping().filter((i) => !i.done).map((i) => norm(i.name)));
  return names.filter((n) => want.has(norm(n)));
}

let flash = ''; // the message after tapping a basket, shown once

export function renderShop(view) {
  const list = store.shopping();
  const todo = list.filter((i) => !i.done), done = list.filter((i) => i.done);
  const have = new Set(list.map((i) => norm(i.name)));
  const todoNames = new Set(todo.map((i) => norm(i.name)));
  const item = (i) => `<li class="${i.done ? 'done' : ''}">
      <label><input type="checkbox" data-tick="${i.id}" ${i.done ? 'checked' : ''}><span class="box"></span><span class="nm">${esc(i.name)}${i.for ? `<small class="for">${esc(i.for)}</small>` : ''}</span></label>
      <button class="icon-btn" data-del="${i.id}" aria-label="Remove ${esc(i.name)}">✕</button></li>`;
  view.innerHTML = `
    <h1 class="page-title">Shopping list</h1>
    <div class="baskets">${BASKETS.map((b, i) => {
      const left = b.items.filter((n) => !todoNames.has(norm(n))).length;
      return `<button class="basket${left ? '' : ' full'}" data-basket="${i}" aria-label="${esc(b.name)}: ${left ? `add ${left} items` : 'all on your list'}"><span class="em">${b.emoji}</span><b>${b.name}</b><small>${left === b.items.length ? `${b.items.length} items` : left ? `+${left} to add` : '✓ All on your list'}</small></button>`;
    }).join('')}</div>
    ${flash ? `<p class="shop-flash" role="status">${flash}</p>` : ''}
    <form class="add" id="addForm"><input id="addIn" placeholder="Add your own…" autocomplete="off" enterkeyhint="done"><button class="btn btn-fire" aria-label="Add">+</button></form>
    <div class="chips">${QUICK.filter((q) => !have.has(norm(q))).map((q) => `<button class="chip" data-quick="${esc(q)}">+ ${esc(q)}</button>`).join('')}</div>
    ${list.length ? `
      <ul class="list">${todo.map(item).join('')}</ul>
      ${done.length ? `<h3 class="label">In the basket (${done.length})</h3><ul class="list">${done.map(item).join('')}</ul>` : ''}
      <div class="row end"><button class="btn" id="clearDone" ${done.length ? '' : 'disabled'}>Clear ticked</button><button class="btn ghost" id="clearAll">Clear all</button></div>`
      : '<p class="empty">Pick a braai basket above to start your list.</p>'}
    ${SHOW_SPECIALS ? specials() : ''}`;

  const rerender = () => renderShop(view);
  const mutate = (fn) => { store.setShopping(fn(store.shopping())); rerender(); };
  flash = '';
  view.querySelectorAll('[data-basket]').forEach((b) => b.onclick = () => {
    const basket = BASKETS[+b.dataset.basket];
    // Something bought (ticked) that's in the basket goes back on the list to buy.
    const again = new Set(basket.items.map(norm));
    const back = store.shopping().filter((i) => i.done && again.has(norm(i.name))).length;
    if (back) store.setShopping(store.shopping().map((i) => i.done && again.has(norm(i.name)) ? { ...i, done: false } : i));
    const added = addItems(basket.items) + back;
    flash = added ? `✓ Added ${added} item${added === 1 ? '' : 's'} from ${esc(basket.name)}.` : `${esc(basket.name)}: everything's already on your list.`;
    rerender();
  });
  view.querySelectorAll('[data-quick]').forEach((b) => b.onclick = () => { addItems([b.dataset.quick]); rerender(); });
  view.querySelectorAll('[data-tick]').forEach((c) => c.onchange = () => mutate((l) => l.map((i) => i.id === c.dataset.tick ? { ...i, done: c.checked } : i)));
  view.querySelectorAll('[data-del]').forEach((b) => b.onclick = () => mutate((l) => l.filter((i) => i.id !== b.dataset.del)));
  view.querySelector('#addForm').onsubmit = (e) => { e.preventDefault(); const v = view.querySelector('#addIn').value; addItems([v]); rerender(); view.querySelector('#addIn').focus(); };
  const cd = view.querySelector('#clearDone'); if (cd) cd.onclick = () => mutate((l) => l.filter((i) => !i.done));
  const ca = view.querySelector('#clearAll'); if (ca) ca.onclick = () => { if (confirm('Clear the whole list?')) mutate(() => []); };
}
