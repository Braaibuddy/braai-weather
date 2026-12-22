// Accounts: the sign-up screen everyone sees first, the account card in Settings, and the privacy note.
import * as be from './backend.js';
import { removeThisPhone } from './push.js';
import { CONTACT_EMAIL, OWNER_UID, ANDROID_TEST_GROUP, ANDROID_TEST_JOIN } from './config.js';
import { isApp } from './native.js';

const $ = (s, r = document) => r.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const HINT = 'braai:signedIn';
export const signedInHint = () => localStorage.getItem(HINT) === '1';
const remember = (name) => { localStorage.setItem(HINT, '1'); if (name) localStorage.setItem('braai:name', name); };
function forget() {
  localStorage.removeItem(HINT); localStorage.removeItem('braai:name');
  Object.keys(localStorage).filter((k) => k.startsWith('braai:daily:')).forEach((k) => localStorage.removeItem(k));
}

// The sign-up screen invites people to test the Android app on Google Play (two steps: join the group, then opt in).
// Shown on Android phones and computers; not on iPhone/iPad (no iOS app yet) and not inside the app itself.
const isIOS = () => /iPhone|iPad|iPod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const isAndroid = () => /Android/i.test(navigator.userAgent);
const wantsAppTest = () => ANDROID_TEST_GROUP && ANDROID_TEST_JOIN && !isApp() && !isIOS();
const appTestHTML = () => {
  const phone = isAndroid();
  return `<div class="gate-app">
    <p class="gate-app-h">📱 ${phone ? 'Got an Android phone? Try the Braaicast app' : 'Got an Android phone? Test the Braaicast app'}</p>
    <p class="gate-app-p">${phone ? "It's in testing on Google Play. Use the Google account on this phone:" : "It's in testing on Google Play. Use the same Google account as on your Android phone, and Play can install it straight to your phone:"}</p>
    <a class="btn wide gate-app-btn" href="${ANDROID_TEST_GROUP}" target="_blank" rel="noopener"><span class="n">1</span>Join the tester group</a>
    <a class="btn wide gate-app-btn" href="${ANDROID_TEST_JOIN}" target="_blank" rel="noopener"><span class="n">2</span>Become a tester &amp; install</a>
    <p class="gate-app-note">Step 2 can take a few minutes to work after step 1.</p>
  </div>`;
};

const NO_POPUP = 'Google sign-in can\'t open in this window. Use your email below, or open Braaicast in Chrome or Safari.';
const ERR = {
  'auth/invalid-email': 'That email address doesn\'t look right.',
  'auth/missing-email': 'Add your email address.',
  'auth/missing-password': 'Add your password.',
  'auth/weak-password': 'Use at least 6 characters for your password.',
  'auth/email-already-in-use': 'There\'s already an account with that email. Sign in instead.',
  'auth/credential-already-in-use': 'There\'s already an account with that email. Sign in instead.',
  'auth/invalid-credential': 'Wrong email or password.',
  'auth/invalid-login-credentials': 'Wrong email or password.',
  'auth/wrong-password': 'Wrong password.',
  'auth/user-not-found': 'No account with that email yet. Create one instead.',
  'auth/user-mismatch': 'That\'s a different Google account from the one you signed in with.',
  'auth/too-many-requests': 'Too many tries. Wait a minute and try again.',
  'auth/network-request-failed': 'No connection. Check your signal and try again.',
  'auth/popup-closed-by-user': '', 'auth/cancelled-popup-request': '',
  'auth/popup-blocked': NO_POPUP, 'auth/operation-not-supported-in-this-environment': NO_POPUP, 'auth/web-storage-unsupported': NO_POPUP,
  'auth/unauthorized-domain': 'Sign-in isn\'t set up for this web address yet.',
};
const msg = (e) => (e?.code in ERR ? ERR[e.code] : e?.message === 'signed-out' ? 'You\'re signed out. Sign in again.' : 'Something went wrong. Try again.');

