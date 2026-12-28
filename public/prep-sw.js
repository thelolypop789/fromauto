// Service worker for /prep only (registered with scope "/prep"; the teacher app is never controlled).
// - App pages (/prep, /prep/stats, ... all served by prep.html): network first, the cached app shell when offline.
// - Static pages (/prep/welcome/, /prep/sample/...): network first, cached under their own URL. They must never be
//   stored as the app shell, or an offline launch of the app opens the landing page instead.
// - Hashed build assets, icons and fonts: cache first (file names change on every build); old assets are pruned.
// - Supabase / API calls: never touched, always live.
const VERSION = "prep-v3";
const SHELL = "/prep";
const MAX_ASSETS = 120;
const isStatic = path => /^\/prep\/(welcome|sample)(\/|$)/.test(path);

self.addEventListener("install", event => {
  event.waitUntil(caches.open(VERSION).then(c => c.add(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k.startsWith("prep-") && k !== VERSION).map(k => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

// Keeps the newest MAX_ASSETS build files: cache.keys() lists entries in insertion order, oldest first.
async function prune(cache) {
  const keys = (await cache.keys()).filter(r => new URL(r.url).pathname.startsWith("/assets/"));
  await Promise.all(keys.slice(0, Math.max(0, keys.length - MAX_ASSETS)).map(r => cache.delete(r)));
}

self.addEventListener("fetch", event => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);

  if (req.mode === "navigate" && url.origin === location.origin) {
    const key = isStatic(url.pathname) ? url.pathname : SHELL;
    event.respondWith(
      fetch(req)
        .then(res => {
          if (res.ok) { const copy = res.clone(); caches.open(VERSION).then(c => c.put(key, copy)); }
          return res;
        })
        .catch(() => caches.match(key).then(hit => hit || caches.match(SHELL))),
    );
    return;
  }

  const cacheable =
    (url.origin === location.origin && (url.pathname.startsWith("/assets/") || url.pathname.startsWith("/prep-icons/"))) ||
    url.hostname === "fonts.googleapis.com" || url.hostname === "fonts.gstatic.com";
  if (!cacheable) return;

  event.respondWith(
    caches.match(req).then(hit => hit || fetch(req).then(res => {
      if (res.ok || res.type === "opaque") {
        const copy = res.clone();
        caches.open(VERSION).then(c => c.put(req, copy).then(() => (url.pathname.startsWith("/assets/") ? prune(c) : undefined)));
      }
      return res;
    })),
  );
});

// Web Push (sent by the prep-push edge function). iOS requires every push to show a notification.
self.addEventListener("push", event => {
  let d = {};
  try { d = event.data ? event.data.json() : {}; } catch { /* bad payload: show the generic text */ }
  event.waitUntil(self.registration.showNotification(d.title || "ซ้อมสอบ SOBPREP", {
    body: d.body || "มีข่าวใหม่ แตะเพื่อดู", icon: "/prep-icons/icon-192.png", tag: d.tag || undefined, data: { url: d.url || "/prep" },
  }));
});

self.addEventListener("notificationclick", event => {
  event.notification.close();
  let url = new URL(event.notification.data?.url || "/prep", location.origin);
  if (url.origin !== location.origin) url = new URL("/prep", location.origin);
  event.waitUntil((async () => {
    const wins = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    const win = wins.find(w => /^\/prep(\/|$)/.test(new URL(w.url).pathname) && !isStatic(new URL(w.url).pathname));
    if (!win) return self.clients.openWindow(url.href);
    const front = await win.focus().catch(() => win);
    // A round or mock exam in progress lives in that page's memory: bring it forward, never navigate away from it.
    if (/^\/prep\/(play|mock\/play)/.test(new URL(win.url).pathname)) return undefined;
    return front.navigate(url.href).catch(() => self.clients.openWindow(url.href));
  })());
});
