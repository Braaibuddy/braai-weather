// Braai score engine. Pure functions, shared by the app and the notification script (Node).

export const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const ramp = (x, x0, x1, y0, y1) => y0 + clamp((x - x0) / (x1 - x0), 0, 1) * (y1 - y0);

// Wind (0-10). Gusts weigh more than average speed.
// Speed: under 15 great, 15-25 ok, above 25 falls off. Gusts: over 30 is poor.
export function windScore(speed, gust) {
  const s = speed <= 15 ? 10 : speed <= 25 ? ramp(speed, 15, 25, 10, 6) : ramp(speed, 25, 40, 6, 0);
  const g = gust <= 20 ? 10 : gust <= 30 ? ramp(gust, 20, 30, 10, 6) : ramp(gust, 30, 45, 3, 0);
  return 0.3 * s + 0.7 * g;
}

// Sun and sky (0-10): low cloud cover scores high.
export const skyScore = (cloud) => clamp(10 - cloud * 0.09, 0, 10);

// Rain and temperature (0-10). 20-28°C is ideal.
export function rainTempScore(rain, temp) {
  const r = rain <= 10 ? 10 : rain <= 40 ? ramp(rain, 10, 40, 10, 6) : ramp(rain, 40, 60, 2, 0);
  const t = temp < 20 ? ramp(temp, 8, 20, 0, 10) : temp <= 28 ? 10 : ramp(temp, 28, 36, 10, 0);
  return 0.5 * r + 0.5 * t;
}

export function hourScore({ speed, gust, cloud, rain, temp }) {
  const w = windScore(speed, gust), s = skyScore(cloud), rt = rainTempScore(rain, temp);
  let total = 0.4 * w + 0.3 * s + 0.3 * rt;
  if (rain > 40) total *= ramp(rain, 40, 70, 0.45, 0.2); // rain over 40% nearly kills it
  if (gust > 30) total *= ramp(gust, 30, 50, 1, 0.55);    // a howling wind spoils even a sunny day
  return { total, wind: w, sky: s, rainTemp: rt };
}

// "2026-12-09T19:52" -> 19.87 (local time, as Open-Meteo returns with timezone=auto)
export const hourOf = (iso) => +iso.slice(11, 13) + +iso.slice(14, 16) / 60;

export function skyLabel(cloud) {
  if (cloud < 20) return 'Clear';
  if (cloud < 45) return 'Mostly sunny';
  if (cloud < 75) return 'Partly cloudy';
  if (cloud < 90) return 'Cloudy';
  return 'Overcast';
}

export function verdict(score) {
  if (score >= 8.5) return 'Lekker! Light the fire';
  if (score >= 7) return 'Good braai day';
  if (score >= 5.5) return 'Doable';
  if (score >= 4) return 'Iffy';
  return 'Stay inside';
}

// Turn an Open-Meteo response into per-day summaries with hourly detail.
export function analyse(data) {
  const H = data.hourly, D = data.daily;
  const days = D.time.map((date, i) => ({
    date, sunrise: D.sunrise[i], sunset: D.sunset[i], hours: [],
  }));
  const byDate = Object.fromEntries(days.map((d) => [d.date, d]));
  H.time.forEach((t, i) => {
    const day = byDate[t.slice(0, 10)];
    if (!day) return;
    const h = {
      time: t, hour: +t.slice(11, 13),
      speed: H.wind_speed_10m[i] ?? 0, gust: H.wind_gusts_10m[i] ?? 0,
      dir: H.wind_direction_10m ? H.wind_direction_10m[i] ?? 0 : 0,
      cloud: H.cloud_cover[i] ?? 0, rain: H.precipitation_probability[i] ?? 0,
      temp: H.temperature_2m[i] ?? 0,
    };
    h.score = hourScore(h);
    day.hours.push(h);
  });

  for (const day of days) {
    const sr = hourOf(day.sunrise), ss = hourOf(day.sunset);
    day.sunriseH = sr; day.sunsetH = ss;
    const lastEnd = ss + 1; // window may run until 1h after sunset
    let best = null;
    for (let start = 11; start + 3 <= lastEnd + 1e-6; start++) {
      const hrs = day.hours.filter((h) => h.hour >= start && h.hour < start + 3);
      if (hrs.length < 3) continue;
      const score = hrs.reduce((a, h) => a + h.score.total, 0) / 3;
      if (!best || score > best.score) best = { start, end: start + 3, score, hrs };
    }
    if (!best) { day.score = null; continue; }
    const hrs = best.hrs;
    day.score = Math.round(best.score * 10) / 10;
    day.window = { start: best.start, end: best.end };
    day.maxGust = Math.round(Math.max(...hrs.map((h) => h.gust)));
    day.avgWind = Math.round(hrs.reduce((a, h) => a + h.speed, 0) / 3);
    day.cloud = Math.round(hrs.reduce((a, h) => a + h.cloud, 0) / 3);
    day.rain = Math.round(Math.max(...hrs.map((h) => h.rain)));
    day.temp = Math.round(Math.max(...hrs.map((h) => h.temp)));
    day.sky = skyLabel(day.cloud);
    day.verdict = verdict(day.score);
  }

  // Highlight the top 1 or 2 days: the best always, the runner-up if it is also good.
  const ranked = days.filter((d) => d.score != null).sort((a, b) => b.score - a.score);
  if (ranked[0]) ranked[0].top = 1;
  if (ranked[1] && ranked[1].score >= 7 && ranked[0].score - ranked[1].score <= 1.5) ranked[1].top = 2;
  return days;
}

export const pad = (n) => String(n).padStart(2, '0');
export const fmtWindow = (w) => `${pad(w.start)}:00–${pad(w.end)}:00`;
