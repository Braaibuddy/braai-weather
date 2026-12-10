// Fun braai messages: three a day per phone, at random times between 10:00 and 18:00 (SAST),
// worded for that day's weather. Pure functions, so the same phone gets the same plan for a day
// however many times the job runs.
import { fmtWindow } from '../js/score.js';

// The nudge job runs at 7 and 37 minutes past each hour from 08:07 to 15:37 UTC (10:07-17:37 SAST).
export const SLOTS = 16;
export const PER_DAY = 3;

// Which half-hour slot a run belongs to, from the time it actually started. GitHub often starts
// scheduled runs late (never early), so a run belongs to the slot that began before it.
export function slotFor(date = new Date()) {
  const mins = date.getUTCHours() * 60 + date.getUTCMinutes() - (8 * 60 + 7);
  const s = Math.floor((mins + 3) / 30);
  return s >= 0 && s < SLOTS ? s : -1;
}

// Small seeded random numbers, so a phone's day is planned the same way on every run.
function rng(seed) {
  let h = 1779033703 ^ seed.length;
  for (let i = 0; i < seed.length; i++) { h = Math.imul(h ^ seed.charCodeAt(i), 3432918353); h = (h << 13) | (h >>> 19); }
  return () => {
    h = Math.imul(h ^ (h >>> 16), 2246822507); h = Math.imul(h ^ (h >>> 13), 3266489909);
    return ((h ^= h >>> 16) >>> 0) / 4294967296;
  };
}

// Three slots for this phone today, at least an hour apart, in order.
export function planFor(id, day) {
  const r = rng(`${id}|${day}`);
  for (let tries = 0; tries < 200; tries++) {
    const picks = new Set();
    while (picks.size < PER_DAY) picks.add(Math.floor(r() * SLOTS));
    const s = [...picks].sort((a, b) => a - b);
    if (s.every((v, i) => i === 0 || v - s[i - 1] >= 2)) return s;
  }
  return [1, 7, 13];
}

const pick = (list, r) => list[Math.floor(r() * list.length)];
const fill = (t, v) => t.replace(/\{(\w+)\}/g, (_, k) => v[k] ?? '');

// What kind of day it is, for the wording.
export function mood(day) {
  if (day.score == null) return 'unknown';
  if (day.rain > 50) return 'rain';
  if (day.score >= 8) return 'great';
  if (day.score >= 6.5) return 'good';
  if (day.maxGust > 35) return 'windy';
  return 'meh';
}

