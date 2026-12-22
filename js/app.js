import { analyse, fmtWindow, pad, clamp, planB } from './score.js';
import { fetchForecast, searchPlaces, reverseName } from './api.js';
import { store } from './store.js';
import { renderShop } from './shop.js';
import { startShopSync, pullShopping } from './shopsync.js';
import { renderInsights } from './insights.js';
import { renderPlay, cleanupPlay } from './play.js';
import { renderTips } from './tips.js';
import { startIntro, optionsHTML } from './intro.js';
import { online } from './backend.js';
import { installCardHTML, bindInstall, onInstallChange } from './install.js';
import { pushSupported, subscribePush, syncPush, removeThisPhone, permission, askPermission } from './push.js';
import { isApp, listenForAlertTaps, listenForLinks, matchStatusBar } from './native.js';
import { mountBraaiAsk, mountBraaiCalendar } from './braailog.js';
import { showGate, handleEmailLink, checkAccount, signedInHint, accountCardHTML, bindAccount, privacyHTML, renderPlayers } from './account.js';

const $ = (s, el = document) => el.querySelector(s);
const view = $('#view');
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const state = { days: null, loc: null, fetchedAt: 0, offline: false, error: null };

/* ---------- helpers ---------- */
const DOW = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const DOW_LONG = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const parseDate = (d) => new Date(`${d}T12:00:00`);
const todayStr = () => { const n = new Date(); return `${n.getFullYear()}-${pad(n.getMonth() + 1)}-${pad(n.getDate())}`; };
function dayName(date, long = false) {
  const t = todayStr(), d = parseDate(date);
  const tm = new Date(parseDate(t).getTime() + 864e5);
  if (date === t) return 'Today';
  if (date === `${tm.getFullYear()}-${pad(tm.getMonth() + 1)}-${pad(tm.getDate())}`) return 'Tomorrow';
  // Days after this coming Sunday belong to next week (weeks run Mon to Sun).
  const ahead = Math.round((d - parseDate(t)) / 864e5);
  const toSunday = (7 - parseDate(t).getDay()) % 7;
  const name = (long ? DOW_LONG : DOW)[d.getDay()];
  return ahead > toSunday ? `Next ${name}` : name;
}
const shortDate = (date) => parseDate(date).toLocaleDateString('en-ZA', { day: 'numeric', month: 'short' });
const hhmm = (iso) => iso.slice(11, 16);
const fmtH = (h) => `${pad(Math.floor(h))}:${pad(Math.round((h % 1) * 60))}`;
const COMPASS = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
const compass = (deg) => COMPASS[Math.round(deg / 45) % 8];
function ago(ts) {
  const m = Math.round((Date.now() - ts) / 6e4);
  if (m < 1) return 'just now';
  if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60);
  return h < 48 ? `${h} h ago` : `${Math.round(h / 24)} days ago`;
}
function scoreTone(s) {
  if (s == null) return 'ash';
  if (s >= 8.5) return 'blaze';
  if (s >= 7) return 'flame';
  if (s >= 5.5) return 'amber';
  if (s >= 4) return 'smoulder';
  return 'ash';
}
const ring = (s, size = '') => `<div class="ring ${size} tone-${scoreTone(s)}" style="--p:${(s ?? 0) * 10}"><span>${s == null ? '–' : s.toFixed(1)}</span></div>`;

const I = {
  wind: '<svg viewBox="0 0 24 24"><path d="M3 8h11a3 3 0 1 0-3-3M3 12h16a3 3 0 1 1-3 3M3 16h8"/></svg>',
  cloud: '<svg viewBox="0 0 24 24"><path d="M7 18h10a4 4 0 0 0 .5-8A6 6 0 0 0 6 11a3.5 3.5 0 0 0 1 7Z"/></svg>',
  drop: '<svg viewBox="0 0 24 24"><path d="M12 3s6 6.5 6 11a6 6 0 0 1-12 0c0-4.5 6-11 6-11Z"/></svg>',
  temp: '<svg viewBox="0 0 24 24"><path d="M14 14.8V5a2 2 0 1 0-4 0v9.8a4 4 0 1 0 4 0Z"/></svg>',
  sunset: '<svg viewBox="0 0 24 24"><path d="M17 18a5 5 0 0 0-10 0M12 9V3M4.2 10.2l1.4 1.4M18.4 11.6l1.4-1.4M2 18h2M20 18h2M8 6l4-3 4 3M2 22h20"/></svg>',
  clock: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>',
};