/* ---------- privacy note ---------- */
export function privacyHTML() {
  return `
    <h2>Privacy note</h2>
    <p class="muted">Short and plain. Updated 22 December 2026.</p>
    <h3>What we keep</h3>
    <ul>
      <li>Your <b>name</b> for leaderboards and live games.</li>
      <li>Your <b>email address</b> and account ID, so you can sign in on any phone. With Google sign-in, Google tells us your email and name; we never see your Google password.</li>
      <li>Your <b>quiz scores</b>, and the scores and answers in live games you join.</li>
      <li>Your <b>braai plans</b>: the braais you plan in your calendar or with "Are you braaiing today?" (the day, time, food, sides and starters, how many people, what you braai on, and what you added to your shopping list).</li>
      <li>Your <b>braai log</b>: your answers to "Did you braai today?" and "How was your braai?" (when and what you braaied, on what, how many people, the weather, your star rating and whether our forecast was right).</li>
      <li>Your <b>shopping list</b>, so it's the same on all your phones.</li>
      <li>The <b>braais and recipes</b> you post, with any photo you add (it's made smaller on your phone first, which also removes hidden details such as where it was taken), your comments, the star ratings you give, any post or comment you report, and the people you block.</li>
    </ul>
    <h3>How Braaicast learns from your braais</h3>
    <p>Your braai plans, braai log and shopping list are used as data, in two ways:</p>
    <ul>
      <li><b>For you.</b> Braaicast learns your braai habits: the day and time you usually braai, how many people, the food you usually have and what you usually buy. It uses them to fill in your plans, show "Your usual" picks, tick what you usually buy, and send your braai reminders and nudges (like "You usually braai on Saturdays, and Saturday looks great").</li>
      <li><b>Across everyone, without names.</b> We add up everyone's braais into totals, such as the most popular braai foods, days and areas, to make Braaicast better. The totals never include names, emails or account IDs, and a food, item or place only shows once at least 3 people have it, so no one can be picked out. If we ever share braai trends with partners such as butcheries, it will only be these anonymous totals, never your own data, unless you say yes first.</li>
    </ul>
    <p>Don't want this? Skip the braai questions, turn off braai reminders on the <b>Me</b> tab, or delete your plans, log and list by deleting your account.</p>
    <h3>Alerts</h3>
    <p>If you turn on alerts, we also keep your phone's alert address (made by your browser, not your number), the place you get the forecast for, and your alert settings, so we can send the morning braai alert, braai reminders and fun braai messages. Turning them all off, signing out or deleting your account removes them.</p>
    <h3>Why</h3>
    <p>To run your account, the daily quiz (one go per person per day), live games, alerts and braai reminders, and to learn your braai habits as described above. That's it: no ads, and we don't sell or share your details.</p>
    <h3>Who can see it</h3>
    <p>Other players see your name and scores on leaderboards and in games, and your name with the braais, photos, recipes and comments you post (they can also share your posts outside Braaicast, for example on WhatsApp) (but not which stars you gave, what you reported or who you blocked). The Top Braaier of the week is shown to everyone and announced by push message. Your email is never shown to other players; only you and the app's owner can see it. Other players never see your braai plans, braai log or shopping list. The app's owner can open them only to keep the app running and fix problems, and otherwise works with the anonymous totals.</p>
    <h3>Where it's stored</h3>
    <p>With Google Firebase, in Belgium (EU). Your saved places and settings stay on your phone.</p>
    <h3>Your location</h3>
    <p>When you search a place or tap "Use my location", the place's coordinates go to <a href="https://open-meteo.com/" target="_blank" rel="noopener">Open-Meteo</a> to get the forecast. We don't store your location on our servers, except the place you get morning alerts for.</p>
    <h3>Your rights</h3>
    <p>You can change your name or delete your account any time on the <b>Me</b> tab. You can delete your own posts, photos and comments any time. Deleting your account removes your name, email, account, braai plans and log, shopping list, posts, photos, comments and ratings. Your old quiz scores stay on past leaderboards as "${be.FORMER}". Under POPIA you can also ask what we hold about you, or ask us to correct it.</p>
    ${CONTACT_EMAIL ? `<p>Questions: <a href="mailto:${esc(CONTACT_EMAIL)}">${esc(CONTACT_EMAIL)}</a></p>` : ''}`;
}

