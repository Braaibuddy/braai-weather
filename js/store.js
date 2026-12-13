import { DEFAULT_LOCATION } from './config.js';
const K = 'braai:';
const get = (k, d) => { try { const v = localStorage.getItem(K + k); return v ? JSON.parse(v) : d; } catch { return d; } };
const set = (k, v) => localStorage.setItem(K + k, JSON.stringify(v));

export const store = {
  locations: () => get('locations', [DEFAULT_LOCATION]),
  setLocations: (l) => set('locations', l),
  activeId: () => get('active', DEFAULT_LOCATION.id),
  setActive: (id) => set('active', id),
  forecast: (id) => get(`fc:${id}`, null),
  setForecast: (id, data) => set(`fc:${id}`, { at: Date.now(), data }),
  shopping: () => get('shopping', []),
  // Changing the list also tells the account sync (shopsync.js), unless it came from the account.
  setShopping: (s) => { set('shopping', s); store.onShoppingChange?.(); },
  putShopping: (s) => set('shopping', s),
  onShoppingChange: null,
  settings: () => ({ theme: 'auto', threshold: 8, localDaily: true, ...get('settings', {}) }),
  setSettings: (s) => set('settings', s),
  lastLocalNotify: () => get('lastNotify', ''),
  setLastLocalNotify: (d) => set('lastNotify', d),
};
