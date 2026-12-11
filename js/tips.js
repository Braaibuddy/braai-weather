// Braai tips & recipes: players post, rate (1-5 stars) and comment; anyone can report a post or
// comment, and the owner removes bad ones. Top Braaier of the week comes from the stars (see top.js).
import * as be from './backend.js';
import { OWNER_UID } from './config.js';
import { postStats, standings, weekStart, MIN_RATINGS } from './top.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const KIND = { tip: '💡 Tip', recipe: '🍖 Recipe' };
const ui = { kind: 'all', sort: 'new' };   // list filters, kept while the app is open
let data = null;                           // last tipsData()
let draft = { kind: 'tip', title: '', body: '' };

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
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;

async function load() { data = await be.tipsData(); return data; }

export async function renderTips(view, [arg]) {
  if (!be.online()) { view.innerHTML = '<p class="empty">Braai tips need an internet connection.</p>'; return; }
  try { await be.connect(); } catch { view.innerHTML = '<p class="empty">Sign in to read and share braai tips.</p>'; return; }
  if (arg === 'new') return renderNew(view);
  if (arg) return renderPost(view, arg);
  return renderList(view);
}

/* ---------- list ---------- */
async function renderList(view) {
  if (!data) view.innerHTML = '<h1 class="page-title">Braai tips</h1><p class="empty">Loading…</p>';
  else draw();
  try { await load(); } catch { if (!data) { view.innerHTML = '<p class="empty">Could not load braai tips. Check your connection.</p>'; return; } }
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
    view.innerHTML = `
      <h1 class="page-title">Braai tips</h1>
      ${top ? `<a class="card top-braaier" href="#/tips/${esc(top.postId)}">
        <span class="trophy" aria-hidden="true">🏆</span>
        <div><p class="eyebrow">Top Braaier of last week</p><h3>${esc(top.name)}</h3>
        <p class="muted">${plural(top.points, 'star')} · best post “${esc(top.title)}”</p></div></a>` : ''}
      <section class="card">
        <div class="row"><h3>This week's race</h3><span class="muted small">Resets Monday</span></div>
        ${week.length ? `<ol class="board">${week.map((p, i) => `<li class="${p.uid === be.me() ? 'me' : ''}${p.eligible ? '' : ' off'}">
            <span class="rank">${i + 1}</span><span class="nm">${esc(p.name)}</span><span class="sc">${p.points}★</span></li>`).join('')}</ol>
          <p class="muted small">Stars from other players on posts shared this week. You need ${MIN_RATINGS}+ ratings to win.</p>`
          : '<p class="muted">Nobody has posted this week yet. Share a tip and you\'re in the lead.</p>'}
      </section>
      <a class="btn btn-fire wide" href="#/tips/new">+ Share a tip or recipe</a>
      <div id="reports"></div>
      <div class="row filters">
        <div class="seg" role="radiogroup" aria-label="Show">${seg('kind', 'all', 'All')}${seg('kind', 'tip', 'Tips')}${seg('kind', 'recipe', 'Recipes')}</div>
        <div class="seg" role="radiogroup" aria-label="Sort">${seg('sort', 'new', 'New')}${seg('sort', 'top', 'Top')}</div>
      </div>
      ${list.length ? `<div class="tips">${list.map((t) => `
        <a class="card tip-card" href="#/tips/${t.id}">
          <span class="kind ${t.kind}">${KIND[t.kind] || ''}</span>
          <h3>${esc(t.title)}</h3>
          <p class="snip">${esc(t.body.slice(0, 140))}${t.body.length > 140 ? '…' : ''}</p>
          <div class="meta"><span>${esc(t.name)} · ${ago(t.at)}</span><span>${ratingLine(t.s)}${t.c ? ` · 💬 ${t.c}` : ''}</span></div>
        </a>`).join('')}</div>`
        : `<p class="empty">${Object.keys(tips).length ? 'Nothing here yet.' : 'No tips yet. Be the first to share one! 🔥'}</p>`}`;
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
  box.innerHTML = `<section class="card reports"><h3>🚩 Reported (${items.length})</h3><p class="muted small">Only you see this. Delete removes it for everyone; Keep clears the report.</p>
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
function renderNew(view) {
  view.innerHTML = `
    <a class="back" href="#/tips">‹ Braai tips</a>
    <h1 class="page-title">Share with the braai crew</h1>
    <form class="card tip-form" id="tipForm">
      <div class="seg" role="radiogroup" aria-label="Kind">
        <button type="button" role="radio" data-k="tip" aria-checked="${draft.kind === 'tip'}">💡 Tip or trick</button>
        <button type="button" role="radio" data-k="recipe" aria-checked="${draft.kind === 'recipe'}">🍖 Recipe</button>
      </div>
      <label class="field">Title<input id="tTitle" maxlength="80" required placeholder="${draft.kind === 'recipe' ? 'Your best kept secret' : 'Show us what you got!'}" value="${esc(draft.title)}"></label>
      <label class="field">${draft.kind === 'recipe' ? 'Ingredients and method' : 'Your tip'}
        <textarea id="tBody" rows="9" maxlength="3000" required placeholder="${draft.kind === 'recipe' ? 'What you need…\n\nHow to make it…' : 'Gooi hom soos ’n plankie steak!'}">${esc(draft.body)}</textarea></label>
      <p class="muted small"><span id="tCount">${draft.body.length}</span>/3000 · Keep it lekker: no rude stuff and no adverts. Posts that break this get removed. Your name shows on your post.</p>
      <button class="btn btn-fire wide" id="tPost">Post it</button>
    </form>`;
  const f = view.querySelector('#tipForm'), title = f.querySelector('#tTitle'), body = f.querySelector('#tBody');
  f.querySelectorAll('[data-k]').forEach((b) => b.onclick = () => { draft = { kind: b.dataset.k, title: title.value, body: body.value }; renderNew(view); });
  title.oninput = () => { draft.title = title.value; };
  body.oninput = () => { draft.body = body.value; f.querySelector('#tCount').textContent = body.value.length; };
  f.onsubmit = async (e) => {
    e.preventDefault();
    const t = title.value.trim().replace(/\s+/g, ' '), b = body.value.trim();
    if (t.length < 3) return alert('Give it a title of at least 3 letters.');
    if (b.length < 10) return alert('Write a little more (at least 10 letters).');
    const btn = f.querySelector('#tPost'); btn.disabled = true; btn.textContent = 'Posting…';
    try {
      const id = await be.addTip(draft.kind, t, b);
      draft = { kind: 'tip', title: '', body: '' }; data = null;
      location.hash = `#/tips/${id}`;
    } catch { btn.disabled = false; btn.textContent = 'Post it'; alert('Could not post it. Check your connection and try again.'); }
  };
}

