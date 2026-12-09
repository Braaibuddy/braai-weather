// Daily braai push, run by GitHub Actions (.github/workflows/notify.yml).
// Sends today's score, plus a heads-up 1-2 days before a great braai day.
// Env: VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, VAPID_SUBJECT, PUSH_SUBSCRIPTIONS (JSON object or array),
//      BRAAI_LAT, BRAAI_LON, BRAAI_PLACE, GREAT_THRESHOLD, APP_URL, NTFY_TOPIC (optional)
import webpush from 'web-push';
import { analyse, fmtWindow } from '../js/score.js';
import { forecastUrl } from '../js/api.js';

const env = process.env;
const lat = +(env.BRAAI_LAT || -33.938), lon = +(env.BRAAI_LON || 18.472);
const place = env.BRAAI_PLACE || 'Observatory';
const threshold = +(env.GREAT_THRESHOLD || 8);
const appUrl = env.APP_URL || './#/week';

const res = await fetch(forecastUrl(lat, lon));
if (!res.ok) throw new Error(`Forecast failed: ${res.status}`);
const days = analyse(await res.json());
const [today, ...rest] = days;
const DOW = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const name = (d) => DOW[new Date(`${d.date}T12:00:00`).getDay()];

const messages = [];
if (today?.score != null) {
  messages.push({
    title: `🔥 Braai score today: ${today.score.toFixed(1)}/10`,
    body: `${place}: ${today.verdict}. Best ${fmtWindow(today.window)}, gusts to ${today.maxGust} km/h, ${today.sky.toLowerCase()}, ${today.rain}% rain.`,
    tag: 'braai-today', url: `${appUrl.replace(/#.*$/, '')}#/day/${today.date}`,
  });
}
// Heads-up for great days coming up in the next 1-2 days.
for (const d of rest.slice(0, 2)) {
  if (d.score != null && d.score >= threshold) {
    const when = d === rest[0] ? 'Tomorrow' : name(d);
    messages.push({
      title: `📅 ${when} looks like a great braai day (${d.score.toFixed(1)})`,
      body: `${place}: best ${fmtWindow(d.window)}, gusts to ${d.maxGust} km/h, ${d.temp}°. Time to buy the chops and charcoal.`,
      tag: `braai-ahead-${d.date}`, url: `${appUrl.replace(/#.*$/, '')}#/day/${d.date}`,
    });
  }
}
console.log(messages.map((m) => `${m.title}\n  ${m.body}`).join('\n'));

let subs = [];
if (env.PUSH_SUBSCRIPTIONS) {
  const parsed = JSON.parse(env.PUSH_SUBSCRIPTIONS);
  subs = Array.isArray(parsed) ? parsed : [parsed];
}
if (subs.length) {
  webpush.setVapidDetails(env.VAPID_SUBJECT || 'mailto:braai@example.com', env.VAPID_PUBLIC_KEY, env.VAPID_PRIVATE_KEY);
  for (const sub of subs) for (const m of messages) {
    try { await webpush.sendNotification(sub, JSON.stringify(m), { TTL: 6 * 3600, urgency: 'high' }); console.log('push ok'); }
    catch (e) { console.error(`push failed (${e.statusCode}): ${e.body || e.message}`); if (e.statusCode === 404 || e.statusCode === 410) console.error('Subscription expired: create a new push code in the app.'); }
  }
}
// Optional fallback: ntfy.sh (free app for iOS/Android, no account). Pick a hard-to-guess topic name.
if (env.NTFY_TOPIC) {
  for (const m of messages) {
    await fetch(`https://ntfy.sh/${encodeURIComponent(env.NTFY_TOPIC)}`, {
      method: 'POST', body: m.body, headers: { Title: m.title.replace(/[^\x20-\x7E]/g, '').trim(), Tags: 'fire', Click: m.url.startsWith('http') ? m.url : '' },
    });
  }
  console.log('ntfy sent');
}
if (!subs.length && !env.NTFY_TOPIC) console.log('No PUSH_SUBSCRIPTIONS or NTFY_TOPIC set: nothing sent.');
