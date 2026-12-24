// Braais: players show what's on their braai (with a photo) and share recipes. Others give stars
// (1-5) and comment; anyone can report a post or comment, and the owner removes bad ones. Top Braaier of the week comes from the stars (see top.js).
import * as be from './backend.js';
import { OWNER_UID } from './config.js';
import { postStats, standings, weekStart, MIN_RATINGS } from './top.js';
import { shrinkPhoto, loadPhotos, forgetPhoto, photo } from './photo.js';
import { OPT_ICON } from './intro.js';
import { isApp, canUseCamera, canSharePhoto, sharePhoto } from './native.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const TITLE = 'What\'s on your braai?';
const BACK = '<a class="back" href="#/tips">‹ Braais</a>';
const KIND = { braai: 'On the braai', recipe: 'Recipe', tip: 'Tip' };
const svg = (d) => `<svg viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
const CAMERA = svg('<path d="M4 7.5h3.2L9 5h6l1.8 2.5H20a1.5 1.5 0 0 1 1.5 1.5v9a1.5 1.5 0 0 1-1.5 1.5H4A1.5 1.5 0 0 1 2.5 18V9A1.5 1.5 0 0 1 4 7.5Z"/><circle cx="12" cy="13" r="3.6"/>');
const PICTURE = svg('<rect x="3" y="4.5" width="18" height="15" rx="2.5"/><circle cx="8.5" cy="9.5" r="1.6"/><path d="M4 17l5-4.5 3.5 3 3-2.5 4.5 4"/>');
const BOOK = svg('<path d="M12 6.5C10 5 7 4.5 3.5 4.5v13.5c3.5 0 6.5.5 8.5 2 2-1.5 5-2 8.5-2V4.5C17 4.5 14 5 12 6.5ZM12 6.5V20"/>');
const BUBBLE = svg('<path d="M21 12a8 8 0 0 1-11.6 7.1L4 20.5l1.4-4.8A8 8 0 1 1 21 12Z"/>');
const ui = { kind: 'all', sort: 'new' };   // list filters, kept while the app is open
let data = null;                           // last tipsData()
const WHATSAPP = svg('<path d="M3.5 20.5l1.3-4.4a8.5 8.5 0 1 1 3.2 3.1Z"/><path d="M9 8.2c-.9.6-.8 2 .4 3.9 1.3 2 3.2 3.4 4.7 3.5 1 0 1.8-.7 1.9-1.6l-2-1.1-1 1c-1.2-.5-2.2-1.5-2.8-2.7l1-1-.9-2Z"/>');
const waButton = (id) => `<button type="button" class="talk wa" data-wa="${esc(id)}">${WHATSAPP}WhatsApp</button>`;

// On a phone's browser the share sheet opens, with the photo and the words (pick WhatsApp there).
// The Android app (from version 1.1) hands the photo and the words straight to WhatsApp.
// Elsewhere WhatsApp opens with the words and a link.
async function toWhatsApp(id) {
  const t = data?.tips[id];
  if (!t) return;
  const link = `${location.origin}${location.pathname}#/tips/${id}`;
  const text = `${t.kind === 'recipe' ? '📖 Braai recipe' : '🔥 On the braai'}: ${t.title}\nBy ${t.name} on Braaicast\n${link}`;
  if (t.photo && canSharePhoto()) {
    try { await sharePhoto(await photo(id), text); return; } catch {}
  }
  if (t.photo && navigator.canShare && matchMedia('(pointer: coarse)').matches) {
    try {
      const file = new File([await (await fetch(await photo(id))).blob()], 'braai.jpg', { type: 'image/jpeg' });
      if (navigator.canShare({ files: [file], text })) { await navigator.share({ files: [file], text }); return; }
    } catch (e) { if (e.name === 'AbortError') return; }
  }
  const url = `https://wa.me/?text=${encodeURIComponent(text)}`;
  if (!window.open(url, '_blank')) location.href = url;
}
const bindShare = (root) => root.querySelectorAll('[data-wa]').forEach((b) => b.onclick = async () => { b.disabled = true; try { await toWhatsApp(b.dataset.wa); } finally { b.disabled = false; } });
const blank = (kind = 'braai') => ({ kind, title: '', body: '', photo: null });
let draft = blank();

