// Braai check-in on the Week page:
//  - during the day: "Are you braaiing today?" (yes / maybe / not today, and what's going on the fire)
//  - from 16:00: "Did you braai today?" then "How was your braai?" (skipped if you said "not today")
//  - until 12:00 the next morning: "Did you braai yesterday?" if you didn't answer
// Plans are kept at users/{uid}/plans/{day}, the braai log at users/{uid}/braais/{day}.
import * as be from './backend.js';
import { signedInHint } from './account.js';
import { addItems, onList, removeFor } from './shop.js';
import { store } from './store.js';
import { BUTTONS, ingredientsFor } from './recipes.js';
import { OPT_ICON } from './intro.js';

const pad = (n) => String(n).padStart(2, '0');
const dayKey = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const LOG_FROM = 16;     // from 16:00, ask how today's braai went
const YESTERDAY_UNTIL = 12; // until 12:00, ask about yesterday if it wasn't answered

// The questions. Keys are what gets stored, so keep them short and don't rename them.
export const MEAT = [['wors', '🌭 Boerewors'], ['chops', '🍖 Chops'], ['steak', '🥩 Steak'], ['chicken', '🍗 Chicken'], ['ribs', '🍖 Ribs'], ['sosaties', '🍢 Sosaties'], ['fish', '🐟 Fish'], ['other', '✍️ Type ingredients']];
const OLD_MEAT = [['veg', '🌽 Veg'], ['broodjies', '🥪 Braaibroodjies']]; // were in the meat list before sides had their own
export const SIDES = [['pap', '🍚 Pap'], ['chakalaka', '🌶️ Chakalaka'], ['broodjies', '🥪 Braaibroodjies'], ['potsalad', '🥔 Potato salad'], ['salad', '🥗 Green salad'], ['garlic', '🧄 Garlic bread'], ['mielies', '🌽 Mielies'], ['squash', '🎃 Butternut'], ['veg', '🥕 Roast veg'], ['other', '✍️ Type ingredients']];
export const STARTERS = [['biltong', '🥓 Biltong & droëwors'], ['chips', '🍟 Chips & dip'], ['cheese', '🧀 Cheese board'], ['mushrooms', '🍄 Mushrooms'], ['prawns', '🦐 Prawns'], ['other', '✍️ Type ingredients']];
const FOOD = [['meat', MEAT], ['sides', SIDES], ['starters', STARTERS]]; // the three tick-many lists
const MULTI = new Set(FOOD.map(([q]) => q));
// What to buy, grouped by dish: each ticked food button, each typed-in dish (from the recipe book in
// recipes.js, or the dish itself if the book doesn't know it) and the fire. Items only show once.
const FIRE_SHOP = { wood: ['Braai wood', 'Firelighters'], charcoal: ['Charcoal', 'Firelighters'], briquettes: ['Briquettes', 'Firelighters'], gas: ['Gas refill'] };
const plain = (t) => t.split(' ').slice(1).join(' '); // label without its emoji
function buyGroups(a) {
  const groups = [];
  for (const [q, list] of FOOD) for (const [k, t] of list) {
    if (!a[q]?.[k]) continue;
    if (k !== 'other') groups.push({ title: plain(t), items: BUTTONS[q]?.[k] || [plain(t)] });
    else for (const x of otherList(a, q)) { const known = ingredientsFor(x); groups.push({ title: cap(x), items: known || [cap(x)], book: !!recipeFor(x) }); }
  }
  if (FIRE_SHOP[a.fire]) groups.push({ title: 'The fire', items: FIRE_SHOP[a.fire] });
  const seen = new Set();
  return groups.map((g) => ({ ...g, items: g.items.filter((n) => !seen.has(n.toLowerCase()) && seen.add(n.toLowerCase())) })).filter((g) => g.items.length);
}
// The shopping list box: tick what you need to buy; ticked ones go on the list when you save.
// What you usually buy for a braai (learned from your plans) starts ticked, marked "usually".
// "bought" is what this plan already put on the list before (kept with the plan as plan.buy).
function shopBox(el, a, bought = []) {
  const pick = new Set(), seen = new Set();
  bought = Array.isArray(bought) ? bought : Object.values(bought || {});
  const usual = new Set((loadHabits().buys || []).map((n) => n.toLowerCase()));
  const draw = () => {
    const groups = buyGroups(a), all = groups.flatMap((g) => g.items), have = new Set(onList(all));
    for (const n of all) if (!seen.has(n)) { seen.add(n); if (usual.has(n.toLowerCase()) && !have.has(n)) pick.add(n); }
    for (const n of [...pick]) if (!all.includes(n) || have.has(n)) pick.delete(n); // dropped from the menu
    const count = store.shopping().filter((i) => !i.done).length;
    el.innerHTML = `<h4>🛒 Add to my shopping list</h4>
      ${groups.length ? `<p class="muted">Tick what you need to buy. It goes on your shopping list when you save.</p>
        ${groups.map((g, gi) => { const open = g.items.filter((n) => !have.has(n)); const allIn = open.length && open.every((n) => pick.has(n));
          return `<div class="bs-group"><b>${esc(g.title)}${g.book ? ' <small>📖 recipe</small>' : ''}${open.length > 1 ? `<button type="button" class="link bs-all" data-g="${gi}">${allIn ? 'Untick all' : 'Tick all'}</button>` : ''}</b>
          ${g.items.map((n) => `<label class="bs-item${have.has(n) ? ' got' : ''}"><input type="checkbox" data-n="${esc(n)}" ${have.has(n) ? 'checked disabled' : pick.has(n) ? 'checked' : ''}><span>${esc(n)}</span>${have.has(n) ? '<small>on your list</small>' : usual.has(n.toLowerCase()) ? '<small class="usual">usually</small>' : ''}</label>`).join('')}</div>`; }).join('')}
        <p class="bs-sum">${pick.size ? `<b>${pick.size}</b> item${pick.size === 1 ? '' : 's'} will go on your shopping list` : 'Nothing ticked yet'}</p>`
        : '<p class="muted">Type what you\'re braaiing above, like "netvet burgers", and pick what to buy here.</p>'}
      <a class="link" href="#/shop">Open my shopping list${count ? ` (${count} to buy)` : ''} →</a>`;
    el.querySelectorAll('input[data-n]:not([disabled])').forEach((cb) => cb.onchange = () => { if (cb.checked) pick.add(cb.dataset.n); else pick.delete(cb.dataset.n); draw(); });
    el.querySelectorAll('.bs-all').forEach((btn) => btn.onclick = () => {
      const open = groups[+btn.dataset.g].items.filter((n) => !have.has(n)), allIn = open.every((n) => pick.has(n));
      for (const n of open) if (allIn) pick.delete(n); else pick.add(n);
      draw();
    });
  };
  const commit = (entry, day) => addItems([...pick], `${niceDay(day)} braai`, day);
  // Everything this plan has put on the list, so the app learns what you usually buy.
  const buys = () => [...new Set([...bought, ...pick])].slice(0, 30).map((n) => n.slice(0, 60));
  draw();
  return { draw, commit, buys };
}
export const TIME = [['morning', '🌅 Morning'], ['lunch', '☀️ Lunch'], ['afternoon', '🌤️ Afternoon'], ['evening', '🌇 Evening'], ['night', '🌙 Night']];
export const FIRE = [['wood', 'Wood'], ['charcoal', 'Charcoal'], ['briquettes', 'Briquettes'], ['gas', 'Gas']];
// The fire chips get the same line icons as the How to braai card.
const FIRE_CHIPS = FIRE.map(([k, t]) => [k, `${OPT_ICON[k]}${t}`]);
export const PEOPLE = [['1-2', '1–2'], ['3-5', '3–5'], ['6-10', '6–10'], ['10+', '10+']];
export const WEATHER = [['perfect', '😎 Perfect'], ['windy', '🌬️ Windy'], ['rainy', '🌧️ Rainy'], ['hot', '🥵 Too hot'], ['cold', '🥶 Too cold']];
export const FORECAST = [['spot', '🎯 Spot on'], ['close', '👌 Close'], ['off', '🙈 Way off']];

