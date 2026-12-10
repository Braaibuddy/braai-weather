// Braai Pictionary: one player draws a braai word with their finger, everyone else picks it from four options.
// Runs in a live room (rooms/{code}, meta.game = 'draw'); strokes stream through sketch/{code}/{turn}.
import { WORDS } from './draw-words.js';
import * as be from './backend.js';

const TURN_MS = 60000;      // drawing time per turn
const EACH = 5;             // drawings per player, taking turns
const GONE_GRACE = 20000;   // a drawer who drops out gets this long to come back before their turn is skipped
const REVEAL_MS = 5000;     // how long the answer shows
const FASTEST = 10;         // bonus for the quickest right guess (when 2+ get it right)
const DRAWER_PER = 20;      // drawer earns this per player who guesses right…
const DRAWER_MAX = 5;       // …for up to this many players (keeps a turn under 100 points)
const COLORS = ['#1c1412', '#ef3e23', '#8a4b22', '#2f9e55', '#2b7fd6', '#f2b705'];
const SIZES = [8, 18, 40];  // line widths, in thousandths of the canvas width
const BG = '#fffaf1';

const guessPoints = (msLeft) => 40 + Math.round(50 * Math.min(1, Math.max(0, msLeft / TURN_MS)));

export function drawRoom(view, code, { esc, shuffle, track, timer, later }) {
  let room = null, lastKey = '', layoutKey = '', advancing = '', stopStrokes = null;
  let strokes = [], canvas = null, cx = null, color = 0, size = 1;

  const me = () => be.me();
  const meta = () => room.meta;
  const players = () => Object.entries(room?.players || {}).map(([uid, p]) => ({ uid, ...p }));
  const ranked = () => players().sort((a, b) => (b.score || 0) - (a.score || 0));
  const nameOf = (uid) => players().find((p) => p.uid === uid)?.name || 'Someone';
  const isHost = () => meta().host === me();
  const turnKey = () => `${meta().round || 0}_${meta().t || 0}`;
  const ansKey = () => `d${turnKey()}`;
  const answers = () => room.answers?.[ansKey()] || {};
  const drawer = () => meta().drawer;
  const order = () => meta().order || [];
  const totalTurns = () => order().length * EACH;
  const drawerOf = (t) => order()[t % Math.max(1, order().length)];
  const iDraw = () => drawer() === me();
  // Players still in the game: online, or already guessed this turn.
  const guessers = () => players().filter((p) => p.uid !== drawer() && (p.online !== false || answers()[p.uid]));

  // The word and the four options for a turn are worked out the same way on every phone.
  const wordIdx = () => { const order = shuffle(WORDS.map((_, i) => i), meta().seed); return order[(meta().t || 0) % order.length]; };
  const options = () => {
    const w = wordIdx();
    const others = shuffle(WORDS.map((_, i) => i).filter((i) => i !== w), `${meta().seed}-x-${meta().t}`).slice(0, 3);
    return shuffle([w, ...others], `${meta().seed}-o-${meta().t}`);
  };

  const shareUrl = () => `${location.origin}${location.pathname}#/play/join/${code}`;
  const share = async () => {
    const text = `Come play Braai Pictionary with me! Room ${code}`;
    if (navigator.share) { try { await navigator.share({ title: 'Braai Pictionary', text, url: shareUrl() }); return; } catch {} }
    window.open(`https://wa.me/?text=${encodeURIComponent(`${text}: ${shareUrl()}`)}`, '_blank');
  };
  const scoreboard = (last = {}) => `<ol class="board">${ranked().map((p, i) => `<li class="${p.uid === me() ? 'me' : ''}${p.online === false ? ' off' : ''}">
      <span class="rank">${['🥇', '🥈', '🥉'][i] || i + 1}</span><span class="nm">${esc(p.name)}${p.uid === meta().host ? ' <small>host</small>' : ''}</span>
      ${last[p.uid] ? `<span class="plus">+${last[p.uid]}</span>` : ''}<span class="sc">${p.score || 0}</span></li>`).join('')}</ol>`;

  /* ---------- canvas ---------- */
  const paint = (s) => {
    if (!cx) return;
    const W = canvas.width;
    if (s.clear) { cx.fillStyle = BG; cx.fillRect(0, 0, W, W); return; }
    const pts = String(s.p || '').split(' ').map((xy) => xy.split(',').map((v) => (+v / 1000) * W));
    if (!pts.length || pts[0].length < 2) return;
    cx.strokeStyle = cx.fillStyle = COLORS[s.c] || COLORS[0];
    cx.lineWidth = Math.max(1, (s.w / 1000) * W); cx.lineCap = 'round'; cx.lineJoin = 'round';
    if (pts.length === 1) { cx.beginPath(); cx.arc(pts[0][0], pts[0][1], cx.lineWidth / 2, 0, Math.PI * 2); cx.fill(); return; }
    cx.beginPath(); cx.moveTo(pts[0][0], pts[0][1]);
    for (const [x, y] of pts.slice(1)) cx.lineTo(x, y);
    cx.stroke();
  };
  const sizeCanvas = () => {
    if (!canvas) return;
    const w = Math.round(canvas.getBoundingClientRect().width * (window.devicePixelRatio || 1));
    if (!w || canvas.width === w) return;
    canvas.width = canvas.height = w; cx = canvas.getContext('2d');
    cx.fillStyle = BG; cx.fillRect(0, 0, w, w);
    strokes.forEach(paint);
  };
  let gen = 0;
  const listenStrokes = () => {
    stopStrokes?.(); stopStrokes = null; strokes = [];
    const mine = ++gen;   // late strokes from an earlier turn or canvas are ignored
    be.watchStrokes(code, turnKey(), (s) => { if (!s || mine !== gen) return; strokes.push(s); paint(s); })
      .then((u) => { if (mine !== gen) { u(); return; } stopStrokes = u; track(u); }).catch(() => {});
  };

  // The drawer's finger: draw locally straight away, and send the line in short pieces so others see it appear live.
  const enableDrawing = () => {
    let seg = null, last = null, flushT = null;
    const pt = (e) => { const r = canvas.getBoundingClientRect(); return [Math.round(((e.clientX - r.left) / r.width) * 1000), Math.round(((e.clientY - r.top) / r.height) * 1000)]; };
    const send = () => {
      if (!seg || !seg.length) return;
      const s = { c: color, w: SIZES[size], p: seg.map((p) => p.join(',')).join(' ') };
      be.addStroke(code, turnKey(), s).catch(() => {});
      seg = [last];
    };
    canvas.onpointerdown = (e) => {
      canvas.setPointerCapture(e.pointerId);
      last = pt(e); seg = [last];
      paint({ c: color, w: SIZES[size], p: last.join(',') });
      flushT = setInterval(send, 150); timer(flushT);
    };
    canvas.onpointermove = (e) => {
      if (!seg) return;
      const p = pt(e);
      if (Math.hypot(p[0] - last[0], p[1] - last[1]) < 4) return;
      paint({ c: color, w: SIZES[size], p: `${last.join(',')} ${p.join(',')}` });
      last = p; seg.push(p);
    };
    canvas.onpointerup = canvas.onpointercancel = () => {
      if (!seg) return;
      clearInterval(flushT);
      send();
      seg = null;
    };
  };

  /* ---------- host: end turns and move on ---------- */
  const hostTick = () => {
    if (!room || !isHost() || meta().status !== 'draw') return;
    const key = `score-${turnKey()}`;
    if (advancing === key) return;
    const deadline = (meta().qAt || 0) + TURN_MS;
    const a = answers(), g = guessers();
    const allIn = g.length > 0 && g.every((p) => a[p.uid]);
    // A phone that drops its connection for a moment shows as offline: give it time before skipping the turn.
    const drawerGone = players().find((p) => p.uid === drawer())?.online === false && be.serverNow() > (meta().qAt || 0) + GONE_GRACE;
    if (!allIn && !drawerGone && be.serverNow() < deadline + 400) return;
    advancing = key;
    const right = options().indexOf(wordIdx());
    const correct = players().filter((p) => p.uid !== drawer() && a[p.uid]?.i === right).sort((x, y) => a[x.uid].at - a[y.uid].at);
    const fastest = correct.length > 1 ? correct[0].uid : null;
    const totals = {}, last = {};
    for (const p of players()) {
      let pts = 0;
      if (p.uid === drawer()) pts = DRAWER_PER * Math.min(correct.length, DRAWER_MAX);
      else if (a[p.uid]?.i === right) pts = guessPoints(deadline - a[p.uid].at) + (p.uid === fastest ? FASTEST : 0);
      totals[p.uid] = (p.score || 0) + pts; if (pts) last[p.uid] = pts;
    }
    be.setScores(code, totals).then(() => be.setStage(code, { status: 'reveal', last, fastest }));
  };
  const hostNext = () => {
    const key = `next-${turnKey()}`;
    if (advancing === key) return;
    advancing = key;
    const done = turnKey();
    later(() => {
      if (!room || meta().status !== 'reveal') return;
      be.clearSketch(code, done).catch(() => {});
      const nt = (meta().t || 0) + 1;
      be.setStage(code, nt < totalTurns()
        ? { status: 'draw', t: nt, drawer: drawerOf(nt), qAt: 'now', last: null, fastest: null }
        : { status: 'end', drawer: null, last: null, fastest: null });
    }, REVEAL_MS);
  };

  /* ---------- screens ---------- */
  const lobby = () => {
    const m = meta(), online = players().filter((p) => p.online !== false);
    view.innerHTML = `<section class="lobby">
        <p class="eyebrow">✏️ Braai Pictionary · room code</p><div class="code">${code}</div>
        <button class="btn btn-fire" id="share">Invite friends</button>
        <p class="muted center">Friends open Braaicast → Play → enter <b>${code}</b>, or tap your invite link.</p>
        <p class="muted center small">Everyone draws ${EACH} braai words, taking turns, 60 seconds each. The rest pick the word from 4 options: quicker right guesses score more, and the drawer scores for every right guess.</p>
      </section>
      <h2 class="section-title">At the fire (${online.length})</h2>
      ${scoreboard()}
      ${isHost() ? (online.length >= 2 ? `<button class="btn btn-fire wide" id="start">Start · ${EACH} drawings each</button>` : '<p class="muted center">Waiting for at least one friend to join…</p>') : '<p class="muted center">Waiting for the host to start…</p>'}
      <a class="btn ghost wide" href="#/play">Leave</a>`;
    view.querySelector('#share').onclick = share;
    const st = view.querySelector('#start');
    if (st) st.onclick = () => {
      st.disabled = true;
      const ord = online.sort((a, b) => (a.joined || 0) - (b.joined || 0)).slice(0, 10).map((p) => p.uid);
      be.setStage(code, { status: 'draw', t: 0, n: EACH, order: ord, drawer: ord[0], qAt: 'now', last: null, fastest: null, seed: m.seed || `${code}-${Date.now()}` });
    };
  };

  const turnLayout = () => {
    const m = meta();
    view.innerHTML = `<section class="quiz pict">
        <div class="qhead"><span>Drawing ${(m.t || 0) + 1}/${totalTurns()}</span><span class="cat">✏️ ${esc(iDraw() ? 'Your turn to draw' : `${nameOf(drawer())} is drawing`)}</span><span id="pScore"></span></div>
        <div class="timer" id="pTimer"></div>
        <div class="p-word" id="pWord"></div>
        <div class="p-canvas"><canvas id="pCanvas" aria-label="Drawing"></canvas></div>
        <div id="pTools"></div>
        <div class="answers two" id="pOpts"></div>
        <div class="qfoot" id="pFoot"></div>
      </section>`;
    canvas = view.querySelector('#pCanvas'); cx = null; strokes = [];
    sizeCanvas(); listenStrokes();
    if (iDraw() && m.status === 'draw') {
      enableDrawing();
      const tools = view.querySelector('#pTools');
      tools.innerHTML = `<div class="p-tools">
          <div class="p-colors">${COLORS.map((c, i) => `<button class="sw${i === color ? ' on' : ''}" data-c="${i}" style="--sw:${c}" aria-label="Colour ${i + 1}"></button>`).join('')}</div>
          <div class="p-sizes">${SIZES.map((s, i) => `<button class="sz${i === size ? ' on' : ''}" data-s="${i}" aria-label="Brush ${['thin', 'medium', 'thick'][i]}"><i style="--d:${6 + i * 6}px"></i></button>`).join('')}</div>
          <button class="btn ghost small" id="pClear">Clear</button>
        </div>`;
      tools.querySelectorAll('[data-c]').forEach((b) => b.onclick = () => { color = +b.dataset.c; tools.querySelectorAll('[data-c]').forEach((x) => x.classList.toggle('on', x === b)); });
      tools.querySelectorAll('[data-s]').forEach((b) => b.onclick = () => { size = +b.dataset.s; tools.querySelectorAll('[data-s]').forEach((x) => x.classList.toggle('on', x === b)); });
      tools.querySelector('#pClear').onclick = () => { paint({ clear: true }); be.addStroke(code, turnKey(), { clear: true }).catch(() => {}); };
    }
  };

  const turnUpdate = () => {
    const m = meta(), reveal = m.status === 'reveal', a = answers(), mine = a[me()];
    const opts = options(), right = opts.indexOf(wordIdx());
    const myScore = players().find((p) => p.uid === me())?.score || 0;
    view.querySelector('#pScore').textContent = `${myScore} pts`;
    const left = Math.max(0, (m.qAt || be.serverNow()) + TURN_MS - be.serverNow());
    view.querySelector('#pTimer').innerHTML = reveal ? '' : `<i style="animation-duration:${TURN_MS}ms;animation-delay:-${TURN_MS - left}ms"></i>`;
    view.querySelector('#pTimer').classList.toggle('stop', reveal);
    view.querySelector('#pWord').innerHTML = reveal ? `It was <b>${esc(WORDS[wordIdx()])}</b>`
      : iDraw() ? `Draw: <b>${esc(WORDS[wordIdx()])}</b>` : 'What are they drawing?';
    if (reveal) { const t = view.querySelector('#pTools'); if (t) t.innerHTML = ''; if (canvas) canvas.onpointerdown = null; }
    const el = view.querySelector('#pOpts');
    if (!iDraw() || reveal) {
      const cls = (i) => reveal ? (i === right ? 'right' : mine && i === mine.i ? 'wrong' : 'dim') : (mine && i === mine.i ? 'picked' : '');
      el.innerHTML = opts.map((w, i) => `<button class="ans ${cls(i)}" data-ans="${i}" ${mine || reveal || iDraw() ? 'disabled' : ''}><span>${esc(WORDS[w])}</span></button>`).join('');
      el.querySelectorAll('[data-ans]').forEach((b) => b.onclick = () => {
        el.querySelectorAll('[data-ans]').forEach((x) => { x.disabled = true; });
        b.classList.add('picked');
        be.answer(code, ansKey(), +b.dataset.ans).catch(() => {});
      });
    } else el.innerHTML = '';
    const g = guessers(), inCount = g.filter((p) => a[p.uid]).length;
    let foot;
    if (reveal) {
      const got = m.last?.[me()];
      foot = (iDraw() ? (got ? `<span class="good">+${got} · ${got / DRAWER_PER} got your drawing!</span>` : '<span class="bad">Nobody got it this time</span>')
        : got ? `<span class="good">+${got} · ${m.fastest === me() ? `⚡ Fastest! +${FASTEST} bonus` : 'Lekker!'}</span>` : `<span class="bad">${mine ? 'Not quite' : 'Time\'s up'}</span>`) + scoreboard(m.last || {});
    } else foot = `<span class="muted">${inCount}/${g.length} guessed</span>`;
    view.querySelector('#pFoot').innerHTML = foot;
  };

  const end = () => {
    const r = ranked();
    view.innerHTML = `<section class="podium">
        <p class="eyebrow">✏️ Braai Pictionary · final scores</p>
        <div class="winner">🏆 ${esc(r[0]?.name || '')}</div>
        <p class="muted">${r[0]?.score || 0} pts · ${r[0]?.uid === me() ? 'that\'s you, braai Picasso!' : 'braai Picasso of the day'}</p>
      </section>
      ${scoreboard()}
      ${isHost() ? '<button class="btn btn-fire wide" id="again">Play again</button>' : '<p class="muted center">The host can start another round.</p>'}
      <a class="btn ghost wide" href="#/play">Leave</a>`;
    const again = view.querySelector('#again');
    if (again) again.onclick = async () => {
      again.disabled = true;
      await be.setScores(code, Object.fromEntries(players().map((p) => [p.uid, 0])));
      be.setStage(code, { status: 'lobby', t: 0, round: (meta().round || 0) + 1, seed: `${code}-${Date.now()}`, drawer: null, order: null, last: null, fastest: null });
    };
  };

  const render = () => {
    const m = meta();
    if (m.status === 'lobby') { layoutKey = ''; gen++; stopStrokes?.(); return lobby(); }
    if (m.status === 'end') { layoutKey = ''; gen++; stopStrokes?.(); return end(); }
    // Keep the canvas between updates in a turn; rebuild only for a new turn or when the drawing stops (reveal).
    const lk = `${turnKey()}-${m.status === 'reveal' && iDraw() ? 'r' : 'd'}`;
    if (lk !== layoutKey || !view.querySelector('#pCanvas')) { layoutKey = lk; turnLayout(); }
    turnUpdate();
    if (m.status === 'reveal' && isHost()) hostNext();
  };

  const onResize = () => sizeCanvas();
  addEventListener('resize', onResize);
  track(() => removeEventListener('resize', onResize));

  be.watchRoom(code, (r) => {
    if (!r || !r.meta) { view.innerHTML = '<p class="empty">This game has ended.</p><a class="btn wide" href="#/play">Back</a>'; return; }
    room = r;
    const m = r.meta;
    const key = JSON.stringify([m.status, m.t, m.round, m.drawer, m.last, Object.keys(answers()).length, players().map((p) => [p.uid, p.score, p.online, p.name])]);
    if (key !== lastKey) { lastKey = key; render(); }
    hostTick();
  }).then((u) => track(u)).catch(() => { view.innerHTML = '<p class="empty">Could not connect. Check your connection.</p><a class="btn wide" href="#/play">Back</a>'; });
  timer(setInterval(hostTick, 500));
}