const isOwner = () => be.me() === OWNER_UID;
function ago(ts) {
  const s = Math.max(0, (Date.now() - ts) / 1000);
  if (s < 60) return 'just now';
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86400) return `${Math.floor(s / 3600)} h ago`;
  if (s < 7 * 86400) { const d = Math.floor(s / 86400); return d === 1 ? 'yesterday' : `${d} days ago`; }
  return new Date(ts).toLocaleDateString('en-ZA', { day: 'numeric', month: 'short', year: s > 300 * 86400 ? 'numeric' : undefined });
}
const stars = (avg) => `<span class="stars" style="--v:${(avg / 5) * 100}%" aria-hidden="true">★★★★★</span>`;
const ratingLine = (s) => (s.n ? `${stars(s.avg)} <b>${s.avg.toFixed(1)}</b> <span class="muted">(${s.n})</span>` : '<span class="muted">No ratings yet</span>');
const photoBox = (id, alt, cls = '') => `<span class="ph ${cls}"><img data-photo="${esc(id)}" alt="${esc(alt)}"></span>`;
const starButtons = (id, mine) => `<span class="rate-me" role="radiogroup" aria-label="Your stars">${[1, 2, 3, 4, 5].map((n) => `<button role="radio" aria-checked="${mine === n}" aria-label="${n} star${n > 1 ? 's' : ''}" data-post="${esc(id)}" data-rate="${n}" class="${n <= mine ? 'on' : ''}">★</button>`).join('')}</span>`;
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;

async function load() { data = await be.tipsData(); return data; }

export async function renderTips(view, [arg, arg2]) {
  if (!be.online()) { view.innerHTML = '<p class="empty">The braai feed needs an internet connection.</p>'; return; }
  try { await be.connect(); } catch { view.innerHTML = '<p class="empty">Sign in to see and share braais.</p>'; return; }
  if (arg === 'new') {
    if (KIND[arg2] && arg2 !== draft.kind) draft.kind = arg2;
    return renderNew(view);
  }
  if (arg) return renderPost(view, arg);
  return renderList(view);
}

