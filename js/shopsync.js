// The shopping list lives on the phone (works offline) and is copied to the account, so it's the
// same on every phone and the braai reminders know what's still to buy. Whichever copy changed
// last wins.
import * as be from './backend.js';
import { store } from './store.js';
import { signedInHint } from './account.js';

const AT = 'braai:shoppingAt';
const MAX = 200;
const localAt = () => +localStorage.getItem(AT) || 0;
let timer = null;

// Account copy: short field names, only what's needed.
const toAccount = (list) => list.slice(0, MAX).map((i) => ({
  id: String(i.id).slice(0, 40), n: String(i.name).slice(0, 60), d: !!i.done,
  ...(i.for ? { f: String(i.for).slice(0, 40) } : {}), ...(/^\d{4}-\d\d-\d\d$/.test(i.day || '') ? { day: i.day } : {}),
}));
const fromAccount = (items) => (Array.isArray(items) ? items : Object.values(items || {})).filter((i) => i?.n).map((i) => ({
  id: i.id || String(Math.random()).slice(2), name: i.n, done: !!i.d, ...(i.f ? { for: i.f } : {}), ...(i.day ? { day: i.day } : {}),
}));

async function send() {
  if (!be.online() || !signedInHint() || !navigator.onLine) return;
  try { await be.saveShopping(localAt() || Date.now(), toAccount(store.shopping())); } catch {}
}

export function startShopSync() {
  store.onShoppingChange = () => {
    localStorage.setItem(AT, String(Date.now()));
    clearTimeout(timer); timer = setTimeout(send, 800);
  };
}

// Brings in the account's list if it changed more recently than this phone's. True when the list changed.
export async function pullShopping() {
  if (!be.online() || !signedInHint() || !navigator.onLine) return false;
  let remote;
  try { remote = await be.myShopping(); } catch { return false; }
  const mine = localAt();
  if (remote && +remote.at > mine) {
    store.putShopping(fromAccount(remote.items));
    localStorage.setItem(AT, String(+remote.at));
    return true;
  }
  if (!remote ? store.shopping().length : mine > +remote.at) send();
  return false;
}
