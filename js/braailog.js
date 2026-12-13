// Braai check-in on the Week page:
//  - during the day: "Are you braaiing today?" (yes / maybe / not today, and what's going on the fire)
//  - from 16:00: "Did you braai today?" then "How was your braai?" (skipped if you said "not today")
//  - until 12:00 the next morning: "Did you braai yesterday?" if you didn't answer
// Plans are kept at users/{uid}/plans/{day}, the braai log at users/{uid}/braais/{day}.
import * as be from './backend.js';
import { signedInHint } from './account.js';

const pad = (n) => String(n).padStart(2, '0');
const dayKey = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const LOG_FROM = 16;     // from 16:00, ask how today's braai went
const YESTERDAY_UNTIL = 12; // until 12:00, ask about yesterday if it wasn't answered

// The questions. Keys are what gets stored, so keep them short and don't rename them.
export const MEAT = [['wors', '🌭 Boerewors'], ['chops', '🍖 Chops'], ['steak', '🥩 Steak'], ['chicken', '🍗 Chicken'], ['ribs', '🍖 Ribs'], ['sosaties', '🍢 Sosaties'], ['fish', '🐟 Fish'], ['veg', '🌽 Veg'], ['broodjies', '🥪 Braaibroodjies'], ['other', '➕ Other']];
export const FIRE = [['wood', '🪵 Wood'], ['charcoal', '⚫ Charcoal'], ['briquettes', '🧱 Briquettes'], ['gas', '🔥 Gas']];
export const PEOPLE = [['1-2', '1–2'], ['3-5', '3–5'], ['6-10', '6–10'], ['10+', '10+']];
export const WEATHER = [['perfect', '😎 Perfect'], ['windy', '🌬️ Windy'], ['rainy', '🌧️ Rainy'], ['hot', '🥵 Too hot'], ['cold', '🥶 Too cold']];
export const FORECAST = [['spot', '🎯 Spot on'], ['close', '👌 Close'], ['off', '🙈 Way off']];

// What this phone knows was answered: braai:plan:{day} holds the plan (JSON), braai:log:{day} is set once logged.
const logKey = (day) => `braai:log:${day}`;
const planKey = (day) => `braai:plan:${day}`;
const planOf = (day) => { try { return JSON.parse(localStorage.getItem(planKey(day)) || 'null'); } catch { return null; } };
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

const chips = (name, list) => `<div class="bl-chips" data-q="${name}">${list.map(([k, t]) => `<button type="button" class="bl-chip" data-k="${k}" aria-pressed="false">${t}</button>`).join('')}</div>`;

// Answered on another phone? Fetch today's and yesterday's answers once per visit, then redraw the card.
function syncFromAccount(view) {
  const now = new Date();
  const days = [dayKey(now), dayKey(new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1))].filter((d) => !checked.has(d));
  if (!days.length) return;
  days.forEach((d) => checked.add(d));
  Promise.all(days.map(async (d) => {
    const [p, l] = await Promise.all([be.myPlan(d), be.myBraai(d)]);
    let changed = false;
    if (p && !planOf(d)) { localStorage.setItem(planKey(d), JSON.stringify({ plan: p.plan, meat: p.meat || null })); changed = true; }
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
      <h2>${a.plan === 'yes' ? 'Lekker! What' : 'What'}'s going on the fire?</h2>
      ${chips('meat', MEAT)}
      <button class="btn btn-fire wide" id="blSave">Save</button>
      <p class="err" id="blErr" role="alert"></p>
      <button class="link bl-skip" id="blSkip">Not sure yet</button>
    </section>`;
  bindChips(host, a);
  host.querySelector('#blSave').onclick = () => savePlanNow(host, ask, view, { plan: a.plan, ...(hasMeat(a) ? { meat: a.meat } : {}) });
  host.querySelector('#blSkip').onclick = () => savePlanNow(host, ask, view, { plan: a.plan });
}

async function savePlanNow(host, ask, view, entry) {
  await saving(host, () => be.savePlan(ask.day, entry), () => {
    localStorage.setItem(planKey(ask.day), JSON.stringify({ plan: entry.plan, meat: entry.meat || null }));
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
    const meat = planOf(ask.day)?.meat; // what they planned, filled in already
    draft = { kind: 'log', day: ask.day, step: 'details', a: meat ? { meat: { ...meat } } : {} };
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
      <h3>What went on the fire?</h3>${chips('meat', MEAT)}
      <h3>What did you braai on?</h3>${chips('fire', FIRE)}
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
    const entry = { braai: true, stars: a.stars };
    if (hasMeat(a)) entry.meat = a.meat;
    for (const q of ['fire', 'people', 'weather', 'forecast']) if (a[q]) entry[q] = a[q];
    saveLog(host, ask, view, entry);
  };
  host.querySelector('#blSkip').onclick = () => { draft = null; localStorage.setItem(logKey(ask.day), '1'); mountBraaiAsk(view); };
}

async function saveLog(host, ask, view, entry) {
  await saving(host, () => be.saveBraai(ask.day, entry), () => {
    localStorage.setItem(logKey(ask.day), '1');
    return entry.braai ? '🔥 Lekker! Saved to your braai log.' : '👍 Noted. Next time then!';
  }, view);
}

/* ---------- shared ---------- */
const hasMeat = (a) => a.meat && Object.keys(a.meat).length > 0;

function bindChips(host, a) {
  const paint = () => host.querySelectorAll('.bl-chips').forEach((g) => {
    const q = g.dataset.q;
    g.querySelectorAll('.bl-chip').forEach((c) => c.setAttribute('aria-pressed', String(q === 'meat' ? !!a.meat?.[c.dataset.k] : a[q] === c.dataset.k)));
  });
  host.querySelectorAll('.bl-chips').forEach((g) => g.querySelectorAll('.bl-chip').forEach((c) => c.onclick = () => {
    const q = g.dataset.q, k = c.dataset.k;
    if (q === 'meat') { a.meat = { ...(a.meat || {}) }; if (a.meat[k]) delete a.meat[k]; else a.meat[k] = true; }
    else a[q] = a[q] === k ? undefined : k;
    paint();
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
    setTimeout(() => { if (host.isConnected) { host.remove(); if (view.isConnected) mountBraaiAsk(view); } }, 3500);
  } catch {
    host.querySelectorAll('button').forEach((b) => { b.disabled = false; });
    const card = host.querySelector('.braai-ask');
    const e = host.querySelector('#blErr') || card.appendChild(Object.assign(document.createElement('p'), { className: 'err', id: 'blErr' }));
    e.textContent = 'Could not save. Check your connection and try again.';
  }
}
