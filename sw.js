/* BUZZER BEATER: the first version's offline worker, retired.
   The game moved to v2/, which has no offline worker. A browser that still has the old worker picks this file
   up on its next visit; it clears that worker's saved copy of the old game and removes itself, so nobody is
   left holding a stale build. It touches only this game's caches, never another site's on the same address. */
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k.indexOf('buzzer-beater') === 0).map(k => caches.delete(k))))
      .then(() => self.registration.unregister())
  );
});
