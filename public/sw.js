self.addEventListener("push", (event) => {
  if (!event.data) return;
  let data = {};
  try {
    data = event.data.json();
  } catch {
    data = { title: "OmniChat AI", body: event.data.text() };
  }

  const title = data.title || "OmniChat AI — Human Attention Needed";
  const options = {
    body: data.body || "A customer needs your reply.",
    tag: data.tag || "omnichat-human-alert",
    renotify: true,
    requireInteraction: false,
    data: { url: data.url || "/dashboard/inbox" },
  };

  event.waitUntil(self.registration.showNotification(title, options));
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const targetUrl = (event.notification.data && event.notification.data.url) || "/dashboard/inbox";

  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((clientList) => {
      for (const client of clientList) {
        if ("focus" in client) {
          if (client.url.includes("/dashboard")) {
            client.focus();
            if ("navigate" in client) return client.navigate(targetUrl);
            return client;
          }
        }
      }
      if (self.clients.openWindow) {
        return self.clients.openWindow(targetUrl);
      }
    }),
  );
});
