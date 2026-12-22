// Photos on posts: shrunk on the phone before they're sent (this also drops the photo's hidden data,
// such as where it was taken), and loaded one by one as you scroll. Seen photos are kept on the phone.
import * as be from './backend.js';

export const MAX_PHOTO = 180000;   // characters of base64, about 135 KB (the database allows 200 000)
const STEPS = [[1080, 0.8], [1080, 0.65], [900, 0.6], [720, 0.55], [600, 0.45]];

export async function shrinkPhoto(file) {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    for (const [side, q] of STEPS) {
      const k = Math.min(1, side / Math.max(img.naturalWidth, img.naturalHeight));
      const c = document.createElement('canvas');
      c.width = Math.max(1, Math.round(img.naturalWidth * k)); c.height = Math.max(1, Math.round(img.naturalHeight * k));
      const g = c.getContext('2d');
      g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);
      g.drawImage(img, 0, 0, c.width, c.height);
      const out = c.toDataURL('image/jpeg', q);
      if (out.startsWith('data:image/jpeg;base64,') && out.length <= MAX_PHOTO) return out;
    }
    throw new Error('too-big');
  } finally { URL.revokeObjectURL(url); }
}

const seen = new Map();   // post id -> promise of its photo
const STORE = 'braai-photos', KEEP = 80;
const keyOf = (id) => `photo-cache/${id}`;

async function fetchPhoto(id) {
  const box = await globalThis.caches?.open(STORE).catch(() => null);
  const hit = await box?.match(keyOf(id)).catch(() => null);
  if (hit) return hit.text();
  const img = await be.postPhoto(id);
  if (!img?.startsWith('data:image/jpeg;base64,')) throw new Error('no-photo');
  box?.put(keyOf(id), new Response(img)).then(() => box.keys())
    .then((keys) => Promise.all(keys.slice(0, Math.max(0, keys.length - KEEP)).map((k) => box.delete(k)))).catch(() => {});
  return img;
}
export function photo(id) {
  if (!seen.has(id)) { const p = fetchPhoto(id); seen.set(id, p); p.catch(() => seen.delete(id)); }
  return seen.get(id);
}
export function forgetPhoto(id) {
  seen.delete(id);
  globalThis.caches?.open(STORE).then((c) => c.delete(keyOf(id))).catch(() => {});
}

let watcher = null;
// Fills every <img data-photo="post id"> in the page when it comes near the screen.
export function loadPhotos(root) {
  watcher?.disconnect();
  const show = (img) => photo(img.dataset.photo).then((src) => { img.src = src; img.parentElement.classList.add('ready'); })
    .catch(() => img.parentElement.classList.add('failed'));
  watcher = new IntersectionObserver((list) => list.forEach((e) => { if (e.isIntersecting) { watcher.unobserve(e.target); show(e.target); } }), { rootMargin: '500px' });
  root.querySelectorAll('img[data-photo]').forEach((i) => watcher.observe(i));
}
