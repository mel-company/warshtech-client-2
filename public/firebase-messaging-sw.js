/* This app does not use Firebase Cloud Messaging.
   A leftover browser registration may still request this file on localhost.
   Activate, then unregister so the 404 and stale worker go away. */
self.addEventListener("install", (event) => {
  event.waitUntil(self.skipWaiting());
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    self.registration.unregister().then(() => self.clients.claim()),
  );
});
