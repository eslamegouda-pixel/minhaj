/* ==========================================================================
   مِنْهاج v3 — المرحلة ١١: أرشيف يومي للمسارات (minhaj_daily_archive_v1)
   - مفتاح واحد جديد فقط • حد أقصى ١٢٠ يوماً • إضافة فقط دون المساس بأي مفتاح قديم
   ========================================================================== */
(function () {
  "use strict";

  const ARCHIVE_KEY = "minhaj_daily_archive_v1";
  const MAX_DAYS = 120;
  const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
  const PRAYER_KEYS = ["Fajr", "Dhuhr", "Asr", "Maghrib", "Isha"];

  function localDateKey(d) {
    const dt = d || new Date();
    return dt.getFullYear() + "-" + String(dt.getMonth() + 1).padStart(2, "0") + "-" + String(dt.getDate()).padStart(2, "0");
  }

  function safeInt(v) {
    const n = Number(v);
    return (Number.isFinite(n) && n > 0) ? Math.floor(n) : 0;
  }

  function readStateSafe() {
    const B = window.__minhajBridge;
    if (B && typeof B.getState === "function") {
      try {
        const s = B.getState();
        if (s && typeof s === "object") return s;
      } catch (_) {}
    }
    try {
      const raw = JSON.parse(localStorage.getItem("minhaj_super_v2") || "{}");
      return (raw && typeof raw === "object") ? raw : {};
    } catch (_) {
      return {};
    }
  }

  function readJsonLS(key) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : null;
    } catch (_) {
      return null;
    }
  }

  function readArchive() {
    const raw = readJsonLS(ARCHIVE_KEY);
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
    const out = {};
    Object.keys(raw).forEach((k) => {
      if (!DATE_RE.test(k)) return;
      const v = raw[k];
      if (!v || typeof v !== "object") return;
      out[k] = {
        p: safeInt(v.p),
        q: safeInt(v.q),
        t: safeInt(v.t),
        s: safeInt(v.s),
        w: safeInt(v.w) ? 1 : 0
      };
    });
    return out;
  }

  function pruneArchive(map) {
    const keys = Object.keys(map).filter((k) => DATE_RE.test(k)).sort();
    if (keys.length <= MAX_DAYS) return map;
    const drop = keys.length - MAX_DAYS;
    for (let i = 0; i < drop; i++) {
      delete map[keys[i]];
    }
    return map;
  }

  function writeArchive(map) {
    try {
      pruneArchive(map);
      localStorage.setItem(ARCHIVE_KEY, JSON.stringify(map));
    } catch (_) {}
  }

  function computeDayEntry(dateKey) {
    const st = readStateSafe();
    const todayKey = localDateKey(new Date());

    // p: prayers logged on dateKey
    const pLogs = st.prayerLogs || st.prayerTracker || st.prayerLog || {};
    const dayObj = (pLogs && typeof pLogs === "object" && pLogs[dateKey] && typeof pLogs[dateKey] === "object") ? pLogs[dateKey] : {};
    let p = 0;
    for (let i = 0; i < PRAYER_KEYS.length; i++) {
      const val = dayObj[PRAYER_KEYS[i]];
      if (val && val !== "none") p += 1;
    }

    // q: pages read on dateKey (from minhaj_family_reading_v1 if matching day)
    let q = 0;
    const readingLog = readJsonLS("minhaj_family_reading_v1");
    if (readingLog && readingLog.day === dateKey && Array.isArray(readingLog.pages)) {
      q = readingLog.pages.length;
    }

    // t: tasbih count on dateKey
    let t = safeInt(st.tasbihDailyArchive && st.tasbihDailyArchive[dateKey]);
    const ntLogs = readJsonLS("minhaj_nt_logs_v1");
    if (Array.isArray(ntLogs)) {
      let c = 0;
      for (let i = ntLogs.length - 1; i >= 0; i--) {
        if (ntLogs[i] && ntLogs[i].date === dateKey) c += 1;
      }
      if (c > t) t = c;
    }
    const ntArch = readJsonLS("minhaj_nt_daily_archive_v1");
    if (ntArch && ntArch[dateKey]) {
      const v = safeInt(ntArch[dateKey].total);
      if (v > t) t = v;
    }

    // s: sunan completed on dateKey (if sunanDate matches)
    let s = 0;
    const sunanRec = (st.qudsiSunan && st.qudsiSunan.sunanDate === dateKey)
      ? st.qudsiSunan
      : readJsonLS("minhaj_qudsi_sunan_v54_3");
    if (sunanRec && sunanRec.sunanDate === dateKey && sunanRec.sunanDone && typeof sunanRec.sunanDone === "object") {
      let activeIds = null;
      if (window.__minhajSunan && typeof window.__minhajSunan.getGroups === "function") {
        try {
          const groups = window.__minhajSunan.getGroups();
          if (Array.isArray(groups) && groups.length) {
            activeIds = [];
            groups.forEach((g) => (g.items || []).forEach((it) => { if (it && !it.needsReview) activeIds.push(it.id); }));
          }
        } catch (_) {}
      }
      s = activeIds
        ? activeIds.filter((id) => !!sunanRec.sunanDone[id]).length
        : Object.values(sunanRec.sunanDone).filter(Boolean).length;
    }

    // w: two-min path completed on dateKey
    const tm = (st.twoMinPath && typeof st.twoMinPath === "object") ? st.twoMinPath : null;
    const w = (tm && tm.completedDates && tm.completedDates[dateKey]) ? 1 : 0;

    return { p, q, t, s, w };
  }

  function snapshotNow(dateKey) {
    const dk = DATE_RE.test(String(dateKey || "")) ? String(dateKey) : localDateKey(new Date());
    const map = readArchive();
    const prev = map[dk] || { p: 0, q: 0, t: 0, s: 0, w: 0 };
    const cur = computeDayEntry(dk);

    // Keep max for cumulative counters if a day already had higher recorded values, except w/p/s when explicitly updated
    map[dk] = {
      p: cur.p,
      q: Math.max(prev.q, cur.q),
      t: Math.max(prev.t, cur.t),
      s: cur.s,
      w: (prev.w || cur.w) ? 1 : 0
    };
    writeArchive(map);
    return map[dk];
  }

  // Wire automatic updates on any activity and before leaving/rollover
  function boot() {
    snapshotNow(localDateKey(new Date()));

    window.addEventListener("minhaj:state-saved", () => {
      snapshotNow(localDateKey(new Date()));
    });
    window.addEventListener("minhaj:newday", (ev) => {
      const prevKey = (ev && ev.detail && ev.detail.prevDateKey) ? ev.detail.prevDateKey : null;
      if (prevKey && DATE_RE.test(prevKey)) snapshotNow(prevKey);
      snapshotNow(localDateKey(new Date()));
    });
    window.addEventListener("pagehide", () => {
      snapshotNow(localDateKey(new Date()));
    });
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "hidden") snapshotNow(localDateKey(new Date()));
    });
  }

  window.__minhajDailyArchive = {
    key: ARCHIVE_KEY,
    maxDays: MAX_DAYS,
    readAll: readArchive,
    snapshotNow,
    prune: (map) => writeArchive(pruneArchive(map || readArchive()))
  };

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
  else boot();
})();
