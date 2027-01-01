/* ==========================================================================
   مِنْهاج v3 — المرحلة ١٤.٢: مشاركة الذكر والآية كصورة (١٠٨٠×١٣٥٠)
   - تحميل الخط صراحةً (document.fonts.load + document.fonts.ready) قبل أي قياس
   - قياس فعلي عبر getBoundingClientRect على نفس خصائص العنصر قبل الرسم
   - رسم عبر SVG <foreignObject> بـ white-space: normal وline-height صريح (صفر تقسيم يدوي)
   - صفر مكتبات خارجية • أوفلاين بالكامل • هوية زمردية وذهبية ثابتة
   ========================================================================== */
(function () {
  "use strict";

  const IMG_W = 1080;
  const IMG_H = 1350;
  const PAD_X = 104;
  const CONTENT_W = IMG_W - PAD_X * 2; // 872px
  const SAFE_TOP = 152;
  const SAFE_BOTTOM = 1184;
  const SAFE_H = SAFE_BOTTOM - SAFE_TOP; // 1032px
  const MAIN_FONT_FAMILY = '"Amiri", serif';
  const REF_FONT_FAMILY = '"Cairo", sans-serif';

  let embeddedFontCssPromise = null;

  function showToastMsg(msg) {
    const B = window.__minhajBridge;
    if (B && typeof B.showToast === "function") {
      B.showToast(msg);
    }
  }

  function toAr(n) {
    const B = window.__minhajBridge;
    if (B && typeof B.toArabicDigits === "function") return B.toArabicDigits(n);
    return String(n === null || n === undefined ? "" : n).replace(/[0-9]/g, (d) => "٠١٢٣٤٥٦٧٨٩"[Number(d)]);
  }

  function escXml(s) {
    return String(s === null || s === undefined ? "" : s)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function arrayBufferToBase64(buf) {
    const bytes = new Uint8Array(buf);
    let bin = "";
    const chunk = 0x8000;
    for (let i = 0; i < bytes.length; i += chunk) {
      bin += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk));
    }
    return btoa(bin);
  }

  async function loadFontFaceCss(family, weight, url) {
    try {
      const res = await fetch(url, { cache: "force-cache" });
      if (!res.ok) return "";
      const buf = await res.arrayBuffer();
      const b64 = arrayBufferToBase64(buf);
      return '@font-face{font-family:"' + family + '";font-weight:' + weight + ';font-style:normal;src:url("data:font/woff2;base64,' + b64 + '") format("woff2");}';
    } catch (_) {
      return "";
    }
  }

  function getEmbeddedFontCss() {
    if (embeddedFontCssPromise) return embeddedFontCssPromise;
    embeddedFontCssPromise = Promise.all([
      loadFontFaceCss("Amiri", 400, "../v2/amiri-arabic-400-normal.woff2"),
      loadFontFaceCss("Amiri", 700, "../v2/amiri-arabic-700-normal.woff2"),
      loadFontFaceCss("Cairo", 700, "../v2/cairo-arabic-700-normal.woff2")
    ]).then((parts) => {
      const css = parts.filter(Boolean).join("\n");
      if (!css) embeddedFontCssPromise = null;
      return css;
    }).catch(() => {
      embeddedFontCssPromise = null;
      return "";
    });
    return embeddedFontCssPromise;
  }

  async function ensureFontsLoaded() {
    try {
      if (document.fonts && typeof document.fonts.load === "function") {
        await Promise.all([
          document.fonts.load("400 54px Amiri"),
          document.fonts.load("700 32px Amiri"),
          document.fonts.load("700 27px Cairo")
        ]);
      }
      if (document.fonts && document.fonts.ready) {
        await document.fonts.ready;
      }
    } catch (_) {}
  }

  // Measure using getBoundingClientRect() AFTER fonts are loaded, on the exact same CSS box
  function measureBestLayout(mainText, sourceText) {
    const probe = document.createElement("div");
    probe.setAttribute("dir", "rtl");
    probe.setAttribute("lang", "ar");
    probe.style.cssText =
      "position:fixed;left:-99999px;top:0;width:" + CONTENT_W + "px;visibility:hidden;pointer-events:none;" +
      "box-sizing:border-box;display:flex;flex-direction:column;align-items:center;text-align:center;direction:rtl;";

    const mainEl = document.createElement("div");
    mainEl.style.cssText =
      "width:100%;font-family:" + MAIN_FONT_FAMILY + ";font-weight:400;white-space:normal;word-break:normal;";
    mainEl.textContent = mainText;
    probe.appendChild(mainEl);

    let refEl = null;
    if (sourceText) {
      const divEl = document.createElement("div");
      divEl.style.cssText = "width:140px;height:2px;margin:28px auto 22px;flex-shrink:0;";
      probe.appendChild(divEl);

      refEl = document.createElement("div");
      refEl.style.cssText =
        "width:100%;font-family:" + REF_FONT_FAMILY + ";font-weight:700;white-space:normal;line-height:1.55;";
      refEl.textContent = sourceText;
      probe.appendChild(refEl);
    }

    document.body.appendChild(probe);

    let fontSize = 54;
    let lineHeight = 2.15;
    let refSize = 27;

    while (fontSize >= 18) {
      lineHeight = fontSize >= 40 ? 2.15 : (fontSize >= 28 ? 2.0 : 1.88);
      refSize = fontSize >= 32 ? 27 : 23;
      mainEl.style.fontSize = fontSize + "px";
      mainEl.style.lineHeight = String(lineHeight);
      if (refEl) refEl.style.fontSize = refSize + "px";
      const h = probe.getBoundingClientRect().height;
      if (h <= SAFE_H) break;
      fontSize -= 2;
    }

    probe.remove();
    return { fontSize, lineHeight, refSize };
  }

  function buildCardSvg(mainText, sourceText, fontCss, layout) {
    const safeMain = escXml(mainText);
    const safeSource = escXml(sourceText);

    const sourceHtml = sourceText
      ? (
        '<div class="divider"></div>' +
        '<div class="ref-text" style="font-size:' + layout.refSize + 'px;">' + safeSource + '</div>'
      )
      : "";

    return (
      '<svg xmlns="http://www.w3.org/2000/svg" width="' + IMG_W + '" height="' + IMG_H + '" viewBox="0 0 ' + IMG_W + ' ' + IMG_H + '">' +
        '<defs>' +
          '<radialGradient id="bgG" cx="50%" cy="36%" r="72%">' +
            '<stop offset="0%" stop-color="#123A2B"/>' +
            '<stop offset="58%" stop-color="#092118"/>' +
            '<stop offset="100%" stop-color="#04110C"/>' +
          '</radialGradient>' +
        '</defs>' +
        '<rect x="0" y="0" width="' + IMG_W + '" height="' + IMG_H + '" fill="url(#bgG)"/>' +
        '<rect x="42" y="42" width="' + (IMG_W - 84) + '" height="' + (IMG_H - 84) + '" fill="none" stroke="#D4AF37" stroke-width="3"/>' +
        '<rect x="58" y="58" width="' + (IMG_W - 116) + '" height="' + (IMG_H - 116) + '" fill="none" stroke="rgba(212,175,55,0.42)" stroke-width="1.5"/>' +
        '<g stroke="#E6C667" stroke-width="2.5" fill="#E6C667">' +
          '<path d="M74 108 V74 H108" fill="none"/><circle cx="84" cy="84" r="3.2"/>' +
          '<path d="M1006 108 V74 H972" fill="none"/><circle cx="996" cy="84" r="3.2"/>' +
          '<path d="M74 1242 V1276 H108" fill="none"/><circle cx="84" cy="1266" r="3.2"/>' +
          '<path d="M1006 1242 V1276 H972" fill="none"/><circle cx="996" cy="1266" r="3.2"/>' +
        '</g>' +
        '<polygon points="540,102 550,112 540,122 530,112" fill="#D4AF37"/>' +
        '<g stroke="rgba(212,175,55,0.42)" stroke-width="1.5">' +
          '<line x1="400" y1="1248" x2="476" y2="1248"/>' +
          '<line x1="604" y1="1248" x2="680" y2="1248"/>' +
        '</g>' +
        '<foreignObject x="0" y="0" width="' + IMG_W + '" height="' + IMG_H + '">' +
          '<div xmlns="http://www.w3.org/1999/xhtml" dir="rtl" lang="ar" class="card-root">' +
            '<style>' +
              fontCss +
              '*{box-sizing:border-box;margin:0;padding:0;}' +
              '.card-root{width:1080px;height:1350px;position:relative;direction:rtl;font-family:' + MAIN_FONT_FAMILY + ';}' +
              '.center-box{position:absolute;top:' + SAFE_TOP + 'px;bottom:' + (IMG_H - SAFE_BOTTOM) + 'px;left:' + PAD_X + 'px;right:' + PAD_X + 'px;' +
                'display:flex;flex-direction:column;justify-content:center;align-items:center;text-align:center;}' +
              '.main-text{width:100%;color:#F7F2E7;font-family:' + MAIN_FONT_FAMILY + ';font-weight:400;' +
                'white-space:normal;word-break:normal;direction:rtl;}' +
              '.divider{width:140px;height:2px;background:rgba(212,175,55,0.55);margin:28px auto 22px;border-radius:2px;flex-shrink:0;}' +
              '.ref-text{width:100%;color:#E8D08C;font-family:' + REF_FONT_FAMILY + ';font-weight:700;white-space:normal;line-height:1.55;}' +
              '.sig{position:absolute;left:0;right:0;bottom:76px;text-align:center;color:#D4AF37;' +
                'font-family:' + MAIN_FONT_FAMILY + ';font-weight:700;font-size:32px;line-height:1.4;}' +
            '</style>' +
            '<div class="center-box">' +
              '<div class="main-text" style="font-size:' + layout.fontSize + 'px;line-height:' + layout.lineHeight + ';">' + safeMain + '</div>' +
              sourceHtml +
            '</div>' +
            '<div class="sig">مِنْهاج</div>' +
          '</div>' +
        '</foreignObject>' +
      '</svg>'
    );
  }

  async function renderToCanvas(dhikrText, sourceText) {
    const text = String(dhikrText || "").trim();
    const ref = String(sourceText || "").trim();

    await ensureFontsLoaded();
    const fontCss = await getEmbeddedFontCss();
    const layout = measureBestLayout(text, ref);
    const svgMarkup = buildCardSvg(text, ref, fontCss, layout);

    const canvas = document.createElement("canvas");
    canvas.width = IMG_W;
    canvas.height = IMG_H;
    const ctx = canvas.getContext("2d");

    const svgDataUrl = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svgMarkup);
    await new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => {
        ctx.drawImage(img, 0, 0, IMG_W, IMG_H);
        resolve();
      };
      img.onerror = (err) => reject(err);
      img.src = svgDataUrl;
    });

    return canvas;
  }

  async function renderToBlob(dhikrText, sourceText) {
    const canvas = await renderToCanvas(dhikrText, sourceText);
    return await new Promise((resolve) => {
      canvas.toBlob((blob) => resolve(blob), "image/png");
    });
  }

  function downloadBlob(blob, filename) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => {
      try { a.remove(); } catch (_) {}
      try { URL.revokeObjectURL(url); } catch (_) {}
    }, 800);
  }

  function formatAyahSubtitle(surahName, ayahNum) {
    let nm = String(surahName || "").trim();
    if (nm && nm.indexOf("سورة") !== 0 && nm.indexOf("سُورَة") !== 0) {
      nm = "سورة " + nm;
    }
    const numStr = (ayahNum !== undefined && ayahNum !== null && String(ayahNum).trim() !== "")
      ? (" — آية " + toAr(ayahNum))
      : "";
    return (nm + numStr).trim();
  }

  async function shareTextAsImage(opts) {
    const text = String((opts && opts.text) || "").trim();
    const source = String((opts && opts.source) || "").trim();
    const filename = (opts && opts.filename) || "minhaj-dhikr.png";
    const savedToast = (opts && opts.toast) || "تم حفظ الصورة ✓";
    const emptyToast = (opts && opts.emptyToast) || "لا يوجد نص لمشاركته حالياً";

    if (!text) {
      showToastMsg(emptyToast);
      return false;
    }

    let blob = null;
    try {
      blob = await renderToBlob(text, source);
    } catch (_) {
      blob = null;
    }
    if (!blob) {
      showToastMsg("تعذّر تجهيز الصورة");
      return false;
    }

    let sharedViaApi = false;
    try {
      if (typeof navigator !== "undefined" && typeof navigator.share === "function" && typeof File === "function") {
        const file = new File([blob], filename, { type: "image/png" });
        const canShareFiles = typeof navigator.canShare === "function" ? navigator.canShare({ files: [file] }) : false;
        if (canShareFiles) {
          await navigator.share({ files: [file], title: "مِنْهاج" });
          sharedViaApi = true;
        }
      }
    } catch (err) {
      if (err && err.name === "AbortError") {
        return true;
      }
    }

    if (!sharedViaApi) {
      downloadBlob(blob, filename);
      showToastMsg(savedToast);
    }
    return true;
  }

  async function shareCurrent() {
    const txtEl = document.getElementById("deckItemText");
    const refEl = document.getElementById("deckItemRefText");
    const refWrap = document.getElementById("deckRefWrap");
    const dhikrText = txtEl ? txtEl.textContent.trim() : "";
    const hasRef = refEl && (!refWrap || refWrap.style.display !== "none");
    const sourceText = hasRef ? refEl.textContent.trim() : "";
    return shareTextAsImage({
      text: dhikrText,
      source: sourceText,
      filename: "minhaj-dhikr.png",
      toast: "تم حفظ صورة الذكر ✓",
      emptyToast: "لا يوجد ذكر لمشاركته حالياً"
    });
  }

  async function shareAyah(ayahText, surahName, ayahNum) {
    const subtitle = formatAyahSubtitle(surahName, ayahNum);
    return shareTextAsImage({
      text: String(ayahText || "").trim(),
      source: subtitle,
      filename: "minhaj-ayah.png",
      toast: "تم حفظ صورة الآية ✓",
      emptyToast: "لا توجد آية لمشاركتها حالياً"
    });
  }

  async function shareBubbleAyah() {
    const vEl = document.getElementById("ayahBubbleVerse");
    const tEl = document.getElementById("ayahBubbleTitle");
    const ayahText = vEl ? vEl.textContent.trim() : "";
    const rawTitle = tEl ? tEl.textContent.trim() : "";
    const subtitle = rawTitle.replace(/\s*[•·]\s*/g, " — ");
    return shareTextAsImage({
      text: ayahText,
      source: subtitle,
      filename: "minhaj-ayah.png",
      toast: "تم حفظ صورة الآية ✓",
      emptyToast: "لا توجد آية لمشاركتها حالياً"
    });
  }

  function boot() {
    const btn = document.getElementById("shareDeckItemBtn");
    if (btn) {
      btn.addEventListener("click", () => { shareCurrent(); });
    }
    const abShareBtn = document.getElementById("ayahBubbleShareBtn");
    if (abShareBtn) {
      abShareBtn.addEventListener("click", () => { shareBubbleAyah(); });
    }
    window.__minhajDhikrShare = {
      width: IMG_W,
      height: IMG_H,
      renderToCanvas,
      renderToBlob,
      shareTextAsImage,
      shareCurrent,
      shareAyah,
      shareBubbleAyah
    };
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
  else boot();
})();
