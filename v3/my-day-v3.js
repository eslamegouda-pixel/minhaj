/* ==========================================================================
   مِنْهاج v3 — المرحلة ٩: لوحة «يومي» (تصور ١ — العمود الزمني)
   - قراءة فقط من state الموجود والبيانات المحفوظة — صفر تخزين جديد
   - ترتيب السطور ثابت يومياً: الصلوات ← ورد القرآن ← الدقيقتين ← التسبيح ← السنن
   ========================================================================== */
(function () {
  "use strict";

  const AR_DIGITS = "٠١٢٣٤٥٦٧٨٩";
  const PRAYER_KEYS = ["Fajr", "Dhuhr", "Asr", "Maghrib", "Isha"];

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

  function readTodayArchiveEntry(todayKey) {
    const arch = readJsonLS("minhaj_daily_archive_v1");
    if (!arch || typeof arch !== "object") return null;
    const e = arch[todayKey];
    return (e && typeof e === "object") ? e : null;
  }

  // 1) الصلوات الخمس
  function computePrayers(st, todayKey, archToday) {
    const pLogs = st.prayerLogs || st.prayerTracker || st.prayerLog || {};
    const dayObj = (pLogs && typeof pLogs === "object" && pLogs[todayKey] && typeof pLogs[todayKey] === "object")
      ? pLogs[todayKey]
      : {};
    let done = 0;
    for (let i = 0; i < PRAYER_KEYS.length; i++) {
      const val = dayObj[PRAYER_KEYS[i]];
      if (val && val !== "none") done += 1;
    }
    const ap = safeInt(archToday && archToday.p);
    if (ap > done) done = Math.min(5, ap);
    if (done === 0) return { status: "empty", text: "—", done: 0, total: 5 };
    if (done >= 5) return { status: "done", text: "٥ من ٥ ✓", done: 5, total: 5 };
    return { status: "partial", text: toAr(done) + " من ٥", done, total: 5 };
  }

  // 2) ورد القرآن (صفحات النهاردة + الختمة — مطابق تماماً لحساب الإحصاءات)
  function computeQuran(st, todayKey, archToday) {
    const kh = (st.khatmah && typeof st.khatmah === "object") ? st.khatmah : null;
    const khDone = !!(kh && kh.completed);
    const khDaysRaw = kh ? safeInt(kh.days) : 0;
    const explicitDailyPages = safeInt(kh && kh.dailyPages);
    const hasQuranGoal = !!(kh && (kh.active || kh.enabled || khDaysRaw > 0 || explicitDailyPages > 0));
    const dailyGoal = explicitDailyPages || (khDaysRaw > 0 ? Math.max(1, Math.ceil(604 / khDaysRaw)) : 20);

    const qcfPage = safeInt(localStorage.getItem("minhaj_qcf4_last_page_v1"));
    const curPage = Math.min(604, safeInt(kh && kh.currentPage) || safeInt(st.lastMushafPage) || qcfPage || 1);
    const khPct = khDone ? 100 : (curPage > 1 ? Math.min(99, Math.round(((curPage - 1) / 604) * 100)) : 0);

    // Count pages read today from existing mushaf reading tracker + archive
    let todayPages = 0;
    const readingLog = readJsonLS("minhaj_family_reading_v1");
    if (readingLog && readingLog.day === todayKey && Array.isArray(readingLog.pages)) {
      todayPages = readingLog.pages.length;
    }
    const aq = safeInt(archToday && archToday.q);
    if (aq > todayPages) todayPages = aq;

    if (khDone) {
      return { status: "done", text: "تمت الختمة ✓", todayPages, khPct: 100, curPage: 604 };
    }
    const isGoalMet = hasQuranGoal ? (todayPages >= dailyGoal) : (todayPages > 0);
    if (isGoalMet) {
      return {
        status: "done",
        text: toAr(todayPages) + " ص • الختمة " + toAr(khPct) + "٪ ✓",
        todayPages,
        khPct,
        curPage
      };
    }
    if (todayPages > 0) {
      return {
        status: "partial",
        text: toAr(todayPages) + " ص اليوم • " + toAr(khPct) + "٪",
        todayPages,
        khPct,
        curPage
      };
    }
    if (curPage > 1) {
      return {
        status: "partial",
        text: "ص " + toAr(curPage) + " • الختمة " + toAr(khPct) + "٪",
        todayPages: 0,
        khPct,
        curPage
      };
    }
    return { status: "empty", text: "—", todayPages: 0, khPct: 0, curPage: 1 };
  }

  // 3) مسار الدقيقتين
  function computeTwoMin(st, todayKey, archToday) {
    const tm = (st.twoMinPath && typeof st.twoMinPath === "object") ? st.twoMinPath : null;
    const doneToday = !!(tm && tm.completedDates && tm.completedDates[todayKey]) || safeInt(archToday && archToday.w) > 0;
    let streak = safeInt(tm && tm.streak);
    if (window.__minhajTwoMin && typeof window.__minhajTwoMin.getState === "function") {
      try {
        const live = window.__minhajTwoMin.getState();
        if (live) {
          streak = safeInt(live.streak);
        }
      } catch (_) {}
    }
    if (doneToday) {
      const sTxt = streak > 0 ? (" • سلسلة " + toAr(streak)) : "";
      return { status: "done", text: "خلص ✓" + sTxt, doneToday: true, streak };
    }
    if (streak > 0) {
      return { status: "empty", text: "سلسلة " + toAr(streak), doneToday: false, streak };
    }
    return { status: "empty", text: "—", doneToday: false, streak: 0 };
  }

  // 4) التسبيح (عدد اليوم + الهدف لو موجود)
  function computeTasbih(st, todayKey, archToday) {
    let todayCount = safeInt(st.tasbihDailyArchive && st.tasbihDailyArchive[todayKey]);
    const logs = readJsonLS("minhaj_nt_logs_v1");
    if (Array.isArray(logs)) {
      let logToday = 0;
      for (let i = logs.length - 1; i >= 0; i--) {
        if (logs[i] && logs[i].date === todayKey) logToday += 1;
      }
      if (logToday > todayCount) todayCount = logToday;
    }
    const ntArch = readJsonLS("minhaj_nt_daily_archive_v1");
    if (ntArch && ntArch[todayKey]) {
      const av = safeInt(ntArch[todayKey].total);
      if (av > todayCount) todayCount = av;
    }
    const at = safeInt(archToday && archToday.t);
    if (at > todayCount) todayCount = at;

    let target = 0;
    const studio = (st.tasbihStudio && typeof st.tasbihStudio === "object") ? st.tasbihStudio : null;
    if (studio && Array.isArray(studio.items) && studio.items.length) {
      const activeId = studio.prefs && studio.prefs.activeId;
      const activeIt = studio.items.find((x) => x && x.id === activeId) || studio.items[0];
      target = safeInt(activeIt && activeIt.target);
    } else if (st.tasbih && typeof st.tasbih === "object") {
      target = safeInt(st.tasbih.target);
    }

    if (todayCount === 0) {
      return { status: "empty", text: "—", count: 0, target };
    }
    if (target > 0 && todayCount >= target) {
      return { status: "done", text: toAr(todayCount) + " / " + toAr(target) + " ✓", count: todayCount, target };
    }
    if (target > 0) {
      return { status: "partial", text: toAr(todayCount) + " من " + toAr(target), count: todayCount, target };
    }
    return { status: "done", text: toAr(todayCount) + " تسبيحة ✓", count: todayCount, target: 0 };
  }

  // 5) السنن اليومية (المتسجل من الإجمالي)
  function computeSunan(st, todayKey, archToday) {
    let activeIds = null;
    if (window.__minhajSunan && typeof window.__minhajSunan.getGroups === "function") {
      try {
        const groups = window.__minhajSunan.getGroups();
        if (Array.isArray(groups) && groups.length) {
          activeIds = [];
          groups.forEach((g) => {
            (g.items || []).forEach((it) => {
              if (it && !it.needsReview) activeIds.push(it.id);
            });
          });
        }
      } catch (_) {}
    }
    const total = (activeIds && activeIds.length) ? activeIds.length : 16;

    let doneMap = null;
    if (st.qudsiSunan && st.qudsiSunan.sunanDate === todayKey && st.qudsiSunan.sunanDone) {
      doneMap = st.qudsiSunan.sunanDone;
    } else {
      const saved = readJsonLS("minhaj_qudsi_sunan_v54_3");
      if (saved && saved.sunanDate === todayKey && saved.sunanDone) {
        doneMap = saved.sunanDone;
      }
    }

    let doneCount = 0;
    if (doneMap && typeof doneMap === "object") {
      if (activeIds) {
        doneCount = activeIds.filter((id) => !!doneMap[id]).length;
      } else {
        doneCount = Object.values(doneMap).filter(Boolean).length;
      }
    }

    const as = safeInt(archToday && archToday.s);
    if (as > doneCount) doneCount = Math.min(total, as);
    if (doneCount === 0) return { status: "empty", text: "—", done: 0, total };
    if (doneCount >= total) return { status: "done", text: toAr(doneCount) + " من " + toAr(total) + " ✓", done: doneCount, total };
    return { status: "partial", text: toAr(doneCount) + " من " + toAr(total), done: doneCount, total };
  }

  function applyRow(rowId, statusId, data) {
    const row = document.getElementById(rowId);
    const stEl = document.getElementById(statusId);
    if (row) row.setAttribute("data-status", data.status);
    if (stEl) stEl.textContent = data.text;
  }

  let activeJourneyAction = null;

  function pickNextJourneyStep(st, rPrayers, rQuran, rTwoMin, rTasbih, rSunan) {
    // Strictly built from existing app content & verified sources (zero invented religious text)
    if (rPrayers.status !== "done") {
      const nextP = (window.__minhajSunan && typeof window.__minhajSunan.getCurrentTimeContext === "function")
        ? window.__minhajSunan.getCurrentTimeContext()
        : null;
      const pLbl = (nextP && nextP.label) ? ("الوقت الآن: " + nextP.label) : ("أتممت " + toAr(rPrayers.done) + " من ٥ صلوات اليوم");
      const city = st.city || st.cityName || "موقعك الحالي";
      return {
        kicker: "رحلتك اليومية • خطوة ١ من ٥",
        title: "الصلوات الخمس ومتابعة الالتزام",
        sub: pLbl + " — سجّل صلاتك أو راجع المواقيت.",
        src: "المصدر: مواقيت الصلاة المحسوبة فلكياً (" + city + ")",
        btn: "افتح مواقيت الصلاة ←",
        action: () => {
          const nav = document.getElementById("navTabPrayer") || document.querySelector('.nav-item[data-tab="viewPrayer"]');
          if (nav) nav.click();
        }
      };
    }
    if (rQuran.status !== "done") {
      const curPg = rQuran.curPage || 1;
      return {
        kicker: "رحلتك اليومية • خطوة ٢ من ٥",
        title: "ورد القرآن الكريم",
        sub: "تابع القراءة من صفحة " + toAr(curPg) + " (" + toAr(rQuran.khPct || 0) + "٪ من الختمة).",
        src: "المصدر: مصحف المدينة النبوية (مجمع الملك فهد — رواية حفص)",
        btn: "افتح صفحة " + toAr(curPg) + " في المصحف ←",
        action: () => {
          const B = window.__minhajBridge;
          if (B && typeof B.goMushaf === "function") B.goMushaf(curPg);
          else {
            const nav = document.getElementById("navTabQuran") || document.querySelector('.nav-item[data-tab="viewQuran"]');
            if (nav) nav.click();
          }
        }
      };
    }
    if (rTwoMin.status !== "done") {
      return {
        kicker: "رحلتك اليومية • خطوة ٣ من ٥",
        title: "مسار الدقيقتين",
        sub: "ورد قصير مركّز يحافظ على ثباتك اليومي في دقيقتين.",
        src: "المصدر: الأذكار والآيات الموثّقة المدمجة في التطبيق",
        btn: "ابدأ مسار الدقيقتين ←",
        action: () => {
          if (window.__minhajTwoMin && typeof window.__minhajTwoMin.open === "function") window.__minhajTwoMin.open();
        }
      };
    }
    if (rTasbih.status !== "done") {
      const studio = (st.tasbihStudio && typeof st.tasbihStudio === "object") ? st.tasbihStudio : null;
      const activeId = studio && studio.prefs && studio.prefs.activeId;
      const activeIt = (studio && Array.isArray(studio.items) && studio.items.length)
        ? (studio.items.find((x) => x && x.id === activeId) || studio.items[0])
        : null;
      const phrase = (activeIt && activeIt.phrase) ? activeIt.phrase : "الذكر والتسبيح اليومي";
      const srcLine = (activeIt && activeIt.ref) ? ("المصدر: " + activeIt.ref) : "المصدر: الأذكار الموثّقة من الصحيحين المدمجة في المسبحة";
      return {
        kicker: "رحلتك اليومية • خطوة ٤ من ٥",
        title: "ورد التسبيح: " + phrase,
        sub: rTasbih.count > 0
          ? ("وصلت إلى " + toAr(rTasbih.count) + (rTasbih.target ? (" من " + toAr(rTasbih.target)) : "") + " تسبيحة اليوم.")
          : "ابدأ تسبيحك اليومي الآن.",
        src: srcLine,
        btn: "افتح المسبحة ←",
        action: () => {
          const btn = document.getElementById("qaTasbihBtn");
          if (btn) btn.click();
        }
      };
    }
    if (rSunan.status !== "done") {
      let picked = null;
      let timeLbl = "";
      if (window.__minhajSunan && typeof window.__minhajSunan.getNextActiveSunnah === "function") {
        try {
          const res = window.__minhajSunan.getNextActiveSunnah();
          if (res && res.item) { picked = res.item; timeLbl = res.windowLabel || ""; }
        } catch (_) {}
      }
      if (picked) {
        const h = Array.isArray(picked.hadiths) ? picked.hadiths.find((x) => x && (x.grade === "صحيح" || x.grade === "حسن")) : null;
        const srcTxt = h
          ? ("المصدر: " + h.collection + " (" + toAr(h.number) + ") — " + h.grade + (h.grader ? (" (" + h.grader + ")") : ""))
          : (picked.src ? ("المصدر: " + picked.src) : "المصدر: السنن اليومية الموثّقة في التطبيق");
        return {
          kicker: "رحلتك اليومية • سنة وقتك الآن" + (timeLbl ? (" (" + timeLbl + ")") : ""),
          title: picked.title,
          sub: picked.how || "أحيِ هذه السنة النبوية الآن.",
          src: srcTxt,
          btn: "افتح السنن اليومية ←",
          action: () => {
            const btn = document.getElementById("homeQuickSunanBtn");
            if (btn) btn.click();
          }
        };
      }
      return {
        kicker: "رحلتك اليومية • خطوة ٥ من ٥",
        title: "السنن اليومية حسب الوقت",
        sub: "أتممت " + toAr(rSunan.done) + " من " + toAr(rSunan.total) + " سنة معتمدة اليوم.",
        src: "المصدر: صحيح البخاري ومسلم والسنن الموثّقة في التطبيق",
        btn: "افتح السنن اليومية ←",
        action: () => {
          const btn = document.getElementById("homeQuickSunanBtn");
          if (btn) btn.click();
        }
      };
    }
    return {
      kicker: "رحلتك اليومية • أتممت يومك بحمد الله ✓",
      title: "أكملت مساراتك الخمسة اليوم",
      sub: "تقبّل الله طاعتك — يمكنك تصفّح المحتوى اليومي الموثّق.",
      src: "المصدر: ملفات المحتوى الموثّق المحلية في التطبيق",
      btn: "افتح المحتوى اليومي ←",
      action: () => {
        if (typeof window.__minhajOpenDailyContent === "function") window.__minhajOpenDailyContent();
      }
    };
  }

  function renderJourneyCard(st, completed, rPrayers, rQuran, rTwoMin, rTasbih, rSunan) {
    const card = document.getElementById("mdJourneyCard");
    if (!card) return;
    const step = pickNextJourneyStep(st, rPrayers, rQuran, rTwoMin, rTasbih, rSunan);
    activeJourneyAction = step.action;
    const kEl = document.getElementById("mdJourneyKicker");
    const pEl = document.getElementById("mdJourneyProg");
    const tEl = document.getElementById("mdJourneyTitle");
    const sEl = document.getElementById("mdJourneySub");
    const srcEl = document.getElementById("mdJourneySrc");
    const btnEl = document.getElementById("mdJourneyActionBtn");
    if (kEl) kEl.textContent = step.kicker;
    if (pEl) pEl.textContent = toAr(completed) + " / ٥";
    if (tEl) tEl.textContent = step.title;
    if (sEl) sEl.textContent = step.sub;
    if (srcEl) srcEl.textContent = step.src || "";
    if (btnEl) btnEl.textContent = step.btn;
    card.classList.toggle("is-complete", completed >= 5);
  }

  function refreshMyDay() {
    const card = document.getElementById("myDayCard");
    if (!card) return null;

    const st = readStateReadOnly();
    const todayKey = localDateKey(new Date());

    const archToday = readTodayArchiveEntry(todayKey);
    // Fixed order ALWAYS: 1. Prayers -> 2. Quran -> 3. Two-Min Path -> 4. Tasbih -> 5. Sunan
    const rPrayers = computePrayers(st, todayKey, archToday);
    const rQuran   = computeQuran(st, todayKey, archToday);
    const rTwoMin  = computeTwoMin(st, todayKey, archToday);
    const rTasbih  = computeTasbih(st, todayKey, archToday);
    const rSunan   = computeSunan(st, todayKey, archToday);

    applyRow("mdRowPrayers", "mdStatusPrayers", rPrayers);
    applyRow("mdRowQuran",   "mdStatusQuran",   rQuran);
    applyRow("mdRowTwoMin",  "mdStatusTwoMin",  rTwoMin);
    applyRow("mdRowTasbih",  "mdStatusTasbih",  rTasbih);
    applyRow("mdRowSunan",   "mdStatusSunan",   rSunan);

    const results = [rPrayers, rQuran, rTwoMin, rTasbih, rSunan];
    const completed = results.filter((r) => r.status === "done").length;

    const sumEl = document.getElementById("myDaySummary");
    if (sumEl) {
      sumEl.textContent = "خلصت " + toAr(completed) + " من ٥";
      sumEl.classList.toggle("has-done", completed > 0);
    }
    for (let i = 0; i < 5; i++) {
      const seg = document.getElementById("mdSeg" + i);
      if (seg) seg.classList.toggle("on", i < completed);
    }

    renderJourneyCard(st, completed, rPrayers, rQuran, rTwoMin, rTasbih, rSunan);
    try { if (typeof window.__minhajUpdateReadingRing === "function") window.__minhajUpdateReadingRing(rQuran.curPage, rQuran.khPct); } catch (_) {}

    return { todayKey, completed, total: 5, items: { prayers: rPrayers, quran: rQuran, twoMin: rTwoMin, tasbih: rTasbih, sunan: rSunan } };
  }

  function wireNavigation() {
    const bind = (id, fn) => {
      const el = document.getElementById(id);
      if (el) el.addEventListener("click", fn);
    };
    bind("mdRowPrayers", () => {
      const nav = document.getElementById("navTabPrayer") || document.querySelector('.nav-item[data-tab="viewPrayer"]');
      if (nav) nav.click();
    });
    bind("mdRowQuran", () => {
      const nav = document.getElementById("navTabQuran") || document.querySelector('.nav-item[data-tab="viewQuran"]');
      if (nav) nav.click();
    });
    bind("mdRowTwoMin", () => {
      if (window.__minhajTwoMin && typeof window.__minhajTwoMin.open === "function") {
        window.__minhajTwoMin.open();
      }
    });
    bind("mdRowTasbih", () => {
      const btn = document.getElementById("qaTasbihBtn");
      if (btn) btn.click();
    });
    bind("mdRowSunan", () => {
      const btn = document.getElementById("homeQuickSunanBtn");
      if (btn) btn.click();
    });
    bind("mdJourneyActionBtn", () => {
      if (typeof activeJourneyAction === "function") activeJourneyAction();
    });
  }

  function boot() {
    wireNavigation();
    refreshMyDay();

    // Keep live on state changes, tab switches, return from mushaf, or midnight rollover
    window.addEventListener("minhaj:state-saved", refreshMyDay);
    window.addEventListener("minhaj:newday", refreshMyDay);
    window.addEventListener("pageshow", refreshMyDay);
    window.addEventListener("focus", refreshMyDay);
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "visible") refreshMyDay();
    });
    window.addEventListener("storage", (ev) => {
      if (!ev || !ev.key || ev.key === "minhaj_super_v2" || ev.key === "minhaj_qcf4_last_page_v1" || ev.key === "minhaj_khatmah_pages_v1" || ev.key === "minhaj_family_reading_v1" || ev.key === "minhaj_nt_logs_v1" || ev.key === "minhaj_qudsi_sunan_v54_3") {
        refreshMyDay();
      }
    });
    const navHome = document.getElementById("navTabHome");
    if (navHome) navHome.addEventListener("click", () => setTimeout(refreshMyDay, 30));

    window.__minhajMyDay = {
      refresh: refreshMyDay
    };
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
  else boot();
})();
