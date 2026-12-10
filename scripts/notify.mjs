// Daily braai push, run by GitHub Actions (.github/workflows/notify.yml).
// Sends today's score, plus a heads-up 1-2 days before a great braai day, to every phone that turned
// on the morning alert in the app (saved in Firebase under push/{uid}/{phone}), each for its own place.
// Env: VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, VAPID_SUBJECT, FIREBASE_SERVICE_ACCOUNT (service account JSON),
//      APP_URL, and optionally PUSH_SUBSCRIPTIONS (extra push codes, JSON object or array) with
//      BRAAI_LAT, BRAAI_LON, BRAAI_PLACE, GREAT_THRESHOLD for those, and NTFY_TOPIC.
import webpush from 'web-push';
import { analyse, fmtWindow } from '../js/score.js';
import { forecastUrl } from '../js/api.js';
import { FIREBASE_CONFIG } from '../js/firebase-config.js';

const env = process.env;
const appUrl = (env.APP_URL || 'https://www.braaicast.co.za/').replace(/#.*$/, '');
const fallback = {
  lat: +(env.BRAAI_LAT || -33.938), lon: +(env.BRAAI_LON || 18.472),
  place: env.BRAAI_PLACE || 'Observatory', threshold: +(env.GREAT_THRESHOLD || 8),
};
const DOW = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const dayName = (d) => DOW[new Date(`${d.date}T12:00:00`).getDay()];

// One forecast per place, however many phones want it.
const forecasts = new Map();
function forecastFor(lat, lon) {
  const k = `${lat.toFixed(2)},${lon.toFixed(2)}`;
  if (!forecasts.has(k)) {
    forecasts.set(k, fetch(forecastUrl(lat, lon)).then(async (r) => {
      if (!r.ok) throw new Error(`Forecast failed for ${k}: ${r.status}`);
      return analyse(await r.json());
    }));
  }
  return forecasts.get(k);
}

function messagesFor(days, place, threshold) {
  const [today, ...rest] = days;
  const out = [];
  if (today?.score != null) {
    out.push({
      title: `🔥 Braai score today: ${today.score.toFixed(1)}/10`,
      body: `${place}: ${today.verdict}. Best ${fmtWindow(today.window)}, gusts to ${today.maxGust} km/h, ${today.sky.toLowerCase()}, ${today.rain}% rain.`,
      tag: 'braai-today', url: `${appUrl}#/day/${today.date}`,
    });
  }
  for (const d of rest.slice(0, 2)) {
    if (d.score != null && d.score >= threshold) {
      const when = d === rest[0] ? 'Tomorrow' : dayName(d);
      out.push({
        title: `📅 ${when} looks like a great braai day (${d.score.toFixed(1)})`,
        body: `${place}: best ${fmtWindow(d.window)}, gusts to ${d.maxGust} km/h, ${d.temp}°. Time to buy the chops and charcoal.`,
        tag: `braai-ahead-${d.date}`, url: `${appUrl}#/day/${d.date}`,
      });
    }
  }
  return out;
}

/* ---------- who gets an alert ---------- */
let db = null;
const targets = [];   // { sub, lat, lon, place, threshold, path? }
if (env.FIREBASE_SERVICE_ACCOUNT) {
  const { initializeApp, cert } = await import('firebase-admin/app');
  const { getDatabase } = await import('firebase-admin/database');
  initializeApp({ credential: cert(JSON.parse(env.FIREBASE_SERVICE_ACCOUNT)), databaseURL: FIREBASE_CONFIG.databaseURL });
  db = getDatabase();
  const all = (await db.ref('push').get()).val() || {};
  for (const [uid, phones] of Object.entries(all)) {
    for (const [id, p] of Object.entries(phones || {})) {
      if (p?.sub?.endpoint) targets.push({ sub: p.sub, lat: +p.lat, lon: +p.lon, place: p.place || 'Your place', threshold: +p.threshold || 8, path: `push/${uid}/${id}` });
    }
  }
  console.log(`${targets.length} phone(s) with the morning alert on.`);
} else console.log('FIREBASE_SERVICE_ACCOUNT not set: only sending to PUSH_SUBSCRIPTIONS.');

if (env.PUSH_SUBSCRIPTIONS) {
  const parsed = JSON.parse(env.PUSH_SUBSCRIPTIONS);
  const known = new Set(targets.map((t) => t.sub.endpoint));
  for (const sub of Array.isArray(parsed) ? parsed : [parsed]) {
    if (sub?.endpoint && !known.has(sub.endpoint)) targets.push({ sub, ...fallback });
  }
}

/* ---------- send ---------- */
let sent = 0, gone = 0, failed = 0;
if (targets.length) {
  webpush.setVapidDetails(env.VAPID_SUBJECT || 'mailto:braai@example.com', env.VAPID_PUBLIC_KEY, env.VAPID_PRIVATE_KEY);
  for (const t of targets) {
    let msgs;
    try { msgs = messagesFor(await forecastFor(t.lat, t.lon), t.place, t.threshold); }
    catch (e) { console.error(e.message); failed++; continue; }
    for (const m of msgs) {
      try { await webpush.sendNotification(t.sub, JSON.stringify(m), { TTL: 6 * 3600, urgency: 'high' }); sent++; }
      catch (e) {
        if (e.statusCode === 404 || e.statusCode === 410) {
          // The phone dropped this alert (app removed, data cleared): forget it.
          gone++;
          if (t.path && db) await db.ref(t.path).remove().catch(() => {});
          else console.error('A PUSH_SUBSCRIPTIONS code has expired: create a new push code in the app.');
          break;
        }
        failed++; console.error(`push failed (${e.statusCode}): ${e.body || e.message}`);
      }
    }
  }
}
console.log(`Sent ${sent} alert(s). Removed ${gone} expired phone(s). ${failed} failed.`);

// Optional: ntfy.sh (free app for iOS/Android, no account), for the BRAAI_* place.
if (env.NTFY_TOPIC) {
  for (const m of messagesFor(await forecastFor(fallback.lat, fallback.lon), fallback.place, fallback.threshold)) {
    await fetch(`https://ntfy.sh/${encodeURIComponent(env.NTFY_TOPIC)}`, {
      method: 'POST', body: m.body, headers: { Title: m.title.replace(/[^\x20-\x7E]/g, '').trim(), Tags: 'fire', Click: m.url },
    });
  }
  console.log('ntfy sent');
}
if (!targets.length && !env.NTFY_TOPIC) console.log('Nobody to send to yet.');
if (db) await (await import('firebase-admin/app')).getApp().delete();
