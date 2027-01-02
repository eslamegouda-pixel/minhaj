/* مِنْهاج v3 — Service Worker معزول تماماً عن /v2/
 * لا يلمس ولا يحذف أي كاش يخص /v2/ أو الجذر — يدير فقط الكاش الذي يبدأ بـ minhaj-v3-
 */
const CACHE_NAME = "minhaj-v3-s97.1";
const MUSHAF_QCF4_V3_CACHE = "minhaj-v3-qcf4-cache";
const TAFSIR_V3_CACHE = "minhaj-v3-tafsir-cache";
const AUDIO_V3_CACHE = "minhaj-v3-audio-cache";
const V3_PREFIX = "minhaj-v3-";

const CORE_SHELL = [
  "./",
  "./index.html",
  "./mushaf.html",
  "./install.html",
  "./theme-tokens.css",
  "./bookmarks-v3.css",
  "./bookmarks-v3.js",
  "./tahfeez-tasmee-v3.css",
  "./two-min-path-v3.css",
  "./two-min-path-v3.js",
  "./my-day-v3.css",
  "./my-day-v3.js",
  "./stats-v3.css",
  "./daily-archive-v3.js",
  "./stats-v3.js",
  "./dhikr-share-v3.js",
  "./surah-glance-v3.js",
  "./reciters-v3.js",
  "./quiz/index.json",
  "./fiqh/index.json",
  "./hadith/index.json",
  "./nawawi/arbaeen.json",
  "./asbab/index.json",
  "./manifest.json",
  "./fonts/amiri-quran-arabic.woff2",
  "./ruqya-lessons-content.json",
  "../v2/fonts/kfgqpc-hafs-v30.woff2",
  "./tafsir/index.json",
  "../v2/tafsir/quran-uthmani.json.gz",
  "../v2/tafsir/ar.muyassar.json.gz",
  "../v2/adhan.umd.min.js",
  "../v2/adhan-makkah.mp3",
  "../v2/icon-192.png",
  "../v2/icon-512.png",
  "../v2/cairo-arabic-400-normal.woff2",
  "../v2/cairo-arabic-700-normal.woff2",
  "../v2/amiri-arabic-400-normal.woff2",
  "../v2/amiri-arabic-700-normal.woff2"
];

const KIDS_IMAGES = [
  "./img/kids/ic-bird.jpg",
  "./img/kids/ic-book.jpg",
  "./img/kids/ic-medal.jpg",
  "./img/kids/ic-mosque.jpg",
  "./img/kids/ic-night.jpg",
  "./img/kids/ic-quiz.jpg",
  "./img/kids/ic-tasbih.jpg",
  "./img/kids/badge-1.jpg",
  "./img/kids/badge-2.jpg",
  "./img/kids/badge-3.jpg",
  "./img/kids/badge-4.jpg",
  "./img/kids/badge-5.jpg",
  "./img/kids/badge-6.jpg",
  "./img/kids/whale.jpg",
  "./img/kids/ant.jpg",
  "./img/kids/kaaba.jpg",
  "./img/kids/dhikr.jpg",
  "./img/kids/hearts.jpg",
  "./img/kids/joy.jpg",
  "./img/kids/night.jpg",
  "./img/kids/wudu-bird.jpg",
  "./img/kids/pray-1.jpg",
  "./img/kids/pray-2.jpg",
  "./img/kids/pray-3.jpg",
  "./img/kids/pray-4.jpg",
  "./img/kids/pray-5.jpg",
  "./img/kids/pray-6.jpg",
  "./img/kids/pray-7.jpg",
  "./img/kids/pray-8.jpg",
  "./img/kids/pray-9.jpg",
  "./img/kids/pray-10.jpg",
  "./img/kids/wudu-1.jpg",
  "./img/kids/wudu-2.jpg",
  "./img/kids/wudu-3.jpg",
  "./img/kids/wudu-4.jpg",
  "./img/kids/wudu-5.jpg",
  "./img/kids/wudu-6.jpg",
  "./img/kids/wudu-7.jpg"
];

