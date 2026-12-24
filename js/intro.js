// Opening screen: the logo's braai-o-meter sweeps to today's score, then shows the rating with some fun copy.
import { fmtWindow, planB, braaiOptions, bestOption } from './score.js';

// Fun copy for every rating, 0 to 10 (today's score rounded). One line is picked at random.
export const COPY = {
  10: ['Perfect 10. Windstil, sunny, lekker. Phone the okes and light the fire.',
       "Braai of the year. If you don't braai today, what are you even doing?",
       'Ten out of ten. Even the neighbours are jealous already.'],
  9:  ["Bru, it doesn't get much better than this. Wors on, feet up.",
       'Proper braai weather. The coals are calling your name.',
       'Nine out of ten. Start the fire before someone else does.'],
  8:  ['Lekker day for it. Get the tjops out of the fridge.',
       "Ja, this one's a winner. Just add meat and mates.",
       'Strong braai energy today. Sorted.'],
  7:  ['Good braai day. Keep a jersey handy for later.',
       "Solid. The fire's happy, the people are happy.",
       'Very braaiable. The wind is mostly behaving itself.'],
  6:  ["Doable. Pick a spot out of the wind and you're sorted.",
       'Not bad, not bad. Braai, but keep an eye on those gusts.',
       'Decent. Nothing a bit of patience and a windbreak can\'t fix.'],
  5:  ['Fifty-fifty, boet. Quick braai, eyes on the sky.',
       'Iffy. Braai if you must, keep the skottel on standby.',
       "Coin-flip weather. Maybe wors, maybe don't."],
  4:  ['Eish. The wind has opinions today.',
       'Borderline. Keep it simple, a few sosaties and done.',
       "You'll be fighting the weather more than the meat."],
  3:  ["Your fire's going to end up in the neighbour's yard.",
       'Rather do a potjie under the stoep.',
       'Not great. The charcoal will thank you for waiting.'],
  2:  ['Hard nee. Even the Weber wants to stay inside.',
       'Save the wors for a better day.',
       'This is oven weather, not braai weather.'],
  1:  ['Not today, china. Order a pizza and check the week.',
       'Nope. Light a candle, not a braai.'],
  0:  ['Absolutely not. Batten the hatches.',
       'Zero. Zip. Nada. The braai stays covered today.'],
};

// Gas / wood / charcoal / indoors / outdoors, each marked Go, Maybe or No for the day.
const WORD = { yes: 'Go', maybe: 'Maybe', no: 'No' };
// Line icons, each with one touch of red (.hot).
export const art = (d) => `<svg class="art" viewBox="0 0 80 80" aria-hidden="true">${d}</svg>`;
export const OPT_ICON = {
  gas: art('<path class="hot" d="M32 20v-8h16v8"/><path d="M24 32c0-8 6-12 16-12s16 4 16 12v30c0 4-2 6-6 6H30c-4 0-6-2-6-6ZM24 38h32M24 54h32"/>'),
  wood: art('<path d="M20 28h42c6 0 8 6 8 13s-2 13-8 13H20"/><ellipse cx="20" cy="41" rx="9" ry="13"/><ellipse class="hot" cx="20" cy="41" rx="3" ry="5"/><path d="M40 36h16M44 46h14"/>'),
  charcoal: art('<path d="M36 18h8M14 38c0-12 11-20 26-20s26 8 26 20ZM14 38c2 13 12 20 26 20s24-7 26-20M27 55l-7 15M53 55l7 15"/><path class="hot" d="M24 45h32"/>'),
  briquettes: art('<rect x="10" y="42" width="27" height="22" rx="9"/><rect x="43" y="42" width="27" height="22" rx="9"/><rect class="hot" x="26" y="16" width="27" height="22" rx="9"/>'),
  indoors: art('<path d="M10 38L40 14l30 24M18 32v36h44V32"/><path class="hot" d="M34 68V48h12v20"/>'),
  outdoors: art('<path d="M40 10c12 0 20 9 20 20s-8 20-20 20-20-9-20-20 8-20 20-20ZM26 70h28"/><path class="hot" d="M40 70V32M40 46l8-7"/>'),
};
export const WX_ICON = {
  sun: art('<circle cx="40" cy="40" r="15"/><path d="M40 10v8M40 62v8M10 40h8M62 40h8M18.8 18.8l5.7 5.7M55.5 55.5l5.7 5.7M18.8 61.2l5.7-5.7"/><path class="hot" d="M55.5 24.5l5.7-5.7"/>'),
  partly: art('<path class="hot" d="M44 24a13 13 0 0 1 20 17M52 8v6M70 15l-4 4M76 32h-6"/><path d="M24 64h29a12 12 0 0 0 1-24 18 18 0 0 0-34-2 13 13 0 0 0 4 26Z"/>'),
  cloud: art('<path d="M24 58h29a12 12 0 0 0 1-24 18 18 0 0 0-34-2 13 13 0 0 0 4 26Z"/>'),
  wind: art('<path d="M10 32h36a10 10 0 1 0-10-10"/><path class="hot" d="M10 43h50a10 10 0 1 1-10 10"/><path d="M10 54h24a8 8 0 1 1-8 8"/>'),
  rain: art('<path d="M24 50h29a12 12 0 0 0 1-24 18 18 0 0 0-34-2 13 13 0 0 0 4 26Z"/><path d="M28 60l-4 10M52 60l-4 10"/><path class="hot" d="M40 60l-4 10"/>'),
};
export const BEST_NAME = { wood: 'Wood braai', charcoal: 'Charcoal, lid on', gas: 'Gas grill', indoors: 'Indoor braai' };
export function optionsHTML(day, title = 'How to braai today') {
  const best = bestOption(day), opts = braaiOptions(day);
  const b = opts.find((o) => o.key === best);
  const chips = opts.map((o) => `
    <li class="opt ${o.state}${o.key === best ? ' best' : ''}"><span class="oi" aria-hidden="true">${OPT_ICON[o.key]}</span><span class="ol">${o.label}</span><span class="os">${WORD[o.state]}</span></li>`).join('');
  return `<div class="braai-opts">
    <div class="bo-best"><span class="bb-icon" aria-hidden="true">${OPT_ICON[b.key]}</span><span class="bb-text"><small>Best way ${title.endsWith('today') ? 'today' : 'to braai'}</small><b>${BEST_NAME[best]}</b></span></div>
    <p class="bo-title">${title}</p><ul>${chips}</ul></div>`;
}

