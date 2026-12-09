const FORECAST = 'https://api.open-meteo.com/v1/forecast';
const GEO = 'https://geocoding-api.open-meteo.com/v1/search';
export const HOURLY = 'temperature_2m,precipitation_probability,cloud_cover,wind_speed_10m,wind_gusts_10m,wind_direction_10m';

export function forecastUrl(lat, lon) {
  const q = new URLSearchParams({
    latitude: lat.toFixed(4), longitude: lon.toFixed(4), hourly: HOURLY,
    daily: 'sunrise,sunset', timezone: 'auto', forecast_days: '7', wind_speed_unit: 'kmh',
  });
  return `${FORECAST}?${q}`;
}

export async function fetchForecast(loc) {
  const res = await fetch(forecastUrl(loc.lat, loc.lon));
  if (!res.ok) throw new Error(`Forecast failed (${res.status})`);
  return res.json();
}

export async function searchPlaces(name) {
  const q = new URLSearchParams({ name, count: '8', language: 'en', format: 'json' });
  const res = await fetch(`${GEO}?${q}`);
  if (!res.ok) throw new Error('Search failed');
  const j = await res.json();
  return (j.results || []).map((r) => ({
    id: `geo-${r.id}`, name: r.name,
    region: [r.admin2, r.admin1, r.country_code !== 'ZA' ? r.country : null].filter(Boolean).join(', '),
    lat: r.latitude, lon: r.longitude,
  }));
}

// Best-effort place name for GPS coordinates (free, no key). Falls back to "My location".
export async function reverseName(lat, lon) {
  try {
    const q = new URLSearchParams({ latitude: lat, longitude: lon, localityLanguage: 'en' });
    const res = await fetch(`https://api.bigdatacloud.net/data/reverse-geocode-client?${q}`);
    const j = await res.json();
    return { name: j.locality || j.city || 'My location', region: [j.city, j.principalSubdivision].filter((x) => x && x !== j.locality).join(', ') };
  } catch { return { name: 'My location', region: '' }; }
}
