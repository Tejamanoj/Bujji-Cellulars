// Separate scope and subscription from staff. No storage or fetch interception.
self.addEventListener("push", event => {
  if (typeof BroadcastChannel === "function") {
    const channel = new BroadcastChannel("bc-customer");
    channel.postMessage("refresh");
    channel.close();
  }
  let title = "New account update";
  try { title = event.data.json().title || title; } catch {}
  event.waitUntil(self.registration.showNotification("Bujji Cellulars", {
    body: title + ". Open your account for details.",
    icon: "/icons/icon-192.png",
    badge: "/icons/icon-192.png",
  }));
});
self.addEventListener("notificationclick", event => {
  event.notification.close();
  event.waitUntil(self.clients.openWindow("/account?alerts=1"));
});