const OPTIONAL_SHELL = [
  "./tahfeez-tasmee-v3.js",
  "./announcement.json",
  "./prophets/index.json",
  "./occasions/index.json",
  "./nawawi/index.json",
  "./nawawi/arbaeen.json",
  "./frames-s92/green-open.jpg",
  "./frames-s92/green-page.jpg",
  "./frames-s92/green-div.jpg",
  "./frames-s92/navy-open.jpg",
  "./frames-s92/navy-page.jpg",
  "./frames-s92/navy-div.jpg",
  "./frames-s92/cream-open.jpg",
  "./frames-s92/cream-page.jpg",
  "./frames-s92/cream-div.jpg",
  "../v2/icon.svg",
  "../v2/icon-maskable.svg",
  "../v2/icon-180.png",
  "../v2/icon-maskable-192.png",
  "../v2/icon-maskable-512.png",
  "../v2/cairo-latin-400-normal.woff2",
  "../v2/cairo-latin-700-normal.woff2",
  "../v2/cairo-arabic-800-normal.woff2",
  "../v2/cairo-latin-800-normal.woff2",
  "../v2/amiri-latin-400-normal.woff2",
  "../v2/amiri-latin-700-normal.woff2"
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then(async (cache) => {
      const allAssets = CORE_SHELL.concat(OPTIONAL_SHELL).concat(KIDS_IMAGES);
      await Promise.allSettled(
        allAssets.map(async (asset) => {
          try {
            const res = await fetch(new Request(asset, { cache: "reload" }));
            if (res && res.ok) {
              await cache.put(asset, res);
            } else {
              console.warn("[Minhaj SW] Skipped missing asset:", asset, res ? res.status : "no-response");
            }
          } catch (err) {
            console.warn("[Minhaj SW] Skipped failed asset:", asset, err && err.message ? err.message : err);
          }
        })
      );
    })
  );
});

self.addEventListener("message", (event) => {
  if (event.data && event.data.type === "SKIP_WAITING") {
    self.skipWaiting();
  }
});

