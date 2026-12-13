(() => {
  if (window.__SAVE_RUPIAH__) { try { window.__SAVE_RUPIAH__.destroy(); } catch(e){} }

  const host = document.querySelector('.Z2KDD');
  if (!host) return console.warn('[SR] .Z2KDD missing');
  const svg = host.querySelector('svg');
  if (!svg) return console.warn('[SR] svg missing');
  const gLine = svg.querySelector('g.gJBfM');
  if (!gLine) return console.warn('[SR] g.gJBfM missing');
  const playerCircle = svg.querySelector('circle.eLYY7');
  if (!playerCircle) return console.warn('[SR] eLYY7 missing');

  const priceSpan = document.querySelector('.zhtAvb .N6SYTe [jsname="Pdsbrc"] span');
  if (!priceSpan) return console.warn('[SR] price span missing');
  const changeBlock = document.querySelector('.zhtAvb .DAicsd');
  const pctSpan = changeBlock ? changeBlock.querySelector('[jsname="vY9t3b"] span') : null;
  const absSpan = changeBlock ? changeBlock.querySelector('[jsname="xnruHf"] span') : null;
  const absOuter = changeBlock ? changeBlock.querySelector('.wBomed') : null;
  const arrowIcon = changeBlock ? changeBlock.querySelector('[jsname="ohpORc"] i') : null;

  const paths = Array.from(gLine.querySelectorAll('path'));
  const linePath = gLine.querySelector('path.line') || paths[0];
  const fillPath = paths.find(p => p !== linePath && p.getAttribute('fill'));

  const origDs = paths.map(p => p.getAttribute('d'));
  const origMask = gLine.getAttribute('mask');
  const origClip = gLine.getAttribute('clip-path');
  const origCx = playerCircle.getAttribute('cx');
  const origCy = playerCircle.getAttribute('cy');
  const origPlayerStyle = playerCircle.getAttribute('style');
  const origPriceText = priceSpan.textContent;
  const origPctText = pctSpan ? pctSpan.textContent : '';
  const origPctColor = pctSpan ? pctSpan.style.color : '';
  const origAbsText = absSpan ? absSpan.textContent : '';
  const origAbsColor = absOuter ? absOuter.style.color : '';
  const origArrowText = arrowIcon ? arrowIcon.textContent : '';
  const origArrowColor = arrowIcon ? arrowIcon.style.color : '';

  function detectNumFmt(text) {
    const m = String(text || '').match(/[\d.,]+/);
    if (!m) return { dec: 2, group: ',', decSep: '.' };
    const num = m[0];
    const lastDot = num.lastIndexOf('.'), lastComma = num.lastIndexOf(',');
    let group = ',', decSep = '.';
    if (lastComma > lastDot) { group = '.'; decSep = ','; }
    let dec = 0;
    const i = num.lastIndexOf(decSep);
    if (i >= 0) dec = num.length - i - 1;
    if (lastDot < 0 && lastComma < 0) dec = 0;
    return { dec, group, decSep };
  }
  function formatNum(n, fmt, signed) {
    const absVal = Math.abs(n);
    const pow = Math.pow(10, fmt.dec);
    const isZero = Math.round(absVal * pow) === 0;
    let s = absVal.toFixed(fmt.dec);
    let [int, frac] = s.split('.');
    if (fmt.group) int = int.replace(/\B(?=(\d{3})+(?!\d))/g, fmt.group);
    const body = fmt.dec > 0 ? int + (fmt.decSep || '.') + frac : int;
    if (signed) return isZero ? body : ((n < 0 ? '-' : '+') + body);
    return (n < 0 && !isZero ? '-' : '') + body;
  }
  function parseWithFmt(text, fmt) {
    if (text == null) return NaN;
    let s = String(text).trim();
    const sign = /^[-(]/.test(s) ? -1 : 1;
    s = s.replace(/[^\d.,]/g, '');
    if (fmt.group) s = s.split(fmt.group).join('');
    if (fmt.decSep && fmt.decSep !== '.') s = s.replace(fmt.decSep, '.');
    const n = parseFloat(s);
    return isFinite(n) ? sign * n : NaN;
  }

  const priceFmt = detectNumFmt(origPriceText);
  const pctFmt   = detectNumFmt(origPctText);
  const absFmt   = detectNumFmt(origAbsText);

  gLine.removeAttribute('mask');
  gLine.removeAttribute('clip-path');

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
      const tr = g.getAttribute('transform') || '';
      const m = tr.match(/translate\(\s*(-?[\d.]+)[ ,]+(-?[\d.]+)\s*\)/);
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

  const MONTH_LISTS = {
    en: { names: ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'] },
    id: { names: ['Jan','Feb','Mar','Apr','Mei','Jun','Jul','Agu','Sep','Okt','Nov','Des'] },
  };
  function findMonthIndex(txt) {
    const t = txt.toLowerCase();
    for (const [lang, list] of Object.entries(MONTH_LISTS)) {
      for (let i = 0; i < list.names.length; i++) {
        if (list.names[i].toLowerCase() === t) return { idx: i, lang };
      }
    }
    const fullEn = ['january','february','march','april','may','june','july','august','september','october','november','december'];
    const fi = fullEn.indexOf(t);
    if (fi >= 0) return { idx: fi, lang: 'en' };
    const fullId = ['januari','februari','maret','april','mei','juni','juli','agustus','september','oktober','november','desember'];
    const fidx = fullId.indexOf(t);
    if (fidx >= 0) return { idx: fidx, lang: 'id' };
    return null;
  }
  function parseDateText(raw) {
    const s = String(raw).trim();
    let m;
    if ((m = s.match(/^([A-Za-z]+)\s+(\d{1,2}),?\s+(\d{4})$/))) {
      const mi = findMonthIndex(m[1]); if (mi) return { year:+m[3], month:mi.idx, day:+m[2], fmt:'monDDYYYY', lang:mi.lang };
    }
    if ((m = s.match(/^([A-Za-z]+)\s+(\d{1,2})$/))) {
      const mi = findMonthIndex(m[1]); if (mi) return { year:null, month:mi.idx, day:+m[2], fmt:'monDD', lang:mi.lang };
    }
    if ((m = s.match(/^(\d{1,2})\s+([A-Za-z]+)\s+(\d{4})$/))) {
      const mi = findMonthIndex(m[2]); if (mi) return { year:+m[3], month:mi.idx, day:+m[1], fmt:'DDmonYYYY', lang:mi.lang };
    }
    if ((m = s.match(/^(\d{1,2})\s+([A-Za-z]+)$/))) {
      const mi = findMonthIndex(m[2]); if (mi) return { year:null, month:mi.idx, day:+m[1], fmt:'DDmon', lang:mi.lang };
    }
    if ((m = s.match(/^(\d{4})-(\d{2})-(\d{2})$/)))
      return { year:+m[1], month:+m[2]-1, day:+m[3], fmt:'ISO', lang:'en' };
    if ((m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/)))
      return { year:+m[3], month:+m[1]-1, day:+m[2], fmt:'slashMDY', lang:'en' };
    if ((m = s.match(/^(\d{1,2})\/(\d{1,2})$/)))
      return { year:null, month:+m[1]-1, day:+m[2], fmt:'slashMD', lang:'en' };
    return null;
  }
  function pad2(n) { return String(n).padStart(2, '0'); }
  function formatDate(y, m, d, info) {
    const list = (MONTH_LISTS[info.lang] || MONTH_LISTS.en).names;
    const ms = list[m];
    switch (info.fmt) {
      case 'monDD':     return ms + ' ' + d;
      case 'DDmon':     return d + ' ' + ms;
      case 'monDDYYYY': return ms + ' ' + d + ', ' + y;
      case 'DDmonYYYY': return d + ' ' + ms + ' ' + y;
      case 'ISO':       return y + '-' + pad2(m+1) + '-' + pad2(d);
      case 'slashMDY':  return (m+1) + '/' + d + '/' + y;
      case 'slashMD':   return (m+1) + '/' + d;
      default:          return ms + ' ' + d;
    }
  }
  function addDaysToInfo(info, days) {
    const y = info.year != null ? info.year : new Date().getFullYear();
    const dt = new Date(y, info.month, info.day);
    dt.setDate(dt.getDate() + days);
    return { year: dt.getFullYear(), month: dt.getMonth(), day: dt.getDate() };
  }

  const dateInfoList = [];
  let dateCycle = 0, dateCycleDays = 0, dateWrapLeft = 0, dateWrapRight = 0;
  function scanDates() {
    dateInfoList.length = 0;
    const dateAxisG = svg.querySelector('g.pmHZZb');
    if (!dateAxisG) return;
    for (const g of dateAxisG.querySelectorAll('g.tick')) {
      const tr = g.getAttribute('transform') || '';
      const m = tr.match(/translate\(\s*(-?[\d.]+)[ ,]+(-?[\d.]+)\s*\)/);
      if (!m) continue;
      const txt = g.querySelector('text');
      if (!txt) continue;
      const info = parseDateText(txt.textContent);
      if (!info) continue;
      dateInfoList.push({ el: g, textEl: txt, origX: +m[1], x: +m[1], info,
                          origText: txt.textContent, origTransform: tr });
    }
    dateInfoList.sort((a, b) => a.origX - b.origX);
    if (dateInfoList.length < 2) return;
    const xs = dateInfoList.map(d => d.origX);
    const spacing = (xs[xs.length - 1] - xs[0]) / (dateInfoList.length - 1);
    const diffs = [];
    for (let i = 1; i < dateInfoList.length; i++) {
      const a = dateInfoList[i-1].info, b = dateInfoList[i].info;
      const ay = a.year != null ? a.year : new Date().getFullYear();
      const by = b.year != null ? b.year : new Date().getFullYear();
      const da = new Date(ay, a.month, a.day);
      const db = new Date(by, b.month, b.day);
      diffs.push(Math.max(1, Math.round((db - da) / 86400000)));
    }
    diffs.sort((x, y) => x - y);
    const median = diffs[Math.floor(diffs.length / 2)] || 7;
    dateCycle = spacing * dateInfoList.length;
    dateCycleDays = median * dateInfoList.length;
    dateWrapLeft = xs[0] - spacing * 0.5;
    dateWrapRight = xs[xs.length - 1] + spacing * 0.5;
  }
  scanDates();

  function updateDates(deltaWorld) {
    if (!dateInfoList.length) return;
    for (const d of dateInfoList) {
      d.x -= deltaWorld;
      let changed = false;
      while (d.x < dateWrapLeft) {
        d.x += dateCycle;
        d.info = Object.assign({}, d.info, addDaysToInfo(d.info, dateCycleDays));
        changed = true;
      }
      while (d.x > dateWrapRight + dateCycle) {
        d.x -= dateCycle;
        d.info = Object.assign({}, d.info, addDaysToInfo(d.info, -dateCycleDays));
        changed = true;
      }
      if (changed && d.textEl)
        d.textEl.textContent = formatDate(d.info.year != null ? d.info.year : new Date().getFullYear(),
                                          d.info.month, d.info.day, d.info);
      d.el.setAttribute('transform', 'translate(' + d.x.toFixed(2) + ',0)');
    }
  }

  const origLinePts = parseD(linePath.getAttribute('d'));
  if (origLinePts.length < 2) return console.warn('[SR] bad line');
  const origFillPts = fillPath ? parseD(fillPath.getAttribute('d')) : [];
  const bottomY = origFillPts.length ? Math.max(...origFillPts.map(p => p[1])) : Y_BOT;

  const startY = origLinePts[origLinePts.length - 1][1];
  const textChange = parseWithFmt(origAbsText, absFmt);

  const rateSlope = (RATE_BOT - RATE_TOP) / (Y_BOT - Y_TOP);
  const rateForY = y => RATE_TOP + (y - Y_TOP) * rateSlope;
  const startRateAxis = rateForY(startY);
  const baseRate = startRateAxis - (isFinite(textChange) ? textChange : 0);

  const SAMPLE = 8, SPEED = 140, GRAV = 900, FLAP = -300;

  const buf = [];
  for (const [x, y] of origLinePts) buf.push({ wx: x, y });

  const S = {
    world: origLinePts[origLinePts.length - 1][0],
    lastWx: origLinePts[origLinePts.length - 1][0],
    playerY: startY,
    playerVY: 0,
    playerSvgX: origLinePts[origLinePts.length - 1][0],
    started: false,
    raf: 0
  };

  function updateDisplays() {
    const rate = rateForY(S.playerY);
    const change = rate - baseRate;
    const pct = baseRate !== 0 ? (change / baseRate) * 100 : 0;
    const isPos = change > 0, isZero = Math.abs(change) < 1e-9;
    const color = isPos ? 'var(--fh-sentiment-positive, #188038)'
      : isZero ? 'var(--fh-foreground-on-surface-default, #5f6368)'
      : 'var(--fh-sentiment-negative, #d93025)';

    priceSpan.textContent = formatNum(rate, priceFmt, false);
    if (pctSpan)   { pctSpan.textContent = formatNum(pct, pctFmt, true) + '%'; pctSpan.style.color = color; }
    if (absSpan)   { absSpan.textContent = formatNum(change, absFmt, true); }
    if (absOuter)  { absOuter.style.color = color; }
    if (arrowIcon) { arrowIcon.textContent = isZero ? '' : (isPos ? 'arrow_upward' : 'arrow_downward'); arrowIcon.style.color = color; }
    playerCircle.setAttribute('style', 'fill: ' + color + '; opacity: 1;');
  }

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
    if (fillPath && firstX !== null) {
      fillPath.setAttribute('d', d + 'L' + S.playerSvgX.toFixed(2) + ',' + bottomY + 'L' + firstX.toFixed(2) + ',' + bottomY + 'Z');
    }
    playerCircle.setAttribute('cx', S.playerSvgX.toFixed(2));
    playerCircle.setAttribute('cy', S.playerY.toFixed(2));
  }

  function tick(dt) {
    if (!S.started) return;
    if (dateInfoList.length && !dateInfoList[0].el.isConnected) scanDates();
    const delta = SPEED * dt;
    S.world += delta;
    updateDates(delta);
    while (S.world - S.lastWx >= SAMPLE) {
      S.lastWx += SAMPLE;
      buf.push({ wx: S.lastWx, y: S.playerY });
    }
    S.playerVY = Math.min(S.playerVY + GRAV * dt, 1200);
    S.playerY += S.playerVY * dt;
    if (S.playerY < Y_TOP + 2) { S.playerY = Y_TOP + 2; S.playerVY = 0; }
    if (S.playerY > Y_BOT - 2) { S.playerY = Y_BOT - 2; S.playerVY = 0; }
    while (buf.length > 1 && S.playerSvgX + (buf[0].wx - S.world) < -100) buf.shift();
    render();
    updateDisplays();
  }

  let last = performance.now();
  function frame(now) {
    const dt = Math.min((now - last) / 1000, 0.05); last = now;
    tick(dt);
    S.raf = requestAnimationFrame(frame);
  }

  function flap() { S.playerVY = FLAP; S.started = true; }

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

  render();
  updateDisplays();
  S.raf = requestAnimationFrame(frame);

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
    if (origPlayerStyle === null) playerCircle.removeAttribute('style');
    else playerCircle.setAttribute('style', origPlayerStyle);
    priceSpan.textContent = origPriceText;
    if (pctSpan) { pctSpan.textContent = origPctText; pctSpan.style.color = origPctColor; }
    if (absSpan) absSpan.textContent = origAbsText;
    if (absOuter) absOuter.style.color = origAbsColor;
    if (arrowIcon) { arrowIcon.textContent = origArrowText; arrowIcon.style.color = origArrowColor; }
    for (const d of dateInfoList) {
      d.el.setAttribute('transform', d.origTransform);
      if (d.textEl) d.textEl.textContent = d.origText;
    }
    delete window.__SAVE_RUPIAH__;
    console.log('[SR] destroyed');
  }

  window.__SAVE_RUPIAH__ = { destroy, state: S };
  console.log('[SR] axis', Y_TOP, '→', Y_BOT, '| rate', RATE_TOP, '→', RATE_BOT,
              '| base=' + baseRate.toFixed(4),
              '| playerX=' + S.playerSvgX.toFixed(2),
              '| dateTicks=' + dateInfoList.length + ' cyc=' + dateCycle.toFixed(2) + 'px/' + dateCycleDays + 'd');
})();