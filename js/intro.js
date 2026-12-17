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
// Line icons in the same style as the rest of the app (stroke, currentColor).
const svg = (d) => `<svg viewBox="0 0 24 24">${d}</svg>`;
export const OPT_ICON = {
  gas: svg('<path d="M9 7.5h6a3 3 0 0 1 3 3V19a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2v-8.5a3 3 0 0 1 3-3Z"/><path d="M10 7.5V4.5h4v3M6 12.5h12M6 17h12"/>'),
  wood: svg('<ellipse cx="17" cy="11" rx="3" ry="4"/><circle cx="17" cy="11" r="1.2"/><path d="M17 7H6a3 4 0 0 0 0 8h11M5 19h14"/>'),
  charcoal: svg('<path d="M4.5 11.5a7.5 6 0 0 1 15 0Z"/><path d="M11 4.5h2M4.5 13.5h15a7.5 4.5 0 0 1-15 0Z"/><path d="M8 17l-2 4M16 17l2 4"/>'),
  briquettes: svg('<rect x="3.5" y="12.5" width="8" height="7" rx="3"/><rect x="12.5" y="12.5" width="8" height="7" rx="3"/><rect x="8" y="5" width="8" height="7" rx="3"/>'),
  indoors: svg('<path d="M3.5 11 12 4l8.5 7"/><path d="M6 9.5V20h12V9.5"/><path d="M10 20v-5h4v5"/>'),
  outdoors: svg('<path d="M12 15.5a5 5 0 0 0 4.8-6.4A4.8 4.8 0 0 0 12 3.5a4.8 4.8 0 0 0-4.8 5.6A5 5 0 0 0 12 15.5Z"/><path d="M12 21v-9M9.5 12.5 12 14.5M5 21h14"/>'),
};
export const BEST_NAME = { wood: 'Wood braai', charcoal: 'Charcoal, lid on', gas: 'Gas grill', indoors: 'Indoor braai' };
export function optionsHTML(day, title = 'How to braai today') {
  const best = bestOption(day), opts = braaiOptions(day);
  const b = opts.find((o) => o.key === best);
  const chips = opts.map((o) => `
    <li class="opt ${o.state}${o.key === best ? ' best' : ''}"><span class="oi" aria-hidden="true">${OPT_ICON[o.key] || o.icon}</span><span class="ol">${o.label}</span><span class="os">${WORD[o.state]}</span></li>`).join('');
  return `<div class="braai-opts">
    <div class="bo-best"><span class="bb-icon" aria-hidden="true">${OPT_ICON[b.key] || b.icon}</span><span class="bb-text"><small>Best way ${title.endsWith('today') ? 'today' : 'to braai'}</small><b>${BEST_NAME[best]}</b></span></div>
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

function meterSvg() {
  const tick = (a) => {
    const r = (d) => [CX + d * Math.cos(a * Math.PI / 180), CY - d * Math.sin(a * Math.PI / 180)].map((v) => v.toFixed(1));
    const [x1, y1] = r(186), [x2, y2] = r(212);
    return `<line class="tk${a <= 60 ? ' hot' : ''}" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}"/>`;
  };
  return `<svg class="meter" viewBox="30 60 452 420" aria-hidden="true">
    <defs><filter id="introGrain" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency="1.1" numOctaves="1" seed="4" result="n"/><feColorMatrix in="n" type="matrix" values="0 0 0 0 .93  0 0 0 0 .26  0 0 0 0 .16  0 0 0 2.4 -1.45" result="d"/><feComposite in="d" in2="SourceGraphic" operator="in" result="s"/><feMerge><feMergeNode in="SourceGraphic"/><feMergeNode in="s"/></feMerge></filter></defs>
    <g class="ticks">${TICKS.map(tick).join('')}</g>
    <g class="flame-g"><g class="flicker"><g transform="translate(38.4 64.4) scale(.85)">
      <path d="${FLAME}" fill="#ef3e23"/>
      <g fill="none" stroke="#f3e9d8" stroke-width="6" stroke-linecap="round"><path d="M212 290C204 262 212 236 226 212"/><path d="M250 292C242 250 252 212 270 180"/><path d="M290 292C282 254 290 222 306 198"/><path d="M326 290C324 264 330 244 340 228"/></g>
    </g></g></g>
    <g class="needle"><line x1="${CX + 150}" y1="${CY}" x2="${CX + 214}" y2="${CY}" stroke="#ef3e23" stroke-width="20" stroke-linecap="round"/></g>
    <g filter="url(#introGrain)" transform="translate(0 20)"><g fill="#1c1412"><rect x="104" y="302" width="304" height="11" rx="5"/><path d="M150 294H362V338L338 372H174L150 338Z"/><path d="M198 368h18l-26 86h-16ZM296 368h18l24 86h-16Z"/><rect x="186" y="414" width="140" height="10" rx="3"/></g><path d="M162 316H350" stroke="#ef3e23" stroke-width="3" opacity=".7"/></g>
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
    needle.setAttribute('transform', `rotate(${(-angle).toFixed(2)} ${CX} ${CY})`);
    flameG.setAttribute('transform', `translate(${CX} ${CY}) scale(${scale.toFixed(3)}) translate(${-CX} ${-CY})`);
    ticks.forEach((t, i) => t.classList.toggle('on', angle <= TICKS[i] + 0.5));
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
