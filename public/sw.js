// Keeps the app opening without a connection. The list itself syncs through the page.
const CACHE = "shopping-v3";
const SHELL = ["/", "/index.html", "/manifest.webmanifest", "/icons/icon-192.png",
  "/img/pad.webp", "/img/quartz.jpg", "/img/clip.webp",
  "/img/note-yellow.webp", "/img/note-pink.webp", "/img/note-blue.webp", "/img/note-green.webp", "/img/note-orange.webp"];
self.addEventListener("install", (e) => { e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL))); self.skipWaiting(); });
self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener("fetch", (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== "GET" || u.pathname.startsWith("/api/") || u.hostname.endsWith("supabase.co")) return;
  // network first for the page so updates show up, cache first for everything else
  if (e.request.mode === "navigate") {
    e.respondWith(fetch(e.request).then((r) => { const c = r.clone(); caches.open(CACHE).then((x) => x.put("/", c)); return r; }).catch(() => caches.match("/")));
    return;
  }
  e.respondWith(caches.match(e.request).then((hit) => hit || fetch(e.request).then((r) => {
    if (r.ok && (u.origin === location.origin || u.hostname.endsWith("gstatic.com") || u.hostname.endsWith("googleapis.com"))) { const c = r.clone(); caches.open(CACHE).then((x) => x.put(e.request, c)); }
    return r;
  })));
});