/* ---------- list ---------- */
async function renderList(view) {
  if (!data) view.innerHTML = `<h1 class="page-title">${TITLE}</h1><p class="empty">Loading…</p>`;
  else draw();
  try { await load(); } catch { if (!data) { view.innerHTML = '<p class="empty">Could not load the braais. Check your connection.</p>'; return; } }
  if (location.hash.split('/')[1] !== 'tips' || location.hash.split('/')[2]) return;   // moved on meanwhile
  draw();
  if (isOwner()) drawReports(view);

  function draw() {
    const { tips, ratings, comments, top } = data;
    const bl = be.blocked();
    let list = Object.entries(tips).filter(([, t]) => !bl[t.uid]).map(([id, t]) => ({ id, ...t, s: postStats(ratings[id]), c: Object.values(comments[id] || {}).filter((c) => !bl[c.uid]).length }));
    if (ui.kind !== 'all') list = list.filter((t) => t.kind === ui.kind);
    list.sort(ui.sort === 'top' ? (a, b) => (b.s.n ? b.s.avg : 0) - (a.s.n ? a.s.avg : 0) || b.s.n - a.s.n || b.at - a.at : (a, b) => b.at - a.at);
    const week = standings(tips, ratings, weekStart()).slice(0, 5);
    const seg = (key, val, label) => `<button role="radio" aria-checked="${ui[key] === val}" data-${key}="${val}">${label}</button>`;
    const me = be.me();
    const card = (t) => {
      const mine = t.uid === me, my = ratings[t.id]?.[me] || 0, link = `#/tips/${esc(t.id)}`;
      return `<article class="card feed-card">
          <header><span class="ava" aria-hidden="true">${esc([...t.name][0]?.toUpperCase() || 'B')}</span>
            <span class="who"><b>${esc(t.name)}</b><small>${ago(t.at)}</small></span><span class="kind ${esc(t.kind)}">${KIND[t.kind] || ''}</span></header>
          <a class="feed-main" href="${link}">
            ${t.photo ? photoBox(t.id, t.title) : ''}
            <h3>${esc(t.title)}</h3>
            ${t.body ? `<p class="snip">${esc(t.body.slice(0, 140))}${t.body.length > 140 ? '…' : ''}</p>` : ''}
          </a>
          <footer>${mine ? `<span>${t.s.n ? ratingLine(t.s) : '<span class="muted">No stars yet</span>'}</span>` : `<span class="give">${starButtons(t.id, my)}${t.s.n ? `<span class="muted">${t.s.avg.toFixed(1)} (${t.s.n})</span>` : ''}</span>`}
            <span class="acts"><a class="talk" href="${link}">${BUBBLE}${t.c ? plural(t.c, 'comment') : 'Comment'}</a>${waButton(t.id)}</span></footer>
        </article>`;
    };
    const EMPTY = {
      all: ['Nothing on the braai yet', 'Show the crew what you\'re braaiing and get the fire going.'],
      braai: ['No braais yet', 'Be the first to show what\'s on yours.'],
      recipe: ['No recipes yet', 'Got a marinade or a potjie people ask about? Share it.'],
    }[ui.kind];
    view.innerHTML = `
      <h1 class="page-title">${TITLE}</h1>
      <div class="share"><a class="btn btn-fire" href="#/tips/new/braai">${CAMERA}Show your braai</a><a class="btn" href="#/tips/new/recipe">${BOOK}Share a recipe</a></div>
      ${top ? `<a class="card top-braaier" href="#/tips/${esc(top.postId)}">
        <span class="trophy" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0Z"/><path d="M17 5h3a3 3 0 0 1-3 4M7 5H4a3 3 0 0 0 3 4"/></svg></span>
        <div><p class="eyebrow">Top Braaier of last week</p><h3>${esc(top.name)}</h3>
        <p class="muted">${plural(top.points, 'star')} · best post “${esc(top.title)}”</p></div></a>` : ''}
      <div id="reports"></div>
      <div class="row filters">
        <div class="seg" role="radiogroup" aria-label="Show">${seg('kind', 'all', 'All')}${seg('kind', 'braai', 'Braais')}${seg('kind', 'recipe', 'Recipes')}</div>
        <div class="seg" role="radiogroup" aria-label="Sort">${seg('sort', 'new', 'New')}${seg('sort', 'top', 'Top')}</div>
      </div>
      ${list.length ? `<div class="tips">${list.map(card).join('')}</div>`
        : `<div class="card feed-empty">${ui.kind === 'recipe' ? BOOK : OPT_ICON.charcoal}<h3>${EMPTY[0]}</h3><p class="muted">${EMPTY[1]}</p></div>`}
      <section class="card">
        <div class="row"><h3>Top Braaier race</h3><span class="muted small">New race every Monday</span></div>
        ${week.length ? `<ol class="board">${week.map((p, i) => `<li class="${p.uid === me ? 'me' : ''}${p.eligible ? '' : ' off'}">
            <span class="rank">${i + 1}</span><span class="nm">${esc(p.name)}</span><span class="sc">${p.points}★</span></li>`).join('')}</ol>
          <p class="muted small">Stars from other players on posts shared this week. You need ${MIN_RATINGS}+ ratings to win. Posts always stay.</p>`
          : '<p class="muted">Nobody has posted this week yet. Show your braai and you\'re in the lead.</p>'}
      </section>`;
    loadPhotos(view); bindShare(view);
    view.querySelectorAll('[data-rate]').forEach((b) => b.onclick = async () => {
      const id = b.dataset.post, n = +b.dataset.rate, all = [...b.parentElement.children];
      all.forEach((x) => { x.disabled = true; x.classList.toggle('on', +x.dataset.rate <= n); });
      try { await be.rateTip(id, n); (data.ratings[id] ||= {})[me] = n; } catch { alert('Could not save your stars. Check your connection.'); }
      if (b.isConnected) { draw(); if (isOwner()) drawReports(view); }
    });
    view.querySelectorAll('[data-kind]').forEach((b) => b.onclick = () => { ui.kind = b.dataset.kind; draw(); if (isOwner()) drawReports(view); });
    view.querySelectorAll('[data-sort]').forEach((b) => b.onclick = () => { ui.sort = b.dataset.sort; draw(); if (isOwner()) drawReports(view); });
  }
}

