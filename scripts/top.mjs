// Top Braaier of the week, run by GitHub Actions every Monday at 09:00 SAST (top.yml).
// Ranks last week's braai tips by the stars other players gave them (js/top.js), saves the winner
// in Firebase (topBraaier/{monday} and topBraaier/latest, shown on the Tips page), and announces
// it by push to every phone with alerts on. The winner's own phones get their own message.
// TOP_MODE=preview (manual runs): show this week's standings so far; nothing is saved or sent.
// Env: FIREBASE_SERVICE_ACCOUNT, VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, VAPID_SUBJECT, APP_URL.
import webpush from 'web-push';
import { sendApp, APP_GONE } from './app-push.mjs';
import { FIREBASE_CONFIG } from '../js/firebase-config.js';
import { standings, weekStart, weekId, MIN_RATINGS } from '../js/top.js';

const env = process.env;
const PREVIEW = env.TOP_MODE === 'preview';
const appUrl = (env.APP_URL || 'https://www.braaicast.co.za/').replace(/#.*$/, '');
if (!env.FIREBASE_SERVICE_ACCOUNT) { console.log('FIREBASE_SERVICE_ACCOUNT not set: nothing to do.'); process.exit(0); }

const { initializeApp, cert, getApp } = await import('firebase-admin/app');
const { getDatabase } = await import('firebase-admin/database');
initializeApp({ credential: cert(JSON.parse(env.FIREBASE_SERVICE_ACCOUNT)), databaseURL: FIREBASE_CONFIG.databaseURL });
const db = getDatabase();

const start = PREVIEW ? weekStart() : weekStart(weekStart() - 1);   // this week so far, or last week
const [tips, ratings] = await Promise.all([
  db.ref('tips').orderByChild('at').startAt(start).get().then((s) => s.val() || {}),
  db.ref('tipRatings').get().then((s) => s.val() || {}),
]);
const list = standings(tips, ratings, start);
console.log(`Week of ${weekId(start)}: ${Object.keys(tips).length} post(s) since then, ${list.length} player(s) posted that week.`);
list.slice(0, 10).forEach((p, i) => console.log(`${i + 1}. ${p.name}: ${p.points} stars from ${p.ratings} rating(s) on ${p.posts} post(s)${p.eligible ? '' : ` (needs ${MIN_RATINGS}+ ratings)`}`));

const win = list.find((p) => p.eligible);
if (PREVIEW || !win) {
  console.log(PREVIEW ? 'Preview only: nothing saved or sent.' : 'No winner this week (nobody had enough ratings).');
  await getApp().delete(); process.exit(0);
}

const top = { week: weekId(start), uid: win.uid, name: win.name, points: win.points, ratings: win.ratings,
  avg: Math.round(win.avg * 10) / 10, postId: win.best.id, title: win.best.title, at: Date.now() };
await db.ref().update({ [`topBraaier/${top.week}`]: top, 'topBraaier/latest': top });
console.log(`Top Braaier: ${top.name} (${top.points} stars). Saved.`);

/* ---------- announce ---------- */
let sent = 0, gone = 0, failed = 0;
if (env.VAPID_PUBLIC_KEY && env.VAPID_PRIVATE_KEY) {
  webpush.setVapidDetails(env.VAPID_SUBJECT || 'mailto:braai@example.com', env.VAPID_PUBLIC_KEY, env.VAPID_PRIVATE_KEY);
  const url = `${appUrl}#/tips/${top.postId}`;
  const all = (await db.ref('push').get()).val() || {};
  for (const [uid, phones] of Object.entries(all)) {
    const msg = uid === top.uid
      ? { title: '🏆 Jy is die Top Braaier van die week!', body: `Lekker, ${top.name}! ${top.points} stars for your braai tips last week. Your name is on the Tips page all week. 🔥`, tag: 'braai-top', url }
      : { title: `🏆 Top Braaier of the week: ${top.name}`, body: `${top.points} stars, best post “${top.title}”. Share your own braai tip this week and take the title, boet 🔥`, tag: 'braai-top', url };
    for (const [id, p] of Object.entries(phones || {})) {
      if ((!p?.sub?.endpoint && !p?.fcm) || (p.daily === false && p.fun === false)) continue;
      try {
        if (p.fcm) await sendApp(p.fcm, msg, 12 * 3600, appUrl);
        else await webpush.sendNotification(p.sub, JSON.stringify(msg), { TTL: 12 * 3600 });
        sent++;
      }
      catch (e) {
        if (e.statusCode === 404 || e.statusCode === 410 || APP_GONE.has(e.code)) { gone++; await db.ref(`push/${uid}/${id}`).remove().catch(() => {}); }
        else { failed++; console.error(`push failed (${e.statusCode}): ${e.body || e.message}`); }
      }
    }
  }
}
console.log(`Announced to ${sent} phone(s). Removed ${gone} expired. ${failed} failed.`);
await getApp().delete();
