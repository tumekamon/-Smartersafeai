/*
 * SmartSafe service worker: keeps the app usable on site with poor or no signal.
 *
 * - Scripts, styles and fonts under /_next/static are versioned by the build, so they
 *   are served from the phone once fetched.
 * - Every app page is kept from its last visit (the app pre-saves the ones in the
 *   person's menu: components/offline/outbox-sync.tsx). Online, the network always
 *   wins; with no signal the saved copy opens instead, else the offline page.
 * - Pages hold no personal data: the server sends only a loading frame, and everything
 *   is drawn on the phone from its own database (lib/local-db.ts). So saved pages are
 *   safe to keep across sign-ins, and the data itself works with no signal.
 */

const PAGES = "smartsafe-pages-v2";
const STATIC = "smartsafe-static-v1";
const OFFLINE_URL = "/offline.html";

// Any app page; not files, the manifest or icons.
const keepPath = (p) => !p.includes(".") && !p.startsWith("/api/");

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(STATIC)
      .then((c) => c.addAll([OFFLINE_URL, "/icon-192.png"]))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith("smartsafe-") && k !== PAGES && k !== STATIC).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  if (url.pathname.startsWith("/_next/static/")) {
    event.respondWith(
      caches.match(req).then(
        (hit) =>
          hit ||
          fetch(req).then((res) => {
            if (res.ok) {
              const copy = res.clone();
              caches.open(STATIC).then((c) => c.put(req, copy));
            }
            return res;
          })
      )
    );
    return;
  }

  if (req.mode !== "navigate") return;

  const keep = keepPath(url.pathname);
  event.respondWith(
    fetch(req)
      .then((res) => {
        if (keep && res.ok && !res.redirected && (res.headers.get("content-type") || "").includes("text/html")) {
          const copy = res.clone();
          caches.open(PAGES).then((c) => c.put(url.pathname, copy));
        }
        return res;
      })
      .catch(async () => {
        const saved = keep ? await caches.match(url.pathname, { cacheName: PAGES, ignoreVary: true }) : undefined;
        return saved || (await caches.match(OFFLINE_URL)) || new Response("Offline", { status: 503 });
      })
  );
});
