// Braai Quiz: daily challenge with leaderboard, and live rooms with friends.
import { QUESTIONS } from './quiz-data.js';
import * as be from './backend.js';
import { drawRoom } from './draw.js';

const QTIME = 15000;           // ms per question
const DAILY_N = 10;
const REVEAL_MS = 4000;        // how long the answer shows in a live room
const CATS = { braai: '🔥 Braai', food: '🍽️ Food', slang: '💬 Slang', sport: '🏉 Sport', weather: '🌬️ Weather', sa: '🇿🇦 Mzansi' };

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const pad = (n) => String(n).padStart(2, '0');
const dayKey = (n) => `${n.getFullYear()}-${pad(n.getMonth() + 1)}-${pad(n.getDate())}`;
const today = () => dayKey(new Date());
// The days of this week (Monday up to today), or of an earlier week (back = 1 is last week, all 7 days).
const weekDays = (back = 0) => {
  const n = new Date(), mon = new Date(n.getFullYear(), n.getMonth(), n.getDate() - ((n.getDay() + 6) % 7) - 7 * back);
  return Array.from({ length: 7 }, (_, i) => new Date(mon.getFullYear(), mon.getMonth(), mon.getDate() + i)).filter((d) => d <= n).map(dayKey);
};
const getName = () => localStorage.getItem('braai:name') || '';
const setName = (n) => localStorage.setItem('braai:name', n.trim().slice(0, 20));
const isOwner = () => localStorage.getItem('braai:owner') === '1';