/* ---------- sign-up screen ---------- */
const GOOGLE_G = '<svg viewBox="0 0 48 48" aria-hidden="true"><path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9 3.5l6.7-6.7C35.6 2.4 30.2 0 24 0 14.6 0 6.6 5.4 2.6 13.2l7.8 6C12.3 13.5 17.7 9.5 24 9.5z"/><path fill="#4285F4" d="M46.1 24.5c0-1.6-.1-3.1-.4-4.5H24v9h12.4c-.5 2.9-2.2 5.3-4.6 7l7.4 5.7c4.3-4 6.9-9.9 6.9-17.2z"/><path fill="#FBBC05" d="M10.4 28.8c-.5-1.5-.8-3.1-.8-4.8s.3-3.3.8-4.8l-7.8-6C1 16.5 0 20.1 0 24s1 7.5 2.6 10.8l7.8-6z"/><path fill="#34A853" d="M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.4-5.7c-2.2 1.5-5 2.3-8.5 2.3-6.3 0-11.7-4-13.6-9.6l-7.8 6C6.6 42.6 14.6 48 24 48z"/></svg>';

// Covers the app until someone is signed in and has a name. Calls onDone() when they're in.
export function showGate({ onDone, step = 'choose' } = {}) {
  const html = document.documentElement;
  html.classList.remove('intro-pending');
  html.classList.add('gate-open');
  $('#gate')?.remove();
  const el = document.createElement('div');
  el.id = 'gate'; el.className = 'gate';
  el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-labelledby', 'gateTitle');
  el.innerHTML = `<div class="gate-in">
      ${$('.brand .flame')?.outerHTML || ''}
      <h1 id="gateTitle">Braai<b>cast</b></h1>
      <p class="gate-tag">The best days to braai, and who's the real braai master.</p>
      <div id="gateBody"></div>
      <p class="gate-legal">By signing up you agree to our <button class="link" id="gatePriv">privacy note</button>.</p>
    </div>
    <div class="gate-privacy" id="gatePrivBox" hidden><div class="gate-in prose">${privacyHTML()}<button class="btn btn-fire wide" id="gatePrivClose">Back to sign-up</button></div></div>`;
  document.body.append(el);
  const body = $('#gateBody', el);
  $('#gatePriv', el).onclick = () => { $('#gatePrivBox', el).hidden = false; el.scrollTo(0, 0); };
  $('#gatePrivClose', el).onclick = () => { $('#gatePrivBox', el).hidden = true; };

  const finish = (name) => {
    remember(name);
    el.classList.add('out');
    html.classList.remove('gate-open');
    setTimeout(() => el.remove(), 400);
    onDone?.();
  };
  const busy = (t) => { body.innerHTML = `<p class="gate-busy">${t}</p>`; };

  const afterSignIn = async () => {
    busy('Lighting the fire…');
    try {
      const p = await be.profile();
      if (p?.name) return finish(p.name);
    } catch { /* fall through to the name step */ }
    nameStep();
  };

  const nameStep = async () => {
    let guess = localStorage.getItem('braai:name') || '';
    if (!guess) { try { guess = ((await be.currentAccount())?.displayName || '').split(' ')[0]; } catch {} }
    body.innerHTML = `<form id="gName" class="gate-form" novalidate>
        <h2>What should we call you?</h2>
        <p class="muted">This shows on leaderboards and in live games. You can change it later.</p>
        <input id="gNameIn" maxlength="20" placeholder="e.g. Braai Boet" value="${esc(guess)}" autocomplete="nickname" enterkeyhint="go" aria-label="Your name">
        <button class="btn btn-fire wide">Let's braai</button>
        <p class="err" id="gErr" role="alert"></p>
      </form>`;
    const f = $('#gName', el), inp = $('#gNameIn', el);
    if (!inp.value) inp.focus();
    f.onsubmit = async (e) => {
      e.preventDefault();
      const v = inp.value.trim();
      if (!v) { $('#gErr', el).textContent = 'Add your name first.'; inp.focus(); return; }
      f.querySelector('button').disabled = true;
      try { await be.saveName(v); finish(v.slice(0, 20)); }
      catch (x) { $('#gErr', el).textContent = msg(x); f.querySelector('button').disabled = false; }
    };
  };

  const chooseStep = (mode = 'signup') => {
    const up = mode === 'signup';
    body.innerHTML = `<div class="gate-form">
        <button class="btn btn-google wide" id="gGoogle">${GOOGLE_G}Continue with Google</button>
        <div class="or"><span>or with email</span></div>
        <form id="gEmail" novalidate>
          <input id="gMail" type="email" placeholder="Email address" autocomplete="email" inputmode="email" aria-label="Email address">
          <input id="gPw" type="password" placeholder="${up ? 'Choose a password (6+ characters)' : 'Password'}" autocomplete="${up ? 'new-password' : 'current-password'}" aria-label="Password" enterkeyhint="go">
          <button class="btn btn-fire wide" id="gGo">${up ? 'Create my account' : 'Sign in'}</button>
        </form>
        <p class="err" id="gErr" role="alert"></p>
        <p class="gate-switch">${up ? 'Already have an account? <button class="link" id="gMode">Sign in</button>' : 'New here? <button class="link" id="gMode">Create an account</button> · <button class="link" id="gForgot">Forgot password?</button>'}</p>
        ${wantsAppTest() ? appTestHTML() : ''}
      </div>`;
    const err = (t) => { $('#gErr', el).textContent = t; };
    const mail = $('#gMail', el), pw = $('#gPw', el);
    $('#gMode', el).onclick = () => { const m = mail.value; chooseStep(up ? 'signin' : 'signup'); $('#gMail', el).value = m; };
    $('#gGoogle', el).onclick = async (e) => {
      err(''); e.currentTarget.disabled = true;
      try { await be.signInGoogle(); await afterSignIn(); }
      catch (x) { err(msg(x)); const b = $('#gGoogle', el); if (b) b.disabled = false; }
    };
    $('#gForgot', el)?.addEventListener('click', async () => {
      if (!mail.value.trim()) { err('Type your email address first, then tap "Forgot password?".'); mail.focus(); return; }
      try { await be.resetPassword(mail.value.trim()); err(''); $('.gate-switch', el).innerHTML = `We've emailed a link to <b>${esc(mail.value.trim())}</b> to choose a new password. Check spam too. <button class="link" id="gBack">Back to sign in</button>`; $('#gBack', el).onclick = () => chooseStep('signin'); }
      catch (x) { err(msg(x)); }
    });
    $('#gEmail', el).onsubmit = async (e) => {
      e.preventDefault(); err('');
      const m = mail.value.trim(), p = pw.value;
      if (!m) { err('Add your email address.'); mail.focus(); return; }
      if (!p) { err(up ? 'Choose a password.' : 'Add your password.'); pw.focus(); return; }
      if (up && p.length < 6) { err('Use at least 6 characters for your password.'); pw.focus(); return; }
      const b = $('#gGo', el); b.disabled = true; b.textContent = up ? 'Creating your account…' : 'Signing in…';
      try { await (up ? be.signUpEmail(m, p) : be.signInEmail(m, p)); await afterSignIn(); }
      catch (x) { err(msg(x)); b.disabled = false; b.textContent = up ? 'Create my account' : 'Sign in'; }
    };
  };

  if (step === 'name') nameStep(); else chooseStep();
}

