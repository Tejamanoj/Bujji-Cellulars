// Separate scope and subscription from staff. No storage or fetch interception.
self.addEventListener("push", event => {
  if (typeof BroadcastChannel === "function") {
    const channel = new BroadcastChannel("bc-customer");
    channel.postMessage("refresh");
    channel.close();
  }
  let title = "New account update";
  let url = "/account?alerts=1";
  try {
    const payload = event.data.json();
    title = payload.title || title;
    if (typeof payload.url === "string" && payload.url.startsWith("/")) {
      url = payload.url;
    }
  } catch {}
  event.waitUntil(self.registration.showNotification("Bujji Cellulars", {
    body: title + ". Tap to view details.",
    icon: "/icons/icon-192.png",
    badge: "/icons/icon-192.png",
    data: { url },
  }));
});
self.addEventListener("notificationclick", event => {
  event.notification.close();
  const target = event.notification.data && typeof event.notification.data.url === "string"
    ? event.notification.data.url
    : "/account?alerts=1";
  event.waitUntil(self.clients.openWindow(target));
});
