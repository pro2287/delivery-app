/* مندوب — Service Worker
   Cache-first for the app shell, network-first for everything else.
   Cache name: delivery-courier-v21 (ارفع الرقم مع كل تعديل عشان
   النسخة القديمة متفضلش عايشة عند اللي معاهم اللينك).
   ملحوظة (بند 72): رقم العرض للمستخدم (1.20) مفصول عن اسم الكاش
   ده — الكاش رقم داخلي بس، والعرض بيتحسب من APP_MAJOR/APP_MINOR
   في app.js.
   Registration is done from app.js, وبيفحص وجود تحديث على كل
   فتحة وكل 5 دقائق، وبيظهر بانر "تحديث جديد — حدّث" بدل ما
   يفضل ساكت يخدم نسخة قديمة أيام. */

const CACHE_NAME = 'delivery-courier-v21';

const APP_SHELL = [
  './',
  './index.html',
  './styles.css',
  './app.js',
  './config.js',
  './manifest.webmanifest',
  './icon-512.png',
  './icon-192.png',
  './watermark.svg',
  './fonts/Cairo-Variable.ttf'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => cache.addAll(APP_SHELL))
      .then(() => self.skipWaiting())
      .catch((err) => {
        console.warn('[delivery-sw] install: some shell files could not be cached yet', err);
      })
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(
        keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key))
      ))
      .then(() => self.clients.claim())
  );
});

// التطبيق بيبعت SKIP_WAITING لما المستخدم يضغط "حدّث" في البانر —
// كده النسخة الجديدة تتفعّل فورًا من غير ما يستنى قفل التبويبات.
self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') self.skipWaiting();
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  const isSameOrigin = url.origin === self.location.origin;
  const isShellFile = APP_SHELL.some((path) => {
    const shellUrl = new URL(path, self.location.href);
    return shellUrl.pathname === url.pathname;
  });

  if (isSameOrigin && isShellFile) {
    // Cache-first for the app shell: works fully offline.
    event.respondWith(
      caches.match(request, { ignoreSearch: true }).then((cached) => {
        if (cached) return cached;
        return fetch(request).then((response) => {
          if (response && response.ok) {
            const copy = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
          }
          return response;
        });
      }).catch(() => offlineFallback(request))
    );
    return;
  }

  // Network-first for everything else.
  event.respondWith(
    fetch(request)
      .then((response) => {
        if (response && response.ok && isSameOrigin) {
          const copy = response.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
        }
        return response;
      })
      .catch(() => caches.match(request, { ignoreSearch: true })
        .then((cached) => cached || offlineFallback(request)))
  );
});

function offlineFallback(request) {
  if (request.mode === 'navigate' || request.destination === 'document') {
    return new Response(
      '<!DOCTYPE html><html lang="ar" dir="rtl"><head><meta charset="utf-8">' +
      '<meta name="viewport" content="width=device-width, initial-scale=1">' +
      '<title>مندوب — أوفلاين</title></head><body style="font-family:system-ui,sans-serif;text-align:center;padding:48px 24px">' +
      '<h1>مندوب</h1><p>أنت أوفلاين — البيانات بتتسجل على موبايلك وهتتزامن لما النت يرجع.</p>' +
      '<p><a href="./index.html">الصفحة الرئيسية</a></p></body></html>',
      { headers: { 'Content-Type': 'text/html; charset=utf-8' } }
    );
  }
  return new Response('', { status: 503, statusText: 'Offline' });
}
