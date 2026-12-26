const CACHE_NAME = "bujji-cellulars-v6";
const OFFLINE_URL = "/offline";

const PRECACHE_ASSETS = [
  "/",
  OFFLINE_URL,
  "/icons/icon-192.png",
  "/icons/icon-512.png",
  "/icons/apple-touch-icon.png",
];

// Never cache sensitive/private routes or authenticated API responses
const NO_CACHE_PREFIXES = [
  "/admin",
  "/api/admin",
  "/api/auth",
  "/api/orders",
  "/api/repairs",
  "/api/customizations",
  "/api/uploads",
  "/checkout",
  "/account",
];

function shouldBypassCache(url) {
  if (url.origin !== self.location.origin) return true;
  if (
    (url.hostname === "localhost" || url.hostname === "127.0.0.1") &&
    url.pathname.startsWith("/_next/")
  ) {
    return true;
  }
  return NO_CACHE_PREFIXES.some((prefix) => url.pathname.startsWith(prefix));
}

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => cache.addAll(PRECACHE_ASSETS))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key !== CACHE_NAME)
            .map((key) => caches.delete(key))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;

  const url = new URL(request.url);
  if (shouldBypassCache(url)) {
    return;
  }

  // Network-first for HTML page navigations
  if (request.mode === "navigate") {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response.ok) {
            const copy = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
          }
          return response;
        })
        .catch(async () => {
          const cached = await caches.match(request);
          if (cached) return cached;
          return caches.match(OFFLINE_URL);
        })
    );
    return;
  }

  // Cache-first for immutable content-hashed Next.js static chunks (fastest repeat PWA opens)
  if (url.pathname.startsWith("/_next/static/")) {
    event.respondWith(
      caches.match(request).then((cached) => {
        if (cached) return cached;
        return fetch(request).then((response) => {
          if (response.ok) {
            const copy = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
          }
          return response;
        });
      })
    );
    return;
  }

  // Stale-while-revalidate for public icons & local storefront images
  if (
    url.pathname.startsWith("/images/") ||
    url.pathname.startsWith("/icons/")
  ) {
    event.respondWith(
      caches.match(request).then((cached) => {
        const fetched = fetch(request)
          .then((response) => {
            if (response.ok) {
              const copy = response.clone();
              caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
            }
            return response;
          })
          .catch(() => cached);
        return cached || fetched;
      })
    );
  }
});

// Standards-based Web Push + Web Badging handler (privacy-safe lock-screen alerts only)
self.addEventListener("push", (event) => {
  let payload = {
    title: "Bujji Cellulars Admin",
    body: "You have a new store alert. Sign in to view details.",
    url: "/admin/notifications",
    tag: "bujji-admin",
    badgeCount: null,
  };
  if (event.data) {
    try {
      const parsed = event.data.json();
      payload = {
        title: String(parsed.title || payload.title),
        body: String(parsed.body || payload.body),
        url:
          typeof parsed.url === "string" && parsed.url.startsWith("/admin")
            ? parsed.url
            : "/admin/notifications",
        tag: String(parsed.tag || payload.tag),
        badgeCount:
          typeof parsed.badgeCount === "number" && Number.isFinite(parsed.badgeCount)
            ? Math.max(0, Math.floor(parsed.badgeCount))
            : null,
      };
    } catch {
      // Fallback to generic payload
    }
  }

  const tasks = [
    self.registration.showNotification(payload.title, {
      body: payload.body,
      icon: "/icons/icon-192.png",
      badge: "/icons/icon-192.png",
      tag: payload.tag,
      renotify: true,
      data: { url: payload.url },
    }),
  ];

  if (payload.badgeCount !== null && self.navigator) {
    if (
      payload.badgeCount > 0 &&
      typeof self.navigator.setAppBadge === "function"
    ) {
      tasks.push(
        self.navigator.setAppBadge(payload.badgeCount).catch(() => undefined)
      );
    } else if (
      payload.badgeCount === 0 &&
      typeof self.navigator.clearAppBadge === "function"
    ) {
      tasks.push(self.navigator.clearAppBadge().catch(() => undefined));
    }
  }

  event.waitUntil(Promise.all(tasks));
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const rawUrl = event.notification?.data?.url;
  const targetUrl =
    typeof rawUrl === "string" && rawUrl.startsWith("/admin")
      ? rawUrl
      : "/admin/notifications";

  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((clients) => {
      for (const client of clients) {
        if ("focus" in client && client.url.includes("/admin")) {
          if ("navigate" in client) client.navigate(targetUrl);
          return client.focus();
        }
      }
      if (self.clients.openWindow) {
        return self.clients.openWindow(targetUrl);
      }
      return undefined;
    })
  );
});
