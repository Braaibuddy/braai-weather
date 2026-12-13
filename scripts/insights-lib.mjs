// Braai insights: totals across everyone, with no names, emails or account IDs.
// Anything fewer than MIN people mentioned (a typed-in dish, a small town) is left out or grouped,
// so no one can be picked out from what they typed or where they live.
export const MIN = 3;
const DOW = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const OLD = { wors: 'Boerewors', chops: 'Chops', steak: 'Steak', chicken: 'Chicken', ribs: 'Ribs', sosaties: 'Sosaties', fish: 'Fish', veg: 'Veg', broodjies: 'Braaibroodjies', pap: 'Pap', chakalaka: 'Chakalaka', potsalad: 'Potato salad', salad: 'Green salad', garlic: 'Garlic bread', mielies: 'Mielies', squash: 'Butternut', biltong: 'Biltong', chips: 'Chips & dip', cheese: 'Cheese board', mushrooms: 'Mushrooms', prawns: 'Prawns' };
const arr = (v) => (Array.isArray(v) ? v : v && typeof v === 'object' ? Object.values(v) : typeof v === 'string' ? [v] : []);
const cap = (t) => String(t).trim().replace(/\s+/g, ' ').replace(/^./, (c) => c.toUpperCase());

// Counts how many different people mentioned each thing (one vote per person), and how often in all.
class Tally {
  constructor() { this.people = new Map(); this.times = new Map(); this.show = new Map(); }
  add(uid, name) {
    const k = String(name).trim().toLowerCase().replace(/\s+/g, ' ');
    if (!k) return;
    if (!this.people.has(k)) { this.people.set(k, new Set()); this.times.set(k, 0); this.show.set(k, cap(name)); }
    this.people.get(k).add(uid); this.times.set(k, this.times.get(k) + 1);
  }
  // [{ name, people, times }], most people first, only things at least MIN people mentioned.
  top(n = 15, min = MIN) {
    return [...this.people.entries()].map(([k, s]) => ({ name: this.show.get(k), people: s.size, times: this.times.get(k) }))
      .filter((x) => x.people >= min).sort((a, b) => b.people - a.people || b.times - a.times).slice(0, n);
  }
}
const count = (vals) => { const n = {}; for (const v of vals) if (v != null && v !== '') n[v] = (n[v] || 0) + 1; return n; };

export function buildInsights(users = {}, push = {}, now = new Date()) {
  const food = { meat: new Tally(), sides: new Tally(), starters: new Tally() };
  const buys = new Tally();
  const entries = [];   // { uid, day, e, kind }
  let stars = 0, rated = 0;
  const who = { all: 0, planners: 0, braaiers: 0, lists: 0 };
  for (const [uid, u] of Object.entries(users || {})) {
    if (!u) continue;
    who.all++;
    const plans = Object.entries(u.plans || {}).filter(([, p]) => p && p.plan !== 'no');
    const braais = Object.entries(u.braais || {}).filter(([, e]) => e?.braai);
    if (plans.length) who.planners++;
    if (braais.length) who.braaiers++;
    const list = arr(u.shopping?.items);
    if (list.length) who.lists++;
    for (const [day, e] of braais) { entries.push({ uid, day, e, kind: 'braai' }); if (e.stars) { stars += e.stars; rated++; } }
    // A plan that was also logged counts once, as the braai.
    for (const [day, p] of plans) if (!u.braais?.[day]?.braai) entries.push({ uid, day, e: p, kind: 'plan' });
    for (const { e } of entries.filter((x) => x.uid === uid)) {
      for (const q of ['meat', 'sides', 'starters']) {
        const names = new Set([...arr(e.other?.[q]), ...Object.keys(e[q] || {}).map((k) => OLD[k]).filter(Boolean)]);
        for (const n of names) food[q].add(uid, n);
      }
    }
    for (const [, p] of plans) for (const n of new Set(arr(p.buy))) buys.add(uid, n);
    for (const i of list) if (i?.n) buys.add(uid, i.n);
  }
  const share = (n) => Object.fromEntries(Object.entries(n).sort((a, b) => b[1] - a[1]));
  // Areas: the place people get the forecast for (first phone), small places grouped as "Other".
  const area = {};
  for (const [uid, phones] of Object.entries(push || {})) {
    const p = Object.values(phones || {})[0];
    if (p?.place) (area[cap(p.place)] = area[cap(p.place)] || new Set()).add(uid);
  }
  const areas = {}; let other = 0;
  for (const [name, s] of Object.entries(area)) if (s.size >= MIN) areas[name] = s.size; else other += s.size;
  if (other) areas.Other = other;
  const all = entries.map((x) => x.e);
  return {
    at: now.getTime(),
    people: who,
    braais: entries.filter((x) => x.kind === 'braai').length,
    plans: entries.filter((x) => x.kind === 'plan').length,
    stars: rated ? Math.round((stars / rated) * 10) / 10 : null,
    food: { meat: food.meat.top(), sides: food.sides.top(), starters: food.starters.top() },
    buys: buys.top(20),
    days: share(count(entries.map((x) => DOW[new Date(`${x.day}T12:00:00Z`).getUTCDay()]))),
    times: share(count(all.map((e) => e.time))),
    group: share(count(all.map((e) => e.people))),
    fire: share(count(all.map((e) => e.fire))),
    weather: share(count(all.map((e) => e.weather))),
    forecast: share(count(all.map((e) => e.forecast))),
    areas: share(areas),
    min: MIN,
  };
}