/* ---------- links from Braaicast's emails ---------- */
// Firebase's emails link to Braaicast (?mode=…&oobCode=…). Returns true if this visit is one of those links.
const LINK_ERR = {
  'auth/expired-action-code': 'This link has expired. Ask for a new one from the sign-in screen.',
  'auth/invalid-action-code': 'This link has already been used or is no longer valid.',
  'auth/user-disabled': 'This account has been switched off.',
  'auth/user-not-found': 'This account no longer exists.',
};
export function handleEmailLink() {
  const q = new URLSearchParams(location.search);
  const mode = q.get('mode'), code = q.get('oobCode'), done = q.get('done');
  if (!(mode && code) && !['verifyEmail', 'resetPassword'].includes(done)) return false;
  const html = document.documentElement;
  html.classList.remove('intro-pending');
  html.classList.add('gate-open');
  const el = document.createElement('div');
  el.id = 'gate'; el.className = 'gate';
  el.innerHTML = `<div class="gate-in">
      ${$('.brand .flame')?.outerHTML || ''}
      <h1>Braai<b>cast</b></h1>
      <div id="gateBody" class="link-page"><p class="gate-busy">Checking your link…</p></div>
    </div>`;
  document.body.append(el);
  const body = $('#gateBody', el);
  const open = () => location.replace(location.pathname);
  const show = (title, text, ok = true) => {
    body.innerHTML = `<div class="gate-form">
        <div class="link-icon ${ok ? 'ok' : 'bad'}" aria-hidden="true">${ok ? '✓' : '!'}</div>
        <h2>${title}</h2><p class="muted">${text}</p>
        <button class="btn btn-fire wide" id="gOpen">Open Braaicast</button>
      </div>`;
    $('#gOpen', el).onclick = open;
  };
  const fail = (e) => show('That link didn\'t work', LINK_ERR[e?.code] || msg(e), false);

  (async () => {
    try {
      if (!code) {
        // Firebase's page already did the work and sent them on here.
        if (done === 'verifyEmail') show('Email verified', 'You\'re all set to braai.');
        else show('Password changed', 'Sign in with your new password.');
      } else if (mode === 'verifyEmail') {
        const { email } = await be.useEmailLink(mode, code);
        show('Email verified', `${email ? `<b>${esc(email)}</b> is confirmed. ` : ''}You're all set to braai.`);
      } else if (mode === 'resetPassword') {
        const { email } = await be.useEmailLink(mode, code);
        body.innerHTML = `<form class="gate-form" id="gReset" novalidate>
            <h2>Choose a new password</h2>
            <p class="muted">For <b>${esc(email)}</b></p>
            <input type="email" value="${esc(email)}" autocomplete="username" hidden>
            <input id="gPw" type="password" placeholder="New password (6+ characters)" autocomplete="new-password" aria-label="New password" enterkeyhint="go">
            <button class="btn btn-fire wide">Save new password</button>
            <p class="err" id="gErr" role="alert"></p>
          </form>`;
        const f = $('#gReset', el), pw = $('#gPw', el), err = (t) => { $('#gErr', el).textContent = t; };
        pw.focus();
        f.onsubmit = async (e) => {
          e.preventDefault();
          if (pw.value.length < 6) { err('Use at least 6 characters for your password.'); pw.focus(); return; }
          const b = f.querySelector('button'); b.disabled = true; b.textContent = 'Saving…';
          try { await be.setNewPassword(code, pw.value); show('Password changed', 'Sign in with your new password.'); }
          catch (x) { if (LINK_ERR[x?.code]) fail(x); else { err(msg(x)); b.disabled = false; b.textContent = 'Save new password'; } }
        };
      } else if (mode === 'recoverEmail') {
        const { email } = await be.useEmailLink(mode, code);
        show('Email changed back', `Your account uses <b>${esc(email)}</b> again. If you didn't ask for the change, choose a new password from the sign-in screen.`);
      } else show('Unknown link', 'Open Braaicast and try again.', false);
    } catch (e) { fail(e); }
  })();
  return true;
}

