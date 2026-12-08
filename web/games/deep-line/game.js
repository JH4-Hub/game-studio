// 심해 낚싯줄 — 화면·입력·연출. 규칙은 logic.js, 수치는 balance.json
(function () {
  'use strict';
  const L = window.DeepLineLogic, J = window.Juice;
  const $ = (id) => document.getElementById(id);
  const cv = $('cv'), ctx = cv.getContext('2d');
  const KCOL = ['#ffd9a0', '#ff8f7a', '#7ef0ff'];
  const TOP = 0.1, BOT = 0.96; // 화면 세로에서 수면·바닥 위치
  let s = null, P = null, holding = false, running = false, last = 0, W = 300, H = 375, shakeT = 0, flashCut = 0, floaters = [], bubbles = [];

  function fit() {
    const d = devicePixelRatio || 1;
    W = cv.clientWidth || 300; H = cv.clientHeight || 375;
    cv.width = W * d; cv.height = H * d; ctx.setTransform(d, 0, 0, d, 0, 0);
  }
  addEventListener('resize', fit); addEventListener('kit:layout', () => setTimeout(fit, 30));

  const px = (x) => x * W, py = (y) => (TOP + (BOT - TOP) * y) * H;
  const screenPt = (x, y) => { const b = cv.getBoundingClientRect(); return [b.left + x, b.top + y]; };

  // ── 그림 (art/*.svg, 아직 안 읽혔으면 아래 코드 도형으로 그린다) ──
  const ART = {};
  ['boat', 'rock', 'fish-anchovy', 'fish-bream', 'fish-lantern', 'jelly-a', 'jelly-b'].forEach((n) => { const im = new Image(); im.src = 'art/' + n + '.svg'; ART[n] = im; });
  const art = (n) => (ART[n] && ART[n].complete && ART[n].naturalWidth ? ART[n] : null);
  const FISH_ART = ['fish-anchovy', 'fish-bream', 'fish-lantern'];

  // ── 그리기 (그림이 없을 때만 코드 도형) ──
  function drawFish(f, k) {
    const x = px(f.x), y = py(f.y), r = k.r * W * 1.15, dir = f.vx >= 0 ? 1 : -1;
    const im = art(FISH_ART[f.kind]);
    if (im) {
      const w = r * 3.6, h = w * im.naturalHeight / im.naturalWidth;
      ctx.save(); ctx.translate(x, y); ctx.scale(dir, 1); ctx.drawImage(im, -w * 0.5, -h * 0.5, w, h); ctx.restore();
      return;
    }
    ctx.save(); ctx.translate(x, y); ctx.scale(dir, 1);
    ctx.fillStyle = KCOL[f.kind];
    ctx.beginPath(); ctx.ellipse(0, 0, r, r * 0.62, 0, 0, 7); ctx.fill();
    ctx.beginPath(); ctx.moveTo(-r * 0.8, 0); ctx.lineTo(-r * 1.5, -r * 0.55); ctx.lineTo(-r * 1.5, r * 0.55); ctx.fill();
    ctx.fillStyle = '#0b2a3a'; ctx.beginPath(); ctx.arc(r * 0.45, -r * 0.1, r * 0.13, 0, 7); ctx.fill();
    if (f.kind === 2) { // 등불어: 머리 위 불빛
      ctx.strokeStyle = '#bff8ff'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(0, -r * 0.6); ctx.quadraticCurveTo(r * 0.3, -r * 1.3, r * 0.7, -r * 1.2); ctx.stroke();
      ctx.fillStyle = '#fff'; ctx.shadowColor = '#7ef0ff'; ctx.shadowBlur = 10; ctx.beginPath(); ctx.arc(r * 0.7, -r * 1.2, r * 0.18, 0, 7); ctx.fill();
    }
    ctx.restore();
  }
  function drawJelly(j, i) {
    const x = px(j.x), y = py(j.y), r = P.jellySize * W * 1.5, t = s.elapsed * 3 + j.ph;
    const im = art(i % 2 ? 'jelly-b' : 'jelly-a');
    if (im) { // 그림 해파리: 몸통 중심을 (x,y)에 맞추고 살짝 흔들림
      const w = r * 2.1, h = w * im.naturalHeight / im.naturalWidth;
      ctx.save(); ctx.translate(x, y); ctx.rotate(Math.sin(t) * 0.06); ctx.drawImage(im, -w / 2, -h * 0.32, w, h); ctx.restore();
      return;
    }
    ctx.save(); ctx.translate(x, y);
    ctx.shadowColor = '#ff6bd6'; ctx.shadowBlur = 14;
    ctx.fillStyle = '#ff7ae0cc';
    ctx.beginPath(); ctx.arc(0, 0, r, Math.PI, 0); ctx.quadraticCurveTo(r, r * 0.35, 0, r * 0.3); ctx.quadraticCurveTo(-r, r * 0.35, -r, 0); ctx.fill();
    ctx.shadowBlur = 0; ctx.strokeStyle = '#ffa6ec'; ctx.lineWidth = 2; ctx.lineCap = 'round';
    for (let i = -2; i <= 2; i++) { ctx.beginPath(); ctx.moveTo(i * r * 0.4, r * 0.2); ctx.quadraticCurveTo(i * r * 0.4 + Math.sin(t + i) * r * 0.25, r * 0.9, i * r * 0.4 + Math.sin(t + i * 2) * r * 0.2, r * 1.5); ctx.stroke(); }
    ctx.fillStyle = '#4a0b3d'; ctx.beginPath(); ctx.arc(-r * 0.3, -r * 0.2, 2.2, 0, 7); ctx.arc(r * 0.3, -r * 0.2, 2.2, 0, 7); ctx.fill();
    ctx.restore();
  }
  function draw() {
    ctx.clearRect(0, 0, W, H);
    ctx.save();
    if (shakeT > 0) ctx.translate((Math.random() - 0.5) * shakeT * 14, (Math.random() - 0.5) * shakeT * 14);
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, '#5fc8e8'); g.addColorStop(TOP, '#2a8fb8'); g.addColorStop(0.5, '#0d4b6e'); g.addColorStop(1, '#030f22');
    ctx.fillStyle = g; ctx.fillRect(-20, -20, W + 40, H + 40);
    // 수면 물결 + 빛줄기
    ctx.strokeStyle = '#d8f6ff'; ctx.lineWidth = 2; ctx.beginPath();
    for (let x = 0; x <= W; x += 6) { const y = TOP * H + Math.sin(x / 18 + (s ? s.elapsed : 0) * 2) * 2.5; x ? ctx.lineTo(x, y) : ctx.moveTo(x, y); }
    ctx.stroke();
    ctx.fillStyle = '#ffffff10';
    for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.moveTo(W * (0.2 + i * 0.3), TOP * H); ctx.lineTo(W * (0.28 + i * 0.3), H); ctx.lineTo(W * (0.14 + i * 0.3), H); ctx.fill(); }
    // 바닥 바위
    const rk = art('rock');
    if (rk) ctx.drawImage(rk, 0, H - W * 0.09, W, W * 0.09);
    else {
      ctx.fillStyle = '#06182c'; ctx.beginPath(); ctx.moveTo(0, H);
      for (let i = 0; i <= 8; i++) ctx.lineTo(W * i / 8, H * (0.975 - ((i * 37) % 5) * 0.006)); ctx.lineTo(W, H); ctx.fill();
    }
    // 거품
    for (const b of bubbles) { ctx.fillStyle = '#ffffff30'; ctx.beginPath(); ctx.arc(b.x * W, b.y * H, b.r, 0, 7); ctx.fill(); }
    // 깊이 눈금
    ctx.fillStyle = 'rgba(230,251,255,0.75)'; ctx.font = '600 12px system-ui'; ctx.textAlign = 'left';
    [['얕은 곳', 0.2], ['중간', 0.52], ['깊은 곳', 0.84]].forEach(([t, y]) => ctx.fillText(t, 6, py(y)));
    if (s) {
      s.fish.forEach((f) => drawFish(f, L.KINDS[f.kind]));
      s.jelly.forEach((j, i) => drawJelly(j, i));
      // 낚싯줄·바늘 (배는 수면 위)
      const hx = px(L.HOOK_X), hy = py(s.depth);
      const bh = Math.min(TOP * H * 0.95, W * 0.3 * 44 / 120), boat = art('boat');
      if (boat) ctx.drawImage(boat, hx - bh * 120 / 44 / 2, TOP * H - bh + 2, bh * 120 / 44, bh);
      else {
        ctx.fillStyle = '#7a4a2a'; ctx.beginPath(); ctx.moveTo(hx - 34, TOP * H - 4); ctx.lineTo(hx + 34, TOP * H - 4); ctx.lineTo(hx + 24, TOP * H - 16); ctx.lineTo(hx - 24, TOP * H - 16); ctx.fill();
      }
      ctx.strokeStyle = '#f4f0e0'; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.moveTo(hx, TOP * H - 2); ctx.lineTo(hx, hy); ctx.stroke();
      // 줄에 달린 물고기
      s.haul.forEach((k, i) => {
        const f = { x: L.HOOK_X + (i % 2 ? 0.045 : -0.045), y: s.depth - 0.02 - i * 0.012, vx: i % 2 ? -1 : 1, kind: k };
        drawFish(f, L.KINDS[k]);
      });
      ctx.strokeStyle = '#ffd166'; ctx.lineWidth = 3; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.arc(hx, hy + 6, 6, Math.PI * 0.9, Math.PI * 2.1, false); ctx.stroke();
      if (s.phase !== 'idle' || s.cool > 0) { // 깊이 표시
        ctx.fillStyle = '#fff'; ctx.textAlign = 'left'; ctx.font = '700 12px system-ui';
        ctx.fillText(Math.round(s.depth * 100) + 'm', Math.min(W - 40, hx + 14), Math.max(TOP * H + 12, hy));
      }
    }
    for (const f of floaters) { ctx.globalAlpha = Math.max(0, f.life); ctx.fillStyle = f.c; ctx.font = '900 ' + f.size + 'px system-ui'; ctx.textAlign = 'center'; ctx.fillText(f.text, f.x, f.y); }
    ctx.globalAlpha = 1;
    if (flashCut > 0) { ctx.fillStyle = `rgba(255,60,120,${flashCut * 0.45})`; ctx.fillRect(0, 0, W, H); }
    ctx.restore();
  }
  function floatText(text, x, y, c, size) { floaters.push({ text, x, y, c, size: size || 20, life: 1 }); }

  // ── 진행 ──
  function handle(ev) {
    const hx = px(L.HOOK_X);
    if (ev.t === 'cast') { J.sfx('whoosh'); }
    if (ev.t === 'catch') {
      J.sfx(ev.kind === 2 ? 'up' : 'coin'); J.buzz(15);
      floatText('+' + L.KINDS[ev.kind].name, hx + 36, py(ev.y), KCOL[ev.kind], 16);
      if (ev.kind === 2) { const [bx, by] = screenPt(hx, py(ev.y)); J.burst(bx, by, '#7ef0ff', 14); }
    }
    if (ev.t === 'bank') {
      if (ev.n) {
        J.sfx('win'); floatText('+' + ev.value + ' G', hx, TOP * H + 40, '#ffd166', 30); J.bump($('score'));
        if (ev.value >= 100) { const [bx, by] = screenPt(hx, TOP * H + 40); J.burst(bx, by, '#ffe066', 28); }
      }
    }
    if (ev.t === 'cut') {
      J.sfx('hit'); J.buzz(80); J.shake(); shakeT = 1; flashCut = 1;
      floatText(ev.lost ? '줄 끊김! -' + ev.lost + ' G' : '줄 끊김!', hx, Math.max(60, py(ev.y) - 20), '#ff8fd8', 22);
    }
    if (ev.t === 'over') end();
  }

  function frame(now) {
    if (!running) return;
    let dt = Math.min(0.05, (now - last) / 1000); last = now;
    // 고정 간격으로 쪼개서 규칙 진행 (해파리 충돌을 놓치지 않게)
    while (dt > 0 && !s.over) { const d = Math.min(dt, 1 / 60); L.step(s, d, holding); dt -= d; }
    L.drain(s).forEach(handle);
    shakeT = Math.max(0, shakeT - 0.05); flashCut = Math.max(0, flashCut - 0.05);
    floaters.forEach((f) => { f.y -= 0.7; f.life -= 0.016; }); floaters = floaters.filter((f) => f.life > 0);
    bubbles.forEach((b) => { b.y -= b.v; if (b.y < TOP) { b.y = 1; b.x = Math.random(); } });
    hud(); draw();
    if (running) requestAnimationFrame(frame);
  }

  function hud() {
    $('score').textContent = s.score + ' G';
    $('tm').textContent = Math.ceil(s.time) + '초';
    $('o2').style.width = (100 * s.time / P.oxygen) + '%';
    $('o2bar').classList.toggle('low', s.time < 10);
    const cap = P.lineCap, n = s.haul.length;
    $('status').textContent = s.cool > 0 ? '😵 줄이 끊겼어요… 다시 준비 중'
      : s.phase === 'down' ? '⬇ 내려가는 중 — 떼면 올라와요'
      : s.phase === 'up' ? `⬆ 올라오는 중 · 줄에 ${n}/${cap}마리`
      : '꾹 눌러 내리고, 떼면 올라와요';
    $('hold').textContent = s.phase === 'down' ? '떼면 올라와요!' : s.phase === 'up' ? '올라오는 중…' : '꾹 눌러 내리기';
  }

  function setHold(v) { holding = v; $('hold').classList.toggle('on', v); }
  const sea = $('sea'), hb = $('hold');
  [sea, hb].forEach((el) => {
    el.addEventListener('pointerdown', (e) => { e.preventDefault(); if (running) setHold(true); });
  });
  addEventListener('pointerup', () => setHold(false));
  addEventListener('pointercancel', () => setHold(false));
  addEventListener('blur', () => setHold(false));
  addEventListener('keydown', (e) => { if (e.code === 'Space' && running) { e.preventDefault(); setHold(true); } });
  addEventListener('keyup', (e) => { if (e.code === 'Space') setHold(false); });

  async function begin() {
    if (!P) { const res = await fetch('balance.json', { cache: 'no-store' }); P = L.paramsFrom(await res.json()); }
    s = L.newRun(P, (Math.random() * 2 ** 31) | 0);
    floaters = []; setHold(false);
    $('startBox').hidden = true; $('endBox').hidden = true;
    running = true; last = performance.now(); fit();
    requestAnimationFrame(frame);
  }
  function end() {
    running = false; setHold(false);
    const best = J.load('best', 0), isBest = s.score > best;
    if (isBest) J.save('best', s.score);
    J.sfx(s.score ? 'win' : 'lose');
    $('endScore').textContent = s.score + ' G';
    $('endText').textContent = `${s.casts}번 던져 ${s.cuts}번 끊겼어요. ` + (isBest ? '🏅 새 최고 기록!' : `최고 기록 ${best} G`);
    $('endBox').hidden = false;
    draw();
  }

  for (let i = 0; i < 14; i++) bubbles.push({ x: Math.random(), y: Math.random(), r: 1 + Math.random() * 3, v: 0.001 + Math.random() * 0.002 });
  const b0 = J.load('best', 0);
  $('best').textContent = b0 ? `🏅 최고 기록 ${b0} G` : '60초 동안 최고 금액을 노려요';
  $('start').onclick = () => { J.sfx('tap'); begin(); }; $('again').onclick = () => { J.sfx('tap'); begin(); };
  fit();
  // 시작 전에도 빈 바다가 보이게
  fetch('balance.json').then((r) => r.json()).then((b) => { P = L.paramsFrom(b); s = L.newRun(P, 1); draw(); }).catch(() => {});
})();