/* ---------- data ---------- */
function activeLoc() {
  const locs = store.locations();
  return locs.find((l) => l.id === store.activeId()) || locs[0];
}

// Hand today's score to the opening screen (once), plus a better day this week if today is poor.
function revealIntro() {
  if (!intro || !state.days?.length) return;
  const todayISO = new Date().toLocaleDateString('en-CA');
  const today = state.days.find((d) => d.date === todayISO) || state.days[0];
  const best = state.days.filter((d) => d.date > today.date).sort((a, b) => b.score - a.score)[0];
  const better = today.score < 7 && best && best.score >= 7 && best.score - today.score >= 1
    ? { name: dayName(best.date, true), score: best.score } : null;
  intro.reveal(today, { better });
  intro = null;
}

async function load(force = false) {
  const loc = activeLoc();
  state.loc = loc;
  $('#locName').textContent = loc.name;
  const cached = store.forecast(loc.id);
  if (cached) { state.days = analyse(cached.data); state.fetchedAt = cached.at; }
  else state.days = null;
  render();
  revealIntro();
  const fresh = cached && Date.now() - cached.at < 20 * 6e4;
  if (fresh && !force) { setStatus(); return; }
  setStatus('Fetching the latest forecast…');
  try {
    const data = await fetchForecast(loc);
    store.setForecast(loc.id, data);
    state.days = analyse(data); state.fetchedAt = Date.now(); state.offline = false; state.error = null;
  } catch (e) {
    state.offline = !navigator.onLine || !!cached;
    state.error = cached ? null : 'Could not load the forecast. Check your connection and try again.';
  }
  setStatus(); render(); maybeLocalNotify(); morningSync();
  if (intro) { revealIntro(); intro?.close(); intro = null; }
}

function setStatus(msg) {
  const el = $('#status');
  if (msg) { el.textContent = msg; el.className = 'status'; return; }
  if (!state.fetchedAt) { el.textContent = ''; return; }
  el.className = 'status' + (state.offline ? ' off' : '');
  el.innerHTML = state.offline
    ? `Offline · showing forecast from ${ago(state.fetchedAt)}`
    : `Updated ${ago(state.fetchedAt)} · <button class="link" id="refresh">Refresh</button>`;
  const r = $('#refresh'); if (r) r.onclick = () => load(true);
}

/* ---------- views ---------- */
function stat(icon, label, value, warn = false) {
  return `<div class="stat${warn ? ' warn' : ''}${label === 'Sky' ? ' sky' : ''}">${icon}<span class="k">${label}</span><span class="v">${value}</span></div>`;
}

function renderWeek() {
  if (state.error) return `<div class="empty">${esc(state.error)}</div>`;
  if (!state.days) return skeleton();
  const days = state.days.filter((d) => d.score != null);
  const best = days.find((d) => d.top === 1);
  const runner = days.find((d) => d.top === 2);
  const hero = best ? `
    <a class="hero tone-${scoreTone(best.score)}" href="#/day/${best.date}">
      <div class="hero-text">
        <p class="eyebrow">Best in 7 days · ${shortDate(best.date)}</p>
        <h1>${dayName(best.date, true)}</h1>
        <p class="hero-window">${I.clock} ${fmtWindow(best.window)}</p>
        <p class="hero-verdict">${best.verdict}${runner ? ` · runner-up <b>${dayName(runner.date, true)}</b>` : ''}</p>
      </div>
      ${ring(best.score, 'xl')}
      ${optionsHTML(best, 'How to braai')}
    </a>` : '';
  const cards = days.map((d) => `
    <a class="day-card${d.top ? ' top' : ''}" href="#/day/${d.date}" style="--i:${days.indexOf(d)}">
      ${d.top ? `<span class="tag">${d.top === 1 ? '🔥 Top pick' : 'Also good'}</span>` : ''}
      <div class="dc-head">
        <div><h3>${dayName(d.date)}</h3><p class="muted">${shortDate(d.date)} · ${d.verdict}</p></div>
        ${ring(d.score)}
      </div>
      <div class="dc-window">${I.clock}<span>Best ${fmtWindow(d.window)}</span></div>
      <div class="stats">
        ${stat(I.wind, 'Gusts', `${d.maxGust}<small> km/h</small>`, d.maxGust > 30)}
        ${stat(I.cloud, 'Sky', d.sky)}
        ${stat(I.drop, 'Rain', `${d.rain}<small>%</small>`, d.rain > 40)}
        ${stat(I.temp, 'Temp', `${d.temp}<small>°</small>`)}
        ${stat(I.sunset, 'Sunset', hhmm(d.sunset))}
      </div>
      ${planBHTML(d)}
    </a>`).join('');
  return `${installCardHTML('week')}${hero}<section class="week" aria-label="7 day braai forecast">${cards}</section>
    <p class="foot muted">Scores use the best 3 hours between 11:00 and an hour after sunset. Wind 40% · Sky 30% · Rain & temp 30%.</p>`;
}

