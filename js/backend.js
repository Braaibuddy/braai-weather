// Online layer: accounts (Google or email), daily leaderboard, live rooms.
// Firebase is loaded lazily from Google's CDN, only when configured and needed,
// so the rest of the app stays fast and works offline.
import { FIREBASE_CONFIG } from './firebase-config.js';
import { nativeGoogle, googleIdToken, googleSignOut } from './native.js';

const V = '13.5.0';
const CDN = `https://www.gstatic.com/firebasejs/${V}`;
let base = null;   // Firebase app, auth and database, loaded once
let fb = null;     // { db, uid, m, now } for the signed-in account

export const online = () => !!FIREBASE_CONFIG;
export const FORMER = 'Former braaier';

function load() {
  if (!FIREBASE_CONFIG) return Promise.reject(new Error('not-configured'));
  if (base) return base;
  base = (async () => {
    const [{ initializeApp }, auth, m] = await Promise.all([
      import(`${CDN}/firebase-app.js`), import(`${CDN}/firebase-auth.js`), import(`${CDN}/firebase-database.js`),
    ]);
    const app = initializeApp(FIREBASE_CONFIG);
    const a = auth.getAuth(app);
    await a.authStateReady();
    const db = m.getDatabase(app);
    let offset = 0;
    m.onValue(m.ref(db, '.info/serverTimeOffset'), (s) => { offset = s.val() || 0; });
    return { a, auth, db, m, now: () => Date.now() + offset };
  })();
  base.catch(() => { base = null; });
  return base;
}

const account = (a) => (a.currentUser && !a.currentUser.isAnonymous ? a.currentUser : null);

// Everything online needs a real (non-anonymous) account.
export async function connect() {
  const { a, db, m, now } = await load();
  const u = account(a);
  if (!u) { fb = null; throw new Error('signed-out'); }
  fb = { db, uid: u.uid, m, now };
  return fb;
}

export const me = () => fb?.uid;
export const serverNow = () => (fb ? fb.now() : Date.now());

/* ---------- accounts ---------- */
export async function currentAccount() { return account((await load()).a); }

export async function profile() {
  const { db, m } = await connect();
  return (await m.get(m.ref(db, `users/${fb.uid}`))).val();
}

export async function saveName(name) {
  const { db, uid, m } = await connect();
  const ref = m.ref(db, `users/${uid}`);
  const had = (await m.get(m.child(ref, 'since'))).exists();
  const email = (await load()).a.currentUser?.email;
  await m.update(ref, { name: name.trim().slice(0, 20), ...(email ? { email } : {}), ...(had ? {} : { since: m.serverTimestamp() }) });
}

// Keep the email on the profile (for the owner's players list) in step with the account's email.
export async function syncEmail(p) {
  const { db, uid, m } = await connect();
  const email = (await load()).a.currentUser?.email;
  if (email && p?.email !== email) await m.update(m.ref(db, `users/${uid}`), { email });
}

// Owner only (the database rules refuse everyone else): every player's profile.
export async function allPlayers() {
  const { db, m } = await connect();
  const all = (await m.get(m.ref(db, 'users'))).val() || {};
  return Object.entries(all).map(([uid, p]) => ({ uid, name: p.name || '', email: p.email || '', since: p.since || 0, played: Object.keys(p.played || {}).length }));
}

// A player from before accounts (anonymous) keeps their uid, and so today's score, when they link.
export async function signInGoogle() {
  const { a, auth } = await load();
  const cur = a.currentUser;
  if (nativeGoogle()) {
    // In the app: the phone's own Google sign-in gives a token for Firebase.
    const cred = auth.GoogleAuthProvider.credential(await googleIdToken());
    if (cur?.isAnonymous) {
      try { await auth.linkWithCredential(cur, cred); await cur.getIdToken(true); return; }
      catch (e) { if (e.code !== 'auth/credential-already-in-use') throw e; }
    }
    await auth.signInWithCredential(a, cred); return;
  }
  const p = new auth.GoogleAuthProvider();
  p.setCustomParameters({ prompt: 'select_account' });
  if (cur?.isAnonymous) {
    try { await auth.linkWithPopup(cur, p); await cur.getIdToken(true); return; }
    catch (e) {
      const c = e.code === 'auth/credential-already-in-use' && auth.GoogleAuthProvider.credentialFromError(e);
      if (!c) throw e;
      await auth.signInWithCredential(a, c); return;
    }
  }
  await auth.signInWithPopup(a, p);
}

