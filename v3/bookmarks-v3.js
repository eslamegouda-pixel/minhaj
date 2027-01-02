/* ==========================================================================
   مِنْهاج v3 — المرحلة ٤: محرك العلامات المصنّفة (Zero Obfuscation, Offline Only)
   - نموذج العلامة: { id, page, surahNum, ayahNum, surahName, categoryId, note, savedAt }
   - التصنيفات: state.bookmarkCategories = [{ id, name, color, order }]
   - التخزين: localStorage (مفتاح minhaj_super_v2 داخل state) — بدون سيرفر ولا حسابات
   - الترحيل التلقائي: يحوّل state.bookmarks القديم و minhaj_qcf4_bookmarks_v1 إلى «عام»
     دون فقدان أي علامة أو savedAt، مع إبقاء state.bookmark كـ «آخر موضع»
   ========================================================================== */
(function () {
  "use strict";

  const STORAGE_KEY = "minhaj_super_v2";
  const LEGACY_MUSHAF_BM_KEY = "minhaj_qcf4_bookmarks_v1";
  const GENERAL_CAT_ID = "general";

  const DEFAULT_CATEGORIES = [
    { id: "tilawah",  name: "تلاوة",   color: "#2E7D5B", order: 1 },
    { id: "tahfeez",  name: "تحفيظ",   color: "#C4952A", order: 2 },
    { id: "tadabbur", name: "تدبر",    color: "#3B6EA5", order: 3 },
    { id: "murajaah", name: "مراجعة",  color: "#A85538", order: 4 },
    { id: "general",  name: "عام",     color: "#6B7B6E", order: 5 }
  ];

  const COLOR_PALETTE = [
    "#2E7D5B", // زيتوني زمردي
    "#C4952A", // ذهبي معتّق
    "#3B6EA5", // نيلي هادئ
    "#A85538", // طوبي دافئ
    "#6B7B6E", // رمادي زيتوني
    "#7B5EA7", // بنفسجي مخطوط
    "#2A7F8A", // فيروزي داكن
    "#8E5B32"  // بني جلد مصحف
  ];

  const SURAH_NAMES_AR = ["الفاتحة","البقرة","آل عمران","النساء","المائدة","الأنعام","الأعراف","الأنفال","التوبة","يونس","هود","يوسف","الرعد","إبراهيم","الحجر","النحل","الإسراء","الكهف","مريم","طه","الأنبياء","الحج","المؤمنون","النور","الفرقان","الشعراء","النمل","القصص","العنكبوت","الروم","لقمان","السجدة","الأحزاب","سبأ","فاطر","يس","الصافات","ص","الزمر","غافر","فصلت","الشورى","الزخرف","الدخان","الجاثية","الأحقاف","محمد","الفتح","الحجرات","ق","الذاريات","الطور","النجم","القمر","الرحمن","الواقعة","الحديد","المجادلة","الحشر","الممتحنة","الصف","الجمعة","المنافقون","التغابن","الطلاق","التحريم","الملك","القلم","الحاقة","المعارج","نوح","الجن","المزمل","المدثر","القيامة","الإنسان","المرسلات","النبأ","النازعات","عبس","التكوير","الانفطار","المطففين","الانشقاق","البروج","الطارق","الأعلى","الغاشية","الفجر","البلد","الشمس","الليل","الضحى","الشرح","التين","العلق","القدر","البينة","الزلزلة","العاديات","القارعة","التكاثر","العصر","الهمزة","الفيل","قريش","الماعون","الكوثر","الكافرون","النصر","المسد","الإخلاص","الفلق","الناس"];

  const AR_DIGITS = "٠١٢٣٤٥٦٧٨٩";
  function toAr(n) {
    return String(n === null || n === undefined ? "" : n).replace(/[0-9]/g, (d) => AR_DIGITS[Number(d)]);
  }

  function normAr(t) {
    return String(t || "")
      .replace(/[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED\u0640\u08D3-\u08FF]/g, "")
      .replace(/[\u0623\u0625\u0622\u0671]/g, "\u0627")
      .replace(/\u0649/g, "\u064A")
      .replace(/\u0629/g, "\u0647")
      .trim()
      .toLowerCase();
  }

  function escHtml(s) {
    return String(s === null || s === undefined ? "" : s)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function formatArDate(ts) {
    const d = new Date(Number(ts) || Date.now());
    try {
      const s = new Intl.DateTimeFormat("ar-EG", { day: "numeric", month: "short", year: "numeric" }).format(d);
      return toAr(s);
    } catch (_) {
      return toAr(d.getDate()) + "/" + toAr(d.getMonth() + 1) + "/" + toAr(d.getFullYear());
    }
  }

  function makeId(prefix) {
    return (prefix || "bm") + "_" + Date.now().toString(36) + "_" + Math.random().toString(36).slice(2, 7);
  }

  function iconSvg(id, cls) {
    return '<svg class="' + (cls || "mh-ic mh-ic-sm") + '" data-icon-id="' + id + '" aria-hidden="true"><use href="#' + id + '"/></svg>';
  }

  function notifyToast(msg) {
    if (window.__minhajBridge && typeof window.__minhajBridge.showToast === "function") {
      window.__minhajBridge.showToast(msg);
      return;
    }
    const st = document.getElementById("qcf4StopToast");
    const txt = document.getElementById("qcf4StopToastTxt");
    const undo = document.getElementById("qcf4UndoStopBtn");
    if (st && txt) {
      txt.textContent = msg;
      if (undo) undo.style.display = "none";
      st.classList.add("show");
      clearTimeout(window.__bmToastTimer);
      window.__bmToastTimer = setTimeout(() => {
        st.classList.remove("show");
        if (undo) undo.style.display = "";
      }, 2600);
    }
  }

  // ==================== STATE ACCESS & ZERO-LOSS MIGRATION ====================
  function getBridge() {
    return window.__minhajBridge || null;
  }

  function readDiskState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      const parsed = raw ? JSON.parse(raw) : {};
      return parsed && typeof parsed === "object" ? parsed : {};
    } catch (_) {
      return {};
    }
  }

  function writeDiskState(st) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(st));
    } catch (_) {}
  }

  function loadAndSyncState() {
    const B = getBridge();
    const disk = readDiskState();
    let st = (B && typeof B.getState === "function") ? B.getState() : null;
    if (st && typeof st === "object") {
      // Pull fresher bookmark arrays from disk (e.g., saved inside mushaf.html while index.html was away)
      const diskTs = Number(disk.bookmarksUpdatedAt || 0);
      const memTs = Number(st.bookmarksUpdatedAt || 0);
      if (diskTs > memTs || (!st.bookmarkCategories && Array.isArray(disk.bookmarkCategories))) {
        if (Array.isArray(disk.bookmarkCategories)) st.bookmarkCategories = disk.bookmarkCategories;
        if (Array.isArray(disk.bookmarks)) st.bookmarks = disk.bookmarks;
        if (disk.lastBookmarkCategoryId) st.lastBookmarkCategoryId = disk.lastBookmarkCategoryId;
        st.bookmarksUpdatedAt = diskTs;
      }
    } else {
      st = disk;
    }
    const mutated = migrateStateInPlace(st);
    if (mutated) persistState(st);
    return st;
  }

  function persistState(st) {
    st.bookmarksUpdatedAt = Date.now();
    const B = getBridge();
    if (B && typeof B.saveState === "function" && typeof B.getState === "function" && B.getState() === st) {
      B.saveState();
    } else {
      writeDiskState(st);
    }
    try {
      window.dispatchEvent(new CustomEvent("minhaj:bookmarks-changed"));
    } catch (_) {}
  }

  function ensureCategoriesInPlace(st) {
    let changed = false;
    if (!Array.isArray(st.bookmarkCategories) || !st.bookmarkCategories.length) {
      st.bookmarkCategories = DEFAULT_CATEGORIES.map((c) => Object.assign({}, c));
      changed = true;
    } else {
      // Normalize existing categories and guarantee "general" exists
      st.bookmarkCategories.forEach((c, idx) => {
        if (!c.id) { c.id = makeId("cat"); changed = true; }
        if (!c.name) { c.name = "تصنيف"; changed = true; }
        if (!c.color) { c.color = COLOR_PALETTE[idx % COLOR_PALETTE.length]; changed = true; }
        if (typeof c.order !== "number") { c.order = idx + 1; changed = true; }
      });
      if (!st.bookmarkCategories.some((c) => c.id === GENERAL_CAT_ID)) {
        st.bookmarkCategories.push({ id: GENERAL_CAT_ID, name: "عام", color: "#6B7B6E", order: st.bookmarkCategories.length + 1 });
        changed = true;
      }
    }
    st.bookmarkCategories.sort((a, b) => (a.order || 0) - (b.order || 0));
    return changed;
  }

  const AYAH_SUFFIX_RE = /\s*[—\-•–]\s*آية\s*[٠-٩0-9]+\s*$/;
  const STANDALONE_AYAH_RE = /^\s*آية\s*[٠-٩0-9]+\s*$/;
  function fromArDigits(str) {
    return String(str || "").replace(/[٠-٩]/g, (d) => String(AR_DIGITS.indexOf(d)));
  }
  function extractAyahNumFromTitle(name) {
    const m = String(name || "").match(/(?:[—\-•–]|^)\s*آية\s*([٠-٩0-9]+)\s*$/);
    if (!m) return 0;
    const n = parseInt(fromArDigits(m[1]), 10);
    return (Number.isFinite(n) && n > 0) ? n : 0;
  }
  function cleanSurahTitle(name, surahNum) {
    let s = String(name || "").trim();
    while (AYAH_SUFFIX_RE.test(s)) {
      s = s.replace(AYAH_SUFFIX_RE, "").trim();
    }
    if (!s || STANDALONE_AYAH_RE.test(s)) {
      const sn = Number(surahNum) || 0;
      if (sn >= 1 && sn <= 114) {
        if (typeof window.__minhajSurahNameByNum === "function") return window.__minhajSurahNameByNum(sn);
        if (SURAH_NAMES_AR[sn - 1]) return "سورة " + SURAH_NAMES_AR[sn - 1];
        return "سورة " + toAr(sn);
      }
      return "المصحف الشريف";
    }
    return s;
  }

  function migrateStateInPlace(st) {
    let changed = ensureCategoriesInPlace(st);
    const validCatIds = new Set(st.bookmarkCategories.map((c) => c.id));

    if (!Array.isArray(st.bookmarks)) {
      st.bookmarks = [];
      changed = true;
    }

    // 1. Migrate legacy objects inside state.bookmarks -> new schema under "general" preserving savedAt
    const normalized = [];
    const seenIds = new Set();
    st.bookmarks.forEach((item, idx) => {
      if (!item || typeof item !== "object") { changed = true; return; }
      const pg = Math.max(1, Math.min(604, Number(item.page || item.p) || 1));
      const sn = Math.max(0, Number(item.surahNum || item.s) || 0);
      let an = Math.max(0, Number(item.ayahNum || item.a) || 0);
      if (an === 0 && typeof item.surahName === "string") an = extractAyahNumFromTitle(item.surahName);
      const catId = (item.categoryId && validCatIds.has(item.categoryId)) ? item.categoryId : GENERAL_CAT_ID;
      let id = (typeof item.id === "string" && item.id.trim()) ? item.id.trim() : ("bm_mig_" + pg + "_" + sn + "_" + an + "_" + idx);
      while (seenIds.has(id)) id = id + "_" + Math.random().toString(36).slice(2, 5);
      seenIds.add(id);

      const savedAt = Number(item.savedAt || item.ts) || Date.now();
      const note = typeof item.note === "string" ? item.note : "";
      const surahName = cleanSurahTitle(item.surahName, sn);

      if (
        item.id !== id ||
        item.page !== pg ||
        item.surahNum !== sn ||
        item.ayahNum !== an ||
        item.surahName !== surahName ||
        item.categoryId !== catId ||
        typeof item.note !== "string" ||
        item.savedAt !== savedAt
      ) {
        changed = true;
      }
      normalized.push({
        id,
        page: pg,
        surahNum: sn,
        ayahNum: an,
        surahName,
        categoryId: catId,
        note,
        savedAt
      });
    });

    // 2. Also migrate legacy mushaf.html bookmarks (minhaj_qcf4_bookmarks_v1) into "general" once, without duplicates
    if (!st.bookmarksMigratedQcf4V1) {
      try {
        const rawLegacy = localStorage.getItem(LEGACY_MUSHAF_BM_KEY);
        if (rawLegacy) {
          const arr = JSON.parse(rawLegacy);
          if (Array.isArray(arr) && arr.length) {
            arr.forEach((lb, idx) => {
              if (!lb || typeof lb !== "object") return;
              const pg = Math.max(1, Math.min(604, Number(lb.p || lb.page) || 1));
              const sn = Math.max(0, Number(lb.s || lb.surahNum) || 0);
              const an = Math.max(0, Number(lb.a || lb.ayahNum) || 0);
              const dup = normalized.some((b) => b.page === pg && b.surahNum === sn && b.ayahNum === an);
              if (dup) return;
              const sName = cleanSurahTitle(
                (typeof window.__minhajSurahNameByNum === "function" && sn > 0) ? window.__minhajSurahNameByNum(sn) : lb.surahName,
                sn
              );
              normalized.push({
                id: "bm_qcf4_" + pg + "_" + sn + "_" + an + "_" + idx,
                page: pg,
                surahNum: sn,
                ayahNum: an,
                surahName: sName,
                categoryId: GENERAL_CAT_ID,
                note: "",
                savedAt: Number(lb.ts || lb.savedAt) || Date.now()
              });
              changed = true;
            });
          }
        }
      } catch (_) {}
      st.bookmarksMigratedQcf4V1 = true;
      changed = true;
    }

    st.bookmarks = normalized;

    if (!st.lastBookmarkCategoryId || !validCatIds.has(st.lastBookmarkCategoryId)) {
      st.lastBookmarkCategoryId = st.bookmarkCategories[0] ? st.bookmarkCategories[0].id : GENERAL_CAT_ID;
      changed = true;
    }
    return changed;
  }

  // ==================== CRUD API ====================
  function getCategories() {
    const st = loadAndSyncState();
    return st.bookmarkCategories.slice().sort((a, b) => (a.order || 0) - (b.order || 0));
  }

  function getCategoryById(catId) {
    const cats = getCategories();
    return cats.find((c) => c.id === catId) || cats.find((c) => c.id === GENERAL_CAT_ID) || DEFAULT_CATEGORIES[4];
  }

  function getBookmarks() {
    const st = loadAndSyncState();
    return st.bookmarks.slice();
  }

  function getLastCategoryId() {
    const st = loadAndSyncState();
    return st.lastBookmarkCategoryId || GENERAL_CAT_ID;
  }

  function findBookmarksForTarget(page, surahNum, ayahNum) {
    const st = loadAndSyncState();
    const pg = Number(page) || 1;
    const sn = Number(surahNum) || 0;
    const an = Number(ayahNum) || 0;
    return st.bookmarks.filter((b) => {
      if (sn > 0 && an > 0) return Number(b.surahNum) === sn && Number(b.ayahNum) === an;
      return Number(b.page) === pg && Number(b.ayahNum || 0) === an;
    });
  }

  function saveBookmark(opts) {
    const st = loadAndSyncState();
    const pg = Math.max(1, Math.min(604, Number(opts.page) || 1));
    const sn = Math.max(0, Number(opts.surahNum) || 0);
    const an = Math.max(0, Number(opts.ayahNum) || 0);
    const validCatIds = new Set(st.bookmarkCategories.map((c) => c.id));
    const catId = (opts.categoryId && validCatIds.has(opts.categoryId)) ? opts.categoryId : GENERAL_CAT_ID;
    const note = typeof opts.note === "string" ? opts.note.trim() : "";
    const surahName = cleanSurahTitle(opts.surahName, sn);

    // Allow multiple bookmarks on the same page (differentiated by ayah OR category).
    // If exact same (surahNum, ayahNum, categoryId) exists, update it cleanly instead of duplicating.
    const existing = st.bookmarks.find((b) =>
      Number(b.page) === pg &&
      Number(b.surahNum) === sn &&
      Number(b.ayahNum) === an &&
      b.categoryId === catId
    );
    let saved;
    if (existing) {
      existing.note = note;
      existing.surahName = surahName;
      existing.savedAt = Date.now();
      saved = existing;
    } else {
      saved = {
        id: makeId("bm"),
        page: pg,
        surahNum: sn,
        ayahNum: an,
        surahName,
        categoryId: catId,
        note,
        savedAt: Date.now()
      };
      st.bookmarks.unshift(saved);
    }
    st.lastBookmarkCategoryId = catId;
    persistState(st);
    return saved;
  }

  function updateBookmark(id, patch) {
    const st = loadAndSyncState();
    const bm = st.bookmarks.find((b) => b.id === id);
    if (!bm) return null;
    if (patch && typeof patch.note === "string") bm.note = patch.note.trim();
    if (patch && typeof patch.categoryId === "string") {
      const valid = st.bookmarkCategories.some((c) => c.id === patch.categoryId);
      if (valid) {
        bm.categoryId = patch.categoryId;
        st.lastBookmarkCategoryId = patch.categoryId;
      }
    }
    persistState(st);
    return bm;
  }

  function deleteBookmarkById(id) {
    const st = loadAndSyncState();
    const before = st.bookmarks.length;
    st.bookmarks = st.bookmarks.filter((b) => b.id !== id);
    if (st.bookmarks.length !== before) {
      persistState(st);
      return true;
    }
    return false;
  }

  function addCategory(name, color) {
    const st = loadAndSyncState();
    const cleanName = String(name || "").trim();
    if (!cleanName) return { ok: false, error: "اكتب اسم التصنيف" };
    if (st.bookmarkCategories.some((c) => normAr(c.name) === normAr(cleanName))) {
      return { ok: false, error: "يوجد تصنيف بنفس الاسم بالفعل" };
    }
    const maxOrder = st.bookmarkCategories.reduce((m, c) => Math.max(m, Number(c.order) || 0), 0);
    const cat = {
      id: makeId("cat"),
      name: cleanName.slice(0, 24),
      color: color || COLOR_PALETTE[st.bookmarkCategories.length % COLOR_PALETTE.length],
      order: maxOrder + 1
    };
    st.bookmarkCategories.push(cat);
    st.lastBookmarkCategoryId = cat.id;
    persistState(st);
    return { ok: true, category: cat };
  }

  function updateCategory(catId, name, color) {
    const st = loadAndSyncState();
    const cat = st.bookmarkCategories.find((c) => c.id === catId);
    if (!cat) return { ok: false, error: "التصنيف غير موجود" };
    const cleanName = String(name || "").trim();
    if (!cleanName) return { ok: false, error: "اكتب اسم التصنيف" };
    if (st.bookmarkCategories.some((c) => c.id !== catId && normAr(c.name) === normAr(cleanName))) {
      return { ok: false, error: "يوجد تصنيف آخر بنفس الاسم" };
    }
    cat.name = cleanName.slice(0, 24);
    if (color) cat.color = color;
    persistState(st);
    return { ok: true, category: cat };
  }

  function deleteCategory(catId) {
    if (catId === GENERAL_CAT_ID) {
      return { ok: false, error: "تصنيف «عام» افتراضي ولا يمكن حذفه" };
    }
    const st = loadAndSyncState();
    const cat = st.bookmarkCategories.find((c) => c.id === catId);
    if (!cat) return { ok: false, error: "التصنيف غير موجود" };
    let moved = 0;
    st.bookmarks.forEach((b) => {
      if (b.categoryId === catId) {
        b.categoryId = GENERAL_CAT_ID;
        moved++;
      }
    });
    st.bookmarkCategories = st.bookmarkCategories.filter((c) => c.id !== catId);
    if (st.lastBookmarkCategoryId === catId) st.lastBookmarkCategoryId = GENERAL_CAT_ID;
    persistState(st);
    return { ok: true, moved };
  }

  // ==================== SHARED DOM INJECTION ====================
  let uiInjected = false;
  let activeFilterCatId = "all";
  let activeSearchQuery = "";
  let onOpenBookmarkTarget = null;

  function ensureUI() {
    if (uiInjected) return;
    uiInjected = true;

    // 1. Full-Screen Categorized Bookmarks Screen (#bookmarksOverlay)
    const fs = document.createElement("div");
    fs.id = "bookmarksOverlay";
    fs.className = "bm-fullscreen";
    fs.setAttribute("role", "dialog");
    fs.setAttribute("aria-modal", "true");
    fs.setAttribute("aria-label", "العلامات المصنّفة");
    fs.innerHTML =
      '<div class="bm-top-bar" id="bmTopBar">' +
        '<button type="button" class="bm-top-btn" id="closeBookmarksBtn" aria-label="رجوع">→ رجوع</button>' +
        '<h2 class="bm-top-title" id="bmScreenTitle">العلامات المصنّفة</h2>' +
        '<button type="button" class="bm-top-btn" id="bmManageCatsBtn">' + iconSvg("ic-frame") + '<span>التصنيفات</span></button>' +
      '</div>' +
      '<div class="bm-cat-strip" id="bmCatFilterChips" role="tablist" aria-label="تصفية حسب التصنيف"></div>' +
      '<div class="bm-search-wrap">' +
        '<span class="bm-search-ic" aria-hidden="true">' + iconSvg("ic-search") + '</span>' +
        '<input type="search" class="bm-search-inp" id="bmSearchInput" aria-label="بحث في العلامات بالسورة أو الملاحظة" placeholder="ابحث باسم السورة أو بنص الملاحظة…" autocomplete="off" />' +
      '</div>' +
      '<div class="bm-scroll-area" id="bmFullList"></div>';
    document.body.appendChild(fs);

    // 2. Shared Bottom-Sheet Modal (#bmModalBg / #bmModalSheet) for Save, Edit Note, Move Category, Category Manager
    const modal = document.createElement("div");
    modal.id = "bmModalBg";
    modal.className = "bm-modal-bg";
    modal.setAttribute("role", "dialog");
    modal.setAttribute("aria-modal", "true");
    modal.innerHTML =
      '<div class="bm-modal-sheet" id="bmModalSheet">' +
        '<div class="bm-modal-head">' +
          '<div class="bm-modal-title" id="bmModalTitle">حفظ علامة</div>' +
          '<button type="button" class="bm-modal-close" id="bmModalCloseBtn" aria-label="إغلاق">✕</button>' +
        '</div>' +
        '<div class="bm-modal-body" id="bmModalBody"></div>' +
      '</div>';
    document.body.appendChild(modal);

    // Wire fullscreen events
    document.getElementById("closeBookmarksBtn")?.addEventListener("click", closeBookmarksScreen);
    document.getElementById("bmManageCatsBtn")?.addEventListener("click", () => openCategoryManagerModal());
    document.getElementById("bmSearchInput")?.addEventListener("input", (e) => {
      activeSearchQuery = e.target.value || "";
      renderBookmarksListOnly();
    });

    // Wire modal close
    document.getElementById("bmModalCloseBtn")?.addEventListener("click", closeModal);
    modal.addEventListener("click", (e) => {
      if (e.target === modal) closeModal();
    });
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape") {
        if (modal.classList.contains("open")) closeModal();
        else if (fs.classList.contains("open")) closeBookmarksScreen();
      }
    });
  }

  function openModal(title, bodyHtml) {
    ensureUI();
    document.getElementById("bmModalTitle").textContent = title;
    const body = document.getElementById("bmModalBody");
    body.innerHTML = bodyHtml;
    document.getElementById("bmModalBg").classList.add("open");
    return body;
  }

  function closeModal() {
    const bg = document.getElementById("bmModalBg");
    if (bg) bg.classList.remove("open");
  }

  // ==================== FULL-SCREEN BOOKMARKS VIEW ====================
  function openBookmarksScreen(initialCatId) {
    ensureUI();
    loadAndSyncState();
    if (initialCatId) activeFilterCatId = initialCatId;
    const cats = getCategories();
    if (activeFilterCatId !== "all" && !cats.some((c) => c.id === activeFilterCatId)) {
      activeFilterCatId = "all";
    }
    const inp = document.getElementById("bmSearchInput");
    if (inp) inp.value = activeSearchQuery;
    renderBookmarksScreen();
    document.getElementById("bookmarksOverlay").classList.add("open");
  }

  function closeBookmarksScreen() {
    const fs = document.getElementById("bookmarksOverlay");
    if (fs) fs.classList.remove("open");
  }

  function renderBookmarksScreen() {
    ensureUI();
    const cats = getCategories();
    const allBms = getBookmarks();
    const strip = document.getElementById("bmCatFilterChips");
    if (strip) {
      const counts = {};
      allBms.forEach((b) => { counts[b.categoryId] = (counts[b.categoryId] || 0) + 1; });
      let html =
        '<button type="button" class="bm-cat-chip ' + (activeFilterCatId === "all" ? "active" : "") + '" id="bmFilterChip_all" data-bm-filter="all" role="tab" aria-selected="' + (activeFilterCatId === "all") + '">' +
          '<span>الكل</span><span class="bm-chip-cnt">(' + toAr(allBms.length) + ')</span>' +
        '</button>';
      cats.forEach((c) => {
        const cnt = counts[c.id] || 0;
        const active = activeFilterCatId === c.id;
        html +=
          '<button type="button" class="bm-cat-chip ' + (active ? "active" : "") + '" id="bmFilterChip_' + escHtml(c.id) + '" data-bm-filter="' + escHtml(c.id) + '" role="tab" aria-selected="' + active + '">' +
            '<span class="bm-cat-dot" style="background:' + escHtml(c.color) + '"></span>' +
            '<span>' + escHtml(c.name) + '</span>' +
            '<span class="bm-chip-cnt">(' + toAr(cnt) + ')</span>' +
          '</button>';
      });
      html +=
        '<button type="button" class="bm-cat-chip add-chip" id="bmFilterAddCatBtn">+ تصنيف جديد</button>';
      strip.innerHTML = html;

      strip.querySelectorAll("[data-bm-filter]").forEach((btn) => {
        btn.addEventListener("click", () => {
          activeFilterCatId = btn.getAttribute("data-bm-filter") || "all";
          renderBookmarksScreen();
        });
      });
      const addBtn = document.getElementById("bmFilterAddCatBtn");
      if (addBtn) addBtn.addEventListener("click", () => openCategoryManagerModal(true));
    }
    renderBookmarksListOnly();
    syncExternalBadges();
  }

  function renderBookmarksListOnly() {
    const listEl = document.getElementById("bmFullList");
    if (!listEl) return;
    const allBms = getBookmarks();
    const cats = getCategories();
    const catMap = new Map(cats.map((c) => [c.id, c]));
    const q = normAr(activeSearchQuery);

    const filtered = allBms.filter((b) => {
      if (activeFilterCatId !== "all" && b.categoryId !== activeFilterCatId) return false;
      if (!q) return true;
      const c = catMap.get(b.categoryId);
      const cleanName = cleanSurahTitle(b.surahName, b.surahNum);
      const hay = normAr(cleanName + " " + (b.note || "") + " " + (c ? c.name : "") + " " + toAr(b.page) + " " + b.page);
      return hay.includes(q);
    });

    if (!filtered.length) {
      const msg = q ? "مفيش علامات مطابقة للبحث" : "مفيش علامات في التصنيف ده";
      const sub = q
        ? "جرّب كلمة تانية من اسم السورة أو من الملاحظة."
        : "اضغط على أيقونة النجمة ★ في صفحة المصحف لحفظ آية في التصنيف ده مع ملاحظة اختيارية.";
      listEl.innerHTML =
        '<div class="bm-empty-card" id="bmEmptyState">' +
          '<div class="bm-empty-ic" aria-hidden="true">' + iconSvg("ic-star", "mh-ic") + '</div>' +
          '<div class="bm-empty-title" id="bmEmptyTitle">' + msg + '</div>' +
          '<div class="bm-empty-sub">' + sub + '</div>' +
        '</div>';
      return;
    }

    listEl.innerHTML = filtered.map((b) => {
      const cat = catMap.get(b.categoryId) || getCategoryById(GENERAL_CAT_ID);
      const ayahLabel = b.ayahNum > 0 ? (" • آية " + toAr(b.ayahNum)) : "";
      const cleanName = cleanSurahTitle(b.surahName, b.surahNum);
      const titleTxt = escHtml(cleanName) + ayahLabel;
      const dateTxt = formatArDate(b.savedAt);
      const noteHtml = b.note
        ? '<div class="bm-note-box" data-bm-note-id="' + escHtml(b.id) + '">' + escHtml(b.note) + '</div>'
        : "";
      return (
        '<article class="bm-card" id="bmCard_' + escHtml(b.id) + '" data-bm-id="' + escHtml(b.id) + '">' +
          '<div class="bm-card-main" data-bm-open="' + escHtml(b.id) + '">' +
            '<div class="bm-card-info">' +
              '<div class="bm-card-title">' + titleTxt + '</div>' +
              '<div class="bm-card-meta">' +
                '<span class="bm-cat-pill" style="border-color:' + escHtml(cat.color) + '66">' +
                  '<span class="bm-cat-dot" style="background:' + escHtml(cat.color) + '"></span>' +
                  '<span>' + escHtml(cat.name) + '</span>' +
                '</span>' +
                '<span>' + dateTxt + '</span>' +
              '</div>' +
            '</div>' +
            '<span class="bm-page-badge">ص ' + toAr(b.page) + '</span>' +
          '</div>' +
          noteHtml +
          '<div class="bm-card-actions">' +
            '<button type="button" class="bm-act-btn" data-bm-act="edit-note" data-bm-id="' + escHtml(b.id) + '">' + iconSvg("ic-highlight") + '<span>' + (b.note ? "تعديل الملاحظة" : "إضافة ملاحظة") + '</span></button>' +
            '<button type="button" class="bm-act-btn" data-bm-act="move-cat" data-bm-id="' + escHtml(b.id) + '">' + iconSvg("ic-frame") + '<span>نقل لتصنيف</span></button>' +
            '<button type="button" class="bm-act-btn danger" data-bm-act="delete" data-bm-id="' + escHtml(b.id) + '">' + iconSvg("ic-close") + '<span>حذف</span></button>' +
          '</div>' +
        '</article>'
      );
    }).join("");

    // Wire row clicks & actions
    listEl.querySelectorAll("[data-bm-open]").forEach((el) => {
      el.addEventListener("click", () => {
        const id = el.getAttribute("data-bm-open");
        const bm = getBookmarks().find((x) => x.id === id);
        if (!bm) return;
        closeBookmarksScreen();
        if (typeof onOpenBookmarkTarget === "function") {
          onOpenBookmarkTarget(bm);
        } else {
          let u = "mushaf.html?p=" + (Number(bm.page) || 1);
          if (Number(bm.surahNum) > 0) u += "&s=" + Number(bm.surahNum);
          if (Number(bm.ayahNum) > 0) u += "&a=" + Number(bm.ayahNum);
          location.href = u;
        }
      });
    });

    listEl.querySelectorAll("[data-bm-act]").forEach((btn) => {
      btn.addEventListener("click", (e) => {
        e.stopPropagation();
        const act = btn.getAttribute("data-bm-act");
        const id = btn.getAttribute("data-bm-id");
        const bm = getBookmarks().find((x) => x.id === id);
        if (!bm) return;
        if (act === "edit-note") openEditNoteModal(bm);
        else if (act === "move-cat") openMoveCategoryModal(bm);
        else if (act === "delete") {
          if (window.confirm("حذف هذه العلامة؟")) {
            deleteBookmarkById(bm.id);
            renderBookmarksScreen();
            notifyToast("تم حذف العلامة");
          }
        }
      });
    });
  }

  // ==================== SAVE BOOKMARK SHEET (FROM MUSHAF ★) ====================
  function openSaveBookmarkSheet(target, forceAddNew) {
    ensureUI();
    loadAndSyncState();
    const pg = Math.max(1, Math.min(604, Number(target.page) || 1));
    const sn = Math.max(0, Number(target.surahNum) || 0);
    const an = Math.max(0, Number(target.ayahNum) || 0);
    const sName = cleanSurahTitle(target.surahName, sn);
    const ayahLbl = an > 0 ? (" — آية " + toAr(an)) : "";
    const targetDisplay = sName + ayahLbl;

    const existingList = findBookmarksForTarget(pg, sn, an);
    if (existingList.length && !forceAddNew) {
      openExistingBookmarkSheet({ page: pg, surahNum: sn, ayahNum: an, surahName: sName, display: targetDisplay }, existingList);
      return;
    }

    const cats = getCategories();
    let chosenCatId = getLastCategoryId();
    if (!cats.some((c) => c.id === chosenCatId)) chosenCatId = GENERAL_CAT_ID;
    let savedRecord = null;
    let newCatColor = COLOR_PALETTE[0];

    function renderSaveBody() {
      const curCats = getCategories();
      const chipsHtml = curCats.map((c) => {
        const active = c.id === chosenCatId;
        return (
          '<button type="button" class="bm-cat-chip ' + (active ? "active" : "") + '" id="bmSaveCat_' + escHtml(c.id) + '" data-save-cat="' + escHtml(c.id) + '">' +
            '<span class="bm-cat-dot" style="background:' + escHtml(c.color) + '"></span>' +
            '<span>' + escHtml(c.name) + '</span>' +
          '</button>'
        );
      }).join("") +
      '<button type="button" class="bm-cat-chip add-chip" id="bmSaveNewCatBtn">+ تصنيف جديد</button>';

      const chosenCat = getCategoryById(chosenCatId);
      const statusHtml = savedRecord
        ? '<div class="bm-saved-banner" id="bmSaveConfirmBanner">' + iconSvg("ic-check-circle") + '<span>تم الحفظ فوراً في تصنيف «' + escHtml(chosenCat.name) + '» — أضف ملاحظة اختيارية أو أغلق.</span></div>'
        : '';

      const body = openModal("حفظ علامة مصنّفة",
        '<div class="bm-target-pill" id="bmSaveTargetPill">' +
          '<span>' + escHtml(targetDisplay) + '</span>' +
          '<span class="bm-page-badge">ص ' + toAr(pg) + '</span>' +
        '</div>' +
        statusHtml +
        '<div>' +
          '<span class="bm-field-label">اختر التصنيف (الضغط يحفظ فوراً):</span>' +
          '<div class="bm-cat-strip" id="bmSaveCatChips" style="padding:4px 0 2px;">' + chipsHtml + '</div>' +
        '</div>' +
        '<div class="bm-newcat-box" id="bmSaveInlineNewCat" style="display:none;">' +
          '<span class="bm-field-label" style="margin:0;">إضافة تصنيف جديد</span>' +
          '<input type="text" class="bm-text-input" id="bmInlineNewCatName" maxlength="24" placeholder="مثال: أذكار، ورد الجمعة…" />' +
          '<div class="bm-swatch-row" id="bmInlineNewCatColors">' +
            COLOR_PALETTE.map((col, idx) =>
              '<button type="button" class="bm-swatch ' + (col === newCatColor ? "selected" : "") + '" data-sw="' + col + '" style="background:' + col + '" aria-label="لون ' + toAr(idx + 1) + '"></button>'
            ).join("") +
          '</div>' +
          '<div class="bm-btn-row">' +
            '<button type="button" class="bm-btn-primary" id="bmInlineNewCatSave">إنشاء وحفظ العلامة</button>' +
            '<button type="button" class="bm-btn-secondary" id="bmInlineNewCatCancel">إلغاء</button>' +
          '</div>' +
        '</div>' +
        '<div>' +
          '<label class="bm-field-label" for="bmSaveNoteInput">ملاحظة اختيارية (تدبّر، موضع مراجعة…):</label>' +
          '<textarea class="bm-textarea" id="bmSaveNoteInput" maxlength="400" placeholder="اكتب ملاحظتك هنا (اختياري)…">' + escHtml(savedRecord ? savedRecord.note : "") + '</textarea>' +
        '</div>' +
        '<div class="bm-btn-row">' +
          '<button type="button" class="bm-btn-primary" id="bmSaveSubmitBtn">' + (savedRecord ? "حفظ الملاحظة وإغلاق ✓" : ("حفظ في «" + escHtml(chosenCat.name) + "» ✓")) + '</button>' +
          (savedRecord ? '<button type="button" class="bm-btn-danger" id="bmSaveUndoDeleteBtn">حذف</button>' : '') +
        '</div>'
      );

      // Category chip tap -> IMMEDIATE SAVE in that category, keeping the sheet open for optional note!
      body.querySelectorAll("[data-save-cat]").forEach((btn) => {
        btn.addEventListener("click", () => {
          const cid = btn.getAttribute("data-save-cat");
          const curNote = (document.getElementById("bmSaveNoteInput")?.value || "").trim();
          chosenCatId = cid;
          if (savedRecord) {
            savedRecord = updateBookmark(savedRecord.id, { categoryId: cid, note: curNote }) || savedRecord;
          } else {
            savedRecord = saveBookmark({ page: pg, surahNum: sn, ayahNum: an, surahName: sName, categoryId: cid, note: curNote });
          }
          const catObj = getCategoryById(cid);
          notifyToast("تم الحفظ في «" + catObj.name + "» ★");
          syncExternalBadges();
          renderSaveBody();
        });
      });

      // "+ تصنيف جديد" toggle
      const newBtn = document.getElementById("bmSaveNewCatBtn");
      const newBox = document.getElementById("bmSaveInlineNewCat");
      if (newBtn && newBox) {
        newBtn.addEventListener("click", () => {
          newBox.style.display = newBox.style.display === "none" ? "flex" : "none";
          const inp = document.getElementById("bmInlineNewCatName");
          if (newBox.style.display === "flex" && inp) inp.focus();
        });
      }
      body.querySelectorAll("#bmInlineNewCatColors [data-sw]").forEach((sw) => {
        sw.addEventListener("click", () => {
          newCatColor = sw.getAttribute("data-sw");
          body.querySelectorAll("#bmInlineNewCatColors .bm-swatch").forEach((x) => x.classList.toggle("selected", x === sw));
        });
      });
      const cancelNew = document.getElementById("bmInlineNewCatCancel");
      if (cancelNew && newBox) cancelNew.addEventListener("click", () => { newBox.style.display = "none"; });

      const saveNew = document.getElementById("bmInlineNewCatSave");
      if (saveNew) {
        saveNew.addEventListener("click", () => {
          const nm = (document.getElementById("bmInlineNewCatName")?.value || "").trim();
          const res = addCategory(nm, newCatColor);
          if (!res.ok) { notifyToast(res.error); return; }
          chosenCatId = res.category.id;
          const curNote = (document.getElementById("bmSaveNoteInput")?.value || "").trim();
          if (savedRecord) {
            savedRecord = updateBookmark(savedRecord.id, { categoryId: chosenCatId, note: curNote }) || savedRecord;
          } else {
            savedRecord = saveBookmark({ page: pg, surahNum: sn, ayahNum: an, surahName: sName, categoryId: chosenCatId, note: curNote });
          }
          notifyToast("تم إنشاء «" + res.category.name + "» وحفظ العلامة ★");
          syncExternalBadges();
          renderSaveBody();
        });
      }

      // Main Submit / Save Note button
      const submitBtn = document.getElementById("bmSaveSubmitBtn");
      if (submitBtn) {
        submitBtn.addEventListener("click", () => {
          const curNote = (document.getElementById("bmSaveNoteInput")?.value || "").trim();
          if (savedRecord) {
            updateBookmark(savedRecord.id, { categoryId: chosenCatId, note: curNote });
            notifyToast(curNote ? "تم حفظ الملاحظة ✓" : "تم حفظ العلامة ✓");
          } else {
            savedRecord = saveBookmark({ page: pg, surahNum: sn, ayahNum: an, surahName: sName, categoryId: chosenCatId, note: curNote });
            notifyToast("تم الحفظ في «" + getCategoryById(chosenCatId).name + "» ★");
          }
          syncExternalBadges();
          closeModal();
        });
      }

      const undoDel = document.getElementById("bmSaveUndoDeleteBtn");
      if (undoDel && savedRecord) {
        undoDel.addEventListener("click", () => {
          deleteBookmarkById(savedRecord.id);
          syncExternalBadges();
          notifyToast("تم حذف العلامة");
          closeModal();
        });
      }
    }

    renderSaveBody();
  }

  function openExistingBookmarkSheet(target, existingList) {
    const rowsHtml = existingList.map((b) => {
      const cat = getCategoryById(b.categoryId);
      return (
        '<div class="bm-existing-item" id="bmExistingItem_' + escHtml(b.id) + '">' +
          '<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">' +
            '<span class="bm-cat-pill" style="border-color:' + escHtml(cat.color) + '66">' +
              '<span class="bm-cat-dot" style="background:' + escHtml(cat.color) + '"></span>' +
              '<span>' + escHtml(cat.name) + '</span>' +
            '</span>' +
            '<span style="font-size:0.7rem;color:var(--bm-muted);font-weight:700;">' + formatArDate(b.savedAt) + '</span>' +
          '</div>' +
          (b.note ? '<div class="bm-note-box">' + escHtml(b.note) + '</div>' : '') +
          '<div class="bm-btn-row">' +
            '<button type="button" class="bm-btn-secondary" data-ex-edit="' + escHtml(b.id) + '" style="flex:1;">' + (b.note ? "تعديل الملاحظة" : "إضافة ملاحظة") + '</button>' +
            '<button type="button" class="bm-btn-danger" id="bmExistingDeleteBtn_' + escHtml(b.id) + '" data-ex-del="' + escHtml(b.id) + '">حذف العلامة</button>' +
          '</div>' +
        '</div>'
      );
    }).join("");

    const body = openModal("العلامة محفوظة بالفعل",
      '<div class="bm-target-pill">' +
        '<span>' + escHtml(target.display) + '</span>' +
        '<span class="bm-page-badge">ص ' + toAr(target.page) + '</span>' +
      '</div>' +
      '<div id="bmExistingBox" style="display:flex;flex-direction:column;gap:9px;">' + rowsHtml + '</div>' +
      '<div class="bm-btn-row">' +
        '<button type="button" class="bm-btn-secondary" id="bmExistingAddAnotherCatBtn" style="flex:1;">+ حفظ في تصنيف آخر</button>' +
        '<button type="button" class="bm-btn-primary" id="bmExistingOpenAllBtn">عرض كل العلامات</button>' +
      '</div>'
    );

    body.querySelectorAll("[data-ex-del]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const id = btn.getAttribute("data-ex-del");
        deleteBookmarkById(id);
        syncExternalBadges();
        notifyToast("تم حذف العلامة");
        closeModal();
      });
    });
    body.querySelectorAll("[data-ex-edit]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const id = btn.getAttribute("data-ex-edit");
        const bm = getBookmarks().find((x) => x.id === id);
        if (bm) openEditNoteModal(bm);
      });
    });
    const addAnother = document.getElementById("bmExistingAddAnotherCatBtn");
    if (addAnother) addAnother.addEventListener("click", () => openSaveBookmarkSheet(target, true));
    const openAll = document.getElementById("bmExistingOpenAllBtn");
    if (openAll) openAll.addEventListener("click", () => { closeModal(); openBookmarksScreen(); });
  }

  // ==================== EDIT NOTE & MOVE CATEGORY MODALS ====================
  function openEditNoteModal(bm) {
    const ayahLbl = bm.ayahNum > 0 ? (" • آية " + toAr(bm.ayahNum)) : "";
    openModal("تعديل الملاحظة",
      '<div class="bm-target-pill"><span>' + escHtml(cleanSurahTitle(bm.surahName, bm.surahNum)) + ayahLbl + '</span><span class="bm-page-badge">ص ' + toAr(bm.page) + '</span></div>' +
      '<div>' +
        '<label class="bm-field-label" for="bmEditNoteTextarea">الملاحظة:</label>' +
        '<textarea class="bm-textarea" id="bmEditNoteTextarea" maxlength="400" placeholder="اكتب ملاحظتك هنا…">' + escHtml(bm.note || "") + '</textarea>' +
      '</div>' +
      '<div class="bm-btn-row">' +
        '<button type="button" class="bm-btn-primary" id="bmEditNoteSaveBtn">حفظ الملاحظة ✓</button>' +
        '<button type="button" class="bm-btn-secondary" id="bmEditNoteCancelBtn">إلغاء</button>' +
      '</div>'
    );
    const ta = document.getElementById("bmEditNoteTextarea");
    if (ta) ta.focus();
    document.getElementById("bmEditNoteSaveBtn")?.addEventListener("click", () => {
      updateBookmark(bm.id, { note: ta ? ta.value : "" });
      notifyToast("تم تحديث الملاحظة ✓");
      closeModal();
      if (document.getElementById("bookmarksOverlay")?.classList.contains("open")) renderBookmarksScreen();
    });
    document.getElementById("bmEditNoteCancelBtn")?.addEventListener("click", closeModal);
  }

  function openMoveCategoryModal(bm) {
    const cats = getCategories();
    const ayahLbl = bm.ayahNum > 0 ? (" • آية " + toAr(bm.ayahNum)) : "";
    const chipsHtml = cats.map((c) => {
      const active = c.id === bm.categoryId;
      return (
        '<button type="button" class="bm-cat-chip ' + (active ? "active" : "") + '" data-move-to="' + escHtml(c.id) + '">' +
          '<span class="bm-cat-dot" style="background:' + escHtml(c.color) + '"></span>' +
          '<span>' + escHtml(c.name) + '</span>' +
        '</button>'
      );
    }).join("");

    const body = openModal("نقل العلامة إلى تصنيف",
      '<div class="bm-target-pill"><span>' + escHtml(cleanSurahTitle(bm.surahName, bm.surahNum)) + ayahLbl + '</span><span class="bm-page-badge">ص ' + toAr(bm.page) + '</span></div>' +
      '<div class="bm-cat-strip" id="bmMoveCatChips" style="padding:4px 0;flex-wrap:wrap;">' + chipsHtml + '</div>'
    );
    body.querySelectorAll("[data-move-to]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const cid = btn.getAttribute("data-move-to");
        updateBookmark(bm.id, { categoryId: cid });
        notifyToast("تم نقل العلامة إلى «" + getCategoryById(cid).name + "»");
        closeModal();
        if (document.getElementById("bookmarksOverlay")?.classList.contains("open")) renderBookmarksScreen();
      });
    });
  }

  // ==================== CATEGORY MANAGER MODAL ====================
  function openCategoryManagerModal(focusAdd) {
    let selectedNewColor = COLOR_PALETTE[0];
    let editingCatId = null;
    let editColor = COLOR_PALETTE[0];

    function renderManager() {
      const cats = getCategories();
      const bms = getBookmarks();
      const counts = {};
      bms.forEach((b) => { counts[b.categoryId] = (counts[b.categoryId] || 0) + 1; });

      const rowsHtml = cats.map((c) => {
        const cnt = counts[c.id] || 0;
        const isGeneral = c.id === GENERAL_CAT_ID;
        const isEditing = editingCatId === c.id;
        if (isEditing) {
          return (
            '<div class="bm-catmgr-row" id="bmCatMgrRow_' + escHtml(c.id) + '">' +
              '<input type="text" class="bm-text-input" id="bmEditCatNameInput" maxlength="24" value="' + escHtml(c.name) + '" />' +
              '<div class="bm-swatch-row">' +
                COLOR_PALETTE.map((col) =>
                  '<button type="button" class="bm-swatch ' + (col === editColor ? "selected" : "") + '" data-edit-sw="' + col + '" style="background:' + col + '"></button>'
                ).join("") +
              '</div>' +
              '<div class="bm-btn-row">' +
                '<button type="button" class="bm-btn-primary" id="bmEditCatSaveBtn">حفظ التعديل</button>' +
                '<button type="button" class="bm-btn-secondary" id="bmEditCatCancelBtn">إلغاء</button>' +
              '</div>' +
            '</div>'
          );
        }
        return (
          '<div class="bm-catmgr-row" id="bmCatMgrRow_' + escHtml(c.id) + '">' +
            '<div class="bm-catmgr-top">' +
              '<div class="bm-catmgr-name">' +
                '<span class="bm-cat-dot" style="width:12px;height:12px;background:' + escHtml(c.color) + '"></span>' +
                '<span>' + escHtml(c.name) + '</span>' +
                '<span style="font-size:0.72rem;color:var(--bm-muted);">(' + toAr(cnt) + ')</span>' +
                (isGeneral ? '<span class="bm-default-tag">افتراضي</span>' : '') +
              '</div>' +
              '<div style="display:flex;gap:6px;">' +
                '<button type="button" class="bm-act-btn" data-cat-edit="' + escHtml(c.id) + '">تعديل</button>' +
                (isGeneral ? '' : '<button type="button" class="bm-act-btn danger" style="margin:0;" data-cat-del="' + escHtml(c.id) + '">حذف</button>') +
              '</div>' +
            '</div>' +
          '</div>'
        );
      }).join("");

      const body = openModal("إدارة التصنيفات",
        '<div class="bm-newcat-box" id="bmCatMgrAddBox">' +
          '<span class="bm-field-label" style="margin:0;">إضافة تصنيف جديد</span>' +
          '<input type="text" class="bm-text-input" id="bmNewCatName" maxlength="24" placeholder="اسم التصنيف الجديد…" />' +
          '<div class="bm-swatch-row" id="bmNewCatColors">' +
            COLOR_PALETTE.map((col, idx) =>
              '<button type="button" class="bm-swatch ' + (col === selectedNewColor ? "selected" : "") + '" data-new-sw="' + col + '" style="background:' + col + '" aria-label="لون ' + toAr(idx + 1) + '"></button>'
            ).join("") +
          '</div>' +
          '<button type="button" class="bm-btn-primary" id="bmAddCatSubmitBtn">+ إضافة التصنيف</button>' +
        '</div>' +
        '<div id="bmCatManagerList" style="display:flex;flex-direction:column;gap:8px;">' + rowsHtml + '</div>'
      );

      body.querySelectorAll("[data-new-sw]").forEach((sw) => {
        sw.addEventListener("click", () => {
          selectedNewColor = sw.getAttribute("data-new-sw");
          body.querySelectorAll("[data-new-sw]").forEach((x) => x.classList.toggle("selected", x === sw));
        });
      });

      const addBtn = document.getElementById("bmAddCatSubmitBtn");
      if (addBtn) {
        addBtn.addEventListener("click", () => {
          const inp = document.getElementById("bmNewCatName");
          const res = addCategory(inp ? inp.value : "", selectedNewColor);
          if (!res.ok) { notifyToast(res.error); return; }
          notifyToast("تمت إضافة تصنيف «" + res.category.name + "»");
          renderManager();
          if (document.getElementById("bookmarksOverlay")?.classList.contains("open")) renderBookmarksScreen();
        });
      }

      body.querySelectorAll("[data-cat-edit]").forEach((btn) => {
        btn.addEventListener("click", () => {
          editingCatId = btn.getAttribute("data-cat-edit");
          const cat = getCategoryById(editingCatId);
          editColor = cat ? cat.color : COLOR_PALETTE[0];
          renderManager();
        });
      });

      body.querySelectorAll("[data-edit-sw]").forEach((sw) => {
        sw.addEventListener("click", () => {
          editColor = sw.getAttribute("data-edit-sw");
          body.querySelectorAll("[data-edit-sw]").forEach((x) => x.classList.toggle("selected", x === sw));
        });
      });

      const saveEditBtn = document.getElementById("bmEditCatSaveBtn");
      if (saveEditBtn && editingCatId) {
        saveEditBtn.addEventListener("click", () => {
          const nm = document.getElementById("bmEditCatNameInput")?.value || "";
          const res = updateCategory(editingCatId, nm, editColor);
          if (!res.ok) { notifyToast(res.error); return; }
          editingCatId = null;
          notifyToast("تم تحديث التصنيف ✓");
          renderManager();
          if (document.getElementById("bookmarksOverlay")?.classList.contains("open")) renderBookmarksScreen();
        });
      }
      const cancelEditBtn = document.getElementById("bmEditCatCancelBtn");
      if (cancelEditBtn) {
        cancelEditBtn.addEventListener("click", () => { editingCatId = null; renderManager(); });
      }

      body.querySelectorAll("[data-cat-del]").forEach((btn) => {
        btn.addEventListener("click", () => {
          const cid = btn.getAttribute("data-cat-del");
          const cat = getCategoryById(cid);
          const cnt = counts[cid] || 0;
          const confirmMsg = cnt > 0
            ? ("تصنيف «" + cat.name + "» فيه " + toAr(cnt) + " علامة — لو حذفته هتتنقل كلها تلقائياً لتصنيف «عام». متأكد من الحذف؟")
            : ("هل تريد حذف تصنيف «" + cat.name + "»؟");
          if (!window.confirm(confirmMsg)) return;
          const res = deleteCategory(cid);
          if (!res.ok) { notifyToast(res.error); return; }
          if (activeFilterCatId === cid) activeFilterCatId = "all";
          notifyToast(res.moved > 0 ? ("تم حذف «" + cat.name + "» ونقل " + toAr(res.moved) + " علامة إلى «عام»") : ("تم حذف تصنيف «" + cat.name + "»"));
          renderManager();
          if (document.getElementById("bookmarksOverlay")?.classList.contains("open")) renderBookmarksScreen();
        });
      });

      if (focusAdd) {
        const inp = document.getElementById("bmNewCatName");
        if (inp) setTimeout(() => inp.focus(), 60);
      }
    }

    renderManager();
  }

  function syncExternalBadges() {
    const cnt = getBookmarks().length;
    const badge = document.getElementById("openBookmarksCountBadge");
    if (badge) badge.textContent = toAr(cnt);
    if (typeof window.__minhajSyncMushafStarBtn === "function") {
      try { window.__minhajSyncMushafStarBtn(); } catch (_) {}
    }
  }

  function setOpenBookmarkHandler(fn) {
    onOpenBookmarkTarget = fn;
  }

  // Auto-run migration & cross-tab sync
  window.addEventListener("storage", (ev) => {
    if (ev && ev.key === STORAGE_KEY) {
      loadAndSyncState();
      syncExternalBadges();
      if (document.getElementById("bookmarksOverlay")?.classList.contains("open")) renderBookmarksScreen();
    }
  });
  window.addEventListener("pageshow", () => { loadAndSyncState(); syncExternalBadges(); });
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") { loadAndSyncState(); syncExternalBadges(); }
  });

  window.__minhajBookmarks = {
    DEFAULT_CATEGORIES,
    COLOR_PALETTE,
    GENERAL_CAT_ID,
    toAr,
    formatArDate,
    cleanSurahTitle,
    loadAndSyncState,
    getCategories,
    getCategoryById,
    getBookmarks,
    getLastCategoryId,
    findBookmarksForTarget,
    saveBookmark,
    updateBookmark,
    deleteBookmarkById,
    addCategory,
    updateCategory,
    deleteCategory,
    openBookmarksScreen,
    closeBookmarksScreen,
    openSaveBookmarkSheet,
    openCategoryManagerModal,
    openEditNoteModal,
    openMoveCategoryModal,
    syncExternalBadges,
    setOpenBookmarkHandler
  };
})();
