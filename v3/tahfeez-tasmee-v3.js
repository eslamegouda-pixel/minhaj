/* ==========================================================================
   مِنْهاج v3 — المرحلة ٧: محرك التسميع والإخفاء المتدرج
   - قراءة فقط من قاعدة القرآن المدمجة (loadEmbeddedQuran) — صفر تعديل على نص القرآن
   - ٥ درجات إخفاء: ٠٪ -> ٢٥٪ -> ٥٠٪ -> ٧٥٪ -> ١٠٠٪ بتوزيع ثابت (غير عشوائي) لكل آية
   - كتابة واحدة فقط على state.tahfeezTasmee عبر window.__minhajBridge
   ========================================================================== */
(function () {
  "use strict";

  const LEVELS = [0, 25, 50, 75, 100];
  const WAQF_SPLIT_RE = /^([\s\S]*?)(\s*[\u06D6-\u06DC\u06DE\u06E9]+)$/;
  const AR_DIGITS = "٠١٢٣٤٥٦٧٨٩";

  function toAr(n) {
    const B = window.__minhajBridge;
    if (B && typeof B.toArabicDigits === "function") return B.toArabicDigits(n);
    return String(n === null || n === undefined ? "" : n).replace(/[0-9]/g, (d) => AR_DIGITS[Number(d)]);
  }

  function formatArDate(ts) {
    if (!ts) return "لم يبدأ بعد";
    try {
      return toAr(new Intl.DateTimeFormat("ar-EG", { day: "numeric", month: "short" }).format(new Date(Number(ts))));
    } catch (_) {
      const d = new Date(Number(ts));
      return toAr(d.getDate()) + "/" + toAr(d.getMonth() + 1);
    }
  }

  // Deterministic FNV-1a integer hash for fixed, monotonic per-ayah word masking
  function wordPriorityHash(surahNum, ayahNum, wordIdx) {
    let h = 2166136261 >>> 0;
    const parts = [surahNum, ayahNum, wordIdx, (surahNum * 31 + ayahNum * 17 + wordIdx * 13)];
    for (let k = 0; k < parts.length; k++) {
      h ^= (parts[k] >>> 0);
      h = Math.imul(h, 16777619) >>> 0;
    }
    return h >>> 0;
  }

  function getMaskedWordSet(surahNum, ayahNum, wordCount, levelPct) {
    const set = new Set();
    if (levelPct <= 0 || wordCount <= 0) return set;
    if (levelPct >= 100) {
      for (let i = 0; i < wordCount; i++) set.add(i);
      return set;
    }
    const k = Math.max(1, Math.min(wordCount, Math.round((wordCount * levelPct) / 100)));
    const indices = [];
    for (let i = 0; i < wordCount; i++) indices.push(i);
    indices.sort((a, b) => {
      const ha = wordPriorityHash(surahNum, ayahNum, a);
      const hb = wordPriorityHash(surahNum, ayahNum, b);
      return ha !== hb ? (ha - hb) : (a - b);
    });
    for (let i = 0; i < k; i++) set.add(indices[i]);
    return set;
  }

  // Single-place read/write inside core state.tahfeezTasmee
  function ensureTasmeeState() {
    const B = window.__minhajBridge;
    if (!B || typeof B.getState !== "function") return { ranges: {}, audioOn: true };
    const st = B.getState();
    if (!st.tahfeezTasmee || typeof st.tahfeezTasmee !== "object") {
      st.tahfeezTasmee = { ranges: {}, audioOn: true };
    }
    if (!st.tahfeezTasmee.ranges || typeof st.tahfeezTasmee.ranges !== "object") {
      st.tahfeezTasmee.ranges = {};
    }
    if (typeof st.tahfeezTasmee.audioOn !== "boolean") {
      st.tahfeezTasmee.audioOn = true;
    }
    return st.tahfeezTasmee;
  }

  function persistTasmeeState() {
    const B = window.__minhajBridge;
    if (B && typeof B.saveState === "function") B.saveState();
  }

  function rangeKey(surahNum, fromA, toA) {
    return String(surahNum) + ":" + String(fromA) + "-" + String(toA);
  }

  // Module runtime state
  let dbCache = null;
  let surahMetaMap = new Map();
  let currentAyahs = []; // [{ surahNum, num, globalId, words: [rawWordStr...] }]
  let currentLevel = 25;
  let sessionActive = false;
  let audioPlaying = false;
  let audioIdx = 0;
  let helpCount = 0;
  let revealedKeys = new Set(); // "ayahNum:wordIdx"
  let activeMode = "tasmee"; // "tasmee" | "review" | "listen"

  // ===== stage95: Local-Only Spaced Repetition Engine (1 day -> 3 days -> 7 days) =====
  const SRS_STORAGE_KEY = "minhaj_tahfeez_srs_v1";
  const SRS_INTERVALS_DAYS = [1, 3, 7];
  const DAY_MS = 86400000;
  let sessionFlaggedAyahs = new Set(); // "surah:ayah" explicitly marked as mistake
  let sessionHintedAyahs = new Set();  // "surah:ayah" where user revealed a masked word (hint)

  function readSrsStore() {
    try {
      const raw = localStorage.getItem(SRS_STORAGE_KEY);
      if (!raw) return { items: {}, mastered: {} };
      const parsed = JSON.parse(raw);
      return {
        items: (parsed && parsed.items && typeof parsed.items === "object") ? parsed.items : {},
        mastered: (parsed && parsed.mastered && typeof parsed.mastered === "object") ? parsed.mastered : {}
      };
    } catch (_) {
      return { items: {}, mastered: {} };
    }
  }

  function writeSrsStore(store) {
    try { localStorage.setItem(SRS_STORAGE_KEY, JSON.stringify(store)); } catch (_) {}
  }

  function ayahSrsKey(surahNum, ayahNum) {
    return String(Number(surahNum) || 1) + ":" + String(Number(ayahNum) || 1);
  }

  function getSurahTitleByNum(surahNum) {
    const meta = surahMetaMap.get(Number(surahNum));
    if (meta && meta.name) return meta.name;
    const sel = document.getElementById("tfSurah");
    if (sel) {
      const opt = sel.querySelector('option[value="' + surahNum + '"]');
      if (opt) return opt.textContent.replace(/^\d+\.\s*/, "").trim();
    }
    return "سورة " + toAr(surahNum);
  }

  function recordSrsMiss(surahNum, ayahNum, reason) {
    const s = Number(surahNum) || 1, a = Number(ayahNum) || 1;
    const k = ayahSrsKey(s, a);
    const store = readSrsStore();
    const now = Date.now();
    const prev = store.items[k];
    delete store.mastered[k];
    store.items[k] = {
      surahNum: s,
      ayahNum: a,
      surahName: getSurahTitleByNum(s),
      stage: 0, // reset to 1-day interval
      intervalDays: SRS_INTERVALS_DAYS[0],
      dueAt: now + SRS_INTERVALS_DAYS[0] * DAY_MS,
      lastMissedAt: now,
      missCount: ((prev && Number(prev.missCount)) || 0) + (reason === "error" ? 1 : 0),
      hintCount: ((prev && Number(prev.hintCount)) || 0) + (reason === "hint" ? 1 : 0),
      lastReason: reason === "error" ? "error" : "hint"
    };
    writeSrsStore(store);
    renderReviewTodayPane();
    return store.items[k];
  }

  function completeSrsReview(surahNum, ayahNum, passed) {
    const s = Number(surahNum) || 1, a = Number(ayahNum) || 1;
    const k = ayahSrsKey(s, a);
    const store = readSrsStore();
    const item = store.items[k];
    if (!item) return null;
    const now = Date.now();
    if (!passed) {
      return recordSrsMiss(s, a, "error");
    }
    const nextStage = (Number(item.stage) || 0) + 1;
    if (nextStage >= SRS_INTERVALS_DAYS.length) {
      delete store.items[k];
      store.mastered[k] = { surahNum: s, ayahNum: a, surahName: item.surahName || getSurahTitleByNum(s), masteredAt: now };
      writeSrsStore(store);
      renderReviewTodayPane();
      notify("ما شاء الله! أتقنت الآية وأُتمّت مراحل المراجعة (١ ← ٣ ← ٧ أيام) ✓");
      return { mastered: true };
    }
    const nextDays = SRS_INTERVALS_DAYS[nextStage];
    item.stage = nextStage;
    item.intervalDays = nextDays;
    item.dueAt = now + nextDays * DAY_MS;
    item.lastReviewedAt = now;
    writeSrsStore(store);
    renderReviewTodayPane();
    notify("تم جدولة المراجعة القادمة بعد " + toAr(nextDays) + " " + (nextDays === 1 ? "يوم" : "أيام") + " ✓");
    return item;
  }

  function removeSrsItem(surahNum, ayahNum) {
    const k = ayahSrsKey(surahNum, ayahNum);
    const store = readSrsStore();
    delete store.items[k];
    writeSrsStore(store);
    renderReviewTodayPane();
  }

  function getSrsBuckets() {
    const store = readSrsStore();
    const now = Date.now();
    const all = Object.values(store.items || {}).filter((x) => x && x.surahNum && x.ayahNum);
    all.sort((a, b) => (a.dueAt || 0) - (b.dueAt || 0));
    const due = all.filter((x) => (x.dueAt || 0) <= now);
    const upcoming = all.filter((x) => (x.dueAt || 0) > now);
    const masteredCount = Object.keys(store.mastered || {}).length;
    return { due, upcoming, masteredCount, all };
  }

  function formatDueDelta(dueAt) {
    const diff = (Number(dueAt) || 0) - Date.now();
    if (diff <= 0) return "مستحق اليوم";
    const days = Math.max(1, Math.ceil(diff / DAY_MS));
    if (days === 1) return "غدًا (بعد ١ يوم)";
    if (days === 2) return "بعد يومين";
    return "بعد " + toAr(days) + " أيام";
  }

  function openAyahForTasmeeReview(surahNum, ayahNum) {
    const sEl = document.getElementById("tfSurah");
    const fEl = document.getElementById("tfFromAyah");
    const tEl = document.getElementById("tfToAyah");
    if (sEl) sEl.value = String(surahNum);
    if (fEl) fEl.value = String(ayahNum);
    if (tEl) tEl.value = String(ayahNum);
    currentLevel = Math.max(50, currentLevel || 50);
    switchTahfeezMode("tasmee");
    loadRangeAndRender(false).then(() => {
      syncControlsUI();
      notify("جاهز لمراجعة " + getSurahTitleByNum(surahNum) + " — آية " + toAr(ayahNum));
    }).catch(() => {});
  }

  function renderReviewTodayPane() {
    const { due, upcoming, masteredCount } = getSrsBuckets();
    const badge = document.getElementById("tfReviewDueBadge");
    if (badge) {
      badge.textContent = toAr(due.length);
      badge.style.display = due.length > 0 ? "inline-flex" : "none";
    }
    const dueCntEl = document.getElementById("tfSrsDueCount");
    const upCntEl = document.getElementById("tfSrsUpcomingCount");
    const mastCntEl = document.getElementById("tfSrsMasteredCount");
    if (dueCntEl) dueCntEl.textContent = toAr(due.length);
    if (upCntEl) upCntEl.textContent = toAr(upcoming.length);
    if (mastCntEl) mastCntEl.textContent = toAr(masteredCount);

    const startDueBtn = document.getElementById("tfStartDueReviewBtn");
    if (startDueBtn) {
      startDueBtn.style.display = due.length > 0 ? "inline-flex" : "none";
    }

    const dueHost = document.getElementById("tfSrsDueList");
    const upHost = document.getElementById("tfSrsUpcomingList");
    if (!dueHost || !upHost) return;

    function buildCard(it, isDue) {
      const stIdx = Math.max(0, Math.min(SRS_INTERVALS_DAYS.length - 1, Number(it.stage) || 0));
      const daysLbl = SRS_INTERVALS_DAYS[stIdx];
      const stageTxt = "المرحلة " + toAr(stIdx + 1) + "/٣ · " + (daysLbl === 1 ? "١ يوم" : toAr(daysLbl) + " أيام");
      const reasonTxt = it.lastReason === "error" ? "خطأ في التسميع" : "استخدام تلميح";
      const card = document.createElement("article");
      card.className = "tf-srs-item" + (isDue ? " is-due" : "");
      card.innerHTML =
        '<div class="tf-srs-item-top">' +
          '<span class="tf-srs-item-ref">' + (it.surahName || getSurahTitleByNum(it.surahNum)) + ' — آية ' + toAr(it.ayahNum) + '</span>' +
          '<span class="tf-srs-stage-pill">' + stageTxt + '</span>' +
        '</div>' +
        '<div class="tf-srs-item-meta">' + formatDueDelta(it.dueAt) + ' • السبب: ' + reasonTxt + '</div>' +
        '<div class="tf-srs-item-actions">' +
          '<button type="button" class="tf-srs-btn" data-srs-act="practice">تسميع الآية</button>' +
          '<button type="button" class="tf-srs-btn ok" data-srs-act="pass">أتقنتها ✓</button>' +
          '<button type="button" class="tf-srs-btn warn" data-srs-act="miss">أخطأت ↺</button>' +
        '</div>';
      card.querySelector('[data-srs-act="practice"]')?.addEventListener("click", () => openAyahForTasmeeReview(it.surahNum, it.ayahNum));
      card.querySelector('[data-srs-act="pass"]')?.addEventListener("click", () => completeSrsReview(it.surahNum, it.ayahNum, true));
      card.querySelector('[data-srs-act="miss"]')?.addEventListener("click", () => completeSrsReview(it.surahNum, it.ayahNum, false));
      return card;
    }

    dueHost.textContent = "";
    const dueTitle = document.createElement("div");
    dueTitle.className = "tf-srs-sec-title";
    dueTitle.textContent = "المستحق مراجعته اليوم (" + toAr(due.length) + ")";
    dueHost.appendChild(dueTitle);
    if (!due.length) {
      const emp = document.createElement("div");
      emp.className = "tf-srs-empty";
      emp.textContent = upcoming.length
        ? "لا توجد آيات مستحقة هذه اللحظة — جدولك القادم ظاهر بالأسفل."
        : "لا توجد آيات للمراجعة اليوم. أثناء التسميع، أي آية تضغط على كلمة مخفية فيها (تلميح) أو تحدّدها كخطأ (✗) تُجدوَل هنا تلقائيًا (١ ← ٣ ← ٧ أيام).";
      dueHost.appendChild(emp);
    } else {
      due.forEach((it) => dueHost.appendChild(buildCard(it, true)));
    }

    upHost.textContent = "";
    if (upcoming.length) {
      const upTitle = document.createElement("div");
      upTitle.className = "tf-srs-sec-title";
      upTitle.textContent = "مجدول للأيام القادمة (" + toAr(upcoming.length) + ")";
      upHost.appendChild(upTitle);
      upcoming.forEach((it) => upHost.appendChild(buildCard(it, false)));
    }
  }
  const tasmeeAudio = new Audio();
  tasmeeAudio.preload = "auto";

  function notify(msg) {
    const B = window.__minhajBridge;
    if (B && typeof B.showToast === "function") B.showToast(msg);
  }

  async function ensureQuranDB() {
    if (dbCache) return dbCache;
    const B = window.__minhajBridge;
    if (!B || typeof B.loadEmbeddedQuran !== "function") return null;
    dbCache = await B.loadEmbeddedQuran();
    if (dbCache && Array.isArray(dbCache.s)) {
      surahMetaMap.clear();
      dbCache.s.forEach((s) => {
        surahMetaMap.set(Number(s[0]), { number: Number(s[0]), name: s[1], ayahsCount: Number(s[3]) });
      });
    }
    return dbCache;
  }

  function getSelectedRange() {
    const surahSel = document.getElementById("tfSurah");
    const fromEl = document.getElementById("tfFromAyah");
    const toEl = document.getElementById("tfToAyah");
    const sNum = Math.max(1, Math.min(114, Number(surahSel && surahSel.value) || 1));
    const meta = surahMetaMap.get(sNum);
    const maxAyahs = meta ? meta.ayahsCount : 286;
    let fromA = Math.max(1, Math.min(maxAyahs, Number(fromEl && fromEl.value) || 1));
    let toA = Math.max(fromA, Math.min(maxAyahs, Number(toEl && toEl.value) || fromA));
    if (fromEl) { fromEl.max = String(maxAyahs); if (Number(fromEl.value) !== fromA) fromEl.value = String(fromA); }
    if (toEl) { toEl.max = String(maxAyahs); if (Number(toEl.value) !== toA) toEl.value = String(toA); }
    return { surahNum: sNum, fromA, toA, maxAyahs, surahName: meta ? meta.name : ("سورة " + toAr(sNum)) };
  }

  // Strictly READ-ONLY extraction of ayahs from db.p without modifying any word or character
  function extractRangeAyahs(db, surahNum, fromA, toA) {
    const B = window.__minhajBridge;
    const startPages = (B && typeof B.getSurahStartPages === "function") ? B.getSurahStartPages() : null;
    const startPg = (startPages && startPages[surahNum - 1]) ? startPages[surahNum - 1] : 1;
    const out = [];
    for (let pg = startPg; pg <= 604; pg++) {
      let passed = false;
      const pageAyahs = db.p[pg - 1] && db.p[pg - 1][1];
      if (!Array.isArray(pageAyahs)) continue;
      for (let j = 0; j < pageAyahs.length; j++) {
        const v = pageAyahs[j];
        if (v[0] > surahNum) { passed = true; break; }
        if (v[0] === surahNum && v[1] >= fromA && v[1] <= toA) {
          const words = [];
          for (let wIdx = 0; wIdx < v[5].length; wIdx++) {
            const w = v[5][wIdx];
            if (w[2] !== 1) words.push(w[1]);
          }
          out.push({ surahNum: v[0], num: v[1], globalId: v[2], words });
        }
      }
      if (passed) break;
    }
    return out;
  }

  function stopTasmeeAudio() {
    audioPlaying = false;
    try { tasmeeAudio.pause(); } catch (_) {}
    document.querySelectorAll("#tfTasmeeAyahsFlow .tf-ayah-seg.playing").forEach((el) => el.classList.remove("playing"));
    syncStartButtonUI();
  }

  function syncStartButtonUI() {
    const btn = document.getElementById("tfStartTasmeeBtn");
    if (!btn) return;
    if (audioPlaying) {
      btn.textContent = "إيقاف التلاوة";
    } else if (sessionActive) {
      btn.textContent = "إعادة التسميع";
    } else {
      btn.textContent = "ابدأ التسميع";
    }
  }

  function syncControlsUI() {
    const ts = ensureTasmeeState();
    const { fromA, toA, maxAyahs } = getSelectedRange();
    const countAyahs = (toA - fromA) + 1;

    const rInfo = document.getElementById("tfRangeInfo");
    if (rInfo) {
      rInfo.textContent = "النطاق: " + toAr(countAyahs) + " " + (countAyahs === 1 ? "آية" : (countAyahs === 2 ? "آيتان" : "آيات")) + " من أصل " + toAr(maxAyahs);
    }
    const fullBtn = document.getElementById("tfFullSurahBtn");
    if (fullBtn) fullBtn.classList.toggle("active", fromA === 1 && toA === maxAyahs);

    const lvlBadge = document.getElementById("tfLevelBadge");
    if (lvlBadge) lvlBadge.textContent = "الإخفاء: " + toAr(currentLevel) + "٪";

    const helpPill = document.getElementById("tfHelpCountPill");
    const helpVal = document.getElementById("tfHelpCountVal");
    if (helpVal) helpVal.textContent = toAr(helpCount);
    if (helpPill) helpPill.classList.toggle("has-help", helpCount > 0);

    document.querySelectorAll("#tfLevelsStrip [data-tf-lvl]").forEach((btn) => {
      const lv = Number(btn.getAttribute("data-tf-lvl"));
      const on = lv === currentLevel;
      btn.classList.toggle("active", on);
      btn.setAttribute("aria-pressed", on ? "true" : "false");
    });

    const hideBtn = document.getElementById("tfHideMoreBtn");
    const showBtn = document.getElementById("tfShowMoreBtn");
    if (hideBtn) hideBtn.disabled = currentLevel >= 100;
    if (showBtn) showBtn.disabled = currentLevel <= 0;

    const audBtn = document.getElementById("tfTasmeeAudioToggleBtn");
    if (audBtn) {
      audBtn.classList.toggle("on", !!ts.audioOn);
      audBtn.setAttribute("aria-pressed", ts.audioOn ? "true" : "false");
      audBtn.textContent = ts.audioOn ? "الصوت ✓" : "الصوت ✕";
    }

    syncStartButtonUI();
  }

  function renderAyahsFlow() {
    const flow = document.getElementById("tfTasmeeAyahsFlow");
    if (!flow) return;
    flow.textContent = "";

    if (!currentAyahs.length) {
      const empty = document.createElement("div");
      empty.style.cssText = "text-align:center;font-family:var(--font-ui);font-size:0.8rem;color:var(--tf-muted);padding:14px;";
      empty.textContent = "اختر السورة ونطاق الآيات للبدء.";
      flow.appendChild(empty);
      return;
    }

    const frag = document.createDocumentFragment();
    currentAyahs.forEach((ayah, aIdx) => {
      const seg = document.createElement("span");
      seg.className = "tf-ayah-seg";
      seg.id = "tfAyahSeg_" + ayah.surahNum + "_" + ayah.num;
      seg.setAttribute("data-ayah-idx", String(aIdx));

      const maskSet = getMaskedWordSet(ayah.surahNum, ayah.num, ayah.words.length, currentLevel);

      ayah.words.forEach((rawWord, wIdx) => {
        if (wIdx > 0) seg.appendChild(document.createTextNode(" "));
        const key = ayah.num + ":" + wIdx;
        const isMasked = maskSet.has(wIdx);
        const isRevealed = revealedKeys.has(key);

        const wSpan = document.createElement("span");
        wSpan.className = "tf-w" + (isMasked ? (isRevealed ? " revealed" : " masked") : "");
        wSpan.setAttribute("data-wkey", key);
        if (isMasked && !isRevealed) {
          wSpan.setAttribute("role", "button");
          wSpan.setAttribute("tabindex", "0");
          wSpan.setAttribute("aria-label", "إظهار الكلمة المخفية");
        }

        // Preserve trailing waqf mark visibly in its exact original place WITHOUT altering a single character
        const m = WAQF_SPLIT_RE.exec(rawWord);
        const coreText = (m && m[1]) ? m[1] : rawWord;
        const waqfText = (m && m[1]) ? m[2] : "";

        const coreSpan = document.createElement("span");
        coreSpan.className = "tf-w-core";
        coreSpan.textContent = coreText;
        wSpan.appendChild(coreSpan);

        if (waqfText) {
          const waqfSpan = document.createElement("span");
          waqfSpan.className = "tf-w-waqf";
          waqfSpan.textContent = waqfText;
          wSpan.appendChild(waqfSpan);
        }

        seg.appendChild(wSpan);
      });

      const numSpan = document.createElement("span");
      numSpan.className = "tf-ayah-num";
      numSpan.textContent = " ﴿" + toAr(ayah.num) + "﴾ ";
      seg.appendChild(numSpan);

      const errKey = ayahSrsKey(ayah.surahNum, ayah.num);
      const errBtn = document.createElement("button");
      errBtn.type = "button";
      errBtn.className = "tf-ayah-err-btn" + (sessionFlaggedAyahs.has(errKey) ? " flagged" : "");
      errBtn.setAttribute("data-err-surah", String(ayah.surahNum));
      errBtn.setAttribute("data-err-ayah", String(ayah.num));
      errBtn.setAttribute("title", "تسجيل خطأ لجدولة الآية في مراجعة اليوم");
      errBtn.textContent = sessionFlaggedAyahs.has(errKey) ? "✗ للمراجعة" : "✗";
      seg.appendChild(errBtn);

      frag.appendChild(seg);
    });

    flow.appendChild(frag);
  }

  function renderSurahProgressCard() {
    const card = document.getElementById("tfSurahProgressCard");
    if (!card) return;
    const ts = ensureTasmeeState();
    const { surahNum, fromA, toA, surahName } = getSelectedRange();
    const curKey = rangeKey(surahNum, fromA, toA);
    const curRec = ts.ranges[curKey] || null;

    const titleEl = document.getElementById("tfProgSurahTitle");
    if (titleEl) titleEl.textContent = "تقدمك في " + surahName;

    const kpiLvl = document.getElementById("tfProgCurLevel");
    const kpiHelp = document.getElementById("tfProgLastHelp");
    const kpiDate = document.getElementById("tfProgLastDate");
    if (kpiLvl) kpiLvl.textContent = curRec ? (toAr(curRec.level) + "٪") : (toAr(currentLevel) + "٪");
    if (kpiHelp) kpiHelp.textContent = curRec ? toAr(curRec.helpCount) : "—";
    if (kpiDate) kpiDate.textContent = curRec ? formatArDate(curRec.lastAt) : "لم يبدأ";

    const listEl = document.getElementById("tfSavedRangesList");
    if (!listEl) return;
    const surahRecords = Object.entries(ts.ranges)
      .filter(([, r]) => r && Number(r.surahNum) === surahNum)
      .sort((a, b) => (Number(b[1].lastAt) || 0) - (Number(a[1].lastAt) || 0))
      .slice(0, 6);

    if (!surahRecords.length) {
      listEl.innerHTML = '<div style="font-size:0.72rem;color:var(--tf-muted);text-align:center;padding:4px 0;">ابدأ أول تسميع في هذه السورة لحفظ تقدمك هنا.</div>';
      return;
    }

    listEl.innerHTML = surahRecords.map(([rk, r]) => {
      const isCur = rk === curKey;
      const bestTag = (typeof r.bestZeroHelpLevel === "number" && r.bestZeroHelpLevel > 0)
        ? (" • إتقان " + toAr(r.bestZeroHelpLevel) + "٪")
        : "";
      return (
        '<button type="button" class="tf-saved-range-btn ' + (isCur ? "active" : "") + '" data-tf-jump="' + r.fromAyah + '-' + r.toAyah + '">' +
          '<span>الآيات ' + toAr(r.fromAyah) + ' – ' + toAr(r.toAyah) + bestTag + '</span>' +
          '<span style="color:var(--tf-gold-hi);">' + toAr(r.level) + '٪ • مساعدة ' + toAr(r.helpCount) + '</span>' +
        '</button>'
      );
    }).join("");

    listEl.querySelectorAll("[data-tf-jump]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const parts = (btn.getAttribute("data-tf-jump") || "").split("-");
        const f = Number(parts[0]) || 1;
        const t = Number(parts[1]) || f;
        const fromEl = document.getElementById("tfFromAyah");
        const toEl = document.getElementById("tfToAyah");
        if (fromEl) fromEl.value = String(f);
        if (toEl) toEl.value = String(t);
        loadRangeAndRender(true);
      });
    });
  }

  function hideNextLevelSuggestion() {
    const b = document.getElementById("tfNextLevelBanner");
    if (b) b.classList.remove("show");
  }

  function showNextLevelSuggestion(nextLevel) {
    const b = document.getElementById("tfNextLevelBanner");
    const txt = document.getElementById("tfNextLevelText");
    const acc = document.getElementById("tfAcceptNextLevelBtn");
    if (!b || !txt || !acc) return;
    txt.textContent = "ما شاء الله! أتممت مستوى " + toAr(currentLevel) + "٪ بدون أي مساعدة — هل تريد تجربة مستوى " + toAr(nextLevel) + "٪؟";
    acc.textContent = "جرّب " + toAr(nextLevel) + "٪";
    acc.setAttribute("data-next-lvl", String(nextLevel));
    b.classList.add("show");
  }

  function recordCurrentProgress(isCompletion) {
    const ts = ensureTasmeeState();
    const { surahNum, fromA, toA } = getSelectedRange();
    const rk = rangeKey(surahNum, fromA, toA);
    const prev = ts.ranges[rk] || { surahNum, fromAyah: fromA, toAyah: toA, level: currentLevel, lastAt: 0, helpCount: 0, attempts: 0, bestZeroHelpLevel: 0 };
    const nextAttempts = isCompletion ? ((Number(prev.attempts) || 0) + 1) : (Number(prev.attempts) || 0);
    let bestZero = Number(prev.bestZeroHelpLevel) || 0;
    if (isCompletion && helpCount === 0 && currentLevel > bestZero) {
      bestZero = currentLevel;
    }
    ts.ranges[rk] = {
      surahNum,
      fromAyah: fromA,
      toAyah: toA,
      level: currentLevel,
      lastAt: Date.now(),
      helpCount,
      attempts: nextAttempts,
      bestZeroHelpLevel: bestZero
    };
    persistTasmeeState();
    renderSurahProgressCard();

    if (isCompletion) {
      // stage95: Sync Spaced Repetition schedule on session completion
      const store = readSrsStore();
      const nowTs = Date.now();
      let srsScheduledCount = 0;
      currentAyahs.forEach((ay) => {
        const ak = ayahSrsKey(ay.surahNum, ay.num);
        if (sessionFlaggedAyahs.has(ak)) {
          recordSrsMiss(ay.surahNum, ay.num, "error");
          srsScheduledCount++;
        } else if (sessionHintedAyahs.has(ak)) {
          srsScheduledCount++;
        } else if (store.items[ak] && (store.items[ak].dueAt || 0) <= nowTs) {
          completeSrsReview(ay.surahNum, ay.num, true);
        }
      });
      renderReviewTodayPane();
      if (helpCount === 0 && sessionFlaggedAyahs.size === 0 && currentLevel < 100) {
        const idx = LEVELS.indexOf(currentLevel);
        const nextLvl = (idx >= 0 && idx + 1 < LEVELS.length) ? LEVELS[idx + 1] : 100;
        showNextLevelSuggestion(nextLvl);
      } else if (helpCount === 0 && currentLevel === 100) {
        hideNextLevelSuggestion();
        notify("تقبّل الله! أتممت التسميع الكامل (١٠٠٪) دون أي مساعدة ✓");
      } else {
        hideNextLevelSuggestion();
        notify("تم حفظ نتيجة التسميع — احتجت مساعدة في " + toAr(helpCount) + " " + (helpCount === 1 ? "كلمة" : "كلمات"));
      }
    }
  }

  function playTasmeeAudioAt(idx) {
    if (!audioPlaying || idx < 0 || idx >= currentAyahs.length) {
      stopTasmeeAudio();
      if (idx >= currentAyahs.length && sessionActive) {
        recordCurrentProgress(true);
      }
      return;
    }
    audioIdx = idx;
    const ayah = currentAyahs[idx];
    document.querySelectorAll("#tfTasmeeAyahsFlow .tf-ayah-seg.playing").forEach((el) => el.classList.remove("playing"));
    const seg = document.getElementById("tfAyahSeg_" + ayah.surahNum + "_" + ayah.num);
    if (seg) {
      seg.classList.add("playing");
      try { seg.scrollIntoView({ behavior: "smooth", block: "nearest" }); } catch (_) {}
    }
    const B = window.__minhajBridge;
    const rec = (document.getElementById("tfReciter") && document.getElementById("tfReciter").value) || "ar.alafasy";
    const url = (B && typeof B.getDirectAyahAudioUrl === "function") ? B.getDirectAyahAudioUrl(rec, ayah.globalId) : "";
    if (!url) { stopTasmeeAudio(); return; }
    tasmeeAudio.src = url;
    tasmeeAudio.play().catch(() => {
      stopTasmeeAudio();
      notify("تعذّر تشغيل الصوت — يمكنك متابعة التسميع الصامت أوفلاين");
    });
  }

  tasmeeAudio.addEventListener("ended", () => {
    if (!audioPlaying) return;
    playTasmeeAudioAt(audioIdx + 1);
  });

  async function loadRangeAndRender(adoptSavedLevel) {
    stopTasmeeAudio();
    hideNextLevelSuggestion();
    const db = await ensureQuranDB();
    if (!db) return;
    const { surahNum, fromA, toA } = getSelectedRange();
    currentAyahs = extractRangeAyahs(db, surahNum, fromA, toA);
    revealedKeys.clear();
    sessionFlaggedAyahs.clear();
    sessionHintedAyahs.clear();
    helpCount = 0;
    sessionActive = false;

    if (adoptSavedLevel) {
      const ts = ensureTasmeeState();
      const saved = ts.ranges[rangeKey(surahNum, fromA, toA)];
      if (saved && LEVELS.includes(Number(saved.level))) {
        currentLevel = Number(saved.level);
      }
    }
    syncControlsUI();
    renderAyahsFlow();
    renderSurahProgressCard();
  }

  function setMaskLevel(lvl) {
    const valid = LEVELS.includes(Number(lvl)) ? Number(lvl) : 25;
    currentLevel = valid;
    revealedKeys.clear();
    helpCount = 0;
    hideNextLevelSuggestion();
    syncControlsUI();
    renderAyahsFlow();
    recordCurrentProgress(false);
  }

  function startTasmeeSession() {
    if (audioPlaying) {
      stopTasmeeAudio();
      return;
    }
    if (!currentAyahs.length) {
      loadRangeAndRender(false).then(() => { if (currentAyahs.length) startTasmeeSession(); }).catch(() => {});
      return;
    }
    revealedKeys.clear();
    sessionFlaggedAyahs.clear();
    sessionHintedAyahs.clear();
    helpCount = 0;
    sessionActive = true;
    hideNextLevelSuggestion();
    renderAyahsFlow();
    syncControlsUI();
    recordCurrentProgress(false);

    const ts = ensureTasmeeState();
    if (ts.audioOn) {
      audioPlaying = true;
      syncStartButtonUI();
      playTasmeeAudioAt(0);
    } else {
      notify("بدأ التسميع بمستوى إخفاء " + toAr(currentLevel) + "٪ — اضغط على أي كلمة مخفية للمساعدة");
    }
  }

  function revealWordElement(wEl) {
    if (!wEl || !wEl.classList.contains("masked")) return;
    const key = wEl.getAttribute("data-wkey");
    if (!key || revealedKeys.has(key)) return;
    revealedKeys.add(key);
    helpCount += 1;
    const ayahNumFromKey = Number(String(key).split(":")[0]) || 0;
    const curS = getSelectedRange().surahNum;
    if (ayahNumFromKey) {
      sessionHintedAyahs.add(ayahSrsKey(curS, ayahNumFromKey));
      recordSrsMiss(curS, ayahNumFromKey, "hint");
    }
    wEl.classList.remove("masked");
    wEl.classList.add("revealed");
    wEl.removeAttribute("role");
    wEl.removeAttribute("tabindex");
    wEl.removeAttribute("aria-label");
    syncControlsUI();
  }

  function switchTahfeezMode(mode) {
    activeMode = (mode === "listen" || mode === "review") ? mode : "tasmee";
    const isTasmee = activeMode === "tasmee";
    const isReview = activeMode === "review";
    const isListen = activeMode === "listen";
    const bT = document.getElementById("tfModeTasmeeBtn");
    const bR = document.getElementById("tfModeReviewBtn");
    const bL = document.getElementById("tfModeListenBtn");
    const pT = document.getElementById("tfTasmeePane");
    const pR = document.getElementById("tfReviewPane");
    const pL = document.getElementById("tfListenPane");
    const rangeCard = document.getElementById("tfRangeCard");
    if (bT) { bT.classList.toggle("active", isTasmee); bT.setAttribute("aria-selected", String(isTasmee)); }
    if (bR) { bR.classList.toggle("active", isReview); bR.setAttribute("aria-selected", String(isReview)); }
    if (bL) { bL.classList.toggle("active", isListen); bL.setAttribute("aria-selected", String(isListen)); }
    if (pT) pT.classList.toggle("active", isTasmee);
    if (pR) pR.classList.toggle("active", isReview);
    if (pL) pL.classList.toggle("active", isListen);
    if (rangeCard) rangeCard.style.display = isReview ? "none" : "flex";
    if (!isTasmee) stopTasmeeAudio();
    if (isReview) renderReviewTodayPane();
    else if (isTasmee) loadRangeAndRender(true);
  }

  function boot() {
    const flow = document.getElementById("tfTasmeeAyahsFlow");
    if (!flow) return;

    // Mode switcher
    const bT = document.getElementById("tfModeTasmeeBtn");
    const bR = document.getElementById("tfModeReviewBtn");
    const bL = document.getElementById("tfModeListenBtn");
    if (bT) bT.addEventListener("click", () => switchTahfeezMode("tasmee"));
    if (bR) bR.addEventListener("click", () => switchTahfeezMode("review"));
    if (bL) bL.addEventListener("click", () => switchTahfeezMode("listen"));

    const startDueBtn = document.getElementById("tfStartDueReviewBtn");
    if (startDueBtn) {
      startDueBtn.addEventListener("click", () => {
        const { due } = getSrsBuckets();
        if (due.length) openAyahForTasmeeReview(due[0].surahNum, due[0].ayahNum);
      });
    }

    // Per-ayah mistake flag toggle inside #tfTasmeeAyahsFlow
    flow.addEventListener("click", (e) => {
      const eb = e.target && e.target.closest ? e.target.closest(".tf-ayah-err-btn") : null;
      if (!eb) return;
      e.stopPropagation();
      const s = Number(eb.getAttribute("data-err-surah")) || 1;
      const a = Number(eb.getAttribute("data-err-ayah")) || 1;
      const ak = ayahSrsKey(s, a);
      if (sessionFlaggedAyahs.has(ak)) {
        sessionFlaggedAyahs.delete(ak);
        eb.classList.remove("flagged");
        eb.textContent = "✗";
      } else {
        sessionFlaggedAyahs.add(ak);
        eb.classList.add("flagged");
        eb.textContent = "✗ للمراجعة";
        recordSrsMiss(s, a, "error");
        notify("تمت جدولة " + getSurahTitleByNum(s) + " آية " + toAr(a) + " في «مراجعة اليوم» (بعد ١ يوم)");
      }
    });

    // Tap/keyboard reveal on masked words
    flow.addEventListener("click", (e) => {
      const wEl = e.target.closest(".tf-w.masked");
      if (wEl) revealWordElement(wEl);
    });
    flow.addEventListener("keydown", (e) => {
      if (e.key === "Enter" || e.key === " ") {
        const wEl = e.target.closest(".tf-w.masked");
        if (wEl) { e.preventDefault(); revealWordElement(wEl); }
      }
    });

    // Surah & Range inputs
    const surahSel = document.getElementById("tfSurah");
    const fromEl = document.getElementById("tfFromAyah");
    const toEl = document.getElementById("tfToAyah");
    if (surahSel) {
      surahSel.addEventListener("change", () => {
        if (fromEl) fromEl.value = "1";
        const meta = surahMetaMap.get(Number(surahSel.value) || 1);
        if (toEl) toEl.value = String(Math.min(5, meta ? meta.ayahsCount : 5));
        loadRangeAndRender(true);
      });
    }
    if (fromEl) fromEl.addEventListener("change", () => loadRangeAndRender(true));
    if (toEl) toEl.addEventListener("change", () => loadRangeAndRender(true));

    // Quick range buttons: السورة كلها / ٥ آيات تالية
    const fullBtn = document.getElementById("tfFullSurahBtn");
    if (fullBtn) {
      fullBtn.addEventListener("click", async () => {
        await ensureQuranDB();
        const { maxAyahs } = getSelectedRange();
        if (fromEl) fromEl.value = "1";
        if (toEl) toEl.value = String(maxAyahs);
        loadRangeAndRender(true);
      });
    }
    const nextFiveBtn = document.getElementById("tfNextFiveBtn");
    if (nextFiveBtn) {
      nextFiveBtn.addEventListener("click", async () => {
        await ensureQuranDB();
        const { toA, maxAyahs } = getSelectedRange();
        const nextFrom = Math.min(maxAyahs, toA + 1);
        const nextTo = Math.min(maxAyahs, nextFrom + 4);
        if (fromEl) fromEl.value = String(nextFrom);
        if (toEl) toEl.value = String(nextTo);
        loadRangeAndRender(true);
      });
    }

    // 5 Level buttons
    document.querySelectorAll("#tfLevelsStrip [data-tf-lvl]").forEach((btn) => {
      btn.addEventListener("click", () => setMaskLevel(Number(btn.getAttribute("data-tf-lvl"))));
    });

    // «أخفِ أكتر» & «أظهر»
    const hideMoreBtn = document.getElementById("tfHideMoreBtn");
    if (hideMoreBtn) {
      hideMoreBtn.addEventListener("click", () => {
        const idx = LEVELS.indexOf(currentLevel);
        if (idx >= 0 && idx + 1 < LEVELS.length) setMaskLevel(LEVELS[idx + 1]);
      });
    }
    const showMoreBtn = document.getElementById("tfShowMoreBtn");
    if (showMoreBtn) {
      showMoreBtn.addEventListener("click", () => {
        const idx = LEVELS.indexOf(currentLevel);
        if (idx > 0) setMaskLevel(LEVELS[idx - 1]);
      });
    }

    // Audio toggle during Tasmee
    const audBtn = document.getElementById("tfTasmeeAudioToggleBtn");
    if (audBtn) {
      audBtn.addEventListener("click", () => {
        const ts = ensureTasmeeState();
        ts.audioOn = !ts.audioOn;
        persistTasmeeState();
        if (!ts.audioOn && audioPlaying) stopTasmeeAudio();
        syncControlsUI();
      });
    }

    // «ابدأ التسميع» & «إنهاء وتسجيل»
    const startBtn = document.getElementById("tfStartTasmeeBtn");
    if (startBtn) startBtn.addEventListener("click", startTasmeeSession);

    const finishBtn = document.getElementById("tfFinishTasmeeBtn");
    if (finishBtn) {
      finishBtn.addEventListener("click", () => {
        stopTasmeeAudio();
        sessionActive = false;
        recordCurrentProgress(true);
        syncStartButtonUI();
      });
    }

    // Next-level suggestion buttons
    const accBtn = document.getElementById("tfAcceptNextLevelBtn");
    if (accBtn) {
      accBtn.addEventListener("click", () => {
        const nxt = Number(accBtn.getAttribute("data-next-lvl"));
        hideNextLevelSuggestion();
        if (LEVELS.includes(nxt)) setMaskLevel(nxt);
      });
    }
    const disBtn = document.getElementById("tfDismissNextLevelBtn");
    if (disBtn) disBtn.addEventListener("click", hideNextLevelSuggestion);

    // Stop Tasmee audio when closing #tahfeezOverlay & load range whenever opened
    const closeBtn = document.getElementById("closeTahfeezBtn");
    if (closeBtn) closeBtn.addEventListener("click", stopTasmeeAudio);

    ["openTahfeezMenuBtn", "quranOpenTahfeezBtn"].forEach((id) => {
      const btn = document.getElementById(id);
      if (btn) btn.addEventListener("click", () => { setTimeout(() => loadRangeAndRender(true), 80); });
    });

    // Clean testing/inspection handle
    window.__minhajTahfeezTasmee = {
      LEVELS,
      SRS_INTERVALS_DAYS,
      setLevel: setMaskLevel,
      start: startTasmeeSession,
      finish: () => { stopTasmeeAudio(); sessionActive = false; recordCurrentProgress(true); syncStartButtonUI(); },
      openReviewTab: () => switchTahfeezMode("review"),
      getSrsSchedule: getSrsBuckets,
      recordSrsMiss,
      completeSrsReview,
      removeSrsItem,
      getState: () => ({
        mode: activeMode,
        level: currentLevel,
        helpCount,
        revealedCount: revealedKeys.size,
        ayahsCount: currentAyahs.length,
        audioPlaying,
        range: getSelectedRange()
      }),
      verifyTextIntegrity: () => {
        // Compares rendered DOM textContent of every ayah's word spans against raw DB words
        const diffs = [];
        currentAyahs.forEach((ayah) => {
          const seg = document.getElementById("tfAyahSeg_" + ayah.surahNum + "_" + ayah.num);
          if (!seg) return;
          const domWords = Array.from(seg.querySelectorAll(".tf-w")).map((el) => el.textContent);
          if (domWords.join(" ") !== ayah.words.join(" ")) {
            diffs.push({ surah: ayah.surahNum, ayah: ayah.num });
          }
        });
        return { intact: diffs.length === 0, checkedAyahs: currentAyahs.length, diffs };
      }
    };

    // Initial load if surah options are ready
    renderReviewTodayPane();
    setTimeout(() => loadRangeAndRender(true), 200);
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
  else boot();
})();
