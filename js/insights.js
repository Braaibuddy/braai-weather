// Owner-only page (#/insights): braai totals across everyone, with no names or emails.
// The numbers come from the GitHub insights job (scripts/insights.mjs), saved each morning.
import * as be from './backend.js';
import { OWNER_UID } from './config.js';
import { OPT_ICON } from './intro.js';

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const LABEL = {
  times: { morning: '🌅 Morning', lunch: '☀️ Lunch', afternoon: '🌤️ Afternoon', evening: '🌇 Evening', night: '🌙 Night' },
  group: { '1-2': '1–2 people', '3-5': '3–5 people', '6-10': '6–10 people', '10+': '10+ people' },
  fire: Object.fromEntries([['wood', 'Wood'], ['charcoal', 'Charcoal'], ['briquettes', 'Briquettes'], ['gas', 'Gas']].map(([k, t]) => [k, { html: `${OPT_ICON[k]}${t}` }])),
  weather: { perfect: '😎 Perfect', windy: '🌬️ Windy', rainy: '🌧️ Rainy', hot: '🥵 Too hot', cold: '🥶 Too cold' },
  forecast: { spot: '🎯 Spot on', close: '👌 Close', off: '🙈 Way off' },
};
const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

// Bars for a { key: count } object, as a share of the total.
function bars(obj, labels = {}, order = null, raw = false) {
  const rows = order ? order.map((k) => [k, obj?.[k] || 0]) : Object.entries(obj || {});
  const total = rows.reduce((t, [, n]) => t + n, 0);
  if (!total) return '<p class="muted">Nothing yet.</p>';
  const max = Math.max(...rows.map(([, n]) => n));
  return `<ul class="ins-bars">${rows.map(([k, n]) => `<li><span class="ins-k">${labels[k]?.html ?? esc(labels[k] || k)}</span><span class="ins-bar"><i style="width:${(n / max) * 100}%"></i></span><b>${raw ? n : `${Math.round((n / total) * 100)}%`}</b></li>`).join('')}</ul>`;
}
// Top-list for [{ name, people, times }].
function tops(list, of, unit = 'people') {
  if (!list?.length) return '<p class="muted">Nothing yet (a food or item shows once 3 or more people have it).</p>';
  const max = Math.max(...list.map((x) => x.people));
  return `<ol class="ins-top">${list.map((x) => `<li><span class="ins-k">${esc(x.name)}</span><span class="ins-bar"><i style="width:${(x.people / max) * 100}%"></i></span><b>${x.people}${of ? `<small>/${of}</small>` : ''}</b></li>`).join('')}</ol>
    <p class="muted ins-note">Number of ${unit} (each person counts once).</p>`;
}
const when = (ms) => new Date(ms).toLocaleString('en-ZA', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

function html({ latest: d, history }) {
  if (!d) return `<h1 class="page-title">Braai insights</h1>
    <p class="empty">No totals yet. The insights job runs every morning at 05:30, or start it now on GitHub (Actions → Braai insights → Run workflow).</p>
    <a class="btn ghost wide" href="#/alerts">Back</a>`;
  const p = d.people || {};
  const hist = Object.entries(history || {}).sort(([a], [b]) => (a < b ? -1 : 1)).slice(-14);
  const k = (n, l) => `<div><b>${n ?? '–'}</b><span>${l}</span></div>`;
  return `<h1 class="page-title">Braai insights</h1>
    <p class="muted">Totals across everyone, with no names or emails. Only you can see this page. Updated ${esc(when(d.at))}.</p>
    <section class="card ins-kpis">${k(p.all, 'people')}${k(p.planners, 'plan braais')}${k(p.braaiers, 'log braais')}${k(p.lists, 'use the shopping list')}${k(d.braais, 'braais logged')}${k(d.plans, 'braais planned')}${k(d.stars != null ? `${d.stars}★` : null, 'average rating')}</section>
    ${hist.length > 1 ? `<section class="card"><h3>Last ${hist.length} days</h3>${bars(Object.fromEntries(hist.map(([day, h]) => [day.slice(5), (h.braais || 0) + (h.plans || 0)])), {}, null, true)}<p class="muted ins-note">Braais logged and planned, all time, as of each day.</p></section>` : ''}
    <section class="card"><h3>🔥 On the fire</h3>${tops(d.food?.meat, p.all)}</section>
    <section class="card"><h3>🥗 Sides</h3>${tops(d.food?.sides, p.all)}</section>
    <section class="card"><h3>🧀 Starters</h3>${tops(d.food?.starters, p.all)}</section>
    <section class="card"><h3>🛒 Most bought</h3>${tops(d.buys, p.all)}</section>
    <section class="card"><h3>📅 Braai days</h3>${bars(d.days, {}, DAYS)}</section>
    <section class="card"><h3>🕐 Time of day</h3>${bars(d.times, LABEL.times)}</section>
    <section class="card"><h3>👥 Group size</h3>${bars(d.group, LABEL.group)}</section>
    <section class="card"><h3>🔥 Fire</h3>${bars(d.fire, LABEL.fire)}</section>
    <section class="card"><h3>📍 Areas</h3>${bars(d.areas)}<p class="muted ins-note">Where people get their forecast. Places with fewer than ${d.min || 3} people are under "Other".</p></section>
    <section class="card"><h3>🌤️ Weather on the day</h3>${bars(d.weather, LABEL.weather)}</section>
    <section class="card"><h3>🎯 Was our forecast right?</h3>${bars(d.forecast, LABEL.forecast)}</section>
    <a class="btn ghost wide" href="#/alerts">Back</a>`;
}

export async function renderInsights(view) {
  view.innerHTML = '<p class="empty">Loading insights…</p>';
  try {
    if (be.me() !== OWNER_UID) await be.connect();
    if (be.me() !== OWNER_UID) throw new Error('not-owner');
    view.innerHTML = html(await be.insights());
  } catch {
    view.innerHTML = '<p class="empty">This page is only for the app\'s owner.</p><a class="btn ghost wide" href="#/alerts">Back</a>';
  }
}
