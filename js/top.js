// Top Braaier of the week: shared by the Tips page (this week so far) and the GitHub job (the winner).
// Weeks run Monday 00:00 to Sunday 24:00, South African time (UTC+2, no daylight saving).
export const MIN_RATINGS = 3;   // a player needs at least this many ratings that week to win
const SAST = 2 * 3600e3, DAY = 864e5;

export function weekStart(ts = Date.now()) {
  const d = new Date(ts + SAST);
  const back = (d.getUTCDay() + 6) % 7;   // days since Monday
  return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() - back) - SAST;
}
export const weekId = (start) => new Date(start + SAST).toISOString().slice(0, 10);   // the Monday, e.g. 2026-12-07
export const nextWeek = (start) => start + 7 * DAY;

// Stars on one post: { n, sum, avg }.
export function postStats(ratings = {}) {
  const v = Object.values(ratings || {}).filter((x) => typeof x === 'number');
  const sum = v.reduce((a, b) => a + b, 0);
  return { n: v.length, sum, avg: v.length ? sum / v.length : 0 };
}

// Players ranked by the stars their posts from that week earned. Ties: better average, then earlier post.
export function standings(tips, ratings, start, end = nextWeek(start), min = MIN_RATINGS) {
  const by = new Map();
  for (const [id, t] of Object.entries(tips || {})) {
    if (!t || !(t.at >= start && t.at < end)) continue;
    const s = postStats(ratings?.[id]);
    const p = by.get(t.uid) || { uid: t.uid, name: t.name, points: 0, ratings: 0, posts: 0, first: t.at, best: null };
    p.points += s.sum; p.ratings += s.n; p.posts++; p.first = Math.min(p.first, t.at); p.name = t.name;
    if (!p.best || s.sum > p.best.sum) p.best = { id, title: t.title, sum: s.sum, avg: s.avg };
    by.set(t.uid, p);
  }
  return [...by.values()]
    .map((p) => ({ ...p, avg: p.ratings ? p.points / p.ratings : 0, eligible: p.ratings >= min }))
    .sort((a, b) => b.points - a.points || b.avg - a.avg || a.first - b.first);
}
