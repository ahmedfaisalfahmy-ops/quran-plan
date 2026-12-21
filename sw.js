/* خطة حفظ القرآن — service worker
   الغرض: يجعل الصفحة قابلة للتثبيت على أندرويد، وتفتح بدون إنترنت.
   لا يلمس الصوت ولا نصوص القرآن القادمة من الشبكة، ولا ملف التطبيق (APK). */
var CACHE = "quran-plan-v2";
var SHELL = [
  "./",
  "./index.html",
  "./manifest.webmanifest",
  "./icons/icon-192.png",
  "./icons/icon-512.png",
  "./icons/icon-maskable-512.png",
  "./icons/apple-touch-icon.png",
  "./icons/favicon-64.png"
];

/* نخزّن بس اللي ينفع يتخزن: صفحات وملفات واجهة. مش هنحط ملف التطبيق ولا أي حاجة تانية مكان الصفحة. */
function cacheable(res){
  if (!res || res.status !== 200 || res.type !== "basic") return false;
  var ct = (res.headers.get("content-type") || "").toLowerCase();
  return ct.indexOf("text/") === 0 || ct.indexOf("image/") === 0 ||
         ct.indexOf("application/json") === 0 || ct.indexOf("application/manifest") === 0 ||
         ct.indexOf("javascript") !== -1;
}

self.addEventListener("install", function (e) {
  e.waitUntil(
    caches.open(CACHE).then(function (c) {
      return c.addAll(SHELL).catch(function () {
        /* لو فشل أي ملف، خزّن الباقي بدل ما يفشل التثبيت كله */
        return Promise.all(SHELL.map(function (u) {
          return c.add(u).catch(function () {});
        }));
      });
    }).then(function () { return self.skipWaiting(); })
  );
});

self.addEventListener("activate", function (e) {
  e.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(keys.map(function (k) {
        if (k !== CACHE) return caches.delete(k);
      }));
    }).then(function () { return self.clients.claim(); })
  );
});

self.addEventListener("fetch", function (e) {
  var req = e.request;
  if (req.method !== "GET") return;

  var url;
  try { url = new URL(req.url); } catch (err) { return; }

  /* الصوت والخطوط وواجهة النص القرآني: شبكة فقط، من غير أي تدخل */
  if (url.origin !== self.location.origin) return;

  /* صفحة التحميل وملف الـAPK: من غير أي تدخل، عشان التنزيل مايتلخبطش */
  if (url.pathname.indexOf("/apk/") !== -1) return;

  /* التنقل بين الصفحات: الشبكة أولًا، والنسخة المخزنة لو مفيش نت */
  if (req.mode === "navigate") {
    e.respondWith(
      fetch(req).then(function (res) {
        var ct = (res.headers.get("content-type") || "").toLowerCase();
        if (res && res.ok && ct.indexOf("text/html") !== -1) {
          var copy = res.clone();
          caches.open(CACHE).then(function (c) { c.put("./index.html", copy); });
        }
        return res;
      }).catch(function () {
        return caches.match("./index.html").then(function (r) {
          return r || caches.match("./");
        });
      })
    );
    return;
  }

  /* بقية ملفات الموقع: المخزّن أولًا، وبعدين الشبكة */
  e.respondWith(
    caches.match(req).then(function (hit) {
      if (hit) return hit;
      return fetch(req).then(function (res) {
        if (cacheable(res)) {
          var copy = res.clone();
          caches.open(CACHE).then(function (c) { c.put(req, copy); });
        }
        return res;
      });
    })
  );
});
