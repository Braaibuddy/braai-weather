// Online layer for the quiz: anonymous sign-in, daily leaderboard, live rooms.
// Firebase is loaded lazily from Google's CDN, only when configured and needed,
// so the rest of the app stays fast and works offline.
import { FIREBASE_CONFIG } from './firebase-config.js';

const V = '13.5.0';
const CDN = `https://www.gstatic.com/firebasejs/${V}`;
let ready = null;
let fb = null; // { db, uid, m: database module }

export const online = () => !!FIREBASE_CONFIG;

export function connect() {
  if (!FIREBASE_CONFIG) return Promise.reject(new Error('not-configured'));
  if (ready) return ready;
  ready = (async () => {
    const [{ initializeApp }, auth, m] = await Promise.all([
      import(`${CDN}/firebase-app.js`), import(`${CDN}/firebase-auth.js`), import(`${CDN}/firebase-database.js`),
    ]);
    const app = initializeApp(FIREBASE_CONFIG);
    const a = auth.getAuth(app);
    const cred = a.currentUser ? { user: a.currentUser } : await auth.signInAnonymously(a);
    const db = m.getDatabase(app);
    let offset = 0;
    m.onValue(m.ref(db, '.info/serverTimeOffset'), (s) => { offset = s.val() || 0; });
    fb = { db, uid: cred.user.uid, m, now: () => Date.now() + offset };
    return fb;
  })();
  ready.catch(() => { ready = null; });
  return ready;
}

export const me = () => fb?.uid;
export const serverNow = () => (fb ? fb.now() : Date.now());

/* ---------- daily challenge ---------- */
export async function submitDaily(day, name, score, correct) {
  const { db, uid, m } = await connect();
  await m.set(m.ref(db, `daily/${day}/${uid}`), { name, score, correct, at: m.serverTimestamp() });
}

export async function myDaily(day) {
  const { db, uid, m } = await connect();
  const s = await m.get(m.ref(db, `daily/${day}/${uid}`));
  return s.exists() ? s.val() : null;
}

// Calls cb(list) with today's top scores, live. Returns an unsubscribe function.
export async function watchLeaderboard(day, cb, limit = 25) {
  const { db, m } = await connect();
  const q = m.query(m.ref(db, `daily/${day}`), m.orderByChild('score'), m.limitToLast(limit));
  return m.onValue(q, (snap) => {
    const rows = [];
    snap.forEach((c) => { rows.push({ uid: c.key, ...c.val() }); });
    rows.sort((a, b) => b.score - a.score || (a.at || 0) - (b.at || 0));
    cb(rows);
  });
}

/* ---------- live rooms ---------- */
const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ'; // no I or O, easy to read out loud

export async function createRoom(name, count) {
  const { db, uid, m } = await connect();
  for (let i = 0; i < 6; i++) {
    const code = Array.from({ length: 4 }, () => CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)]).join('');
    const metaRef = m.ref(db, `rooms/${code}/meta`);
    if ((await m.get(metaRef)).exists()) continue;
    await m.set(metaRef, { host: uid, status: 'lobby', q: -1, qAt: 0, n: count, seed: `${code}-${Date.now()}`, createdAt: m.serverTimestamp() });
    await joinRoom(code, name);
    return code;
  }
  throw new Error('Could not find a free room code. Try again.');
}

export async function joinRoom(code, name) {
  const { db, uid, m } = await connect();
  const meta = await m.get(m.ref(db, `rooms/${code}/meta`));
  if (!meta.exists()) throw new Error('No game with that code. Check the letters and try again.');
  const pRef = m.ref(db, `rooms/${code}/players/${uid}`);
  const existing = await m.get(pRef);
  await m.update(pRef, { name, online: true, ...(existing.exists() ? {} : { score: 0, joined: m.serverTimestamp() }) });
  m.onDisconnect(m.ref(db, `rooms/${code}/players/${uid}/online`)).set(false);
  return meta.val();
}

export async function leaveRoom(code) {
  if (!fb) return;
  const { db, uid, m } = fb;
  await m.set(m.ref(db, `rooms/${code}/players/${uid}/online`), false).catch(() => {});
}

// Calls cb(room) whenever anything in the room changes. Returns unsubscribe.
export async function watchRoom(code, cb) {
  const { db, m } = await connect();
  return m.onValue(m.ref(db, `rooms/${code}`), (s) => cb(s.val()));
}

export async function answer(code, q, choice) {
  const { db, uid, m } = await connect();
  await m.set(m.ref(db, `rooms/${code}/answers/${q}/${uid}`), { i: choice, at: m.serverTimestamp() });
}

// Host only.
export async function setStage(code, patch) {
  const { db, m } = await connect();
  const p = { ...patch };
  if (p.qAt === 'now') p.qAt = m.serverTimestamp();
  await m.update(m.ref(db, `rooms/${code}/meta`), p);
}

// Host only: write the new totals for everyone in one go.
export async function setScores(code, totals) {
  const { db, m } = await connect();
  const updates = {};
  for (const [uid, score] of Object.entries(totals)) updates[`players/${uid}/score`] = score;
  await m.update(m.ref(db, `rooms/${code}`), updates);
}