// First message of the day hypes, the second gets you ready, the third lights the fire.
const LINES = {
  great: [
    ['Hey, it\'s OK: today is going to be a GREAT braai day. Can we do this? 🔥', 'Score {score}/10 in {place}. Best {window}.'],
    ['Braai alarm! 🚨 Today scores {score}/10', 'Clear skies, gentle wind in {place}. The fire is calling, best {window}.'],
    ['Today\'s the day. Just saying. 😎', '{score}/10 in {place}. Somebody phone the chops.'],
    ['Cancel your plans, the braai gods have spoken 🙌', '{place} is {score}/10 today. Best window {window}.'],
    ['Perfect braai weather has entered the chat 🔥', '{score}/10 in {place}, gusts only {gust} km/h.'],
  ].map(([title, body]) => ({ title, body, step: 0 })).concat([
    ['Quick reminder: charcoal, boerie, ice 🧊', 'Today in {place} is {score}/10. Best {window}. You know what to do.'],
    ['Have you bought the meat yet? 🥩', 'Today is a {score}/10 braai day. Don\'t waste it.'],
    ['Pro tip: invite the neighbours today 🍻', '{place} looks lekker, {score}/10, best {window}.'],
    ['Your tongs are lonely 🥲', 'Today is {score}/10 in {place}. Give them some love.'],
  ].map(([title, body]) => ({ title, body, step: 1 }))).concat([
    ['Braai o\'clock? 🔥', 'Today\'s best braai time in {place}: {window}. Go go go!'],
    ['Light it up! 🔥', '{temp}° and calm in {place}. The coals won\'t light themselves.'],
    ['Golden hour braai incoming 🌅', 'Sunset at {sunset}. Perfect timing for the fire.'],
    ['A {score}/10 day deserves a fire 🙌', 'Best braai time today: {window}. We believe in you.'],
  ].map(([title, body]) => ({ title, body, step: 2 }))),
  good: [
    ['Hey, today looks pretty lekker for a braai 👌', '{score}/10 in {place}. Best {window}.'],
    ['Not perfect, but very braai-able today 🔥', '{place}: {score}/10, best {window}.'],
    ['A solid braai day. Can we do this? 💪', '{score}/10, gusts to {gust} km/h in {place}.'],
  ].map(([title, body]) => ({ title, body, step: 0 })).concat([
    ['Thinking about chops? Same. 🥩', 'Today is {score}/10. Best time {window}.'],
    ['Small reminder: braais make everything better 😌', '{place} is {score}/10 today.'],
    ['Charcoal check ✅ Meat check? ⬜', 'Today scores {score}/10 in {place}.'],
  ].map(([title, body]) => ({ title, body, step: 1 }))).concat([
    ['Braai check-in 🔥', 'Today\'s best braai time: {window}. Did you make a plan?'],
    ['Evening braai? Just a thought 🌇', 'Sunset at {sunset}, {temp}° in {place}.'],
    ['It\'s a good braai day out there 🙌', '{score}/10 in {place}. You\'ve got this.'],
  ].map(([title, body]) => ({ title, body, step: 2 }))),
  windy: [
    ['Bit of wind today, but braai masters adapt 💨🔥', 'Gusts to {gust} km/h in {place}. Find a sheltered spot.'],
    ['The wind is showing off today 💨', 'Use the lid, braai behind a wall, and keep the faith.'],
    ['Windy, but legends still braai 💪', '{place}: {score}/10. {bestTip}'],
    ['Wind tip: build the fire smaller and closer 🔥', 'Gusts to {gust} km/h today. {bestTip}'],
    ['Plan B: a lekker potjie in the garage? 🍲', '{bestTip}'],
  ].map(([title, body]) => ({ title, body, step: -1 })),
  rain: [
    ['Rainy today, so plan the next braai ☔', '{bestTip}'],
    ['Rain check on the braai today 🌧️', 'Perfect day to marinate something special. {bestTip}'],
    ['Indoor day. Who\'s making the shopping list? 📝', '{bestTip}'],
    ['A braai under the stoep still counts ☔🔥', '{rain}% chance of rain in {place}. {bestTip}'],
    ['Rain today means the next braai tastes better 😌', '{bestTip}'],
  ].map(([title, body]) => ({ title, body, step: -1 })),
  meh: [
    ['Today\'s a bit meh, but a braai is never a bad idea 🔥', '{place}: {score}/10. {bestTip}'],
    ['Not the best braai day, but we stay positive 🙌', '{bestTip}'],
    ['Hey, every day is a good day to plan a braai 📅', '{bestTip}'],
    ['Quick braai thought: boerie rolls are always allowed 🌭', '{place}: {score}/10 today. {bestTip}'],
    ['Low score, high spirits 😎', '{bestTip}'],
  ].map(([title, body]) => ({ title, body, step: -1 })),
};

// days: analysed forecast (today first). n: 0, 1 or 2 for the day's first, second or third message.
export function funMessage(days, place, id, n, appUrl) {
  const [today, ...rest] = days;
  const m = mood(today);
  if (m === 'unknown') return null;
  const best = rest.filter((d) => d.score != null).sort((a, b) => b.score - a.score)[0];
  const DOW = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  const bestName = best && (best === rest[0] ? 'Tomorrow' : DOW[new Date(`${best.date}T12:00:00`).getDay()]);
  const vars = {
    place, score: today.score.toFixed(1), window: fmtWindow(today.window), gust: today.maxGust, temp: today.temp, rain: today.rain,
    sunset: (today.sunset || '').slice(11, 16),
    bestTip: best && best.score >= 6.5 ? `${bestName} looks better: ${best.score.toFixed(1)}/10.` : 'Better braai days are coming.',
  };
  const pool = LINES[m];
  const forStep = pool.filter((l) => l.step === n);
  const r = rng(`${id}|${today.date}|${n}`);
  // On windy, rainy and meh days the three messages just shouldn't repeat.
  const list = forStep.length ? forStep : pool.filter((_, i) => i % PER_DAY === n || pool.length < PER_DAY);
  const line = pick(list, r);
  return { title: fill(line.title, vars), body: fill(line.body, vars), tag: 'braai-fun', url: `${appUrl}#/day/${today.date}` };
}