/* ---------- deterministic question picking ---------- */
function rng(seedStr) {
  let h = 1779033703 ^ seedStr.length;
  for (let i = 0; i < seedStr.length; i++) { h = Math.imul(h ^ seedStr.charCodeAt(i), 3432918353); h = (h << 13) | (h >>> 19); }
  let a = h >>> 0;
  return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
function shuffle(arr, seed) {
  const r = rng(seed), a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}
// Same 10 questions for everyone on a given day, no repeats until the whole bank is used.
export function dailySet(day) {
  const dayNum = Math.floor(Date.parse(`${day}T00:00:00Z`) / 864e5);
  // The bank grew from 106 to 300+ questions on 11 Dec 2026; earlier days keep the sets people already played.
  const bank = day < '2026-12-11' ? 106 : QUESTIONS.length;
  const perCycle = Math.floor(bank / DAILY_N);
  const perm = shuffle(Array.from({ length: bank }, (_, i) => i), `cycle-${Math.floor(dayNum / perCycle)}`);
  const pos = dayNum % perCycle;
  return perm.slice(pos * DAILY_N, pos * DAILY_N + DAILY_N);
}
const roomSet = (seed, n) => shuffle(QUESTIONS.map((_, i) => i), seed).slice(0, n);

// Questions this phone has already had (daily quiz or live games), newest last, so live games can skip them.
const SEEN = 'braai:seen', SEEN_MAX = 400;
const seenList = () => { try { return JSON.parse(localStorage.getItem(SEEN)) || []; } catch { return []; } };
const markSeen = (idx) => {
  if (idx == null) return;
  const l = seenList().filter((x) => x !== idx); l.push(idx);
  localStorage.setItem(SEEN, JSON.stringify(l.slice(-SEEN_MAX)));
};
const seenCode = () => seenList().map((x) => x.toString(36)).join('.');
const parseSeen = (s) => new Set(String(s || '').split('.').filter(Boolean).map((x) => parseInt(x, 36)));
// Pick n questions for a live game: ones nobody in the room has had first, then the ones the fewest players have had.
export function pickRoomSet(seed, n, seenSets) {
  const order = shuffle(QUESTIONS.map((_, i) => i), seed);
  const count = (i) => seenSets.reduce((a, set) => a + (set.has(i) ? 1 : 0), 0);
  return order.map((i, k) => [i, count(i), k]).sort((a, b) => a[1] - b[1] || a[2] - b[2]).slice(0, n).map((x) => x[0]);
}
function question(idx, seed) {
  const src = QUESTIONS[idx];
  const order = shuffle([0, 1, 2, 3], `${seed}-${idx}`);
  return { q: src.q, c: src.c, options: order.map((o) => src.a[o]), correct: order.indexOf(0) };
}
const points = (msLeft) => 50 + Math.round(50 * Math.min(1, Math.max(0, msLeft / QTIME)));
// Live rooms: everyone gets to answer; right answers score 40-90 by speed, and the fastest right answer gets +10.
const FASTEST = 10;
const roomPoints = (msLeft) => 40 + Math.round(50 * Math.min(1, Math.max(0, msLeft / QTIME)));

/* ---------- session (timers and listeners to clean up) ---------- */
let S = { timers: [], unsubs: [], room: null };
export function cleanupPlay() {
  S.timers.forEach(clearTimeout); S.timers.forEach(clearInterval);
  S.unsubs.forEach((u) => { try { u(); } catch {} });
  if (S.room) be.leaveRoom(S.room);
  S = { timers: [], unsubs: [], room: null };
}
const later = (fn, ms) => S.timers.push(setTimeout(fn, ms));

/* ---------- shared question UI ---------- */
function questionHTML({ num, total, qd, picked, reveal, deadline, now, score, footer = '' }) {
  const left = Math.max(0, deadline - now);
  const cls = (i) => {
    if (reveal) return i === qd.correct ? 'right' : i === picked ? 'wrong' : 'dim';
    return i === picked ? 'picked' : '';
  };
  return `<section class="quiz">
    <div class="qhead"><span>Question ${num}/${total}</span><span class="cat">${CATS[qd.c] || ''}</span><span>${score} pts</span></div>
    <div class="timer${reveal || picked != null ? ' stop' : ''}"><i style="animation-duration:${QTIME}ms;animation-delay:-${QTIME - left}ms"></i></div>
    <h2 class="qtext">${esc(qd.q)}</h2>
    <div class="answers">${qd.options.map((o, i) => `<button class="ans ${cls(i)}" data-ans="${i}" ${picked != null || reveal ? 'disabled' : ''}><b>${'ABCD'[i]}</b><span>${esc(o)}</span></button>`).join('')}</div>
    <div class="qfoot">${footer}</div>
  </section>`;
}

/* ---------- home ---------- */
export function renderPlay(view, args = []) {
  cleanupPlay();
  const [mode, code] = args;
  if (mode === 'daily') return dailyQuiz(view);
  if (mode === 'room' && code) return roomView(view, code.toUpperCase());
  if (mode === 'join' && code) return joinView(view, code.toUpperCase());
  return home(view);
}

function home(view) {
  const day = today();
  const mine = JSON.parse(localStorage.getItem(`braai:daily:${day}`) || 'null');
  const on = be.online();
  view.innerHTML = `
    <h1 class="page-title">Braai Quiz</h1>
    <section class="hero tone-flame static quiz-hero">
      <div class="hero-text">
        <p class="eyebrow">Daily challenge · ${new Date().toLocaleDateString('en-ZA', { weekday: 'long', day: 'numeric', month: 'short' })}</p>
        <h1>${mine ? `${mine.score} pts` : '10 questions'}</h1>
        <p class="hero-verdict">${mine ? `${mine.correct}/10 right. New questions tomorrow.` : 'Same questions for everyone today. Faster answers score more.'}</p>
        ${mine ? '' : '<a class="btn btn-dark" href="#/play/daily">Play today\'s quiz</a>'}
      </div>
      <div class="quiz-badge" aria-hidden="true">🔥</div>
    </section>
    ${on ? `<div class="board-head"><h2 class="section-title">Leaderboard</h2>
      <div class="seg" role="radiogroup" id="bTab"><button role="radio" aria-checked="true" data-b="day">Today</button><button role="radio" aria-checked="false" data-b="week">This week</button></div></div>
      <p class="board-note" id="bNote" hidden></p>
      <ol class="board" id="board"><li class="muted pad">Loading…</li></ol>` : ''}
    ${on ? `
    <h2 class="section-title">Play with friends</h2>
    <section class="card">
      <p class="muted">Playing as <b>${esc(getName() || 'you')}</b> · <a href="#/alerts">change name</a></p>
      <div class="row start">
        <span class="muted">Game</span>
        <div class="seg" role="radiogroup" id="gType"><button role="radio" aria-checked="true" data-g="quiz">🔥 Quiz</button><button role="radio" aria-checked="false" data-g="draw">✏️ Pictionary</button></div>
      </div>
      <div class="row start" id="qRow">
        <span class="muted">Questions</span>
        <div class="seg" role="radiogroup" id="qCount">${[5, 8, 10].map((n) => `<button role="radio" aria-checked="${n === 8}" data-n="${n}">${n}</button>`).join('')}</div>
      </div>
      <button class="btn btn-fire wide" id="create">Start a game</button>
      <div class="or"><span>or join one</span></div>
      <form class="add" id="joinForm"><input id="joinCode" placeholder="Room code" maxlength="4" autocapitalize="characters" autocomplete="off"><button class="btn btn-fire">Join</button></form>
      <p class="err" id="pErr"></p>
    </section>` : (isOwner() ? `<div class="note fire">Owner note: add your Firebase config in <code>js/firebase-config.js</code> to switch on the leaderboard and live rooms (see README).</div>` : '')}
  `;
  if (!on) return;
  if (!mine) be.myDaily(day).then((r) => { if (r) { localStorage.setItem(`braai:daily:${day}`, JSON.stringify({ score: r.score, correct: r.correct })); if (/^#\/play\/?$/.test(location.hash)) renderPlay(view); } }).catch(() => {});

  // Leaderboard: today's scores (live), or this week's totals (Monday to today, resets every Monday).
  let tab = 'day', dayRows = null, weekRows = null;
  const showBoard = () => {
    const el = view.querySelector('#board'); if (!el) return;
    const rows = tab === 'day' ? dayRows : weekRows, meId = be.me();
    if (!rows) { el.innerHTML = '<li class="muted pad">Loading…</li>'; return; }
    el.innerHTML = rows.length ? rows.slice(0, 25).map((r, i) => `<li class="${r.uid === meId ? 'me' : ''}"><span class="rank">${['🥇', '🥈', '🥉'][i] || i + 1}</span><span class="nm">${esc(r.name)}${tab === 'week' ? ` <small class="muted">· ${r.days} day${r.days === 1 ? '' : 's'}</small>` : ''}</span><span class="sc">${r.score}</span></li>`).join('')
      : `<li class="muted pad">${tab === 'day' ? 'No scores yet today. Be the first!' : 'No scores yet this week. Be the first!'}</li>`;
    view.querySelector('#bNote').hidden = tab !== 'week';
  };
  const loadWeek = async () => {
    try {
      const [now, last] = await Promise.all([be.weekBoard(weekDays()), be.weekBoard(weekDays(1))]);
      weekRows = now;
      const champ = last[0], note = view.querySelector('#bNote');
      if (note) note.innerHTML = `Every day's quiz score adds up. Resets on Monday.${champ ? ` 🏆 Last week's champ: <b>${esc(champ.name)}</b> (${champ.score} pts)` : ''}`;
    } catch { weekRows = []; }
    showBoard();
  };
  view.querySelectorAll('#bTab [data-b]').forEach((b) => b.onclick = () => {
    tab = b.dataset.b; view.querySelectorAll('#bTab [data-b]').forEach((x) => x.setAttribute('aria-checked', x === b));
    if (tab === 'week') loadWeek(); else showBoard();
  });
  be.watchLeaderboard(day, (rows) => { dayRows = rows; if (tab === 'day') showBoard(); })
    .then((u) => S.unsubs.push(u)).catch(() => { const el = view.querySelector('#board'); if (el) el.innerHTML = '<li class="muted pad">Leaderboard needs a connection.</li>'; });

  let n = 8;
  view.querySelectorAll('#qCount [data-n]').forEach((b) => b.onclick = () => {
    n = +b.dataset.n; view.querySelectorAll('#qCount [data-n]').forEach((x) => x.setAttribute('aria-checked', x === b));
  });
  let game = 'quiz';
  view.querySelectorAll('#gType [data-g]').forEach((b) => b.onclick = () => {
    game = b.dataset.g; view.querySelectorAll('#gType [data-g]').forEach((x) => x.setAttribute('aria-checked', x === b));
    view.querySelector('#qRow').style.display = game === 'draw' ? 'none' : '';
    view.querySelector('#create').textContent = game === 'draw' ? 'Start Pictionary' : 'Start a game';
  });
  const err = (m) => { view.querySelector('#pErr').textContent = m; };
  const needName = () => getName() || 'Braaier';
  view.querySelector('#create').onclick = async (e) => {
    const name = needName(); if (!name) return;
    e.target.disabled = true; e.target.textContent = 'Lighting the fire…';
    try { const code = await be.createRoom(name, game === 'draw' ? 15 : n, game); location.hash = `#/play/room/${code}`; }
    catch (x) { err(x.message || 'Could not start a game.'); e.target.disabled = false; e.target.textContent = game === 'draw' ? 'Start Pictionary' : 'Start a game'; }
  };
  view.querySelector('#joinForm').onsubmit = async (e) => {
    e.preventDefault();
    const name = needName(); if (!name) return;
    const code = view.querySelector('#joinCode').value.trim().toUpperCase();
    if (!/^[A-Z]{4}$/.test(code)) return err('Room codes are 4 letters.');
    try { await be.joinRoom(code, name); location.hash = `#/play/room/${code}`; }
    catch (x) { err(x.message || 'Could not join.'); }
  };
}

/* ---------- daily quiz ---------- */
function dailyQuiz(view) {
  const day = today();
  if (localStorage.getItem(`braai:daily:${day}`)) { location.hash = '#/play'; return; }
  const on = be.online();

  // Start screen: one go per account per day, checked with the server before the first question.
  view.innerHTML = `<h1 class="page-title">Daily challenge</h1>
    <section class="card">
      <p class="muted">10 questions, 15 seconds each. Faster answers score more. One go per day.</p>
      ${on ? `<p>Playing as <b>${esc(getName() || 'you')}</b> · <a href="#/alerts">change name</a></p>` : ''}
      <button class="btn btn-fire wide" id="dGo" ${on ? 'disabled' : ''}>${on ? 'Checking…' : 'Start the quiz'}</button>
      <p class="err" id="dErr"></p>
    </section>
    <a class="btn ghost wide" href="#/play">Back</a>`;
  const goBtn = view.querySelector('#dGo');
  goBtn.onclick = () => run();
  if (on) {
    be.myDaily(day).then((r) => {
      if (r) { localStorage.setItem(`braai:daily:${day}`, JSON.stringify({ score: r.score, correct: r.correct })); location.hash = '#/play'; return; }
      goBtn.disabled = false; goBtn.textContent = 'Start the quiz';
    }).catch(() => { goBtn.disabled = false; goBtn.textContent = 'Start the quiz'; view.querySelector('#dErr').textContent = 'No connection: your score may not save.'; });
  }

  const set = dailySet(day);
  let i = 0, score = 0, correct = 0;

  const show = () => {
    const qd = question(set[i], `daily-${day}`);
    markSeen(set[i]);
    const deadline = Date.now() + QTIME;
    let picked = null, done = false;
    const draw = (reveal, note = '') => {
      view.innerHTML = questionHTML({ num: i + 1, total: set.length, qd, picked, reveal, deadline, now: Date.now(), score, footer: note });
      view.querySelectorAll('[data-ans]').forEach((b) => b.onclick = () => finish(+b.dataset.ans));
    };
    const finish = (choice) => {
      if (done) return; done = true;
      picked = choice;
      const ok = choice === qd.correct;
      const pts = ok ? points(deadline - Date.now()) : 0;
      score += pts; if (ok) correct++;
      draw(true, ok ? `<span class="good">+${pts} · Lekker!</span>` : choice == null ? '<span class="bad">Time\'s up</span>' : '<span class="bad">Not quite</span>');
      later(() => { i++; i < set.length ? show() : end(); }, 1600);
    };
    draw(false);
    later(() => finish(null), QTIME);
  };

  const end = async () => {
    const result = { score, correct };
    localStorage.setItem(`braai:daily:${day}`, JSON.stringify(result));
    view.innerHTML = `<section class="hero tone-${score >= 700 ? 'blaze' : score >= 450 ? 'flame' : 'amber'} static quiz-hero">
        <div class="hero-text"><p class="eyebrow">Today's score</p><h1>${score} pts</h1>
        <p class="hero-verdict">${correct}/10 right · ${correct >= 9 ? 'Braai legend!' : correct >= 7 ? 'Proper braai master' : correct >= 5 ? 'Not bad, boet' : 'Back to the tongs'}</p></div>
        <div class="quiz-badge">${correct >= 7 ? '🏆' : '🔥'}</div></section>
      <p class="muted center" id="sub">${be.online() ? 'Saving to the leaderboard…' : ''}</p>
      <a class="btn btn-fire wide" href="#/play">See the leaderboard</a>`;
    if (!be.online()) return;
    const name = getName() || 'Braaier';
    try { await be.submitDaily(day, name, score, correct); view.querySelector('#sub').textContent = 'Saved to today\'s leaderboard.'; }
    catch { const s = view.querySelector('#sub'); if (s) s.textContent = 'Could not save your score (offline or already played today).'; }
  };
  const run = () => show();
}

/* ---------- live rooms ---------- */
function joinView(view, code) {
  const name = getName() || 'Braaier';
  if (name) {
    view.innerHTML = '<p class="empty">Joining…</p>';
    be.joinRoom(code, name).then(() => { location.hash = `#/play/room/${code}`; })
      .catch((e) => { view.innerHTML = `<p class="empty">${esc(e.message)}</p><a class="btn wide" href="#/play">Back</a>`; });
    return;
  }
  view.innerHTML = `<h1 class="page-title">Join game ${esc(code)}</h1>
    <section class="card"><form class="add" id="jf"><input id="jn" maxlength="20" placeholder="Your name" autocomplete="nickname"><button class="btn btn-fire">Join</button></form><p class="err" id="je"></p></section>`;
  view.querySelector('#jf').onsubmit = async (e) => {
    e.preventDefault();
    const n = view.querySelector('#jn').value.trim(); if (!n) return;
    setName(n);
    try { await be.joinRoom(code, n); location.hash = `#/play/room/${code}`; }
    catch (x) { view.querySelector('#je').textContent = x.message; }
  };
}

function roomView(view, code) {
  if (!be.online()) { view.innerHTML = '<p class="empty">Live games aren\'t switched on yet.</p>'; return; }
  view.innerHTML = '<p class="empty">Connecting…</p>';
  S.room = code;
  let room = null, lastKey = '', advancing = '', sharedRound = -1, pict = false, stopQuiz = false;

  const myUid = () => be.me();
  const players = () => Object.entries(room?.players || {}).map(([uid, p]) => ({ uid, ...p }));
  const ranked = () => players().sort((a, b) => (b.score || 0) - (a.score || 0));
  const meta = () => room.meta;
  const isHost = () => meta().host === myUid();
  const set = () => (Array.isArray(meta().qs) && meta().qs.length ? meta().qs : roomSet(meta().seed, meta().n));
  const qd = () => question(set()[meta().q], meta().seed);
  const ansKey = () => `${meta().round || 0}_${meta().q}`;
  const answers = () => room.answers?.[ansKey()] || {};
  // Players still in the game: online now, or answered the previous question (a phone that briefly dropped still counts).
  const inGame = () => {
    const prev = room.answers?.[`${meta().round || 0}_${meta().q - 1}`] || {};
    return players().filter((p) => p.online !== false || prev[p.uid] || answers()[p.uid]);
  };

  const shareUrl = () => `${location.origin}${location.pathname}#/play/join/${code}`;
  const share = async () => {
    const text = `Come play Braai Quiz with me! Room ${code}`;
    if (navigator.share) { try { await navigator.share({ title: 'Braai Quiz', text, url: shareUrl() }); return; } catch {} }
    window.open(`https://wa.me/?text=${encodeURIComponent(`${text}: ${shareUrl()}`)}`, '_blank');
  };

  const scoreboard = (last = {}) => `<ol class="board">${ranked().map((p, i) => `<li class="${p.uid === myUid() ? 'me' : ''}${p.online === false ? ' off' : ''}">
      <span class="rank">${['🥇', '🥈', '🥉'][i] || i + 1}</span><span class="nm">${esc(p.name)}${p.uid === meta().host ? ' <small>host</small>' : ''}</span>
      ${last[p.uid] ? `<span class="plus">+${last[p.uid]}</span>` : ''}<span class="sc">${p.score || 0}</span></li>`).join('')}</ol>`;

  // Host: score the current question when time is up, or earlier once every player still in the game has answered.
  // "Still in the game" = online now, or answered the previous question (so a phone that briefly dropped is still waited for).
  const hostTick = () => {
    if (!room || !isHost() || meta().status !== 'q') return;
    const key = `score-${ansKey()}`;
    if (advancing === key) return;
    const deadline = (meta().qAt || 0) + QTIME;
    const a = answers();
    const allIn = inGame().every((p) => a[p.uid]);
    if (!allIn && be.serverNow() < deadline + 400) return;
    advancing = key;
    const right = qd().correct, totals = {}, last = {};
    const correct = players().filter((p) => a[p.uid]?.i === right).sort((x, y) => a[x.uid].at - a[y.uid].at);
    const fastest = correct.length > 1 ? correct[0].uid : null; // a bonus only means something with a race
    for (const p of players()) {
      const ans = a[p.uid];
      const pts = ans && ans.i === right ? roomPoints(deadline - ans.at) + (p.uid === fastest ? FASTEST : 0) : 0;
      totals[p.uid] = (p.score || 0) + pts; if (pts) last[p.uid] = pts;
    }
    be.setScores(code, totals).then(() => be.setStage(code, { status: 'reveal', last, fastest }));
  };
  const hostNext = () => {
    const key = `next-${ansKey()}`;
    if (advancing === key) return;
    advancing = key;
    later(() => {
      if (!room || meta().status !== 'reveal') return;
      const nq = meta().q + 1;
      be.setStage(code, nq < meta().n ? { status: 'q', q: nq, qAt: 'now', last: null, fastest: null } : { status: 'end', last: null, fastest: null });
    }, REVEAL_MS);
  };

  const draw = () => {
    const m = meta(), me = myUid();
    if (m.status === 'lobby') {
      view.innerHTML = `<section class="lobby">
          <p class="eyebrow">Room code</p><div class="code">${code}</div>
          <button class="btn btn-fire" id="share">Invite friends</button>
          <p class="muted center">Friends open Braaicast → Play → enter <b>${code}</b>, or tap your invite link.</p>
          <p class="muted center small">Everyone answers every question. Right answers score more the quicker you are, and the fastest right answer gets a ⚡ +${FASTEST} bonus.</p>
        </section>
        <h2 class="section-title">At the fire (${players().filter((p) => p.online !== false).length})</h2>
        ${scoreboard()}
        ${isHost() ? `<button class="btn btn-fire wide" id="start">Start · ${m.n} questions</button>` : '<p class="muted center">Waiting for the host to start…</p>'}
        <a class="btn ghost wide" href="#/play">Leave</a>`;
      view.querySelector('#share').onclick = share;
      const st = view.querySelector('#start');
      if (st) st.onclick = () => {
        st.disabled = true;
        // Skip questions the players have already had (each phone shares its list when it enters the lobby).
        const seen = players().filter((p) => p.online !== false).map((p) => (p.uid === me ? new Set(seenList()) : parseSeen(p.seen)));
        be.setStage(code, { status: 'q', q: 0, qAt: 'now', qs: pickRoomSet(m.seed, m.n, seen) });
      };
      if (sharedRound !== (m.round || 0)) { sharedRound = m.round || 0; be.shareSeen(code, seenCode()).catch(() => {}); }
    } else if (m.status === 'q' || m.status === 'reveal') {
      const reveal = m.status === 'reveal';
      markSeen(set()[m.q]);
      const mineA = answers()[me];
      const inCount = Object.keys(answers()).length, total = inGame().length;
      const myScore = players().find((p) => p.uid === me)?.score || 0;
      const footer = reveal
        ? (m.last?.[me] ? `<span class="good">+${m.last[me]} · ${m.fastest === me ? '⚡ Fastest! +' + FASTEST + ' bonus' : 'Lekker!'}</span>` : `<span class="bad">${mineA ? 'Not quite' : 'Time\'s up'}</span>`) + scoreboard(m.last || {})
        : `<span class="muted">${inCount}/${total} answered</span>`;
      view.innerHTML = questionHTML({ num: m.q + 1, total: m.n, qd: qd(), picked: mineA ? mineA.i : null, reveal, deadline: (m.qAt || be.serverNow()) + QTIME, now: be.serverNow(), score: myScore, footer });
      view.querySelectorAll('[data-ans]').forEach((b) => b.onclick = () => {
        view.querySelectorAll('[data-ans]').forEach((x) => { x.disabled = true; });
        b.classList.add('picked');
        be.answer(code, ansKey(), +b.dataset.ans).catch(() => {});
      });
      if (reveal && isHost()) hostNext();
    } else if (m.status === 'end') {
      const r = ranked();
      view.innerHTML = `<section class="podium">
          <p class="eyebrow">Final scores</p>
          <div class="winner">🏆 ${esc(r[0]?.name || '')}</div>
          <p class="muted">${r[0]?.score || 0} pts · ${r[0]?.uid === me ? 'that\'s you, braai legend!' : 'braai legend of the day'}</p>
        </section>
        ${scoreboard()}
        ${isHost() ? '<button class="btn btn-fire wide" id="again">Play again</button>' : '<p class="muted center">The host can start another round.</p>'}
        <a class="btn ghost wide" href="#/play">Leave</a>`;
      const again = view.querySelector('#again');
      if (again) again.onclick = async () => {
        again.disabled = true;
        const zero = Object.fromEntries(players().map((p) => [p.uid, 0]));
        await be.setScores(code, zero);
        be.setStage(code, { status: 'lobby', q: -1, round: (m.round || 0) + 1, seed: `${code}-${Date.now()}`, last: null, qs: null });
      };
    }
  };

  be.connect().then(async () => {
    // Re-join quietly in case the page was reloaded.
    if (getName()) await be.joinRoom(code, getName()).catch(() => {});
    const unsub = await be.watchRoom(code, (r) => {
      if (!r || !r.meta) { view.innerHTML = '<p class="empty">This game has ended.</p><a class="btn wide" href="#/play">Back</a>'; return; }
      // Braai Pictionary rooms are run by draw.js.
      if (r.meta.game === 'draw') {
        if (!pict) { pict = true; S.unsubs.forEach((u) => { try { u(); } catch {} }); S.unsubs = []; stopQuiz = true;
          drawRoom(view, code, { esc, shuffle, track: (u) => S.unsubs.push(u), timer: (t) => S.timers.push(t), later }); }
        return;
      }
      if (stopQuiz) return;
      room = r;
      const m = r.meta;
      // Only redraw when something visible changes (not on every heartbeat).
      const key = JSON.stringify([m.status, m.q, m.round, m.last, Object.keys(answers()).length, players().map((p) => [p.uid, p.score, p.online, p.name])]);
      if (key !== lastKey) { lastKey = key; draw(); }
      hostTick();
    });
    if (pict) { try { unsub(); } catch {} return; }
    S.unsubs.push(unsub);
    S.timers.push(setInterval(hostTick, 500));
  }).catch(() => { view.innerHTML = '<p class="empty">Could not connect. Check your connection.</p><a class="btn wide" href="#/play">Back</a>'; });
}
