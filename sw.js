/* ===== رفيق البكالوريا — Service Worker =====
   بيحفظ هيكل الموقع عشان يفتح من غير نت، وبيجيب أي نسخة جديدة أول ما النت يرجع. */
const VERSION = "rafiq-shell-v22";
const SHELL = [
  "./",
  "./index.html",
  "./app.html",
  "./reminders-sb.js",
  "./supabase-adapter.js",
  "./supabase-config.js",
  "./styles.css",
  "./manifest.webmanifest",
  "./icons/icon-192.png",
  "./icons/icon-512.png",
  "./icons/maskable-512.png",
  "./icons/apple-touch-icon.png"
];

function abs(path) { return new URL(path, self.registration.scope).href; }

self.addEventListener("install", function (e) {
  e.waitUntil(
    caches.open(VERSION)
      .then(function (c) { return c.addAll(SHELL); })
      .then(function () { return self.skipWaiting(); })
  );
});

self.addEventListener("activate", function (e) {
  e.waitUntil(
    caches.keys()
      .then(function (keys) {
        return Promise.all(keys.map(function (k) { return k === VERSION ? null : caches.delete(k); }));
      })
      .then(function () { return self.clients.claim(); })
  );
});

self.addEventListener("fetch", function (e) {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;   /* Appwrite وجوجل بره الكاش */

  /* صفحات: نت الأول (عشان النسخة الجديدة تبان)، ولو مفيش نت نرجع للكاش */
  if (req.mode === "navigate") {
    e.respondWith(
      fetch(req).then(function (res) {
        if (res && res.ok) {
          const copy = res.clone();
          caches.open(VERSION).then(function (c) { c.put(req, copy); });
        }
        return res;
      }).catch(function () {
        return caches.match(req).then(function (hit) {
          if (hit) return hit;
          return caches.match(abs("./app.html")).then(function (h2) {
            return h2 || caches.match(abs("./index.html"));
          });
        });
      })
    );
    return;
  }

  /* ملفات: الكاش الأول وبعدين تحديث في الخلفية */
  e.respondWith(
    caches.match(req).then(function (hit) {
      const net = fetch(req).then(function (res) {
        if (res && res.ok) {
          const copy = res.clone();
          caches.open(VERSION).then(function (c) { c.put(req, copy); });
        }
        return res;
      }).catch(function () { return hit; });
      return hit || net;
    })
  );
});