// Plan B line for days under 7 (gas grill, indoor braai or lid-on charcoal, to suit the weather).
function planBHTML(day, big = false) {
  const tip = planB(day);
  return tip ? `<p class="planb${big ? ' big' : ''}"><b>Plan B</b> ${esc(tip)}</p>` : '';
}

function skeleton() {
  return `<div class="hero skel"></div>${'<div class="day-card skel"></div>'.repeat(4)}`;
}

function sunBrightness(day, h) {
  const t = h.hour + 0.5, sr = day.sunriseH, ss = day.sunsetH;
  if (t <= sr || t >= ss) return 0;
  const elev = Math.sin(Math.PI * (t - sr) / (ss - sr));
  return Math.pow(elev, 0.7) * (1 - 0.75 * h.cloud / 100);
}
function skyColor(day, h) {
  const t = h.hour + 0.5, c = h.cloud / 100;
  const night = t < day.sunriseH || t > day.sunsetH + 0.3;
  const mix = (a, b) => a.map((v, i) => Math.round(v + (b[i] - v) * c));
  const [r, g, b] = night ? mix([22, 30, 62], [44, 44, 52]) : mix([56, 152, 255], [150, 150, 160]);
  return `rgb(${r},${g},${b})`;
}

function windChart(day, hrs) {
  const W = hrs.length * 56, Hh = 120, max = Math.max(45, ...hrs.map((h) => h.gust)) + 5;
  const x = (i) => i * 56 + 28, y = (v) => Hh - (v / max) * (Hh - 10);
  const line = (k) => hrs.map((h, i) => `${x(i)},${y(h[k]).toFixed(1)}`).join(' ');
  const wi = hrs.findIndex((h) => h.hour === day.window.start);
  const band = wi >= 0 ? `<rect x="${wi * 56}" y="0" width="${3 * 56}" height="${Hh}" class="band"/>` : '';
  const gustArea = `M${x(0)},${Hh} L${line('gust').replace(/ /g, ' L')} L${x(hrs.length - 1)},${Hh} Z`;
  return `<svg class="wind-chart" viewBox="0 0 ${W} ${Hh}" style="width:${W}px;height:${Hh}px" preserveAspectRatio="none" role="img" aria-label="Wind speed and gusts by hour">
    ${band}
    <line x1="0" x2="${W}" y1="${y(15)}" y2="${y(15)}" class="thr ok"/><text x="4" y="${y(15) - 4}" class="thr-l">15</text>
    <line x1="0" x2="${W}" y1="${y(30)}" y2="${y(30)}" class="thr bad"/><text x="4" y="${y(30) - 4}" class="thr-l">30</text>
    <path d="${gustArea}" class="gust-area"/>
    <polyline points="${line('gust')}" class="gust"/>
    <polyline points="${line('speed')}" class="speed"/>
  </svg>`;
}

