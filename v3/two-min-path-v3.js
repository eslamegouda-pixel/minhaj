/* ==========================================================================
   مِنْهاج v3 — المرحلة ٨: مسار الدقيقتين (روتين يومي قصير — ٤ خطوات)
   - ١٠٠٪ من المحتوى الموجود في التطبيق (المصحف المدمج، DECKS، SUNAN_GROUPS)
   - اختيار يومي ثابت لكل المستخدمين مبني على تاريخ اليوم YYYY-MM-DD كبذرة
   - كتابة واحدة فقط على state.twoMinPath عبر window.__minhajBridge
   ========================================================================== */
(function () {
  "use strict";

  const AR_DIGITS = "٠١٢٣٤٥٦٧٨٩";
  const ADHKAR_DECK_IDS = ["adhkar_morning", "adhkar_evening", "adhkar_sleep"];
  const DUA_DECK_IDS = ["karb", "shifa", "shukr", "rizq", "tawfeeq", "maghfira"];
  const CURATED_DAILY_AYAHS = [
    [39,53], [2,152], [1,6], [2,153], [16,114], [9,51], [25,71], [51,58], [16,128], [64,11], [6,54], [2,186],
    [2,2], [3,200], [2,172], [11,123], [54,54], [29,60], [3,92], [31,18], [21,107], [13,28], [17,9], [39,10],
    [93,11], [64,13], [29,62], [31,22], [35,27], [42,19], [33,41], [29,69], [94,6], [34,39], [33,3], [42,27],
    [33,70], [50,6], [11,90], [33,56], [11,6], [11,115], [17,23], [3,190], [35,15], [54,55], [1,5], [4,110],
    [7,55], [6,59], [10,62], [41,34], [3,2], [2,261], [82,7], [2,115], [35,2], [7,205], [30,22], [48,4],
    [55,60], [3,6], [3,27], [2,164], [23,118], [29,45], [2,22], [31,17], [3,173], [3,189], [3,134], [6,95],
    [10,57], [73,8], [3,18], [2,45], [4,40], [4,87], [14,32], [6,101], [3,8], [1,2], [6,73], [3,139],
    [4,58], [4,132], [16,67], [10,6], [8,29], [16,97], [6,97], [25,54], [6,160], [5,120], [22,64], [10,61],
    [16,18], [25,58], [7,54], [30,20], [13,4], [15,99], [27,64], [13,2], [19,96], [8,2], [10,5], [30,48],
    [16,5], [17,80], [42,12], [13,11], [110,3], [14,40], [11,56], [33,45], [16,66], [20,8], [50,11], [14,33],
    [3,31], [16,90], [13,8], [33,47], [16,80], [23,116], [51,22], [15,19], [18,10], [49,13], [16,16], [41,35],
    [16,81], [24,44], [53,48], [15,21], [25,63], [59,24], [16,69], [64,16], [17,70], [24,45], [67,15], [16,10],
    [49,10], [4,124], [16,78], [73,10], [18,30], [25,2], [16,12], [30,21], [7,29], [17,12], [87,14], [22,78],
    [27,88], [16,15], [59,22], [7,180], [20,114], [94,1], [23,78], [28,88], [16,50], [2,163], [11,114], [25,1],
    [94,5], [28,24], [30,54], [18,107], [6,103], [13,15], [26,78], [103,3], [28,84], [31,27], [18,109], [7,199],
    [15,98], [27,61], [29,58], [39,62], [20,6], [10,58], [16,13], [31,20], [30,23], [40,62], [21,19], [10,107],
    [16,49], [33,43], [31,31], [41,31], [21,32], [14,41], [16,125], [35,11], [32,7], [42,29], [22,61], [15,49],
    [17,111], [39,46], [32,9], [43,9], [22,62], [17,110], [20,14], [40,19], [32,27], [45,37], [23,18], [20,5],
    [20,50], [42,32], [35,12], [65,3], [24,42], [22,65], [21,20], [47,17], [39,6], [67,1], [25,47], [25,48],
    [21,33], [49,18], [40,61], [73,9], [25,61], [27,19], [22,77], [50,16], [42,36], [26,80], [28,73], [24,36],
    [57,4], [43,12], [26,81], [30,46], [24,41], [58,7], [45,12], [26,88], [34,2], [25,74], [58,11], [46,15],
    [26,89], [35,28], [27,59], [64,4], [51,48], [29,61], [35,30], [27,62], [64,18], [67,23], [30,25], [35,34],
    [28,68], [65,12], [93,4], [30,26], [35,41], [28,70], [71,16], [99,7], [31,10], [39,9], [30,17], [96,1],
    [31,28], [39,38], [30,18], [31,30], [42,23], [32,4], [32,5], [42,28], [34,1], [35,16], [42,43], [35,1],
    [36,33], [49,12], [35,3], [36,37], [57,9], [36,36], [36,39], [57,21], [36,40], [36,82], [57,28], [36,83],
    [39,36], [67,3], [37,182], [40,15], [67,14], [38,29], [40,67], [71,10], [40,13], [41,53], [40,44], [42,4],
    [40,65], [42,49], [41,30], [42,53], [41,37], [43,11], [43,14], [43,84], [45,36], [45,13], [50,8], [46,14],
    [50,40], [47,7], [51,49], [50,9], [51,55], [51,21], [52,49], [51,56], [54,17], [53,39], [56,96], [53,41],
    [57,1], [53,42], [61,1], [55,20], [62,1], [55,26], [62,10], [55,29], [64,1], [55,78], [76,25], [57,3],
    [87,1], [57,6], [59,18], [59,21], [67,4], [67,24], [67,30], [68,4], [71,11], [71,15], [76,9], [82,6],
    [88,17], [89,28], [93,5], [95,8], [106,4]
  ];
  const TOTAL_STEPS = 4;
  const TIMER_DURATION_SEC = 120;

  function toAr(n) {
    const B = window.__minhajBridge;
    if (B && typeof B.toArabicDigits === "function") return B.toArabicDigits(n);
    return String(n === null || n === undefined ? "" : n).replace(/[0-9]/g, (d) => AR_DIGITS[Number(d)]);
  }

  function escHtml(s) {
    return String(s === null || s === undefined ? "" : s)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function iconSvg(id, cls) {
    return '<svg class="' + (cls || "mh-ic mh-ic-sm") + '" data-icon-id="' + id + '" aria-hidden="true"><use href="#' + id + '"/></svg>';
  }

  function localDateKey(d) {
    const dt = d || new Date();
    return dt.getFullYear() + "-" + String(dt.getMonth() + 1).padStart(2, "0") + "-" + String(dt.getDate()).padStart(2, "0");
  }

  function addDaysToKey(dateKey, deltaDays) {
    const parts = String(dateKey).split("-").map(Number);
    const d = new Date(parts[0], (parts[1] || 1) - 1, (parts[2] || 1) + deltaDays);
    return localDateKey(d);
  }

  // Deterministic 32-bit FNV-1a hash on YYYY-MM-DD + salt -> identical pick for all users on the same day
  function dailyIndex(dateKey, salt, length) {
    if (!length || length <= 0) return 0;
    const str = String(dateKey) + "|" + String(salt);
    let h = 2166136261 >>> 0;
    for (let i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619) >>> 0;
    }
    return (h >>> 0) % length;
  }

  // Day of year (1..365, or 366 in leap years) from YYYY-MM-DD
  function dayOfYearFromKey(dateKey) {
    const parts = String(dateKey).split("-").map(Number);
    const y = parts[0] || 2026;
    const m = (parts[1] || 1) - 1;
    const d = parts[2] || 1;
    const start = Date.UTC(y, 0, 1);
    const cur = Date.UTC(y, m, d);
    return Math.max(1, Math.min(366, Math.floor((cur - start) / 86400000) + 1));
  }

  function annualAyahIndex(dateKey, length) {
    if (!length || length <= 0) return 0;
    const doy = dayOfYearFromKey(dateKey);
    if (doy <= length) return doy - 1;
    // Leap day 366: fixed deterministic pick from the 365-item list
    return dailyIndex(dateKey, "leap366_v1", length);
  }

  function formatDurationAr(totalSec) {
    const sec = Math.max(1, Math.round(Number(totalSec) || 0));
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    if (m === 0) return toAr(s) + " ثانية";
    if (s === 0) return (m === 1 ? "دقيقة واحدة" : (m === 2 ? "دقيقتان" : toAr(m) + " دقائق"));
    return toAr(m) + " د " + toAr(s) + " ث";
  }

  function formatCountdownAr(sec) {
    const cl = Math.max(0, Math.floor(Number(sec) || 0));
    const m = Math.floor(cl / 60);
    const s = cl % 60;
    return toAr(m) + ":" + toAr(String(s).padStart(2, "0"));
  }

  // ==================== SINGLE-PLACE STATE & STREAK ====================
  function ensureTwoMinState() {
    const B = window.__minhajBridge;
    if (!B || typeof B.getState !== "function") {
      return { completedDates: {}, streak: 0, bestStreak: 0, timerEnabled: false };
    }
    const st = B.getState();
    if (!st.twoMinPath || typeof st.twoMinPath !== "object") {
      st.twoMinPath = { completedDates: {}, streak: 0, bestStreak: 0, timerEnabled: false };
    }
    if (!st.twoMinPath.completedDates || typeof st.twoMinPath.completedDates !== "object") {
      st.twoMinPath.completedDates = {};
    }
    if (typeof st.twoMinPath.timerEnabled !== "boolean") {
      st.twoMinPath.timerEnabled = false;
    }
    if (!Array.isArray(st.twoMinPath.favoriteAyahs)) {
      st.twoMinPath.favoriteAyahs = [];
    }
    recomputeStreaksInPlace(st.twoMinPath);
    return st.twoMinPath;
  }

  function recomputeStreaksInPlace(tm) {
    const dates = Object.keys(tm.completedDates || {}).filter((k) => /^\d{4}-\d{2}-\d{2}$/.test(k) && tm.completedDates[k]).sort();
    // 1. Compute longest streak across all recorded dates
    let best = 0;
    let run = 0;
    let prev = null;
    for (let i = 0; i < dates.length; i++) {
      const cur = dates[i];
      if (prev && addDaysToKey(prev, 1) === cur) run += 1;
      else run = 1;
      if (run > best) best = run;
      prev = cur;
    }
    // 2. Compute current active streak (anchored on today if done today, else yesterday)
    const today = localDateKey(new Date());
    const yesterday = addDaysToKey(today, -1);
    let current = 0;
    let cursor = tm.completedDates[today] ? today : (tm.completedDates[yesterday] ? yesterday : null);
    while (cursor && tm.completedDates[cursor]) {
      current += 1;
      cursor = addDaysToKey(cursor, -1);
    }
    tm.streak = current;
    tm.bestStreak = Math.max(best, Number(tm.bestStreak) || 0, current);
  }

  function persistTwoMinState() {
    const B = window.__minhajBridge;
    if (B && typeof B.saveState === "function") B.saveState();
  }

  // ==================== BUILD DAILY 4-STEP CONTENT (100% EXISTING APP DATA) ====================
  let cachedDayKey = "";
  let cachedDailyContent = null;

  async function buildDailyContent(dateKey) {
    if (cachedDailyContent && cachedDayKey === dateKey) return cachedDailyContent;
    const B = window.__minhajBridge;

    // 1) Ayah from curated standalone reference list, loaded verbatim from embedded Quran DB
    let dailyAyah = null;
    if (B && typeof B.loadEmbeddedQuran === "function" && CURATED_DAILY_AYAHS.length) {
      try {
        const db = await B.loadEmbeddedQuran();
        const surahNames = new Map();
        (db.s || []).forEach((s) => surahNames.set(Number(s[0]), s[1]));
        const chosen = CURATED_DAILY_AYAHS[annualAyahIndex(dateKey, CURATED_DAILY_AYAHS.length)];
        const targetS = chosen[0];
        const targetA = chosen[1];
        const startPages = (B && typeof B.getSurahStartPages === "function") ? B.getSurahStartPages() : null;
        const startPg = (startPages && startPages[targetS - 1]) ? startPages[targetS - 1] : 1;
        for (let pg = startPg; pg <= 604 && !dailyAyah; pg++) {
          const ayahs = db.p[pg - 1] && db.p[pg - 1][1];
          if (!Array.isArray(ayahs)) continue;
          for (let j = 0; j < ayahs.length; j++) {
            const v = ayahs[j];
            if (v[0] > targetS) { pg = 605; break; }
            if (v[0] === targetS && v[1] === targetA) {
              const words = [];
              for (let wi = 0; wi < v[5].length; wi++) {
                if (v[5][wi][2] !== 1) words.push(v[5][wi][1]);
              }
              dailyAyah = {
                surahNum: v[0],
                ayahNum: v[1],
                globalId: v[2],
                surahName: surahNames.get(v[0]) || ("سورة " + toAr(v[0])),
                text: words.join(" ")
              };
              break;
            }
          }
        }
      } catch (_) {}
    }

    // 2) Dhikr from existing DECKS (adhkar_morning / adhkar_evening / adhkar_sleep — short non-surah adhkar)
    const allDecks = (B && typeof B.getDecks === "function") ? B.getDecks() : [];
    const dhikrPool = [];
    const seenDhikr = new Set();
    ADHKAR_DECK_IDS.forEach((did) => {
      const deck = allDecks.find((d) => d.id === did);
      if (!deck || !Array.isArray(deck.items)) return;
      deck.items.forEach((it) => {
        const txt = String(it.text || "").trim();
        if (!txt || txt.length > 260 || txt.startsWith("﴿") || txt.startsWith("بِسْمِ اللَّهِ الرَّحْمَنِ")) return;
        if (seenDhikr.has(txt)) return;
        seenDhikr.add(txt);
        dhikrPool.push({
          title: it.title || deck.title,
          deckTitle: deck.title,
          text: txt,
          target: Number(it.target) || 1,
          ref: it.ref || ""
        });
      });
    });
    const dailyDhikr = dhikrPool.length ? dhikrPool[dailyIndex(dateKey, "dhikr_v1", dhikrPool.length)] : null;

    // 3) Sunnah from the 14 verified active items in SUNAN_GROUPS (exact grade + source + link)
    const sunanGroups = (window.__minhajSunan && typeof window.__minhajSunan.getGroups === "function")
      ? window.__minhajSunan.getGroups()
      : [];
    const sunnahPool = [];
    sunanGroups.forEach((g) => {
      (g.items || []).forEach((it) => {
        if (!it.needsReview) sunnahPool.push({ groupTitle: g.title, item: it });
      });
    });
    const dailySunnah = sunnahPool.length ? sunnahPool[dailyIndex(dateKey, "sunnah_v1", sunnahPool.length)] : null;

    // 4) Short Dua from existing authentic dua DECKS (karb, shifa, shukr, rizq, tawfeeq, maghfira)
    const duaPool = [];
    const seenDua = new Set();
    DUA_DECK_IDS.forEach((did) => {
      const deck = allDecks.find((d) => d.id === did);
      if (!deck || !Array.isArray(deck.items)) return;
      deck.items.forEach((it) => {
        const txt = String(it.text || "").trim();
        if (!txt || txt.length > 220) return;
        if (seenDua.has(txt)) return;
        seenDua.add(txt);
        duaPool.push({
          title: it.title || deck.title,
          deckTitle: deck.title,
          text: txt,
          ref: it.ref || ""
        });
      });
    });
    const dailyDua = duaPool.length ? duaPool[dailyIndex(dateKey, "dua_v1", duaPool.length)] : null;

    cachedDayKey = dateKey;
    cachedDailyContent = { dateKey, ayah: dailyAyah, dhikr: dailyDhikr, sunnah: dailySunnah, dua: dailyDua };
    return cachedDailyContent;
  }

  // ==================== OVERLAY UI & SESSION FLOW ====================
  let uiBuilt = false;
  let stepIdx = 0; // 0..3 = steps, 4 = done screen
  let startedAtMs = 0;
  let skippedCount = 0;
  let timerInterval = null;
  let timerLeftSec = TIMER_DURATION_SEC;
  let dailyData = null;
  const stepAudio = new Audio();
  stepAudio.preload = "auto";
  let isAudioPlaying = false;

  function stopStepAudio() {
    isAudioPlaying = false;
    try { stepAudio.pause(); } catch (_) {}
    const btn = document.getElementById("tmPlayAyahBtn");
    if (btn) {
      btn.classList.remove("playing");
      btn.innerHTML = iconSvg("ic-play") + "<span>اسمعها</span>";
    }
  }
  stepAudio.addEventListener("ended", stopStepAudio);
  stepAudio.addEventListener("error", () => {
    stopStepAudio();
    const B = window.__minhajBridge;
    if (B && typeof B.showToast === "function") B.showToast("تعذّر تشغيل التلاوة — المسار يعمل أوفلاين بدون صوت");
  });

  function stopCountdownTimer() {
    if (timerInterval) { clearInterval(timerInterval); timerInterval = null; }
  }

  function syncTimerUI() {
    const tm = ensureTwoMinState();
    const toggleBtn = document.getElementById("tmTimerToggleBtn");
    const badge = document.getElementById("tmTimerBadge");
    if (toggleBtn) {
      toggleBtn.classList.toggle("timer-on", !!tm.timerEnabled);
      toggleBtn.setAttribute("aria-pressed", tm.timerEnabled ? "true" : "false");
      toggleBtn.innerHTML = iconSvg("ic-timer") + "<span>" + (tm.timerEnabled ? "المؤقت ✓" : "مؤقت ٢ د") + "</span>";
    }
    if (badge) {
      badge.classList.toggle("show", !!tm.timerEnabled && stepIdx < TOTAL_STEPS);
      badge.textContent = formatCountdownAr(timerLeftSec);
    }
  }

  function startCountdownIfEnabled() {
    stopCountdownTimer();
    const tm = ensureTwoMinState();
    syncTimerUI();
    if (!tm.timerEnabled || stepIdx >= TOTAL_STEPS) return;
    timerInterval = setInterval(() => {
      timerLeftSec = Math.max(0, timerLeftSec - 1);
      syncTimerUI();
      if (timerLeftSec <= 0) stopCountdownTimer();
    }, 1000);
  }

  function ensureOverlayDOM() {
    if (uiBuilt) return;
    uiBuilt = true;
    const ov = document.createElement("div");
    ov.id = "twoMinOverlay";
    ov.className = "tm-overlay";
    ov.setAttribute("role", "dialog");
    ov.setAttribute("aria-modal", "true");
    ov.setAttribute("aria-label", "مسار الدقيقتين");
    ov.innerHTML =
      '<div class="tm-top-bar">' +
        '<button type="button" class="tm-top-btn" id="closeTwoMinBtn" aria-label="إغلاق">→ رجوع</button>' +
        '<h2 class="tm-top-title">مسار الدقيقتين</h2>' +
        '<button type="button" class="tm-top-btn" id="tmTimerToggleBtn" aria-pressed="false">' + iconSvg("ic-timer") + '<span>مؤقت ٢ د</span></button>' +
      '</div>' +
      '<div class="tm-progress-strip" id="tmProgressStrip">' +
        '<div class="tm-prog-row">' +
          '<span class="tm-step-badge" id="tmStepProgressText">١ من ٤</span>' +
          '<span class="tm-timer-badge" id="tmTimerBadge" aria-live="off">٢:٠٠</span>' +
        '</div>' +
        '<div class="tm-step-dots" id="tmStepDots">' +
          '<span class="tm-dot" data-dot="0"></span>' +
          '<span class="tm-dot" data-dot="1"></span>' +
          '<span class="tm-dot" data-dot="2"></span>' +
          '<span class="tm-dot" data-dot="3"></span>' +
        '</div>' +
      '</div>' +
      '<div class="tm-stage" id="tmStageBody"></div>' +
      '<div class="tm-footer" id="tmFooterBar">' +
        '<button type="button" class="tm-next-btn" id="tmNextBtn">التالي</button>' +
        '<button type="button" class="tm-skip-btn" id="tmSkipBtn">تخطّي</button>' +
      '</div>';
    document.body.appendChild(ov);

    document.getElementById("closeTwoMinBtn")?.addEventListener("click", closeTwoMinPath);
    document.getElementById("tmTimerToggleBtn")?.addEventListener("click", () => {
      const tm = ensureTwoMinState();
      tm.timerEnabled = !tm.timerEnabled;
      persistTwoMinState();
      if (tm.timerEnabled && timerLeftSec <= 0) timerLeftSec = TIMER_DURATION_SEC;
      startCountdownIfEnabled();
    });
    document.getElementById("tmNextBtn")?.addEventListener("click", () => advanceStep(false));
    document.getElementById("tmSkipBtn")?.addEventListener("click", () => advanceStep(true));
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && ov.classList.contains("open")) closeTwoMinPath();
    });
  }

  function renderCurrentStep() {
    const stage = document.getElementById("tmStageBody");
    const progText = document.getElementById("tmStepProgressText");
    const footer = document.getElementById("tmFooterBar");
    const nextBtn = document.getElementById("tmNextBtn");
    const skipBtn = document.getElementById("tmSkipBtn");
    if (!stage || !dailyData) return;

    stopStepAudio();

    document.querySelectorAll("#tmStepDots .tm-dot").forEach((dot) => {
      const idx = Number(dot.getAttribute("data-dot"));
      dot.classList.toggle("done", idx < stepIdx);
      dot.classList.toggle("active", idx === stepIdx);
    });

    if (stepIdx >= TOTAL_STEPS) {
      // Completion screen
      stopCountdownTimer();
      const elapsedSec = Math.max(1, Math.round((Date.now() - startedAtMs) / 1000));
      const todayKey = dailyData.dateKey || localDateKey(new Date());
      const tm = ensureTwoMinState();
      tm.completedDates[todayKey] = { at: Date.now(), elapsedSec, skipped: skippedCount };
      recomputeStreaksInPlace(tm);
      persistTwoMinState();
      syncHomeCardUI();
      syncTimerUI();

      if (progText) progText.textContent = "اكتمل المسار ✓";
      if (footer) footer.style.display = "none";

      stage.innerHTML =
        '<div class="tm-done-card" id="tmDoneCard">' +
          '<div class="tm-done-ic">' + iconSvg("ic-check-circle", "mh-ic") + '</div>' +
          '<div class="tm-done-title" id="tmDoneTitle">خلصت مسار اليوم</div>' +
          '<div class="tm-done-sub">تقبّل الله طاعتك — استغرقت <strong id="tmElapsedLabel">' + formatDurationAr(elapsedSec) + '</strong> في روتين اليوم.</div>' +
          '<div class="tm-done-kpis">' +
            '<div class="tm-done-kpi"><div class="tm-done-kpi-v" id="tmDoneTimeVal">' + formatDurationAr(elapsedSec) + '</div><div class="tm-done-kpi-k">الوقت الفعلي</div></div>' +
            '<div class="tm-done-kpi"><div class="tm-done-kpi-v" id="tmDoneStreakVal">' + toAr(tm.streak) + '</div><div class="tm-done-kpi-k">سلسلة الأيام</div></div>' +
            '<div class="tm-done-kpi"><div class="tm-done-kpi-v" id="tmDoneBestVal">' + toAr(tm.bestStreak) + '</div><div class="tm-done-kpi-k">أطول سلسلة</div></div>' +
          '</div>' +
          '<button type="button" class="tm-next-btn" id="tmDoneCloseBtn" style="width:100%;margin-top:6px;">العودة للرئيسية</button>' +
        '</div>';
      const doneBtn = document.getElementById("tmDoneCloseBtn");
      if (doneBtn) doneBtn.addEventListener("click", closeTwoMinPath);
      return;
    }

    if (footer) footer.style.display = "grid";
    if (progText) progText.textContent = toAr(stepIdx + 1) + " من " + toAr(TOTAL_STEPS);
    if (nextBtn) nextBtn.textContent = stepIdx === TOTAL_STEPS - 1 ? "إنهاء المسار ✓" : "التالي ←";
    if (skipBtn) skipBtn.textContent = "تخطّي";
    syncTimerUI();

    if (stepIdx === 0) {
      // STEP 1: AYAH + «احفظ الآية» + COMPACT FAVORITES LIST
      const a = dailyData.ayah;
      const tm = ensureTwoMinState();
      const isFav = !!(a && tm.favoriteAyahs.some((f) => Number(f.surahNum) === Number(a.surahNum) && Number(f.ayahNum) === Number(a.ayahNum)));
      const favCnt = tm.favoriteAyahs.length;

      stage.innerHTML =
        '<div class="tm-step-card" id="tmStepAyah">' +
          '<span class="tm-step-kind">' + iconSvg("ic-mushaf") + '<span>آية اليوم</span></span>' +
          '<div class="tm-step-title">' + escHtml(a ? (a.surahName + " • آية " + toAr(a.ayahNum)) : "آية من كتاب الله") + '</div>' +
          '<div class="tm-quran-text" id="tmAyahText">' + escHtml(a ? a.text : "") + (a ? (' ﴿' + toAr(a.ayahNum) + '﴾') : '') + '</div>' +
          '<div class="tm-ayah-actions">' +
            '<button type="button" class="tm-audio-btn" id="tmPlayAyahBtn">' + iconSvg("ic-play") + '<span>اسمعها</span></button>' +
            '<button type="button" class="tm-fav-btn ' + (isFav ? "saved" : "") + '" id="tmFavAyahBtn" aria-pressed="' + isFav + '">' + iconSvg(isFav ? "ic-check-circle" : "ic-star") + '<span>' + (isFav ? "محفوظة ✓" : "احفظ الآية") + '</span></button>' +
            '<button type="button" class="tm-fav-list-btn" id="tmFavListBtn" aria-expanded="false" aria-controls="tmFavListPanel">' + iconSvg("ic-bookmark") + '<span>المحفوظات (<span id="tmFavCountVal">' + toAr(favCnt) + '</span>)</span></button>' +
          '</div>' +
          '<div class="tm-fav-panel" id="tmFavListPanel" role="region" aria-label="الآيات المحفوظة"></div>' +
        '</div>';

      const playBtn = document.getElementById("tmPlayAyahBtn");
      if (playBtn && a) {
        playBtn.addEventListener("click", () => {
          if (isAudioPlaying) { stopStepAudio(); return; }
          const B = window.__minhajBridge;
          const rec = (document.getElementById("tfReciter") && document.getElementById("tfReciter").value) || "ar.alafasy";
          const url = (B && typeof B.getDirectAyahAudioUrl === "function") ? B.getDirectAyahAudioUrl(rec, a.globalId) : "";
          if (!url) return;
          isAudioPlaying = true;
          playBtn.classList.add("playing");
          playBtn.innerHTML = iconSvg("ic-pause") + "<span>إيقاف التلاوة</span>";
          stepAudio.src = url;
          stepAudio.play().catch(() => {
            stopStepAudio();
            if (B && typeof B.showToast === "function") B.showToast("تعذّر تشغيل التلاوة — يعمل المسار أوفلاين بدون صوت");
          });
        });
      }

      function renderFavPanel() {
        const panel = document.getElementById("tmFavListPanel");
        const cntEl = document.getElementById("tmFavCountVal");
        const curTm = ensureTwoMinState();
        if (cntEl) cntEl.textContent = toAr(curTm.favoriteAyahs.length);
        if (!panel || !panel.classList.contains("open")) return;
        if (!curTm.favoriteAyahs.length) {
          panel.innerHTML = '<div class="tm-fav-empty">مفيش آيات محفوظة لسه — اضغط «احفظ الآية» لإضافتها هنا.</div>';
          return;
        }
        panel.innerHTML = curTm.favoriteAyahs.map((f, idxF) =>
          '<div class="tm-fav-item" id="tmFavItem_' + f.surahNum + '_' + f.ayahNum + '">' +
            '<div class="tm-fav-item-top">' +
              '<span class="tm-fav-ref">' + escHtml(f.surahName) + ' • آية ' + toAr(f.ayahNum) + '</span>' +
              '<button type="button" class="tm-fav-del" data-fav-del="' + idxF + '" aria-label="حذف من المحفوظات">✕</button>' +
            '</div>' +
            '<div class="tm-fav-txt">' + escHtml(f.text || "") + ' ﴿' + toAr(f.ayahNum) + '﴾</div>' +
          '</div>'
        ).join("");
        panel.querySelectorAll("[data-fav-del]").forEach((delBtn) => {
          delBtn.addEventListener("click", () => {
            const delIdx = Number(delBtn.getAttribute("data-fav-del"));
            const stTm = ensureTwoMinState();
            if (delIdx >= 0 && delIdx < stTm.favoriteAyahs.length) {
              stTm.favoriteAyahs.splice(delIdx, 1);
              persistTwoMinState();
              syncFavBtnState();
              renderFavPanel();
            }
          });
        });
      }

      function syncFavBtnState() {
        const fb = document.getElementById("tmFavAyahBtn");
        const cntEl = document.getElementById("tmFavCountVal");
        const curTm = ensureTwoMinState();
        if (cntEl) cntEl.textContent = toAr(curTm.favoriteAyahs.length);
        if (!fb || !a) return;
        const on = curTm.favoriteAyahs.some((f) => Number(f.surahNum) === Number(a.surahNum) && Number(f.ayahNum) === Number(a.ayahNum));
        fb.classList.toggle("saved", on);
        fb.setAttribute("aria-pressed", String(on));
        fb.innerHTML = iconSvg(on ? "ic-check-circle" : "ic-star") + "<span>" + (on ? "محفوظة ✓" : "احفظ الآية") + "</span>";
      }

      const favBtn = document.getElementById("tmFavAyahBtn");
      if (favBtn && a) {
        favBtn.addEventListener("click", () => {
          const curTm = ensureTwoMinState();
          const exIdx = curTm.favoriteAyahs.findIndex((f) => Number(f.surahNum) === Number(a.surahNum) && Number(f.ayahNum) === Number(a.ayahNum));
          const B = window.__minhajBridge;
          if (exIdx >= 0) {
            curTm.favoriteAyahs.splice(exIdx, 1);
            if (B && typeof B.showToast === "function") B.showToast("تمت إزالة الآية من المحفوظات");
          } else {
            curTm.favoriteAyahs.unshift({
              surahNum: a.surahNum,
              ayahNum: a.ayahNum,
              globalId: a.globalId,
              surahName: a.surahName,
              text: a.text,
              savedAt: Date.now()
            });
            if (B && typeof B.showToast === "function") B.showToast("تم حفظ الآية في مفضلة مسار الدقيقتين ★");
          }
          persistTwoMinState();
          syncFavBtnState();
          renderFavPanel();
        });
      }

      const favListBtn = document.getElementById("tmFavListBtn");
      const favPanel = document.getElementById("tmFavListPanel");
      if (favListBtn && favPanel) {
        favListBtn.addEventListener("click", () => {
          const opened = favPanel.classList.toggle("open");
          favListBtn.setAttribute("aria-expanded", String(opened));
          renderFavPanel();
        });
      }
    } else if (stepIdx === 1) {
      // STEP 2: DHIKR
      const d = dailyData.dhikr;
      stage.innerHTML =
        '<div class="tm-step-card" id="tmStepDhikr">' +
          '<span class="tm-step-kind">' + iconSvg("ic-tasbih") + '<span>ذكر اليوم</span></span>' +
          '<div class="tm-step-title">' + escHtml(d ? d.title : "ذكر من الأذكار") + (d && d.target > 1 ? (' • ' + toAr(d.target) + ' مرات') : '') + '</div>' +
          '<div class="tm-body-text" id="tmDhikrText">' + escHtml(d ? d.text : "") + '</div>' +
          (d && d.ref ? ('<div class="tm-ref-line">' + escHtml(d.ref) + '</div>') : (d ? ('<div class="tm-ref-line">' + escHtml(d.deckTitle) + '</div>') : '')) +
        '</div>';
    } else if (stepIdx === 2) {
      // STEP 3: SUNNAH (with exact Stage 6.1 grade badge, source & link)
      const sWrap = dailyData.sunnah;
      const it = sWrap ? sWrap.item : null;
      const validHadiths = (it && Array.isArray(it.hadiths)) ? it.hadiths.filter((h) => h && (h.grade === "صحيح" || h.grade === "حسن")) : [];
      const primary = validHadiths.find((h) => h.grade === "صحيح") || validHadiths[0] || null;
      let gradeHtml = "";
      if (primary) {
        const cls = primary.grade === "حسن" ? " grade-hasan" : "";
        gradeHtml =
          '<a class="sunan-grade-link' + cls + '" id="tmSunnahGradeLink" href="' + escHtml(primary.url) + '" target="_blank" rel="noopener noreferrer">' +
            '<span class="sunan-grade-tag">' + escHtml(primary.grade) + '</span>' +
            '<span class="sunan-src-txt">' + escHtml(primary.collection) + ' ' + toAr(primary.number) + '</span>' +
            '<span class="sunan-ext-arrow" aria-hidden="true">↗</span>' +
          '</a>';
      }
      stage.innerHTML =
        '<div class="tm-step-card" id="tmStepSunnah">' +
          '<span class="tm-step-kind">' + iconSvg("ic-leaf") + '<span>سنة اليوم</span></span>' +
          '<div class="tm-step-title" id="tmSunnahTitle">' + escHtml(it ? it.title : "") + '</div>' +
          '<div class="tm-body-text" id="tmSunnahHow">' + escHtml(it ? it.how : "") + '</div>' +
          '<div class="tm-sunnah-grade-wrap">' + gradeHtml + '</div>' +
          (it && it.src ? ('<div class="tm-ref-line">' + escHtml(it.src) + '</div>') : '') +
        '</div>';
    } else {
      // STEP 4: DUA
      const u = dailyData.dua;
      stage.innerHTML =
        '<div class="tm-step-card" id="tmStepDua">' +
          '<span class="tm-step-kind">' + iconSvg("ic-heart") + '<span>دعاء اليوم</span></span>' +
          '<div class="tm-step-title">' + escHtml(u ? u.title : "دعاء") + '</div>' +
          '<div class="tm-body-text" id="tmDuaText">' + escHtml(u ? u.text : "") + '</div>' +
          (u && u.ref ? ('<div class="tm-ref-line">' + escHtml(u.ref) + '</div>') : (u ? ('<div class="tm-ref-line">' + escHtml(u.deckTitle) + '</div>') : '')) +
        '</div>';
    }
  }

  function advanceStep(skipped) {
    if (skipped) skippedCount += 1;
    stepIdx += 1;
    renderCurrentStep();
  }

  async function openTwoMinPath() {
    ensureOverlayDOM();
    const todayKey = localDateKey(new Date());
    dailyData = await buildDailyContent(todayKey);
    stepIdx = 0;
    skippedCount = 0;
    startedAtMs = Date.now();
    timerLeftSec = TIMER_DURATION_SEC;
    renderCurrentStep();
    document.getElementById("twoMinOverlay").classList.add("open");
    startCountdownIfEnabled();
  }

  function closeTwoMinPath() {
    stopStepAudio();
    stopCountdownTimer();
    const ov = document.getElementById("twoMinOverlay");
    if (ov) ov.classList.remove("open");
    syncHomeCardUI();
  }

  // ==================== HOME DASHBOARD SYNC ====================
  function syncHomeCardUI() {
    if (window.__minhajMyDay && typeof window.__minhajMyDay.refresh === "function") {
      try { window.__minhajMyDay.refresh(); } catch (_) {}
    }
  }

  function boot() {
    syncHomeCardUI();
    window.addEventListener("minhaj:newday", () => {
      cachedDayKey = "";
      cachedDailyContent = null;
      syncHomeCardUI();
    });

    window.__minhajTwoMin = {
      curatedAyahsCount: CURATED_DAILY_AYAHS.length,
      getCuratedAyahRefs: () => CURATED_DAILY_AYAHS.slice(),
      open: openTwoMinPath,
      close: closeTwoMinPath,
      getDailyContent: (dateKey) => buildDailyContent(dateKey || localDateKey(new Date())),
      getState: () => {
        const tm = ensureTwoMinState();
        const today = localDateKey(new Date());
        return {
          todayKey: today,
          doneToday: !!tm.completedDates[today],
          streak: tm.streak,
          bestStreak: tm.bestStreak,
          timerEnabled: tm.timerEnabled,
          favoriteAyahsCount: tm.favoriteAyahs.length,
          dayOfYear: dayOfYearFromKey(today)
        };
      }
    };
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
  else boot();
})();
