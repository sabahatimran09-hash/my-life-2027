// Change the number when app files change.
const CACHE = 'mylife-v13';
const FILES = ['./', 'index.html', 'styles.css', 'app.js', 'db.js', 'backup.js', 'settings.js', 'plan.js', 'habits.js', 'wellbeing.js', 'journal.js', 'goals.js', 'finance.js', 'moneyplan.js', 'career.js', 'learning.js', 'admin.js', 'reminders.js', 'insights.js', 'manifest.json', 'heading.woff2', 'body.woff2', 'icon-192.png', 'icon-512.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k.startsWith('mylife-') && k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

// Online: fetch the newest file. Offline: use the saved copy.
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || !e.request.url.startsWith(self.registration.scope)) return;
  e.respondWith(
    fetch(e.request, { cache: 'no-cache' }).then(res => {
      if (res.ok) {
        const copy = res.clone();
        e.waitUntil(caches.open(CACHE).then(c => c.put(e.request, copy)));
      }
      return res;
    }).catch(() => caches.match(e.request, { ignoreSearch: true })
      .then(hit => hit || Response.error()))
  );
});

// Tapping a reminder notification opens the app.
self.addEventListener('notificationclick', e => {
  e.notification.close();
  e.waitUntil(clients.matchAll({ type: 'window' })
    .then(list => list[0] ? list[0].focus() : clients.openWindow('./')));
});
