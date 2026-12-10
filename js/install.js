// "Add Braaicast to your home screen": a guide on iPhone (Apple has no install button for websites)
// and a one-tap Install button where the browser offers one (Android Chrome, Samsung Internet, Edge).
const SNOOZE = 'braai:installSnooze';
const SNOOZE_DAYS = 7;
let deferred = null;   // the browser's install prompt, when it offers one
let onChange = () => {};

export const isIOS = () => /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
export const standalone = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const phone = () => matchMedia('(pointer: coarse)').matches;

window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); deferred = e; onChange(); });
window.addEventListener('appinstalled', () => { deferred = null; localStorage.setItem(SNOOZE, String(Date.now() + 3650 * 864e5)); onChange(); });

// Called when the install button appears or goes away, so the page can redraw.
export function onInstallChange(fn) { onChange = fn; }

const canInstall = () => !standalone() && (isIOS() || (deferred && phone()));
const snoozed = () => Date.now() < Number(localStorage.getItem(SNOOZE) || 0);

const SHARE = '<svg class="ios-share" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3v12M8 7l4-4 4 4" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/><path d="M8 10H6a1 1 0 0 0-1 1v9a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-9a1 1 0 0 0-1-1h-2" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>';
const PLUS = '<svg class="ios-share" viewBox="0 0 24 24" aria-hidden="true"><rect x="4" y="4" width="16" height="16" rx="4" fill="none" stroke="currentColor" stroke-width="2"/><path d="M12 8v8M8 12h8" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>';

// where: 'week' (can be dismissed for a week) or 'alerts' (always shown, about notifications).
export function installCardHTML(where = 'week') {
  if (!canInstall() || (where === 'week' && snoozed())) return '';
  const why = where === 'alerts'
    ? (isIOS() ? 'On iPhone, braai alerts only work once Braaicast is on your home screen.' : 'Add Braaicast to your home screen to get braai alerts.')
    : 'It opens full screen like an app and can tell you when a great braai day is coming.';
  const body = isIOS()
    ? `<ol class="install-steps">
        <li>Tap <span class="nw"><b>Share</b> ${SHARE}</span> in your browser's toolbar</li>
        <li>Scroll down and tap <span class="nw"><b>Add to Home Screen</b> ${PLUS}</span></li>
        <li>Open <b>Braaicast</b> from your home screen</li>
      </ol>`
    : '<button class="btn btn-fire wide" id="installGo">Install Braaicast</button>';
  return `<section class="card install-card" id="installCard">
      <div class="install-head">
        <img src="icons/icon-192.png" alt="" width="44" height="44">
        <div><h3>Put Braaicast on your home screen</h3><p class="muted">${why}</p></div>
      </div>
      ${body}
      ${where === 'week' ? '<button class="link install-later" id="installLater">Not now</button>' : ''}
    </section>`;
}

export function bindInstall() {
  document.getElementById('installGo')?.addEventListener('click', async () => {
    if (!deferred) return;
    deferred.prompt();
    await deferred.userChoice.catch(() => {});
    deferred = null;
    onChange();
  });
  document.getElementById('installLater')?.addEventListener('click', () => {
    localStorage.setItem(SNOOZE, String(Date.now() + SNOOZE_DAYS * 864e5));
    document.getElementById('installCard')?.remove();
  });
}