function renderDay(date) {
  if (!state.days) return skeleton();
  const day = state.days.find((d) => d.date === date) || state.days.find((d) => d.top === 1) || state.days[0];
  if (!day || day.score == null) return '<div class="empty">No data for that day.</div>';
  const from = Math.max(6, Math.floor(day.sunriseH)), to = Math.min(23, Math.ceil(day.sunsetH) + 2);
  const hrs = day.hours.filter((h) => h.hour >= from && h.hour <= to);
  const ghStart = day.sunsetH - 1, ghEnd = day.sunsetH;
  const idx = state.days.indexOf(day);
  const prev = state.days[idx - 1], next = state.days[idx + 1];
  const cols = hrs.map((h) => {
    const b = sunBrightness(day, h);
    const golden = h.hour < ghEnd && h.hour + 1 > ghStart;
    const inWin = h.hour >= day.window.start && h.hour < day.window.end;
    const s = h.score.total;
    return `<div class="hr${golden ? ' golden' : ''}${inWin ? ' win' : ''}">
      <span class="t">${pad(h.hour)}:00</span>
      <span class="sun" style="--b:${b.toFixed(2)}" title="Sun ${Math.round(b * 100)}%"></span>
      <span class="skytile" style="background:${skyColor(day, h)}"><i style="opacity:${(h.cloud / 100).toFixed(2)}"></i></span>
      <span class="cl">${Math.round(h.cloud)}%</span>
      <span class="arrow" style="--r:${(h.dir + 180) % 360}deg" title="From ${compass(h.dir)}"><svg viewBox="0 0 24 24"><path d="M12 3v18M6 9l6-6 6 6"/></svg></span>
      <span class="ws">${Math.round(h.speed)}</span>
      <span class="wg${h.gust > 30 ? ' warn' : ''}">${Math.round(h.gust)}</span>
      <span class="rn${h.rain > 40 ? ' warn' : ''}">${Math.round(h.rain)}%</span>
      <span class="tp">${Math.round(h.temp)}°</span>
      <span class="hs tone-${scoreTone(s)}" style="--h:${clamp(s * 10, 4, 100)}%"><b>${s.toFixed(0)}</b></span>
    </div>`;
  }).join('');
  return `
    <div class="day-nav">
      ${prev ? `<a class="pill" href="#/day/${prev.date}">‹ ${dayName(prev.date)}</a>` : '<span></span>'}
      ${next ? `<a class="pill" href="#/day/${next.date}">${dayName(next.date)} ›</a>` : '<span></span>'}
    </div>
    <section class="hero tone-${scoreTone(day.score)} static">
      <div class="hero-text">
        <p class="eyebrow">${shortDate(day.date)}</p>
        <h1>${dayName(day.date, true)}</h1>
        <p class="hero-window">${I.clock} Best ${fmtWindow(day.window)}</p>
        <p class="hero-verdict">${day.verdict}</p>
      </div>
      ${ring(day.score, 'xl')}
      ${optionsHTML(day, 'How to braai')}
    </section>
    <div class="stats big">
      ${stat(I.wind, 'Wind / gusts', `${day.avgWind}<small>/</small>${day.maxGust}<small> km/h</small>`, day.maxGust > 30)}
      ${stat(I.cloud, 'Sky', day.sky)}
      ${stat(I.drop, 'Rain', `${day.rain}%`, day.rain > 40)}
      ${stat(I.temp, 'Temp', `${day.temp}°`)}
      ${stat(I.sunset, 'Sunset', hhmm(day.sunset))}
      ${stat('<svg viewBox="0 0 24 24"><circle cx="12" cy="14" r="4"/><path d="M3 20h18"/></svg>', 'Golden hour', `${fmtH(ghStart)}–${hhmm(day.sunset)}`)}
    </div>
    ${planBHTML(day, true)}
    <h2 class="section-title">Hour by hour</h2>
    <div class="legend"><span><i class="lg speed"></i>Wind</span><span><i class="lg gust"></i>Gusts</span><span><i class="lg win"></i>Best window</span><span><i class="lg gold"></i>Golden hour</span></div>
    <div class="strip-wrap">
      <div class="strip" style="--n:${hrs.length}">
        ${windChart(day, hrs)}
        <div class="cols">${cols}</div>
      </div>
      <div class="row-labels" aria-hidden="true"><span></span><span>Sun</span><span>Sky</span><span>Cloud</span><span>Dir</span><span>Wind</span><span>Gust</span><span>Rain</span><span>Temp</span><span>Score</span></div>
    </div>
    <p class="foot muted">Wind and gusts in km/h. Arrows point where the wind blows to. Sun brightness combines sun height and cloud.</p>`;
}

