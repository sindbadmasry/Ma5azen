// Service Worker - مخزن الخردة
// الشبكة أولاً للصفحة (حتى تظهر التحديثات فوراً) مع الرجوع للكاش عند انقطاع الإنترنت.
// طلبات الخدمات الخارجية (Firebase / جوجل) لا تُخزن أبداً.
const CACHE_NAME = 'scrap-v66';
const PRECACHE = ['./', './index.html', './manifest.json', './icon-192.png', './icon-512.png', './icon-maskable-512.png', './apple-touch-icon.png', './favicon.png',
  './app.css', './config.js', './engine.js', './firebase.js', './vendor/firebase/firebase-app-compat.js', './vendor/firebase/firebase-auth-compat.js', './vendor/firebase/firebase-firestore-compat.js', './backend.js', './vendor/alpine.min.js', './vendor/html2pdf/html2pdf.bundle.min.js', './vendor/cairo/cairo.css', './vendor/fontawesome/css/all.min.css',
  './vendor/fontawesome/webfonts/fa-solid-900.woff2', './vendor/fontawesome/webfonts/fa-brands-400.woff2',
  './vendor/cairo/cairo-arabic-400-normal.woff2', './vendor/cairo/cairo-arabic-600-normal.woff2', './vendor/cairo/cairo-arabic-700-normal.woff2', './vendor/cairo/cairo-arabic-900-normal.woff2', './vendor/cairo/cairo-latin-400-normal.woff2', './vendor/cairo/cairo-latin-600-normal.woff2', './vendor/cairo/cairo-latin-700-normal.woff2',
  './js/core.js', './js/companies.js', './js/single.js', './js/saas.js', './js/data.js', './js/forms.js', './js/entry.js', './js/review.js', './js/setup.js', './js/book.js', './js/matform.js', './js/home.js', './js/pricing.js', './js/ledger.js', './js/security.js', './js/money.js', './js/books.js', './js/ops.js', './js/tax.js', './js/accounts.js', './js/auditor.js', './js/reports.js', './js/backup.js', './js/print.js', './js/sorting.js', './js/partners.js', './js/capital.js', './js/assets.js', './js/ui.js', './js/odoo-views.js', './js/odoo-form.js', './js/screens.js', './js/odoo-models.js', './js/odoo-apps.js', './js/odoo-reports.js', './js/odoo-statements.js', './js/odoo-analysis.js', './js/holds.js', './js/returns.js', './js/odoo-hub.js', './js/sw-register.js', './js/loader.js',
  './css/style.css', './css/odoo.css', './css/odoo-forms.css', './screens/cash.html', './screens/home.html', './screens/launcher.html', './screens/reports.html', './screens/review.html', './screens/settings.html', './screens/start.html', './screens/view.html',
  './modals/accounts.html', './modals/admin.html', './modals/assets.html', './modals/auditor.html', './modals/book.html', './modals/capital.html', './modals/cash.html', './modals/cheques.html', './modals/company.html', './modals/invoice.html', './modals/items.html', './modals/odoo.html', './modals/ops.html', './modals/parties.html', './modals/partners.html', './modals/periods.html', './modals/plus.html', './modals/prices.html', './modals/pricing.html', './modals/security.html', './modals/setup.html', './modals/subscription.html', './modals/sorting.html', './modals/workers.html'];

self.addEventListener('install', event => {
  // cache: 'reload' عشان ما ياخدش نسخة قديمة من كاش المتصفح
  event.waitUntil(caches.open(CACHE_NAME).then(cache => cache.addAll(PRECACHE.map(u => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting()));
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k !== CACHE_NAME).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.hostname.includes('googleusercontent.com')) return;

  // ملفات التطبيق: نتأكد من السيرفر كل مرة (no-cache = سؤال سريع بالـ ETag) فيظهر أي تحديث فوراً
  const same = url.origin === self.location.origin;
  event.respondWith(
    (same ? fetch(req, { cache: 'no-cache' }) : fetch(req))
      .then(res => {
        if (res && (res.ok || res.type === 'opaque')) {
          const copy = res.clone();
          caches.open(CACHE_NAME).then(cache => cache.put(req, copy));
        }
        return res;
      })
      .catch(() => caches.match(req).then(r => r || caches.match('./index.html')))
  );
});
