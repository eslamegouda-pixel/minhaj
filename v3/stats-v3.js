/* ==========================================================================
   مِنْهاج v3 — المرحلة ٢٥: توحيد السنن مع الصلوات في الإحصاءات (تصور ١ — رسم ٧ أيام + ٥ بطاقات)
   - قراءة فقط من state والـlocalStorage الموجود — صفر تخزين جديد
   - أيام ما قبل أول استخدام: عمود رمادي ورقم «—» (ممنوع صفر كاذب)
   - ارتفاع العمود يطابق بالضبط عدد المسارات المكتملة (٠..٥)
   ========================================================================== */
(function () {
  "use strict";

  const AR_DIGITS = "٠١٢٣٤٥٦٧٨٩";
  const PRAYER_KEYS = ["Fajr", "Dhuhr", "Asr", "Maghrib", "Isha"];
  const WEEKDAYS_AR = ["أحد", "إثنين", "ثلاثاء", "أربعاء", "خميس", "جمعة", "سبت"];
  const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

  function toAr(n) {
    const B = window.__minhajBridge;
    if (B && typeof B.toArabicDigits === "function") return B.toArabicDigits(n);
    return String(n === null || n === undefined ? "" : n).replace(/[0-9]/g, (d) => AR_DIGITS[Number(d)]);
  }

  function safeInt(v) {
    const n = Number(v);
    return (Number.isFinite(n) && n > 0) ? Math.floor(n) : 0;
  }

  function localDateKey(d) {
    const dt = d || new Date();
    return dt.getFullYear() + "-" + String(dt.getMonth() + 1).padStart(2, "0") + "-" + String(dt.getDate()).padStart(2, "0");
  }

  function dateDaysAgo(daysAgo) {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), now.getDate() - daysAgo);
  }

  function iconSvg(id, cls) {
    return '<svg class="' + (cls || "mh-ic mh-ic-sm") + '" data-icon-id="' + id + '" aria-hidden="true"><use href="#' + id + '"/></svg>';
  }

  function readStateReadOnly() {
    const B = window.__minhajBridge;
    if (B && typeof B.getState === "function") {
      const s = B.getState();
      if (s && typeof s === "object") return s;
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

  // Build unified read-only snapshot (prefers minhaj_daily_archive_v1 for past days; falls back to legacy sources for today / old users)
  function collectSnapshot() {
    const st = readStateReadOnly();
    const todayKey = localDateKey(new Date());
    const archive = readJsonLS("minhaj_daily_archive_v1") || {};

    // 1. Prayers per day
    const pLogs = st.prayerLogs || st.prayerTracker || st.prayerLog || {};
    const prayersByDay = {};
    let hasAnyPrayerHistory = false;
    if (pLogs && typeof pLogs === "object") {
      Object.keys(pLogs).forEach((dk) => {
        if (!DATE_RE.test(dk)) return;
        const dayObj = pLogs[dk];
        if (!dayObj || typeof dayObj !== "object") return;
        let c = 0;
        for (let i = 0; i < PRAYER_KEYS.length; i++) {
          const val = dayObj[PRAYER_KEYS[i]];
          if (val && val !== "none") c += 1;
        }
        if (c > 0) {
          prayersByDay[dk] = c;
          hasAnyPrayerHistory = true;
        }
      });
    }

    // 2. Quran reading & Khatmah
    const kh = (st.khatmah && typeof st.khatmah === "object") ? st.khatmah : null;
    const khDone = !!(kh && kh.completed);
    const khDaysRaw = kh ? safeInt(kh.days) : 0;
    const explicitDailyPages = safeInt(kh && kh.dailyPages);
    const hasQuranGoal = !!(kh && (kh.active || kh.enabled || khDaysRaw > 0 || explicitDailyPages > 0));
    const quranDailyGoal = explicitDailyPages || (khDaysRaw > 0 ? Math.max(1, Math.ceil(604 / khDaysRaw)) : 20);
    const qcfPage = safeInt(localStorage.getItem("minhaj_qcf4_last_page_v1"));
    const curPage = Math.min(604, safeInt(kh && kh.currentPage) || safeInt(st.lastMushafPage) || qcfPage || 1);
    const khPct = khDone ? 100 : (curPage > 1 ? Math.min(99, Math.round(((curPage - 1) / 604) * 100)) : 0);

    const readingLog = readJsonLS("minhaj_family_reading_v1");
    const readingPagesByDay = {};
    if (readingLog && DATE_RE.test(String(readingLog.day || "")) && Array.isArray(readingLog.pages) && readingLog.pages.length > 0) {
      readingPagesByDay[readingLog.day] = readingLog.pages.length;
    }

    // 3. Two-Min Path completed dates + best streak
    const tm = (st.twoMinPath && typeof st.twoMinPath === "object") ? st.twoMinPath : null;
    const twoMinByDay = {};
    if (tm && tm.completedDates && typeof tm.completedDates === "object") {
      Object.keys(tm.completedDates).forEach((dk) => {
        if (DATE_RE.test(dk) && tm.completedDates[dk]) twoMinByDay[dk] = true;
      });
    }
    const twoMinBestStreak = safeInt(tm && tm.bestStreak);

    // 4. Tasbih counts per day (max across state.tasbihDailyArchive, minhaj_nt_logs_v1, minhaj_nt_daily_archive_v1)
    const tasbihByDay = {};
    if (st.tasbihDailyArchive && typeof st.tasbihDailyArchive === "object") {
      Object.keys(st.tasbihDailyArchive).forEach((dk) => {
        const v = safeInt(st.tasbihDailyArchive[dk]);
        if (DATE_RE.test(dk) && v > (tasbihByDay[dk] || 0)) tasbihByDay[dk] = v;
      });
    }
    const ntLogs = readJsonLS("minhaj_nt_logs_v1");
    if (Array.isArray(ntLogs)) {
      const logCounts = {};
      for (let i = 0; i < ntLogs.length; i++) {
        const dk = ntLogs[i] && ntLogs[i].date;
        if (DATE_RE.test(String(dk || ""))) logCounts[dk] = (logCounts[dk] || 0) + 1;
      }
      Object.keys(logCounts).forEach((dk) => {
        if (logCounts[dk] > (tasbihByDay[dk] || 0)) tasbihByDay[dk] = logCounts[dk];
      });
    }
    const ntArch = readJsonLS("minhaj_nt_daily_archive_v1");
    if (ntArch && typeof ntArch === "object") {
      Object.keys(ntArch).forEach((dk) => {
        const v = safeInt(ntArch[dk] && ntArch[dk].total);
        if (DATE_RE.test(dk) && v > (tasbihByDay[dk] || 0)) tasbihByDay[dk] = v;
      });
    }
    let tasbihTarget = 0;
    const studio = (st.tasbihStudio && typeof st.tasbihStudio === "object") ? st.tasbihStudio : null;
    if (studio && Array.isArray(studio.items) && studio.items.length) {
      const activeId = studio.prefs && studio.prefs.activeId;
      const activeIt = studio.items.find((x) => x && x.id === activeId) || studio.items[0];
      tasbihTarget = safeInt(activeIt && activeIt.target);
    } else if (st.tasbih && typeof st.tasbih === "object") {
      tasbihTarget = safeInt(st.tasbih.target);
    }

    // 5. Sunan (single active day stored in state.qudsiSunan / minhaj_qudsi_sunan_v54_3)
    let activeSunanIds = null;
    if (window.__minhajSunan && typeof window.__minhajSunan.getGroups === "function") {
      try {
        const groups = window.__minhajSunan.getGroups();
        if (Array.isArray(groups) && groups.length) {
          activeSunanIds = [];
          groups.forEach((g) => {
            (g.items || []).forEach((it) => { if (it && !it.needsReview) activeSunanIds.push(it.id); });
          });
        }
      } catch (_) {}
    }
    const sunanTotal = (activeSunanIds && activeSunanIds.length) ? activeSunanIds.length : 14;
    const sunanByDay = {};
    const sunanRec = (st.qudsiSunan && DATE_RE.test(String(st.qudsiSunan.sunanDate || "")))
      ? st.qudsiSunan
      : readJsonLS("minhaj_qudsi_sunan_v54_3");
    if (sunanRec && DATE_RE.test(String(sunanRec.sunanDate || "")) && sunanRec.sunanDone && typeof sunanRec.sunanDone === "object") {
      const cnt = activeSunanIds
        ? activeSunanIds.filter((id) => !!sunanRec.sunanDone[id]).length
        : Object.values(sunanRec.sunanDone).filter(Boolean).length;
      if (cnt > 0) sunanByDay[sunanRec.sunanDate] = cnt;
    }

    // Merge archive for past days (and for today only when archive has data, otherwise legacy source)
    const archiveDates = [];
    Object.keys(archive).forEach((dk) => {
      if (!DATE_RE.test(dk)) return;
      const entry = archive[dk];
      if (!entry || typeof entry !== "object") return;
      const isToday = dk === todayKey;
      const ap = safeInt(entry.p);
      const aq = safeInt(entry.q);
      const at = safeInt(entry.t);
      const as = safeInt(entry.s);
      const aw = safeInt(entry.w);
      if (ap || aq || at || as || aw) archiveDates.push(dk);

      if (!isToday) {
        if (ap > 0) { prayersByDay[dk] = Math.max(prayersByDay[dk] || 0, ap); hasAnyPrayerHistory = true; }
        if (aq > 0) readingPagesByDay[dk] = Math.max(readingPagesByDay[dk] || 0, aq);
        if (aw > 0) twoMinByDay[dk] = true;
        if (at > 0) tasbihByDay[dk] = Math.max(tasbihByDay[dk] || 0, at);
        if (as > 0) sunanByDay[dk] = Math.max(sunanByDay[dk] || 0, as);
      } else {
        if (ap > (prayersByDay[dk] || 0)) { prayersByDay[dk] = ap; hasAnyPrayerHistory = true; }
        if (aq > (readingPagesByDay[dk] || 0)) readingPagesByDay[dk] = aq;
        if (aw > 0) twoMinByDay[dk] = true;
        if (at > (tasbihByDay[dk] || 0)) tasbihByDay[dk] = at;
        if (as > (sunanByDay[dk] || 0)) sunanByDay[dk] = as;
      }
    });

    // Determine earliest recorded activity date (firstUseDate)
    const allRecordedDates = []
      .concat(archiveDates)
      .concat(Object.keys(prayersByDay))
      .concat(Object.keys(readingPagesByDay))
      .concat(Object.keys(twoMinByDay))
      .concat(Object.keys(tasbihByDay))
      .concat(Object.keys(sunanByDay))
      .filter((dk) => DATE_RE.test(dk))
      .sort();
    const firstUseDate = allRecordedDates.length ? allRecordedDates[0] : null;

    return {
      todayKey,
      firstUseDate,
      prayersByDay,
      hasAnyPrayerHistory,
      khDone,
      hasQuranGoal,
      quranDailyGoal,
      curPage,
      khPct,
      readingPagesByDay,
      twoMinByDay,
      twoMinBestStreak,
      tasbihByDay,
      tasbihTarget,
      sunanByDay,
      sunanTotal,
      fastingLog: readJsonLS("minhaj_fasting_log_v1") || {}
    };
  }

  // Exact count (0..5) of completed tracks for a given YYYY-MM-DD
  function completedTracksForDay(snap, dk) {
    let completed = 0;
    // 1. Prayers: 5 of 5
    if ((snap.prayersByDay[dk] || 0) >= 5) completed += 1;
    // 2. Quran: if goal is set -> pages >= goal; if no goal -> pages > 0 (or completed Khatmah today)
    const qPages = snap.readingPagesByDay[dk] || 0;
    const qDone = snap.hasQuranGoal ? (qPages >= snap.quranDailyGoal) : (qPages > 0);
    if (qDone || (dk === snap.todayKey && snap.khDone)) completed += 1;
    // 3. Two-Min Path
    if (snap.twoMinByDay[dk]) completed += 1;
    // 4. Tasbih: reached active target (or > 0 if no target)
    const tCnt = snap.tasbihByDay[dk] || 0;
    if (snap.tasbihTarget > 0 ? (tCnt >= snap.tasbihTarget) : (tCnt > 0)) completed += 1;
    // 5. Sunan: all active sunan done on dk
    if ((snap.sunanByDay[dk] || 0) >= snap.sunanTotal) completed += 1;
    return completed;
  }

  // ==================== OVERLAY UI & RENDERING ====================
  let uiBuilt = false;
  let activeDays = 7; // 7 or 30

  function ensureOverlayDOM() {
    if (uiBuilt) return;
    uiBuilt = true;
    const ov = document.createElement("div");
    ov.id = "statsOverlay";
    ov.className = "st-overlay";
    ov.setAttribute("role", "dialog");
    ov.setAttribute("aria-modal", "true");
    ov.setAttribute("aria-label", "شاشة الإحصاءات");
    ov.innerHTML =
      '<div class="st-top-bar">' +
        '<button type="button" class="st-back-btn" id="closeStatsBtn" aria-label="رجوع">→ رجوع</button>' +
        '<h2 class="st-title">الإحصاءات</h2>' +
        '<span class="st-top-spacer" aria-hidden="true"></span>' +
      '</div>' +
      '<div class="st-period-row">' +
        '<div class="st-period-switch" id="statsPeriodBar" role="tablist" aria-label="الفترة الزمنية">' +
          '<button type="button" class="st-period-btn active" id="statsBtn7" data-st-days="7" role="tab" aria-selected="true">٧ أيام</button>' +
          '<button type="button" class="st-period-btn" id="statsBtn30" data-st-days="30" role="tab" aria-selected="false">٣٠ يوم</button>' +
        '</div>' +
      '</div>' +
      '<div class="st-scroll" id="statsScrollBody">' +
        '<section class="st-chart-card" id="statsChartCard" aria-label="رسم آخر ٧ أيام">' +
          '<div class="st-chart-head">' +
            '<span class="st-chart-title" id="statsChartTitle">آخر ٧ أيام</span>' +
            '<span class="st-chart-pill" id="statsCompleteDaysPill">—</span>' +
          '</div>' +
          '<div class="st-chart-legend" id="statsChartLegend">' +
            '<span class="st-leg-item"><span class="st-leg-dot full"></span>أخضر = ٥ من ٥</span>' +
            '<span aria-hidden="true">•</span>' +
            '<span class="st-leg-item"><span class="st-leg-dot part"></span>ذهبي = جزئي</span>' +
            '<span aria-hidden="true">•</span>' +
            '<span class="st-leg-item"><span class="st-leg-dot zero"></span>رمادي = مفيش</span>' +
          '</div>' +
          '<div class="st-bars" id="stats7DayBars" dir="rtl"></div>' +
        '</section>' +

        '<div class="st-track-card" id="stCardPrayers">' +
          '<div class="st-track-top">' +
            '<span class="st-track-name"><span class="st-track-ic">' + iconSvg("ic-clock") + '</span><span>الصلوات الخمس</span></span>' +
            '<span class="st-track-val" id="stValPrayers">—</span>' +
          '</div>' +
          '<div class="st-track-sub" id="stSubPrayers"></div>' +
          '<div class="st-rail" dir="rtl"><span class="st-rail-fill" id="stBarPrayers"></span></div>' +
        '</div>' +

        '<div class="st-track-card" id="stCardQuran">' +
          '<div class="st-track-top">' +
            '<span class="st-track-name"><span class="st-track-ic">' + iconSvg("ic-mushaf") + '</span><span>ورد القرآن</span></span>' +
            '<span class="st-track-val" id="stValQuran">—</span>' +
          '</div>' +
          '<div class="st-track-sub" id="stSubQuran"></div>' +
          '<div class="st-rail" dir="rtl"><span class="st-rail-fill" id="stBarQuran"></span></div>' +
        '</div>' +

        '<div class="st-track-card" id="stCardTwoMin">' +
          '<div class="st-track-top">' +
            '<span class="st-track-name"><span class="st-track-ic">' + iconSvg("ic-timer") + '</span><span>مسار الدقيقتين</span></span>' +
            '<span class="st-track-val" id="stValTwoMin">—</span>' +
          '</div>' +
          '<div class="st-track-sub" id="stSubTwoMin"></div>' +
          '<div class="st-rail" dir="rtl"><span class="st-rail-fill" id="stBarTwoMin"></span></div>' +
        '</div>' +

        '<div class="st-track-card" id="stCardTasbih">' +
          '<div class="st-track-top">' +
            '<span class="st-track-name"><span class="st-track-ic">' + iconSvg("ic-tasbih") + '</span><span>التسبيح</span></span>' +
            '<span class="st-track-val" id="stValTasbih">—</span>' +
          '</div>' +
          '<div class="st-track-sub" id="stSubTasbih"></div>' +
        '</div>' +

        '<div class="st-track-card" id="stCardSunan">' +
          '<div class="st-track-top">' +
            '<span class="st-track-name"><span class="st-track-ic">' + iconSvg("ic-leaf") + '</span><span>السنن اليومية</span></span>' +
            '<span class="st-track-val" id="stValSunan">—</span>' +
          '</div>' +
          '<div class="st-track-sub" id="stSubSunan"></div>' +
          '<div class="st-rail" dir="rtl"><span class="st-rail-fill" id="stBarSunan"></span></div>' +
        '</div>' +

        '<div class="st-track-card" id="stCardFasting">' +
          '<div class="st-track-top">' +
            '<span class="st-track-name"><span class="st-track-ic">' + iconSvg("ic-moon") + '</span><span>صيام التطوع</span></span>' +
            '<span class="st-track-val" id="stValFasting">—</span>' +
          '</div>' +
          '<div class="st-track-sub" id="stSubFasting"></div>' +
        '</div>' +
      '</div>';

    document.body.appendChild(ov);

    document.getElementById("closeStatsBtn")?.addEventListener("click", closeStats);
    document.querySelectorAll("#statsPeriodBar [data-st-days]").forEach((btn) => {
      btn.addEventListener("click", () => {
        activeDays = Number(btn.getAttribute("data-st-days")) === 30 ? 30 : 7;
        document.querySelectorAll("#statsPeriodBar [data-st-days]").forEach((b) => {
          const on = b === btn;
          b.classList.toggle("active", on);
          b.setAttribute("aria-selected", on ? "true" : "false");
        });
        renderStats();
      });
    });
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && ov.classList.contains("open")) closeStats();
    });
  }

  function setVal(id, text, isEmpty) {
    const el = document.getElementById(id);
    if (!el) return;
    el.textContent = text;
    el.classList.toggle("empty", !!isEmpty);
  }
  function setSub(id, text) {
    const el = document.getElementById(id);
    if (!el) return;
    el.textContent = text || "";
    el.style.display = text ? "block" : "none";
  }
  function setBar(id, pct) {
    const el = document.getElementById(id);
    if (!el) return;
    el.style.width = Math.max(0, Math.min(100, Number(pct) || 0)).toFixed(1) + "%";
  }

  const MONTHS_AR_GEN = ["يناير", "فبراير", "مارس", "أبريل", "مايو", "يونيو", "يوليو", "أغسطس", "سبتمبر", "أكتوبر", "نوفمبر", "ديسمبر"];

  function formatShortDateAr(dk) {
    const parts = String(dk || "").split("-");
    if (parts.length !== 3) return dk || "";
    const m = Math.max(1, Math.min(12, parseInt(parts[1], 10) || 1));
    const d = parseInt(parts[2], 10) || 1;
    return "من " + toAr(d) + " " + MONTHS_AR_GEN[m - 1];
  }

  function resolveUnifiedPeriod(snap) {
    const daySet = new Set();
    [snap.prayersByDay, snap.readingPagesByDay, snap.tasbihByDay, snap.sunanByDay].forEach((m) => {
      if (!m) return;
      Object.keys(m).forEach((dk) => { if (DATE_RE.test(dk) && m[dk] > 0) daySet.add(dk); });
    });
    Object.keys(snap.twoMinByDay || {}).forEach((dk) => { if (DATE_RE.test(dk) && snap.twoMinByDay[dk]) daySet.add(dk); });

    const allKeys = Array.from(daySet).sort();
    const dataDaysCount = allKeys.length;

    if (dataDaysCount >= 14) {
      return {
        keys: buildPeriodKeys(14),
        days: 14,
        dataDaysCount,
        label: "آخر ١٤ يوم",
        enoughData: true
      };
    }

    const keys = allKeys.length ? allKeys : [localDateKey(new Date())];
    const firstKey = allKeys.length ? allKeys[0] : keys[0];
    const daysCount = Math.max(1, allKeys.length);
    return {
      keys,
      days: daysCount,
      dataDaysCount,
      label: allKeys.length ? formatShortDateAr(firstKey) : "لا توجد بيانات بعد",
      enoughData: dataDaysCount >= 3
    };
  }

  function ensurePeriodBanner(anchorEl, periodLbl) {
    let banner = document.getElementById("stUnifiedPeriodBanner");
    if (!banner) {
      banner = document.createElement("div");
      banner.id = "stUnifiedPeriodBanner";
      banner.className = "st-unified-period-banner";
    }
    banner.textContent = "الفترة: " + periodLbl;

    const firstCard = document.getElementById("stCardPrayers");
    if (firstCard && firstCard.parentElement) {
      if (banner.parentElement !== firstCard.parentElement || banner.nextSibling !== firstCard) {
        firstCard.parentElement.insertBefore(banner, firstCard);
      }
      return;
    }
    const scrollBody = document.getElementById("statsScrollBody");
    if (scrollBody) {
      if (banner.parentElement !== scrollBody || scrollBody.firstChild !== banner) {
        scrollBody.insertBefore(banner, scrollBody.firstChild);
      }
      return;
    }
    if (anchorEl && anchorEl.parentElement) {
      anchorEl.parentElement.insertBefore(banner, anchorEl);
    }
  }

  function renderStats() {
    const snap = collectSnapshot();

    // 1. Render RTL Bar Chart following activeDays (7 or 30; index 0 = Today rightmost)
    const barsEl = document.getElementById("stats7DayBars");
    const chartTitleEl = document.getElementById("statsChartTitle");
    const completePill = document.getElementById("statsCompleteDaysPill");
    const periodSummary = [];
    let fullDaysPeriod = 0;

    if (chartTitleEl) {
      chartTitleEl.textContent = activeDays === 30 ? "آخر ٣٠ يوم" : "آخر ٧ أيام";
    }

    if (barsEl) {
      barsEl.classList.toggle("is-30d", activeDays === 30);
      const colsHtml = [];
      for (let ago = 0; ago < activeDays; ago++) {
        const dt = dateDaysAgo(ago);
        const dk = localDateKey(dt);
        const dayLbl = activeDays === 30
          ? (ago === 0 ? "١" : toAr(ago + 1))
          : (ago === 0 ? "اليوم" : (ago === 1 ? "أمس" : WEEKDAYS_AR[dt.getDay()]));
        const isBeforeFirstUse = !snap.firstUseDate || dk < snap.firstUseDate;

        let state = "before";
        let valTxt = "—";
        let heightPct = 0;
        let completed = null;

        if (!isBeforeFirstUse) {
          completed = completedTracksForDay(snap, dk);
          valTxt = toAr(completed);
          heightPct = (completed / 5) * 100;
          if (completed === 5) {
            state = "full";
            fullDaysPeriod += 1;
          } else if (completed > 0) {
            state = "partial";
          } else {
            state = "zero";
          }
        }
        periodSummary.push({ dateKey: dk, label: dayLbl, state, completed, heightPct });
        colsHtml.push(
          '<div class="st-bar-col" data-state="' + state + '" data-day="' + dk + '">' +
            '<span class="st-bar-val">' + valTxt + '</span>' +
            '<div class="st-bar-track"><span class="st-bar-fill" style="height:' + heightPct + '%"></span></div>' +
            '<span class="st-bar-lbl">' + dayLbl + '</span>' +
          '</div>'
        );
      }
      barsEl.innerHTML = colsHtml.join("");
    }
    if (completePill) {
      completePill.textContent = snap.firstUseDate
        ? (toAr(fullDaysPeriod) + " من " + toAr(activeDays) + " مكتملة")
        : "—";
    }

    // Build period date keys (7 or 30 days)
    const periodKeys = [];
    for (let ago = 0; ago < activeDays; ago++) {
      periodKeys.push(localDateKey(dateDaysAgo(ago)));
    }
    const periodLbl = activeDays === 30 ? "آخر ٣٠ يوم" : "آخر ٧ أيام";

    // 2. Prayers card (Stage 25: unified period, rate 5/day, <3 days guard)
    const uPeriod = resolveUnifiedPeriod(snap);
    const uKeys = uPeriod.keys;
    const uDays = uPeriod.days;
    const uLbl = uPeriod.label;
    const uEnough = uPeriod.enoughData;
    ensurePeriodBanner(document.getElementById("stCardPrayers"), uLbl);

    let prayersDone = 0;
    uKeys.forEach((dk) => {
      const c = snap.prayersByDay[dk] || 0;
      if (c > 0) prayersDone += c;
    });
    if (!uEnough) {
      setVal("stValPrayers", "لسه مفيش بيانات كفاية", true);
      setSub("stSubPrayers", "");
      setBar("stBarPrayers", 0);
    } else if (prayersDone > 0) {
      const possible = uDays * 5;
      const pct = Math.min(100, Math.round((prayersDone / possible) * 100));
      setVal("stValPrayers", toAr(prayersDone) + " من " + toAr(possible) + " • " + toAr(pct) + "٪", false);
      setSub("stSubPrayers", "");
      setBar("stBarPrayers", pct);
    } else {
      setVal("stValPrayers", "—", true);
      setSub("stSubPrayers", "");
      setBar("stBarPrayers", 0);
    }

    // 3. Quran card (Stage 11.3: period total + daily goal subline + period-goal rail)
    let pagesRead = 0;
    periodKeys.forEach((dk) => { pagesRead += (snap.readingPagesByDay[dk] || 0); });
    const hasKhatmahPos = snap.khDone || snap.curPage > 1;
    const barElQuran = document.getElementById("stBarQuran");
    const railElQuran = barElQuran ? barElQuran.parentElement : null;
    if (pagesRead > 0) {
      const pageUnit = pagesRead === 1 ? "صفحة" : (pagesRead === 2 ? "صفحتان" : "صفحة");
      setVal("stValQuran", toAr(pagesRead) + " " + pageUnit, false);
      if (snap.hasQuranGoal) {
        const goalPerDay = Math.max(1, snap.quranDailyGoal);
        const periodGoal = goalPerDay * activeDays;
        const pct = Math.min(100, Math.round((pagesRead / periodGoal) * 100));
        const posPart = hasKhatmahPos ? (" • موضع الختمة: ص " + toAr(snap.curPage)) : "";
        setSub("stSubQuran", "الهدف اليومي " + toAr(goalPerDay) + " صفحة" + posPart);
        if (railElQuran) railElQuran.style.display = "";
        setBar("stBarQuran", pct);
      } else {
        setSub("stSubQuran", "");
        if (railElQuran) railElQuran.style.display = "none";
        setBar("stBarQuran", 0);
      }
    } else if (hasKhatmahPos) {
      setVal("stValQuran", "ص " + toAr(snap.curPage) + " (" + toAr(snap.khPct) + "٪)", false);
      setSub("stSubQuran", snap.hasQuranGoal ? ("الهدف اليومي " + toAr(Math.max(1, snap.quranDailyGoal)) + " صفحة") : "");
      if (railElQuran) railElQuran.style.display = snap.hasQuranGoal ? "" : "none";
      setBar("stBarQuran", snap.khPct);
    } else {
      setVal("stValQuran", "—", true);
      setSub("stSubQuran", "");
      if (railElQuran) railElQuran.style.display = "none";
      setBar("stBarQuran", 0);
    }

    // 4. Two-Min Path card (completed days in period + longest streak)
    let twoMinDays = 0;
    periodKeys.forEach((dk) => { if (snap.twoMinByDay[dk]) twoMinDays += 1; });
    if (twoMinDays > 0 || snap.twoMinBestStreak > 0) {
      const pct = Math.round((twoMinDays / activeDays) * 100);
      setVal("stValTwoMin", toAr(twoMinDays) + " من " + toAr(activeDays) + " • أطول سلسلة " + toAr(snap.twoMinBestStreak), false);
      setSub("stSubTwoMin", "أيام مكتملة خلال " + periodLbl);
      setBar("stBarTwoMin", pct);
    } else {
      setVal("stValTwoMin", "—", true);
      setSub("stSubTwoMin", "لا توجد أيام مكتملة في " + periodLbl);
      setBar("stBarTwoMin", 0);
    }

    // 5. Tasbih card (total in period)
    let tasbihTotal = 0;
    periodKeys.forEach((dk) => { tasbihTotal += (snap.tasbihByDay[dk] || 0); });
    if (tasbihTotal > 0) {
      setVal("stValTasbih", toAr(tasbihTotal) + " تسبيحة", false);
      setSub("stSubTasbih", "الإجمالي خلال " + periodLbl);
    } else {
      setVal("stValTasbih", "—", true);
      setSub("stSubTasbih", "لا توجد تسبيحات مسجلة في " + periodLbl);
    }

    // 6. Sunan card (Stage 25: unified period with Prayers, rate 2/day, <3 days guard)
    let sunanSum = 0;
    uKeys.forEach((dk) => {
      sunanSum += (snap.sunanByDay[dk] || 0);
    });
    if (!uEnough) {
      setVal("stValSunan", "لسه مفيش بيانات كفاية", true);
      setSub("stSubSunan", "");
      setBar("stBarSunan", 0);
    } else if (sunanSum > 0) {
      const possibleSunan = uDays * 2;
      const pct = Math.min(100, Math.round((sunanSum / possibleSunan) * 100));
      setVal("stValSunan", toAr(sunanSum) + " من " + toAr(possibleSunan) + " • " + toAr(pct) + "٪", false);
      setSub("stSubSunan", "");
      setBar("stBarSunan", pct);
    } else {
      setVal("stValSunan", "—", true);
      setSub("stSubSunan", "");
      setBar("stBarSunan", 0);
    }

    // 7. Voluntary Fasting card (stage96: synced with minhaj_fasting_log_v1)
    const fLog = (snap.fastingLog && typeof snap.fastingLog === "object") ? snap.fastingLog : {};
    let fastingPeriod = 0;
    periodKeys.forEach((dk) => { if (fLog[dk]) fastingPeriod += 1; });
    const fastingTotal = Object.keys(fLog).filter((k) => !!fLog[k]).length;
    if (fastingTotal > 0) {
      setVal("stValFasting", toAr(fastingPeriod) + " يوم (" + periodLbl + ")", false);
      setSub("stSubFasting", "إجمالي أيام صيام التطوع المسجّلة: " + toAr(fastingTotal) + " يوم");
    } else {
      setVal("stValFasting", "—", true);
      setSub("stSubFasting", "سجّل أيام صيامك من «مُخطِّط صيام التطوع»");
    }

    return { activeDays, firstUseDate: snap.firstUseDate, bars: periodSummary, last7: periodSummary.slice(0, 7), prayersDone, pagesRead, twoMinDays, tasbihTotal, sunanSum, fastingPeriod, fastingTotal };
  }

  function openStats() {
    ensureOverlayDOM();
    renderStats();
    document.getElementById("statsOverlay").classList.add("open");
  }

  function closeStats() {
    const ov = document.getElementById("statsOverlay");
    if (ov) ov.classList.remove("open");
  }

  function boot() {
    const btn = document.getElementById("myDayStatsBtn");
    if (btn) btn.addEventListener("click", openStats);

    window.addEventListener("minhaj:state-saved", () => {
      const ov = document.getElementById("statsOverlay");
      if (ov && ov.classList.contains("open")) renderStats();
    });

    window.__minhajStats = {
      open: openStats,
      close: closeStats,
      setPeriod: (days) => {
        activeDays = Number(days) === 30 ? 30 : 7;
        ensureOverlayDOM();
        document.querySelectorAll("#statsPeriodBar [data-st-days]").forEach((b) => {
          const on = Number(b.getAttribute("data-st-days")) === activeDays;
          b.classList.toggle("active", on);
          b.setAttribute("aria-selected", on ? "true" : "false");
        });
        return renderStats();
      },
      getSnapshot: () => renderStats()
    };
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
  else boot();
})();