// Emails send people back to Braaicast: either straight here with the code (we finish it),
// or, after Firebase's own page, to ?done=… so we can say what happened.
// (No verify email: Braaicast doesn't need a verified address, and Firebase's page for it can't be styled on this plan.)
const backTo = (mode) => ({ url: `${location.origin}${location.pathname}?done=${mode}`, handleCodeInApp: true });

export async function signUpEmail(email, pw) {
  const { a, auth } = await load();
  const cur = a.currentUser;
  if (cur?.isAnonymous) {
    await auth.linkWithCredential(cur, auth.EmailAuthProvider.credential(email, pw));
    await cur.getIdToken(true);
  } else await auth.createUserWithEmailAndPassword(a, email, pw);
}

export async function signInEmail(email, pw) {
  const { a, auth } = await load();
  await auth.signInWithEmailAndPassword(a, email, pw);
}

export async function resetPassword(email) {
  const { a, auth } = await load();
  await auth.sendPasswordResetEmail(a, email, backTo('resetPassword'));
}

// Links in Firebase's emails (verify email, new password) open Braaicast itself.
export async function useEmailLink(mode, code) {
  const { a, auth } = await load();
  if (mode === 'resetPassword') return { email: await auth.verifyPasswordResetCode(a, code) };
  const info = await auth.checkActionCode(a, code);
  await auth.applyActionCode(a, code);
  await a.currentUser?.reload().catch(() => {});
  return { email: info.data?.email || '' };
}

export async function setNewPassword(code, pw) {
  const { a, auth } = await load();
  await auth.confirmPasswordReset(a, code, pw);
}

export async function signOut() {
  const { a, auth } = await load();
  fb = null;
  await googleSignOut();
  await auth.signOut(a);
}

export async function accountInfo() {
  const u = await currentAccount();
  if (!u) return null;
  return { email: u.email, google: u.providerData.some((p) => p.providerId === 'google.com') };
}

// Confirm who it is, blank their name on past scores, remove their profile, then the account itself.
export async function deleteAccount(password) {
  const { a, auth } = await load();
  const u = account(a);
  if (!u) throw new Error('signed-out');
  if (u.providerData.some((p) => p.providerId === 'google.com')) {
    if (nativeGoogle()) await auth.reauthenticateWithCredential(u, auth.GoogleAuthProvider.credential(await googleIdToken()));
    else await auth.reauthenticateWithPopup(u, new auth.GoogleAuthProvider());
  }
  else await auth.reauthenticateWithCredential(u, auth.EmailAuthProvider.credential(u.email, password || ''));
  const { db, uid, m } = await connect();
  const played = Object.keys((await m.get(m.ref(db, `users/${uid}/played`))).val() || {});
  const recent = Array.from({ length: 14 }, (_, i) => new Date(Date.now() - i * 864e5).toLocaleDateString('en-CA'));
  const updates = {};
  for (const day of new Set([...played, ...recent])) {
    const s = await m.get(m.ref(db, `daily/${day}/${uid}`));
    if (s.exists() && s.val().name !== FORMER) updates[`daily/${day}/${uid}`] = { ...s.val(), name: FORMER, at: m.serverTimestamp() };
  }
  updates[`users/${uid}`] = null;
  updates[`push/${uid}`] = null;
  // Their braai posts (with the photos, the ratings and comments on them), and their comments and ratings elsewhere.
  try {
    const [t, r, c] = await Promise.all([m.get(m.query(m.ref(db, 'tips'), m.orderByChild('uid'), m.equalTo(uid))), m.get(m.ref(db, 'tipRatings')), m.get(m.ref(db, 'tipComments'))]);
    const mine = new Set(Object.keys(t.val() || {}));
    for (const id of mine) { updates[`tips/${id}`] = null; updates[`tipPhotos/${id}`] = null; updates[`tipRatings/${id}`] = null; updates[`tipComments/${id}`] = null; }
    for (const [id, rs] of Object.entries(r.val() || {})) if (!mine.has(id) && rs?.[uid] != null) updates[`tipRatings/${id}/${uid}`] = null;
    for (const [id, cs] of Object.entries(c.val() || {})) {
      if (mine.has(id)) continue;
      for (const [cid, cm] of Object.entries(cs || {})) if (cm?.uid === uid) updates[`tipComments/${id}/${cid}`] = null;
    }
  } catch {}
  await m.update(m.ref(db), updates);
  await auth.deleteUser(u);
  fb = null;
}

