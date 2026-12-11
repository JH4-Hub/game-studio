// 풍선 복어 — 화면·입력·연출. 규칙은 logic.js, 수치는 balance.json
(function () {
  'use strict';
  const L = window.PufferLogic;
  const $ = (id) => document.getElementById(id);
  const cv = $('cv'), cx = cv.getContext('2d');
  const SMALL = 3, BIG = 5.5; // 몸집 단계: 작음 <3 · 보통 · 많이 커짐 ≥5.5
  let pulseT = 0, pulsed = false, last30 = false, warnT = 0, daily = false, runs = Juice.load('runs', 0), hinted = false, s = null, P = null, held = false, running = false, last = 0, bubbles = [], fx = [], best = Juice.load('best', 0);

  // 그림 (art/*.svg). 그림 한 장 = 몸 반지름 r 에 맞춘 120칸 정사각형 (몸 반지름 40칸 = r)
  const IMG = {};
  [['puff', 'art/hero-puff.svg'], ['small', 'art/hero-small.svg'], ['big', 'art/hero-big.svg'], ['slim', 'art/hero-slim.svg'],
   ['minnow', 'art/food-minnow.svg'], ['shrimp', 'art/food-shrimp.svg'],
   ['jelly', 'art/food-jelly.svg'], ['abalone', 'art/food-abalone.svg'],
   ['heart', 'art/icon-heart.svg'], ['kelp', 'art/bg-kelp.svg']].forEach(([k, src]) => {
    const im = new Image(); im.src = src; IMG[k] = im;
  });
  const ready = (im) => !!im && im.complete && im.naturalWidth > 0;
  function sprite(im, r) { const d = r * 3; cx.drawImage(im, -d / 2, -d / 2, d, d); }

  // 글자 채우기
  $('tTitle').textContent = T('title'); $('tSub').textContent = T('sub'); $('tHint').textContent = T('startHint'); $('tHint').style.whiteSpace = 'pre-line';
  $('startBtn').textContent = T('start'); $('dailyBtn').textContent = T('daily'); $('dailyAgainBtn').textContent = T('daily'); $('againBtn').textContent = T('again'); $('cardBtn').textContent = T('saveCard');
  $('rulesTitle').textContent = T('more'); $('rules').textContent = T('rules');
  document.title = T('title');

  function dayKey() { const d = new Date(); return d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate(); }
  function dayBest() { const o = Juice.load('dayBest', null); return o && o.day === dayKey() ? o.score : 0; }
  function showTodayBest() { $('todayBest').textContent = T('todayBest', dayBest()); }
  showTodayBest();

  function viewW() { return window.KitLayout && KitLayout.mode === 'land' ? L.W : 10.5; }
  function fitCanvas() { cv.height = Math.round(cv.width * L.H / viewW()); }
  addEventListener('kit:layout', () => { fitCanvas(); });

  // ---------- 그리기 ----------
  function bg(t) {
    const g = cx.createLinearGradient(0, 0, 0, cv.height);
    g.addColorStop(0, '#2a8fb0'); g.addColorStop(0.5, '#0e5a7a'); g.addColorStop(1, '#06202f');
    cx.fillStyle = g; cx.fillRect(0, 0, cv.width, cv.height);
    // 빛줄기
    cx.save(); cx.globalAlpha = 0.07; cx.fillStyle = '#fff';
    for (let i = 0; i < 4; i++) {
      const x = ((i * 0.27 + t * 0.01) % 1.2 - 0.1) * cv.width;
      cx.beginPath(); cx.moveTo(x, 0); cx.lineTo(x + 40, 0); cx.lineTo(x - 50, cv.height); cx.lineTo(x - 110, cv.height); cx.fill();
    }
    cx.restore();
    for (const b of bubbles) { cx.globalAlpha = 0.35; cx.strokeStyle = '#d9f6ff'; cx.lineWidth = 1.5; cx.beginPath(); cx.arc(b.x * cv.width, b.y * cv.height, b.r, 0, 7); cx.stroke(); }
    cx.globalAlpha = 1;
    // 바닥 모래
    cx.fillStyle = '#c9a56b'; cx.beginPath(); cx.moveTo(0, cv.height);
    for (let x = 0; x <= cv.width; x += 20) cx.lineTo(x, cv.height - 8 - 5 * Math.sin(x * 0.05));
    cx.lineTo(cv.width, cv.height); cx.fill();
    // 바닥 해초 두 그루 (모래 위, 흔들림)
    if (ready(IMG.kelp)) {
      const h = cv.height * 0.5, w = h * 60 / 160;
      cx.save(); cx.globalAlpha = 0.9;
      cx.drawImage(IMG.kelp, cv.width * 0.02, cv.height - h + 6, w, h);
      cx.translate(cv.width * 0.97, 0); cx.rotate(Math.sin(t * 1.3) * 0.05);
      cx.drawImage(IMG.kelp, -w, cv.height - h * 0.8 + 6, w * 0.8, h * 0.8);
      cx.restore();
    }
  }

  function spikes(U, danger, t) {
    const h = P.spikeH * U.y, n = Math.round(cv.width / 36);
    cx.fillStyle = danger ? '#ff6b6b' : '#d9e2ea';
    cx.beginPath(); cx.moveTo(0, 0);
    for (let i = 0; i < n; i++) { cx.lineTo((i + 0.5) * cv.width / n, h * (1 + (danger ? 0.12 * Math.sin(t * 20) : 0))); cx.lineTo((i + 1) * cv.width / n, 0); }
    cx.fill();
    cx.fillStyle = '#7a8a99'; cx.fillRect(0, 0, cv.width, 5);
  }

  function drawFood(f, U, t) {
    const k = L.KINDS[f.kind], x = f.x * U.x, y = cv.height - f.y * U.y, r = f.r * U.y;
    const edible = s && f.r < L.radius(s.size);
    cx.save(); cx.translate(x, y + Math.sin(t * 4 + f.id) * r * 0.08);
    if (k.bonus) { cx.shadowColor = '#ffd166'; cx.shadowBlur = 18; }
    if (!edible) { cx.shadowColor = '#ff6b6b'; cx.shadowBlur = 10; } // 나보다 큰 먹이는 붉게 표시
    if (k.id === 'jelly') cx.scale(1, 1 + Math.sin(t * 5 + f.id) * 0.05); // 해파리 출렁
    if (k.id === 'shrimp') cx.rotate(Math.sin(t * 6 + f.id) * 0.1);
    if (ready(IMG[k.id])) sprite(IMG[k.id], r);
    cx.restore();
  }

  function drawFish(U, t) {
    const x = L.PX * U.x, y = cv.height - s.size * U.y, r = L.radius(s.size) * U.y;
    const blink = s.inv > 0 && Math.floor(s.inv * 12) % 2 === 0;
    cx.save(); cx.translate(x, y); if (blink) cx.globalAlpha = 0.45;
    cx.rotate(held ? 0.08 : -0.04 + Math.sin(t * 3) * 0.03); // 가라앉을 땐 기울고, 떠오를 땐 살짝 들림
    const img = held ? IMG.slim : s.size >= BIG ? IMG.big : s.size < SMALL ? IMG.small : IMG.puff;
    if (pulseT > 0) { const k = 1 + 0.35 * Math.sin((1 - pulseT / 0.5) * Math.PI); cx.scale(k, k); }
    if (ready(img)) sprite(img, r);
    cx.restore();
  }

  function draw(t) {
    const vw = viewW(); const U = { x: cv.width / vw, y: cv.height / L.H };
    bg(t);
    if (!s) return;
    const danger = L.room(s) < 1.0;
    spikes(U, danger, t);
    for (const f of s.foods) drawFood(f, U, t);
    drawFish(U, t);
    for (const p of fx) { cx.globalAlpha = Math.max(0, p.life); cx.fillStyle = p.c; cx.beginPath(); cx.arc(p.x * U.x, cv.height - p.y * U.y, p.r, 0, 7); cx.fill(); }
    cx.globalAlpha = 1;
    if (s.comboT > 0 && s.combo >= 2) { // 콤보 남은 시간 막대
      const bw = Math.min(160, cv.width * 0.4), bx = (cv.width - bw) / 2, by = P.spikeH * U.y + 14;
      cx.fillStyle = 'rgba(0,0,0,.35)'; cx.fillRect(bx, by, bw, 10);
      cx.fillStyle = '#ff6b9d'; cx.fillRect(bx, by, bw * Math.max(0, s.comboT / P.comboWindow), 10);
    }
    if (s.tideState) { // 조류 흐름선: 위(+1)·아래(-1), 예고 중엔 흐리게
      const dir = s.tideDir, a = s.tideState === 2 ? 0.5 : 0.2 + 0.15 * Math.sin(t * 12);
      cx.save(); cx.strokeStyle = dir > 0 ? '#9ff3ff' : '#ffb3a0'; cx.lineWidth = 3; cx.lineCap = 'round'; cx.globalAlpha = a;
      for (const sx of [0.04, 0.96]) for (let i = 0; i < 6; i++) {
        const y = (((i / 6 - dir * t * 0.5) % 1) + 1) % 1 * cv.height, x = cv.width * sx + (sx < 0.5 ? 8 : -8);
        cx.beginPath(); cx.moveTo(x, y); cx.lineTo(x, y + 26); cx.stroke();
        cx.beginPath(); cx.moveTo(x - 6, y + (dir > 0 ? 8 : 18)); cx.lineTo(x, y + (dir > 0 ? 0 : 26)); cx.lineTo(x + 6, y + (dir > 0 ? 8 : 18)); cx.stroke();
      }
      cx.restore();
    }
    if (warnT > 0) { // 전복 예고: 오른쪽 가장자리 금빛 깜빡임 + 화살표
      const a = 0.35 + 0.3 * Math.sin(t * 14), ay = cv.height - 6.9 * U.y;
      const g = cx.createLinearGradient(cv.width, 0, cv.width - 70, 0); g.addColorStop(0, `rgba(255,209,102,${a})`); g.addColorStop(1, 'rgba(255,209,102,0)');
      cx.fillStyle = g; cx.fillRect(cv.width - 70, 0, 70, cv.height);
      cx.fillStyle = '#ffd166'; cx.beginPath(); const bx = cv.width - 12 - 4 * Math.sin(t * 10);
      cx.moveTo(bx, ay); cx.lineTo(bx - 40, ay - 24); cx.lineTo(bx - 40, ay + 24); cx.fill();
    }
  }

  // ---------- 흐름 ----------
  function canvasXY(ev) { // 월드 좌표 → 화면 좌표 (숫자 튀기기용)
    const r = cv.getBoundingClientRect(); const U = { x: r.width / viewW(), y: r.height / L.H };
    return [r.left + ev.x * U.x, r.top + r.height - ev.y * U.y];
  }
  function burstAt(e, color, n) { for (let i = 0; i < n; i++) { const a = Math.random() * 6.28, v = 1 + Math.random() * 3;
    fx.push({ x: e.x, y: e.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, r: 2 + Math.random() * 3, c: color, life: 1 }); } }

  function hud() {
    $('hearts').innerHTML = Array.from({ length: P.hearts }, (_, i) => `<span class="${i < s.hearts ? '' : 'lost'}"><img src="art/icon-heart.svg" alt=""></span>`).join('');
    $('score').textContent = T('score', s.score);
    $('best').textContent = T('best', best);
    $('timebar').style.width = (100 * Math.min(1, s.t / P.duration)) + '%';
    const isLast = s.phase === 'play' && P.duration - s.t <= 30;
    $('timebar').parentElement.classList.toggle('last', isLast);
    if (isLast && !last30) { last30 = true; Juice.sfx('up'); Juice.pop(T('last30'), innerWidth / 2, innerHeight * 0.35, '#ff4d4d'); }
    const room = L.room(s), warn = room < 1.0;
    $('meter').classList.toggle('warn', warn);
    $('meterLbl').textContent = warn ? T('danger') : '🌊';
    $('meterBar').style.width = (100 * Math.max(0, Math.min(1, room / 6))) + '%';
    const early = runs < 3; // 처음 몇 판만 손가락 안내
    $('finger').hidden = !(early && s.t < 5 && !held && s.phase === 'play');
    if (early && s.t < 5 && s.phase === 'play') { $('coach').hidden = false; $('coach').textContent = T('fingerHint'); }
    else if (!$('coach').dataset.eat) $('coach').hidden = true;
    const m = $('mode'); m.textContent = held ? T('hold') : T('release'); m.classList.toggle('hold', held);
  }

  function handle(events) {
    for (const e of events) {
      if (e.type === 'eat') {
        if (runs < 3 && !hinted) { hinted = true; const c = $('coach'); c.dataset.eat = '1'; c.hidden = false; c.textContent = T('releaseHint');
          setTimeout(() => { c.hidden = true; delete c.dataset.eat; }, 2500); }
        const [px, py] = canvasXY(e);
        Juice.pop(e.near ? T('nearMsg', e.pts) : T('eatMsg', e.pts), px, py, e.near ? '#ff9f43' : e.bonus ? '#ffd166' : '#7bf1a8');
        if (e.combo >= 3) setTimeout(() => Juice.pop(T('comboMsg', e.combo), px, py - 34, '#ff6b9d'), 120);
        burstAt(e, e.bonus ? '#ffd166' : '#d9f6ff', e.bonus ? 24 : 9);
        Juice.sfx(e.bonus ? 'win' : 'coin'); Juice.buzz(15);
      } else if (e.type === 'sweep') {
        const [px, py] = canvasXY(e); Juice.pop(T('sweepMsg', e.pts), px, py - 30, '#ffd166'); Juice.pop(T('sweep'), innerWidth / 2, innerHeight * 0.3, '#ffd166');
        burstAt(e, '#ffd166', 22); Juice.sfx('win'); Juice.buzz(30);
      } else if (e.type === 'graze') {
        const [px, py] = canvasXY(e); Juice.pop(T('grazeMsg', e.pts), px + 30, py, '#c9b6ff'); Juice.sfx('tap'); Juice.buzz(10);
      } else if (e.type === 'hit') {
        const [px, py] = canvasXY(e); Juice.pop(T('hitMsg'), px, py, '#ff6b6b');
        Juice.shake($('wrap')); Juice.flash('#ff3b3b'); Juice.sfx('hit'); Juice.buzz(80);
      } else if (e.type === 'pop') {
        Juice.flash('#fff'); Juice.shake($('wrap')); Juice.sfx('lose'); Juice.buzz(120);
        burstAt({ x: L.PX, y: s.size }, '#ffb347', 30);
      } else if (e.type === 'tideWarn') { Juice.sfx('up'); Juice.pop(T('tideWarn'), innerWidth / 2, innerHeight * 0.3, '#9ff3ff');
      } else if (e.type === 'tide') { Juice.sfx('whoosh'); Juice.pop(T(e.dir > 0 ? 'tideUp' : 'tideDown'), innerWidth / 2, innerHeight * 0.35, e.dir > 0 ? '#9ff3ff' : '#ffb3a0');
      } else if (e.type === 'bonusWarn') { warnT = 2; Juice.sfx('up');
      } else if (e.type === 'bonus') { Juice.sfx('up'); Juice.pop(T('bonus'), innerWidth / 2, innerHeight * 0.3, '#ffd166'); }
    }
  }

  function finish() {
    running = false;
    const sz = s.bestSize.toFixed(1);
    runs++; Juice.save('runs', runs);
    $('finger').hidden = true;
    if (daily && s.score > dayBest()) Juice.save('dayBest', { day: dayKey(), score: s.score });
    showTodayBest();
    const isBest = s.score > best;
    if (isBest) { best = s.score; Juice.save('best', best); }
    $('eTitle').textContent = T(s.phase === 'won' ? 'winTitle' : s.cause === 'spike' ? 'spikeTitle' : 'heartTitle');
    $('eText').textContent = (daily ? T('dailyTag', dayKey() % 10000 > 0 ? String(dayKey()).slice(4, 6) + '/' + String(dayKey()).slice(6) : '') + ' · ' : '') + T('result', s.score, s.eaten, sz) + (s.heartBonus > 0 ? ' · ' + T('heartBonus', s.heartBonus) : '');
    $('eGoal').textContent = s.nearCount > 0 ? T('goalNear', s.nearCount + 1) : T('goalSize', (Math.floor(s.bestSize * 2) / 2 + 0.5).toFixed(1));
    $('eBest').textContent = isBest ? T('newBest') : T('best', best);
    $('eTip').textContent = T(s.phase === 'won' ? 'tipWin' : s.cause === 'spike' ? 'tipSpike' : 'tipHeart');
    setTimeout(() => { $('endBox').hidden = false; }, 700);
    if (s.phase === 'won') Juice.sfx('win');
    hud();
  }

  // 결과 카드: 복어 그림 + 점수·최대 몸집을 그림 한 장으로 저장
  function saveCard() {
    if (!s) return;
    const c = document.createElement('canvas'); c.width = 600; c.height = 600; const k = c.getContext('2d');
    const g = k.createLinearGradient(0, 0, 0, 600); g.addColorStop(0, '#2a8fb0'); g.addColorStop(1, '#06202f');
    k.fillStyle = g; k.fillRect(0, 0, 600, 600);
    k.fillStyle = 'rgba(255,255,255,.12)'; for (let i = 0; i < 10; i++) { k.beginPath(); k.arc(60 + i * 57, 80 + (i * 97) % 480, 8 + (i % 4) * 5, 0, 7); k.fill(); }
    const d = 150 + Math.min(150, s.bestSize * 28);
    if (ready(IMG.puff)) k.drawImage(IMG.puff, 300 - d / 2, 270 - d / 2, d, d);
    k.textAlign = 'center'; k.fillStyle = '#fff'; k.font = '800 44px sans-serif'; k.fillText(T('cardTitle'), 300, 70);
    k.fillStyle = '#ffd166'; k.font = '900 64px sans-serif'; k.fillText(T('cardScore', s.score), 300, 470);
    k.fillStyle = '#d9f6ff'; k.font = '700 28px sans-serif'; k.fillText(T('cardSize', s.bestSize.toFixed(1)) + (s.nearCount ? ' · ' + T('cardNear', s.nearCount) : ''), 300, 520);
    k.fillStyle = '#ffffff99'; k.font = '600 22px sans-serif'; k.fillText((daily ? T('dailyTag', String(dayKey()).slice(4, 6) + '/' + String(dayKey()).slice(6)) : T('title')), 300, 565);
    try {
      const a = document.createElement('a'); a.download = 'puffer-card.png'; a.href = c.toDataURL('image/png');
      document.body.appendChild(a); a.click(); a.remove(); Juice.sfx('coin');
    } catch (err) { /* 저장 막힘: 무시 */ }
  }
  $('cardBtn').onclick = saveCard;

  function loop(now) {
    requestAnimationFrame(loop);
    const dt = Math.min(0.05, (now - last) / 1000 || 0); last = now;
    const t = now / 1000;
    if (warnT > 0) warnT -= dt;
    if (pulseT > 0) pulseT -= dt;
    for (const b of bubbles) { b.y -= b.v * dt; if (b.y < -0.05) { b.y = 1.05; b.x = Math.random(); } }
    for (const p of fx) { p.x += p.vx * dt; p.y += p.vy * dt; p.vy -= 6 * dt; p.life -= dt * 1.6; }
    fx = fx.filter((p) => p.life > 0);
    if (running && s) {
      // 큰 dt 도 안전하게 잘게 나눠 진행
      let left = dt; while (left > 0 && s.phase === 'play') { const d = Math.min(left, 1 / 60); L.step(s, d, held); handle(s.events); left -= d; }
      if (!pulsed && s.size >= BIG) { pulsed = true; pulseT = 0.5; Juice.sfx('up'); Juice.pop(T('bigMsg'), innerWidth / 2, innerHeight * 0.4, '#ffb347'); }
      if (pulsed && s.size < BIG - 1) pulsed = false;
      hud();
      if (s.phase !== 'play') finish();
    }
    draw(t);
  }

  async function begin(isDaily) {
    daily = isDaily === true; hinted = false; $('coach').hidden = true; delete $('coach').dataset.eat;
    if (!P) { const res = await fetch('balance.json', { cache: 'no-store' }); P = L.paramsFrom(await res.json()); }
    s = L.newRun(P, daily ? dayKey() : (Math.random() * 2 ** 31) | 0);
    held = false; warnT = 0; pulseT = 0; pulsed = false; last30 = false; fx = []; running = true; last = performance.now();
    $('startBox').hidden = true; $('endBox').hidden = true;
    hud(); Juice.sfx('whoosh');
  }

  // 입력: 어디든 누르고 있으면 바람 빼기 (버튼·규칙 보기 제외)
  function isUi(e) { return e.target.closest && e.target.closest('button, summary, details'); }
  addEventListener('pointerdown', (e) => { if (isUi(e)) return; held = true; if (running) Juice.sfx('tap'); });
  addEventListener('pointerup', () => { held = false; });
  addEventListener('pointercancel', () => { held = false; });
  addEventListener('blur', () => { held = false; });
  addEventListener('keydown', (e) => { if (e.code === 'Space') { held = true; e.preventDefault(); } });
  addEventListener('keyup', (e) => { if (e.code === 'Space') held = false; });
  $('startBtn').onclick = () => begin(false); $('againBtn').onclick = () => begin(false);
  $('dailyBtn').onclick = () => begin(true); $('dailyAgainBtn').onclick = () => begin(true);

  for (let i = 0; i < 18; i++) bubbles.push({ x: Math.random(), y: Math.random(), r: 2 + Math.random() * 4, v: 0.05 + Math.random() * 0.1 });
  fitCanvas();
  fetch('balance.json').then((r) => r.json()).then((b) => { P = L.paramsFrom(b); });
  requestAnimationFrame(loop);
})();
