/* Service Worker - مهندس التركيبات الكيميائية
   - يخزّن ملفات الواجهة الأساسية ليعمل التطبيق offline.
   - لا يتدخل أبداً في طلبات الـ API الخارجية (Gemini / Claude): يتركها للمتصفح كما هي.
   - غيّر رقم الإصدار عند أي تحديث لملفات الواجهة لإجبار المتصفح على تحميل النسخة الجديدة.
*/
const VERSION = "fv-pwa-v13";
const SHELL = ["./", "./index.html", "./manifest.json", "./icons/icon-192.png", "./icons/icon-512.png"];
const CDN_HOSTS = ["cdn.tailwindcss.com", "cdnjs.cloudflare.com", "fonts.googleapis.com", "fonts.gstatic.com"];

self.addEventListener("install", event => {
  event.waitUntil(
    caches.open(VERSION)
      .then(cache => cache.addAll(SHELL))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k !== VERSION).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", event => {
  const req = event.request;
  if (req.method !== "GET") return;

  const url = new URL(req.url);

  // ملفات الموقع نفسه
  if (url.origin === self.location.origin) {
    if (req.mode === "navigate") {
      event.respondWith(networkFirst(req));
    } else {
      event.respondWith(cacheFirst(req));
    }
    return;
  }

  // مكتبات الـ CDN والخطوط فقط
  if (CDN_HOSTS.includes(url.hostname)) {
    event.respondWith(staleWhileRevalidate(req));
    return;
  }

  // أي طلب آخر (Gemini / Claude API وغيرها) لا يُعترض إطلاقاً
});

async function networkFirst(req) {
  try {
    const res = await fetch(req);
    if (res.ok) {
      const cache = await caches.open(VERSION);
      cache.put("./index.html", res.clone());
    }
    return res;
  } catch (err) {
    const cached = await caches.match("./index.html");
    return cached || Response.error();
  }
}

async function cacheFirst(req) {
  const hit = await caches.match(req);
  if (hit) return hit;
  const res = await fetch(req);
  if (res.ok) {
    const cache = await caches.open(VERSION);
    cache.put(req, res.clone());
  }
  return res;
}

async function staleWhileRevalidate(req) {
  const cache = await caches.open(VERSION);
  const hit = await cache.match(req);
  const network = fetch(req)
    .then(res => {
      if (res.ok || res.type === "opaque") cache.put(req, res.clone());
      return res;
    })
    .catch(() => hit);
  return hit || network;
}
