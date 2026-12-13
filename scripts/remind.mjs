// Braai reminders, run by GitHub Actions (remind.yml):
//  - 18:00 SAST: "Braai tomorrow" for a planned braai, or a nudge when their usual braai day is coming up
//  - 07:00 SAST: "Braai today", with what's still on the shopping list
// Sent to every phone of a player who has braai reminders on (push/{uid}/{phone}.braai, on unless false).
// Env: FIREBASE_SERVICE_ACCOUNT, VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, VAPID_SUBJECT, APP_URL.
// MODE=morning|evening (default: from the time of day). DRY_RUN=1 prints instead of sending.
import webpush from 'web-push';
import { analyse } from '../js/score.js';
import { forecastUrl } from '../js/api.js';
import { FIREBASE_CONFIG } from '../js/firebase-config.js';
import { sendApp, APP_GONE } from './app-push.mjs';
import { messagesFor } from './remind-lib.mjs';

const env = process.env;
const sast = new Date(Date.now() + 2 * 3600e3);
const today = sast.toISOString().slice(0, 10);
const mode = env.MODE === 'morning' || env.MODE === 'evening' ? env.MODE : sast.getUTCHours() < 12 ? 'morning' : 'evening';
const DRY = !!env.DRY_RUN;
const appUrl = (env.APP_URL || 'https://www.braaicast.co.za/').replace(/#.*$/, '');

if (!env.FIREBASE_SERVICE_ACCOUNT) { console.log('FIREBASE_SERVICE_ACCOUNT not set: nothing to do.'); process.exit(0); }
const { initializeApp, cert, getApp } = await import('firebase-admin/app');
const { getDatabase } = await import('firebase-admin/database');
initializeApp({ credential: cert(JSON.parse(env.FIREBASE_SERVICE_ACCOUNT)), databaseURL: FIREBASE_CONFIG.databaseURL });
const db = getDatabase();
if (!DRY) webpush.setVapidDetails(env.VAPID_SUBJECT || 'mailto:braai@example.com', env.VAPID_PUBLIC_KEY, env.VAPID_PRIVATE_KEY);

const forecasts = new Map();
const forecastFor = (lat, lon) => {
  const k = `${lat.toFixed(2)},${lon.toFixed(2)}`;
  if (!forecasts.has(k)) forecasts.set(k, fetch(forecastUrl(lat, lon)).then(async (r) => (r.ok ? analyse(await r.json()) : [])).catch(() => []));
  return forecasts.get(k);
};

const all = (await db.ref('push').get()).val() || {};
let players = 0, sent = 0, gone = 0, failed = 0;
for (const [uid, phones] of Object.entries(all)) {
  const mine = Object.entries(phones || {}).filter(([, p]) => (p?.sub?.endpoint || p?.fcm) && p.braai !== false);
  if (!mine.length) continue;
  const [plans, braais, shopping] = await Promise.all(['plans', 'braais', 'shopping'].map((k) => db.ref(`users/${uid}/${k}`).get().then((s) => s.val())));
  if (!plans && !braais) continue;
  const first = mine[0][1];
  const days = await forecastFor(+first.lat, +first.lon);
  const msgs = messagesFor({ mode, today, plans: plans || {}, braais: braais || {}, shopping, days, place: first.place || 'your place', appUrl });
  if (!msgs.length) continue;
  players++;
  for (const [id, p] of mine) {
    for (const m of msgs) {
      if (DRY) { console.log(`[${uid.slice(0, 6)}…/${id.slice(0, 6)}] ${m.title} | ${m.body}`); continue; }
      try {
        if (p.fcm) await sendApp(p.fcm, m, 12 * 3600, appUrl);
        else await webpush.sendNotification(p.sub, JSON.stringify(m), { TTL: 12 * 3600, urgency: 'high' });
        sent++;
      } catch (e) {
        if (e.statusCode === 404 || e.statusCode === 410 || APP_GONE.has(e.code)) { gone++; await db.ref(`push/${uid}/${id}`).remove().catch(() => {}); break; }
        failed++; console.error(`push failed (${e.statusCode || e.code}): ${e.body || e.message}`);
      }
    }
  }
}
console.log(`${mode} reminders for ${today}: ${players} player(s), sent ${sent}, removed ${gone} expired phone(s), ${failed} failed.${DRY ? ' (dry run)' : ''}`);
await getApp().delete();