// What this phone knows was answered: braai:plan:{day} holds the plan (JSON), braai:log:{day} is set once logged.
const logKey = (day) => `braai:log:${day}`;
const planKey = (day) => `braai:plan:${day}`;
const planOf = (day) => { try { return JSON.parse(localStorage.getItem(planKey(day)) || 'null'); } catch { return null; } };
const keepPlan = (p) => { const o = { plan: p.plan }; for (const q of ['meat', 'sides', 'starters', 'other', 'time', 'people', 'fire', 'buy']) if (p[q]) o[q] = p[q]; return o; };
const checked = new Set(); // days already looked up online this visit
let draft = null;          // answers so far, kept if the page redraws while you're filling it in

function askFor(now = new Date()) {
  const today = dayKey(now);
  const y = dayKey(new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1));
  const h = now.getHours();
  const wantsLog = (day) => !localStorage.getItem(logKey(day)) && planOf(day)?.plan !== 'no';
  if (h < YESTERDAY_UNTIL && wantsLog(y)) return { kind: 'log', day: y, when: 'yesterday' };
  if (h >= LOG_FROM) return wantsLog(today) ? { kind: 'log', day: today, when: 'today' } : null;
  return planOf(today) ? null : { kind: 'plan', day: today, when: 'today' };
}

const chips = (name, list) => `<div class="bl-chips" data-q="${name}">${list.map(([k, t]) => `<button type="button" class="bl-chip" data-k="${k}" aria-pressed="false">${t}</button>`).join('')}</div>${MULTI.has(name) && list.some(([k]) => k === 'other') ? `<div class="bl-other" data-other="${name}" hidden>
      <div class="bl-other-add"><input maxlength="40" placeholder="${OTHER_HINT[name] || 'What else?'}" aria-label="Other ${name}: type one and tap Add" autocomplete="off" enterkeyhint="done"><button type="button" class="btn btn-fire">Add</button></div>
      <ul class="bl-other-items"></ul></div>` : ''}`;
const OTHER_HINT = { meat: 'e.g. boerewors, lamb chops, netvet burgers', sides: 'e.g. pap, potato salad, roosterkoek', starters: 'e.g. biltong, nachos' };
const OTHER_MAX = 10; // items per list
function otherList(e, q) {
  const v = e.other?.[q];
  const list = Array.isArray(v) ? v : v && typeof v === 'object' ? Object.values(v) : [v];
  return list.filter((t) => typeof t === 'string' && t.trim()).map((t) => t.trim());
}
const cap = (t) => t.replace(/^./, (c) => c.toUpperCase());
// The recipe book's list for a typed dish, only when it adds something beyond the dish itself.
const recipeFor = (x) => { const r = ingredientsFor(x); return r && !(r.length === 1 && r[0].toLowerCase() === x.trim().toLowerCase()) ? r : null; };
const labelOf = (list, k) => list.find(([key]) => key === k)?.[1] || '';