// Owner: reported posts and comments, with Delete and Keep.
async function drawReports(view) {
  const box = view.querySelector('#reports');
  if (!box) return;
  let reports;
  try { reports = await be.tipReports(); } catch { return; }
  const items = Object.entries(reports).map(([item, by]) => {
    const [id, cid] = item.split('~');
    const t = data.tips[id], c = cid ? data.comments[id]?.[cid] : null;
    return { item, id, cid, count: Object.keys(by || {}).length, t, c, gone: !t || (cid && !c) };
  });
  if (!items.length) { box.innerHTML = ''; return; }
  box.innerHTML = `<section class="card reports"><h3>Reported (${items.length})</h3><p class="muted small">Only you see this. Delete removes it for everyone; Keep clears the report.</p>
    ${items.map((r) => `<div class="report">
      <p>${r.gone ? '<i class="muted">Already deleted</i>' : r.cid ? `Comment by <b>${esc(r.c.name)}</b>: “${esc(r.c.text.slice(0, 120))}”` : `Post by <b>${esc(r.t.name)}</b>: “${esc(r.t.title)}”`}
        <span class="muted small">· ${plural(r.count, 'report')}</span></p>
      <div class="row start">${r.gone ? '' : `<a class="btn" href="#/tips/${esc(r.id)}">Open</a><button class="btn" data-del="${esc(r.item)}">Delete</button>`}
        <button class="btn ghost" data-keep="${esc(r.item)}">${r.gone ? 'Clear' : 'Keep'}</button></div></div>`).join('')}</section>`;
  box.querySelectorAll('[data-keep]').forEach((b) => b.onclick = async () => { b.disabled = true; await be.dismissReport(b.dataset.keep).catch(() => {}); drawReports(view); });
  box.querySelectorAll('[data-del]').forEach((b) => b.onclick = async () => {
    const [id, cid] = b.dataset.del.split('~');
    if (!confirm(cid ? 'Delete this comment for everyone?' : 'Delete this post, with its ratings and comments, for everyone?')) return;
    b.disabled = true;
    try { if (cid) await be.deleteComment(id, cid, true); else await be.deleteTip(id, true); await be.dismissReport(b.dataset.del).catch(() => {}); }
    catch { alert('Could not delete it. Check your connection and try again.'); }
    renderList(view);
  });
}

/* ---------- new post ---------- */
// What they already told us about today's braai (the plan, or the log they've just saved).
function todaysFood() {
  try {
    const logged = sessionStorage.getItem('braai:share');
    if (logged) return logged.slice(0, 80);
    const p = JSON.parse(localStorage.getItem(`braai:plan:${new Date().toLocaleDateString('en-CA')}`) || 'null');
    if (!p || p.plan === 'no') return '';
    return ['meat', 'sides', 'starters'].flatMap((q) => Object.values(p.other?.[q] || {})).join(', ').slice(0, 80);
  } catch { return ''; }
}

function renderNew(view) {
  const recipe = draft.kind === 'recipe';
  if (!recipe && !draft.title) draft.title = todaysFood();
  // The Android app can only open the gallery for now (the camera needs a new Play release).
  const phone = matchMedia('(pointer: coarse)').matches && (!isApp() || canUseCamera());
  view.innerHTML = `
    ${BACK}
    <h1 class="page-title">${recipe ? 'Share a recipe' : 'Show your braai'}</h1>
    <form class="card tip-form" id="tipForm">
      <div class="seg" role="radiogroup" aria-label="Kind">
        <button type="button" role="radio" data-k="braai" aria-checked="${!recipe}">My braai</button>
        <button type="button" role="radio" data-k="recipe" aria-checked="${recipe}">Recipe</button>
      </div>
      <div class="photo-pick" id="pick">${draft.photo
        ? '<span class="ph ready"><img id="pImg" alt="Your photo"></span><button type="button" class="link" id="pDel">Remove photo</button>'
        : `<p>${recipe ? 'Add a photo (optional)' : 'Add a photo of your braai'}</p><div class="photo-btns">
          ${phone ? `<label class="btn">${CAMERA}Take photo<input type="file" accept="image/*" capture="environment"></label>` : ''}
          <label class="btn">${PICTURE}Choose photo<input type="file" accept="image/*"></label></div>`}</div>
      <p class="err" id="pErr" role="alert"></p>
      <label class="field">${recipe ? 'Name of the recipe' : 'What\'s on the braai?'}<input id="tTitle" maxlength="80" required placeholder="${recipe ? 'e.g. Ouma\'s peri-peri chicken' : 'e.g. boerewors, lamb chops and braaibroodjies'}" value="${esc(draft.title)}"></label>
      <label class="field">${recipe ? 'Ingredients and method' : 'Say something about it (optional)'}
        <textarea id="tBody" rows="${recipe ? 9 : 3}" maxlength="3000" ${recipe ? 'required' : ''} placeholder="${recipe ? 'What you need…\n\nHow to make it…' : 'Who\'s coming, what\'s the secret, how\'s the fire?'}">${esc(draft.body)}</textarea></label>
      <p class="muted small">Everyone on Braaicast can see your post, with your name, and share it on WhatsApp. Ask before you show other people's faces. No rude stuff and no adverts: those posts get removed.</p>
      <button class="btn btn-fire wide" id="tPost">Post it</button>
    </form>`;
  const f = view.querySelector('#tipForm'), title = f.querySelector('#tTitle'), body = f.querySelector('#tBody'), pErr = f.querySelector('#pErr');
  if (draft.photo) f.querySelector('#pImg').src = draft.photo;
  f.querySelectorAll('[data-k]').forEach((b) => b.onclick = () => { draft.kind = b.dataset.k; renderNew(view); });
  title.oninput = () => { draft.title = title.value; };
  body.oninput = () => { draft.body = body.value; };
  f.querySelectorAll('input[type=file]').forEach((inp) => inp.onchange = async () => {
    const file = inp.files?.[0];
    if (!file) return;
    pErr.textContent = '';
    f.querySelector('#pick p').textContent = 'Getting your photo ready…';
    try { draft.photo = await shrinkPhoto(file); if (f.isConnected) renderNew(view); }
    catch { f.querySelector('#pick p').textContent = 'Add a photo'; pErr.textContent = 'That photo could not be used. Try another one (JPG or PNG).'; inp.value = ''; }
  });
  f.querySelector('#pDel')?.addEventListener('click', () => { draft.photo = null; renderNew(view); });
  f.onsubmit = async (e) => {
    e.preventDefault();
    const t = title.value.trim().replace(/\s+/g, ' '), b = body.value.trim();
    if (t.length < 3) return alert('Write at least 3 letters about what it is.');
    if (recipe && b.length < 10) return alert('Write a little more (at least 10 letters).');
    const btn = f.querySelector('#tPost'); btn.disabled = true; btn.textContent = 'Posting…';
    try {
      const id = await be.addTip(draft.kind, t, b, draft.photo);
      draft = blank(); data = null; ui.kind = 'all'; ui.sort = 'new';
      try { sessionStorage.removeItem('braai:share'); } catch {}
      location.hash = `#/tips/${id}`;
    } catch { btn.disabled = false; btn.textContent = 'Post it'; alert('Could not post it. Check your connection and try again.'); }
  };
}