/* ---------- braai log ---------- */
// One entry per evening: did you braai, and if so how it went. Kept with the account (users/{uid}/braais/{day}).
export async function myBraai(day) {
  const { db, uid, m } = await connect();
  const s = await m.get(m.ref(db, `users/${uid}/braais/${day}`));
  return s.exists() ? s.val() : null;
}
export async function saveBraai(day, entry) {
  const { db, uid, m } = await connect();
  await m.set(m.ref(db, `users/${uid}/braais/${day}`), { ...entry, at: m.serverTimestamp() });
}
export async function myBraais() {
  const { db, uid, m } = await connect();
  const s = await m.get(m.ref(db, `users/${uid}/braais`));
  return s.exists() ? s.val() : {};
}
// Braai plans: "Are you braaiing today?" answered earlier in the day (yes / maybe / no, and what's going on the fire).
export async function myPlan(day) {
  const { db, uid, m } = await connect();
  const s = await m.get(m.ref(db, `users/${uid}/plans/${day}`));
  return s.exists() ? s.val() : null;
}
export async function myPlans() {
  const { db, uid, m } = await connect();
  const s = await m.get(m.ref(db, `users/${uid}/plans`));
  return s.exists() ? s.val() : {};
}
export async function deletePlan(day) {
  const { db, uid, m } = await connect();
  await m.remove(m.ref(db, `users/${uid}/plans/${day}`));
}
export async function savePlan(day, entry) {
  const { db, uid, m } = await connect();
  await m.set(m.ref(db, `users/${uid}/plans/${day}`), { ...entry, at: m.serverTimestamp() });
}

/* ---------- insights (owner only) ---------- */
// Totals across everyone with no names, saved each morning by the GitHub insights job.
export async function insights() {
  const { db, m } = await connect();
  const [latest, history] = await Promise.all([m.get(m.ref(db, 'insights/latest')), m.get(m.ref(db, 'insights/history'))]);
  return { latest: latest.val(), history: history.val() || {} };
}

/* ---------- shopping list ---------- */
// Kept with the account too (users/{uid}/shopping = { at, items: [...] }), so it's the same on every
// phone and the braai reminders can say what's still to buy. "at" is when it last changed (phone time).
export async function myShopping() {
  const { db, uid, m } = await connect();
  const s = await m.get(m.ref(db, `users/${uid}/shopping`));
  return s.exists() ? s.val() : null;
}
export async function saveShopping(at, items) {
  const { db, uid, m } = await connect();
  await m.set(m.ref(db, `users/${uid}/shopping`), { at, items });
}

/* ---------- morning alerts ---------- */
// One entry per phone, under the player's account. Only the GitHub morning job (admin) reads them all.
export async function savePush(id, data) {
  const { db, uid, m } = await connect();
  await m.set(m.ref(db, `push/${uid}/${id}`), { ...data, at: m.serverTimestamp() });
}
export async function removePush(id) {
  const { db, uid, m } = await connect();
  await m.remove(m.ref(db, `push/${uid}/${id}`));
}

/* ---------- braai posts & recipes ---------- */
// tips/{id}: a post (kind braai, recipe, or an old tip). tipPhotos/{id}: its photo, read one at a time. tipRatings/{id}/{uid}: 1-5 stars. tipComments/{id}/{cid}: comments.
// tipReports/{id or id~cid}/{uid}: reports, only the owner reads them. topBraaier/latest: written weekly by GitHub.
async function myName() {
  const { db, uid, m } = await connect();
  return String((await m.get(m.ref(db, `users/${uid}/name`))).val() || 'Braaier').slice(0, 20);
}

