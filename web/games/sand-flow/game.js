// 모래 물길 — 화면·입력·연출. 규칙은 logic.js, 수치는 balance.json
(function () {
  'use strict';
  const L = window.SandFlowLogic, J = window.Juice;
  const $ = (id) => document.getElementById(id);
  const NS = 'http://www.w3.org/2000/svg';
  const todayStr = () => new Date().toISOString().slice(0, 10);
  const seedOf = (str) => { let h = 7; for (const c of str) h = (h * 31 + c.charCodeAt(0)) | 0; return h >>> 0; };
  const mk = (tag, attrs, parent) => {
    const el = document.createElementNS(NS, tag);
    for (const k in attrs) el.setAttribute(k, attrs[k]);
    if (parent) parent.appendChild(el); return el;
  };
  // balance.json 과 같은 수치 (브라우저에선 파일을 못 읽으니 여기 복사 — 바꾸면 balance.json 도 같이)
  const P = { shovelStart: 5, slack: 5, wetSec: 3, emitSec: 0.9, ripeSec: 0.7, rockP: 0.12,
              cols: 9, rows: 8, shovelMax: 6, stepSec: 0.3, src2At: 40, maxSec: 150, undoMax: 1, pots: 5 };
  const CS = 40, W = P.cols, H = P.rows;
  let streak = 0, wetHinted = J.load('wetHint', 0), potN = 5, s, daily = false, last = 0, running = false, tagTimer = 0, bigTimer = 0, first = true, finger = null, guide = null, pv = null, cells = [], potEls = [], tankEls = [], seenCollapse = 0;

  const best = () => J.load(daily ? 'dbest:' + todayStr() : 'best', 0);
  function tag(text, ms) {
    $('tag').textContent = text; clearTimeout(tagTimer);
    if (ms) tagTimer = setTimeout(() => { if ($('tag').textContent === text) $('tag').textContent = ''; }, ms);
  }
  function big(text, ms) {
    const b = $('big'); b.textContent = text; b.classList.add('on'); clearTimeout(bigTimer);
    bigTimer = setTimeout(() => b.classList.remove('on'), ms);
  }
  function syncMute() { const m = localStorage.getItem('kit:muted') === '1'; $('mute').textContent = T('mute', m); }
  $('mute').onclick = () => { J.mute(); syncMute(); };
  function fillTexts() {
    $('sTitle').textContent = T('title'); $('sSub').textContent = T('sub');
    $('sRules').innerHTML = [T('rule1'), T('rule2'), T('rule3')].map((x) => `<div>${x}</div>`).join('');
    $('goBtn').textContent = T('start'); $('dailyBtn').textContent = T('daily');
    $('copyBtn').textContent = T('copy'); $('againBtn').textContent = T('again'); $('dAgainBtn').textContent = T('dailyAgain'); $('sameBtn').textContent = T('sameAgain');
    $('rulesT').textContent = T('rulesTitle'); $('rulesB').textContent = T('rulesBody'); $('giveBtn').textContent = T('giveUp'); $('undoBtn').textContent = T('undo');
    $('sBest').textContent = [T('bestLine', J.load('best', 0)), T('dailyBest', J.load('dbest:' + todayStr(), 0))].filter(Boolean).join(' · ');
    syncMute();
  }

  // ── 그림 (모두 코드로) ──
  const yard = $('yard');
  function build(withFinger) {
    yard.innerHTML = ''; cells = []; potEls = []; tankEls = [];
    const defs = mk('defs', {}, yard);
    const sky = mk('linearGradient', { id: 'sky', x1: 0, y1: 0, x2: 0, y2: 1 }, defs);
    mk('stop', { offset: 0, 'stop-color': '#7fc4ff' }, sky); mk('stop', { offset: 1, 'stop-color': '#c9ebff' }, sky);
    // 칸 그림은 art/*.svg 를 패턴으로 깔아 쓴다 (칸 크기 = CS)
    [['sandp', 'art/sand.svg'], ['wetp', 'art/sand-wet.svg'], ['waterp', 'art/water.svg'], ['rockp', 'art/rock.svg']].forEach(([id, href]) => {
      const pt = mk('pattern', { id, width: CS, height: CS, patternUnits: 'userSpaceOnUse' }, defs);
      mk('image', { href, x: 0, y: 0, width: CS, height: CS, preserveAspectRatio: 'none' }, pt);
    });
    for (let r = 0; r < H; r++) for (let c = 0; c < W; c++) {
      const g = mk('g', { transform: `translate(${c * CS},${r * CS})` }, yard);
      const base = mk('rect', { width: CS, height: CS }, g);
      const top = mk('rect', { x: 2, y: 2, width: CS - 4, height: CS - 4, rx: 7 }, g);
      const dg = mk('g', { style: 'pointer-events:none', display: 'none' }, g);
      const dots = [0, 1, 2].map((k) => mk('circle', { cx: 12 + k * 8, cy: CS - 7, r: 3, fill: '#fff', stroke: '#6b3d10', 'stroke-width': 1 }, dg));
      cells.push({ g, base, top, key: -1, dg, dots, dk: -1 });
    }
    // 화분
    s.pots.forEach((p) => {
      const g = mk('g', { transform: `translate(${p.c * CS},${(H - 1) * CS})` }, yard);
      mk('image', { href: 'art/pot.svg', x: 0, y: 0, width: CS, height: CS }, g);
      const drops = [];
      for (let k = 0; k < p.need; k++) drops.push(mk('circle', { cx: 20 + (k - (p.need - 1) / 2) * 7, cy: 26, r: 2.8, fill: '#ffffff44' }, g));
      const num = mk('text', { class: 'num', x: 20, y: 37 }, g); num.textContent = T('potNeed', 0, p.need);
      const fl = mk('g', { transform: `translate(${p.c * CS + 20},${(H - 1) * CS + 8})`, style: 'pointer-events:none' }, yard);
      // 곧 넘침 막대·글자: 꽃봉오리 위에 얹는다 (꽃 그림보다 위에 그려야 보인다)
      const ov = mk('g', { transform: `translate(${p.c * CS},${(H - 1) * CS})`, style: 'pointer-events:none' }, yard);
      const bar = mk('rect', { x: 4, y: 1, width: CS - 8, height: 4, rx: 2, fill: '#ff5a5a', style: 'display:none' }, ov);
      const warn = mk('text', { class: 'warn', x: 20, y: -3, style: 'display:none' }, ov); warn.textContent = T('soonOver');
      potEls.push({ p, g, drops, fl, num, bar, warn, st: '', shownN: -1 });
    });
    // 물통
    s.tanks.forEach((tk) => {
      const g = mk('g', { transform: `translate(${tk.col * CS},0)`, style: 'pointer-events:none' }, yard);
      mk('image', { href: 'art/tank.svg', x: 0, y: 0, width: CS, height: CS }, g);
      const w = mk('rect', { x: 9, y: 6, width: 22, height: 5, rx: 2, fill: '#4aa8ff', 'fill-opacity': 0.85 }, g);
      const t = mk('text', { class: 'tk', x: 20, y: 18 }, g);
      tankEls.push({ tk, g, w, t, shown: '' });
    });
    if (withFinger) finger = mk('text', { x: 0, y: 0, 'font-size': 34, 'text-anchor': 'middle', style: 'pointer-events:none' }, yard);
    if (finger) { finger.textContent = '👆'; if (J.load('seen', 0)) { finger.remove(); finger = null; } else J.save('seen', 1); }
    // 첫 판 안내: 가장 가까운 빈 화분 하나에 '여기!' 깜빡
    guide = null;
    if (withFinger && finger) {
      const mid = s.tanks[0].col, p = s.pots.slice().sort((a, b) => Math.abs(a.c - mid) - Math.abs(b.c - mid))[0];
      guide = mk('text', { class: 'here', x: p.c * CS + 20, y: (H - 1) * CS - 18 }, yard); guide.textContent = '▼ ' + T('hereGuide');
    }
    pv = mk('g', { style: 'pointer-events:none', display: 'none' }, yard);
    const cellAt = (e) => {
      const r = yard.getBoundingClientRect(), k = 360 / r.width;
      return [Math.floor((e.clientY - r.top) * k / CS), Math.floor((e.clientX - r.left) * k / CS)];
    };
    let pressT = 0, longDone = false, down = false, sx = 0, sy = 0, pr = 0, pc = 0;
    yard.onpointerdown = (e) => {
      e.preventDefault(); down = true; longDone = false; sx = e.clientX; sy = e.clientY;
      [pr, pc] = cellAt(e);
      clearTimeout(pressT);
      pressT = setTimeout(() => { if (down && running) { longDone = showPreview(pr, pc); } }, 350);
    };
    yard.onpointermove = (e) => {
      if (!down) return;
      const [r, c] = cellAt(e);
      if (longDone && (r !== pr || c !== pc)) { pr = r; pc = c; longDone = showPreview(r, c) || longDone; }
      else if (!longDone && Math.hypot(e.clientX - sx, e.clientY - sy) > 14) { clearTimeout(pressT); down = false; }
    };
    const up = (e, cancel) => {
      clearTimeout(pressT);
      const was = down, long = longDone; down = false; longDone = false; hidePreview();
      if (was && !long && !cancel) onTap(pr, pc, e);
    };
    yard.onpointerup = (e) => up(e, false);
    yard.onpointercancel = (e) => up(e, true);
    yard.onpointerleave = (e) => { if (down) up(e, true); };
  }

  function hidePreview() { if (pv) { pv.setAttribute('display', 'none'); pv.innerHTML = ''; } }
  function showPreview(r, c) {
    if (!running || !pv) return false;
    const res = L.preview(s, r, c);
    if (!res) { hidePreview(); return false; }
    pv.innerHTML = ''; pv.removeAttribute('display');
    const pts = res.path.map(([rr, cc]) => `${cc * CS + 20},${rr * CS + 20}`).join(' ');
    const good = res.pot >= 0, tp = good ? s.pots.find((p) => p.c === res.pot) : null;
    const tight = !!tp && tp.need - tp.count <= 1;
    const col = good ? (tight ? '#ff9a2e' : '#ffe45e') : '#ff8a8a';
    mk('polyline', { points: pts, fill: 'none', stroke: col, 'stroke-width': 4, 'stroke-dasharray': '2 7', 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }, pv);
    mk('rect', { x: c * CS + 2, y: r * CS + 2, width: CS - 4, height: CS - 4, rx: 6, fill: 'none', stroke: '#fff', 'stroke-width': 2 }, pv);
    let label;
    if (good) {
      const idx = s.pots.findIndex((p) => p.c === res.pot);
      label = T('pvPot', idx + 1) + (tight ? T('pvTight') : '');
      mk('rect', { x: res.pot * CS + 1, y: (H - 1) * CS + 1, width: CS - 2, height: CS - 2, rx: 6, fill: 'none', stroke: col, 'stroke-width': 3 }, pv);
    } else label = res.cap ? T('pvClosed') : T('pvNone');
    const tx = Math.min(W * CS - 50, Math.max(50, c * CS + 20)), ty = r > 1 ? r * CS - 6 : r * CS + CS + 14;
    const t = mk('text', { class: 'pv', x: tx, y: ty }, pv); t.textContent = label;
    return true;
  }

  function flowerSvg(g, state) {
    g.innerHTML = '';
    // g 원점 = 화분 윗면. 그림의 줄기 아랫점(20,30)이 그 자리에 온다
    const file = { bloom: 'flower-bloom', wither: 'flower-wither', ripe: 'flower-ripe' }[state];
    if (file) mk('image', { href: `art/${file}.svg`, x: -20, y: -30, width: CS, height: CS }, g);
  }

  const slot = (r, c) => r * W + c;
  function render(now) {
    for (let r = 0; r < H; r++) for (let c = 0; c < W; c++) {
      const i = slot(r, c), v = s.cell[i], o = cells[i];
      const wetLv = v === L.SAND ? Math.min(2, Math.floor(s.wet[i] / s.P.wetSec * 3)) : 0;
      const key = v * 10 + wetLv;
      if (o.key !== key) {
        o.key = key;
        const cave = r > 0 ? '#2b2140' : 'url(#sky)';
        o.base.setAttribute('fill', cave);
        o.top.setAttribute('display', v === L.AIR || v === L.POT ? 'none' : '');
        if (v === L.SAND) { o.top.setAttribute('fill', wetLv === 2 ? '#8a6232' : wetLv === 1 ? 'url(#wetp)' : 'url(#sandp)'); o.top.setAttribute('rx', 4); o.top.setAttribute('x', 0); o.top.setAttribute('y', 0); o.top.setAttribute('width', CS); o.top.setAttribute('height', CS); }
        else if (v === L.ROCK) { o.top.setAttribute('fill', 'url(#rockp)'); o.top.setAttribute('rx', 8); o.top.setAttribute('x', 1); o.top.setAttribute('y', 1); o.top.setAttribute('width', CS - 2); o.top.setAttribute('height', CS - 2); }
        else if (v === L.WATER) { o.top.setAttribute('fill', 'url(#waterp)'); o.top.setAttribute('rx', 8); o.top.setAttribute('x', 2); o.top.setAttribute('y', 4); o.top.setAttribute('width', CS - 4); o.top.setAttribute('height', CS - 6); }
        if (r === H - 1 && v !== L.POT) o.base.setAttribute('fill', '#3a3350');
        if (r === H - 1 && v === L.POT) o.base.setAttribute('fill', '#3a3350');
      }
      // 무너지기까지 남은 시간 점 (물 옆 젖은 모래에만, 3→2→1개)
      const left = v === L.SAND && s.wet[i] > 0.01 ? Math.max(1, Math.ceil((1 - s.wet[i] / s.P.wetSec) * 3)) : 0;
      if (o.dk !== left) {
        o.dk = left; o.dg.setAttribute('display', left ? '' : 'none');
        o.dots.forEach((d, k) => { d.setAttribute('fill', k < left ? (left === 1 ? '#ff4d4d' : '#fff') : '#ffffff00'); d.setAttribute('stroke', k < left ? '#6b3d10' : '#ffffff00'); });
      }
      if (v === L.SAND && wetLv === 2) o.g.setAttribute('transform', `translate(${c * CS + Math.sin(now / 30 + i) * 2.5},${r * CS})`);
      else if (o.shake) o.g.setAttribute('transform', `translate(${c * CS},${r * CS})`);
      o.shake = v === L.SAND && wetLv === 2;
    }
    potEls.forEach((o) => {
      const p = o.p;
      if (o.shownN !== p.count) { o.shownN = p.count; o.num.textContent = T('potNeed', p.count, p.need); }
      const ripe = p.state === 'ripe';
      o.bar.style.display = ripe ? '' : 'none'; o.warn.style.display = ripe ? '' : 'none';
      if (ripe) o.bar.setAttribute('width', Math.max(0, (CS - 8) * p.ripe / P.ripeSec));
      o.drops.forEach((d, k) => d.setAttribute('fill', k < p.count ? '#4aa8ff' : '#ffffff44'));
      if (o.st !== p.state) { o.st = p.state; flowerSvg(o.fl, p.state); }
    });
    tankEls.forEach((o, k) => {
      const tk = o.tk, txt = tk.open ? String(tk.left) : Math.max(0, Math.ceil(P.src2At - s.t)) + 's';
      if (o.shown !== txt) { o.t.textContent = txt; o.shown = txt; }
      o.g.setAttribute('opacity', tk.open ? 1 : 0.55);
      o.w.setAttribute('display', tk.open && tk.left > 0 ? '' : 'none');
    });
    if (finger) {
      const show = running && s.digs === 0 && s.t < 6;
      finger.style.display = show ? '' : 'none';
      if (show) finger.setAttribute('transform', `translate(${s.tanks[0].col * CS + 20},${CS + 28 + Math.sin(now / 150) * 5})`);
    }
    if (guide && (s.pots.some((p) => p.count > 0) || s.t > 25)) { guide.remove(); guide = null; }
    $('giveBtn').hidden = !(running && s.stableT >= 3);
    const cu = running && L.canUndo(s); $('undoBtn').disabled = !cu;
    const ut = T(s.undos > 0 ? 'undo' : 'undoUsed'); if ($('undoBtn').textContent !== ut) $('undoBtn').textContent = ut;
    if (!wetHinted && running && s.wet.some((w, i) => w > 0.01 && s.cell[i] === L.SAND)) { wetHinted = 1; J.save('wetHint', 1); tag(T('hintWet') + ' ' + T('tapClose'), 0); }
    $('streak').textContent = streak > 0 ? T('streak', streak) : ''; $('streak').hidden = streak < 1;
    $('shov').textContent = T('shovels', s.shovels);
    $('flw').textContent = T('flowers', s.blooms, s.pots.length);
    $('time').textContent = T('timeLeft', Math.max(0, Math.ceil(P.maxSec - s.t)));
  }

  const cellXY = (r, c) => { const b = yard.getBoundingClientRect(), k = b.width / 360; return [b.left + (c + 0.5) * CS * k, b.top + (r + 0.5) * CS * k]; };
  function handleEvents() {
    for (const e of s.events.splice(0)) {
      if (e.type === 'dig') {
        const [x, y] = cellXY(e.r, e.c); J.burst(x, y, '#e3b86c', 10); J.sfx('tap'); J.buzz(8);
        if (first) { first = false; tag(T('hintAfter'), 4000); }
      } else if (e.type === 'noShovel') { J.sfx('error'); tag(T('noShovel'), 2500); J.shake(yard); }
      else if (e.type === 'undo') { const [x, y] = cellXY(e.r, e.c); J.burst(x, y, '#e3b86c', 8); J.sfx('tap'); tag(T('undoTag'), 2500); }
      else if (e.type === 'drop') { J.sfx('coin'); }
      else if (e.type === 'collapse') { seenCollapse++; if (seenCollapse === 1) tag(T('hintCollapse'), 3000); if (seenCollapse % 3 === 1) J.sfx('whoosh'); }
      else if (e.type === 'bloom') {
        const [x, y] = cellXY(H - 1, e.c); J.pop(T('bloom'), x, y - 20, '#ff8fb8'); J.burst(x, y - 14, '#ff8fb8', 22); J.sfx('up'); J.buzz(25);
        if (!s.over) tag(T('bloomTag', s.shovels), 2500);
      } else if (e.type === 'wither') {
        const [x, y] = cellXY(H - 1, e.c);
        if (e.why === 'over') { J.pop(T('overPop'), x, y - 20, '#ff6b6b'); tag(T('overTag'), 4000); J.sfx('hit'); J.shake(yard); J.flash('#ff4d4d33'); J.buzz(50); }
        else J.pop(T('dryPop'), x, y - 20, '#ffb3b3');
      } else if (e.type === 'src2') { big(T('src2Big'), 2200); tag(T('src2'), 3000); J.sfx('win'); }
      else if (e.type === 'end') finish();
    }
  }

  function onTap(r, c) {
    if (!running) return;
    if (finger) { finger.remove(); finger = null; }
    L.dig(s, r, c); handleEvents();
  }

  function loop(now) {
    if (!running) return;
    const dt = Math.min(0.1, (now - last) / 1000); last = now;
    L.tick(s, dt); handleEvents(); render(now);
    if (running && s.stableT >= 4 && !s.over && L.tankLeft(s) === 0 && !$('tag').textContent) tag(T('stopped'), 0);
    if (running) requestAnimationFrame(loop);
  }

  function finish() {
    running = false; render(performance.now());
    const prev = best(), sc = s.score, isNew = sc > prev;
    if (isNew) J.save(daily ? 'dbest:' + todayStr() : 'best', sc);
    $('eTitle').textContent = s.success ? T('endWin') : T('endLose'); $('eScore').textContent = T('endScore', sc);
    $('eNew').textContent = isNew ? T('newBest') : (prev > 0 ? T('toBest', prev - sc) : '');
    $('eSum').textContent = T('sumLine', s.blooms, s.overflows, s.dries, s.digs);
    streak = s.success ? streak + 1 : 0;
    if (s.success && !daily) potN = Math.min(6, potN + 1);
    $('eNext').textContent = s.success && !daily && potN > s.pots.length ? T('nextPots', potN) : '';
    $('eStreak').textContent = streak > 0 ? T('streakEnd', streak) : '';
    $('eTip').textContent = T('tipHead') + T(L.nextTip(s));
    J.sfx(s.success || isNew ? 'win' : 'lose');
    setTimeout(() => { $('endOv').hidden = false; fillTexts(); }, 700);
  }

  let lastSeed = 1, lastPots = 5, lastCut = 0, lastFast = false;
  function begin(isDaily, sameSeed) {
    daily = isDaily;
    const seed = sameSeed != null ? sameSeed : isDaily ? seedOf('sand:' + todayStr()) : (Math.random() * 4294967296) >>> 0;
    lastSeed = seed;
    const cut = isDaily ? 0 : sameSeed != null ? lastCut : Math.max(0, streak - 2), sl = Math.max(1, P.slack - cut); lastCut = cut;
    const fast = !isDaily && (sameSeed != null ? lastFast : streak >= 6); lastFast = fast; const ws = fast ? P.wetSec - 0.5 : P.wetSec;
    s = L.newGame(Object.assign({}, P, { slack: sl, wetSec: ws, pots: sameSeed != null ? lastPots : isDaily ? 5 : potN }), seed); lastPots = s.P.pots; seenCollapse = 0; $('big').classList.remove('on'); finger = null; build(true);
    $('startOv').hidden = true; $('endOv').hidden = true;
    tag(T(first ? 'hintFirst' : 'hint') + (cut > 0 ? ' ' + T('tight', P.slack - sl) : '') + (fast ? ' ' + T('fast') : ''), 4500);
    running = true; last = performance.now(); render(last); requestAnimationFrame(loop); J.sfx('tap');
  }
  $('tag').onclick = () => { if ($('tag').textContent.indexOf(T('hintWet')) === 0) $('tag').textContent = ''; };
  $('undoBtn').onclick = () => { if (running) { L.undoDig(s); handleEvents(); } };
  $('giveBtn').onclick = () => { J.sfx('tap'); J.bump($('giveBtn')); if (running) { L.giveUp(s); handleEvents(); } };
  $('copyBtn').onclick = () => {
    J.sfx('tap'); J.bump($('copyBtn'));
    const txt = T('copyLine', s.score, s.blooms, daily ? todayStr() : '');
    const ok = () => { $('copyBtn').textContent = T('copied'); setTimeout(() => { $('copyBtn').textContent = T('copy'); }, 1500); };
    try { navigator.clipboard.writeText(txt).then(ok, ok); } catch (e) { ok(); }
  };
  $('goBtn').onclick = () => begin(false);
  $('dailyBtn').onclick = () => begin(true);
  $('againBtn').onclick = () => begin(false);
  $('dAgainBtn').onclick = () => begin(true);
  $('sameBtn').onclick = () => begin(daily, lastSeed);
  fillTexts();
  s = L.newGame(P, 1); build(false); render(0); $('giveBtn').hidden = true;
})();
