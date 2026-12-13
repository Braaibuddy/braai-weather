// Braai log: from 17:00 the Week page asks "Did you braai tonight?" (until noon the next day it asks about last night).
// A yes opens a few quick questions. Answers are kept with the account (users/{uid}/braais/{day}), one per evening.
import * as be from './backend.js';
import { signedInHint } from './account.js';

const pad = (n) => String(n).padStart(2, '0');
const dayKey = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const ASK_FROM = 17;   // from 17:00, ask about tonight
const ASK_UNTIL = 12;  // until 12:00 the next day, ask about last night

// The questions. Keys are what gets stored, so keep them short and don't rename them.
export const MEAT = [['wors', '🌭 Boerewors'], ['chops', '🍖 Chops'], ['steak', '🥩 Steak'], ['chicken', '🍗 Chicken'], ['ribs', '🍖 Ribs'], ['sosaties', '🍢 Sosaties'], ['fish', '🐟 Fish'], ['veg', '🌽 Veg'], ['broodjies', '🥪 Braaibroodjies'], ['other', '➕ Other']];
export const FIRE = [['wood', '🪵 Wood'], ['charcoal', '⚫ Charcoal'], ['briquettes', '🧱 Briquettes'], ['gas', '🔥 Gas']];
export const PEOPLE = [['1-2', '1–2'], ['3-5', '3–5'], ['6-10', '6–10'], ['10+', '10+']];
export const WEATHER = [['perfect', '😎 Perfect'], ['windy', '🌬️ Windy'], ['rainy', '🌧️ Rainy'], ['hot', '🥵 Too hot'], ['cold', '🥶 Too cold']];
export const FORECAST = [['spot', '🎯 Spot on'], ['close', '👌 Close'], ['off', '🙈 Way off']];

const doneKey = (day) => `braai:log:${day}`;
const checked = new Set(); // days already looked up online this visit
let draft = null;          // answers so far, kept if the page redraws while you're filling it in

function askFor(now = new Date()) {
  const h = now.getHours();
  if (h >= ASK_FROM) return { day: dayKey(now), when: 'tonight' };
  if (h < ASK_UNTIL) { const y = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1); return { day: dayKey(y), when: 'last night' }; }
  return null;
}

const chips = (name, list, multi) => `<div class="bl-chips" data-q="${name}"${multi ? ' data-multi' : ''}>${list.map(([k, t]) => `<button type="button" class="bl-chip" data-k="${k}" aria-pressed="false">${t}</button>`).join('')}</div>`;

// Puts the card at the top of the Week page when it's time to ask. Safe to call on every redraw.
export function mountBraaiAsk(view) {
  if (!be.online() || !signedInHint()) return;
  const ask = askFor();
  if (!ask || localStorage.getItem(doneKey(ask.day))) return;
  const host = document.createElement('div');
  host.id = 'braaiAsk';
  view.querySelector('#braaiAsk')?.remove();
  view.prepend(host);
  if (draft?.day === ask.day && draft.step === 'details') details(host, ask); else first(host, ask);
  // Answered on another phone already? Then quietly hide the card.
  if (!checked.has(ask.day)) {
    checked.add(ask.day);
    be.myBraai(ask.day).then((r) => { if (r) { localStorage.setItem(doneKey(ask.day), '1'); host.remove(); } }).catch(() => {});
  }
}

function first(host, ask) {
  draft = { day: ask.day, step: 'ask' };
  host.innerHTML = `<section class="card braai-ask">
      <p class="eyebrow">Braai log</p>
      <h2>🔥 Did you braai ${ask.when}?</h2>
      <div class="bl-yesno"><button class="btn btn-fire" id="blYes">Yes, I braaied!</button><button class="btn ghost" id="blNo">Not ${ask.when === 'tonight' ? 'tonight' : 'last night'}</button></div>
    </section>`;
  host.querySelector('#blYes').onclick = () => { draft = { day: ask.day, step: 'details', a: {} }; details(host, ask); };
  host.querySelector('#blNo').onclick = () => save(host, ask, { braai: false });
}

