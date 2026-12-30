const CACHE_NAME = "minhaj-v2-cache-2.9.5";
const MUSHAF_QCF4_V2_CACHE = "minhaj-v2-qcf4-cache";
const TAFSIR_CACHE = "minhaj-v2-tafsir-cache";
const AUDIO_CACHE = "minhaj-v2-audio-cache";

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
  "./amiri-arabic-700-normal.woff2"
];
const OPTIONAL_SHELL = [
  "./mushaf.html",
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
  const keep = new Set(["minhaj-quran-v1", "minhaj-quran-audio-v1", CACHE_NAME, TAFSIR_CACHE, AUDIO_CACHE, "minhaj-v2-adhkar-audio-v1", "minhaj-v2-ruqyah-audio-v1", MUSHAF_QCF4_V2_CACHE]);
  event.waitUntil(
    Promise.all([
      caches.keys().then((keys) =>
        Promise.all(keys.filter((k) => !keep.has(k)).map((k) => caches.delete(k)))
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
      caches.open("minhaj-quran-audio-v1").then((dl) =>
        dl.match(req, { ignoreSearch: true }).then((hit) => {
          if (hit) return hit;
          return caches.open(AUDIO_CACHE).then((c) =>
            c.match(req).then((h2) =>
              h2 || fetch(req).then((r) => {
                if (r && r.ok && r.type !== "opaque") {
                  c.put(req, r.clone()).then(() => c.keys().then((keys) => {
                    if (keys.length > 180) {
                      const excess = keys.slice(0, keys.length - 180);
                      return Promise.all(excess.map((k) => c.delete(k)));
                    }
                  })).catch(() => {});
                }
                return r;
              })
            )
          );
        })
      )
    );
    return;
  }
  if (false) {
    event.respondWith(
      caches.open(AUDIO_CACHE).then((c) =>
        c.match(req).then((hit) =>
          hit || fetch(req).then((r) => {
            if (r && r.ok && r.type !== "opaque") {
              c.put(req, r.clone()).then(() =>
                c.keys().then((keys) => {
                  if (keys.length > 180) {
                    const excess = keys.slice(0, keys.length - 180);
                    return Promise.all(excess.map((k) => c.delete(k)));
                  }
                })
              ).catch(() => {});
            }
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
    event.respondWith(
      fetch(new Request(req, { cache: "no-cache" }))
        .then((res) => {
          if (res && res.ok) {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((c) => c.put("./index.html", copy)).catch(() => {});
          }
          return res;
        })
        .catch(() =>
          caches.match(req, { ignoreSearch: true }).then((cached) => cached || caches.match("./index.html"))
        )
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
