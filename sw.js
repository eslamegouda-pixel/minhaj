const CACHE_NAME = "islamic-pwa-v54.1.5-s97.1";
const MUSHAF_IMG_CACHE = "minhaj-mushaf-pages-v2";
const TAFSIR_CACHE = "minhaj-tafsir-v1";
const AUDIO_CACHE = "minhaj-quran-audio-v1";
const MUSHAF_REMOTE_PREFIX = "https://raw.githubusercontent.com/QuranHub/quran-pages-images/main/kfgqpc/hafs-wasat/";
const MUSHAF_PINNED_FALLBACK = "https://raw.githubusercontent.com/QuranHub/quran-pages-images/9661ebc/kfgqpc/hafs-wasat/";
const MUSHAF_CDN_PREFIX = "https://cdn.jsdelivr.net/gh/QuranHub/quran-pages-images@9661ebc/kfgqpc/hafs-wasat/";

function getMushafPageFile(url) {
  if (url.startsWith(MUSHAF_CDN_PREFIX) && url.endsWith(".jpg")) return url.slice(MUSHAF_CDN_PREFIX.length);
  if (url.startsWith(MUSHAF_REMOTE_PREFIX) && url.endsWith(".jpg")) return url.slice(MUSHAF_REMOTE_PREFIX.length);
  return null;
}

function fetchMushafWithFallback(pageFile, cacheMode) {
  const opts = cacheMode ? { cache: cacheMode } : undefined;
  return fetch(MUSHAF_CDN_PREFIX + pageFile, opts).then((res) => {
    if (res && res.ok) return res;
    return fetch(MUSHAF_PINNED_FALLBACK + pageFile, opts);
  }).catch(() => fetch(MUSHAF_PINNED_FALLBACK + pageFile, opts));
}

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
  "./amiri-latin-700-normal.woff2"
];

// v54: Atomic Install — all CORE_SHELL assets MUST succeed; if any fails, abort install & preserve previous cache!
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
        // Best-effort for secondary icons/latin fonts
        await Promise.allSettled(
          OPTIONAL_SHELL.map((asset) =>
            fetch(new Request(asset, { cache: "reload" }))
              .then((res) => (res && res.ok ? cache.put(asset, res) : null))
              .catch(() => {})
          )
        );
      } catch (err) {
        // Roll back partial new cache so previous working version stays completely untouched
        await caches.delete(CACHE_NAME).catch(() => {});
        throw err;
      }
    })
  );
  // Wait for user confirmation via «تحديث متاح — إعادة التحميل» banner
});

self.addEventListener("message", (event) => {
  if (event.data && event.data.type === "SKIP_WAITING") {
    self.skipWaiting();
  }
});

self.addEventListener("activate", (event) => {
  const keep = new Set([CACHE_NAME, MUSHAF_IMG_CACHE, TAFSIR_CACHE, AUDIO_CACHE, "minhaj-adhkar-audio-v1", "minhaj-ruqyah-audio-v1"]);
  event.waitUntil(
    Promise.all([
      caches.keys().then((keys) =>
        Promise.all(keys.filter((k) => !keep.has(k) && !/^s\d+$/.test(k) && !k.startsWith("minhaj-v3-")).map((k) => caches.delete(k)))
      ),
      // v48: Purge any legacy opaque (0-byte readable) audio responses from AUDIO_CACHE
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

  if (url.includes("everyayah.com/data/") || url.includes("cdn.islamic.network/quran/audio/")) {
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

  const mushafFile = getMushafPageFile(url);
  if (mushafFile) {
    const canonicalKey = MUSHAF_REMOTE_PREFIX + mushafFile;
    if (req.cache === "reload") {
      event.respondWith(
        fetchMushafWithFallback(mushafFile, "reload").then((res) => {
          if (res && res.ok) {
            const copy = res.clone();
            caches.open(MUSHAF_IMG_CACHE).then((c) => c.put(canonicalKey, copy)).catch(() => {});
          }
          return res;
        }).catch(() => caches.open(MUSHAF_IMG_CACHE).then((c) => c.match(canonicalKey)))
      );
      return;
    }
    event.respondWith(
      caches.open(MUSHAF_IMG_CACHE).then((cache) =>
        cache.match(canonicalKey).then((cached) =>
          cached || fetchMushafWithFallback(mushafFile).then((res) => {
            if (res && res.ok) cache.put(canonicalKey, res.clone()).catch(() => {});
            return res;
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