export function verdictWord(score) {
  if (score >= 8.5) return 'Ja, braai!';
  if (score >= 7) return 'Ja!';
  if (score >= 5.5) return 'Ja-nee';
  if (score >= 4) return 'Hmmm…';
  return 'Nee, man';
}

export function copyFor(score) {
  const lines = COPY[Math.max(0, Math.min(10, Math.round(score)))];
  return lines[Math.floor(Math.random() * lines.length)];
}

// The gauge: needle angle 160° at score 0, sweeping clockwise to 20° at score 10.
const CX = 256, CY = 316;
const angleFor = (score) => 160 - 14 * score;
const TICKS = Array.from({ length: 8 }, (_, i) => 160 - i * 20);
const flameScale = (score) => 0.35 + 0.068 * score;
const ease = (t) => 1 - Math.pow(1 - t, 3);
const easeBack = (t) => { const c = 1.4; return 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2); };

const FLAME = 'M160 296C150 262 164 236 176 220C176 240 184 252 194 256C186 222 196 184 222 160C220 190 228 208 240 214C236 172 252 128 280 96C276 136 284 170 300 186C302 160 312 142 326 132C322 164 336 196 340 220C344 206 352 198 360 194C358 230 364 262 352 296Z';

const needleAt = (angle) => `rotate(${(-angle).toFixed(2)} ${CX} ${CY})`;
const flameAt = (scale) => `translate(${CX} ${CY}) scale(${scale.toFixed(3)}) translate(${-CX} ${-CY})`;
const tickOn = (angle, tick) => angle <= tick + 0.5;

// The logo as a gauge. With a score it stands still at that score (Week and Day cards, sign-up);
// without one the opening screen moves it.
export function meterSvg(score = null) {
  const at = score == null ? 160 : angleFor(score);
  const tick = (a) => {
    const r = (d) => [CX + d * Math.cos(a * Math.PI / 180), CY - d * Math.sin(a * Math.PI / 180)].map((v) => v.toFixed(1));
    const [x1, y1] = r(186), [x2, y2] = r(212);
    return `<line class="tk${a <= 60 ? ' hot' : ''}${score != null && tickOn(at, a) ? ' on' : ''}" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}"/>`;
  };
  return `<svg class="meter" viewBox="30 60 452 420" aria-hidden="true">
    <g class="ticks">${TICKS.map(tick).join('')}</g>
    <g class="flame-g" transform="${flameAt(flameScale(score ?? 0))}"><g class="flicker"><g transform="translate(38.4 64.4) scale(.85)">
      <path d="${FLAME}" fill="var(--pop)"/>
      <g fill="none" stroke="var(--logo-line)" stroke-width="6" stroke-linecap="round"><path d="M212 290C204 262 212 236 226 212"/><path d="M250 292C242 250 252 212 270 180"/><path d="M290 292C282 254 290 222 306 198"/><path d="M326 290C324 264 330 244 340 228"/></g>
    </g></g></g>
    <g class="needle" transform="${needleAt(at)}"><line x1="${CX + 150}" y1="${CY}" x2="${CX + 214}" y2="${CY}" stroke="var(--pop)" stroke-width="20" stroke-linecap="round"/></g>
    <g transform="translate(0 20)"><g fill="var(--logo)"><rect x="104" y="302" width="304" height="11" rx="5"/><path d="M150 294H362V338L338 372H174L150 338Z"/><path d="M198 368h18l-26 86h-16ZM296 368h18l24 86h-16Z"/><rect x="186" y="414" width="140" height="10" rx="3"/></g><path d="M162 316H350" stroke="var(--pop)" stroke-width="3" opacity=".7"/></g>
    <g class="sparks"><circle cx="226" cy="170" r="5"/><circle cx="292" cy="150" r="4"/><circle cx="258" cy="140" r="3.5"/><circle cx="318" cy="180" r="4"/></g>
  </svg>`;
}

