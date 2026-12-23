self.addEventListener('install',e=>e.waitUntil(self.skipWaiting()));
self.addEventListener('activate',e=>e.waitUntil((async()=>{await caches.delete('keepbook-shell-n12r1');await self.clients.claim();await self.registration.unregister()})()));