/* ---------- account card in Settings ---------- */
export const accountCardHTML = () => '<section class="card" id="acct"><h3>Your account</h3><p class="muted">Loading…</p></section>';

export async function bindAccount(onSignedOut) {
  const box = $('#acct'); if (!box) return;
  let info = null, name = localStorage.getItem('braai:name') || '', blocked = {};
  try { info = await be.accountInfo(); const p = info && await be.profile(); if (p?.name) name = p.name; blocked = p?.blocked || {}; }
  catch { box.innerHTML = '<h3>Your account</h3><p class="muted">Needs a connection to load.</p>'; return; }
  if (!box.isConnected) return; // the page was redrawn while loading; the new copy binds itself
  if (!info) { box.innerHTML = '<h3>Your account</h3><p class="muted">You\'re signed out.</p>'; onSignedOut(); return; }
  box.innerHTML = `<h3>Your account</h3>
    <p class="muted">Signed in ${info.google ? 'with Google' : 'with email'} as <b>${esc(info.email || '')}</b></p>
    <label class="field"><span>Name on leaderboards</span><input id="acName" maxlength="20" value="${esc(name)}" autocomplete="nickname"></label>
    <div class="row start"><button class="btn" id="acSave">Save name</button><button class="btn ghost" id="acOut">Sign out</button></div>
    <p class="err" id="acMsg" role="status"></p>
    ${be.me() === OWNER_UID ? '<div class="row"><a class="btn wide" href="#/players">See all players</a><a class="btn wide" href="#/insights">📊 Braai insights</a></div>' : ''}
    <div id="acBlocked"></div>
    <button class="link danger" id="acDel">Delete my account</button>
    <div class="del-box" id="acDelBox" hidden>
      <p><b>This can't be undone.</b> It deletes your account, name and email. Your old quiz scores stay on past leaderboards as "${be.FORMER}".</p>
      ${info.google ? '<p class="muted">Google will ask you to confirm it\'s you.</p>' : '<label class="field"><span>Your password, to confirm</span><input id="acPw" type="password" autocomplete="current-password"></label>'}
      <button class="btn btn-danger wide" id="acDelGo">Delete my account for good</button>
      <p class="err" id="acDelErr" role="alert"></p>
    </div>`;
  const say = (t) => { $('#acMsg').textContent = t; };
  const drawBlocked = () => {
    const list = Object.entries(blocked);
    $('#acBlocked').innerHTML = list.length ? `<h4>People you blocked</h4><ul class="blocked">${list.map(([uid, n]) => `<li><span>${esc(n)}</span><button class="link" data-unblock="${esc(uid)}">Unblock</button></li>`).join('')}</ul>` : '';
    box.querySelectorAll('[data-unblock]').forEach((b) => b.onclick = async () => {
      b.disabled = true;
      try { await be.unblockUser(b.dataset.unblock); delete blocked[b.dataset.unblock]; drawBlocked(); } catch { b.disabled = false; say('Could not unblock. Check your connection.'); }
    });
  };
  drawBlocked();
  $('#acSave').onclick = async () => {
    const v = $('#acName').value.trim();
    if (!v) return say('Add a name first.');
    try { await be.saveName(v); localStorage.setItem('braai:name', v.slice(0, 20)); say('Saved. New scores use this name.'); }
    catch (x) { say(msg(x)); }
  };
  $('#acOut').onclick = async () => { await removeThisPhone(); await be.signOut().catch(() => {}); forget(); onSignedOut(); };
  $('#acDel').onclick = () => { $('#acDelBox').hidden = !$('#acDelBox').hidden; };
  $('#acDelGo').onclick = async (e) => {
    const b = e.currentTarget, pw = $('#acPw')?.value;
    if (!info.google && !pw) { $('#acDelErr').textContent = 'Type your password to confirm.'; return; }
    b.disabled = true; b.textContent = 'Deleting…';
    try { await be.deleteAccount(pw); forget(); onSignedOut('deleted'); }
    catch (x) { $('#acDelErr').textContent = msg(x); b.disabled = false; b.textContent = 'Delete my account for good'; }
  };
}