// Answered on another phone? Fetch today's and yesterday's answers once per visit, then redraw the card.
function syncFromAccount(view) {
  const now = new Date();
  const days = [dayKey(now), dayKey(new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1))].filter((d) => !checked.has(d));
  if (!days.length) return;
  days.forEach((d) => checked.add(d));
  Promise.all(days.map(async (d) => {
    const [p, l] = await Promise.all([be.myPlan(d), be.myBraai(d)]);
    let changed = false;
    if (p && !planOf(d)) { localStorage.setItem(planKey(d), JSON.stringify(keepPlan(p))); changed = true; }
    if (l && !localStorage.getItem(logKey(d))) { localStorage.setItem(logKey(d), '1'); changed = true; }
    return changed;
  })).then((c) => { if (c.some(Boolean) && view.isConnected && !draft) mountBraaiAsk(view); }).catch(() => {});
}

// Puts the card at the top of the Week page when there's something to ask. Safe to call on every redraw.
export function mountBraaiAsk(view) {
  if (!be.online() || !signedInHint()) return;
  view.querySelector('#braaiAsk')?.remove();
  const ask = askFor();
  if (ask) {
    const host = document.createElement('div');
    host.id = 'braaiAsk';
    view.prepend(host);
    const same = draft?.day === ask.day && draft.kind === ask.kind;
    if (ask.kind === 'plan') { if (same && draft.step === 'meat') planMeat(host, ask, view); else planAsk(host, ask, view); }
    else if (same && draft.step === 'details') details(host, ask, view); else logAsk(host, ask, view);
  }
  syncFromAccount(view);
}

/* ---------- before: are you braaiing today? ---------- */
function planAsk(host, ask, view) {
  draft = null;
  host.innerHTML = `<section class="card braai-ask">
      <p class="eyebrow">Braai plans</p>
      <h2>🔥 Are you braaiing today?</h2>
      <div class="bl-yesno three"><button class="btn btn-fire" data-p="yes">Yes!</button><button class="btn ghost" data-p="maybe">Maybe</button><button class="btn ghost" data-p="no">Not today</button></div>
    </section>`;
  host.querySelectorAll('[data-p]').forEach((b) => b.onclick = () => {
    const plan = b.dataset.p;
    if (plan === 'no') return savePlanNow(host, ask, view, { plan });
    draft = { kind: 'plan', day: ask.day, step: 'meat', a: { plan } };
    planMeat(host, ask, view);
  });
}

function planMeat(host, ask, view) {
  const a = draft.a;
  host.innerHTML = `<section class="card braai-ask">
      <p class="eyebrow">Braai plans · today</p>
      <h2>${a.plan === 'yes' ? 'Lekker! What' : 'What'}'s on the menu?</h2>
      <h3>On the fire</h3>${foodBox('meat')}
      <h3>Sides</h3>${foodBox('sides')}
      <h3>Starters</h3>${foodBox('starters')}
      <div class="bc-shop" id="blShopBox"></div>
      <button class="btn btn-fire wide" id="blSave">Save</button>
      <p class="err" id="blErr" role="alert"></p>
      <button class="link bl-skip" id="blSkip">Not sure yet</button>
    </section>`;
  const shop = shopBox(host.querySelector('#blShopBox'), a, planOf(ask.day)?.buy || []);
  bindChips(host, a, shop.draw);
  host.querySelector('#blSave').onclick = () => {
    const entry = addFood({ plan: a.plan }, a);
    const buy = shop.buys(); if (buy.length) entry.buy = buy;
    shop.commit(entry, ask.day);
    savePlanNow(host, ask, view, entry);
  };
  host.querySelector('#blSkip').onclick = () => savePlanNow(host, ask, view, { plan: a.plan });
}

async function savePlanNow(host, ask, view, entry) {
  await saving(host, () => be.savePlan(ask.day, entry), () => {
    localStorage.setItem(planKey(ask.day), JSON.stringify(keepPlan(entry)));
    return entry.plan === 'no' ? '👍 Noted. Maybe next time!' : `🔥 Lekker! We'll ask how it went later today.`;
  }, view);
}

/* ---------- after: did you braai? how was it? ---------- */
function logAsk(host, ask, view) {
  draft = null;
  host.innerHTML = `<section class="card braai-ask">
      <p class="eyebrow">Braai log</p>
      <h2>🔥 Did you braai ${ask.when}?</h2>
      <div class="bl-yesno"><button class="btn btn-fire" id="blYes">Yes, I braaied!</button><button class="btn ghost" id="blNo">Not ${ask.when}</button></div>
    </section>`;
  host.querySelector('#blYes').onclick = () => {
    // What they planned (food, time, people, fire) is filled in already.
    const p = planOf(ask.day) || {};
    const a = {};
    for (const [q] of FOOD) if (p[q]) a[q] = { ...p[q] };
    if (p.other) a.other = Object.fromEntries(FOOD.map(([q]) => [q, otherList(p, q)]));
    asTyped(a);
    for (const q of ['time', 'people', 'fire']) if (p[q]) a[q] = p[q];
    draft = { kind: 'log', day: ask.day, step: 'details', a };
    details(host, ask, view);
  };
  host.querySelector('#blNo').onclick = () => saveLog(host, ask, view, { braai: false });
}