function details(host, ask) {
  const a = draft.a || (draft.a = {});
  host.innerHTML = `<section class="card braai-ask">
      <p class="eyebrow">Braai log · ${ask.when}</p>
      <h2>How was your braai?</h2>
      <div class="bl-stars" role="radiogroup" aria-label="Your braai out of 5">${[1, 2, 3, 4, 5].map((n) => `<button type="button" role="radio" aria-checked="false" data-s="${n}" aria-label="${n} star${n > 1 ? 's' : ''}">★</button>`).join('')}</div>
      <h3>What went on the fire?</h3>${chips('meat', MEAT, true)}
      <h3>What did you braai on?</h3>${chips('fire', FIRE)}
      <h3>How many people?</h3>${chips('people', PEOPLE)}
      <h3>How was the weather?</h3>${chips('weather', WEATHER)}
      <h3>Did Braaicast get the weather right?</h3>${chips('forecast', FORECAST)}
      <button class="btn btn-fire wide" id="blSave">Save my braai</button>
      <p class="err" id="blErr" role="alert"></p>
      <button class="link bl-skip" id="blSkip">Skip</button>
    </section>`;
  const paint = () => {
    host.querySelectorAll('.bl-stars [data-s]').forEach((b) => { const on = +b.dataset.s <= (a.stars || 0); b.classList.toggle('on', on); b.setAttribute('aria-checked', String(+b.dataset.s === a.stars)); });
    host.querySelectorAll('.bl-chips').forEach((g) => {
      const q = g.dataset.q;
      g.querySelectorAll('.bl-chip').forEach((c) => c.setAttribute('aria-pressed', String(q === 'meat' ? !!a.meat?.[c.dataset.k] : a[q] === c.dataset.k)));
    });
  };
  host.querySelectorAll('.bl-stars [data-s]').forEach((b) => b.onclick = () => { a.stars = +b.dataset.s; host.querySelector('#blErr').textContent = ''; paint(); });
  host.querySelectorAll('.bl-chips').forEach((g) => g.querySelectorAll('.bl-chip').forEach((c) => c.onclick = () => {
    const q = g.dataset.q, k = c.dataset.k;
    if (q === 'meat') { a.meat = { ...(a.meat || {}) }; if (a.meat[k]) delete a.meat[k]; else a.meat[k] = true; }
    else a[q] = a[q] === k ? undefined : k;
    paint();
  }));
  host.querySelector('#blSave').onclick = () => {
    if (!a.stars) { host.querySelector('#blErr').textContent = 'Give your braai some stars first.'; return; }
    const entry = { braai: true, stars: a.stars };
    if (a.meat && Object.keys(a.meat).length) entry.meat = a.meat;
    for (const q of ['fire', 'people', 'weather', 'forecast']) if (a[q]) entry[q] = a[q];
    save(host, ask, entry);
  };
  host.querySelector('#blSkip').onclick = () => { draft = null; localStorage.setItem(doneKey(ask.day), '1'); host.remove(); };
  paint();
}

async function save(host, ask, entry) {
  host.querySelectorAll('button').forEach((b) => { b.disabled = true; });
  try {
    await be.saveBraai(ask.day, entry);
    localStorage.setItem(doneKey(ask.day), '1');
    draft = null;
    host.innerHTML = `<section class="card braai-ask done"><p>${entry.braai ? `🔥 Lekker! Saved to your braai log.` : `👍 Noted. Next time then!`}</p></section>`;
    setTimeout(() => host.remove(), 4000);
  } catch {
    host.querySelectorAll('button').forEach((b) => { b.disabled = false; });
    const e = host.querySelector('#blErr') || host.querySelector('.braai-ask').appendChild(Object.assign(document.createElement('p'), { className: 'err', id: 'blErr' }));
    e.textContent = 'Could not save. Check your connection and try again.';
  }
}