// Everything the Braais page shows, except the photos, in one go (the newest 200 posts).
export async function tipsData() {
  const { db, m } = await connect();
  const [t, r, c, top] = await Promise.all([
    m.get(m.query(m.ref(db, 'tips'), m.orderByChild('at'), m.limitToLast(200))),
    m.get(m.ref(db, 'tipRatings')), m.get(m.ref(db, 'tipComments')), m.get(m.ref(db, 'topBraaier/latest')),
    loadBlocked().catch(() => blocked()),
  ]);
  return { tips: t.val() || {}, ratings: r.val() || {}, comments: c.val() || {}, top: top.val() };
}

// photo: a small JPEG data URL (see photo.js), or null. The post and its photo are saved together.
export async function addTip(kind, title, body, photo = null) {
  const { db, uid, m } = await connect();
  const id = m.push(m.ref(db, 'tips')).key;
  const u = { [`tips/${id}`]: { uid, name: await myName(), kind, title, body, at: m.serverTimestamp(), ...(photo ? { photo: true } : {}) } };
  if (photo) u[`tipPhotos/${id}`] = { uid, img: photo };
  await m.update(m.ref(db), u);
  return id;
}

export async function postPhoto(id) {
  const { db, m } = await connect();
  return (await m.get(m.ref(db, `tipPhotos/${id}/img`))).val();
}

// The author or the owner. Takes its photo, ratings and comments with it (and, for the owner, its reports).
export async function deleteTip(id, owner = false) {
  const { db, m } = await connect();
  const u = { [`tips/${id}`]: null, [`tipPhotos/${id}`]: null, [`tipRatings/${id}`]: null, [`tipComments/${id}`]: null };
  if (owner) u[`tipReports/${id}`] = null;
  await m.update(m.ref(db), u);
}

export async function addComment(id, text) {
  const { db, uid, m } = await connect();
  await m.set(m.push(m.ref(db, `tipComments/${id}`)), { uid, name: await myName(), text, at: m.serverTimestamp() });
}

export async function deleteComment(id, cid, owner = false) {
  const { db, m } = await connect();
  const u = { [`tipComments/${id}/${cid}`]: null };
  if (owner) u[`tipReports/${id}~${cid}`] = null;
  await m.update(m.ref(db), u);
}

// stars 1-5, or null to take your rating back.
export async function rateTip(id, stars) {
  const { db, uid, m } = await connect();
  await m.set(m.ref(db, `tipRatings/${id}/${uid}`), stars);
}

// item: a post id, or "postId~commentId".
export async function reportItem(item) {
  const { db, uid, m } = await connect();
  const ref = m.ref(db, `tipReports/${item}/${uid}`);
  if ((await m.get(ref).catch(() => null))?.exists()) return;
  await m.set(ref, { at: m.serverTimestamp() });
}

// Owner only.
export async function tipReports() {
  const { db, m } = await connect();
  return (await m.get(m.ref(db, 'tipReports'))).val() || {};
}
export async function dismissReport(item) {
  const { db, m } = await connect();
  await m.remove(m.ref(db, `tipReports/${item}`));
}

/* ---------- blocking ---------- */
// users/{uid}/blocked/{theirUid} = their name. Their posts and comments are hidden from you.
let blockedCache = null;
export const blocked = () => blockedCache || {};
export async function loadBlocked() {
  const { db, uid, m } = await connect();
  blockedCache = (await m.get(m.ref(db, `users/${uid}/blocked`))).val() || {};
  return blockedCache;
}
export async function blockUser(who, name) {
  const { db, uid, m } = await connect();
  if (!who || who === uid) return;
  await m.set(m.ref(db, `users/${uid}/blocked/${who}`), String(name || 'Braaier').slice(0, 20) || 'Braaier');
  blockedCache = { ...blocked(), [who]: name };
}
export async function unblockUser(who) {
  const { db, uid, m } = await connect();
  await m.remove(m.ref(db, `users/${uid}/blocked/${who}`));
  const b = { ...blocked() }; delete b[who]; blockedCache = b;
}