function details(host, ask, view) {
  const a = draft.a;
  host.innerHTML = `<section class="card braai-ask">
      <p class="eyebrow">Braai log · ${ask.when}</p>
      <h2>How was your braai?</h2>
      <div class="bl-stars" role="radiogroup" aria-label="Your braai out of 5">${[1, 2, 3, 4, 5].map((n) => `<button type="button" role="radio" aria-checked="false" data-s="${n}" aria-label="${n} star${n > 1 ? 's' : ''}">★</button>`).join('')}</div>
      <h3>When did you braai?</h3>${chips('time', TIME)}
      ${foodQs('h3', true)}
      <h3>What did you braai on?</h3>${chips('fire', FIRE_CHIPS)}
      <h3>How many people?</h3>${chips('people', PEOPLE)}
      <h3>How was the weather?</h3>${chips('weather', WEATHER)}
      <h3>Did Braaicast get the weather right?</h3>${chips('forecast', FORECAST)}
      <button class="btn btn-fire wide" id="blSave">Save my braai</button>
      <p class="err" id="blErr" role="alert"></p>
      <button class="link bl-skip" id="blSkip">Skip</button>
    </section>`;
  const paintStars = () => host.querySelectorAll('.bl-stars [data-s]').forEach((b) => { b.classList.toggle('on', +b.dataset.s <= (a.stars || 0)); b.setAttribute('aria-checked', String(+b.dataset.s === a.stars)); });
  host.querySelectorAll('.bl-stars [data-s]').forEach((b) => b.onclick = () => { a.stars = +b.dataset.s; host.querySelector('#blErr').textContent = ''; paintStars(); });
  bindChips(host, a);
  paintStars();
  host.querySelector('#blSave').onclick = () => {
    if (!a.stars) { host.querySelector('#blErr').textContent = 'Give your braai some stars first.'; return; }
    const entry = addFood({ braai: true, stars: a.stars }, a);
    for (const q of ['time', 'fire', 'people', 'weather', 'forecast']) if (a[q]) entry[q] = a[q];
    saveLog(host, ask, view, entry);
  };
  host.querySelector('#blSkip').onclick = () => { draft = null; localStorage.setItem(logKey(ask.day), '1'); mountBraaiAsk(view); };
}

async function saveLog(host, ask, view, entry) {
  await saving(host, () => be.saveBraai(ask.day, entry), () => {
    localStorage.setItem(logKey(ask.day), '1');
    if (entry.braai) { try { sessionStorage.setItem('braai:share', FOOD.flatMap(([q]) => entry.other?.[q] || []).join(', ')); } catch {} }
    return entry.braai ? '🔥 Lekker! Saved to your braai log. <a href="#/tips/new/braai">Show the crew</a>' : '👍 Noted. Next time then!';
  }, view);
}

/* ---------- shared ---------- */
// Copies the ticked food (meat, sides, starters) into an entry to save.
const addFood = (entry, a) => {
  const other = {};
  for (const [q] of FOOD) {
    // Typed but not yet added with the Add button? Keep it too.
    const pending = (a.pending?.[q] || '').trim();
    const list = [...otherList(a, q)];
    if (pending && !list.some((t) => t.toLowerCase() === pending.toLowerCase())) list.push(pending);
    if (list.length) { other[q] = list.slice(0, OTHER_MAX).map((t) => t.slice(0, 40)); entry[q] = { other: true }; }
  }
  if (Object.keys(other).length) entry.other = other;
  return entry;
};
// The three food questions, with headings for "planning" or "how was it".
const foodQs = (tag, past) => `<${tag}>${past ? 'What went on the fire?' : "What's going on the fire?"}</${tag}>${foodBox('meat')}
      <${tag}>Sides</${tag}>${foodBox('sides')}
      <${tag}>Starters</${tag}>${foodBox('starters')}`;
