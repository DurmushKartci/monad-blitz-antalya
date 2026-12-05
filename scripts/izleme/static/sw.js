// Panonun service worker'ı: yalnız push bildirimi. Sayfaları önbelleğe almaz; pano hep canlı veriyi gösterir.
// Sunucu boş bir push yollar; ayrıntı panodan bu cihazın kendi oturumuyla çekilir, push servisinden içerik geçmez.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', event => event.waitUntil(self.clients.claim()));

self.addEventListener('push', event => {
  event.waitUntil((async () => {
    let note = {title: 'Seni bekleyen yeni bir iş var', body: 'Ayrıntı için panoyu aç.', url: '/bekleyenler'};
    try {
      const r = await fetch('/api/push/son', {credentials: 'same-origin', cache: 'no-store'});
      if (r.ok) { const d = await r.json(); if (d && d.title) note = {title: d.title, body: d.body || '', url: d.url || '/bekleyenler'}; }
    } catch (e) { /* oturum düşmüşse genel metin gösterilir */ }
    // Her push bir bildirim göstermek zorundadır (sessiz push'a tarayıcı izin vermez).
    await self.registration.showNotification(note.title, {
      body: note.body, tag: 'roku-pano-bekleyen', renotify: true, icon: '/ikon/192.png', badge: '/ikon/192.png',
      data: {url: note.url}});
  })());
});

self.addEventListener('notificationclick', event => {
  event.notification.close();
  const url = new URL((event.notification.data && event.notification.data.url) || '/bekleyenler', self.location.origin).href;
  event.waitUntil((async () => {
    const open = await self.clients.matchAll({type: 'window', includeUncontrolled: true});
    for (const client of open) {
      if (new URL(client.url).origin === self.location.origin) { await client.focus(); return client.navigate(url); }
    }
    return self.clients.openWindow(url);
  })());
});