/* ---------- daily challenge ---------- */
export async function submitDaily(day, name, score, correct) {
  const { db, uid, m } = await connect();
  await m.set(m.ref(db, `daily/${day}/${uid}`), { name, score, correct, at: m.serverTimestamp() });
  await m.set(m.ref(db, `users/${uid}/played/${day}`), score).catch(() => {});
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

// Adds up the daily quiz scores for the given days (e.g. Monday to today). Returns [{uid, name, score, days}], best first.
export async function weekBoard(days) {
  const { db, m } = await connect();
  const snaps = await Promise.all(days.map((d) => m.get(m.ref(db, `daily/${d}`)).catch(() => null)));
  const t = {};
  snaps.forEach((s) => s?.forEach((c) => {
    const v = c.val() || {};
    const r = t[c.key] || (t[c.key] = { uid: c.key, name: v.name, score: 0, days: 0 });
    r.score += v.score || 0; r.days++; if (v.name) r.name = v.name;
  }));
  return Object.values(t).sort((a, b) => b.score - a.score || b.days - a.days);
}

/* ---------- live rooms ---------- */
const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ'; // no I or O, easy to read out loud

export async function createRoom(name, count, game = 'quiz') {
  const { db, uid, m } = await connect();
  for (let i = 0; i < 6; i++) {
    const code = Array.from({ length: 4 }, () => CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)]).join('');
    const metaRef = m.ref(db, `rooms/${code}/meta`);
    if ((await m.get(metaRef)).exists()) continue;
    await m.set(metaRef, { host: uid, game, status: 'lobby', q: -1, qAt: 0, n: count, seed: `${code}-${Date.now()}`, createdAt: m.serverTimestamp() });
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
  // Stay marked online: after any dropped connection (phone dimmed, switched apps) mark this player back online.
  presence.get(code)?.();
  const onlineRef = m.ref(db, `rooms/${code}/players/${uid}/online`);
  presence.set(code, m.onValue(m.ref(db, '.info/connected'), (snap) => {
    if (snap.val() !== true) return;
    m.onDisconnect(onlineRef).set(false);
    m.set(onlineRef, true).catch(() => {});
  }));
  return meta.val();
}
const presence = new Map(); // room code -> stop watching the connection

// Braai Pictionary: the drawer's strokes live outside the room (sketch/{code}/{turn}) so the room listener stays light.
export async function addStroke(code, turn, stroke) {
  const { db, m } = await connect();
  await m.set(m.push(m.ref(db, `sketch/${code}/${turn}`)), stroke);
}
// Calls cb(stroke) for every stroke of a turn, old and new. Returns unsubscribe.
export async function watchStrokes(code, turn, cb) {
  const { db, m } = await connect();
  return m.onChildAdded(m.ref(db, `sketch/${code}/${turn}`), (s) => cb(s.val()));
}
// Host only: throw away a finished turn's drawing.
export async function clearSketch(code, turn) {
  const { db, m } = await connect();
  await m.remove(m.ref(db, `sketch/${code}/${turn}`));
}

// Pictionary guesses, shown live to everyone in the room: wrong ones with their text, right ones only as "got it".
export async function addGuess(code, turn, name, guess, ok = false) {
  const { db, uid, m } = await connect();
  const g = { u: uid, n: String(name || 'Someone').slice(0, 20), at: m.serverTimestamp() };
  if (ok) g.ok = true; else g.g = String(guess).slice(0, 40);
  await m.set(m.push(m.ref(db, `guesses/${code}/${turn}`)), g);
}
// Calls cb(guess) for every guess of a turn, old and new. Returns unsubscribe.
export async function watchGuesses(code, turn, cb) {
  const { db, m } = await connect();
  return m.onChildAdded(m.ref(db, `guesses/${code}/${turn}`), (s) => cb(s.val()));
}
// Host only: throw away a finished turn's guesses.
export async function clearGuesses(code, turn) {
  const { db, m } = await connect();
  await m.remove(m.ref(db, `guesses/${code}/${turn}`));
}

// Share which questions this phone has already had, so the host can pick fresh ones (compact base-36 list).
export async function shareSeen(code, seen) {
  const { db, uid, m } = await connect();
  await m.set(m.ref(db, `rooms/${code}/players/${uid}/seen`), String(seen).slice(0, 2000));
}

export async function leaveRoom(code) {
  if (!fb) return;
  presence.get(code)?.(); presence.delete(code);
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