// ---- Habits: learned from this person's own braai log and plans (nothing leaves the phone for this). ----
const HABITS = 'braai:habits';
const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const TIME_SAY = { morning: 'in the morning', lunch: 'at lunch', afternoon: 'in the afternoon', evening: 'in the evening', night: 'at night' };
const loadHabits = () => { try { return JSON.parse(localStorage.getItem(HABITS) || 'null') || {}; } catch { return {}; } };
// The most common answer, weighted: a braai you had counts 2, a plan counts 1. It must reach "min"
// and be at least 40% of all the votes.
const usualOf = (votes, min) => {
  const n = {}; let total = 0;
  for (const [v, w] of votes) if (v != null && v !== '' && w) { n[v] = (n[v] || 0) + w; total += w; }
  const [top, c] = Object.entries(n).sort((x, y) => y[1] - x[1])[0] || [];
  return top != null && c >= min && c / total >= 0.4 ? top : null;
};
function learnHabits(all, plans) {
  const braais = Object.entries(all || {}).filter(([, e]) => e?.braai);
  const entries = [...braais.map(([, e]) => e), ...Object.values(plans || {}).filter((p) => p && p.plan !== 'no')];
  // Food: everything they've had or planned, most often first (old food buttons count too).
  const foods = {};
  for (const [q, list] of FOOD) {
    const n = {}, show = {};
    for (const e of entries) {
      const typed = otherList(e, q);
      const old = Object.keys(e[q] || {}).filter((k) => k !== 'other').map((k) => plain(labelOf(q === 'meat' ? [...list, ...OLD_MEAT] : list, k))).filter(Boolean);
      for (const t of new Set([...typed, ...old].map((x) => x.trim()).filter(Boolean))) { const k = t.toLowerCase(); n[k] = (n[k] || 0) + 1; show[k] = show[k] || cap(t); }
    }
    foods[q] = Object.entries(n).sort((x, y) => y[1] - x[1]).slice(0, 6).map(([k]) => show[k]);
  }
  // Day, time and people: braais you had count double; plans count once you've made 3 or more
  // (plans that were logged as braais count as the braai only).
  const planned = Object.entries(plans || {}).filter(([d, p]) => p && p.plan !== 'no' && !all?.[d]);
  const pw = planned.length >= 3 ? 1 : 0;
  const votes = (f) => [...braais.map(([d, e]) => [f(d, e), 2]), ...planned.map(([d, p]) => [f(d, p), pw])];
  const wd = usualOf(votes((d) => String(toDate(d).getDay())), 5);
  // What you usually buy: anything picked for the shopping list in 2 or more plans.
  const bn = {}, bshow = {};
  for (const p of Object.values(plans || {})) for (const n of new Set((Array.isArray(p?.buy) ? p.buy : Object.values(p?.buy || {})).map((x) => String(x)))) { const k = n.toLowerCase(); bn[k] = (bn[k] || 0) + 1; bshow[k] = bshow[k] || n; }
  const h = {
    foods,
    weekday: wd != null ? +wd : null,
    time: usualOf(votes((d, e) => e.time), 3),
    people: usualOf(votes((d, e) => e.people), 3),
    buys: Object.entries(bn).filter(([, c]) => c >= 2).sort((x, y) => y[1] - x[1]).slice(0, 20).map(([k]) => bshow[k]),
  };
  localStorage.setItem(HABITS, JSON.stringify(h));
  return h;
}
const habitLine = (h) => {
  const bits = [h.weekday != null ? `on ${WEEKDAYS[h.weekday]}s` : '', h.time ? TIME_SAY[h.time] : '', h.people ? `for ${label(PEOPLE, h.people)} people` : ''].filter(Boolean);
  return bits.length ? `You usually braai ${bits.join(', ')}.` : '';
};

// A food section: type what you're having, tap Add, repeat.
const foodBox = (q) => `<div class="bl-other always" data-other="${q}">
      <div class="bl-other-add"><input maxlength="40" placeholder="${OTHER_HINT[q]}" aria-label="${{ meat: 'On the fire', sides: 'Sides', starters: 'Starters' }[q]}: type one and tap Add" autocomplete="off" enterkeyhint="done"><button type="button" class="btn btn-fire">Add</button></div>
      <ul class="bl-other-items"></ul>
      <div class="bl-usual" hidden></div></div>`;
// Older plans and braais used food buttons (e.g. meat.wors); show those as typed items so they can be edited.
function asTyped(a) {
  for (const [q, list] of FOOD) {
    const typed = otherList(a, q);
    const fromButtons = Object.keys(a[q] || {}).filter((k) => k !== 'other').map((k) => plain(labelOf(q === 'meat' ? [...list, ...OLD_MEAT] : list, k))).filter(Boolean);
    const all = [...new Set([...fromButtons, ...typed])];
    a.other = { ...(a.other || {}), [q]: all };
    a[q] = all.length ? { other: true } : undefined;
  }
  return a;
}