/* ---------- alerts / settings ---------- */

// The push-code card is only for the app's owner (whoever runs the GitHub job).
// Open #/alerts/owner once on a device to show it there; #/alerts/guest hides it again.
function isOwner(arg) {
  if (arg === 'owner') localStorage.setItem('braai:owner', '1');
  if (arg === 'guest') localStorage.removeItem('braai:owner');
  return localStorage.getItem('braai:owner') === '1';
}

async function renderAlerts(arg) {
  const s = store.settings();
  const owner = isOwner(arg);
  const app = isApp();
  const perm = await permission();
  const pushOK = pushSupported();
  let sub = null;
  if (!app && pushOK && perm === 'granted') {
    try { sub = await (await navigator.serviceWorker.ready).pushManager.getSubscription(); } catch {}
  }
  const permLabel = { granted: 'On', denied: app ? 'Blocked in phone settings' : 'Blocked in browser settings', default: 'Off', unsupported: 'Not supported here' }[perm];
  return `
    <h1 class="page-title">Settings</h1>
    ${online() ? accountCardHTML() : ''}
    ${online() ? '<div id="braaiCal"></div>' : ''}
    <h2 class="section-title">Alerts</h2>
    ${installCardHTML('alerts')}
    <section class="card">
      <div class="row"><div><h3>Notifications</h3><p class="muted">Status: <b>${permLabel}</b>${owner && sub ? ' · push subscribed' : ''}</p></div>
        ${perm !== 'granted' && perm !== 'unsupported' && perm !== 'denied' ? '<button class="btn btn-fire" id="enableN">Turn on</button>' : ''}
        ${perm === 'granted' && !app ? '<button class="btn" id="testN">Test</button>' : ''}
      </div>
      ${perm === 'granted' && pushOK && online() ? `<label class="toggle"><input type="checkbox" id="pushDaily" data-push ${s.pushDaily !== false ? 'checked' : ''}><span>Morning braai alert at 08:00, even when Braaicast is closed (for ${esc(state.loc?.name || 'your place')})</span></label>
      <label class="toggle"><input type="checkbox" id="pushBraai" data-push ${s.pushBraai !== false ? 'checked' : ''}><span>Braai reminders 📅 at 18:00 the day before a braai you've planned, and at 07:00 on the day with your shopping list</span></label>
      <label class="toggle"><input type="checkbox" id="pushFun" data-push ${s.pushFun !== false ? 'checked' : ''}><span>Fun braai messages: 3 a day at random times between 10:00 and 18:00 🔥</span></label>` : ''}
      ${app ? '' : `<label class="toggle"><input type="checkbox" id="localDaily" ${s.localDaily ? 'checked' : ''}><span>Show today's score when I open the app (once a day)</span></label>`}
      <label class="range">Great-day reminder threshold <b id="thrV">${s.threshold.toFixed(1)}</b>
        <input type="range" id="thr" min="6" max="9.5" step="0.5" value="${s.threshold}"></label>
    </section>
    ${owner && !app ? `<section class="card">
      <h3>Daily push, even when the app is closed</h3>
      <p class="muted">A free GitHub Actions job checks the forecast every morning and pushes today's score, plus a heads-up 1–2 days before a great braai day. Copy this phone's push code into the <code>PUSH_SUBSCRIPTIONS</code> secret on GitHub (see README).</p>
      ${sub ? `<textarea readonly id="subJson" rows="4">${esc(JSON.stringify(sub))}</textarea>
        <div class="row"><button class="btn btn-fire" id="copySub">Copy push code</button><button class="btn" id="unsub">Unsubscribe</button></div>`
        : `<p class="muted">${perm === 'granted' ? (pushOK ? '<button class="btn btn-fire" id="subBtn">Create push code</button>' : 'Push is not available in this browser.') : 'Turn on notifications first.'}</p>`}
    </section>` : ''}
    <section class="card">
      <h3>Look</h3>
      <div class="seg" role="radiogroup" aria-label="Theme">
        ${['auto', 'dark', 'light'].map((t) => `<button role="radio" aria-checked="${s.theme === t}" data-theme-set="${t}">${t[0].toUpperCase() + t.slice(1)}</button>`).join('')}
      </div>
    </section>
    <section class="card">
      <h3>How the score works</h3>
      <ul class="explain">
        <li><b>Wind 40%</b> – gusts count more than average speed. Under 15 km/h is great, 15–25 ok, gusts over 30 poor.</li>
        <li><b>Sun & sky 30%</b> – less cloud, higher score.</li>
        <li><b>Rain & temp 30%</b> – rain chance over 40% nearly kills it. 20–28°C is ideal.</li>
        <li>Each day uses its best 3-hour window between 11:00 and an hour after sunset.</li>
      </ul>
    </section>
    <p class="foot muted">Forecast by <a href="https://open-meteo.com/">Open-Meteo</a> · <a href="#/privacy">Privacy note</a></p>`;
}

function bindAlerts() {
  const s = store.settings();
  const save = (patch) => store.setSettings({ ...store.settings(), ...patch });
  $('#enableN')?.addEventListener('click', async () => {
    const p = await askPermission();
    if (p === 'granted') { save({ pushDaily: true, pushFun: true, pushBraai: true }); await subscribePush().catch(() => {}); await syncPush(state.loc, store.settings()).catch(() => {}); maybeLocalNotify(true); }
    route();
  });
  $('#testN')?.addEventListener('click', () => maybeLocalNotify(true));
  $('#subBtn')?.addEventListener('click', async () => {
    try { await subscribePush(); } catch (e) { alert(`Could not subscribe: ${e.message}`); }
    route();
  });
  $('#copySub')?.addEventListener('click', async (e) => {
    const t = $('#subJson'); t.select();
    try { await navigator.clipboard.writeText(t.value); } catch { document.execCommand('copy'); }
    e.target.textContent = 'Copied ✓';
  });
  $('#unsub')?.addEventListener('click', async () => {
    await removeThisPhone();
    const sub = await (await navigator.serviceWorker.ready).pushManager.getSubscription();
    await sub?.unsubscribe(); route();
  });
  if ($('#localDaily')) $('#localDaily').onchange = (e) => save({ localDaily: e.target.checked });
  $('#thr').oninput = (e) => { $('#thrV').textContent = (+e.target.value).toFixed(1); save({ threshold: +e.target.value }); };
  $('#thr').onchange = () => morningSync();
  // Morning alert and fun messages: the phone stays saved while either is on.
  document.querySelectorAll('[data-push]').forEach((box) => box.addEventListener('change', async (e) => {
    const key = e.target.id, on = e.target.checked; e.target.disabled = true;
    save({ [key]: on });
    const s2 = store.settings();
    try { if (s2.pushDaily !== false || s2.pushFun !== false || s2.pushBraai !== false) await syncPush(state.loc, s2); else await removeThisPhone(); }
    catch { save({ [key]: !on }); e.target.checked = !on; alert('Could not change your alerts. Check your connection and try again.'); }
    e.target.disabled = false;
  }));
  document.querySelectorAll('[data-theme-set]').forEach((b) => b.onclick = () => { save({ theme: b.dataset.themeSet }); applyTheme(); route(); });
  void s;
  bindAccount((why) => signedOut(why));
}

// Back to the sign-up screen (after signing out or deleting the account).
function signedOut(why) {
  location.hash = '#/week';
  showGate({ onDone: () => route() });
  if (why === 'deleted') { const s = $('#status'); s.textContent = 'Your account was deleted.'; s.className = 'status'; }
}

// Keep this phone's morning alert in step with the place and setting it's for.
function morningSync() {
  const s = store.settings();
  if ((s.pushDaily !== false || s.pushFun !== false || s.pushBraai !== false) && state.loc) syncPush(state.loc, s).catch(() => {});
}

// Local notification with today's score: shown when the app opens, at most once a day.
async function maybeLocalNotify(force = false) {
  if (!('Notification' in window) || Notification.permission !== 'granted' || !state.days) return;
  const s = store.settings(), t = todayStr();
  if (!force && (!s.localDaily || store.lastLocalNotify() === t)) return;
  const today = state.days.find((d) => d.date === t) || state.days[0];
  if (!today || today.score == null) return;
  const great = state.days.filter((d) => d.date > t && d.score >= s.threshold).slice(0, 1)[0];
  const body = `${today.verdict}. Best ${fmtWindow(today.window)}, gusts to ${today.maxGust} km/h, ${today.sky.toLowerCase()}.` +
    (great ? ` 🔥 ${dayName(great.date, true)} looks great (${great.score.toFixed(1)}).` : '');
  const reg = await navigator.serviceWorker?.ready;
  const title = `Braai score today: ${today.score.toFixed(1)}/10 · ${state.loc.name}`;
  if (reg) reg.showNotification(title, { body, icon: 'icons/icon-192.png', badge: 'icons/badge.png', tag: 'braai-today', data: { url: './#/week' } });
  else new Notification(title, { body });
  store.setLastLocalNotify(t);
}

/* ---------- location sheet ---------- */
const sheet = $('#locSheet');
function renderSaved() {
  const locs = store.locations(), active = store.activeId();
  $('#saved').innerHTML = locs.map((l) => `
    <li class="${l.id === active ? 'active' : ''}">
      <button class="pick" data-id="${esc(l.id)}"><b>${esc(l.name)}</b><span>${esc(l.region || '')}</span></button>
      ${locs.length > 1 ? `<button class="icon-btn rm" data-rm="${esc(l.id)}" aria-label="Remove ${esc(l.name)}">✕</button>` : ''}
    </li>`).join('');
}
function choose(loc) {
  const locs = store.locations();
  if (!locs.some((l) => l.id === loc.id)) store.setLocations([...locs, loc]);
  store.setActive(loc.id);
  sheet.close();
  $('#searchIn').value = ''; $('#results').innerHTML = '';
  if (!/^#\/(week|day)/.test(location.hash)) location.hash = '#/week';
  load();
}
$('#locBtn').onclick = () => { renderSaved(); sheet.showModal(); };
sheet.addEventListener('click', (e) => {
  if (e.target === sheet || e.target.closest('[data-close]')) return sheet.close();
  const pick = e.target.closest('[data-id]');
  if (pick) return choose(store.locations().find((l) => l.id === pick.dataset.id));
  const rm = e.target.closest('[data-rm]');
  if (rm) {
    const locs = store.locations().filter((l) => l.id !== rm.dataset.rm);
    store.setLocations(locs);
    if (store.activeId() === rm.dataset.rm) { store.setActive(locs[0].id); load(); }
    renderSaved();
  }
  const res = e.target.closest('[data-result]');
  if (res) choose(JSON.parse(res.dataset.result));
});
let searchT;
$('#searchIn').addEventListener('input', (e) => {
  clearTimeout(searchT);
  const q = e.target.value.trim();
  if (q.length < 2) { $('#results').innerHTML = ''; return; }
  searchT = setTimeout(async () => {
    try {
      const r = await searchPlaces(q);
      $('#results').innerHTML = r.length ? r.map((p) => `<li><button data-result='${esc(JSON.stringify(p))}'><b>${esc(p.name)}</b><span>${esc(p.region)}</span></button></li>`).join('')
        : '<li class="muted pad">No places found</li>';
    } catch { $('#results').innerHTML = '<li class="muted pad">Search needs a connection</li>'; }
  }, 300);
});
$('#gpsBtn').onclick = () => {
  const btn = $('#gpsBtn');
  if (!navigator.geolocation) return alert('Location is not available on this device.');
  btn.disabled = true; btn.lastChild.textContent = 'Finding you…';
  navigator.geolocation.getCurrentPosition(async (p) => {
    const { latitude: lat, longitude: lon } = p.coords;
    const n = await reverseName(lat, lon);
    btn.disabled = false; btn.lastChild.textContent = 'Use my location';
    choose({ id: `gps-${lat.toFixed(2)},${lon.toFixed(2)}`, name: n.name, region: n.region || 'Current location', lat, lon });
  }, (err) => {
    btn.disabled = false; btn.lastChild.textContent = 'Use my location';
    alert(err.code === 1 ? 'Location permission was denied. You can search for your suburb instead.' : 'Could not get your location.');
  }, { enableHighAccuracy: false, timeout: 15000, maximumAge: 6e5 });
};

/* ---------- routing ---------- */
// Short forecast line for a day in the 7-day forecast, for the braai calendar's planner.
function braaiForecast(day) {
  const d = state.days?.find((x) => x.date === day);
  return d && d.score != null ? `Braai score ${d.score.toFixed(1)}${d.window ? ` · best ${fmtWindow(d.window)}` : ''}${state.loc?.name ? ` in ${state.loc.name}` : ''}` : '';
}
async function route() {
  const [, tab = 'week', arg, arg2] = (location.hash || '#/week').split('/');
  cleanupPlay();
  document.querySelectorAll('.tabs a').forEach((a) => a.classList.toggle('on', a.dataset.tab === tab));
  if (tab === 'day') view.innerHTML = renderDay(arg || todayStr());
  else if (tab === 'shop') { renderShop(view); pullShopping().then((changed) => { if (changed && (location.hash.split('/')[1] === 'shop')) renderShop(view); }); }
  else if (tab === 'play') renderPlay(view, [arg, arg2]);
  else if (tab === 'tips') renderTips(view, [arg, arg2]);
  else if (tab === 'alerts') { view.innerHTML = await renderAlerts(arg); bindAlerts(); bindInstall(); mountBraaiCalendar($('#braaiCal', view), braaiForecast); }
  else if (tab === 'players') renderPlayers(view);
  else if (tab === 'insights') renderInsights(view);
  else if (tab === 'privacy') view.innerHTML = `<section class="card prose">${privacyHTML()}</section><a class="btn ghost wide" href="#/alerts">Back to Settings</a>`;
  else { view.innerHTML = renderWeek(); bindInstall(); if (state.days) mountBraaiAsk(view); }
  if (tab === 'day') { const w = $('.hr.win', view); w?.scrollIntoView({ inline: 'center', block: 'nearest' }); window.scrollTo(0, 0); }
}
// Forecast updates only redraw the forecast screens (never interrupt a quiz or the shopping list).
function render() {
  const tab = (location.hash || '#/week').split('/')[1] || 'week';
  if (tab === 'week' || tab === 'day') route();
}
// When the browser offers (or withdraws) its install button, redraw the pages that show it.
onInstallChange(() => { const t = (location.hash || '#/week').split('/')[1] || 'week'; if (t === 'week' || t === 'alerts') route(); });
window.addEventListener('hashchange', () => { route(); window.scrollTo({ top: 0 }); });

function applyTheme() {
  const t = store.settings().theme;
  if (t === 'auto') delete document.documentElement.dataset.theme;
  else document.documentElement.dataset.theme = t;
  matchStatusBar(t === 'dark' || (t === 'auto' && matchMedia('(prefers-color-scheme: dark)').matches));
}

window.addEventListener('online', () => load(true));
window.addEventListener('offline', () => { state.offline = true; setStatus(); });
document.addEventListener('visibilitychange', () => { if (!document.hidden) { load(); pullShopping(); } });

if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
listenForAlertTaps();
listenForLinks(() => { opening?.close(); intro = null; }); // straight to the page, past the opening screen
startShopSync();
applyTheme();
// Everyone signs up first. A phone that's signed in opens straight away (works offline too)
// and is checked in the background; anyone else sees the sign-up screen over the app.
const emailLink = online() && handleEmailLink();
const mustSignUp = !emailLink && online() && !signedInHint();
// Opening screen with today's rating: only when the app opens (or is refreshed) on the Week page.
let intro = !emailLink && !mustSignUp && /^(#\/?(week\b.*)?)?$/.test(location.hash) ? startIntro() : null;
const opening = intro; // intro is let go once the rating shows; a tapped link still needs to close it
if (mustSignUp) showGate({ onDone: () => route() });
else if (online() && !emailLink) {
  checkAccount().then((r) => {
    if (r && !r.ok) { intro?.close(); intro = null; showGate({ step: r.step, onDone: () => route() }); }
  });
}
route();
load();
if (!mustSignUp) pullShopping();