export function startIntro() {
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const el = document.createElement('div');
  el.className = 'intro';
  el.setAttribute('role', 'dialog');
  el.setAttribute('aria-label', "Today's braai rating");
  el.innerHTML = `
    <div class="intro-in">
      ${meterSvg()}
      <p class="intro-q">Is today braai weather?</p>
      <div class="intro-res" aria-live="polite">
        <div class="intro-score"><b>0.0</b><span>/10</span></div>
        <h1 class="intro-verdict"></h1>
        <p class="intro-copy"></p>
        <div class="intro-meta"></div>
        <button class="btn btn-fire intro-go">Let's go</button>
      </div>
      <p class="intro-skip">Tap anywhere to skip</p>
    </div>`;
  document.body.append(el);
  document.documentElement.classList.add('intro-open');
  document.documentElement.classList.remove('intro-pending');

  const $ = (s) => el.querySelector(s);
  const needle = $('.needle'), flameG = $('.flame-g'), ticks = [...el.querySelectorAll('.tk')];
  let angle = 160, scale = flameScale(0), raf = 0, closed = false, autoClose = 0;

  const draw = () => {
    needle.setAttribute('transform', needleAt(angle));
    flameG.setAttribute('transform', flameAt(scale));
    ticks.forEach((t, i) => t.classList.toggle('on', tickOn(angle, TICKS[i])));
  };

  // While the forecast loads, the needle idles low, like someone tapping the gauge.
  const t0 = performance.now();
  const idle = (now) => {
    const t = (now - t0) / 1000;
    angle = 160 - 22 * (0.5 - 0.5 * Math.cos(t * 2.4));
    scale = flameScale(0.6 + 0.6 * Math.sin(t * 3));
    draw();
    raf = requestAnimationFrame(idle);
  };
  if (reduced) draw(); else raf = requestAnimationFrame(idle);

  function close() {
    if (closed) return;
    closed = true;
    cancelAnimationFrame(raf); clearTimeout(autoClose); clearTimeout(giveUp);
    el.classList.add('out');
    document.documentElement.classList.remove('intro-open');
    setTimeout(() => el.remove(), reduced ? 0 : 380);
  }
  el.addEventListener('click', close);
  addEventListener('keydown', function esc(e) { if (e.key === 'Escape' || e.key === 'Enter') { close(); removeEventListener('keydown', esc); } });
  // No forecast after 8 s (slow network and nothing cached): just open the app.
  const giveUp = setTimeout(close, 8000);

  function reveal(today, extra = {}) {
    if (closed || !today) return close();
    clearTimeout(giveUp);
    cancelAnimationFrame(raf);
    const score = today.score;
    const target = angleFor(score), fromA = angle, fromS = scale, toS = flameScale(score);
    const scoreEl = $('.intro-score b');
    $('.intro-verdict').textContent = verdictWord(score);
    $('.intro-copy').textContent = copyFor(score);
    const bits = [`Best ${fmtWindow(today.window)}`, `gusts ${today.maxGust} km/h`, `${today.temp}°`];
    if (today.rain >= 20) bits.push(`${today.rain}% rain`);
    let meta = bits.join(' · ');
    if (extra.better) meta += `<br><span class="better">Better day: <b>${extra.better.name}</b> (${extra.better.score.toFixed(1)})</span>`;
    meta += optionsHTML(today);
    const plan = planB(today);
    if (plan) meta += `<span class="planb"><b>Plan B:</b> ${plan}</span>`;
    $('.intro-meta').innerHTML = meta;
    el.classList.toggle('great', score >= 8);
    el.dataset.tone = score >= 7 ? 'good' : score >= 5.5 ? 'meh' : 'bad';

    const finish = () => {
      angle = target; scale = toS; draw();
      scoreEl.textContent = score.toFixed(1);
      el.classList.add('done');
      $('.intro-go').focus({ preventScroll: true });
      autoClose = setTimeout(close, 9000);
    };
    if (reduced) return finish();
    const D = 1600, start = performance.now();
    const step = (now) => {
      const t = Math.min(1, (now - start) / D);
      angle = fromA + (target - fromA) * easeBack(t);
      scale = fromS + (toS - fromS) * ease(t);
      scoreEl.textContent = (score * ease(t)).toFixed(1);
      draw();
      if (t < 1) raf = requestAnimationFrame(step); else finish();
    };
    el.classList.add('reveal');
    raf = requestAnimationFrame(step);
  }

  return { reveal, close };
}
