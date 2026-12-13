(function () {
  'use strict';
  let currentPath = location.pathname, lastTab = null, pendingTabChange = null;

  // ---------- TAB DETECTION ----------
  function getActiveTab() {
    let el = document.querySelector('div[role="tablist"][aria-label="Stock chart tabs"] button[aria-selected="true"]')
      || document.querySelector('.mmIeZd button.D249ge[aria-selected="true"]')
      || document.querySelector('.mmIeZd button[aria-selected="true"]');
    return el ? (el.getAttribute('data-tab-id') || el.getAttribute('aria-label') || el.textContent.trim()) : null;
  }

  // whitelist: only 5D/5HR/5 hari & 1M/1BLN/1 bulan (EN + ID)
  function isSupportedTab(tab) {
    if (tab == null) return false;
    // extract leading "number + word", e.g. "5dayTab" -> ["5","daytab"]
    const m = String(tab).toLowerCase().trim().match(/^(\d+)[\s_-]*([a-z]+)/);
    if (!m) return false;
    const num = m[1];
    const unit = m[2].replace(/[\s_-]*tab$/, ''); // strip trailing "Tab" suffix
    if (num === '5' && /^(d|h|hr|hari|day|days)$/.test(unit)) return true;
    if (num === '1' && /^(m|mo|b|bln|bulan|month|months)$/.test(unit)) return true;
    return false;
  }

  function checkTabChange() {
    const cur = getActiveTab();
    if (!cur) return;
    if (lastTab === null) { lastTab = cur; return; }
    if (cur === lastTab) return;
    console.log('[SR] tab changed:', lastTab, '→', cur);
    lastTab = cur;
    const lp = document.querySelector('.Z2KDD g.gJBfM path.line');
    const oldD = lp ? lp.getAttribute('d') : null;
    if (window.__SAVE_RUPIAH__) { try { window.__SAVE_RUPIAH__.destroy(); } catch (e) {} }
    pendingTabChange = { oldD, detectedAt: performance.now(), updatedAt: 0 };
  }

  function pollPendingTabChange() {
    if (!pendingTabChange) return false;
    const lp = document.querySelector('.Z2KDD g.gJBfM path.line');
    const curD = lp ? lp.getAttribute('d') : null;
    if (curD && curD !== pendingTabChange.oldD) {
      if (!pendingTabChange.updatedAt) pendingTabChange.updatedAt = performance.now();
      if (performance.now() - pendingTabChange.updatedAt > 250) { pendingTabChange = null; return false; }
    } else if (performance.now() - pendingTabChange.detectedAt > 2500) {
      pendingTabChange = null; return false;
    }
    return true;
  }

  // ---------- GAME ----------
  function runGame() {
    if (window.__SAVE_RUPIAH__) { try { window.__SAVE_RUPIAH__.destroy(); } catch (e) {} }

    const host = document.querySelector('.Z2KDD');
    if (!host) return console.warn('[SR] .Z2KDD missing');
    let svg = host.querySelector('svg');
    const gLine = svg?.querySelector('g.gJBfM');
    const playerCircle = svg?.querySelector('circle.eLYY7');
    if (!svg || !gLine || !playerCircle) return console.warn('[SR] svg elements missing');

    const priceSpan = document.querySelector('.zhtAvb .N6SYTe [jsname="Pdsbrc"] span');
    if (!priceSpan) return console.warn('[SR] price span missing');
    const changeBlock = document.querySelector('.zhtAvb .DAicsd');
    const pctSpan = changeBlock?.querySelector('[jsname="vY9t3b"] span');
    const absSpan = changeBlock?.querySelector('[jsname="xnruHf"] span');
    const arrowIcon = changeBlock?.querySelector('[jsname="ohpORc"] i');

    const paths = Array.from(gLine.querySelectorAll('path'));
    const linePath = gLine.querySelector('path.line') || paths[0];
    const fillPath = paths.find(p => p !== linePath && p.getAttribute('fill'));

    const origDs = paths.map(p => p.getAttribute('d'));
    const origCx = playerCircle.getAttribute('cx');
    const origCy = playerCircle.getAttribute('cy');
    const origPriceText = priceSpan.textContent;
    const origPctText = pctSpan?.textContent || '';
    const origAbsText = absSpan?.textContent || '';
    const origArrowText = arrowIcon?.textContent || '';

    // ---------- NUM FMT ----------
    function detectNumFmt(text) {
      const m = String(text || '').match(/[\d.,]+/);
      if (!m) return { dec: 2, group: ',', decSep: '.' };
      const num = m[0], lastDot = num.lastIndexOf('.'), lastComma = num.lastIndexOf(',');
      let group = ',', decSep = '.';
      if (lastComma > lastDot) { group = '.'; decSep = ','; }
      const i = num.lastIndexOf(decSep);
      let dec = i >= 0 ? num.length - i - 1 : 0;
      if (lastDot < 0 && lastComma < 0) dec = 0;
      return { dec, group, decSep };
    }
    function formatNum(n, fmt, signed) {
      const absVal = Math.abs(n), pow = Math.pow(10, fmt.dec);
      const isZero = Math.round(absVal * pow) === 0;
      let [int, frac] = absVal.toFixed(fmt.dec).split('.');
      if (fmt.group) int = int.replace(/\B(?=(\d{3})+(?!\d))/g, fmt.group);
      const body = fmt.dec > 0 ? int + fmt.decSep + frac : int;
      if (signed) return isZero ? body : ((n < 0 ? '-' : '+') + body);
      return (n < 0 && !isZero ? '-' : '') + body;
    }
    function parseWithFmt(text, fmt) {
      if (text == null) return NaN;
      let s = String(text).trim();
      const sign = /^[-(]/.test(s) ? -1 : 1;
      s = s.replace(/[^\d.,]/g, '');
      if (fmt.group) s = s.split(fmt.group).join('');
      if (fmt.decSep !== '.') s = s.replace(fmt.decSep, '.');
      const n = parseFloat(s);
      return isFinite(n) ? sign * n : NaN;
    }
    const priceFmt = detectNumFmt(origPriceText);
    const pctFmt = detectNumFmt(origPctText);
    const absFmt = detectNumFmt(origAbsText);

    // ---------- PATH + AXIS ----------
    function parseD(d) {
      const pts = [];
      for (const c of (d || '').match(/[ML][^ML]+/gi) || []) {
        const ns = c.slice(1).trim().split(/[\s,]+/).map(Number);
        for (let k = 0; k + 1 < ns.length; k += 2)
          if (isFinite(ns[k]) && isFinite(ns[k+1])) pts.push([ns[k], ns[k+1]]);
      }
      return pts;
    }
    function readAxisTicks() {
      const out = [];
      for (const g of svg.querySelectorAll('g.tick')) {
        const m = (g.getAttribute('transform') || '').match(/translate\(\s*(-?[\d.]+)[ ,]+(-?[\d.]+)\s*\)/);
        if (!m || Math.abs(+m[1]) > 0.01) continue;
        const line = g.querySelector('line');
        if (!line || !(parseFloat(line.getAttribute('x2') || '0') > 0)) continue;
        const txt = g.querySelector('text');
        if (!txt) continue;
        const y = +m[2], rate = parseWithFmt(txt.textContent, priceFmt);
        if (isFinite(y) && isFinite(rate)) out.push({ y, rate });
      }
      return out;
    }
    const axisTicks = readAxisTicks();
    let Y_TOP = 0.5, Y_BOT = 161.5, RATE_TOP = 18600, RATE_BOT = 17400;
    if (axisTicks.length >= 2) {
      axisTicks.sort((a, b) => a.y - b.y);
      Y_TOP = axisTicks[0].y; Y_BOT = axisTicks[axisTicks.length - 1].y;
      RATE_TOP = axisTicks[0].rate; RATE_BOT = axisTicks[axisTicks.length - 1].rate;
    }

    // ---------- DATE HELPERS ----------
    const MONTHS = { en: ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'], id: ['Jan','Feb','Mar','Apr','Mei','Jun','Jul','Agu','Sep','Okt','Nov','Des'] };
    const FULL_MONTHS = { en: ['january','february','march','april','may','june','july','august','september','october','november','december'], id: ['januari','februari','maret','april','mei','juni','juli','agustus','september','oktober','november','desember'] };
    function findMonthIndex(txt) {
      const t = txt.toLowerCase();
      for (const [lang, names] of Object.entries(MONTHS))
        for (let i = 0; i < names.length; i++) if (names[i].toLowerCase() === t) return { idx: i, lang };
      for (const [lang, names] of Object.entries(FULL_MONTHS)) { const i = names.indexOf(t); if (i >= 0) return { idx: i, lang }; }
      return null;
    }
    function parseDateText(raw) {
      const s = String(raw).trim(); let m;
      if ((m = s.match(/^([A-Za-z]+)\s+(\d{1,2})(?:,?\s+(\d{4}))?$/))) { const mi = findMonthIndex(m[1]); if (mi) return { year: m[3] ? +m[3] : null, month: mi.idx, day: +m[2], fmt: 'monDD', lang: mi.lang }; }
      if ((m = s.match(/^(\d{1,2})\s+([A-Za-z]+)(?:\s+(\d{4}))?$/))) { const mi = findMonthIndex(m[2]); if (mi) return { year: m[3] ? +m[3] : null, month: mi.idx, day: +m[1], fmt: 'DDmon', lang: mi.lang }; }
      if ((m = s.match(/^(\d{4})-(\d{2})-(\d{2})$/))) return { year: +m[1], month: +m[2]-1, day: +m[3], fmt: 'ISO', lang: 'en' };
      if ((m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/))) return { year: +m[3], month: +m[1]-1, day: +m[2], fmt: 'slashMDY', lang: 'en' };
      if ((m = s.match(/^(\d{1,2})\/(\d{1,2})$/))) return { year: null, month: +m[1]-1, day: +m[2], fmt: 'slashMD', lang: 'en' };
      if ((m = s.match(/^(\d{1,2}):(\d{2})\s*(AM|PM)?$/i))) return { year: null, month: null, day: null, hour: +m[1], minute: +m[2], fmt: 'time', lang: 'en', ampm: m[3] };
      return null;
    }
    const pad2 = n => String(n).padStart(2, '0');
    function formatDate(y, m, d, info) {
      if (info.fmt === 'time') return info.hour + ':' + pad2(info.minute) + (info.ampm ? ' ' + info.ampm : '');
      const ms = (MONTHS[info.lang] || MONTHS.en)[m];
      switch (info.fmt) {
        case 'monDD': return ms + ' ' + d;
        case 'DDmon': return d + ' ' + ms;
        case 'monDDYYYY': return ms + ' ' + d + ', ' + y;
        case 'DDmonYYYY': return d + ' ' + ms + ' ' + y;
        case 'ISO': return y + '-' + pad2(m+1) + '-' + pad2(d);
        case 'slashMDY': return (m+1) + '/' + d + '/' + y;
        case 'slashMD': return (m+1) + '/' + d;
        default: return ms + ' ' + d;
      }
    }
    function addDaysToInfo(info, days) {
      if (info.fmt === 'time') {
        let totalMin = info.hour * 60 + info.minute + days * 24 * 60;
        totalMin = ((totalMin % 1440) + 1440) % 1440;
        return { hour: Math.floor(totalMin / 60), minute: totalMin % 60 };
      }
      const dt = new Date(info.year ?? new Date().getFullYear(), info.month, info.day);
      dt.setDate(dt.getDate() + days);
      return { year: dt.getFullYear(), month: dt.getMonth(), day: dt.getDate() };
    }
    function daysBetween(a, b) {
      if (a.fmt === 'time' && b.fmt === 'time') return 1;
      const ay = a.year ?? new Date().getFullYear(), by = b.year ?? new Date().getFullYear();
      return Math.max(1, Math.round((new Date(by, b.month, b.day) - new Date(ay, a.month, a.day)) / 86400000));
    }

    const dateInfoList = [];
    let dateCycle = 0, dateCycleDays = 0, dateWrapLeft = 0, dateWrapRight = 0;
    function scanDates() {
      dateInfoList.length = 0;
      const dateAxisG = svg.querySelector('g.pmHZZb');
      if (!dateAxisG) return;
      dateAxisG.querySelectorAll('g.tick[data-phantom="1"]').forEach(el => el.remove());
      for (const g of dateAxisG.querySelectorAll('g.tick')) {
        if (g.getAttribute('data-phantom') === '1') continue;
        const m = (g.getAttribute('transform') || '').match(/translate\(\s*(-?[\d.]+)[ ,]+(-?[\d.]+)\s*\)/);
        if (!m) continue;
        const txt = g.querySelector('text');
        if (!txt) continue;
        const info = parseDateText(txt.textContent);
        if (!info) continue;
        dateInfoList.push({ el: g, textEl: txt, origX: +m[1], x: +m[1], info, origInfo: {...info}, origText: txt.textContent, origTransform: g.getAttribute('transform') });
      }
      dateInfoList.sort((a, b) => a.origX - b.origX);
      if (dateInfoList.length < 2) return;
      const xs = dateInfoList.map(d => d.origX);
      const spacing = (xs[xs.length-1] - xs[0]) / (dateInfoList.length - 1);
      const diffs = dateInfoList.slice(1).map((d, i) => daysBetween(dateInfoList[i].info, d.info)).sort((a,b)=>a-b);
      const median = diffs[Math.floor(diffs.length/2)] || 7;
      const last = dateInfoList[dateInfoList.length-1], prev = dateInfoList[dateInfoList.length-2];
      const phantomInfo = addDaysToInfo(last.info, daysBetween(prev.info, last.info));
      const phantomEl = last.el.cloneNode(true);
      const phantomText = phantomEl.querySelector('text');
      const phantomX = last.origX + spacing;
      phantomEl.setAttribute('transform', 'translate(' + phantomX.toFixed(2) + ',0)');
      phantomEl.setAttribute('data-phantom', '1');
      phantomText.textContent = formatDate(phantomInfo.year, phantomInfo.month, phantomInfo.day, { ...phantomInfo, lang: last.info.lang || 'en', fmt: last.info.fmt });
      (dateAxisG.querySelector('g.axis') || dateAxisG).appendChild(phantomEl);
      dateInfoList.push({ el: phantomEl, textEl: phantomText, origX: phantomX, x: phantomX, info: phantomInfo, origInfo: {...phantomInfo}, origText: phantomText.textContent, origTransform: phantomEl.getAttribute('transform') });
      const xs2 = dateInfoList.map(d => d.origX);
      const spacing2 = (xs2[xs2.length-1] - xs2[0]) / (dateInfoList.length - 1);
      dateCycle = spacing2 * dateInfoList.length;
      dateCycleDays = median * dateInfoList.length;
      dateWrapLeft = xs2[0] - spacing2 * 0.5;
      dateWrapRight = xs2[xs2.length-1] + spacing2 * 0.5;
    }
    scanDates();

    // ---------- TIMESTAMP ----------
    const timeDiv = document.querySelector('.jZZ2de');
    const origTimeText = timeDiv ? timeDiv.textContent : '';
    let timeDateFormat = 'monDD', timeLang = 'en';
    if (origTimeText) {
      let m = origTimeText.match(/^\s*([A-Za-z]+)\s+(\d{1,2})\s*,\s*(.+)$/);
      let matched = false;
      if (m) { const mi = findMonthIndex(m[1]); if (mi) { timeDateFormat = 'monDD'; timeLang = mi.lang; matched = true; } }
      if (!matched && (m = origTimeText.match(/^\s*(\d{1,2})\s+([A-Za-z]+)\s*,\s*(.+)$/))) { const mi = findMonthIndex(m[2]); if (mi) { timeDateFormat = 'DDmon'; timeLang = mi.lang; } }
    }
    const baseDatetime = (function() {
      if (!origTimeText) return null;
      // try month-first (EN): "Dec 11, 2025, 16:59:00 UTC" or "Dec 11, 16:59 UTC"
      let m = origTimeText.match(/^\s*([A-Za-z]+)\s+(\d{1,2})(?:,?\s+(\d{4}))?\s*,?\s*(.+)$/);
      let mi = m ? findMonthIndex(m[1]) : null;
      let day, year, rest;
      if (mi) {
        day = +m[2];
        year = m[3] ? +m[3] : new Date().getFullYear();
        rest = m[4];
      } else {
        // try day-first (ID): "11 Des, 16.59.00 UTC" or "11 Des 2025, 16.59.00 UTC"
        m = origTimeText.match(/^\s*(\d{1,2})\s+([A-Za-z]+)(?:,?\s+(\d{4}))?\s*,?\s*(.+)$/);
        if (!m) return null;
        mi = findMonthIndex(m[2]);
        if (!mi) return null;
        day = +m[1];
        year = m[3] ? +m[3] : new Date().getFullYear();
        rest = m[4];
      }
      // time: "16:59:00 UTC" / "16.59.00 UTC" / "4:59 PM UTC"
      const tm = rest.match(/^(\d{1,2})([:.])(\d{2})(?:[:.](\d{2}))?\s*(AM|PM)?\s*(.*)$/i);
      if (!tm) return null;
      let hour = +tm[1];
      const ampm = tm[5] ? tm[5].toUpperCase() : null;
      if (ampm === 'PM' && hour < 12) hour += 12;
      if (ampm === 'AM' && hour === 12) hour = 0;
      return { year, month: mi.idx, day, hour, minute: +tm[3], second: tm[4] ? +tm[4] : 0, tz: (tm[6] || '').trim(), hasSeconds: !!tm[4], use12: !!ampm, timeSep: tm[2] };
    })();
    function syncTimeDisplay() {
      if (!timeDiv || !baseDatetime || !dateCycle || !dateCycleDays) return;
      const elapsedDays = (S.world - startWx) * (dateCycleDays / dateCycle);
      const baseMs = new Date(baseDatetime.year, baseDatetime.month, baseDatetime.day, baseDatetime.hour, baseDatetime.minute, baseDatetime.second).getTime();
      const cur = new Date(baseMs + elapsedDays * 86400000);
      const dateStr = formatDate(cur.getFullYear(), cur.getMonth(), cur.getDate(), { lang: timeLang, fmt: timeDateFormat });
      let h = cur.getHours(), suffix = '', hStr;
      if (baseDatetime.use12) { const ap = h >= 12 ? 'PM' : 'AM'; let h12 = h % 12; if (h12 === 0) h12 = 12; hStr = String(h12); suffix = ' ' + ap; }
      else hStr = pad2(h);
      const sep = baseDatetime.timeSep || ':';
      let timeStr = hStr + sep + pad2(cur.getMinutes());
      if (baseDatetime.hasSeconds) timeStr += sep + pad2(cur.getSeconds());
      timeStr += suffix;
      if (baseDatetime.tz) timeStr += ' ' + baseDatetime.tz;
      const newText = dateStr + ', ' + timeStr;
      if (timeDiv.textContent !== newText) timeDiv.textContent = newText;
    }

    // ---------- SEARCH QUOTE (game-locked, EN + ID) ----------
    const searchContainer = document.querySelector('.rShUm');
    const origSearchChildren = searchContainer ? Array.from(searchContainer.children).map(c => c.cloneNode(true)) : [];
    const QUOTES = {
      en: [
        "People in the village don't use dollars.",
        "The rupiah is weakening due to attacks by Antek Antek Async.",
        "It's useless to study if you don't eat.",
        "We will make Indonesia great again.",
        "Corruption? What corruption? Fake news.",
        "The vice president resigned because he wanted to play GTA 6.",
        "It is time to plant oil palms.",
        "I alone can fix it.",
        "Believe me, it's going to be beautiful."
      ],
      id: [
        "Orang Desa tidak pakai dolar.",
        "Rupiah melemah akibat Antek Antek Asing.",
        "Percuma kuliah kalau tidak makan.",
        "Kita akan membuat Indonesia cerah.",
        "Korupsi MBG? Korupsi Kopdes? Cuma Hoax.",
        "Wakil presiden mundur karena mau main GTA 6.",
        "Sudah waktunya menanam sawit.",
        "Hanya saya yang bisa memperbaikinya.",
        "Percaya deh, ini akan indah."
      ]
    };
    // detect UI language (EN / ID)
    let UI_LANG = 'en';
    (function() {
      const l = (document.documentElement.lang || '').toLowerCase();
      if (l.startsWith('id')) { UI_LANG = 'id'; return; }
      const t = origSearchChildren.map(c => c.textContent || '').join('').toLowerCase();
      if (/(telusuri|saham|penelusuran|lainnya)/.test(t)) UI_LANG = 'id';
    })();
    let lastQuoteWorld = 0;
    const QUOTE_INTERVAL = 800;
    let lockedQuote = null;
    let wasLocked = false;
    let guardCounter = 0;

    const quoteStyle = document.createElement('style');
    quoteStyle.setAttribute('data-sr-quote', '1');
    quoteStyle.textContent = `
      .rShUm.sr-locked { position: relative !important; }
      .rShUm.sr-locked > *:not(.sr-quote-overlay) {
        visibility: hidden !important;
        animation: none !important;
        transition: none !important;
        transform: none !important;
        opacity: 0 !important;
      }
      .rShUm.sr-locked > .sr-quote-overlay {
        position: absolute; top: 0; left: 0; right: 0; bottom: 0;
        display: flex; align-items: center; z-index: 9999;
        pointer-events: none; font: inherit; color: inherit;
        white-space: nowrap; overflow: hidden;
      }
      .rShUm.sr-locked > .sr-quote-overlay > span {
        display: inline-block; white-space: pre;
      }
    `;
    (document.head || document.documentElement).appendChild(quoteStyle);

    function pickQuote() {
      const arr = QUOTES[UI_LANG] || QUOTES.en;
      return arr[Math.floor(Math.random() * arr.length)];
    }
    function fillOverlay(ov, q) {
      while (ov.firstChild) ov.removeChild(ov.firstChild);
      for (const ch of q) {
        const sp = document.createElement('span');
        sp.textContent = ch === ' ' ? '\u00a0' : ch;
        ov.appendChild(sp);
      }
    }
    function ensureOverlay() {
      if (!searchContainer) return null;
      let ov = searchContainer.querySelector('.sr-quote-overlay');
      if (!ov) {
        ov = document.createElement('div');
        ov.className = 'sr-quote-overlay';
        searchContainer.appendChild(ov);
      }
      return ov;
    }
    function applyLockedQuote() {
      if (!searchContainer) return;
      lockedQuote = pickQuote();
      searchContainer.classList.add('sr-locked');
      const ov = ensureOverlay();
      if (ov) fillOverlay(ov, lockedQuote);
    }
    function reassertQuote() {
      if (!wasLocked || !lockedQuote || !searchContainer) return;
      if (!searchContainer.classList.contains('sr-locked')) searchContainer.classList.add('sr-locked');
      let ov = searchContainer.querySelector('.sr-quote-overlay');
      if (!ov) ov = ensureOverlay();
      if (!ov) return;
      const cur = Array.from(ov.children)
        .map(c => c.textContent === '\u00a0' ? ' ' : (c.textContent || '')).join('');
      if (cur !== lockedQuote) fillOverlay(ov, lockedQuote);
    }
    function restoreSearchOrig() {
      if (!searchContainer) return;
      searchContainer.classList.remove('sr-locked');
      const ov = searchContainer.querySelector('.sr-quote-overlay');
      if (ov) ov.remove();
      lockedQuote = null;
      while (searchContainer.firstChild) searchContainer.removeChild(searchContainer.firstChild);
      for (const c of origSearchChildren) searchContainer.appendChild(c.cloneNode(true));
    }
    const quoteObserver = searchContainer ? new MutationObserver(() => {
      if (!wasLocked || !lockedQuote) return;
      if (!S.started || S.dead) return;
      if (!searchContainer.classList.contains('sr-locked')) searchContainer.classList.add('sr-locked');
      if (!searchContainer.querySelector('.sr-quote-overlay')) {
        const ov = ensureOverlay();
        if (ov) fillOverlay(ov, lockedQuote);
      }
    }) : null;
    if (quoteObserver && searchContainer) {
      quoteObserver.observe(searchContainer, { childList: true });
    }

    // ---------- DATE ANIMATION ----------
    function updateDates(deltaWorld) {
      for (const d of dateInfoList) {
        d.x -= deltaWorld;
        let changed = false;
        while (d.x < dateWrapLeft) { d.x += dateCycle; d.info = { ...d.info, ...addDaysToInfo(d.info, dateCycleDays) }; changed = true; }
        while (d.x > dateWrapRight + dateCycle) { d.x -= dateCycle; d.info = { ...d.info, ...addDaysToInfo(d.info, -dateCycleDays) }; changed = true; }
        if (changed) d.textEl.textContent = formatDate(d.info.year ?? new Date().getFullYear(), d.info.month, d.info.day, d.info);
        d.el.setAttribute('transform', 'translate(' + d.x.toFixed(2) + ',0)');
      }
    }
    function resetDates() {
      for (const d of dateInfoList) { d.x = d.origX; d.info = { ...d.origInfo }; d.el.setAttribute('transform', d.origTransform); d.textEl.textContent = d.origText; }
    }

    // ---------- GEOMETRY ----------
    const origLinePts = parseD(linePath.getAttribute('d'));
    if (origLinePts.length < 2) return console.warn('[SR] bad line');
    const origFillPts = fillPath ? parseD(fillPath.getAttribute('d')) : [];
    const bottomY = origFillPts.length ? Math.max(...origFillPts.map(p => p[1])) : Y_BOT;
    const startY = origLinePts[origLinePts.length - 1][1];
    const startWx = origLinePts[origLinePts.length - 1][0];
    const textChange = parseWithFmt(origAbsText, absFmt);
    const rateSlope = (RATE_BOT - RATE_TOP) / (Y_BOT - Y_TOP);
    const rateForY = y => RATE_TOP + (y - Y_TOP) * rateSlope;
    const baseRate = rateForY(startY) - (isFinite(textChange) ? textChange : 0);

    // ---------- CONSTANTS ----------
    const SAMPLE = 8, SPEED = 140, GRAV = 450, FLAP = -200 / Math.sqrt(2);
    const PLAYER_R = 4, WALL_WIDTH = 10, WALL_GAP_HALF = 32;
    const WALL_SPAWN_INTERVAL = 300, WALL_LEAD = 200, WALL_TRI_OFFSET = 8;
    const GAME_COLOR = 'var(--fh-sentiment-negative, #d93025)';
    const CULL_X = -240; // delete objects this far off-screen (kills pop-in)

    const buf = origLinePts.map(([x, y]) => ({ wx: x, y }));
    const S = { world: startWx, lastWx: startWx, playerY: startY, playerVY: 0, playerSvgX: startWx, started: false, dead: false, raf: 0 };
    const ns = 'http://www.w3.org/2000/svg';

    // ---------- STROKE COLOR ----------
    function resolveStrokeColor() {
      try {
        const s = getComputedStyle(linePath).stroke;
        if (s && s !== 'none') {
          const m = s.match(/rgba?\(\s*(\d+)[\s,]+(\d+)[\s,]+(\d+)(?:[\s,/]+([\d.]+))?\s*\)/);
          if (m) { if ((m[4] !== undefined ? parseFloat(m[4]) : 1) > 0.1) return s; }
          else if (s !== 'transparent') return s;
        }
      } catch (e) {}
      try {
        const vm = (linePath.getAttribute('stroke') || '').match(/var\(\s*(--[^)]+)\s*\)/);
        if (vm) {
          const v = getComputedStyle(document.documentElement).getPropertyValue(vm[1]).trim();
          if (v && v !== 'transparent') return v;
        }
      } catch (e) {}
      return '#0f9d58';
    }
    const strokeColor = resolveStrokeColor();

    // ---------- OVERLAY ----------
    const srOverlay = document.createElementNS(ns, 'g');
    srOverlay.setAttribute('data-sr', '1');
    srOverlay.style.pointerEvents = 'none';

    const srDefs = document.createElementNS(ns, 'defs');
    const gradientId = 'sr-grad-' + Math.random().toString(36).slice(2, 10);
    const gradient = document.createElementNS(ns, 'linearGradient');
    gradient.setAttribute('id', gradientId);
    gradient.setAttribute('x1', '0%'); gradient.setAttribute('x2', '0%');
    gradient.setAttribute('y1', '0%'); gradient.setAttribute('y2', '100%');
    const stop1 = document.createElementNS(ns, 'stop'); stop1.setAttribute('offset', '0%'); stop1.setAttribute('stop-color', strokeColor); stop1.setAttribute('stop-opacity', '0.38');
    const stop2 = document.createElementNS(ns, 'stop'); stop2.setAttribute('offset', '90%'); stop2.setAttribute('stop-color', strokeColor); stop2.setAttribute('stop-opacity', '0');
    gradient.appendChild(stop1); gradient.appendChild(stop2);
    srDefs.appendChild(gradient); srOverlay.appendChild(srDefs);

    const srFill = document.createElementNS(ns, 'path');
    srFill.setAttribute('fill', 'url(#' + gradientId + ')'); srFill.setAttribute('stroke', 'none');
    srOverlay.appendChild(srFill);

    const srLine = document.createElementNS(ns, 'path');
    srLine.setAttribute('fill', 'none'); srLine.setAttribute('stroke-width', '2');
    srLine.setAttribute('stroke', strokeColor);
    srLine.setAttribute('stroke-linecap', 'round'); srLine.setAttribute('stroke-linejoin', 'round');
    srOverlay.appendChild(srLine);
    gLine.parentNode.appendChild(srOverlay);

    // hide native only while playing; hide overlay otherwise
    const hideStyle = document.createElement('style');
    hideStyle.setAttribute('data-sr-hide', '1');
    hideStyle.textContent = `
      .Z2KDD.sr-playing g.gJBfM > path { visibility: hidden !important; pointer-events: none !important; }
      .Z2KDD:not(.sr-playing) g[data-sr="1"] { display: none !important; }
    `;
    (document.head || document.documentElement).appendChild(hideStyle);

    // ---------- WALLS & TRIANGLES ----------
    const wallG = document.createElementNS(ns, 'g');
    wallG.setAttribute('class', 'sr-walls'); wallG.style.pointerEvents = 'none';
    const triG = document.createElementNS(ns, 'g');
    triG.setAttribute('class', 'sr-tri'); triG.style.pointerEvents = 'none';
    gLine.parentNode.appendChild(wallG);
    gLine.parentNode.appendChild(triG);
    gLine.parentNode.appendChild(srOverlay);

    const topTri = document.createElementNS(ns, 'polygon');
    topTri.setAttribute('fill', GAME_COLOR); topTri.setAttribute('opacity', '0.9');
    const botTri = document.createElementNS(ns, 'polygon');
    botTri.setAttribute('fill', GAME_COLOR); botTri.setAttribute('opacity', '0.9');
    triG.appendChild(topTri); triG.appendChild(botTri);

    const walls = [];
    const wallEls = new Map();
    let nextWallSpawn = 0, nextGapY = startY;

    function planNextGap(fromY) {
      const minY = Y_TOP + WALL_GAP_HALF + 4, maxY = Y_BOT - WALL_GAP_HALF - 4;
      nextGapY = Math.max(minY, Math.min(maxY, fromY + (Math.random() - 0.5) * 80));
    }
    function clearWalls() { for (const el of wallEls.values()) { el.top.remove(); el.bot.remove(); } wallEls.clear(); walls.length = 0; }
    function initWalls() {
      clearWalls();
      nextGapY = startY;
      nextWallSpawn = S.world + WALL_LEAD;
      walls.push({ wx: nextWallSpawn, gapY: nextGapY });
      nextWallSpawn += WALL_SPAWN_INTERVAL;
      planNextGap(nextGapY);
    }
    function spawnWallsAhead() {
      while (nextWallSpawn < S.world + WALL_LEAD + WALL_SPAWN_INTERVAL) {
        walls.push({ wx: nextWallSpawn, gapY: nextGapY });
        nextWallSpawn += WALL_SPAWN_INTERVAL;
        planNextGap(nextGapY);
      }
    }
    function renderWalls() {
      for (let i = walls.length - 1; i >= 0; i--) {
        const w = walls[i];
        const sx = S.playerSvgX + (w.wx - S.world);
        if (sx < CULL_X) { const el = wallEls.get(w); if (el) { el.top.remove(); el.bot.remove(); wallEls.delete(w); } walls.splice(i, 1); continue; }
        let el = wallEls.get(w);
        if (!el) {
          const top = document.createElementNS(ns, 'rect');
          top.setAttribute('fill', GAME_COLOR); top.setAttribute('opacity', '0.55');
          const bot = document.createElementNS(ns, 'rect');
          bot.setAttribute('fill', GAME_COLOR); bot.setAttribute('opacity', '0.55');
          wallG.appendChild(top); wallG.appendChild(bot);
          el = { top, bot }; wallEls.set(w, el);
        }
        const x = (sx - WALL_WIDTH / 2).toFixed(2);
        const gapTop = w.gapY - WALL_GAP_HALF, gapBot = w.gapY + WALL_GAP_HALF;
        el.top.setAttribute('x', x); el.top.setAttribute('y', Y_TOP.toFixed(2));
        el.top.setAttribute('width', WALL_WIDTH); el.top.setAttribute('height', Math.max(0, gapTop - Y_TOP).toFixed(2));
        el.bot.setAttribute('x', x); el.bot.setAttribute('y', gapBot.toFixed(2));
        el.bot.setAttribute('width', WALL_WIDTH); el.bot.setAttribute('height', Math.max(0, Y_BOT - gapBot).toFixed(2));
      }
    }
    function updateTriangles() {
      let next = null;
      for (const w of walls) { if (w.wx + WALL_WIDTH / 2 < S.world) continue; if (!next || w.wx < next.wx) next = w; }
      if (!next) { topTri.setAttribute('points', ''); botTri.setAttribute('points', ''); return; }
      const triX = Math.min(S.playerSvgX + (next.wx - S.world), S.playerSvgX + WALL_TRI_OFFSET);
      const gapTop = next.gapY - WALL_GAP_HALF, gapBot = next.gapY + WALL_GAP_HALF, s = 5;
      topTri.setAttribute('points', `${(triX+s).toFixed(2)},${gapTop.toFixed(2)} ${triX.toFixed(2)},${(gapTop-s*2).toFixed(2)} ${(triX+s*2).toFixed(2)},${(gapTop-s*2).toFixed(2)}`);
      botTri.setAttribute('points', `${(triX+s).toFixed(2)},${gapBot.toFixed(2)} ${triX.toFixed(2)},${(gapBot+s*2).toFixed(2)} ${(triX+s*2).toFixed(2)},${(gapBot+s*2).toFixed(2)}`);
    }
    function checkCollision() {
      for (const w of walls) {
        if (Math.abs(w.wx - S.world) < WALL_WIDTH / 2 + PLAYER_R && Math.abs(S.playerY - w.gapY) > WALL_GAP_HALF - PLAYER_R) return true;
      }
      return false;
    }

    // ---------- DISPLAY ----------
    function updateDisplays() {
      const cbLive = document.querySelector('.zhtAvb .DAicsd');
      const livePrice = document.querySelector('.zhtAvb .N6SYTe [jsname="Pdsbrc"] span');
      const livePct = cbLive?.querySelector('[jsname="vY9t3b"] span');
      const liveAbs = cbLive?.querySelector('[jsname="xnruHf"] span');
      const liveArrow = cbLive?.querySelector('[jsname="ohpORc"] i');
      const rate = rateForY(S.playerY);
      const change = rate - baseRate;
      const pct = baseRate !== 0 ? (change / baseRate) * 100 : 0;
      const isPos = change > 0, isZero = Math.abs(change) < 1e-9;
      if (livePrice) livePrice.textContent = formatNum(rate, priceFmt, false);
      if (livePct) livePct.textContent = formatNum(pct, pctFmt, true) + '%';
      if (liveAbs) liveAbs.textContent = formatNum(change, absFmt, true);
      if (liveArrow) { const name = isZero ? '' : (isPos ? 'arrow_upward' : 'arrow_downward'); if (liveArrow.textContent !== name) liveArrow.textContent = name; }
    }

    // ---------- RENDER ----------
    function render() {
      if (!svg) return;
      if (!svg.isConnected) {
        const ns2 = document.querySelector('.Z2KDD')?.querySelector('svg');
        if (ns2) svg = ns2; else return;
      }
      if (!srOverlay.isConnected) {
        const liveG = svg.querySelector('g.gJBfM');
        if (liveG && liveG.parentNode) { liveG.parentNode.appendChild(wallG); liveG.parentNode.appendChild(triG); liveG.parentNode.appendChild(srOverlay); }
      }

      let d = '', first = true, firstX = null;
      const pSvgX = Number.isFinite(S.playerSvgX) ? S.playerSvgX : 0;
      const world = Number.isFinite(S.world) ? S.world : 0;
      for (const p of buf) {
        if (!Number.isFinite(p.wx) || !Number.isFinite(p.y)) continue;
        const sx = pSvgX + (p.wx - world);
        if (!Number.isFinite(sx) || sx < CULL_X) continue;
        if (first) { d += 'M' + sx.toFixed(2) + ',' + p.y.toFixed(2); first = false; firstX = sx; }
        else d += 'L' + sx.toFixed(2) + ',' + p.y.toFixed(2);
      }
      if (first) return;
      const pY = Number.isFinite(S.playerY) ? S.playerY : 0;
      d += 'L' + pSvgX.toFixed(2) + ',' + pY.toFixed(2);
      srLine.setAttribute('d', d);

      if (firstX !== null && Number.isFinite(bottomY)) {
        const fillD = d + 'L' + pSvgX.toFixed(2) + ',' + bottomY.toFixed(2) + 'L' + firstX.toFixed(2) + ',' + bottomY.toFixed(2) + 'Z';
        srFill.setAttribute('d', fillD);
      }

      const pc = svg.querySelector('circle.eLYY7') || playerCircle;
      if (pc) { pc.setAttribute('cx', pSvgX.toFixed(2)); pc.setAttribute('cy', pY.toFixed(2)); }
    }

    // ---------- TICK ----------
    let lastTickLog = 0;
    function tick(dt) {
      if (!S.started || S.dead) return;
      if (dateInfoList.length && !dateInfoList[0].el.isConnected) scanDates();
      const delta = SPEED * dt;
      S.world += delta;
      updateDates(delta);
      syncTimeDisplay();
      if (S.started && !S.dead) {
        if (!wasLocked) { wasLocked = true; lastQuoteWorld = S.world; applyLockedQuote(); }
        else if (S.world - lastQuoteWorld >= QUOTE_INTERVAL) { lastQuoteWorld = S.world; applyLockedQuote(); }
        else if (++guardCounter % 15 === 0) reassertQuote();
      }
      spawnWallsAhead();
      while (S.world - S.lastWx >= SAMPLE) { S.lastWx += SAMPLE; buf.push({ wx: S.lastWx, y: S.playerY }); }
      S.playerVY = Math.min(S.playerVY + GRAV * dt, 1200);
      S.playerY += S.playerVY * dt;
      if (S.playerY < Y_TOP + 2) { S.playerY = Y_TOP + 2; S.playerVY = 0; }
      if (S.playerY > Y_BOT - 2) { S.playerY = Y_BOT - 2; S.playerVY = 0; }
      while (buf.length > 1 && S.playerSvgX + (buf[0].wx - S.world) < CULL_X) buf.shift();
      renderWalls();
      updateTriangles();
      if (checkCollision()) { S.dead = true; console.log('[SR] dead @world=' + S.world.toFixed(0)); wasLocked = false; restoreSearchOrig(); }
      render();
      updateDisplays();
      if (performance.now() - lastTickLog > 1000) {
        lastTickLog = performance.now();
        console.log('[SR] tick world=' + S.world.toFixed(1) + ' y=' + S.playerY.toFixed(1));
      }
    }

    let last = performance.now();
    function frame(now) {
      const dt = Math.min((now - last) / 1000, 0.05);
      last = now;
      try { tick(dt); } catch (e) { console.error('[SR] tick err', e); }
      S.raf = requestAnimationFrame(frame);
    }

    // ---------- RESET / FLAP / INPUT ----------
    function reset() {
      Object.assign(S, { world: startWx, lastWx: startWx, playerY: startY, playerVY: 0, playerSvgX: startWx, started: false, dead: false });
      buf.length = 0;
      for (const [x, y] of origLinePts) buf.push({ wx: x, y });
      clearWalls(); resetDates(); syncTimeDisplay();
      lastQuoteWorld = 0;
      wasLocked = false;
      guardCounter = 0;
      restoreSearchOrig();
      initWalls(); render(); updateDisplays(); renderWalls(); updateTriangles();
    }

    function flap() {
      if (S.dead) { reset(); return; }
      if (!S.started) {
        S.started = true;
        document.querySelector('.Z2KDD')?.classList.add('sr-playing');
        console.log('[SR] START');
      }
      S.playerVY = FLAP;
    }
    function onKey(e) {
      if (e.code === 'Escape') { e.preventDefault(); destroy(); return; }
      if (e.code === 'Space' || e.code === 'ArrowUp' || e.code === 'KeyW') {
        e.preventDefault(); e.stopImmediatePropagation(); flap();
      }
    }
    function onDown(e) {
      if (!host.contains(e.target)) return;
      if (e.cancelable) e.preventDefault();
      e.stopPropagation(); e.stopImmediatePropagation(); flap();
    }
    addEventListener('keydown', onKey, true);
    document.addEventListener('keydown', onKey, true);
    document.addEventListener('pointerdown', onDown, true);
    document.addEventListener('touchstart', onDown, { passive: false, capture: true });

    initWalls(); render(); updateDisplays(); syncTimeDisplay(); renderWalls(); updateTriangles();
    S.raf = requestAnimationFrame(frame);

    // ---------- DESTROY ----------
    function destroy() {
      cancelAnimationFrame(S.raf);
      removeEventListener('keydown', onKey, true);
      document.removeEventListener('keydown', onKey, true);
      document.removeEventListener('pointerdown', onDown, true);
      document.removeEventListener('touchstart', onDown, true);
      try { document.querySelectorAll('.Z2KDD.sr-playing').forEach(h => h.classList.remove('sr-playing')); } catch (e) {}
      try { paths.forEach((p, i) => { if (origDs[i] !== null) p.setAttribute('d', origDs[i]); }); } catch (e) {}
      try { playerCircle.setAttribute('cx', origCx); } catch (e) {}
      try { playerCircle.setAttribute('cy', origCy); } catch (e) {}
      try { priceSpan.textContent = origPriceText; } catch (e) {}
      try { if (pctSpan) pctSpan.textContent = origPctText; } catch (e) {}
      try { if (absSpan) absSpan.textContent = origAbsText; } catch (e) {}
      try { if (arrowIcon) arrowIcon.textContent = origArrowText; } catch (e) {}
      resetDates();
      try { svg.querySelectorAll('g.tick[data-phantom="1"]').forEach(el => el.remove()); } catch (e) {}
      try { if (timeDiv) timeDiv.textContent = origTimeText; } catch (e) {}
      wasLocked = false;
      restoreSearchOrig();
      if (quoteObserver) try { quoteObserver.disconnect(); } catch (e) {}
      try { quoteStyle.remove(); } catch (e) {}
      clearWalls();
      wallG.remove(); triG.remove(); srOverlay.remove();
      try { hideStyle.remove(); } catch (e) {}
      delete window.__SAVE_RUPIAH__;
      console.log('[SR] destroyed');
    }

    window.__SAVE_RUPIAH__ = { destroy, state: S };
    console.log('[SR] game ready | axis', Y_TOP, '→', Y_BOT, '| rate', RATE_TOP, '→', RATE_BOT, '| base=' + baseRate.toFixed(4), '| playerX=' + S.playerSvgX.toFixed(2), '| stroke=' + strokeColor);
    console.log('[SR] press SPACE / ↑ / W or click chart to START');
  }

  // ---------- BOOTSTRAP ----------
  function elementsReady() {
    const host = document.querySelector('.Z2KDD');
    if (!host) return false;
    const svg = host.querySelector('svg');
    if (!svg || !svg.querySelector('g.gJBfM') || !svg.querySelector('circle.eLYY7')) return false;
    if (!document.querySelector('.zhtAvb .N6SYTe [jsname="Pdsbrc"] span')) return false;
    return true;
  }

  // whitelist gate — native untouched on unsupported tabs
  function ensureGame() {
    if (window.__SAVE_RUPIAH__) return;
    if (!isSupportedTab(getActiveTab())) return;
    if (!elementsReady()) return;
    try { runGame(); } catch (e) { console.warn('[SR] launch failed', e); }
  }
  function cleanupGame() {
    if (window.__SAVE_RUPIAH__) {
      try { window.__SAVE_RUPIAH__.destroy(); } catch (e) {}
      try { delete window.__SAVE_RUPIAH__; } catch (e) {}
    }
  }
  function handleUrlChange() {
    if (location.pathname !== currentPath) {
      console.log('[SR] path changed:', currentPath, '→', location.pathname);
      currentPath = location.pathname;
      cleanupGame(); lastTab = null; pendingTabChange = null;
    }
  }

  setInterval(() => {
    checkTabChange();
    if (pollPendingTabChange()) return;
    handleUrlChange();
    // safety net: destroy if active tab no longer supported
    const tab = getActiveTab();
    if (window.__SAVE_RUPIAH__ && tab != null && !isSupportedTab(tab)) {
      console.log('[SR] unsupported tab, destroy:', tab);
      cleanupGame();
    }
    if (!window.__SAVE_RUPIAH__) ensureGame();
  }, 250);

  let pending = false;
  const observer = new MutationObserver(() => {
    if (pending) return;
    pending = true;
    requestAnimationFrame(() => {
      pending = false;
      checkTabChange();
      if (!pollPendingTabChange()) {
        handleUrlChange();
        if (!window.__SAVE_RUPIAH__) ensureGame();
      }
    });
  });
  observer.observe(document.documentElement, { childList: true, subtree: true });

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', ensureGame, { once: true });
  } else {
    ensureGame();
  }
})();