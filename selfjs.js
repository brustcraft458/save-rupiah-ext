(() => {
  if (window.__SAVE_RUPIAH__) { try { window.__SAVE_RUPIAH__.destroy(); } catch(e){} }

  // --- Element queries ---
  const host = document.querySelector('.Z2KDD');
  if (!host) return console.warn('[SR] .Z2KDD missing');
  const svg = host.querySelector('svg');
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

  // --- Snapshot originals for teardown ---
  const origDs = paths.map(p => p.getAttribute('d'));
  const origMask = gLine.getAttribute('mask');
  const origClip = gLine.getAttribute('clip-path');
  const origCx = playerCircle.getAttribute('cx');
  const origCy = playerCircle.getAttribute('cy');
  const origPlayerStyle = playerCircle.getAttribute('style');
  const origPriceText = priceSpan.textContent;
  const origPctText = pctSpan?.textContent || '';
  const origAbsText = absSpan?.textContent || '';
  const origArrowText = arrowIcon?.textContent || '';

  // --- Number format helpers ---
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

  // --- SVG path & axis parsing ---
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

  // --- Date parsing/formatting ---
  const MONTHS = {
    en: ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'],
    id: ['Jan','Feb','Mar','Apr','Mei','Jun','Jul','Agu','Sep','Okt','Nov','Des']
  };
  const FULL_MONTHS = {
    en: ['january','february','march','april','may','june','july','august','september','october','november','december'],
    id: ['januari','februari','maret','april','mei','juni','juli','agustus','september','oktober','november','desember']
  };
  function findMonthIndex(txt) {
    const t = txt.toLowerCase();
    for (const [lang, names] of Object.entries(MONTHS))
      for (let i = 0; i < names.length; i++)
        if (names[i].toLowerCase() === t) return { idx: i, lang };
    for (const [lang, names] of Object.entries(FULL_MONTHS)) {
      const i = names.indexOf(t);
      if (i >= 0) return { idx: i, lang };
    }
    return null;
  }
  function parseDateText(raw) {
    const s = String(raw).trim();
    let m;
    if ((m = s.match(/^([A-Za-z]+)\s+(\d{1,2})(?:,?\s+(\d{4}))?$/))) {
      const mi = findMonthIndex(m[1]); if (mi) return { year: m[3] ? +m[3] : null, month: mi.idx, day: +m[2], fmt: 'monDD', lang: mi.lang };
    }
    if ((m = s.match(/^(\d{1,2})\s+([A-Za-z]+)(?:\s+(\d{4}))?$/))) {
      const mi = findMonthIndex(m[2]); if (mi) return { year: m[3] ? +m[3] : null, month: mi.idx, day: +m[1], fmt: 'DDmon', lang: mi.lang };
    }
    if ((m = s.match(/^(\d{4})-(\d{2})-(\d{2})$/))) return { year: +m[1], month: +m[2]-1, day: +m[3], fmt: 'ISO', lang: 'en' };
    if ((m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/))) return { year: +m[3], month: +m[1]-1, day: +m[2], fmt: 'slashMDY', lang: 'en' };
    if ((m = s.match(/^(\d{1,2})\/(\d{1,2})$/))) return { year: null, month: +m[1]-1, day: +m[2], fmt: 'slashMD', lang: 'en' };
    return null;
  }
  const pad2 = n => String(n).padStart(2, '0');
  function formatDate(y, m, d, info) {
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
    const y = info.year ?? new Date().getFullYear();
    const dt = new Date(y, info.month, info.day);
    dt.setDate(dt.getDate() + days);
    return { year: dt.getFullYear(), month: dt.getMonth(), day: dt.getDate() };
  }
  function daysBetween(a, b) {
    const ay = a.year ?? new Date().getFullYear();
    const by = b.year ?? new Date().getFullYear();
    return Math.max(1, Math.round((new Date(by, b.month, b.day) - new Date(ay, a.month, a.day)) / 86400000));
  }

  // --- Scan date axis (with phantom tick for smooth wrap) ---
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

    // Phantom tick off-screen right
    const last = dateInfoList[dateInfoList.length-1];
    const prev = dateInfoList[dateInfoList.length-2];
    const phantomInfo = addDaysToInfo(last.info, daysBetween(prev.info, last.info));
    const phantomEl = last.el.cloneNode(true);
    const phantomText = phantomEl.querySelector('text');
    const phantomX = last.origX + spacing;
    phantomEl.setAttribute('transform', 'translate(' + phantomX.toFixed(2) + ',0)');
    phantomEl.setAttribute('data-phantom', '1');
    phantomText.textContent = formatDate(phantomInfo.year, phantomInfo.month, phantomInfo.day, { lang: last.info.lang || 'en', fmt: 'monDD' });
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

  // --- Time display sync ---
  const timeDiv = document.querySelector('.jZZ2de');
  const origTimeText = timeDiv ? timeDiv.textContent : '';
  let timeDateFormat = 'monDD', timeLang = 'en';
  if (origTimeText) {
    let m = origTimeText.match(/^\s*([A-Za-z]+)\s+(\d{1,2})\s*,\s*(.+)$/);
    let matched = false;
    if (m) { const mi = findMonthIndex(m[1]); if (mi) { timeDateFormat = 'monDD'; timeLang = mi.lang; matched = true; } }
    if (!matched && (m = origTimeText.match(/^\s*(\d{1,2})\s+([A-Za-z]+)\s*,\s*(.+)$/))) {
      const mi = findMonthIndex(m[2]); if (mi) { timeDateFormat = 'DDmon'; timeLang = mi.lang; }
    }
  }
  const baseDatetime = (function() {
    if (!origTimeText) return null;
    const m = origTimeText.match(/^\s*([A-Za-z]+)\s+(\d{1,2})(?:,?\s*(\d{4}))?\s*,\s*(.+)$/);
    if (!m) return null;
    const mi = findMonthIndex(m[1]);
    if (!mi) return null;
    const year = m[3] ? +m[3] : new Date().getFullYear();
    const tm = m[4].match(/^(\d{1,2}):(\d{2})(?::(\d{2}))?\s*(AM|PM)?\s*(.*)$/i);
    if (!tm) return null;
    let hour = +tm[1];
    const ampm = tm[4] ? tm[4].toUpperCase() : null;
    if (ampm === 'PM' && hour < 12) hour += 12;
    if (ampm === 'AM' && hour === 12) hour = 0;
    return { year, month: mi.idx, day: +m[2], hour, minute: +tm[2], second: tm[3] ? +tm[3] : 0, tz: (tm[5] || '').trim(), hasSeconds: !!tm[3], use12: !!ampm };
  })();

  function syncTimeDisplay() {
    if (!timeDiv || !baseDatetime || !dateCycle || !dateCycleDays) return;
    const elapsedDays = (S.world - startWx) * (dateCycleDays / dateCycle);
    const baseMs = new Date(baseDatetime.year, baseDatetime.month, baseDatetime.day, baseDatetime.hour, baseDatetime.minute, baseDatetime.second).getTime();
    const cur = new Date(baseMs + elapsedDays * 86400000);
    const dateStr = formatDate(cur.getFullYear(), cur.getMonth(), cur.getDate(), { lang: timeLang, fmt: timeDateFormat });
    let h = cur.getHours(), suffix = '', hStr;
    if (baseDatetime.use12) {
      const ap = h >= 12 ? 'PM' : 'AM';
      let h12 = h % 12; if (h12 === 0) h12 = 12;
      hStr = String(h12); suffix = ' ' + ap;
    } else hStr = pad2(h);
    let timeStr = hStr + ':' + pad2(cur.getMinutes());
    if (baseDatetime.hasSeconds) timeStr += ':' + pad2(cur.getSeconds());
    timeStr += suffix;
    if (baseDatetime.tz) timeStr += ' ' + baseDatetime.tz;
    const newText = dateStr + ', ' + timeStr;
    if (timeDiv.textContent !== newText) timeDiv.textContent = newText;
  }

  // --- Rotating search quote ---
  const searchContainer = document.querySelector('.rShUm');
  const origSearchChildren = searchContainer ? Array.from(searchContainer.children).map(c => c.cloneNode(true)) : [];
  const QUOTES = [
    "People in the village don't use dollars.",
    "I am not a puppet, believe me.",
    "The economy is doing tremendously.",
    "Nobody knows stocks better than me.",
    "This is a very good price, very nice.",
    "We will make Indonesia great again.",
    "The budget? We'll save so much, you'll be tired of saving.",
    "I was trained by the best, I'm not bluffing.",
    "Free trade? We love free trade. The best trade.",
    "Everybody is saying it's incredible.",
    "My wealth? Let's not talk about it.",
    "Corruption? What corruption? Fake news.",
    "We're going to win so much, you'll get tired of winning.",
    "The stock market is doing tremendously.",
    "I alone can fix it.",
    "Believe me, it's going to be beautiful."
  ];
  let lastQuoteWorld = 0;
  const QUOTE_INTERVAL = 800;
  function updateSearchQuote() {
    if (!searchContainer) return;
    const tpl = searchContainer.querySelector('.pjFLe.j7SXMd');
    if (!tpl) return;
    const q = QUOTES[Math.floor(Math.random() * QUOTES.length)];
    const tplClass = tpl.className;
    const tplStyle = tpl.getAttribute('style') || '';
    while (searchContainer.firstChild) searchContainer.removeChild(searchContainer.firstChild);
    for (const ch of q) {
      const sp = document.createElement('span');
      sp.className = tplClass;
      if (tplStyle) sp.setAttribute('style', tplStyle);
      sp.textContent = ch === ' ' ? '\u00a0' : ch;
      searchContainer.appendChild(sp);
    }
  }

  // --- Date axis animation ---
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
    for (const d of dateInfoList) {
      d.x = d.origX;
      d.info = { ...d.origInfo };
      d.el.setAttribute('transform', d.origTransform);
      d.textEl.textContent = d.origText;
    }
  }

  // --- Line/fill/world setup ---
  gLine.removeAttribute('mask');
  gLine.removeAttribute('clip-path');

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

  const SAMPLE = 8, SPEED = 140, GRAV = 450, FLAP = -200 / Math.sqrt(2);
  const PLAYER_R = 4, WALL_WIDTH = 10, WALL_GAP_HALF = 32;
  const WALL_SPAWN_INTERVAL = 300, WALL_LEAD = 200, WALL_TRI_OFFSET = 8;
  const GAME_COLOR = 'var(--fh-sentiment-negative, #d93025)'; // fixed color

  const buf = origLinePts.map(([x, y]) => ({ wx: x, y }));
  const S = { world: startWx, lastWx: startWx, playerY: startY, playerVY: 0, playerSvgX: startWx, started: false, dead: false, raf: 0 };

  // --- Wall & triangle elements ---
  const ns = 'http://www.w3.org/2000/svg';
  const wallG = document.createElementNS(ns, 'g');
  wallG.setAttribute('class', 'sr-walls');
  wallG.style.pointerEvents = 'none';
  const triG = document.createElementNS(ns, 'g');
  triG.setAttribute('class', 'sr-tri');
  triG.style.pointerEvents = 'none';
  gLine.parentNode.appendChild(wallG);
  gLine.parentNode.appendChild(triG);

  const topTri = document.createElementNS(ns, 'polygon');
  topTri.setAttribute('fill', GAME_COLOR); topTri.setAttribute('opacity', '0.9'); topTri.setAttribute('stroke', 'none');
  const botTri = document.createElementNS(ns, 'polygon');
  botTri.setAttribute('fill', GAME_COLOR); botTri.setAttribute('opacity', '0.9'); botTri.setAttribute('stroke', 'none');
  triG.appendChild(topTri); triG.appendChild(botTri);

  const walls = [];
  const wallEls = new Map();
  let nextWallSpawn = 0, nextGapY = startY;

  function planNextGap(fromY) {
    const minY = Y_TOP + WALL_GAP_HALF + 4;
    const maxY = Y_BOT - WALL_GAP_HALF - 4;
    nextGapY = Math.max(minY, Math.min(maxY, fromY + (Math.random() - 0.5) * 80));
  }
  function clearWalls() {
    for (const el of wallEls.values()) { el.top.remove(); el.bot.remove(); }
    wallEls.clear(); walls.length = 0;
  }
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
      if (sx < -60) {
        const el = wallEls.get(w);
        if (el) { el.top.remove(); el.bot.remove(); wallEls.delete(w); }
        walls.splice(i, 1);
        continue;
      }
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
    for (const w of walls) {
      if (w.wx + WALL_WIDTH / 2 < S.world) continue;
      if (!next || w.wx < next.wx) next = w;
    }
    if (!next) { topTri.setAttribute('points', ''); botTri.setAttribute('points', ''); return; }
    const triX = Math.min(S.playerSvgX + (next.wx - S.world), S.playerSvgX + WALL_TRI_OFFSET);
    const gapTop = next.gapY - WALL_GAP_HALF, gapBot = next.gapY + WALL_GAP_HALF;
    const s = 5;
    topTri.setAttribute('points', `${(triX+s).toFixed(2)},${gapTop.toFixed(2)} ${triX.toFixed(2)},${(gapTop-s*2).toFixed(2)} ${(triX+s*2).toFixed(2)},${(gapTop-s*2).toFixed(2)}`);
    botTri.setAttribute('points', `${(triX+s).toFixed(2)},${gapBot.toFixed(2)} ${triX.toFixed(2)},${(gapBot+s*2).toFixed(2)} ${(triX+s*2).toFixed(2)},${(gapBot+s*2).toFixed(2)}`);
  }
  function checkCollision() {
    for (const w of walls) {
      if (Math.abs(w.wx - S.world) < WALL_WIDTH / 2 + PLAYER_R &&
          Math.abs(S.playerY - w.gapY) > WALL_GAP_HALF - PLAYER_R) return true;
    }
    return false;
  }

  // --- Update price/pct/abs text (no sentiment color) ---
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
    if (liveArrow) {
      const name = isZero ? '' : (isPos ? 'arrow_upward' : 'arrow_downward');
      if (liveArrow.textContent !== name) liveArrow.textContent = name;
    }
  }

  // --- Render chart line & player circle ---
  function render() {
    let d = '', first = true, firstX = null;
    for (const p of buf) {
      const sx = S.playerSvgX + (p.wx - S.world);
      if (sx < -100) continue;
      if (first) { d += 'M' + sx.toFixed(2) + ',' + p.y.toFixed(2); first = false; firstX = sx; }
      else d += 'L' + sx.toFixed(2) + ',' + p.y.toFixed(2);
    }
    if (first) return;
    d += 'L' + S.playerSvgX.toFixed(2) + ',' + S.playerY.toFixed(2);
    linePath.setAttribute('d', d);
    if (fillPath && firstX !== null)
      fillPath.setAttribute('d', d + 'L' + S.playerSvgX.toFixed(2) + ',' + bottomY + 'L' + firstX.toFixed(2) + ',' + bottomY + 'Z');
    const pc = svg.querySelector('circle.eLYY7') || playerCircle;
    pc.setAttribute('cx', S.playerSvgX.toFixed(2));
    pc.setAttribute('cy', S.playerY.toFixed(2));
  }

  // --- Game tick ---
  function tick(dt) {
    if (!S.started || S.dead) return;
    if (dateInfoList.length && !dateInfoList[0].el.isConnected) scanDates();
    const delta = SPEED * dt;
    S.world += delta;
    updateDates(delta);
    syncTimeDisplay();
    if (S.world - lastQuoteWorld >= QUOTE_INTERVAL) { lastQuoteWorld = S.world; updateSearchQuote(); }
    spawnWallsAhead();
    while (S.world - S.lastWx >= SAMPLE) { S.lastWx += SAMPLE; buf.push({ wx: S.lastWx, y: S.playerY }); }
    S.playerVY = Math.min(S.playerVY + GRAV * dt, 1200);
    S.playerY += S.playerVY * dt;
    if (S.playerY < Y_TOP + 2) { S.playerY = Y_TOP + 2; S.playerVY = 0; }
    if (S.playerY > Y_BOT - 2) { S.playerY = Y_BOT - 2; S.playerVY = 0; }
    while (buf.length > 1 && S.playerSvgX + (buf[0].wx - S.world) < -100) buf.shift();
    renderWalls();
    updateTriangles();
    if (checkCollision()) S.dead = true;
    render();
    updateDisplays();
  }

  let last = performance.now();
  function frame(now) {
    const dt = Math.min((now - last) / 1000, 0.05);
    last = now;
    tick(dt);
    S.raf = requestAnimationFrame(frame);
  }

  // --- Reset game ---
  function reset() {
    Object.assign(S, { world: startWx, lastWx: startWx, playerY: startY, playerVY: 0, playerSvgX: startWx, started: false, dead: false });
    buf.length = 0;
    for (const [x, y] of origLinePts) buf.push({ wx: x, y });
    clearWalls();
    resetDates();
    syncTimeDisplay();
    lastQuoteWorld = 0;
    if (searchContainer) {
      while (searchContainer.firstChild) searchContainer.removeChild(searchContainer.firstChild);
      for (const c of origSearchChildren) searchContainer.appendChild(c.cloneNode(true));
    }
    initWalls();
    render();
    updateDisplays();
    renderWalls();
    updateTriangles();
  }

  // --- Input handlers ---
  function flap() {
    if (S.dead) { reset(); return; }
    S.playerVY = FLAP;
    S.started = true;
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
  document.addEventListener('pointerdown', onDown, true);
  document.addEventListener('touchstart', onDown, { capture: true, passive: false });

  // --- Boot ---
  initWalls();
  render();
  updateDisplays();
  syncTimeDisplay();
  updateSearchQuote();
  renderWalls();
  updateTriangles();
  S.raf = requestAnimationFrame(frame);

  // --- Teardown ---
  function destroy() {
    cancelAnimationFrame(S.raf);
    removeEventListener('keydown', onKey, true);
    document.removeEventListener('pointerdown', onDown, true);
    document.removeEventListener('touchstart', onDown, true);
    paths.forEach((p, i) => p.setAttribute('d', origDs[i]));
    if (origMask) gLine.setAttribute('mask', origMask);
    if (origClip) gLine.setAttribute('clip-path', origClip);
    playerCircle.setAttribute('cx', origCx);
    playerCircle.setAttribute('cy', origCy);
    priceSpan.textContent = origPriceText;
    if (pctSpan) pctSpan.textContent = origPctText;
    if (absSpan) absSpan.textContent = origAbsText;
    if (arrowIcon) arrowIcon.textContent = origArrowText;
    resetDates();
    svg.querySelectorAll('g.tick[data-phantom="1"]').forEach(el => el.remove());
    if (timeDiv) timeDiv.textContent = origTimeText;
    if (searchContainer) {
      while (searchContainer.firstChild) searchContainer.removeChild(searchContainer.firstChild);
      for (const c of origSearchChildren) searchContainer.appendChild(c.cloneNode(true));
    }
    clearWalls();
    wallG.remove();
    triG.remove();
    delete window.__SAVE_RUPIAH__;
    console.log('[SR] destroyed');
  }

  window.__SAVE_RUPIAH__ = { destroy, state: S };
  console.log('[SR] game | axis', Y_TOP, '→', Y_BOT, '| rate', RATE_TOP, '→', RATE_BOT, '| base=' + baseRate.toFixed(4), '| playerX=' + S.playerSvgX.toFixed(2));
})();