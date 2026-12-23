// 빗방울 유리창 — 화면·입력·연출. 규칙은 logic.js, 수치는 balance.json
(function () {
  'use strict';
  const L = window.RainGlassLogic, J = window.Juice;
  const $ = (id) => document.getElementById(id);
  const todayStr = () => new Date().toISOString().slice(0, 10);
  const seedOf = (str) => { let h = 7; for (const c of str) h = (h * 31 + c.charCodeAt(0)) | 0; return h >>> 0; };
  // balance.json 과 같은 수치 (브라우저에선 파일을 못 읽으니 여기 복사 — 바꾸면 balance.json 도 같이)
  const P = { m0: 10, drops: 52, smallMass: 0.15, bigMass: 5, eatGain: 0.6, vBase: 4.5, vGrow: 1.2, lateral: 140,
              wiperAt: 24, wiperEvery: 22, gapW: 80, wiperKeep: 0.5, gapBonus: 0.1, slowFrac: 0.14, slowSec: 6, slowMul: 0.5, slowGain: 0.4, wipers: 3, refillN: 4, refillMass: 0.18, wiperTighten: 8, warnSec: 2, sweepSpeed: 240, touch: 0.85, swallowKeep: 0.5 };
  const cv = $('glass'), cx = cv.getContext('2d');
  let s = null, daily = false, running = false, last = 0, tagTimer = 0, bigTimer = 0, first = J.load('seen', 0) === 0, down = false, bestMark = 0, bestHit = false, shakeT = 0, gaps = 0, swM = 0, ripples = [], fog = [];

  const best = () => J.load(daily ? 'dbest:' + todayStr() : 'best', 0);
  function tag(text, ms) {
    $('tag').textContent = text; clearTimeout(tagTimer);
    if (ms) tagTimer = setTimeout(() => { if ($('tag').textContent === text) $('tag').textContent = ''; }, ms);
  }
  function big(text, ms) {
    const b = $('big'); b.textContent = text; b.classList.add('on'); clearTimeout(bigTimer);
    bigTimer = setTimeout(() => b.classList.remove('on'), ms);
  }
  function syncMute() { $('mute').textContent = T('mute', localStorage.getItem('kit:muted') === '1'); }
  $('mute').onclick = () => { J.mute(); syncMute(); };
  function fillTexts() {
    $('sTitle').textContent = T('title'); $('sSub').textContent = T('sub');
    $('sRules').innerHTML = `<div>${T('ruleOne')}</div>`;
    for (const k of ['lg1', 'lg2', 'lg3', 'lg4']) $(k).textContent = T(k);
    $('goBtn').textContent = T('start'); $('dailyBtn').textContent = T('daily');
    $('copyBtn').textContent = T('copyBtn'); $('againBtn').textContent = T('again'); $('dAgainBtn').textContent = T('dailyAgain'); $('dAgainNote').textContent = T('dailyNote');
    $('rulesT').textContent = T('rulesTitle'); $('rulesB').textContent = T('rulesBody');
    $('sBest').textContent = [T('bestLine', J.load('best', 0)), T('dailyBest', J.load('dbest:' + todayStr(), 0))].filter(Boolean).join(' · ');
    syncMute();
  }

  // ── 그림 (art/*.svg 를 캔버스에 그림. 없으면 아무것도 안 그려지고 다음 프레임에 다시 그림) ──
  const IMG = {};
  for (const n of ['drop-me', 'drop-small', 'drop-big', 'drop-slow', 'sill', 'wiper']) { IMG[n] = new Image(); IMG[n].src = 'art/' + n + '.svg'; IMG[n].onload = () => draw(); }
  const SX = cv.width / L.W, SY = cv.height / L.H;
  // 스프라이트 몸통(원)이 지름 2r 이 되도록 조금 크게 그림 (그림 원 반지름 17.6/20)
  function drawDrop(img, x, y, r) {
    const k = r * 2.24;
    cx.drawImage(img, x - k / 2, y - k / 2, k, k);
  }
  function draw() {
    cx.setTransform(SX, 0, 0, SY, 0, 0);
    if (shakeT > 0) cx.translate((Math.random() - 0.5) * shakeT * 6, (Math.random() - 0.5) * shakeT * 6);
    // 유리창 뒤 밤 풍경 + 김
    const bg = cx.createLinearGradient(0, 0, 0, L.H);
    bg.addColorStop(0, '#23324a'); bg.addColorStop(1, '#3c5573');
    cx.fillStyle = bg; cx.fillRect(-10, -10, L.W + 20, L.H + 20);
    for (const f of fog) { cx.fillStyle = `rgba(190,215,240,${f.a})`; cx.beginPath(); cx.arc(f.x, f.y, f.r, 0, 6.2832); cx.fill(); }
    if (!s) return;
    // 젖은 길
    cx.lineCap = 'round';
    for (let i = 1; i < s.trail.length; i++) {
      const a = s.trail[i - 1], b = s.trail[i];
      cx.strokeStyle = 'rgba(210,235,255,.22)'; cx.lineWidth = b.r * 1.1;
      cx.beginPath(); cx.moveTo(a.x, a.y); cx.lineTo(b.x, b.y); cx.stroke();
    }
    const pr = L.radius(s.m);
    // 방울: 나보다 작으면 푸른 방울(먹을 수 있음), 나보다 크면 붉은 방울(닿으면 끝)
    for (const d of s.drops) if (d.alive) drawDrop(d.m < s.m ? (d.kind === 'slow' ? IMG['drop-slow'] : IMG['drop-small']) : IMG['drop-big'], d.x, d.y, d.r);
    // 와이퍼 예고·진행
    for (const w of s.wipers) {
      if (w.state === 'warn') {
        const on = Math.floor(s.t * 6) % 2 === 0;
        cx.fillStyle = on ? 'rgba(255,230,120,.28)' : 'rgba(255,230,120,.1)'; cx.fillRect(0, 0, L.W, 14);
        cx.fillStyle = 'rgba(120,255,190,.25)'; cx.fillRect(w.gapX, 0, w.gapW, L.SILL);
        cx.strokeStyle = 'rgba(120,255,190,.8)'; cx.setLineDash([6, 6]); cx.lineWidth = 2;
        cx.strokeRect(w.gapX, 1, w.gapW, L.SILL - 2); cx.setLineDash([]);
        // 내 방울에서 가장 가까운 마른 틈까지 점선 길 (이미 틈 안이면 표시 안 함)
        const pr0 = L.radius(s.m), lo = w.gapX + pr0, hi = w.gapX + w.gapW - pr0, tx = lo > hi ? w.gapX + w.gapW / 2 : Math.min(hi, Math.max(lo, s.x));
        if (Math.abs(tx - s.x) > 3) {
          const dir = tx > s.x ? 1 : -1;
          cx.strokeStyle = 'rgba(120,255,190,.95)'; cx.lineWidth = 3; cx.setLineDash([5, 6]); cx.lineDashOffset = -s.t * 30 * dir;
          cx.beginPath(); cx.moveTo(s.x + dir * pr0, s.y); cx.lineTo(tx, s.y); cx.stroke(); cx.setLineDash([]); cx.lineDashOffset = 0;
          cx.fillStyle = 'rgba(120,255,190,.95)'; cx.beginPath(); cx.moveTo(tx + dir * 8, s.y); cx.lineTo(tx - dir * 2, s.y - 7); cx.lineTo(tx - dir * 2, s.y + 7); cx.fill();
        }
      } else if (w.state === 'sweep') {
        const gr = cx.createLinearGradient(0, w.y - 26, 0, w.y + 4);
        gr.addColorStop(0, 'rgba(10,20,30,0)'); gr.addColorStop(1, 'rgba(10,20,30,.7)');
        cx.fillStyle = gr; cx.fillRect(0, w.y - 26, w.gapX, 30); cx.fillRect(w.gapX + w.gapW, w.y - 26, L.W - w.gapX - w.gapW, 30);
        cx.fillStyle = 'rgba(120,255,190,.18)'; cx.fillRect(w.gapX, w.y - 20, w.gapW, 22);
        cx.drawImage(IMG.wiper, 0, w.y - 7, L.W, 14); // 고무날
      }
    }
    // 내 방울: 뒤에 은은한 빛 + 그림
    cx.fillStyle = 'rgba(140,255,230,.16)'; cx.beginPath(); cx.arc(s.x, s.y, pr * 1.6, 0, 6.2832); cx.fill();
    drawDrop(IMG['drop-me'], s.x, s.y, pr);
    // 파문
    ripples = ripples.filter((r) => r.life > 0);
    for (const r of ripples) { r.life -= 0.04; cx.strokeStyle = `rgba(255,255,255,${r.life})`; cx.lineWidth = 2; cx.beginPath(); cx.arc(r.x, r.y, r.r + (1 - r.life) * 26, 0, 6.2832); cx.stroke(); }
    // 창틀 (나무 그림)
    cx.drawImage(IMG.sill, 0, L.SILL, L.W, L.H - L.SILL);
    if (s.t < 10) { // 처음 10초: 가장 가까운 먹을 수 있는 작은 방울에 옅은 고리 (먹으면 다음 목표로)
      let tg = null, bd = 1e9;
      for (const d of s.drops) if (d.alive && d.m < s.m && d.y > s.y - 10) { const k = Math.hypot(d.x - s.x, d.y - s.y); if (k < bd) { bd = k; tg = d; } }
      if (tg) {
        const pulse = 0.5 + 0.5 * Math.sin(s.t * 6), fade = Math.min(1, (10 - s.t) / 2);
        cx.strokeStyle = `rgba(255,255,255,${(0.35 + 0.3 * pulse) * fade})`; cx.lineWidth = 2;
        cx.beginPath(); cx.arc(tg.x, tg.y, tg.r + 7 + pulse * 3, 0, 6.2832); cx.stroke();
      }
    }
  }
  function makeFog() {
    const rng = L.makeRng(5); fog = [];
    for (let i = 0; i < 60; i++) fog.push({ x: rng() * L.W, y: rng() * L.H, r: 18 + rng() * 40, a: 0.03 + rng() * 0.05 });
  }

  // ── 입력: 누른 채 끌기 ──
  function toX(e) { const rc = cv.getBoundingClientRect(); return (e.clientX - rc.left) / rc.width * L.W; }
  cv.addEventListener('pointerdown', (e) => { down = true; cv.setPointerCapture(e.pointerId); if (s) L.setTarget(s, toX(e)); e.preventDefault(); });
  cv.addEventListener('pointermove', (e) => { if (down && s) L.setTarget(s, toX(e)); });
  const up = () => { down = false; };
  cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);

  // ── 진행 ──
  function hud() {
    if (!s) return;
    $('size').textContent = T('size', Math.round(s.m));
    $('rest').textContent = T('rest', Math.max(0, Math.round(L.SILL - s.y)));
    $('spd').textContent = T('speed', L.speedOf(s).toFixed(1));
    $('bestHud').textContent = bestMark > 0 ? (s.m > bestMark ? T('hudBestNew') : T('hudBest', bestMark)) : '';
    const sb = $('slowBar'); sb.hidden = !(s.slowLeft > 0); if (s.slowLeft > 0) $('slowFill').style.width = Math.min(100, s.slowLeft / P.slowSec * 100) + '%';
  }
  function onEvents(evs) {
    for (const e of evs) {
      if (e.type === 'eat') {
        J.sfx(e.big || e.slow ? 'up' : 'coin'); J.buzz(15);
        ripples.push({ x: e.x, y: e.y, r: 10, life: 1 });
        if (bestMark > 0 && !bestHit && s.m > bestMark) { bestHit = true; big(T('liveBest'), 1100); J.sfx('win'); J.flash('rgba(255,225,120,.4)'); }
        else if (e.slow) { big(T('slowGulp'), 800); J.flash('rgba(255,220,90,.35)'); } else if (e.big) { big(T('gulpBig'), 700); J.flash('rgba(140,230,255,.5)'); } else if (s.eaten === 1 || Math.random() < 0.12) big(T('gulp'), 450);
      } else if (e.type === 'warn') { J.sfx('whoosh'); tag(T('wiperWarn'), 2200); }
      else if (e.type === 'wipe') {
        if (e.safe) { gaps++; tag(T('wipeSafe'), 1600); J.sfx('win'); if (e.bonus) { big(T('gapBonus'), 900); J.flash('rgba(120,255,190,.4)'); } } else { tag(T('wipeHit'), 1800); J.sfx('hit'); J.shake($('glass')); shakeT = 1; }
      } else if (e.type === 'swallowed') { swM = e.m; J.sfx('lose'); J.buzz(80); shakeT = 1; }
      else if (e.type === 'refill') { tag(T('refillTag'), 1400); }
      else if (e.type === 'arrive') { J.sfx('win'); }
    }
  }
  function loop(now) {
    if (!running) return;
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    if (shakeT > 0) shakeT = Math.max(0, shakeT - dt * 3);
    const evs = L.step(s, dt);
    onEvents(evs); hud(); draw();
    if (s.over) { running = false; setTimeout(finish, 600); return; }
    requestAnimationFrame(loop);
  }
  function startGame(isDaily) {
    daily = isDaily;
    s = L.newRun(P, isDaily ? seedOf(todayStr()) : (Math.random() * 4294967296) >>> 0);
    $('startOv').hidden = true; $('endOv').hidden = true;
    bestMark = best(); bestHit = false; gaps = 0; swM = 0; $('slowBar').hidden = true;
    ripples = []; tag(first ? T('firstTip') : '', first ? 5000 : 0);
    running = true; last = performance.now(); hud(); requestAnimationFrame(loop);
  }
  function finish() {
    const sc = L.score(s), prev = best(), win = s.over === 'arrive';
    if (sc > prev) J.save(daily ? 'dbest:' + todayStr() : 'best', sc);
    let st = '';
    if (daily) {
      const t = todayStr(), r = J.load('dstreak', { last: '', n: 0 });
      if (r.last !== t) {
        const y = new Date(Date.now() - 864e5).toISOString().slice(0, 10);
        r.n = r.last === y ? r.n + 1 : 1; r.last = t; J.save('dstreak', r);
      }
      st = T('streak', r.n);
    }
    $('eStreak').textContent = st;
    if (first) { first = false; J.save('seen', 1); }
    $('eTitle').textContent = T(win ? 'winTitle' : 'loseTitle');
    $('eScore').textContent = T('resultSize', sc);
    $('eWhy').textContent = win ? T('whyArrive', gaps) : T('whySwallow', Math.round(swM));
    $('eNew').textContent = sc > prev && prev > 0 ? T('newBest') : (prev > 0 && sc <= prev ? T('toBest', prev - sc + 1) : '');
    $('eSum').textContent = T('sumLine', s.eaten, Math.round(s.t));
    $('endOv').hidden = false; fillTexts();
  }

  $('copyBtn').onclick = async () => {
    const line = T('shareLine', J.load('best', 0), J.load('dbest:' + todayStr(), 0));
    let ok = false;
    try { await navigator.clipboard.writeText(line); ok = true; } catch (e) {}
    $('copyBtn').textContent = T(ok ? 'copied' : 'copyFail');
    setTimeout(() => { $('copyBtn').textContent = T('copyBtn'); }, 1500);
  };
  $('goBtn').onclick = () => startGame(false);
  $('dailyBtn').onclick = () => startGame(true);
  $('againBtn').onclick = () => startGame(false);
  $('dAgainBtn').onclick = () => startGame(true);
  // ── 시작 화면 3초 자동 데모: 작은 방울을 삼켜 커지는 장면 (반복) ──
  const dv = $('demo'), dx = dv.getContext('2d');
  function demo(now) {
    if ($('startOv').hidden) return;
    const t = (now / 1000) % 3, k = t / 3, W = dv.width, H = dv.height;
    dx.clearRect(0, 0, W, H);
    dx.fillStyle = '#23324a'; dx.fillRect(0, 0, W, H);
    // 내 방울은 왼쪽에서 조금씩 오른쪽으로 흘러내리며, 왼쪽 작은 방울 두 개를 먹는다. 오른쪽 큰 방울은 피한다.
    const meY = 18 + k * (H - 50), meX = W / 2 - 36 + 30 * k, meR = 9 + (k > 0.35 ? 3 : 0) + (k > 0.7 ? 4 : 0);
    const items = [[W / 2 - 40, 0.3, 5], [W / 2 - 8, 0.65, 7], [W / 2 + 46, 0.55, 17]];
    for (const [x, at, r] of items) {
      const big = r > meR, im = big ? IMG['drop-big'] : IMG['drop-small'], y = 18 + at * (H - 50);
      if (!big && k > at) continue;
      if (im.complete) dx.drawImage(im, x - r * 1.12, y - r * 1.12, r * 2.24, r * 2.24);
    }
    if (IMG['drop-me'].complete) dx.drawImage(IMG['drop-me'], meX - meR * 1.12, meY - meR * 1.12, meR * 2.24, meR * 2.24);
    dx.fillStyle = '#e6f6ff'; dx.font = '900 16px sans-serif'; dx.textAlign = 'center';
    if (k > 0.3 && k < 0.5 || k > 0.65 && k < 0.85) dx.fillText(T('gulp'), meX, meY - meR - 8);
    requestAnimationFrame(demo);
  }
  fillTexts(); makeFog(); draw(); requestAnimationFrame(demo);
})();