// Startup check: is this phone signed in to an account with a name? (null = can't tell, e.g. offline)
export async function checkAccount() {
  try {
    const u = await be.currentAccount();
    if (!u) { forget(); return { ok: false }; }
    let p; try { p = await be.profile(); } catch { return null; }
    if (!p?.name) return { ok: false, step: 'name' };
    remember(p.name);
    be.syncEmail(p).catch(() => {});
    return { ok: true };
  } catch { return null; }
}

/* ---------- owner's players list ---------- */
const joined = (t) => (t ? new Date(t).toLocaleDateString('en-ZA', { day: 'numeric', month: 'short', year: 'numeric' }) : '');
export function playersHTML(list) {
  const rows = list.slice().sort((a, b) => (b.since || 0) - (a.since || 0));
  return `<h1 class="page-title">Players</h1>
    <p class="muted">${rows.length} ${rows.length === 1 ? 'player' : 'players'} signed up. Only you can see this page.</p>
    <ul class="players">${rows.map((p) => `<li>
        <div class="pl-top"><b>${esc(p.name || '(no name yet)')}</b><span class="muted">${joined(p.since)}</span></div>
        <div class="pl-mail">${p.email ? `<a href="mailto:${esc(p.email)}">${esc(p.email)}</a>` : '<span class="muted">email shows after their next visit</span>'}</div>
        <div class="muted pl-meta">Daily quizzes played: ${p.played}</div>
      </li>`).join('')}</ul>
    <a class="btn ghost wide" href="#/alerts">Back</a>`;
}
export async function renderPlayers(view) {
  view.innerHTML = '<p class="empty">Loading players…</p>';
  try {
    if (be.me() !== OWNER_UID) await be.connect();
    if (be.me() !== OWNER_UID) throw new Error('not-owner');
    view.innerHTML = playersHTML(await be.allPlayers());
  } catch {
    view.innerHTML = '<p class="empty">This page is only for the app\'s owner.</p><a class="btn ghost wide" href="#/alerts">Back</a>';
  }
}