self.addEventListener("activate", (event) => {
  const keep = new Set([
    CACHE_NAME,
    MUSHAF_QCF4_V3_CACHE,
    TAFSIR_V3_CACHE,
    AUDIO_V3_CACHE,
    "minhaj-v3-quran-audio",
    "minhaj-v3-adhkar-audio",
    "minhaj-v3-ruqyah-audio",
    "minhaj-v3-mushaf-pages",
    "minhaj-audio-v1"
  ]);
  const isProtectedMushafPages = (k) => /^minhaj-v3-mushaf-pages(-s\d+)?$/.test(k);
  event.waitUntil(
    Promise.all([
      caches.keys().then((keys) =>
        Promise.all(
          keys
            .filter((k) => {
              if (keep.has(k) || isProtectedMushafPages(k)) return false;
              if (/^s\d+$/.test(k)) return true;
              return k.startsWith(V3_PREFIX);
            })
            .map((k) => caches.delete(k))
        )
      ),
      caches.open(AUDIO_V3_CACHE).then((c) =>
        c.keys().then((reqs) =>
          Promise.all(
            reqs.map((rq) =>
              c.match(rq).then((res) => (!res || res.type === "opaque" || !res.ok) ? c.delete(rq) : null)
            )
          )
        )
      ).catch(() => {})
    ]).then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = req.url;

  if (url.includes("/mushaf-qcf4/") || url.includes("/frames-s92/") || url.includes("/tafsir/") || url.includes("/prophets/") || url.includes("/occasions/") || url.includes("/gharib/") || url.includes("/asbab/") || url.includes("/hadith/") || url.includes("/nawawi/") || url.includes("/fiqh/") || url.includes("/quiz/") || url.includes("/mushaf/")) {
    const targetCache = (url.includes("/tafsir/") || url.includes("/prophets/") || url.includes("/occasions/") || url.includes("/gharib/") || url.includes("/asbab/") || url.includes("/hadith/") || url.includes("/nawawi/") || url.includes("/fiqh/") || url.includes("/quiz/") || url.includes("/mushaf/")) ? TAFSIR_V3_CACHE : MUSHAF_QCF4_V3_CACHE;
    event.respondWith(
      caches.open(targetCache).then((cache) =>
        cache.match(req).then((hit) => hit || fetch(req).then((res) => {
          if (res && res.ok) cache.put(req, res.clone()).catch(() => {});
          return res;
        }).catch(() => caches.match(req)))
      )
    );
    return;
  }

  if (url.includes("cdn.mp3quran.net/audio/")) {
    event.respondWith((async () => {
      const cache = await caches.open("minhaj-audio-v1");
      const rangeHeader = req.headers.get("range");
      const cached = await cache.match(req.url);

      if (cached && cached.ok) {
        if (!rangeHeader) return cached;
        const buf = await cached.arrayBuffer();
        const total = buf.byteLength;
        const m = /bytes=(\d*)-(\d*)/i.exec(rangeHeader);
        if (!m) return cached;
        let start = m[1] ? parseInt(m[1], 10) : 0;
        let end = m[2] ? parseInt(m[2], 10) : (total - 1);
        if (!m[1] && m[2]) {
          start = Math.max(0, total - parseInt(m[2], 10));
          end = total - 1;
        }
        if (isNaN(start) || isNaN(end) || start > end || start >= total) {
          return new Response(null, {
            status: 416,
            statusText: "Range Not Satisfiable",
            headers: { "Content-Range": "bytes */" + total }
          });
        }
        end = Math.min(end, total - 1);
        const slice = buf.slice(start, end + 1);
        return new Response(slice, {
          status: 206,
          statusText: "Partial Content",
          headers: {
            "Content-Type": cached.headers.get("Content-Type") || "audio/mpeg",
            "Content-Range": "bytes " + start + "-" + end + "/" + total,
            "Accept-Ranges": "bytes",
            "Content-Length": String(slice.byteLength)
          }
        });
      }

      // Not cached yet: full 200 fetch using the request's own signal + body.tee()
      const netRes = await fetch(req.url, {
        mode: "cors",
        credentials: "omit",
        signal: req.signal
      });

      if (!netRes || netRes.status !== 200 || !netRes.body || typeof netRes.body.tee !== "function") {
        return netRes;
      }

      const contentType = netRes.headers.get("Content-Type") || "audio/mpeg";
      const expectedLen = Number(netRes.headers.get("Content-Length")) || 0;
      const [audioStream, cacheStream] = netRes.body.tee();

      event.waitUntil((async () => {
        try {
          const reader = cacheStream.getReader();
          const chunks = [];
          let received = 0;
          while (true) {
            const step = await reader.read();
            if (step.done) break;
            if (step.value) {
              chunks.push(step.value);
              received += step.value.byteLength;
            }
          }
          if (req.signal && req.signal.aborted) return;
          if (expectedLen > 0 && received !== expectedLen) return;
          if (received <= 0) return;

          const fullBlob = new Blob(chunks, { type: contentType });
          const toStore = new Response(fullBlob, {
            status: 200,
            statusText: "OK",
            headers: {
              "Content-Type": contentType,
              "Content-Length": String(fullBlob.size),
              "Accept-Ranges": "bytes"
            }
          });
          await cache.put(req.url, toStore);

          const clientsArr = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
          for (let i = 0; i < clientsArr.length; i++) {
            try {
              clientsArr[i].postMessage({ type: "MINHAJ_AUDIO_CACHED", url: req.url });
            } catch (_) {}
          }
        } catch (_) {
          // Aborted or interrupted mid-stream: intentionally do NOT cache partial file
        }
      })());

      const outHeaders = new Headers();
      outHeaders.set("Content-Type", contentType);
      if (expectedLen > 0) outHeaders.set("Content-Length", String(expectedLen));
      outHeaders.set("Accept-Ranges", "bytes");
      return new Response(audioStream, {
        status: 200,
        statusText: "OK",
        headers: outHeaders
      });
    })());
    return;
  }

  if (url.includes("everyayah.com/data/") || url.includes("cdn.islamic.network/quran/audio/")) {
    event.respondWith(
      caches.open(AUDIO_V3_CACHE).then((c) =>
        c.match(req, { ignoreSearch: true }).then((hit) =>
          hit || fetch(req).then((r) => {
            if (r && r.ok && r.type !== "opaque") c.put(req, r.clone()).catch(() => {});
            return r;
          }).catch(() => caches.match(req))
        )
      )
    );
    return;
  }

  if (url.includes("api.alquran.cloud/v1/page/") && url.includes("/ar.muyassar")) {
    event.respondWith(
      caches.open(TAFSIR_V3_CACHE).then((cache) =>
        cache.match(req).then((cached) =>
          cached || fetch(req).catch(() => caches.match(req)).then((res) => {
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
      event.respondWith(
        caches.open(CACHE_NAME).then((c) => c.match(req, { ignoreSearch: true })).then((hit) =>
          hit || fetch(req).catch(() => caches.open(CACHE_NAME).then((c) => c.match("./index.html", { ignoreSearch: true })))
        )
      );
      return;
    }
    event.respondWith(
      caches.open(CACHE_NAME).then((cache) =>
        cache.match("./index.html", { ignoreSearch: true }).then((shell) => {
          const net = fetch(new Request(req, { cache: "no-cache" }))
            .then((res) => {
              if (res && res.ok) cache.put("./index.html", res.clone()).catch(() => {});
              return res;
            })
            .catch(() => null);
          if (shell) {
            event.waitUntil(net);
            return shell;
          }
          return net.then((res) => res || cache.match(req, { ignoreSearch: true }) ||
            new Response(
              "<!doctype html><html lang=\"ar\" dir=\"rtl\"><meta charset=\"utf-8\"><title>مِنْهاج v3</title><body style=\"background:#07130f;color:#f6e2a1;font-family:system-ui;display:flex;align-items:center;justify-content:center;height:100vh;margin:0;text-align:center;padding:24px\"><div>تعذّر الاتصال — تأكد من الاتصال بالإنترنت وأعد المحاولة.</div></body></html>",
              { headers: { "Content-Type": "text/html; charset=utf-8" } }
            ));
        })
      )
    );
    return;
  }

  event.respondWith(
    caches.open(CACHE_NAME).then((c) => c.match(req, { ignoreSearch: true })).then((cached) =>
      cached || fetch(req).catch(() => caches.match(req))
    )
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