/* ---------- one post ---------- */
async function renderPost(view, id) {
  if (!data?.tips[id]) {
    view.innerHTML = '<a class="back" href="#/tips">‹ Braai tips</a><p class="empty">Loading…</p>';
    try { await load(); } catch { view.innerHTML = '<a class="back" href="#/tips">‹ Braai tips</a><p class="empty">Could not load this post. Check your connection.</p>'; return; }
  }
  if (location.hash.split('/')[2] !== id) return;
  const t = data.tips[id];
  if (!t) { view.innerHTML = '<a class="back" href="#/tips">‹ Braai tips</a><p class="empty">This post has been removed.</p>'; return; }
  const me = be.me(), mine = t.uid === me, owner = isOwner();
  const rs = data.ratings[id] || {}, s = postStats(rs), myStars = rs[me] || 0;
  const bl = be.blocked();
  if (bl[t.uid] && !owner) {
    view.innerHTML = `<a class="back" href="#/tips">‹ Braai tips</a><section class="card"><p>You blocked <b>${esc(t.name)}</b>, so their posts and comments are hidden.</p>
      <button class="btn ghost" id="unblock">Unblock ${esc(t.name)}</button></section>`;
    view.querySelector('#unblock').onclick = async (e) => { e.target.disabled = true; try { await be.unblockUser(t.uid); } catch { alert('Could not unblock. Check your connection.'); } renderPost(view, id); };
    return;
  }
  const all = Object.entries(data.comments[id] || {}).map(([cid, c]) => ({ cid, ...c })).sort((a, b) => a.at - b.at);
  const cs = all.filter((c) => !bl[c.uid]), hidden = all.length - cs.length;
  const blockBtn = (uid, name) => (uid && uid !== me && uid !== OWNER_UID ? `<button class="link" data-block="${esc(uid)}" data-name="${esc(name)}">Block</button>` : '');
  view.innerHTML = `
    <a class="back" href="#/tips">‹ Braai tips</a>
    <article class="card post">
      <span class="kind ${t.kind}">${KIND[t.kind] || ''}</span>
      <h1>${esc(t.title)}</h1>
      <p class="muted small">${esc(t.name)} · ${ago(t.at)}</p>
      <div class="post-body">${esc(t.body)}</div>
      <div class="rate">
        <div>${ratingLine(s)}</div>
        ${mine ? '<p class="muted small">Other players rate your post. Their stars count for Top Braaier.</p>'
          : `<div class="rate-me" role="radiogroup" aria-label="Your rating">${[1, 2, 3, 4, 5].map((n) => `<button role="radio" aria-checked="${myStars === n}" aria-label="${n} star${n > 1 ? 's' : ''}" data-rate="${n}" class="${n <= myStars ? 'on' : ''}">★</button>`).join('')}</div>
            <p class="muted small">${myStars ? `You gave it ${myStars}. Tap again to change.` : 'Tap the stars to rate it.'}</p>`}
      </div>
      <div class="row start post-actions">
        ${mine || owner ? '<button class="btn ghost" id="delPost">Delete</button>' : ''}
        ${mine ? '' : '<button class="btn ghost" id="repPost">🚩 Report</button>'}
        ${mine || t.uid === OWNER_UID ? '' : `<button class="btn ghost" data-block="${esc(t.uid)}" data-name="${esc(t.name)}">🚫 Block ${esc(t.name)}</button>`}
      </div>
    </article>
    <h2 class="section-title">Comments${cs.length ? ` (${cs.length})` : ''}</h2>
    <div class="comments">${cs.map((c) => `
      <div class="comment"><p><b>${esc(c.name)}</b> <span class="muted small">${ago(c.at)}</span></p><p class="ctext">${esc(c.text)}</p>
        <div class="c-actions">${c.uid === me || owner ? `<button class="link" data-cdel="${c.cid}">Delete</button>` : ''}${c.uid !== me ? `<button class="link" data-crep="${c.cid}">Report</button>` : ''}${blockBtn(c.uid, c.name)}</div></div>`).join('') || (hidden ? '' : '<p class="muted">No comments yet.</p>')}
      ${hidden ? `<p class="muted small">${plural(hidden, 'comment')} hidden from people you blocked.</p>` : ''}</div>
    <form class="add" id="cForm"><input id="cIn" maxlength="500" placeholder="Add a comment…" autocomplete="off" enterkeyhint="send"><button class="btn btn-fire" aria-label="Post comment">➤</button></form>`;

  const again = async () => { try { await load(); } catch {} renderPost(view, id); };
  view.querySelectorAll('[data-rate]').forEach((b) => b.onclick = async () => {
    const n = +b.dataset.rate;
    view.querySelectorAll('[data-rate]').forEach((x) => { x.disabled = true; x.classList.toggle('on', +x.dataset.rate <= n); });
    try { await be.rateTip(id, n); } catch { alert('Could not save your rating. Check your connection.'); }
    again();
  });
  view.querySelector('#delPost')?.addEventListener('click', async () => {
    if (!confirm('Delete this post, with its ratings and comments?')) return;
    try { await be.deleteTip(id, owner && !mine); data = null; location.hash = '#/tips'; }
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
