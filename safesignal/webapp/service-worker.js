/* SafeSignal service worker — offline-first app shell.
 *
 * The grounding overlay must render with zero connectivity, including from a
 * cold start, so the entire shell is pre-cached at install and served
 * cache-first. API calls (/trigger, /cancel, websockets) are never cached.
 */

const CACHE_NAME = "safesignal-shell-v2";

const SHELL = [
  "./",
  "./index.html",
  "./style.css",
  "./app.js",
  "./manifest.json",
  "./icons/icon.svg",
  // Account pages. These need the network to be useful, but caching the shell
  // means an offline user gets the app rather than a browser error page.
  "./shared.js",
  "./signup.html",
  "./signup.js",
  "./signin.html",
  "./signin.js",
  "./dashboard.html",
  "./dashboard.js",
  "./checkin.html",
  "./checkin.js",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(SHELL))
  );
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))
      )
    ).then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const url = new URL(event.request.url);

  // Only handle same-origin GETs — API traffic goes straight to the network.
  if (event.request.method !== "GET" || url.origin !== self.location.origin) {
    return;
  }

  // Navigations carry query strings (e.g. checkin.html?session=5) that would
  // otherwise miss the cached page.
  const matchOpts = event.request.mode === "navigate" ? { ignoreSearch: true } : undefined;

  event.respondWith(
    caches.match(event.request, matchOpts).then((cached) => {
      if (cached) return cached;
      return fetch(event.request).then((response) => {
        // Opportunistically cache anything else from our origin.
        if (response.ok) {
          const copy = response.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(event.request, copy));
        }
        return response;
      }).catch(() => {
        // Offline navigation fallback: always serve the app shell.
        if (event.request.mode === "navigate") {
          return caches.match("./index.html");
        }
        return Response.error();
      });
    })
  );
});
