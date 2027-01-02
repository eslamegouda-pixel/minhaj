const CACHE_NAME = "minhaj-v2-cache-2.9.19-s97.1";
const MUSHAF_QCF4_V2_CACHE = "minhaj-v2-qcf4-cache";
const TAFSIR_CACHE = "minhaj-v2-tafsir-cache";
const AUDIO_CACHE = "minhaj-audio-v1";

const CORE_SHELL = [
  "./",
  "./index.html",
  "./manifest.json",
  "./adhan.umd.min.js",
  "./adhan-makkah.mp3",
  "./icon-192.png",
  "./icon-512.png",
  "./cairo-arabic-400-normal.woff2",
  "./cairo-arabic-700-normal.woff2",
  "./amiri-arabic-400-normal.woff2",
  "./amiri-arabic-700-normal.woff2",
  "./tafsir/quran-uthmani.json.gz"
];
const OPTIONAL_SHELL = [
  "./mushaf.html",
  "./install.html",
  "./icon.svg",
  "./icon-maskable.svg",
  "./icon-180.png",
  "./icon-maskable-192.png",
  "./icon-maskable-512.png",
  "./cairo-latin-400-normal.woff2",
  "./cairo-latin-700-normal.woff2",
  "./cairo-arabic-800-normal.woff2",
  "./cairo-latin-800-normal.woff2",
  "./amiri-latin-400-normal.woff2",
  "./splash-plate.jpg",
  "./amiri-latin-700-normal.woff2",
  "./fonts/kfgqpc-hafs-v30.woff2"
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then(async (cache) => {
      try {
        await Promise.all(
          CORE_SHELL.map(async (asset) => {
            const res = await fetch(new Request(asset, { cache: "reload" }));
            if (!res || !res.ok) throw new Error("Core asset failed: " + asset);
            await cache.put(asset, res);
          })
        );
        await Promise.allSettled(
          OPTIONAL_SHELL.map((asset) =>
            fetch(new Request(asset, { cache: "reload" }))
              .then((res) => (res && res.ok ? cache.put(asset, res) : null))
              .catch(() => {})
          )
        );
      } catch (err) {
        await caches.delete(CACHE_NAME).catch(() => {});
        throw err;
      }
    })
  );
});

self.addEventListener("message", (event) => {
  if (event.data && event.data.type === "SKIP_WAITING") {
    self.skipWaiting();
  }
});

self.addEventListener("activate", (event) => {
  const keep = new Set(["minhaj-quran-v1", CACHE_NAME, TAFSIR_CACHE, AUDIO_CACHE, "minhaj-v2-adhkar-audio-v1", "minhaj-v2-ruqyah-audio-v1", MUSHAF_QCF4_V2_CACHE]);
  event.waitUntil(
    Promise.all([
      caches.keys().then((keys) =>
        Promise.all(keys.filter((k) => !keep.has(k) && !/^s\d+$/.test(k) && !k.startsWith("minhaj-v3-")).map((k) => caches.delete(k)))
      ),
      caches.open(AUDIO_CACHE).then((c) =>
        c.keys().then((reqs) =>
          Promise.all(reqs.map((rq) =>
            c.match(rq).then((res) => (!res || res.type === "opaque" || !res.ok) ? c.delete(rq) : null)
          ))
        )
      ).catch(() => {})
    ])
  );
  self.clients.claim();
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = req.url;
  if (url.includes("/mushaf-qcf4/") || url.includes("/tafsir/")) {
    event.respondWith(
      caches.open(MUSHAF_QCF4_V2_CACHE).then((cache) =>
        cache.match(req).then((hit) => hit || fetch(req).then((res) => {
          if (res && res.ok) cache.put(req, res.clone()).catch(() => {});
          return res;
        }))
      )
    );
    return;
  }


  if (url.includes("everyayah.com/data/") || url.includes("cdn.islamic.network/quran/audio/")) {
    event.respondWith(
      caches.open(AUDIO_CACHE).then((c) =>
        c.match(req, { ignoreSearch: true }).then((hit) =>
          hit || fetch(req).then((r) => {
            if (r && r.ok && r.type !== "opaque") c.put(req, r.clone()).catch(() => {});
            return r;
          })
        )
      )
    );
    return;
  }

  if (url.includes("api.alquran.cloud/v1/page/") && url.includes("/ar.muyassar")) {
    event.respondWith(
      caches.open(TAFSIR_CACHE).then((cache) =>
        cache.match(req).then((cached) =>
          cached || fetch(req).then((res) => {
            if (res && res.ok) cache.put(req, res.clone()).catch(() => {});
            return res;
          })
        )
      )
    );
    return;
  }

  if (url.includes("api.alquran.cloud")) {
    event.respondWith(fetch(req).catch(() => caches.match(req)));
    return;
  }

  if (req.mode === "navigate") {
    const u = new URL(req.url);
    const isAppShell = /\/(index\.html)?$/.test(u.pathname);
    if (!isAppShell) {
      // mushaf.html / install.html / any other page: its own cached copy or the network.
      // never the app shell — that is what made opening the mushaf restart the app.
      event.respondWith(
        caches.match(req, { ignoreSearch: true }).then((hit) =>
          hit || fetch(req).catch(() => caches.match("./index.html", { ignoreSearch: true }))
        )
      );
      return;
    }
    // app shell first (instant open, even on a bad connection), refresh in the background
    event.respondWith(
      caches.match("./index.html", { ignoreSearch: true }).then((shell) => {
        const net = fetch(new Request(req, { cache: "no-cache" }))
          .then((res) => {
            if (res && res.ok) {
              const copy = res.clone();
              caches.open(CACHE_NAME).then((c) => c.put("./index.html", copy)).catch(() => {});
            }
            return res;
          })
          .catch(() => null);
        if (shell) {
          event.waitUntil(net);
          return shell;
        }
        return net.then((res) => res || caches.match(req, { ignoreSearch: true }) ||
          new Response("<!doctype html><html lang=\"ar\" dir=\"rtl\"><meta charset=\"utf-8\"><title>مِنْهاج</title><body style=\"background:#07130f;color:#f6e2a1;font-family:system-ui;display:flex;align-items:center;justify-content:center;height:100vh;margin:0;text-align:center;padding:24px\"><div>تعذر الاتصال — اتأكد إن فيه إنترنت وجرّب تاني.</div></body></html>",
            { headers: { "Content-Type": "text/html; charset=utf-8" } }));
      })
    );
    return;
  }

  event.respondWith(
    caches.match(req, { ignoreSearch: true }).then((cached) => cached || fetch(req))
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((clientsArr) => {
      for (const client of clientsArr) {
        if ("focus" in client) return client.focus();
      }
      if (self.clients.openWindow) return self.clients.openWindow("./");
    })
  );
});
