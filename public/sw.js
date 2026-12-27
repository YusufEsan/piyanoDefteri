// Yalnız sayfaya ve işçilere yalıtım başlığı ekler: tarayıcı ancak böyle çok çekirdek kullandırır, nota okuma hızlanır. Hiçbir şey saklamaz.
addEventListener('install', () => skipWaiting()); addEventListener('activate', e => e.waitUntil(clients.claim()));
addEventListener('fetch', e => {
  if (!['document', 'worker', 'sharedworker'].includes(e.request.destination) || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(fetch(e.request).then(r => { if (!r.status || r.type === 'opaqueredirect') return r; const h = new Headers(r.headers); h.set('Cross-Origin-Opener-Policy', 'same-origin'); h.set('Cross-Origin-Embedder-Policy', 'require-corp'); h.set('Cross-Origin-Resource-Policy', 'same-origin'); return new Response(r.body, { status: r.status, statusText: r.statusText, headers: h }); }));
});
