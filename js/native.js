// The Braaicast app (Android, later iPhone) opens this same website inside a Capacitor shell.
// There the page can use the phone's own Google sign-in and push alerts through window.Capacitor.
// In a normal browser none of this runs: isApp() is false.
const cap = () => window.Capacitor;
export const isApp = () => !!cap()?.isNativePlatform?.();
const plugin = (name) => (isApp() && cap().isPluginAvailable(name) ? cap().Plugins[name] : null);

/* ---------- Google sign-in ---------- */
// Google doesn't allow its web sign-in inside apps, so the app asks the phone's Google account
// for an ID token and we sign in to Firebase with that.
export const nativeGoogle = () => !!plugin('FirebaseAuthentication');
export async function googleIdToken() {
  const r = await plugin('FirebaseAuthentication').signInWithGoogle();
  const token = r?.credential?.idToken;
  if (!token) throw Object.assign(new Error('No Google token'), { code: 'auth/popup-closed-by-user' });
  return token;
}
export async function googleSignOut() {
  try { await plugin('FirebaseAuthentication')?.signOut(); } catch {}
}

/* ---------- push alerts ---------- */
const FCM = 'braai:fcmToken';
export const nativePush = () => !!plugin('FirebaseMessaging');
// 'granted' | 'denied' | 'default', like Notification.permission.
export async function pushPermission() {
  const r = await plugin('FirebaseMessaging').checkPermissions();
  return r.receive === 'granted' ? 'granted' : r.receive === 'denied' ? 'denied' : 'default';
}
export async function askPushPermission() {
  const r = await plugin('FirebaseMessaging').requestPermissions();
  return r.receive === 'granted' ? 'granted' : r.receive === 'denied' ? 'denied' : 'default';
}
export async function pushToken() {
  const { token } = await plugin('FirebaseMessaging').getToken();
  if (token) localStorage.setItem(FCM, token);
  return token;
}
export const savedPushToken = () => localStorage.getItem(FCM);
export async function dropPushToken() {
  localStorage.removeItem(FCM);
  try { await plugin('FirebaseMessaging')?.deleteToken(); } catch {}
}

// Tapping an alert opens the page it points to (the day, the tips page, …).
export function listenForAlertTaps() {
  const fm = plugin('FirebaseMessaging');
  if (!fm) return;
  // Android groups alerts in channels the person can turn off one by one in the phone's settings.
  if (cap().getPlatform() === 'android') {
    fm.createChannel({ id: 'braai', name: 'Braai alerts', description: 'The morning braai score, great-day heads-ups and fun braai messages', importance: 4 }).catch(() => {});
  }
  fm.addListener('notificationActionPerformed', (e) => {
    const url = e?.notification?.data?.url;
    if (!url) return;
    try {
      const u = new URL(url, location.href);
      if (u.origin === location.origin) location.hash = u.hash || '#/week';
    } catch {}
  });
}

/* ---------- from app version 1.1 ---------- */
// Older installs load this same page without these, so the callers check first.
export const canUseCamera = () => !!plugin('Braai');
export const canSharePhoto = () => !!plugin('Braai');
export const sharePhoto = (dataUrl, text) => plugin('Braai').sharePhoto({ image: dataUrl.split(',')[1], text });
// A Braaicast link tapped somewhere else (WhatsApp, say) opens its page here.
export function listenForLinks(onOpen) {
  plugin('Braai')?.addListener('link', ({ url }) => {
    try {
      const u = new URL(url);
      // Links in the sign-up and password emails carry their code in the address (see handleEmailLink).
      if (u.searchParams.has('oobCode') || u.searchParams.has('done')) location.replace(location.pathname + u.search);
      else if (u.hash.startsWith('#/')) { onOpen(); location.hash = u.hash; }
    } catch {}
  });
}

// The phone's status bar: light text on the dark theme, dark text on the light one.
export function matchStatusBar(dark) {
  const sb = plugin('StatusBar');
  if (sb) sb.setStyle({ style: dark ? 'DARK' : 'LIGHT' }).catch(() => {});
}
