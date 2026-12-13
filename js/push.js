// Morning braai alert for everyone: this phone's push address, place and alert setting are saved
// with the player's account, and the GitHub morning job sends to every saved phone.
import * as be from './backend.js';
import { VAPID_PUBLIC_KEY } from './config.js';
import { isApp, nativePush, pushPermission, askPushPermission, pushToken, savedPushToken, dropPushToken } from './native.js';

const SYNCED = 'braai:pushSynced';

// In the app, alerts come through the phone's own push service (Firebase Cloud Messaging);
// in a browser, through Web Push.
export const pushSupported = () => (isApp() ? nativePush() : 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window);
// 'granted' | 'denied' | 'default' | 'unsupported'
export async function permission() {
  if (isApp()) return nativePush() ? pushPermission().catch(() => 'unsupported') : 'unsupported';
  return 'Notification' in window ? Notification.permission : 'unsupported';
}
export async function askPermission() {
  return isApp() ? askPushPermission() : Notification.requestPermission();
}

function b64ToBytes(b64) {
  const s = atob(b64.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (b64.length % 4)) % 4));
  return Uint8Array.from(s, (c) => c.charCodeAt(0));
}

export async function subscribePush() {
  if (isApp()) return pushToken();
  const reg = await navigator.serviceWorker.ready;
  return (await reg.pushManager.getSubscription()) ||
    reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64ToBytes(VAPID_PUBLIC_KEY) });
}

// getRegistration answers at once; serviceWorker.ready would wait forever when the browser
// refused to start the service worker (for example on a site whose certificate isn't trusted).
async function currentSub() {
  if (!pushSupported()) return null;
  try { const reg = await navigator.serviceWorker.getRegistration(); return reg ? await reg.pushManager.getSubscription() : null; }
  catch { return null; }
}

// A short, stable ID for this phone's push address (one player can have several phones).
async function idFor(endpoint) {
  const h = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(endpoint));
  return [...new Uint8Array(h)].slice(0, 10).map((b) => b.toString(16).padStart(2, '0')).join('');
}

// Save (or refresh) this phone's alerts: settings.pushDaily (08:00 score), settings.pushFun
// (three fun messages a day) and settings.pushBraai (reminders for braais you've planned). Skips the write when nothing changed.
export async function syncPush(loc, settings) {
  if (!be.online() || !pushSupported() || (await permission()) !== 'granted' || !loc) return false;
  const acct = await be.currentAccount();
  if (!acct) return false;
  let address, where;
  if (isApp()) { const token = await pushToken(); if (!token) return false; address = { fcm: token }; where = token; }
  else { const sub = (await subscribePush()).toJSON(); address = { sub: { endpoint: sub.endpoint, keys: { p256dh: sub.keys.p256dh, auth: sub.keys.auth } } }; where = sub.endpoint; }
  const data = {
    ...address,
    lat: Math.round(loc.lat * 1000) / 1000, lon: Math.round(loc.lon * 1000) / 1000,
    place: String(loc.name || 'Your place').slice(0, 60), threshold: +settings.threshold || 8,
    daily: settings.pushDaily !== false, fun: settings.pushFun !== false, braai: settings.pushBraai !== false,
  };
  const key = `${acct.uid}|${JSON.stringify(data)}`;
  if (localStorage.getItem(SYNCED) === key) return true;
  await be.savePush(await idFor(where), data);
  localStorage.setItem(SYNCED, key);
  return true;
}

// Stop alerts on this phone (the browser permission stays as it is). Never takes more than
// a few seconds, so signing out can't get stuck on it (offline, or no service worker).
export async function removeThisPhone() {
  localStorage.removeItem(SYNCED);
  const work = (async () => {
    if (isApp()) {
      const token = savedPushToken();
      if (token) await be.removePush(await idFor(token));
      await dropPushToken();
      return;
    }
    const sub = await currentSub();
    if (sub) await be.removePush(await idFor(sub.endpoint));
  })().catch(() => {});
  await Promise.race([work, new Promise((r) => setTimeout(r, 4000))]);
}
