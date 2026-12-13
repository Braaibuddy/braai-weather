// Braai insights, run by GitHub Actions (insights.yml) every morning: adds up everyone's braai plans,
// braai log and shopping lists with no names or emails, and saves the totals to insights/latest
// (and insights/history/{day}), which only the app's owner can read (#/insights in the app).
// Env: FIREBASE_SERVICE_ACCOUNT. DRY_RUN=1 prints the totals instead of saving them.
import { FIREBASE_CONFIG } from '../js/firebase-config.js';
import { buildInsights } from './insights-lib.mjs';

const env = process.env;
if (!env.FIREBASE_SERVICE_ACCOUNT) { console.log('FIREBASE_SERVICE_ACCOUNT not set: nothing to do.'); process.exit(0); }
const { initializeApp, cert, getApp } = await import('firebase-admin/app');
const { getDatabase } = await import('firebase-admin/database');
initializeApp({ credential: cert(JSON.parse(env.FIREBASE_SERVICE_ACCOUNT)), databaseURL: FIREBASE_CONFIG.databaseURL });
const db = getDatabase();

const [users, push] = await Promise.all([db.ref('users').get(), db.ref('push').get()].map((p) => p.then((s) => s.val() || {})));
// Only what's needed from each account: plans, braai log and shopping list.
const slim = Object.fromEntries(Object.entries(users).map(([uid, u]) => [uid, { plans: u?.plans, braais: u?.braais, shopping: u?.shopping }]));
const out = buildInsights(slim, push);
const day = new Date(Date.now() + 2 * 3600e3).toISOString().slice(0, 10);
if (env.DRY_RUN) console.log(JSON.stringify(out, null, 2));
else {
  await db.ref('insights/latest').set(out);
  await db.ref(`insights/history/${day}`).set({ at: out.at, people: out.people, braais: out.braais, plans: out.plans, stars: out.stars });
}
console.log(`Insights for ${day}: ${out.people.all} people, ${out.braais} braais, ${out.plans} plans.${env.DRY_RUN ? ' (dry run, not saved)' : ''}`);
await getApp().delete();
