// Minimal service worker: offline shell for the customer app. Never caches API responses or personal data.
const CACHE = "pb-shell-v1";
const SHELL = ["/offline.html", "/icon.svg"];
self.addEventListener("install", (e) => { e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL))); self.skipWaiting(); });
self.addEventListener("activate", (e) => { e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k))))); self.clients.claim(); });
self.addEventListener("fetch", (e) => {
  if (e.request.mode !== "navigate") return;
  e.respondWith(fetch(e.request).catch(() => caches.match("/offline.html")));
});
self.addEventListener("push", (e) => {
  const data = e.data ? e.data.json() : { title: "פלוס במדים", body: "יש לך עדכון חדש" };
  e.waitUntil(self.registration.showNotification(data.title, { body: data.body, icon: "/icon.svg", dir: "rtl", lang: "he" }));
});
