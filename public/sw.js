self.addEventListener("push", (event) => {
  let payload = { title: "Leonessa", body: "", data: {} };
  try {
    payload = event.data ? event.data.json() : payload;
  } catch {
    payload = {
      title: "Leonessa",
      body: event.data ? event.data.text() : "",
      data: {},
    };
  }

  const data = payload.data && typeof payload.data === "object" ? payload.data : {};
  event.waitUntil(
    self.registration.showNotification(payload.title || "Leonessa", {
      body: payload.body || "",
      data,
    }),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const data = event.notification.data && typeof event.notification.data === "object"
    ? event.notification.data
    : {};
  const target =
    (typeof data.linkUrl === "string" && data.linkUrl.startsWith("/") && data.linkUrl) ||
    (typeof data.matchId === "string" && data.matchId ? `/live/${data.matchId}` : "/dashboard");

  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((clients) => {
      for (const client of clients) {
        if ("focus" in client) {
          client.navigate?.(target);
          return client.focus();
        }
      }
      if (self.clients.openWindow) {
        return self.clients.openWindow(target);
      }
      return undefined;
    }),
  );
});
