/* ==========================================================================
   مِنْهاج v3 — المرحلة ٢٤: إعداد التحميل على الشبكة (minhaj_dl_net_v1)
   - Cache Storage باسم minhaj-audio-v1 والمفتاح هو رابط الملف كامل
   - HEAD لقياس Content-Length الحقيقي + navigator.storage.estimate() + persist()
   - رفض التحميل إذا كانت المساحة المتاحة < (الحجم + 200MB)
   - ReadableStream لتقدم حقيقي + AbortController للإلغاء + تأكيد فوق 100MB
   - التشغيل يجرّب الكاش أولاً (caches.match) ثم الشبكة
   - شاشة «التحميلات» لإدارة القراء المحمّلين وحذف قارئ أو حذف الكل
   ========================================================================== */
(function () {
  "use strict";

  const STORAGE_KEY = "minhaj_reciter_v1";
  const DL_NET_SETTING_KEY = "minhaj_dl_net_v1";
  const AUDIO_CACHE_NAME = "minhaj-audio-v1";
  const SAFETY_MARGIN_BYTES = 200 * 1024 * 1024; // 200 MB
  const LARGE_NET_BYTES = 20 * 1024 * 1024; // 20 MB
  const LARGE_CONFIRM_BYTES = 100 * 1024 * 1024; // 100 MB
  const GROUP_TYPES = ["مرتل", "مجود", "معلم", "ورش", "روايات أخرى"];
  const TAB_FAMOUS = "الأشهر";
  const TAB_QIRAAT = "القراءات";
  const TAB_ALL = "الكل";
  const FILTER_TYPES = [TAB_FAMOUS, TAB_QIRAAT, TAB_ALL];
  function cleanRiwayahLabel(raw) {
    return String(raw || "روايات أخرى").replace(/\s+/g, " ").trim() || "روايات أخرى";
  }
  const INITIAL_PER_TYPE = 3;
  const SCROLL_BATCH = 20;
  const AR_DIGITS = "٠١٢٣٤٥٦٧٨٩";

  // Crisp monochrome inline SVGs
  const SVG_CLOSE = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><line x1="6" y1="6" x2="18" y2="18"/><line x1="18" y1="6" x2="6" y2="18"/></svg>';
  const SVG_BACK = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="9 6 15 12 9 18"/></svg>';
  const SVG_SEARCH = '<svg class="rc-search-ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><line x1="20" y1="20" x2="16.65" y2="16.65"/></svg>';
  const SVG_PLAY = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9.5"/><polygon points="10,8.5 16,12 10,15.5" fill="currentColor" stroke="none"/></svg>';
  const SVG_DOWNLOAD = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9.5"/><line x1="12" y1="7.5" x2="12" y2="14.5"/><polyline points="8.8 12 12 15.2 15.2 12"/></svg>';
  const SVG_DOWNLOADED = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="11" cy="12" r="8.5"/><line x1="11" y1="8" x2="11" y2="14"/><polyline points="8.5 12 11 14.5 13.5 12"/><polyline points="16.5 17 18.5 19 22 15"/></svg>';
  const SVG_CHECK = '<svg class="rc-check-ic" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="3,8.5 6.5,12 13,4.5"/></svg>';
  const SVG_MINI_CHECK = '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="3,8.5 6.5,12 13,4.5"/></svg>';
  const SVG_BTN_PLAY = '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><polygon points="8,5 19,12 8,19"/></svg>';
  const SVG_BTN_PAUSE = '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><rect x="6" y="5" width="4" height="14" rx="1"/><rect x="14" y="5" width="4" height="14" rx="1"/></svg>';

  let overlayBuilt = false;
  let playerBuilt = false;
  let sheetBuilt = false;
  let activeType = TAB_FAMOUS;
  let searchQuery = "";
  let currentReciter = null;
  let currentSurah = 1;
  let surahAudio = null;
  let activeObjectUrl = null;
  let seeking = false;
  let inDownloadsView = false;

  // Cached URLs index (in-memory mirror of Cache Storage `minhaj-audio-v1`)
  let cachedUrlSet = new Set();
  let renderGroups = [];

  // Download sheet state
  let dlTargetReciter = null;
  let dlTargetSurah = 1;
  let dlScope = "single"; // "single" | "juz30" | "all"
  let dlEstimatedBytes = 0;
  let dlIsEstimate = false;
  let dlFreeBytes = null;
  let dlConfirmedLarge = false;
  let dlCellularApproved = false;
  let dlIsAlreadyCachedSingle = false;
  let dlPausedForCellular = false;
  let dlResumeIndex = 0;
  let dlAbortCtrl = null;
  let dlProbeAbortCtrl = null;
  let dlProbeSeq = 0;
  let dlInProgress = false;

  function toAr(n) {
    return String(n === null || n === undefined ? "" : n).replace(/[0-9]/g, (d) => AR_DIGITS[Number(d)]);
  }

  function pad3(n) {
    return String(Math.max(1, Math.min(114, Number(n) || 1))).padStart(3, "0");
  }

  function normAr(s) {
    return String(s || "")
      .replace(/[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED\u0640]/g, "")
      .replace(/[أإآٱ]/g, "ا")
      .replace(/ى/g, "ي")
      .replace(/ة/g, "ه")
      .replace(/\s+/g, " ")
      .trim()
      .toLowerCase();
  }

  function escHtml(s) {
    return String(s || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function fmtTime(sec) {
    if (!Number.isFinite(sec) || sec < 0) return "00:00";
    const s = Math.floor(sec);
    const h = Math.floor(s / 3600);
    const m = Math.floor((s % 3600) / 60);
    const r = s % 60;
    if (h > 0) return h + ":" + String(m).padStart(2, "0") + ":" + String(r).padStart(2, "0");
    return String(m).padStart(2, "0") + ":" + String(r).padStart(2, "0");
  }

  function fmtBytes(bytes) {
    if (!Number.isFinite(bytes) || bytes < 0) return "غير معروف";
    if (bytes < 1024) return toAr(bytes) + " بايت";
    if (bytes < 1024 * 1024) return toAr((bytes / 1024).toFixed(1)) + " ك.ب";
    if (bytes < 1024 * 1024 * 1024) return toAr((bytes / (1024 * 1024)).toFixed(1)) + " م.ب";
    return toAr((bytes / (1024 * 1024 * 1024)).toFixed(2)) + " ج.ب";
  }

  function getBridge() {
    return window.__minhajMushafAudioBridge || null;
  }

  function toast(msg) {
    const B = getBridge();
    if (B && typeof B.toast === "function") B.toast(msg);
  }

  function getRecitersList() {
    return Array.isArray(window.MINHAJ_RECITERS) ? window.MINHAJ_RECITERS : [];
  }

  function loadSavedReciter() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw || raw.charAt(0) !== "{") return null;
      const obj = JSON.parse(raw);
      if (obj && typeof obj === "object" && obj.s && obj.n) return obj;
    } catch (_) {}
    return null;
  }

  function saveReciter(rec) {
    currentReciter = { n: rec.n, t: rec.t, r: rec.r, s: rec.s, c: rec.c };
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(currentReciter));
    } catch (_) {}
  }

  function getSurahLabel(sNum) {
    const B = getBridge();
    if (B && typeof B.getSurahName === "function") {
      const nm = B.getSurahName(sNum);
      if (nm) return nm.indexOf("سورة") === 0 ? nm : ("سورة " + nm);
    }
    return "سورة " + toAr(sNum);
  }

  function getCurrentMushafSurah() {
    const B = getBridge();
    return (B && typeof B.getCurrentSurah === "function") ? B.getCurrentSurah() : 1;
  }

  function buildSurahUrl(rec, surahNum) {
    const base = String(rec.s || "").replace(/\/?$/, "/");
    return base + pad3(surahNum) + ".mp3";
  }

  // ==================== CACHE STORAGE INDEXING ====================
  async function refreshCachedIndex() {
    cachedUrlSet = new Set();
    if (typeof caches === "undefined") return cachedUrlSet;
    try {
      const cache = await caches.open(AUDIO_CACHE_NAME);
      const reqs = await cache.keys();
      for (let i = 0; i < reqs.length; i++) {
        cachedUrlSet.add(reqs[i].url);
      }
    } catch (_) {}
    syncDownloadsBadge();
    return cachedUrlSet;
  }

  function countCachedForReciter(rec) {
    if (!rec || !rec.s || !cachedUrlSet.size) return 0;
    const prefix = String(rec.s).replace(/\/?$/, "/");
    let cnt = 0;
    cachedUrlSet.forEach((u) => {
      if (u.indexOf(prefix) === 0) cnt += 1;
    });
    return cnt;
  }

  function isSurahCached(rec, surahNum) {
    if (!rec || !rec.s) return false;
    return cachedUrlSet.has(buildSurahUrl(rec, surahNum));
  }

  function syncDownloadsBadge() {
    const topBtn = document.getElementById("rcDownloadsBtn");
    if (topBtn) topBtn.classList.toggle("has-dl", cachedUrlSet.size > 0);
    const spDl = document.getElementById("spDownloadBtn");
    if (spDl && currentReciter) {
      const cached = isSurahCached(currentReciter, currentSurah);
      spDl.innerHTML = cached ? SVG_DOWNLOADED : SVG_DOWNLOAD;
      spDl.style.color = cached ? "var(--rc-active-name)" : "";
      spDl.setAttribute("aria-label", cached ? "محمّلة على الجهاز" : "تحميل السورة أوفلاين");
    }
  }

  // ==================== NETWORK AWARENESS (STAGE 22) ====================
  function isCellularDownloadAllowed() {
    try {
      const v = localStorage.getItem(DL_NET_SETTING_KEY);
      return v === "1" || v === "true" || v === "on";
    } catch (_) {
      return false;
    }
  }

  function setCellularDownloadAllowed(on) {
    try {
      localStorage.setItem(DL_NET_SETTING_KEY, on ? "1" : "0");
    } catch (_) {}
  }

  function getConnectionObj() {
    if (typeof navigator === "undefined") return null;
    return navigator.connection || navigator.mozConnection || navigator.webkitConnection || null;
  }

  function getNetworkState() {
    const conn = getConnectionObj();
    if (!conn) {
      // Safari / browsers without Network Information API -> treat as cellular
      return {
        supported: false,
        type: "cellular",
        effectiveType: "",
        saveData: false,
        isWifi: false,
        isRestricted: true,
        label: "بيانات موبايل"
      };
    }
    const rawType = String(conn.type || "").toLowerCase();
    const eff = String(conn.effectiveType || "").toLowerCase();
    const saveData = !!conn.saveData;
    const isWifi = (rawType === "wifi" || rawType === "ethernet") && !saveData;
    const isRestricted = !isWifi;

    let label = "بيانات موبايل";
    if (saveData) {
      label = "توفير البيانات مفعّل";
    } else if (rawType === "wifi") {
      label = "واي فاي";
    } else if (rawType === "ethernet") {
      label = "واي فاي (شبكة سلكية)";
    } else if (rawType === "none") {
      label = "غير متصل";
    } else if (eff) {
      label = "بيانات موبايل (" + eff.toUpperCase() + ")";
    }

    return {
      supported: true,
      type: rawType || "unknown",
      effectiveType: eff,
      saveData,
      isWifi,
      isRestricted,
      label
    };
  }

  function isLargeDownload(bytes, scope) {
    if (bytes > LARGE_NET_BYTES) return true;
    if (scope !== "single" && bytes === 0) return true;
    return false;
  }

  function handleConnectionChange() {
    const net = getNetworkState();
    const netVal = document.getElementById("rcDlNetVal");
    if (netVal) netVal.textContent = net.label;

    // If a large download is in progress and network switches to cellular/saveData without explicit consent -> PAUSE!
    if (dlInProgress && isLargeDownload(dlEstimatedBytes, dlScope) && net.isRestricted && !dlCellularApproved && !isCellularDownloadAllowed()) {
      dlPausedForCellular = true;
      if (dlAbortCtrl) {
        try { dlAbortCtrl.abort(); } catch (_) {}
      }
      return;
    }

    // If download sheet is open and idle, refresh network policy display
    const sh = document.getElementById("rcDlSheet");
    if (sh && sh.classList.contains("open") && !dlInProgress && !dlPausedForCellular) {
      applyDownloadPolicyUI();
    }
  }

  (function bindNetworkListener() {
    const conn = getConnectionObj();
    if (conn && typeof conn.addEventListener === "function") {
      try { conn.addEventListener("change", handleConnectionChange); } catch (_) {}
    }
  })();

  // ==================== STORAGE & HEAD HELPERS ====================
  async function fetchHeadSize(url, signal) {
    try {
      const res = await fetch(url, { method: "HEAD", mode: "cors", signal });
      if (!res.ok) return -1;
      const cl = res.headers.get("Content-Length");
      const n = Number(cl);
      return (Number.isFinite(n) && n > 0) ? n : 0;
    } catch (_) {
      return -1;
    }
  }

  async function estimateFreeSpace() {
    try {
      if (navigator.storage && typeof navigator.storage.estimate === "function") {
        const est = await navigator.storage.estimate();
        if (est && Number.isFinite(est.quota) && Number.isFinite(est.usage)) {
          return Math.max(0, est.quota - est.usage);
        }
      }
    } catch (_) {}
    return null;
  }

  async function requestPersistence() {
    try {
      if (navigator.storage && typeof navigator.storage.persist === "function") {
        await navigator.storage.persist();
      }
    } catch (_) {}
  }

  function getSurahListForScope(rec, surahNum, scope) {
    if (scope === "single") return [surahNum];
    if (scope === "juz30") {
      const arr = [];
      for (let s = 78; s <= 114; s++) arr.push(s);
      return arr;
    }
    const maxS = Math.min(114, Math.max(1, Number(rec && rec.c) || 114));
    const arr = [];
    for (let s = 1; s <= maxS; s++) arr.push(s);
    return arr;
  }

  // ==================== DOWNLOAD STREAMING ENGINE ====================
  async function downloadSingleFileToCache(url, cache, signal, onChunk) {
    const res = await fetch(url, { mode: "cors", cache: "default", signal });
    if (!res.ok) throw new Error("HTTP " + res.status);
    const total = Number(res.headers.get("Content-Length")) || 0;
    const contentType = res.headers.get("Content-Type") || "audio/mpeg";

    let blob = null;
    if (res.body && typeof res.body.getReader === "function") {
      const reader = res.body.getReader();
      const chunks = [];
      let received = 0;
      while (true) {
        const step = await reader.read();
        if (step.done) break;
        if (step.value) {
          chunks.push(step.value);
          received += step.value.byteLength;
          if (onChunk) onChunk(received, total);
        }
      }
      blob = new Blob(chunks, { type: contentType });
    } else {
      blob = await res.blob();
      if (onChunk) onChunk(blob.size, total || blob.size);
    }

    const storedRes = new Response(blob, {
      status: 200,
      statusText: "OK",
      headers: {
        "Content-Type": contentType,
        "Content-Length": String(blob.size)
      }
    });
    await cache.put(url, storedRes);
    cachedUrlSet.add(url);
    return blob.size;
  }

  // ==================== ROW BUILDER (19-B + STAGE 20 DOWNLOAD ICON) ====================
  function buildRowHtml(idx, r, isSelected, isLast) {
    const showRiwayah = r.r && r.r.trim() !== "حفص عن عاصم";
    const countTxt = toAr(r.c || 0) + " سورة";
    const dlCount = countCachedForReciter(r);
    const curS = getCurrentMushafSurah();
    const hasCurDl = isSurahCached(r, curS);
    const isRowDownloaded = hasCurDl || dlCount > 0;

    const dlText = dlCount > 0
      ? ('<span class="rc-dl-badge">' + SVG_MINI_CHECK + '<span>محمّلة' + (dlCount > 1 ? (" (" + toAr(dlCount) + ")") : "") + '</span></span>')
      : "";
    const subTxt = showRiwayah ? (r.r.trim() + " · " + countTxt) : countTxt;

    return (
      '<div class="rc-row' + (isSelected ? " active" : "") + (isLast ? " is-last" : "") + '" data-rc-idx="' + idx + '" role="listitem">' +
        '<button type="button" class="rc-row-hit" data-rc-play="' + idx + '">' +
          (isSelected ? SVG_CHECK : "") +
          '<div class="rc-row-main">' +
            '<div class="rc-row-name">' + escHtml(r.n) + dlText + '</div>' +
            '<div class="rc-row-sub">' + escHtml(subTxt) + '</div>' +
          '</div>' +
        '</button>' +
        '<div class="rc-row-actions">' +
          '<button type="button" class="rc-icon-act' + (isRowDownloaded ? " is-downloaded" : "") + '" data-rc-dl="' + idx + '" aria-label="' + (isRowDownloaded ? "محمّلة — إدارة التحميل" : "تحميل التلاوة أوفلاين") + '">' +
            (isRowDownloaded ? SVG_DOWNLOADED : SVG_DOWNLOAD) +
          '</button>' +
          '<button type="button" class="rc-icon-act" data-rc-play="' + idx + '" aria-label="تشغيل التلاوة">' +
            SVG_PLAY +
          '</button>' +
        '</div>' +
      '</div>'
    );
  }

  function appendNextChunk(scrollEl) {
    if (!renderGroups.length || !scrollEl) return false;
    const saved = currentReciter || loadSavedReciter();
    const viewBottom = scrollEl.scrollTop + scrollEl.clientHeight + 240;
    let appendedAny = false;

    for (let g = 0; g < renderGroups.length; g++) {
      const grp = renderGroups[g];
      if (grp.rendered >= grp.items.length || !grp.containerEl) continue;
      const grpBottom = grp.containerEl.offsetTop + grp.containerEl.offsetHeight;
      if (grpBottom <= viewBottom) {
        const start = grp.rendered;
        const end = Math.min(grp.items.length, start + SCROLL_BATCH);
        const prevLast = grp.containerEl.lastElementChild;
        if (prevLast && prevLast.classList.contains("is-last")) {
          prevLast.classList.remove("is-last");
        }
        let html = "";
        for (let k = start; k < end; k++) {
          const item = grp.items[k];
          const isSelected = !!(saved && saved.s === item.r.s);
          const isLast = (k === grp.items.length - 1);
          html += buildRowHtml(item.idx, item.r, isSelected, isLast);
        }
        grp.containerEl.insertAdjacentHTML("beforeend", html);
        grp.rendered = end;
        appendedAny = true;
      }
    }
    return appendedAny;
  }

  // ==================== OVERLAY UI (RECITERS + DOWNLOADS VIEW) ====================
  function ensureOverlay() {
    if (overlayBuilt) return;
    overlayBuilt = true;

    const ov = document.createElement("div");
    ov.id = "recitersOverlay";
    ov.className = "rc-overlay";
    ov.setAttribute("role", "dialog");
    ov.setAttribute("aria-modal", "true");
    ov.setAttribute("aria-label", "القراء");

    const chipsHtml = FILTER_TYPES.map((t, idx) =>
      '<button type="button" class="rc-chip' + (idx === 0 ? " active" : "") + '" data-rc-type="' + escHtml(t) + '" aria-pressed="' + (idx === 0 ? "true" : "false") + '">' + escHtml(t) + '</button>'
    ).join("");

    ov.innerHTML =
      '<div class="rc-top-bar">' +
        '<button type="button" class="rc-close-btn" id="rcCloseBtn" aria-label="إغلاق">' + SVG_CLOSE + '</button>' +
        '<div class="rc-top-center"><h2 class="rc-title" id="rcOverlayTitle">القراء</h2><div class="rc-top-count" id="rcTopCount"></div></div>' +
        '<button type="button" class="rc-top-dl-btn" id="rcDownloadsBtn" aria-label="التحميلات" title="التحميلات">' +
          SVG_DOWNLOAD +
          '<span class="rc-top-dl-dot" aria-hidden="true"></span>' +
        '</button>' +
      '</div>' +
      '<div class="rc-list-scroll" id="reciterScrollWrap">' +
        '<div class="rc-sticky-bar">' +
          '<div class="rc-search-wrap">' +
            SVG_SEARCH +
            '<input type="search" class="rc-search" id="reciterSearchInput" placeholder="ابحث باسم القارئ" autocomplete="off" aria-label="ابحث باسم القارئ" />' +
          '</div>' +
          '<div class="rc-chips" id="reciterTypeChips" role="tablist" aria-label="نوع التلاوة">' + chipsHtml + '</div>' +
        '</div>' +
        '<div id="reciterRowsList" role="list"></div>' +
      '</div>' +
      '<div class="rc-dl-view" id="rcDownloadsView"></div>';

    document.body.appendChild(ov);

    document.getElementById("rcCloseBtn")?.addEventListener("click", () => {
      if (inDownloadsView) {
        toggleDownloadsView(false);
      } else {
        closeOverlay();
      }
    });

    document.getElementById("rcDownloadsBtn")?.addEventListener("click", () => {
      toggleDownloadsView(!inDownloadsView);
    });

    const searchInp = document.getElementById("reciterSearchInput");
    searchInp.addEventListener("input", () => {
      searchQuery = searchInp.value || "";
      renderList();
    });

    function syncChipUI() {
      document.querySelectorAll("#reciterTypeChips [data-rc-type]").forEach((c) => {
        const on = c.getAttribute("data-rc-type") === activeType;
        c.classList.toggle("active", on);
        c.setAttribute("aria-pressed", on ? "true" : "false");
      });
    }

    document.getElementById("reciterTypeChips")?.addEventListener("click", (e) => {
      const chip = e.target.closest("[data-rc-type]");
      if (!chip) return;
      activeType = chip.getAttribute("data-rc-type") || TAB_FAMOUS;
      syncChipUI();
      const sc = document.getElementById("reciterScrollWrap");
      if (sc) sc.scrollTop = 0;
      renderList();
    });

    const scrollWrap = document.getElementById("reciterScrollWrap");
    scrollWrap.addEventListener("scroll", () => {
      appendNextChunk(scrollWrap);
    }, { passive: true });

    document.getElementById("reciterRowsList")?.addEventListener("click", (e) => {
      const searchAllBtn = e.target.closest("[data-rc-search-all]");
      if (searchAllBtn) {
        activeType = TAB_ALL;
        document.querySelectorAll("#reciterTypeChips [data-rc-type]").forEach((c) => {
          const on = c.getAttribute("data-rc-type") === TAB_ALL;
          c.classList.toggle("active", on);
          c.setAttribute("aria-pressed", on ? "true" : "false");
        });
        const sc = document.getElementById("reciterScrollWrap");
        if (sc) sc.scrollTop = 0;
        renderList();
        return;
      }
      const dlBtn = e.target.closest("[data-rc-dl]");
      if (dlBtn) {
        e.stopPropagation();
        const idx = Number(dlBtn.getAttribute("data-rc-dl"));
        const rec = getRecitersList()[idx];
        if (rec) openDownloadSheet(rec, getCurrentMushafSurah());
        return;
      }
      const playEl = e.target.closest("[data-rc-play]");
      if (playEl) {
        const idx = Number(playEl.getAttribute("data-rc-play"));
        const rec = getRecitersList()[idx];
        if (rec) selectReciterAndPlay(rec);
      }
    });

    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape") {
        const sh = document.getElementById("rcDlSheet");
        if (sh && sh.classList.contains("open")) { closeDownloadSheet(); return; }
        if (inDownloadsView) { toggleDownloadsView(false); return; }
        if (ov.classList.contains("open")) closeOverlay();
      }
    });
  }

  function toggleDownloadsView(show) {
    inDownloadsView = !!show;
    const scrollWrap = document.getElementById("reciterScrollWrap");
    const dlView = document.getElementById("rcDownloadsView");
    const titleEl = document.getElementById("rcOverlayTitle");
    const countEl = document.getElementById("rcTopCount");
    const closeBtn = document.getElementById("rcCloseBtn");
    const topDlBtn = document.getElementById("rcDownloadsBtn");

    if (scrollWrap) scrollWrap.style.display = inDownloadsView ? "none" : "";
    if (dlView) dlView.classList.toggle("open", inDownloadsView);
    if (titleEl) titleEl.textContent = inDownloadsView ? "التحميلات" : "القراء";
    if (countEl) countEl.style.display = inDownloadsView ? "none" : "";
    if (closeBtn) {
      closeBtn.innerHTML = inDownloadsView ? SVG_BACK : SVG_CLOSE;
      closeBtn.setAttribute("aria-label", inDownloadsView ? "رجوع للقراء" : "إغلاق");
    }
    if (topDlBtn) topDlBtn.style.visibility = inDownloadsView ? "hidden" : "visible";

    if (inDownloadsView) renderDownloadsManager();
    else renderList();
  }

  function buildNetSettingHtml() {
    const allowed = isCellularDownloadAllowed();
    return (
      '<section class="rc-dl-net-setting" id="rcDlNetSettingSec">' +
        '<div class="rc-dl-set-head">إعدادات التحميل</div>' +
        '<div class="rc-dl-set-row">' +
          '<div class="rc-dl-set-text">' +
            '<div class="rc-dl-set-title">التحميل على بيانات الموبايل</div>' +
            '<div class="rc-dl-set-desc">لو مقفول، التحميل الكبير بيشتغل على الواي فاي بس</div>' +
          '</div>' +
          '<button type="button" class="rc-switch' + (allowed ? " on" : "") + '" id="rcDlNetSwitch" role="switch" aria-checked="' + (allowed ? "true" : "false") + '" aria-label="التحميل على بيانات الموبايل"></button>' +
        '</div>' +
      '</section>'
    );
  }

  function bindNetSettingEvents(rootEl) {
    if (!rootEl) return;
    const sw = rootEl.querySelector("#rcDlNetSwitch");
    if (!sw) return;
    sw.addEventListener("click", () => {
      const next = !isCellularDownloadAllowed();
      setCellularDownloadAllowed(next);
      sw.classList.toggle("on", next);
      sw.setAttribute("aria-checked", next ? "true" : "false");
      toast(next ? "تم تفعيل التحميل على بيانات الموبايل" : "التحميل الكبير على الواي فاي فقط");
    });
  }

  async function renderDownloadsManager() {
    const dlView = document.getElementById("rcDownloadsView");
    if (!dlView) return;
    dlView.innerHTML = '<div class="rc-empty">جاري فحص التحميلات…</div>';

    if (typeof caches === "undefined") {
      dlView.innerHTML = '<div class="rc-empty">المتصفح لا يدعم التخزين المحلي للصوتيات</div>';
      return;
    }

    try {
      const cache = await caches.open(AUDIO_CACHE_NAME);
      const reqs = await cache.keys();
      const allReciters = getRecitersList();

      const byPrefix = new Map();
      let grandBytes = 0;
      let grandSurahs = 0;

      for (let i = 0; i < reqs.length; i++) {
        const u = reqs[i].url;
        let sz = 0;
        try {
          const res = await cache.match(reqs[i]);
          if (res) {
            const cl = Number(res.headers.get("Content-Length"));
            if (Number.isFinite(cl) && cl > 0) {
              sz = cl;
            } else {
              const b = await res.clone().blob();
              sz = b.size;
            }
          }
        } catch (_) {}

        const matchedRec = allReciters.find((r) => r && r.s && u.indexOf(String(r.s).replace(/\/?$/, "/")) === 0);
        const prefix = matchedRec ? String(matchedRec.s).replace(/\/?$/, "/") : u.replace(/[^/]+$/, "");
        const recName = matchedRec ? matchedRec.n : "قارئ محفوظ";
        const recType = matchedRec ? (matchedRec.t + (matchedRec.r && matchedRec.r !== "حفص عن عاصم" ? (" · " + matchedRec.r) : "")) : "";

        if (!byPrefix.has(prefix)) {
          byPrefix.set(prefix, { prefix, name: recName, sub: recType, urls: [], bytes: 0 });
        }
        const entry = byPrefix.get(prefix);
        entry.urls.push(u);
        entry.bytes += sz;
        grandBytes += sz;
        grandSurahs += 1;
      }

      if (!byPrefix.size) {
        dlView.innerHTML = '<div class="rc-empty">لا توجد تلاوات محمّلة بعد</div>' + buildNetSettingHtml();
        bindNetSettingEvents(dlView);
        return;
      }

      const rowsHtml = Array.from(byPrefix.values()).map((g) =>
        '<div class="rc-dl-row">' +
          '<div class="rc-row-main">' +
            '<div class="rc-row-name">' + escHtml(g.name) + '</div>' +
            '<div class="rc-row-sub">' + toAr(g.urls.length) + ' سورة · ' + fmtBytes(g.bytes) + (g.sub ? (" · " + escHtml(g.sub)) : "") + '</div>' +
          '</div>' +
          '<button type="button" class="rc-btn-danger" data-dl-del-prefix="' + escHtml(g.prefix) + '">حذف</button>' +
        '</div>'
      ).join("");

      dlView.innerHTML =
        '<div class="rc-dl-summary">' +
          '<div class="rc-dl-sum-info">' +
            '<div class="rc-dl-sum-title">إجمالي التحميلات</div>' +
            '<div class="rc-dl-sum-sub">' + toAr(byPrefix.size) + ' قارئ · ' + toAr(grandSurahs) + ' سورة · ' + fmtBytes(grandBytes) + '</div>' +
          '</div>' +
          '<button type="button" class="rc-btn-danger" id="rcDelAllBtn">حذف الكل</button>' +
        '</div>' +
        '<div>' + rowsHtml + '</div>' +
        buildNetSettingHtml();
      bindNetSettingEvents(dlView);

      dlView.querySelectorAll("[data-dl-del-prefix]").forEach((btn) => {
        btn.addEventListener("click", async () => {
          const pfx = btn.getAttribute("data-dl-del-prefix");
          if (!pfx) return;
          const c = await caches.open(AUDIO_CACHE_NAME);
          const keys = await c.keys();
          for (let i = 0; i < keys.length; i++) {
            if (keys[i].url.indexOf(pfx) === 0) {
              await c.delete(keys[i]);
            }
          }
          await refreshCachedIndex();
          toast("تم حذف تلاوات القارئ");
          renderDownloadsManager();
        });
      });

      const delAllBtn = document.getElementById("rcDelAllBtn");
      if (delAllBtn) {
        delAllBtn.addEventListener("click", async () => {
          await caches.delete(AUDIO_CACHE_NAME);
          await refreshCachedIndex();
          toast("تم حذف جميع التحميلات");
          renderDownloadsManager();
        });
      }
    } catch (_) {
      dlView.innerHTML = '<div class="rc-empty">تعذّرت قراءة التحميلات</div>';
    }
  }

  function renderList() {
    const listEl = document.getElementById("reciterRowsList");
    const scrollWrap = document.getElementById("reciterScrollWrap");
    const countEl = document.getElementById("rcTopCount");
    if (!listEl) return;

    const all = getRecitersList();
    const saved = currentReciter || loadSavedReciter();
    const qNorm = normAr(searchQuery);

    if (activeType === TAB_FAMOUS) {
      const famousItems = [];
      for (let i = 0; i < all.length; i++) {
        const r = all[i];
        if (!r || !r.n || !r.s || Number(r.f) !== 1) continue;
        if (qNorm && normAr(r.n).indexOf(qNorm) === -1 && normAr(r.r).indexOf(qNorm) === -1) continue;
        famousItems.push({ idx: i, r });
      }
      if (countEl) countEl.textContent = toAr(famousItems.length) + " قارئ";

      if (!famousItems.length) {
        renderGroups = [];
        if (qNorm) {
          listEl.innerHTML = '<button type="button" class="rc-empty-btn" data-rc-search-all="1">مفيش في الأشهر — دوّر في الكل</button>';
        } else {
          listEl.innerHTML = '<div class="rc-empty">لا يوجد قارئ مطابق للبحث</div>';
        }
        return;
      }

      listEl.innerHTML = "";
      renderGroups = [];
      const sec = document.createElement("section");
      sec.className = "rc-group";
      const rowsBox = document.createElement("div");
      rowsBox.className = "rc-group-rows";
      const initCount = Math.min(famousItems.length, INITIAL_PER_TYPE);
      let html = "";
      for (let k = 0; k < initCount; k++) {
        const item = famousItems[k];
        const isSelected = !!(saved && saved.s === item.r.s);
        const isLast = (k === famousItems.length - 1);
        html += buildRowHtml(item.idx, item.r, isSelected, isLast);
      }
      rowsBox.innerHTML = html;
      sec.appendChild(rowsBox);
      listEl.appendChild(sec);
      renderGroups.push({ type: TAB_FAMOUS, items: famousItems, rendered: initCount, containerEl: rowsBox });

      if (scrollWrap) {
        requestAnimationFrame(() => {
          if (scrollWrap.scrollHeight <= scrollWrap.clientHeight + 40) {
            appendNextChunk(scrollWrap);
          }
        });
      }
      return;
    }

    if (activeType === TAB_QIRAAT) {
      const byRiwayah = new Map();
      let totalMatched = 0;
      for (let i = 0; i < all.length; i++) {
        const r = all[i];
        if (!r || !r.n || !r.s) continue;
        if (qNorm && normAr(r.n).indexOf(qNorm) === -1 && normAr(r.r).indexOf(qNorm) === -1) continue;
        const rKey = cleanRiwayahLabel(r.r);
        if (!byRiwayah.has(rKey)) byRiwayah.set(rKey, []);
        byRiwayah.get(rKey).push({ idx: i, r });
        totalMatched += 1;
      }

      if (countEl) countEl.textContent = toAr(totalMatched) + " قارئ";

      const sortedRiwayat = Array.from(byRiwayah.entries()).sort((a, b) => {
        const aHafs = a[0].indexOf("حفص") === 0 ? 1 : 0;
        const bHafs = b[0].indexOf("حفص") === 0 ? 1 : 0;
        if (aHafs !== bHafs) return bHafs - aHafs;
        if (b[1].length !== a[1].length) return b[1].length - a[1].length;
        return a[0].localeCompare(b[0], "ar");
      });

      if (!sortedRiwayat.length) {
        renderGroups = [];
        listEl.innerHTML = '<div class="rc-empty">لا يوجد قارئ مطابق للبحث</div>';
        return;
      }

      listEl.innerHTML = "";
      renderGroups = [];
      const frag = document.createDocumentFragment();

      sortedRiwayat.forEach(([riwayahTitle, items]) => {
        const sec = document.createElement("section");
        sec.className = "rc-group";

        const hd = document.createElement("div");
        hd.className = "rc-group-head";
        hd.textContent = riwayahTitle + " (" + toAr(items.length) + ")";
        sec.appendChild(hd);

        const rowsBox = document.createElement("div");
        rowsBox.className = "rc-group-rows";
        const initCount = Math.min(items.length, qNorm ? items.length : INITIAL_PER_TYPE);
        let html = "";
        for (let k = 0; k < initCount; k++) {
          const item = items[k];
          const isSelected = !!(saved && saved.s === item.r.s);
          const isLast = (k === items.length - 1);
          html += buildRowHtml(item.idx, item.r, isSelected, isLast);
        }
        rowsBox.innerHTML = html;
        sec.appendChild(rowsBox);
        frag.appendChild(sec);

        renderGroups.push({ type: riwayahTitle, items, rendered: initCount, containerEl: rowsBox });
      });

      listEl.appendChild(frag);
      if (scrollWrap) {
        requestAnimationFrame(() => {
          if (scrollWrap.scrollHeight <= scrollWrap.clientHeight + 40) {
            appendNextChunk(scrollWrap);
          }
        });
      }
      return;
    }

    // TAB_ALL: 315 reciters with staged chunked loading
    const allItems = [];
    for (let i = 0; i < all.length; i++) {
      const r = all[i];
      if (!r || !r.n || !r.s) continue;
      if (qNorm && normAr(r.n).indexOf(qNorm) === -1 && normAr(r.r).indexOf(qNorm) === -1) continue;
      allItems.push({ idx: i, r });
    }

    if (countEl) countEl.textContent = toAr(allItems.length) + " قارئ";

    if (!allItems.length) {
      renderGroups = [];
      listEl.innerHTML = '<div class="rc-empty">لا يوجد قارئ مطابق للبحث</div>';
      return;
    }

    listEl.innerHTML = "";
    renderGroups = [];
    const sec = document.createElement("section");
    sec.className = "rc-group";
    const rowsBox = document.createElement("div");
    rowsBox.className = "rc-group-rows";
    const initCount = Math.min(allItems.length, SCROLL_BATCH);
    let html = "";
    for (let k = 0; k < initCount; k++) {
      const item = allItems[k];
      const isSelected = !!(saved && saved.s === item.r.s);
      const isLast = (k === allItems.length - 1);
      html += buildRowHtml(item.idx, item.r, isSelected, isLast);
    }
    rowsBox.innerHTML = html;
    sec.appendChild(rowsBox);
    listEl.appendChild(sec);
    renderGroups.push({ type: TAB_ALL, items: allItems, rendered: initCount, containerEl: rowsBox });

    if (scrollWrap) {
      requestAnimationFrame(() => {
        if (scrollWrap.scrollHeight <= scrollWrap.clientHeight + 40) {
          appendNextChunk(scrollWrap);
        }
      });
    }
  }

  async function openOverlay() {
    ensureOverlay();
    if (!currentReciter) currentReciter = loadSavedReciter();
    activeType = TAB_FAMOUS;
    searchQuery = "";
    const inp = document.getElementById("reciterSearchInput");
    if (inp) inp.value = "";
    document.querySelectorAll("#reciterTypeChips [data-rc-type]").forEach((c) => {
      const on = c.getAttribute("data-rc-type") === TAB_FAMOUS;
      c.classList.toggle("active", on);
      c.setAttribute("aria-pressed", on ? "true" : "false");
    });
    const chipsBar = document.getElementById("reciterTypeChips");
    if (chipsBar) chipsBar.scrollLeft = 0;
    const sc = document.getElementById("reciterScrollWrap");
    if (sc) sc.scrollTop = 0;
    inDownloadsView = false;
    toggleDownloadsView(false);
    document.getElementById("recitersOverlay").classList.add("open");
    await refreshCachedIndex();
    if (!inDownloadsView) renderList();
  }

  function closeOverlay() {
    const ov = document.getElementById("recitersOverlay");
    if (ov) ov.classList.remove("open");
    inDownloadsView = false;
  }

  // ==================== DOWNLOAD BOTTOM SHEET («تحميل التلاوة») ====================
  function ensureDownloadSheet() {
    if (sheetBuilt) return;
    sheetBuilt = true;

    const bg = document.createElement("div");
    bg.id = "rcDlSheetBg";
    bg.className = "rc-sheet-bg";

    const sh = document.createElement("section");
    sh.id = "rcDlSheet";
    sh.className = "rc-sheet";
    sh.setAttribute("role", "dialog");
    sh.setAttribute("aria-modal", "true");
    sh.setAttribute("aria-label", "تحميل التلاوة");

    sh.innerHTML =
      '<div class="rc-sheet-head">' +
        '<div class="rc-sheet-title">تحميل التلاوة</div>' +
        '<button type="button" class="rc-sheet-close" id="rcDlCloseBtn" aria-label="إغلاق">' + SVG_CLOSE + '</button>' +
      '</div>' +
      '<div class="rc-sheet-target">' +
        '<div class="rc-sheet-reciter" id="rcDlReciterName">—</div>' +
        '<div class="rc-sheet-surah" id="rcDlSurahName">—</div>' +
      '</div>' +
      '<div class="rc-scope-row" id="rcDlScopeRow">' +
        '<button type="button" class="rc-scope-btn active" data-dl-scope="single">السورة الحالية</button>' +
        '<button type="button" class="rc-scope-btn" data-dl-scope="juz30">جزء عمّ (٣٧ سورة)</button>' +
        '<button type="button" class="rc-scope-btn" data-dl-scope="all" id="rcDlScopeAllBtn">القرآن كاملاً</button>' +
      '</div>' +
      '<div class="rc-meta-list">' +
        '<div class="rc-meta-row"><span class="rc-meta-k">الشبكة الحالية</span><span class="rc-meta-v" id="rcDlNetVal">—</span></div>' +
        '<div class="rc-meta-sub-row"><span id="rcDlNetPrefText">التحميل على البيانات: مقفول</span><button type="button" class="rc-inline-link" id="rcDlChangeNetBtn">تغيير</button></div>' +
        '<div class="rc-meta-row"><span class="rc-meta-k" id="rcDlSizeLabel">الحجم الحقيقي</span><span class="rc-meta-v" id="rcDlSizeVal">جاري القياس…</span></div>' +
        '<div class="rc-meta-row"><span class="rc-meta-k">المساحة المتاحة</span><span class="rc-meta-v" id="rcDlFreeVal">جاري الفحص…</span></div>' +
      '</div>' +
      '<div class="rc-sheet-warn" id="rcDlWarnMsg"></div>' +
      '<div class="rc-dl-prog-wrap" id="rcDlProgWrap">' +
        '<div class="rc-dl-prog-head"><span id="rcDlProgText">جاري التحميل…</span><span id="rcDlProgPct">٠٪</span></div>' +
        '<div class="rc-dl-prog-track"><div class="rc-dl-prog-fill" id="rcDlProgFill"></div></div>' +
      '</div>' +
      '<div class="rc-sheet-actions">' +
        '<button type="button" class="rc-btn-primary" id="rcDlStartBtn">تحميل</button>' +
        '<button type="button" class="rc-btn-secondary" id="rcDlCancelBtn" style="display:none;">إلغاء</button>' +
      '</div>';

    document.body.appendChild(bg);
    document.body.appendChild(sh);

    bg.addEventListener("click", () => { if (!dlInProgress) closeDownloadSheet(); });
    document.getElementById("rcDlCloseBtn")?.addEventListener("click", () => {
      if (dlInProgress) cancelActiveDownload();
      closeDownloadSheet();
    });

    document.getElementById("rcDlScopeRow")?.addEventListener("click", (e) => {
      if (dlInProgress) return;
      const btn = e.target.closest("[data-dl-scope]");
      if (!btn) return;
      dlScope = btn.getAttribute("data-dl-scope") || "single";
      dlConfirmedLarge = false;
      dlCellularApproved = false;
      dlPausedForCellular = false;
      dlResumeIndex = 0;
      document.querySelectorAll("#rcDlScopeRow [data-dl-scope]").forEach((b) => {
        b.classList.toggle("active", b === btn);
      });
      probeDownloadMeta();
    });

    document.getElementById("rcDlStartBtn")?.addEventListener("click", handleDownloadAction);
    document.getElementById("rcDlCancelBtn")?.addEventListener("click", () => {
      if (dlInProgress) { cancelActiveDownload(); }
      else { closeDownloadSheet(); }
    });
    document.getElementById("rcDlChangeNetBtn")?.addEventListener("click", () => {
      if (dlInProgress) return;
      closeDownloadSheet();
      ensureOverlay();
      const ov = document.getElementById("recitersOverlay");
      if (ov && !ov.classList.contains("open")) ov.classList.add("open");
      toggleDownloadsView(true);
      setTimeout(() => {
        const sec = document.getElementById("rcDlNetSettingSec");
        if (sec && typeof sec.scrollIntoView === "function") sec.scrollIntoView({ behavior: "smooth", block: "end" });
      }, 120);
    });
  }

  function closeDownloadSheet() {
    dlProbeSeq += 1;
    if (dlProbeAbortCtrl) {
      try { dlProbeAbortCtrl.abort(); } catch (_) {}
      dlProbeAbortCtrl = null;
    }
    const bg = document.getElementById("rcDlSheetBg");
    const sh = document.getElementById("rcDlSheet");
    if (bg) bg.classList.remove("open");
    if (sh) sh.classList.remove("open");
  }

  function cancelActiveDownload() {
    dlPausedForCellular = false;
    dlResumeIndex = 0;
    dlCellularApproved = false;
    if (dlAbortCtrl) {
      try { dlAbortCtrl.abort(); } catch (_) {}
      dlAbortCtrl = null;
    }
    dlInProgress = false;
    const cancelBtn = document.getElementById("rcDlCancelBtn");
    const startBtn = document.getElementById("rcDlStartBtn");
    const progWrap = document.getElementById("rcDlProgWrap");
    if (cancelBtn) cancelBtn.style.display = "none";
    if (startBtn) { startBtn.disabled = false; startBtn.textContent = "تحميل"; }
    if (progWrap) progWrap.classList.remove("show");
    toast("تم إلغاء التحميل");
  }

  async function openDownloadSheet(rec, surahNum) {
    ensureDownloadSheet();
    dlTargetReciter = rec;
    dlTargetSurah = Math.max(1, Math.min(114, Number(surahNum) || 1));
    dlScope = "single";
    dlConfirmedLarge = false;
    dlCellularApproved = false;
    dlIsAlreadyCachedSingle = false;
    dlPausedForCellular = false;
    dlResumeIndex = 0;
    dlInProgress = false;

    document.querySelectorAll("#rcDlScopeRow [data-dl-scope]").forEach((b) => {
      b.classList.toggle("active", b.getAttribute("data-dl-scope") === "single");
    });

    const allBtn = document.getElementById("rcDlScopeAllBtn");
    if (allBtn) allBtn.textContent = "كل سور القارئ (" + toAr(rec.c || 114) + ")";

    const rName = document.getElementById("rcDlReciterName");
    const sName = document.getElementById("rcDlSurahName");
    const sizeVal = document.getElementById("rcDlSizeVal");
    const freeVal = document.getElementById("rcDlFreeVal");
    const warnEl = document.getElementById("rcDlWarnMsg");
    const startBtn = document.getElementById("rcDlStartBtn");
    const progWrap = document.getElementById("rcDlProgWrap");
    const cancelBtn = document.getElementById("rcDlCancelBtn");
    if (rName) rName.textContent = rec.n + " · " + (rec.t || "مرتل");
    const netVal = document.getElementById("rcDlNetVal");
    if (netVal) netVal.textContent = getNetworkState().label;
    syncNetPrefLine();
    if (sName) sName.textContent = getSurahLabel(dlTargetSurah);
    if (sizeVal) sizeVal.textContent = "جاري القياس…";
    if (freeVal) freeVal.textContent = "جاري الفحص…";
    if (warnEl) { warnEl.textContent = ""; warnEl.className = "rc-sheet-warn"; }
    if (startBtn) { startBtn.disabled = true; startBtn.textContent = "تحميل"; }
    if (progWrap) progWrap.classList.remove("show");
    if (cancelBtn) cancelBtn.style.display = "none";

    document.getElementById("rcDlSheetBg").classList.add("open");
    document.getElementById("rcDlSheet").classList.add("open");

    await probeDownloadMeta();
  }

  function syncNetPrefLine() {
    const prefEl = document.getElementById("rcDlNetPrefText");
    if (prefEl) {
      prefEl.textContent = isCellularDownloadAllowed()
        ? "التحميل على البيانات: مفتوح"
        : "التحميل على البيانات: مقفول";
    }
  }

  function applyDownloadPolicyUI() {
    const netVal = document.getElementById("rcDlNetVal");
    const warnEl = document.getElementById("rcDlWarnMsg");
    const startBtn = document.getElementById("rcDlStartBtn");
    const cancelBtn = document.getElementById("rcDlCancelBtn");
    const net = getNetworkState();
    const cellAllowed = isCellularDownloadAllowed();

    if (netVal) netVal.textContent = net.label;
    syncNetPrefLine();
    if (cancelBtn && !dlInProgress) cancelBtn.style.display = "none";

    // 1. Already cached single surah -> instant pin with ZERO network usage
    if (dlScope === "single" && dlIsAlreadyCachedSingle) {
      if (warnEl) {
        warnEl.textContent = "موجودة عندك بالفعل — مش هتستهلك بيانات";
        warnEl.className = "rc-sheet-warn show";
      }
      if (startBtn) {
        startBtn.disabled = false;
        startBtn.textContent = "تثبيت";
      }
      return;
    }

    // 2. Space check: refuse if free < size + 200 MB
    if (dlFreeBytes !== null && dlEstimatedBytes > 0 && dlFreeBytes < (dlEstimatedBytes + SAFETY_MARGIN_BYTES)) {
      if (warnEl) {
        warnEl.textContent =
          "المساحة المتاحة غير كافية: يلزم " + fmtBytes(dlEstimatedBytes) +
          " بالإضافة إلى ٢٠٠ م.ب هامش أمان، والمتاح حالياً " + fmtBytes(dlFreeBytes) + " فقط.";
        warnEl.className = "rc-sheet-warn is-error show";
      }
      if (startBtn) {
        startBtn.disabled = true;
        startBtn.textContent = "المساحة غير كافية";
      }
      return;
    }

    // 3. Large download (> 20 MB) on cellular or saveData
    const largeNet = isLargeDownload(dlEstimatedBytes, dlScope);
    if (largeNet && net.isRestricted && !dlCellularApproved) {
      const szTxt = dlEstimatedBytes > 0 ? fmtBytes(dlEstimatedBytes) : "كبير";
      if (cellAllowed) {
        // Setting ON -> no block, but ALWAYS show size warning with «متابعة» and «إلغاء»
        if (warnEl) {
          warnEl.textContent = "هتستهلك " + szTxt + " من بياناتك — متابعة؟";
          warnEl.className = "rc-sheet-warn show";
        }
        if (startBtn) {
          startBtn.disabled = false;
          startBtn.textContent = "متابعة";
        }
        if (cancelBtn) cancelBtn.style.display = "";
      } else {
        // Setting OFF -> blocked + one-time consent button (does NOT change minhaj_dl_net_v1)
        if (warnEl) {
          warnEl.textContent = "الحجم " + szTxt + " — التحميل الكبير على الواي فاي فقط";
          warnEl.className = "rc-sheet-warn show";
        }
        if (startBtn) {
          startBtn.disabled = false;
          startBtn.textContent = "متابعة على بياناتي";
        }
      }
      return;
    }

    // 4. Multi-surah > 100 MB confirmation on Wi-Fi
    if (dlScope !== "single" && dlEstimatedBytes > LARGE_CONFIRM_BYTES && !dlConfirmedLarge) {
      if (warnEl) {
        warnEl.textContent = "الحجم التقديري يتجاوز ١٠٠ م.ب (" + fmtBytes(dlEstimatedBytes) + "). اضغط «تأكيد التحميل» للمتابعة.";
        warnEl.className = "rc-sheet-warn show";
      }
      if (startBtn) {
        startBtn.disabled = false;
        startBtn.textContent = "تأكيد التحميل";
      }
      return;
    }

    if (warnEl) { warnEl.textContent = ""; warnEl.className = "rc-sheet-warn"; }
    if (startBtn) {
      startBtn.disabled = false;
      startBtn.textContent = "تحميل";
    }
  }

  async function probeDownloadMeta() {
    if (!dlTargetReciter) return;
    if (dlProbeAbortCtrl) {
      try { dlProbeAbortCtrl.abort(); } catch (_) {}
    }
    const mySeq = ++dlProbeSeq;
    const myAbort = new AbortController();
    dlProbeAbortCtrl = myAbort;
    dlEstimatedBytes = 0;
    dlIsAlreadyCachedSingle = false;

    const netVal = document.getElementById("rcDlNetVal");
    const sizeLbl = document.getElementById("rcDlSizeLabel");
    const sizeVal = document.getElementById("rcDlSizeVal");
    const freeVal = document.getElementById("rcDlFreeVal");
    const warnEl = document.getElementById("rcDlWarnMsg");
    const startBtn = document.getElementById("rcDlStartBtn");
    const sName = document.getElementById("rcDlSurahName");

    if (netVal) netVal.textContent = getNetworkState().label;

    const surahs = getSurahListForScope(dlTargetReciter, dlTargetSurah, dlScope);
    if (sName) {
      if (dlScope === "single") sName.textContent = getSurahLabel(dlTargetSurah);
      else if (dlScope === "juz30") sName.textContent = "جزء عمّ (" + toAr(surahs.length) + " سورة)";
      else sName.textContent = "المصحف كاملاً (" + toAr(surahs.length) + " سورة)";
    }

    if (sizeLbl) sizeLbl.textContent = dlScope === "single" ? "الحجم الحقيقي" : "الحجم التقديري";
    if (sizeVal) sizeVal.textContent = "جاري القياس…";
    if (freeVal) freeVal.textContent = "جاري الفحص…";
    if (warnEl) { warnEl.textContent = ""; warnEl.className = "rc-sheet-warn"; }
    if (startBtn) { startBtn.disabled = true; startBtn.textContent = "تحميل"; }

    // 1. Estimate available storage (keep size strictly «جاري القياس…» until cache/HEAD returns)
    dlFreeBytes = await estimateFreeSpace();
    if (mySeq !== dlProbeSeq) return;
    if (freeVal) {
      freeVal.textContent = dlFreeBytes !== null ? fmtBytes(dlFreeBytes) : "غير متاح في المتصفح";
    }

    // 2. For single surah: check Cache Storage FIRST (zero network request if already cached!)
    if (dlScope === "single") {
      dlIsEstimate = false;
      const url = buildSurahUrl(dlTargetReciter, dlTargetSurah);
      if (typeof caches !== "undefined") {
        try {
          const c = await caches.open(AUDIO_CACHE_NAME);
          const hit = await c.match(url);
          if (mySeq !== dlProbeSeq) return;
          if (hit && hit.ok) {
            dlIsAlreadyCachedSingle = true;
            cachedUrlSet.add(url);
            let cachedBytes = Number(hit.headers.get("Content-Length")) || 0;
            if (!cachedBytes) {
              try { cachedBytes = (await hit.clone().blob()).size; } catch (_) {}
            }
            dlEstimatedBytes = cachedBytes;
            if (sizeVal) sizeVal.textContent = cachedBytes > 0 ? fmtBytes(cachedBytes) : "محفوظة محلياً";
            applyDownloadPolicyUI();
            return;
          }
        } catch (_) {}
      }

      // Not cached yet -> measure real Content-Length via HEAD
      const sz = await fetchHeadSize(url, myAbort.signal);
      if (mySeq !== dlProbeSeq) return;
      dlEstimatedBytes = sz > 0 ? sz : 0;
      if (sizeVal) {
        sizeVal.textContent = sz > 0 ? fmtBytes(sz) : (sz === -1 ? "غير متوفرة لدى هذا القارئ" : "غير محدد من السيرفر");
      }
      if (sz === -1) {
        if (warnEl) {
          warnEl.textContent = "تعذّر الوصول لملف هذه السورة على السيرفر.";
          warnEl.className = "rc-sheet-warn is-error show";
        }
        if (startBtn) startBtn.disabled = true;
        return;
      }
    } else {
      // Multi-surah: measure sample via HEAD (first + middle + last) — NO guessed number before HEAD returns
      dlIsEstimate = true;
      const sampleIdxs = dlScope === "juz30" ? [78, 95, 114] : [1, 36, Math.min(114, surahs[surahs.length - 1])];
      const sizes = await Promise.all(sampleIdxs.map((s) => fetchHeadSize(buildSurahUrl(dlTargetReciter, s), myAbort.signal)));
      if (mySeq !== dlProbeSeq) return;
      const valid = sizes.filter((x) => x > 0);
      if (valid.length) {
        const avg = valid.reduce((a, b) => a + b, 0) / valid.length;
        dlEstimatedBytes = Math.round(avg * surahs.length);
        if (sizeVal) sizeVal.textContent = "≈ " + fmtBytes(dlEstimatedBytes);
      } else {
        dlEstimatedBytes = 0;
        if (sizeVal) sizeVal.textContent = "غير محدد من السيرفر";
      }
    }

    applyDownloadPolicyUI();
  }

  async function handleDownloadAction() {
    if (!dlTargetReciter || dlInProgress) return;
    if (typeof caches === "undefined") {
      toast("المتصفح لا يدعم التخزين أوفلاين");
      return;
    }

    // Case A: Already cached single surah -> instant «تثبيت» with ZERO network request
    if (dlScope === "single" && dlIsAlreadyCachedSingle) {
      await requestPersistence();
      await refreshCachedIndex();
      if (!inDownloadsView) renderList();
      closeDownloadSheet();
      toast("تم تثبيت " + getSurahLabel(dlTargetSurah) + " أوفلاين");
      return;
    }

    // Case B: Resuming after mid-download switch to cellular, OR explicit consent on cellular/saveData
    const netNow = getNetworkState();
    const largeNet = isLargeDownload(dlEstimatedBytes, dlScope);
    if (dlPausedForCellular) {
      dlCellularApproved = true;
      dlPausedForCellular = false;
    } else if (largeNet && netNow.isRestricted && !dlCellularApproved) {
      // Explicit consent clicked («متابعة على بياناتي») -> grant for this single download run
      dlCellularApproved = true;
      dlConfirmedLarge = true;
    } else if (dlScope !== "single" && dlEstimatedBytes > LARGE_CONFIRM_BYTES && !dlConfirmedLarge) {
      // Wi-Fi > 100 MB explicit confirmation
      dlConfirmedLarge = true;
      const startBtn = document.getElementById("rcDlStartBtn");
      const warnEl = document.getElementById("rcDlWarnMsg");
      if (warnEl) {
        warnEl.textContent = "تأكيد نهائي: سيتم تحميل " + toAr(getSurahListForScope(dlTargetReciter, dlTargetSurah, dlScope).length) + " سورة (≈ " + fmtBytes(dlEstimatedBytes) + "). اضغط مرة أخرى للبدء.";
        warnEl.className = "rc-sheet-warn show";
      }
      if (startBtn) startBtn.textContent = "ابدأ التحميل الآن";
      return;
    }

    // Re-check free space right before downloading
    const freeNow = await estimateFreeSpace();
    if (freeNow !== null && dlEstimatedBytes > 0 && freeNow < (dlEstimatedBytes + SAFETY_MARGIN_BYTES)) {
      const warnEl = document.getElementById("rcDlWarnMsg");
      if (warnEl) {
        warnEl.textContent = "المساحة المتاحة غير كافية (يلزم الحجم + ٢٠٠ م.ب هامش أمان).";
        warnEl.className = "rc-sheet-warn is-error show";
      }
      return;
    }

    // Persist storage before first download
    await requestPersistence();

    const surahs = getSurahListForScope(dlTargetReciter, dlTargetSurah, dlScope);
    const startBtn = document.getElementById("rcDlStartBtn");
    const cancelBtn = document.getElementById("rcDlCancelBtn");
    const warnEl = document.getElementById("rcDlWarnMsg");
    const progWrap = document.getElementById("rcDlProgWrap");
    const progTxt = document.getElementById("rcDlProgText");
    const progPct = document.getElementById("rcDlProgPct");
    const progFill = document.getElementById("rcDlProgFill");

    dlInProgress = true;
    dlAbortCtrl = new AbortController();
    if (warnEl) { warnEl.textContent = ""; warnEl.className = "rc-sheet-warn"; }
    if (startBtn) { startBtn.disabled = true; startBtn.textContent = "جاري التحميل…"; }
    if (cancelBtn) cancelBtn.style.display = "";
    if (progWrap) progWrap.classList.add("show");
    if (dlResumeIndex === 0) {
      if (progFill) progFill.style.width = "0%";
      if (progPct) progPct.textContent = "٠٪";
    }

    let completedCount = dlResumeIndex;
    let failedCount = 0;

    try {
      const cache = await caches.open(AUDIO_CACHE_NAME);
      for (let i = dlResumeIndex; i < surahs.length; i++) {
        // Guard before every surah: if network switched to cellular/saveData mid-download -> pause!
        if (largeNet && getNetworkState().isRestricted && !dlCellularApproved && !isCellularDownloadAllowed()) {
          dlPausedForCellular = true;
          dlResumeIndex = i;
          throw Object.assign(new Error("Paused for cellular"), { name: "CellularSwitchPause" });
        }
        if (!dlAbortCtrl || dlAbortCtrl.signal.aborted) break;
        const sNum = surahs[i];
        const url = buildSurahUrl(dlTargetReciter, sNum);

        if (cachedUrlSet.has(url)) {
          completedCount += 1;
          dlResumeIndex = i + 1;
          const pctAll = Math.round((completedCount / surahs.length) * 100);
          if (progFill) progFill.style.width = pctAll + "%";
          if (progPct) progPct.textContent = toAr(pctAll) + "٪";
          continue;
        }

        if (progTxt) {
          progTxt.textContent = surahs.length === 1
            ? ("جاري تحميل " + getSurahLabel(sNum) + "…")
            : ("سورة " + toAr(i + 1) + " من " + toAr(surahs.length) + " — " + getSurahLabel(sNum));
        }

        try {
          await downloadSingleFileToCache(url, cache, dlAbortCtrl.signal, (received, total) => {
            if (surahs.length === 1) {
              const denom = total || dlEstimatedBytes || 0;
              const pct = denom > 0 ? Math.min(100, Math.round((received / denom) * 100)) : 0;
              if (progFill) progFill.style.width = pct + "%";
              if (progPct) progPct.textContent = toAr(pct) + "٪";
              if (progTxt) progTxt.textContent = fmtBytes(received) + (denom > 0 ? (" / " + fmtBytes(denom)) : "");
            } else {
              const fileFrac = total > 0 ? (received / total) : 0;
              const pct = Math.min(100, Math.round(((i + fileFrac) / surahs.length) * 100));
              if (progFill) progFill.style.width = pct + "%";
              if (progPct) progPct.textContent = toAr(pct) + "٪";
            }
          });
          completedCount += 1;
          dlResumeIndex = i + 1;
        } catch (err) {
          if (dlPausedForCellular) {
            dlResumeIndex = i;
            throw Object.assign(new Error("Paused for cellular"), { name: "CellularSwitchPause" });
          }
          if (err && err.name === "AbortError") throw err;
          failedCount += 1;
        }
      }

      dlInProgress = false;
      dlAbortCtrl = null;
      dlCellularApproved = false;
      dlResumeIndex = 0;
      await refreshCachedIndex();
      if (!inDownloadsView) renderList();
      closeDownloadSheet();

      if (completedCount > 0) {
        toast(surahs.length === 1
          ? ("تم تحميل " + getSurahLabel(surahs[0]) + " أوفلاين")
          : ("تم تحميل " + toAr(completedCount) + " سورة" + (failedCount ? (" (تعذّر " + toAr(failedCount) + ")") : "")));
      } else {
        toast("تعذّر التحميل — تأكد من الاتصال بالإنترنت");
      }
    } catch (err) {
      dlInProgress = false;
      dlAbortCtrl = null;
      if (dlPausedForCellular || (err && err.name === "CellularSwitchPause")) {
        const netLbl = getNetworkState().label;
        const netVal = document.getElementById("rcDlNetVal");
        if (netVal) netVal.textContent = netLbl;
        if (warnEl) {
          warnEl.textContent = "تغيّرت الشبكة إلى بيانات الموبايل أثناء التحميل — تم الإيقاف لحماية باقتك.";
          warnEl.className = "rc-sheet-warn show";
        }
        if (startBtn) {
          startBtn.disabled = false;
          startBtn.textContent = "متابعة على بياناتي";
        }
        if (cancelBtn) cancelBtn.style.display = "";
        return;
      }
      dlCellularApproved = false;
      dlResumeIndex = 0;
      if (!err || err.name !== "AbortError") {
        toast("تعذّر إكمال التحميل");
      }
    }
  }

  // ==================== FULL-SURAH SIMPLE PLAYER (CACHE-FIRST OFFLINE!) ====================
  function ensurePlayer() {
    if (playerBuilt) return;
    playerBuilt = true;

    const bar = document.createElement("div");
    bar.id = "surahPlayerBar";
    bar.className = "sp-bar";
    bar.setAttribute("role", "region");
    bar.setAttribute("aria-label", "مشغل السورة الكاملة");
    bar.innerHTML =
      '<div class="sp-head">' +
        '<div class="sp-info">' +
          '<div class="sp-surah" id="spSurahLabel">سورة الفاتحة</div>' +
          '<div class="sp-reciter" id="spReciterLabel">—</div>' +
        '</div>' +
        '<div class="sp-head-btns">' +
          '<button type="button" class="sp-mini-btn" id="spDownloadBtn" aria-label="تحميل السورة أوفلاين" title="تحميل أوفلاين">' + SVG_DOWNLOAD + '</button>' +
          '<button type="button" class="sp-mini-btn" id="spRecitersBtn">القراء</button>' +
          '<button type="button" class="sp-mini-btn" id="spCloseBtn" aria-label="إغلاق المشغل">' + SVG_CLOSE + '</button>' +
        '</div>' +
      '</div>' +
      '<div class="sp-prog-row">' +
        '<span class="sp-time" id="spCurTime">00:00</span>' +
        '<input type="range" class="sp-seek" id="spSeekRange" min="0" max="1000" value="0" aria-label="تقدم التلاوة" />' +
        '<span class="sp-time" id="spDurTime">00:00</span>' +
      '</div>' +
      '<div class="sp-transport">' +
        '<button type="button" class="sp-ctrl-btn" id="spPrevSurahBtn">السورة السابقة</button>' +
        '<button type="button" class="sp-play-btn" id="spPlayPauseBtn" aria-label="تشغيل أو إيقاف">' + SVG_BTN_PAUSE + '</button>' +
        '<button type="button" class="sp-ctrl-btn" id="spNextSurahBtn">السورة التالية</button>' +
      '</div>';

    document.body.appendChild(bar);

    surahAudio = new Audio();
    surahAudio.preload = "none";
    surahAudio.crossOrigin = "anonymous";
    surahAudio.setAttribute("playsinline", "");

    const seekEl = document.getElementById("spSeekRange");
    const curEl = document.getElementById("spCurTime");
    const durEl = document.getElementById("spDurTime");
    const playBtn = document.getElementById("spPlayPauseBtn");

    function syncPlayBtn() {
      if (!playBtn || !surahAudio) return;
      playBtn.innerHTML = surahAudio.paused ? SVG_BTN_PLAY : SVG_BTN_PAUSE;
    }

    surahAudio.addEventListener("play", syncPlayBtn);
    surahAudio.addEventListener("pause", syncPlayBtn);
    surahAudio.addEventListener("loadedmetadata", () => {
      if (durEl) durEl.textContent = fmtTime(surahAudio.duration);
    });
    surahAudio.addEventListener("timeupdate", () => {
      if (seeking || !surahAudio) return;
      const cur = surahAudio.currentTime || 0;
      const dur = surahAudio.duration || 0;
      if (curEl) curEl.textContent = fmtTime(cur);
      if (dur > 0) {
        if (durEl) durEl.textContent = fmtTime(dur);
        if (seekEl) seekEl.value = String(Math.round((cur / dur) * 1000));
      }
    });
    surahAudio.addEventListener("ended", () => {
      refreshCachedIndex();
      if (currentSurah < 114 && currentReciter) {
        playSurah(currentSurah + 1);
      } else {
        syncPlayBtn();
      }
    });
    surahAudio.addEventListener("error", () => {
      syncPlayBtn();
      toast("تعذّر تشغيل هذه السورة لدى هذا القارئ");
    });

    seekEl.addEventListener("input", () => {
      seeking = true;
      if (surahAudio && Number.isFinite(surahAudio.duration) && surahAudio.duration > 0) {
        const target = (Number(seekEl.value) / 1000) * surahAudio.duration;
        if (curEl) curEl.textContent = fmtTime(target);
      }
    });
    seekEl.addEventListener("change", () => {
      if (surahAudio && Number.isFinite(surahAudio.duration) && surahAudio.duration > 0) {
        surahAudio.currentTime = (Number(seekEl.value) / 1000) * surahAudio.duration;
      }
      seeking = false;
    });

    playBtn.addEventListener("click", () => {
      if (!surahAudio) return;
      if (surahAudio.paused) {
        const B = getBridge();
        if (B && typeof B.stopAyahAudio === "function") B.stopAyahAudio();
        surahAudio.play().catch(() => toast("اضغط مرة أخرى لبدء التلاوة"));
      } else {
        surahAudio.pause();
      }
    });

    document.getElementById("spPrevSurahBtn")?.addEventListener("click", () => {
      if (currentSurah > 1) playSurah(currentSurah - 1);
      else toast("أنت في سورة الفاتحة");
    });
    document.getElementById("spNextSurahBtn")?.addEventListener("click", () => {
      if (currentSurah < 114) playSurah(currentSurah + 1);
      else toast("أنت في سورة الناس");
    });
    document.getElementById("spDownloadBtn")?.addEventListener("click", () => {
      const rec = currentReciter || loadSavedReciter();
      if (rec) openDownloadSheet(rec, currentSurah);
    });
    document.getElementById("spRecitersBtn")?.addEventListener("click", openOverlay);
    document.getElementById("spCloseBtn")?.addEventListener("click", () => stopSurahAudio(true));
  }

  function revokeActiveObjectUrl() {
    if (activeObjectUrl) {
      try { URL.revokeObjectURL(activeObjectUrl); } catch (_) {}
      activeObjectUrl = null;
    }
  }

  async function playSurah(surahNum) {
    const rec = currentReciter || loadSavedReciter();
    if (!rec || !rec.s) {
      openOverlay();
      return;
    }
    currentReciter = rec;
    ensurePlayer();

    const B = getBridge();
    if (B && typeof B.stopAyahAudio === "function") {
      try { B.stopAyahAudio(); } catch (_) {}
    }

    currentSurah = Math.max(1, Math.min(114, Number(surahNum) || 1));
    const url = buildSurahUrl(rec, currentSurah);

    const bar = document.getElementById("surahPlayerBar");
    const sLbl = document.getElementById("spSurahLabel");
    const rLbl = document.getElementById("spReciterLabel");
    const seekEl = document.getElementById("spSeekRange");
    const curEl = document.getElementById("spCurTime");
    const durEl = document.getElementById("spDurTime");

    if (sLbl) sLbl.textContent = getSurahLabel(currentSurah);
    if (rLbl) {
      const riwSuffix = (rec.r && rec.r !== "حفص عن عاصم") ? (" · " + rec.r) : "";
      rLbl.textContent = rec.n + " · " + (rec.t || "مرتل") + riwSuffix;
    }
    if (seekEl) seekEl.value = "0";
    if (curEl) curEl.textContent = "00:00";
    if (durEl) durEl.textContent = "00:00";
    if (bar) bar.classList.add("open");

    // Cache-first playback: try `minhaj-audio-v1` via caches.match before network
    let playSrc = url;
    revokeActiveObjectUrl();
    if (typeof caches !== "undefined") {
      try {
        const cache = await caches.open(AUDIO_CACHE_NAME);
        const cachedRes = await cache.match(url);
        if (cachedRes && cachedRes.ok) {
          const blob = await cachedRes.blob();
          activeObjectUrl = URL.createObjectURL(blob);
          playSrc = activeObjectUrl;
          cachedUrlSet.add(url);
        }
      } catch (_) {}
    }

    syncDownloadsBadge();
    surahAudio.src = playSrc;
    surahAudio.play().catch(() => {});

    if ("mediaSession" in navigator) {
      try {
        navigator.mediaSession.metadata = new MediaMetadata({
          title: getSurahLabel(currentSurah),
          artist: rec.n,
          album: "مِنْهاج — القرآن الكريم"
        });
        navigator.mediaSession.setActionHandler("play", () => { if (surahAudio) surahAudio.play().catch(() => {}); });
        navigator.mediaSession.setActionHandler("pause", () => { if (surahAudio) surahAudio.pause(); });
        navigator.mediaSession.setActionHandler("nexttrack", () => { if (currentSurah < 114) playSurah(currentSurah + 1); });
        navigator.mediaSession.setActionHandler("previoustrack", () => { if (currentSurah > 1) playSurah(currentSurah - 1); });
      } catch (_) {}
    }
  }

  function stopSurahAudio(hideBar) {
    if (surahAudio) {
      try { surahAudio.pause(); } catch (_) {}
    }
    if (hideBar) {
      revokeActiveObjectUrl();
      const bar = document.getElementById("surahPlayerBar");
      if (bar) bar.classList.remove("open");
    }
  }

  function selectReciterAndPlay(rec) {
    saveReciter(rec);
    closeOverlay();
    const sNum = getCurrentMushafSurah();
    toast("القارئ: " + rec.n);
    playSurah(sNum);
  }

  // Sync immediately when SW finishes caching a streamed surah via body.tee()
  if (typeof navigator !== "undefined" && navigator.serviceWorker && typeof navigator.serviceWorker.addEventListener === "function") {
    navigator.serviceWorker.addEventListener("message", (ev) => {
      const data = ev && ev.data;
      if (!data || data.type !== "MINHAJ_AUDIO_CACHED" || !data.url) return;
      cachedUrlSet.add(data.url);
      syncDownloadsBadge();
      const ov = document.getElementById("recitersOverlay");
      if (ov && ov.classList.contains("open")) {
        if (inDownloadsView) renderDownloadsManager();
        else renderList();
      }
      const sh = document.getElementById("rcDlSheet");
      if (sh && sh.classList.contains("open") && !dlInProgress && dlTargetReciter && dlScope === "single") {
        if (buildSurahUrl(dlTargetReciter, dlTargetSurah) === data.url) {
          probeDownloadMeta();
        }
      }
    });
  }

  // Initial background index refresh so cached indicators are ready immediately
  refreshCachedIndex();

  window.__minhajRecitersUI = {
    open: openOverlay,
    close: closeOverlay,
    openDownloads: () => { openOverlay().then(() => toggleDownloadsView(true)).catch(() => {}); },
    openDownloadSheet,
    playSurah,
    stopSurahAudio,
    getSavedReciter: loadSavedReciter,
    buildSurahUrl,
    audioCacheName: AUDIO_CACHE_NAME
  };
})();
