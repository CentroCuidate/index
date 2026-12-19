/* ═══════════════════════════════════════════════
   Centro Cuídate · Service Worker v3
   Gestiona caché offline y notificaciones push
   ═══════════════════════════════════════════════ */

const CACHE = "ccuida-v3";
const SHELL = ["./"];

/* ── INSTALACIÓN: precachear el shell ── */
self.addEventListener("install", function(e) {
  e.waitUntil(
    caches.open(CACHE).then(function(cache) {
      return cache.addAll(SHELL);
    })
  );
  self.skipWaiting();
});

/* ── ACTIVACIÓN: limpiar cachés viejas ── */
self.addEventListener("activate", function(e) {
  e.waitUntil(
    caches.keys().then(function(keys) {
      return Promise.all(
        keys.filter(function(k) { return k !== CACHE; })
            .map(function(k) { return caches.delete(k); })
      );
    })
  );
  self.clients.claim();
});

/* ── FETCH: servir desde caché cuando no hay red ── */
self.addEventListener("fetch", function(e) {
  var url = e.request.url;
  /* Solo interceptar navegación y recursos propios (no Firebase/APIs) */
  if (
    e.request.mode === "navigate" ||
    (url.indexOf(self.location.origin) === 0 &&
     url.indexOf("firebase") < 0 &&
     url.indexOf("googleapis") < 0)
  ) {
    e.respondWith(
      fetch(e.request).then(function(r) {
        if (r && r.status === 200) {
          var cl = r.clone();
          caches.open(CACHE).then(function(c) { c.put(e.request, cl); });
        }
        return r;
      }).catch(function() {
        return caches.match(e.request).then(function(c) {
          return c || caches.match("./");
        });
      })
    );
    return;
  }
});

/* ── MENSAJES: programar notificaciones de recordatorio ──
   A19: un temporizador por id (reprogramar no duplica), nada a más de 24 días
   (setTimeout no admite más de ~24,8 días y saltaría al instante) y se pueden cancelar. */
var _temporizadores = {};
var MAX_ESPERA = 24 * 86400000;
self.addEventListener("message", function(e) {
  var d = e.data;
  if (!d) return;
  if (d.type === "CANCEL_NOTIF") {
    if (_temporizadores[d.id]) { clearTimeout(_temporizadores[d.id]); delete _temporizadores[d.id]; }
    return;
  }
  if (d.type !== "SCHEDULE_NOTIF") return;
  var espera = typeof d.delay === "number" ? d.delay : 0;
  if (espera < 0 || espera > MAX_ESPERA) return;
  if (_temporizadores[d.id]) clearTimeout(_temporizadores[d.id]);
  _temporizadores[d.id] = setTimeout(function() {
    delete _temporizadores[d.id];
    self.registration.showNotification(d.title || "Centro Cuídate", {
      body: d.body || "Recordatorio",
      tag: "rem-" + d.id,
      requireInteraction: true,
      vibrate: [200, 100, 200]
    });
  }, espera);
});

/* ── CLICK EN NOTIFICACIÓN: abrir la app ── */
self.addEventListener("notificationclick", function(e) {
  e.notification.close();
  e.waitUntil(
    clients.matchAll({ type: "window" }).then(function(cs) {
      for (var i = 0; i < cs.length; i++) {
        if (cs[i].focus) return cs[i].focus();
      }
      if (clients.openWindow) return clients.openWindow("./");
    })
  );
});
