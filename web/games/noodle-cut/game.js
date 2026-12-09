// 국수 썰기 — 화면·입력·연출. 규칙은 logic.js, 수치는 balance.json, 글자는 text.js
(function () {
  'use strict';
  const L = window.NoodleLogic;
  const $ = (id) => document.getElementById(id);
  const NS = 'http://www.w3.org/2000/svg';
  const KX = 216, U = 16, BELT_Y = 104; // 칼 위치, 1칸 픽셀, 벨트 윗면
  const DOUGH_Y = 76;
  let P, s, mode = 'free', phase = 'idle', t0 = 0, base = 0, raf = 0, hiddenAt = 0, timers = [];
  let bowlEls = [null, null], lastShare = '';

  const later = (fn, ms) => { const id = setTimeout(fn, ms); timers.push(id); return id; };
  const fmt = (v) => (Math.round(v * 10) / 10).toString();

  // ── 그림 (SVG 파일: art/ 폴더. 규칙과 무관한 화면 전용) ──
  const ART = { chef: 'art/chef.svg', icon: 'art/icon-noodle.svg', calm: 'art/customer-calm.svg', angry: 'art/customer-angry.svg', happy: 'art/customer-happy.svg' };
  function faceArt(mood) { // mood: 'idle' | 0..3 (별 개수 기준: 0 화남, 3 기쁨)
    const key = mood === 0 ? 'angry' : mood === 3 ? 'happy' : 'calm';
    return `<img src="${ART[key]}" alt="">`;
  }
  const iconImg = `<img class="ico" src="${ART.icon}" alt="">`;

  function el(tag, attrs, parent) {
    const e = document.createElementNS(NS, tag);
    for (const k in attrs) e.setAttribute(k, attrs[k]);
    if (parent) parent.appendChild(e);
    return e;
  }

  let sc, doughRect, doughPat, guideG, flag, knifeG;
  function buildScene() {
    sc = $('scene'); sc.innerHTML = '';
    const defs = el('defs', {}, sc);
    doughPat = el('pattern', { id: 'wr', width: 44, height: 28, patternUnits: 'userSpaceOnUse' }, defs);
    el('rect', { width: 44, height: 28, fill: '#f6e3ae' }, doughPat);
    el('path', { d: 'M4 8 Q12 2 20 8 T36 8 M10 21 Q18 15 26 21 T42 21', stroke: '#e0c37a', 'stroke-width': 2.5, fill: 'none', 'stroke-linecap': 'round' }, doughPat);
    el('rect', { x: 0, y: 0, width: 360, height: 210, fill: '#3a1d2c', opacity: 0.0 }, sc);
    // 벨트
    el('rect', { x: 0, y: BELT_Y, width: 360, height: 22, fill: '#4a3a4f' }, sc);
    el('rect', { x: 0, y: BELT_Y + 22, width: 360, height: 5, fill: '#2a2030' }, sc);
    guideG = el('g', {}, sc);
    doughRect = el('rect', { x: KX, y: DOUGH_Y, width: 144, height: 28, rx: 10, fill: 'url(#wr)', stroke: '#c9a45a', 'stroke-width': 2 }, sc);
    flag = el('g', { opacity: 0 }, sc);
    el('line', { x1: 0, y1: 0, x2: 0, y2: 40, stroke: '#ffd166', 'stroke-width': 2.5 }, flag);
    el('path', { d: 'M0 0 L14 6 L0 12 Z', fill: '#ffd166' }, flag);
    // 칼
    knifeG = el('g', { class: 'knife' }, sc);
    el('rect', { x: KX - 2, y: 12, width: 4, height: 90, fill: '#cfd8e3', stroke: '#8a98aa', 'stroke-width': 1 }, knifeG);
    el('rect', { x: KX - 9, y: 4, width: 18, height: 12, rx: 4, fill: '#8a5a44' }, knifeG);
    // 그릇
    [[80, '#5b8cff'], [190, '#ff8a5c']].forEach(([cx, col], i) => {
      const g = el('g', { transform: 'translate(0 -6)' }, sc); // 그릇을 6px 올려 아래 글자(왼쪽·오른쪽)와 겹치지 않게
      el('path', { d: `M${cx - 42} 158 H${cx + 42} Q${cx + 38} 200 ${cx} 200 Q${cx - 38} 200 ${cx - 42} 158 Z`, fill: '#fff4e0', stroke: col, 'stroke-width': 4 }, g);
      el('rect', { x: cx - 34, y: 150, width: 68, height: 6, rx: 3, fill: col, opacity: 0 }, g); // 국수 더미 자리
      bowlEls[i] = { g, cx, noodle: el('g', {}, g), label: el('text', { x: cx, y: 190, 'text-anchor': 'middle', 'font-size': 16, 'font-weight': 800, fill: '#3a1d2c' }, sc) };
      bowlEls[i].label.setAttribute('y', 184); // 그릇 올린 만큼 숫자도 올림
    });
    el('text', { x: 80, y: 208, 'text-anchor': 'middle', 'font-size': 14, 'font-weight': 700, fill: '#ffffffcc' }, sc).textContent = T('targetLeft');
    el('text', { x: 190, y: 208, 'text-anchor': 'middle', 'font-size': 14, 'font-weight': 700, fill: '#ffffffcc' }, sc).textContent = T('targetRight');
  }

  function drawGuides(order) {
    guideG.innerHTML = '';
    if (order.guide === 'none') return;
    const full = order.guide === 'full';
    for (let k = 1; k <= 12; k++) {
      const x = KX - k * U;
      if (x < 8) break;
      el('line', { x1: x, y1: BELT_Y + 2, x2: x, y2: BELT_Y + 6, stroke: '#fff', 'stroke-width': 2, opacity: full ? 0.9 : 0.28 }, guideG);
      if (full && k % 2 === 1) el('text',{ x, y: BELT_Y + 19, 'text-anchor': 'middle', 'font-size': 12, 'font-weight': 700, fill: '#ffffffcc' }, guideG).textContent = k;
    }
  }

  function setDough(len, dist) {
    const x = KX - len * U;
    doughRect.setAttribute('x', x); doughRect.setAttribute('width', 144 + len * U);
    doughPat.setAttribute('patternTransform', `translate(${-(dist * U) % 44} 0)`);
  }

  // ── 화면 갱신 ──
  const order = () => s.orders[s.idx];
  function hud() {
    $('orderNo').textContent = T('orderNo', Math.min(s.idx + 1, s.orders.length), s.orders.length);
    $('hearts').textContent = '❤️'.repeat(Math.max(0, s.hearts)) + '🤍'.repeat(Math.max(0, P.hearts - Math.max(0, s.hearts)));
    $('points').textContent = s.points;
    recGap();
    pips();
  }
  // 마지막 두 손님 동안 '최고 기록까지 +N점' (기록이 없으면 생략)
  function recGap() {
    const el2 = $('recGap'); if (!el2) return;
    const rec = Juice.load(mode === 'daily' ? 'daily-' + L.dailySeed() : 'best', 0);
    const last2 = s.idx >= s.orders.length - 2 && s.phase === 'order';
    if (!last2) { el2.textContent = ''; return; }
    if (!rec) { const g = L.nextGoal(P, s); el2.textContent = g.k === 'score' || g.k === 'finish' ? '' : T('thisGoal') + T('goals')[g.k](g.n); return; }
    const d = rec - s.points;
    el2.textContent = d > 0 ? T('recordGap', d) : d === 0 ? T('recordTie') : T('recordPass');
  }
  function pips() {
    const H = P.healStreak, n = s.streak > 0 && s.streak % H === 0 ? H : s.streak % H;
    $('pips').textContent = '●'.repeat(n) + '○'.repeat(H - n);
    $('pips').title = T('streakTitle', n, H);
  }
  function showTarget() {
    const o = order();
    const tg = L.targetOf(o, s.piece, s.p1);
    $('tgt').innerHTML = T('targetNow', s.piece ? T('targetRight') : T('targetLeft'), fmt(tg)) +
      (s.piece ? `<small>${T('targetRest', fmt(tg), fmt(s.p1))}</small>` : '');
    $('tgt').classList.remove('blink');
    if (s.piece) { void $('tgt').offsetWidth; $('tgt').classList.add('blink'); }
    if (o.guide === 'full') { flag.setAttribute('opacity', 1); flag.setAttribute('transform', `translate(${KX - tg * U} ${BELT_Y - 40})`); } else flag.setAttribute('opacity', 0);
  }
  function setFace(m) { $('face').innerHTML = faceArt(m); }

  function bowlPut(i, len, col) {
    const b = bowlEls[i];
    b.noodle.innerHTML = '';
    for (let k = 0; k < Math.min(5, Math.ceil(len)); k++) {
      el('path', { d: `M${b.cx - 30} ${156 - k * 4} Q${b.cx - 10} ${146 - k * 4} ${b.cx} ${156 - k * 4} T${b.cx + 30} ${156 - k * 4}`, stroke: '#f6e3ae', 'stroke-width': 5, fill: 'none', 'stroke-linecap': 'round' }, b.noodle);
    }
    b.label.textContent = T('cutLen', fmt(len));
    
  }
  function bowlsClear() { bowlEls.forEach((b) => { b.noodle.innerHTML = ''; b.label.textContent = ''; }); }

  // ── 흐름 ──
  function begin(seed, daily) {
    timers.forEach(clearTimeout); timers = []; cancelAnimationFrame(raf);
    mode = daily ? 'daily' : 'free';
    Juice.sfx('tap');
    s = L.newRun(P, seed);
    $('startOv').hidden = true; $('end').hidden = true;
    bowlsClear(); hud(); nextOrder();
  }

  function nextOrder() {
    const o = order();
    phase = 'intro'; base = 0;
    setFace('idle'); hud();
    $('bubble').textContent = T('bubble', o.total, o.a, o.b);
    $('bubbleHint').textContent = T('starRule', fmt(P.tol3));
    $('hint').textContent = T(o.guide === 'full' ? 'hintFull' : o.guide === 'faint' ? 'hintFaint' : 'hintNone') + (o.wobbleAmp ? T('hintWobble') : '');
    drawGuides(o); setDough(0, 0); showTarget(); bowlsClear();
    Juice.sfx('whoosh');
    later(beginPiece, 900);
  }

  function beginPiece() {
    if (s.idx === 0 && s.piece === 0 && !Juice.load('fingerSeen', 0)) {
      Juice.save('fingerSeen', 1);
      const r = $('cutBtn').getBoundingClientRect();
      const f = document.createElement('div'); f.className = 'finger'; f.textContent = '👆';
      f.style.left = (r.right - 72) + 'px'; f.style.top = (r.top + r.height / 2 - 22) + 'px'; // 버튼 오른쪽 위에 얹어 힌트 글자를 가리지 않음
      document.body.appendChild(f); toast(T('fingerHint'));
      const kill = () => f.remove(); later(kill, 3000);
      $('cutBtn').addEventListener('pointerdown', kill, { once: true });
      $('scene').addEventListener('pointerdown', kill, { once: true });
    }
    if (s.idx === 0 && s.piece === 1 && !Juice.load('secondSeen', 0)) { Juice.save('secondSeen', 1); toast(T('secondHint'), 3000); }
    phase = 'running'; t0 = performance.now(); showTarget();
    cancelAnimationFrame(raf); raf = requestAnimationFrame(frame);
  }

  function curLen() { return L.lengthAt(order(), s.piece, (performance.now() - t0) / 1000); }

  function frame() {
    if (phase !== 'running') return;
    const len = curLen();
    const cap = L.autoCutAt(P, order(), s.piece, s.p1);
    if (len >= cap) { doCut(cap, true); return; }
    setDough(len, base + len);
    raf = requestAnimationFrame(frame);
  }

  function ghostDrop(len, side) {
    const g = el('g', { class: 'ghost' }, sc);
    el('rect', { x: KX - len * U, y: DOUGH_Y, width: len * U, height: 28, rx: 10, fill: 'url(#wr)', stroke: '#c9a45a', 'stroke-width': 2 }, g);
    const dx = bowlEls[side].cx - (KX - len * U / 2);
    requestAnimationFrame(() => requestAnimationFrame(() => {
      g.style.transform = `translate(${dx}px, 62px) scale(${Math.min(1, 60 / Math.max(1, len * U))}, 1)`; g.style.opacity = 0.2;
    }));
    later(() => g.remove(), 700);
  }

  function pop(text, color, dy) {
    const r = sc.getBoundingClientRect();
    Juice.pop(text, r.left + r.width * (KX / 360) - 30, r.top + r.height * 0.18 + (dy || 0), color);
  }
  function toast(text, ms) {
    const t = document.createElement('div'); t.className = 'toast'; t.textContent = text;
    document.body.appendChild(t); later(() => t.remove(), ms || 950);
  }

  function doCut(len, auto) {
    if (phase !== 'running') return;
    phase = 'cutting'; cancelAnimationFrame(raf);
    const o = order(), piece = s.piece, tg = L.targetOf(o, piece, s.p1);
    sc.classList.add('chop'); later(() => sc.classList.remove('chop'), 110);
    Juice.sfx('hit'); Juice.buzz(18);
    ghostDrop(len, piece);
    bowlPut(piece, len);
    const diff = len - tg;
    pop(auto ? T('overcut') : (diff >= 0 ? '+' : '') + fmt(diff), Math.abs(diff) <= 0.3 ? '#9bf6ff' : '#ffb14e');
    base += len;
    const r = L.cut(s, len);
    setDough(0, base);
    if (!r.done) { later(() => { setDough(0, base); beginPiece(); }, 600); return; }
    const res = r.result;
    setFace(res.stars);
    $('bubble').textContent = T('starsText', res.stars);
    const dd = Math.round((res.p1 + res.p2 - res.total) * 10) / 10;
    const dir = dd > 0 ? T('dirLong', fmt(dd)) : dd < 0 ? T('dirShort', fmt(-dd)) : T('dirExact');
    const errTxt = dir + ' · ' + (res.stars === 3 ? T('errLine3', fmt(res.err)) : T('errLine', fmt(res.err), res.stars, fmt(P.tol3)));
    $('bubbleHint').textContent = errTxt + (res.healed ? ' · ' + T('healed') : res.perfect ? ' · ' + T('perfectBonus') : '');
    hud();
    if (res.perfect) { toast(T('just')); Juice.sfx('win'); Juice.burst(innerWidth / 2, innerHeight * 0.35, '#ffd166', 26); Juice.flash('#fff8'); }
    else if (res.stars === 3) { Juice.sfx('coin'); Juice.burst(innerWidth / 2, innerHeight * 0.35, '#9bf6ff', 16); }
    else if (res.stars === 0) { Juice.sfx('error'); Juice.shake($('scene')); Juice.flash('#ff3b3b55'); }
    else Juice.sfx('tap');
    const tri = res.stars === 3 && s.streak > 0 && s.streak % P.healStreak === 0;
    if (tri) { toast(T('streakBig')); Juice.sfx('up'); Juice.burst(innerWidth / 2, innerHeight * 0.4, '#ff9f1c', 22); }
    if (res.healed) { later(() => { toast(T('healedBig')); Juice.sfx('up'); }, tri ? 700 : 0); }
    later(() => {
      if (s.phase === 'order') nextOrder(); else finish();
    }, 1500);
  }

  function finish() {
    phase = 'end';
    const won = s.phase === 'won';
    const nm = L.nearMiss(P, s.results);
    lastShare = T('shareText', s.stars, s.points, s.idx, mode === 'daily', String(L.dailySeed()).replace(/(\d{4})(\d\d)(\d\d)/, '$1-$2-$3'))
      + '\n' + T('shareGoal', T('goals')[L.nextGoal(P, s).k](L.nextGoal(P, s).n))
      + (nm ? '\n' + T('shareNear', nm.total, fmt(nm.got), nm.order + 1) : '')
      + '\n' + T('shareUrl', location.origin + location.pathname);
    $('copyBtn').textContent = T('copy');
    const key = mode === 'daily' ? 'daily-' + L.dailySeed() : 'best';
    const prev = Juice.load(key, 0);
    const isBest = s.points > prev;
    if (isBest) Juice.save(key, s.points);
    if (mode === 'daily' && s.points > Juice.load('best', 0)) Juice.save('best', s.points);
    $('endTitle').textContent = T(won ? 'endWinTitle' : 'endLoseTitle');
    $('endStars').textContent = '⭐'.repeat(Math.min(12, s.stars)) || '—';
    $('endText').textContent = T('endText', s.stars, s.points, s.idx);
    $('endNear').textContent = nm ? T('nearMiss', nm.order + 1, nm.total, fmt(nm.got), nm.stars) : '';
    const g = L.nextGoal(P, s);
    $('endGoal').textContent = T('goalLabel') + T('goals')[g.k](g.n);
    $('endBest').textContent = isBest && s.points > 0 ? T('newBest') : T('best', Math.max(prev, s.points));
    Juice.sfx(won ? 'win' : 'lose');
    $('end').hidden = false;
    $('startOv').hidden = true;
    refreshHome();
  }

  function refreshHome() {
    $('dailyInfo').textContent = T('dailyBest', Juice.load('daily-' + L.dailySeed(), 0));
  }

  // ── 입력 ──
  function tap() { if (phase === 'running') doCut(curLen(), false); }
  $('scene').addEventListener('pointerdown', (e) => { e.preventDefault(); tap(); });
  $('cutBtn').addEventListener('pointerdown', (e) => { e.preventDefault(); tap(); });
  document.addEventListener('keydown', (e) => { if (e.code === 'Space' || e.code === 'Enter') { if (document.activeElement && document.activeElement.tagName === 'BUTTON') return; e.preventDefault(); tap(); } });
  document.addEventListener('visibilitychange', () => { // 탭 전환 중엔 시계를 멈춤
    if (document.hidden) hiddenAt = performance.now();
    else if (hiddenAt && phase === 'running') { t0 += performance.now() - hiddenAt; hiddenAt = 0; }
  });

  const rand31 = () => (Math.random() * 2 ** 31) | 0;
  $('copyBtn').onclick = async () => {
    let ok = false;
    try { await navigator.clipboard.writeText(lastShare); ok = true; } catch (e) {
      try { const ta = document.createElement('textarea'); ta.value = lastShare; document.body.appendChild(ta); ta.select(); ok = document.execCommand('copy'); ta.remove(); } catch (e2) { /* 무시 */ }
    }
    $('copyBtn').textContent = T(ok ? 'copied' : 'copyFail');
    later(() => { $('copyBtn').textContent = T('copy'); }, 1500);
  };
  $('startBtn').onclick = () => begin(rand31(), false);
  $('again').onclick = () => begin(rand31(), false);
  $('dailyBtn').onclick = () => begin(L.dailySeed(), true);
  $('dailyAgain').onclick = () => begin(L.dailySeed(), true);

  function muteLabel() { return localStorage.getItem('kit:muted') === '1' ? T('muteOn') : T('muteOff'); }
  function texts() {
    document.title = T('title');
    $('title').innerHTML = iconImg + ' ' + T('title');
    $('lOrder').textContent = T('orderLabel'); $('lHearts').textContent = T('hearts'); $('lStreak').textContent = T('streakLabel'); $('lPoints').textContent = T('points');
    $('stTitle').innerHTML = iconImg + ' ' + T('title'); $('stTag').textContent = T('tagline');
    $('startBtn').textContent = T('start'); $('dailyBtn').textContent = T('daily');
    $('cutBtn').textContent = T('cut');
    $('again').textContent = T('again'); $('dailyAgain').textContent = T('dailyAgain');
    $('rulesTitle').textContent = T('rulesTitle');
    $('rules').innerHTML = T('rules').map((r) => `<p>${r}</p>`).join('');
    $('mute').textContent = muteLabel();
    $('mute').onclick = () => { Juice.mute(); $('mute').textContent = muteLabel(); };
  }

  (async function init() {
    texts(); buildScene(); setFace('idle');
    const res = await fetch('balance.json', { cache: 'no-store' });
    P = L.paramsFrom(await res.json());
    s = L.newRun(P, L.dailySeed());
    $('hearts').textContent = '❤️'.repeat(P.hearts);
    $('orderNo').textContent = T('orderNo', 1, P.orders);
    $('points').textContent = 0; pips();
    $('bubble').textContent = T('tagline');
    refreshHome();
    if (Juice.load('best', 0)) $('stTag').textContent += ' · ' + T('best', Juice.load('best', 0));
  })();
})();
