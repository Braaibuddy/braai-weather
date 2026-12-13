// Braai reminders: what to say to one player, from their plans, braai log, shopping list and the forecast.
// No I/O here, so it can be tried out with made-up data (see remind.mjs for sending).
import { fmtWindow } from '../js/score.js';

const DOW = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const TIME = { morning: 'in the morning', lunch: 'at lunch', afternoon: 'in the afternoon', evening: 'in the evening', night: 'tonight' };
// Older plans used food buttons instead of typed-in food.
const OLD = { wors: 'Boerewors', chops: 'Chops', steak: 'Steak', chicken: 'Chicken', ribs: 'Ribs', sosaties: 'Sosaties', fish: 'Fish', veg: 'Veg', broodjies: 'Braaibroodjies', pap: 'Pap', chakalaka: 'Chakalaka', potsalad: 'Potato salad', salad: 'Green salad', garlic: 'Garlic bread', mielies: 'Mielies', squash: 'Butternut', biltong: 'Biltong', chips: 'Chips & dip', cheese: 'Cheese board', mushrooms: 'Mushrooms', prawns: 'Prawns' };

const dateOf = (day) => new Date(`${day}T12:00:00Z`);
export const addDays = (day, n) => new Date(dateOf(day).getTime() + n * 864e5).toISOString().slice(0, 10);
const weekday = (day) => dateOf(day).getUTCDay();
export const niceDay = (day) => { const d = dateOf(day); return `${DOW[d.getUTCDay()].slice(0, 3)} ${d.getUTCDate()} ${MON[d.getUTCMonth()]}`; };
const cap = (t) => String(t).replace(/^./, (c) => c.toUpperCase());
const list = (a, max = 3) => (a.length <= max ? a.join(', ').replace(/, ([^,]*)$/, ' and $1') : `${a.slice(0, max).join(', ')} and ${a.length - max} more`);

// What's on the menu: typed-in food first, then old buttons.
export function menu(p) {
  const out = [];
  for (const q of ['meat', 'sides', 'starters']) {
    const typed = p.other?.[q];
    const items = Array.isArray(typed) ? typed : typed && typeof typed === 'object' ? Object.values(typed) : typeof typed === 'string' ? [typed] : [];
    out.push(...items.map(cap));
    for (const k of Object.keys(p[q] || {})) if (OLD[k]) out.push(OLD[k]);
  }
  return [...new Set(out)];
}

// Still to buy for this braai (linked by day, or by its heading for older items); and the whole list.
export function toBuy(shopping, day) {
  const items = (Array.isArray(shopping?.items) ? shopping.items : Object.values(shopping?.items || {})).filter((i) => i && !i.d);
  const label = `${niceDay(day)} braai`;
  return { braai: items.filter((i) => i.day === day || (!i.day && i.f === label)).map((i) => i.n), all: items.map((i) => i.n) };
}

// The weekday someone usually braais on, over the last 16 weeks (same as the app's habit line):
// a braai they had counts 2, a plan counts 1 once they've made 3 or more; it needs 5 and 40% of all.
export function habit(braais, today, plans = {}) {
  const from = addDays(today, -112), inRange = (d) => d >= from && d <= today;
  const had = Object.entries(braais || {}).filter(([d, e]) => e?.braai && inRange(d)).map(([d]) => d);
  const planned = Object.entries(plans || {}).filter(([d, p]) => p && p.plan !== 'no' && inRange(d) && !braais?.[d]).map(([d]) => d);
  const pw = planned.length >= 3 ? 1 : 0;
  const count = Array(7).fill(0);
  had.forEach((d) => { count[weekday(d)] += 2; });
  planned.forEach((d) => { count[weekday(d)] += pw; });
  const total = count.reduce((t, c) => t + c, 0), top = count.indexOf(Math.max(...count));
  return total && count[top] >= 5 && count[top] / total >= 0.4 ? top : null;
}

const scoreBit = (d, place) => (d?.score != null ? `Braai score ${d.score.toFixed(1)}${d.window ? `, best ${fmtWindow(d.window)}` : ''} in ${place}` : '');

// mode 'evening' (18:00): tomorrow's braai, or a nudge for a usual braai day in two days.
// mode 'morning' (07:00): today's braai, with the shopping.
export function messagesFor({ mode, today, plans = {}, braais = {}, shopping = null, days = [], place = 'your place', appUrl }) {
  const ok = (p) => p && p.plan !== 'no';
  const fc = (day) => days.find((d) => d.date === day);
  if (mode === 'morning') {
    const p = plans[today];
    if (!ok(p) || braais[today]) return [];
    const food = menu(p), buy = toBuy(shopping, today);
    const when = p.time ? ` ${TIME[p.time] || ''}`.trimEnd() : '';
    const body = buy.braai.length
      ? `Pop into the shops before the fire: ${list(buy.braai)}.`
      : food.length ? `On the menu: ${list(food)}. Got everything?` : 'Got the meat, the fire and the drinks sorted?';
    return [{ title: `🔥 Braai today${when}!`, body: [body, scoreBit(fc(today), place) && `${scoreBit(fc(today), place)}.`].filter(Boolean).join(' '), tag: `braai-plan-${today}`, url: `${appUrl}#/${buy.braai.length ? 'shop' : 'alerts'}` }];
  }
  const tomorrow = addDays(today, 1);
  const p = plans[tomorrow];
  if (ok(p)) {
    const food = menu(p), buy = toBuy(shopping, tomorrow);
    const bits = [
      scoreBit(fc(tomorrow), place) ? `${scoreBit(fc(tomorrow), place)}.` : '',
      food.length ? `On the menu: ${list(food)}.` : '',
      buy.braai.length ? `🛒 ${buy.braai.length} item${buy.braai.length === 1 ? '' : 's'} to buy.` : '',
    ].filter(Boolean);
    return [{ title: `📅 Braai tomorrow${p.time ? ` ${TIME[p.time] || ''}`.trimEnd() : ''} (${niceDay(tomorrow)})`, body: bits.join(' ') || 'Plan the food and fire on Braaicast.', tag: `braai-plan-${tomorrow}`, url: `${appUrl}#/${buy.braai.length ? 'shop' : 'alerts'}` }];
  }
  // Nudge: two days ahead is their usual braai day, nothing planned around it, and the weather's good.
  const target = addDays(today, 2), w = habit(braais, today, plans), d = fc(target);
  if (w == null || weekday(target) !== w || ok(plans[target]) || ok(plans[tomorrow]) || !d || d.score == null || d.score < 6.5) return [];
  return [{
    title: `📅 ${DOW[w]} braai?`,
    body: `You usually braai on ${DOW[w]}s, and ${DOW[w]} looks ${d.score >= 8 ? 'great' : 'good'} (${d.score.toFixed(1)}${d.window ? `, best ${fmtWindow(d.window)}` : ''}). Plan it now and sort out your shopping list.`,
    tag: `braai-nudge-${target}`, url: `${appUrl}#/alerts`,
  }];
}