function bindChips(host, a, onChange) {
  const paint = () => {
    host.querySelectorAll('.bl-chips').forEach((g) => {
      const q = g.dataset.q;
      g.querySelectorAll('.bl-chip').forEach((c) => c.setAttribute('aria-pressed', String(MULTI.has(q) ? !!a[q]?.[c.dataset.k] : a[q] === c.dataset.k)));
    });
    host.querySelectorAll('.bl-other:not(.always)').forEach((box) => { box.hidden = !a[box.dataset.other]?.other; });
  };
  // "Other": type one item, tap Add (or Enter), repeat. Each added item gets an ✕ to remove it.
  host.querySelectorAll('.bl-other').forEach((box) => {
    const q = box.dataset.other, inp = box.querySelector('input'), ul = box.querySelector('.bl-other-items');
    const items = () => otherList(a, q);
    const set = (list) => { a.other = { ...(a.other || {}), [q]: list }; a[q] = list.length ? { other: true } : undefined; draw(); onChange?.(); };
    const usualBox = box.querySelector('.bl-usual');
    const draw = () => {
      // "Your usual": what they've had before, one tap to add.
      if (usualBox) {
        const have = new Set(items().map((x) => x.toLowerCase()));
        const usual = (loadHabits().foods?.[q] || []).filter((x) => !have.has(x.toLowerCase()));
        usualBox.hidden = !usual.length || items().length >= OTHER_MAX;
        usualBox.innerHTML = usual.length ? `<span>Your usual:</span>${usual.map((x) => `<button type="button" class="chip" data-u="${esc(x)}">+ ${esc(x)}</button>`).join('')}` : '';
        usualBox.querySelectorAll('[data-u]').forEach((b) => b.onclick = () => set([...items(), b.dataset.u]));
      }
      ul.innerHTML = items().map((t, i) => `<li>${esc(t)}${recipeFor(t) ? ' <small title="In the recipe book">📖</small>' : ''}<button type="button" data-i="${i}" aria-label="Remove ${esc(t)}">✕</button></li>`).join('');
      ul.querySelectorAll('[data-i]').forEach((b) => b.onclick = () => set(items().filter((_, i) => i !== +b.dataset.i)));
      inp.disabled = items().length >= OTHER_MAX;
      inp.placeholder = inp.disabled ? 'That\'s the most for one list' : items().length ? 'Add another…' : (OTHER_HINT[q] || 'What else?');
    };
    const add = () => {
      const t = inp.value.trim();
      if (t && !items().some((x) => x.toLowerCase() === t.toLowerCase()) && items().length < OTHER_MAX) set([...items(), t.slice(0, 40)]);
      inp.value = ''; a.pending = { ...(a.pending || {}), [q]: '' };
      inp.focus();
    };
    inp.oninput = () => { a.pending = { ...(a.pending || {}), [q]: inp.value }; };
    inp.onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); add(); } };
    box.querySelector('.bl-other-add button').onclick = add;
    draw();
  });
  host.querySelectorAll('.bl-chips').forEach((g) => g.querySelectorAll('.bl-chip').forEach((c) => c.onclick = () => {
    const q = g.dataset.q, k = c.dataset.k;
    if (MULTI.has(q)) { a[q] = { ...(a[q] || {}) }; if (a[q][k]) delete a[q][k]; else a[q][k] = true; }
    else a[q] = a[q] === k ? undefined : k;
    paint();
    if (k === 'other' && a[q]?.other) host.querySelector(`.bl-other[data-other="${q}"] input`)?.focus();
    onChange?.();
  }));
  paint();
}

async function saving(host, write, done, view) {
  host.querySelectorAll('button').forEach((b) => { b.disabled = true; });
  try {
    await write();
    const text = done();
    draft = null;
    host.innerHTML = `<section class="card braai-ask done"><p>${text}</p></section>`;
    // After a short thank-you, show the next question if there is one (e.g. yesterday answered, now today's plans).
    setTimeout(() => { if (host.isConnected) { host.remove(); if (view.isConnected) mountBraaiAsk(view); } }, text.includes('<a ') ? 12000 : 3500);
  } catch {
    host.querySelectorAll('button').forEach((b) => { b.disabled = false; });
    const card = host.querySelector('.braai-ask');
    const e = host.querySelector('#blErr') || card.appendChild(Object.assign(document.createElement('p'), { className: 'err', id: 'blErr' }));
    e.textContent = 'Could not save. Check your connection and try again.';
  }
}

/* ---------- Me tab: my braai calendar ---------- */
// Past days show the braais you logged. Today and later days can be tapped to plan a braai
// (time, food, people, fire); the plan fills in "How was your braai?" on the day.
const esc = (t) => String(t ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const label = (list, k) => list.find(([key]) => key === k)?.[1] || '';
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const WD = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const stars = (n) => `<span class="bc-stars" aria-label="${n} out of 5 stars">${'★'.repeat(n)}<i>${'★'.repeat(5 - n)}</i></span>`;
const toDate = (d) => new Date(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10));
const niceDay = (d) => { const t = toDate(d); return `${WD[t.getDay()]} ${t.getDate()} ${MONTHS[t.getMonth()].slice(0, 3)}`; };
let calMonth = null; // 'YYYY-MM' being shown
let cal = null;      // { el, all, plans, forecast, pick, edit }

// forecast(day) -> short text like "Braai score 9.1 · best 17:00–20:00" for days in the 7-day forecast, else ''.
export async function mountBraaiCalendar(el, forecast = () => '') {
  if (!el || !be.online() || !signedInHint()) return;
  el.innerHTML = '<section class="card bcal"><h3>My braai calendar</h3><p class="muted">Loading your braais…</p></section>';
  let all = {}, plans = {};
  try { [all, plans] = await Promise.all([be.myBraais(), be.myPlans()]); } catch { el.innerHTML = ''; return; }
  if (!el.isConnected) return;
  all = all || {}; plans = plans || {};
  // Keep this phone's "already answered" lists in step with the account.
  Object.keys(all).forEach((d) => localStorage.setItem(logKey(d), '1'));
  Object.entries(plans).forEach(([d, p]) => localStorage.setItem(planKey(d), JSON.stringify(keepPlan(p))));
  if (!calMonth) calMonth = dayKey(new Date()).slice(0, 7);
  cal = { el, all, plans, forecast, pick: null, edit: null, habits: learnHabits(all, plans) };
  draw();
}