/* ---------- one post ---------- */
async function renderPost(view, id) {
  if (!data?.tips[id]) {
    view.innerHTML = BACK + '<p class="empty">Loading…</p>';
    try { await load(); } catch { view.innerHTML = BACK + '<p class="empty">Could not load this post. Check your connection.</p>'; return; }
  }
  if (location.hash.split('/')[2] !== id) return;
  const t = data.tips[id];
  if (!t) { view.innerHTML = BACK + '<p class="empty">This post has been removed.</p>'; return; }
  const me = be.me(), mine = t.uid === me, owner = isOwner();
  const rs = data.ratings[id] || {}, s = postStats(rs), myStars = rs[me] || 0;
  const bl = be.blocked();
  if (bl[t.uid] && !owner) {
    view.innerHTML = `${BACK}<section class="card"><p>You blocked <b>${esc(t.name)}</b>, so their posts and comments are hidden.</p>
      <button class="btn ghost" id="unblock">Unblock ${esc(t.name)}</button></section>`;
    view.querySelector('#unblock').onclick = async (e) => { e.target.disabled = true; try { await be.unblockUser(t.uid); } catch { alert('Could not unblock. Check your connection.'); } renderPost(view, id); };
    return;
  }
  const all = Object.entries(data.comments[id] || {}).map(([cid, c]) => ({ cid, ...c })).sort((a, b) => a.at - b.at);
  const cs = all.filter((c) => !bl[c.uid]), hidden = all.length - cs.length;
  const blockBtn = (uid, name) => (uid && uid !== me && uid !== OWNER_UID ? `<button class="link" data-block="${esc(uid)}" data-name="${esc(name)}">Block</button>` : '');
  view.innerHTML = `
    ${BACK}
    <article class="card post">
      ${t.photo ? photoBox(id, t.title, 'full') : ''}
      <span class="kind ${esc(t.kind)}">${KIND[t.kind] || ''}</span>
      <h1>${esc(t.title)}</h1>
      <p class="muted small">${esc(t.name)} · ${ago(t.at)}</p>
      ${t.body ? `<div class="post-body">${esc(t.body)}</div>` : ''}
      <div class="rate">
        <div>${ratingLine(s)}</div>
        ${mine ? '<p class="muted small">Other players rate your post. Their stars count for Top Braaier.</p>'
          : `<div>${starButtons(id, myStars)}</div>
            <p class="muted small">${myStars ? `You gave it ${myStars}. Tap again to change.` : 'Tap the stars to rate it.'}</p>`}
      </div>
      <div class="row start post-actions">
        <button type="button" class="btn wa-btn" data-wa="${esc(id)}">${WHATSAPP}WhatsApp</button>
        ${mine || owner ? '<button class="btn ghost" id="delPost">Delete</button>' : ''}
        ${mine ? '' : '<button class="btn ghost" id="repPost">Report</button>'}
        ${mine || t.uid === OWNER_UID ? '' : `<button class="btn ghost" data-block="${esc(t.uid)}" data-name="${esc(t.name)}">Block ${esc(t.name)}</button>`}
      </div>
    </article>
    <h2 class="section-title">Comments${cs.length ? ` (${cs.length})` : ''}</h2>
    <div class="comments">${cs.map((c) => `
      <div class="comment"><p><b>${esc(c.name)}</b> <span class="muted small">${ago(c.at)}</span></p><p class="ctext">${esc(c.text)}</p>
        <div class="c-actions">${c.uid === me || owner ? `<button class="link" data-cdel="${c.cid}">Delete</button>` : ''}${c.uid !== me ? `<button class="link" data-crep="${c.cid}">Report</button>` : ''}${blockBtn(c.uid, c.name)}</div></div>`).join('') || (hidden ? '' : '<p class="muted">No comments yet.</p>')}
      ${hidden ? `<p class="muted small">${plural(hidden, 'comment')} hidden from people you blocked.</p>` : ''}</div>
    <form class="add" id="cForm"><input id="cIn" maxlength="500" placeholder="Add a comment…" autocomplete="off" enterkeyhint="send"><button class="btn btn-fire" aria-label="Post comment">➤</button></form>`;

  loadPhotos(view); bindShare(view);
  const again = async () => { try { await load(); } catch {} renderPost(view, id); };
  view.querySelectorAll('[data-rate]').forEach((b) => b.onclick = async () => {
    const n = +b.dataset.rate;
    view.querySelectorAll('[data-rate]').forEach((x) => { x.disabled = true; x.classList.toggle('on', +x.dataset.rate <= n); });
    try { await be.rateTip(id, n); } catch { alert('Could not save your rating. Check your connection.'); }
    again();
  });
  view.querySelector('#delPost')?.addEventListener('click', async () => {
    if (!confirm('Delete this post, with its photo, stars and comments?')) return;
    try { await be.deleteTip(id, owner && !mine); forgetPhoto(id); data = null; location.hash = '#/tips'; }
    catch { alert('Could not delete it. Check your connection and try again.'); }
  });
  view.querySelector('#repPost')?.addEventListener('click', async (e) => {
    if (!confirm('Report this post to Braaicast? We\'ll check it and remove it if it breaks the rules.')) return;
    e.target.disabled = true;
    try { await be.reportItem(id); e.target.textContent = 'Reported, thanks'; } catch { e.target.disabled = false; alert('Could not send the report. Check your connection.'); }
  });
  view.querySelectorAll('[data-cdel]').forEach((b) => b.onclick = async () => {
    if (!confirm('Delete this comment?')) return;
    try { await be.deleteComment(id, b.dataset.cdel, owner); } catch { alert('Could not delete it. Check your connection.'); }
    again();
  });
  view.querySelectorAll('[data-crep]').forEach((b) => b.onclick = async () => {
    if (!confirm('Report this comment to Braaicast?')) return;
    b.disabled = true;
    try { await be.reportItem(`${id}~${b.dataset.crep}`); b.textContent = 'Reported'; } catch { b.disabled = false; alert('Could not send the report. Check your connection.'); }
  });
  view.querySelectorAll('[data-block]').forEach((b) => b.onclick = async () => {
    const name = b.dataset.name;
    if (!confirm(`Block ${name}? You won't see their posts or comments any more. They won't be told. You can unblock them in Settings.`)) return;
    b.disabled = true;
    try { await be.blockUser(b.dataset.block, name); } catch { b.disabled = false; alert('Could not block them. Check your connection.'); return; }
    if (b.dataset.block === t.uid) { location.hash = '#/tips'; return; }
    renderPost(view, id);
  });
  const f = view.querySelector('#cForm');
  f.onsubmit = async (e) => {
    e.preventDefault();
    const inp = f.querySelector('#cIn'), text = inp.value.trim();
    if (!text) return;
    inp.disabled = true;
    try { await be.addComment(id, text.slice(0, 500)); inp.value = ''; await again(); window.scrollTo(0, document.body.scrollHeight); }
    catch { inp.disabled = false; alert('Could not post your comment. Check your connection.'); }
  };
}