function draw() {
  const { el, all, plans, pick, edit } = cal;
  const [Y, M] = calMonth.split('-').map(Number);
  const today = dayKey(new Date());
  const braais = Object.entries(all).filter(([, e]) => e?.braai).sort(([a], [b]) => (a < b ? 1 : -1));
  const thisYear = braais.filter(([d]) => d.startsWith(String(Y)));
  const avg = braais.length ? braais.reduce((t, [, e]) => t + (e.stars || 0), 0) / braais.length : 0;
  const meatCount = {};
  braais.forEach(([, e]) => Object.keys(e.meat || {}).filter((k) => MEAT.some(([m]) => m === k && m !== 'other')).forEach((k) => { meatCount[k] = (meatCount[k] || 0) + 1; }));
  const fav = Object.entries(meatCount).sort((a, b) => b[1] - a[1])[0]?.[0];
  const favFood = cal.habits?.foods?.meat?.[0] || (fav ? plain(label(MEAT, fav)) : '');
  const upcoming = Object.entries(plans).filter(([d, p]) => d >= today && p.plan !== 'no' && !all[d]).sort(([a], [b]) => (a < b ? -1 : 1));

  // Month grid, Monday first.
  const first = new Date(Y, M - 1, 1), days = new Date(Y, M, 0).getDate(), lead = (first.getDay() + 6) % 7;
  let cells = ['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((w) => `<span class="bc-wd">${w}</span>`).join('') + '<span></span>'.repeat(lead);
  for (let d = 1; d <= days; d++) {
    const key = `${calMonth}-${pad(d)}`, e = all[key], p = plans[key];
    const planned = !e && key >= today && p && p.plan !== 'no';
    const tap = e?.braai || key >= today;
    const cls = ['bc-day', e?.braai ? `yes s${e.stars || 0}` : e ? 'no' : planned ? 'plan' : '', key === today ? 'today' : '', key >= today && !e ? 'future' : '', key === pick || key === edit ? 'on' : ''].filter(Boolean).join(' ');
    const mark = e?.braai ? '🔥' : planned ? '📅' : '';
    const aria = e?.braai ? `braai, ${e.stars} stars` : planned ? 'braai planned' : key >= today ? 'plan a braai' : '';
    cells += tap ? `<button class="${cls}" data-day="${key}" aria-label="${d} ${MONTHS[M - 1]}: ${aria}"><b>${d}</b><span>${mark}</span></button>` : `<span class="${cls}"><b>${d}</b></span>`;
  }

  const planBits = (p) => [p.time ? label(TIME, p.time) : '', p.people ? `👥 ${label(PEOPLE, p.people)} people` : '', label(FIRE, p.fire)].filter(Boolean).map(esc).join(' · ');
  // One tag per food; "Other" shows each item that was typed in.
  const tags = (e) => {
    const t = FOOD.flatMap(([q, list]) => {
      const cls = `bc-tag${q === 'meat' ? '' : ' ' + q}`;
      return Object.keys(e[q] || {}).flatMap((k) => (k === 'other' && otherList(e, q).length
        ? otherList(e, q).map((x) => `<span class="${cls}">${esc(cap(x))}</span>`)
        : [`<span class="${cls}">${label(q === 'meat' ? [...list, ...OLD_MEAT] : list, k)}</span>`]));
    }).join('');
    return t ? `<div class="bc-tags">${t}</div>` : '';
  };
  const upRow = ([d, p]) => {
    const fc = cal.forecast(d);
    return `<li class="bc-item plan${d === edit ? ' on' : ''}"><button class="bc-open" data-day="${d}">
        <div class="bc-top"><b>📅 ${d === today ? 'Today' : niceDay(d)}</b>${p.plan === 'maybe' ? '<span class="muted">Maybe</span>' : ''}<span class="bc-edit">Edit</span></div>
        ${tags(p)}
        ${planBits(p) ? `<p class="muted">${planBits(p)}</p>` : ''}
        ${fc ? `<p class="bc-fc">${esc(fc)}</p>` : ''}
      </button></li>`;
  };
  const row = ([d, e]) => {
    const bits = [label(FIRE, e.fire), e.people ? `👥 ${label(PEOPLE, e.people)} people` : '', label(WEATHER, e.weather), e.forecast ? `Forecast: ${label(FORECAST, e.forecast)}` : ''].filter(Boolean);
    return `<li class="bc-item${d === pick ? ' on' : ''}" id="bc-${d}">
        <div class="bc-top"><b>${niceDay(d)}</b>${e.time ? `<span class="muted">${label(TIME, e.time)}</span>` : ''}${stars(e.stars || 0)}</div>
        ${tags(e)}
        ${bits.length ? `<p class="muted">${bits.map(esc).join(' · ')}</p>` : ''}
      </li>`;
  };
  const month = braais.filter(([d]) => d.startsWith(calMonth));

  el.innerHTML = `<section class="card bcal">
      <h3>My braai calendar</h3>
      ${braais.length ? `<div class="bc-stats">
        <div><b>${thisYear.length}</b><span>braai${thisYear.length === 1 ? '' : 's'} in ${Y}</span></div>
        <div><b>${avg.toFixed(1)}★</b><span>average</span></div>
        <div><b>${favFood ? '🍖' : '–'}</b><span>${favFood ? esc(favFood) : 'favourite'}</span></div>
      </div>` : ''}
      ${habitLine(cal.habits) ? `<p class="bc-habit">🔁 ${esc(habitLine(cal.habits))}</p>` : ''}
      <div class="bc-nav"><button class="btn ghost" id="bcPrev" aria-label="Previous month">‹</button><b>${MONTHS[M - 1]} ${Y}</b><button class="btn ghost" id="bcNext" aria-label="Next month">›</button></div>
      <div class="bc-grid">${cells}</div>
      <p class="muted bc-hint">Tap today or a day ahead to plan a braai.</p>
      <p class="muted bc-learn">Braaicast learns your braai habits from your plans and answers, to fill in your usual and remind you. <a href="#/privacy">How we use it</a></p>
      ${cal.note ? `<p class="bc-note" role="status">✓ ${esc(cal.note)}</p>` : ''}
      <div id="bcEdit"></div>
      ${upcoming.length ? `<h4 class="bc-h">Coming up</h4><ul class="bc-list">${upcoming.map(upRow).join('')}</ul>` : ''}
      ${month.length ? `<h4 class="bc-h">Braais in ${MONTHS[M - 1]}</h4><ul class="bc-list">${month.map(row).join('')}</ul>`
        : `<p class="muted bc-empty">${braais.length ? `No braais logged in ${MONTHS[M - 1]}.` : 'No braais logged yet. Answer "Did you braai today?" on the Week page and your braais show up here.'}</p>`}
    </section>`;
  const move = (n) => { const d = new Date(Y, M - 1 + n, 1); calMonth = `${d.getFullYear()}-${pad(d.getMonth() + 1)}`; cal.pick = cal.edit = null; draw(); };
  el.querySelector('#bcPrev').onclick = () => move(-1);
  el.querySelector('#bcNext').onclick = () => move(1);
  const open = (day) => {
    if (all[day]?.braai) { cal.pick = day; cal.edit = null; draw(); el.querySelector(`#bc-${day}`)?.scrollIntoView({ behavior: 'smooth', block: 'nearest' }); }
    else if (day >= today && !all[day]) { cal.edit = day; cal.pick = null; if (day.slice(0, 7) !== calMonth) calMonth = day.slice(0, 7); draw(); el.querySelector('#bcEdit')?.scrollIntoView({ behavior: 'smooth', block: 'nearest' }); }
  };
  el.querySelectorAll('.bc-day[data-day], .bc-open[data-day]').forEach((b) => b.onclick = () => open(b.dataset.day));
  cal.note = '';
  if (edit) planner(el.querySelector('#bcEdit'), edit);
}

function planner(box, day) {
  const had = cal.plans[day] && cal.plans[day].plan !== 'no' ? cal.plans[day] : null;
  const a = had ? { ...keepPlan(had) } : { plan: 'yes' };
  for (const [q] of FOOD) if (a[q]) a[q] = { ...a[q] };
  asTyped(a);
  if (a.plan === 'no') a.plan = 'yes';
  // A new plan starts from their usual time and number of people.
  if (!had) { if (cal.habits?.time) a.time = cal.habits.time; if (cal.habits?.people) a.people = cal.habits.people; }
  const fc = cal.forecast(day);
  box.innerHTML = `<div class="bc-plan">
      <p class="eyebrow">${had ? 'Your braai plan' : 'Plan a braai'}</p>
      <h3>${day === dayKey(new Date()) ? 'Today' : niceDay(day)}</h3>
      ${fc ? `<p class="bc-fc">${esc(fc)}</p>` : ''}
      <h4>When?</h4>${chips('time', TIME)}
      ${foodQs('h4', false)}
      <h4>How many people?</h4>${chips('people', PEOPLE)}
      <h4>What will you braai on?</h4>${chips('fire', FIRE_CHIPS)}
      <div class="bc-shop" id="bcShop"></div>
      <button class="btn btn-fire wide" id="bcSave">${had ? 'Save changes' : 'Save my plan'}</button>
      <p class="err" id="bcErr" role="alert"></p>
      <div class="bc-plan-foot">${had ? '<button class="link danger" id="bcDel">Cancel this braai</button>' : ''}<button class="link" id="bcClose">Close</button></div>
    </div>`;
  const shop = shopBox(box.querySelector('#bcShop'), a, had?.buy || []);
  bindChips(box, a, shop.draw);
  const busy = (on) => box.querySelectorAll('button').forEach((b) => { b.disabled = on; });
  const err = (t) => { box.querySelector('#bcErr').textContent = t; };
  box.querySelector('#bcClose').onclick = () => { cal.edit = null; draw(); };
  box.querySelector('#bcSave').onclick = async () => {
    const entry = addFood({ plan: a.plan || 'yes' }, a);
    for (const q of ['time', 'people', 'fire']) if (a[q]) entry[q] = a[q];
    const buy = shop.buys(); if (buy.length) entry.buy = buy;
    busy(true);
    try {
      await be.savePlan(day, entry);
      shop.commit(entry, day);
      cal.plans[day] = entry;
      localStorage.setItem(planKey(day), JSON.stringify(keepPlan(entry)));
      cal.edit = null; draw();
    } catch { busy(false); err('Could not save. Check your connection and try again.'); }
  };
  box.querySelector('#bcDel')?.addEventListener('click', async () => {
    busy(true);
    try {
      await be.deletePlan(day);
      delete cal.plans[day];
      localStorage.removeItem(planKey(day));
      // Its shopping (still to buy) comes off the list too.
      const gone = removeFor(day, [`${niceDay(day)} braai`, ...(day === dayKey(new Date()) ? ['Today braai'] : [])]);
      cal.edit = null; cal.note = `Braai on ${niceDay(day)} cancelled${gone ? `, and ${gone} item${gone === 1 ? '' : 's'} taken off your shopping list` : ''}.`;
      draw();
    } catch { busy(false); err('Could not cancel it. Check your connection and try again.'); }
  });
}
