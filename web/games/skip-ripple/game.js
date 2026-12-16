// 물수제비 파문 — 화면·입력·연출. 규칙은 logic.js, 수치는 balance.json
(function () {
  'use strict';
  const L = window.SkipRippleLogic, J = window.Juice;
  const $ = (id) => document.getElementById(id);
  const WY = 190, SX = 110, SH = 440; // 수면 높이, 돌의 화면 x, 장면 높이(물을 아래로 더 늘려 휴대폰 빈 공간을 줄임)
  let s, P, running = false, lastTs = 0, daily = false, best = J.load('best', 0), noteT = 0, fx = [], camX = 0, bigT = -9, bigText = '', splashes = [];
  const todayStr = () => new Date().toISOString().slice(0, 10);
  const seedOf = (str) => { let h = 7; for (const c of str) h = (h * 31 + c.charCodeAt(0)) | 0; return h >>> 0; };
  const sx = (wx) => SX + (wx - camX);

  // 그림: art/*.svg 를 <img> 로 읽어 캔버스에 그린다. 장면은 캔버스 한 장(360×360 좌표) 위에 그린다.
  const cv = $('board'), cx = cv.getContext('2d');
  const IMG = {};
  for (const n of ['bank', 'lily', 'reed', 'carp', 'stone']) {
    const im = new Image();
    im.onload = () => { if (s && P) draw(); };
    im.src = 'art/' + n + '.svg';
    IMG[n] = im;
  }
  function pic(n, x, y, w, h) { const im = IMG[n]; if (im.complete && im.naturalWidth) cx.drawImage(im, x, y, w, h); }
  function note(msg) { $('msg').textContent = msg; noteT = 2.2; }
  // 같은 자리(가까운 x)에 최근 뜬 글자가 있으면 그 위로 한 줄씩 쌓아 겹치지 않게 한다
  function say(wx, text, color, dy) { const n = fx.filter((f) => s.t - f.t0 < 0.8 && Math.abs(f.wx - wx) < 70).length; fx.push({ wx, text, color, t0: s.t, dy: (dy || 0) + n * 24 }); }
  function big(text) { bigText = text; bigT = s.t; }
  function screenXY(x, y) { const r = $('board').getBoundingClientRect(); return [r.left + x / 360 * r.width, r.top + y / SH * r.height]; }
  // 글자: 검은 테두리 + 채움 (SVG 의 paint-order 와 같은 모양)
  function txt(x, y, size, fill, str) {
    cx.font = `900 ${size}px sans-serif`; cx.textAlign = 'center'; cx.textBaseline = 'alphabetic'; cx.lineJoin = 'round';
    cx.lineWidth = 4; cx.strokeStyle = '#0d2233'; cx.strokeText(str, x, y);
    cx.fillStyle = fill; cx.fillText(str, x, y);
  }
  function ellipse(x, y, rx, ry, fill, stroke, lw) {
    cx.beginPath(); cx.ellipse(x, y, Math.max(0.1, rx), Math.max(0.1, ry), 0, 0, Math.PI * 2);
    if (fill) { cx.fillStyle = fill; cx.fill(); }
    if (stroke) { cx.strokeStyle = stroke; cx.lineWidth = lw || 2; cx.stroke(); }
  }

  function draw() {
    const pos = L.stonePos(s);
    camX += (Math.max(pos.x, s.x) - camX) * 0.12;
    cx.setTransform(2, 0, 0, 2, 0, 0); cx.globalAlpha = 1; cx.clearRect(0, 0, 360, SH);
    // 하늘·물
    const sg = cx.createLinearGradient(0, 0, 0, WY - 22); sg.addColorStop(0, '#2b4e72'); sg.addColorStop(1, '#7fb4c9');
    cx.fillStyle = sg; cx.fillRect(0, 0, 360, WY - 22);
    const wg = cx.createLinearGradient(0, WY - 22, 0, SH); wg.addColorStop(0, '#3f8fb0'); wg.addColorStop(1, '#16405c');
    cx.fillStyle = wg; cx.fillRect(0, WY - 22, 360, SH - WY + 22);
    // 물결 결: 아래쪽 빈 물에 얇은 줄 (카메라보다 느리게 흘러서 움직임이 보이게)
    cx.strokeStyle = '#bfeaff'; cx.lineWidth = 1.2;
    for (let i = 0; i < 9; i++) {
      const y = WY + 40 + i * 24 + (i % 2) * 6, sp = 0.3 + (i % 3) * 0.1;
      const off = (((i * 137) - camX * sp) % 360 + 360) % 360;
      cx.globalAlpha = 0.10 + 0.03 * (i % 3);
      for (const x of [off, off - 360]) { cx.beginPath(); cx.moveTo(x - 30, y); cx.quadraticCurveTo(x - 15, y - 3, x, y); cx.quadraticCurveTo(x + 15, y + 3, x + 30, y); cx.stroke(); }
    }
    cx.globalAlpha = 1;
    // 멀리 있는 물가 (천천히 움직임)
    const bankOff = ((-camX * 0.25) % 360 + 360) % 360;
    for (let i = -1; i <= 1; i++) pic('bank', bankOff + i * 360, WY - 22 - 40, 360, 40);
    // 연잎·갈대 (화면 밖은 그리지 않음)
    for (const th of s.things) {
      const x = sx(th.x); if (x < -80 || x > 440) continue;
      if (th.kind === 'lily') { const lw = th.w * 2, lh = lw * 40 / 120; cx.globalAlpha = th.used ? 0.45 : 1; pic('lily', x - lw / 2, WY + 4 - lh / 2, lw, lh); cx.globalAlpha = 1; }
      else { const rw = th.w, rh = rw * 60 / 90; pic('reed', x - rw / 2, WY + 6 - rh, rw, rh); }
    }
    // 파문 (지금 누르면 닿는 안쪽이 반짝)
    const hot = s.chain >= 8 ? '#ff9a3c' : s.chain >= 4 ? '#ffd166' : null; // 연쇄가 쌓이면 파문이 금빛→주황
    for (const r of L.liveRipples(s, s.t)) {
      const age = s.t - r.t0, rad = L.rippleR(P, age), op = 0.85 * (1 - age / P.rippleLife);
      cx.globalAlpha = op * (hot ? 0.26 : 0.18); ellipse(sx(r.x), WY + 6, rad, rad * 0.22, hot || '#bfeaff');
      cx.globalAlpha = op; ellipse(sx(r.x), WY + 6, rad, rad * 0.22, null, hot || '#e6f8ff', hot ? 3.2 : 2.5);
    }
    cx.globalAlpha = 1;
    // 잉어 그림자 (1.6초 예고 뒤 파문을 지움)
    if (s.carp) {
      const w = L.carpWarnLeft(s);
      cx.globalAlpha = 0.35 + 0.25 * Math.sin(s.t * 10); pic('carp', sx(s.carp.x) - P.carpW, WY + 30 - 30, P.carpW * 2, 60); cx.globalAlpha = 1;
      txt(sx(s.carp.x), WY + 34, 14, '#ffb36b', '🐟 ' + Math.ceil(w));
    }
    // 구간 깃발: 금빛 띠 + 깃대
    if (s.flag) {
      const fxp = sx(s.flag.x), left = L.flagLeft(s), a = s.flag.done ? 0.25 : 1;
      cx.globalAlpha = a * 0.22; ellipse(fxp, WY + 6, P.flagW, P.flagW * 0.2, '#ffd166');
      cx.globalAlpha = a * (left < 4 ? 0.5 + 0.5 * Math.sin(s.t * 14) : 1); ellipse(fxp, WY + 6, P.flagW, P.flagW * 0.2, null, '#ffd166', 2);
      cx.fillStyle = '#7a4b1c'; cx.fillRect(fxp - 1, WY - 34, 2.5, 40);
      cx.fillStyle = s.flag.done ? '#8aa' : '#ff5d5d'; cx.beginPath(); cx.moveTo(fxp + 1, WY - 34); cx.lineTo(fxp + 20, WY - 28); cx.lineTo(fxp + 1, WY - 22); cx.fill();
      txt(fxp, WY - 40, 12, '#ffd166', s.flag.done ? '✓' : Math.ceil(left) + '초');
      cx.globalAlpha = 1;
    }
    // 누르는 동안: 파문마다 '사라질 때 크기' 점선 원
    if (s.holding && s.phase !== 'over') {
      cx.setLineDash([3, 5]); cx.lineWidth = 1.5; cx.strokeStyle = '#e6f8ff';
      for (const r of L.liveRipples(s, s.t)) { const age = s.t - r.t0; cx.globalAlpha = 0.25 + 0.5 * (1 - age / P.rippleLife); cx.beginPath(); cx.ellipse(sx(r.x), WY + 6, P.rippleMax, P.rippleMax * 0.22, 0, 0, Math.PI * 2); cx.stroke(); }
      cx.setLineDash([]); cx.globalAlpha = 1;
    }
    // 착지 미리보기 (누르는 동안)
    if (s.holding && s.phase !== 'over') {
      const pv = L.preview(s), px = sx(pv.x), ok = L.previewInside(s), nr = !ok && L.previewNear(s), col = ok ? '#4ade80' : nr ? '#ffd166' : '#ff6b6b';
      cx.setLineDash([6, 6]); cx.strokeStyle = col; cx.lineWidth = 3; cx.globalAlpha = 0.95;
      cx.beginPath(); cx.moveTo(sx(s.fly ? s.fly.to : s.x), WY - 2); cx.lineTo(px, WY - 2); cx.stroke(); cx.setLineDash([]); cx.globalAlpha = 1;
      ellipse(px, WY + 6, 9, 9, null, col, 3); ellipse(px, WY + 6, 3, 3, col);
      txt(px, WY - 10, 14, col, ok ? T('pvIn') : nr ? T('pvNear') : T('pvOut'));
    }
    // 돌 (그림자 + 얼굴 있는 돌)
    const arcH = pos.h * (40 + (s.fly ? (s.fly.to - s.fly.from) * 0.25 : 0));
    const stY = WY - 6 - arcH, stX = sx(pos.x);
    cx.globalAlpha = 0.4 - pos.h * 0.2; ellipse(stX, WY + 6, 12 - pos.h * 5, 3, '#0b1c2a'); cx.globalAlpha = 1;
    cx.save(); cx.translate(stX, stY); cx.rotate(((s.t * 260) % 360) * (pos.h > 0 ? 0.12 : 0) * Math.PI / 180);
    pic('stone', -15, -9, 30, 18); cx.restore();
    // 물방울 튀김
    splashes = splashes.filter((p) => s.t - p.t0 < 0.5);
    splashes.forEach((p) => { const k = (s.t - p.t0) / 0.5; cx.globalAlpha = 1 - k; for (let i = -2; i <= 2; i++) ellipse(sx(p.x) + i * 8 * (1 + k), WY - 4 - (1 - (2 * k - 1) ** 2) * (14 - Math.abs(i) * 3), 2.4 - k, 2.4 - k, '#e6f8ff'); });
    cx.globalAlpha = 1;
    // 말풍선 글자
    fx = fx.filter((f) => s.t - f.t0 < 1);
    fx.forEach((f) => { const k = (s.t - f.t0); cx.globalAlpha = 1 - k * k; txt(Math.min(330, Math.max(30, sx(f.wx))), WY - 52 - f.dy - 26 * k, 17, f.color, f.text); });
    cx.globalAlpha = 1;
    if (s.t - bigT < 1.4) { const k = (s.t - bigT) / 1.4; cx.globalAlpha = 1 - k * k; txt(180, 80, 30 + 8 * Math.sin(Math.min(1, k * 3) * Math.PI), '#ffd166', bigText); cx.globalAlpha = 1; }
    // 바람 표시
    const wd = L.windNow(s);
    if (wd) { const pc = Math.round(P.windK * 100); const w = 150; cx.globalAlpha = 0.55; cx.fillStyle = wd > 0 ? '#1d6b4a' : '#7a3a2a'; cx.fillRect(345 - w, 10, w, 24); cx.globalAlpha = 1; txt(345 - w / 2, 22, 13, '#fff', T('windChip', wd, pc)); }
    txt(70, 22, 13, s.power < 25 ? '#ff8a8a' : '#d8f4ff', T('hopsLeft', L.hopsLeft(s)));
    // 힘이 적으면 가장 가까운 연잎 쪽 노란 화살표
    const lh = L.lilyHint(s);
    if (lh) { const lx = sx(lh.x), bob = 3 * Math.sin(s.t * 8); cx.fillStyle = '#ffd166'; cx.strokeStyle = '#0d2233'; cx.lineWidth = 2; cx.beginPath();
      if (lx > 340) { cx.moveTo(350, WY - 24 + bob); cx.lineTo(332 + bob, WY - 34); cx.lineTo(332 + bob, WY - 14); } else { cx.moveTo(lx, WY - 20 + bob); cx.lineTo(lx - 9, WY - 38 + bob); cx.lineTo(lx + 9, WY - 38 + bob); }
      cx.closePath(); cx.stroke(); cx.fill(); }
    // 깃발이 화면 밖이면 가장자리 화살표 + 거리
    if (s.flag && !s.flag.done) {
      const fxs = sx(s.flag.x), dist = Math.max(0, Math.round(s.flag.x - s.x));
      if (fxs > 336 || fxs < 24) {
        const R = fxs > 336, ax = R ? 350 : 10, d = R ? -1 : 1, bob = 3 * Math.sin(s.t * 8) * -d, y = WY + 52;
        cx.fillStyle = '#ff5d5d'; cx.strokeStyle = '#0d2233'; cx.lineWidth = 2; cx.beginPath();
        cx.moveTo(ax - d * 0 + (R ? bob : bob), y); cx.lineTo(ax + d * 18 + bob, y - 10); cx.lineTo(ax + d * 18 + bob, y + 10); cx.closePath(); cx.stroke(); cx.fill();
        txt(R ? 318 : 42, y + 5, 13, '#ffd166', T('flagDist', dist));
      }
    }
    // 마지막 10초 큰 숫자
    const fl = L.finalLeft(s);
    if (fl) { cx.globalAlpha = 0.85; txt(180, 135, 56 + 10 * ((s.P.duration - s.t) % 1), fl <= 3 ? '#ff6b6b' : '#ffd166', String(fl)); cx.globalAlpha = 1; }
    // 충전 게이지
    if (s.holding) {
      const full = s.charge >= P.chargeMax, gx = stX - 32, gy = stY - 36;
      cx.fillStyle = '#000a'; cx.fillRect(gx - 2, gy - 2, 68, 16);
      cx.fillStyle = full ? (Math.sin(s.t * 40) > 0 ? '#ff8a3d' : '#fff3b0') : '#ffd166'; cx.fillRect(gx, gy, 64 * Math.min(1, s.charge / P.chargeMax), 12);
      cx.strokeStyle = full ? '#fff' : '#0d2233'; cx.lineWidth = 2; cx.strokeRect(gx - 2, gy - 2, 68, 16);
    }
    // 힘 낮음 테두리
    if (s.power < 25) { cx.globalAlpha = 0.35 + 0.35 * Math.sin(s.t * 12); cx.strokeStyle = '#ff4d4d'; cx.lineWidth = 6; cx.strokeRect(0, 0, 360, SH); cx.globalAlpha = 1; }
    $('score').textContent = T('score', s.score);
    $('chain').textContent = T('chain', s.chain, L.multOf(P, s.chain));
    const left = Math.max(0, Math.ceil(P.duration - s.t)); $('timeLab').textContent = T('timeLeft', left);
    const pw = $('pw'); pw.style.width = Math.max(0, Math.min(100, s.power / P.powerMax * 100)) + '%'; pw.style.background = s.power < 25 ? '#ff6b6b' : '#4ade80';
    $('hold').textContent = s.holding ? T('holding') : T('hold'); $('hold').classList.toggle('on', s.holding);
  }

  function down(e) { if (e && e.preventDefault) e.preventDefault(); if (!running) return; $('finger').hidden = true; if (!s.holding) { L.press(s); J.sfx('tap'); } }
  function up(e) { if (e && e.preventDefault) e.preventDefault(); if (!running) return; L.release(s); }

  let tickDone = false;
  function chargeTick() {
    if (!s.holding) { tickDone = false; return; }
    if (!tickDone && s.charge >= P.chargeMax) { tickDone = true; J.sfx('tap'); J.buzz && J.buzz(25); }
  }
  function handle(events) {
    chargeTick();
    for (const e of events) {
      if (e.type === 'hop') { J.sfx('whoosh'); J.buzz && J.buzz(10); }
      if (e.type === 'land') {
        splashes.push({ x: e.x, t0: s.t });
        const [px, py] = screenXY(sx(e.x), WY);
        if (e.kind === 'reed') { J.sfx('hit'); J.shake($('boardwrap')); J.buzz && J.buzz(60); if (!reedSeen) { reedSeen = true; say(e.x, T('reedFirst'), '#ff8a8a', 20); note(T('reedFirst')); } say(e.x, T('reedHit', P.reedHit), '#ff8a8a', 0); J.burst(px, py, '#8aa04a', 10); }
        else if (e.kind === 'lily') { J.sfx('coin'); J.bump($('score')); say(e.x, T('lily', e.gain), '#ffd166'); J.burst(px, py, '#ff8fb8', 12); }
        else if (e.inside) { J.sfx(e.chain >= 3 ? 'up' : 'tap'); say(e.x, `+${e.gain}`, '#fff'); }
        else { J.sfx('error'); say(e.x, e.gain ? `+${e.gain}` : '', '#aab'); }
        if (e.inside) { J.bump($('chain')); if (e.chain >= 3) say(e.x, T('chainUp', e.chain), '#9be7ff', 22); if (e.chain === 5 || e.chain === 10 || e.chain === 15) { big(T('chainUp', e.chain)); J.flash('#9be7ff33'); } }
        else if (e.near) note(T('near'));
        else if (e.had >= 2) note(T('broke', e.had));
        if (!e.inside && e.had >= 2) { say(e.x, T('chainBreak', e.had), '#ff6b6b', 20); if (e.kind !== 'reed') J.shake($('boardwrap')); }
        if (s.score > refBest && refBest > 0 && !recorded) { recorded = true; big(T('newBest')); J.sfx('win'); J.flash('#ffd16644'); }
      }
      if (e.type === 'flagNew') { note(T('flagNew', e.pts)); if (e.pts > 50) big(T('finalFlag', e.pts)); J.sfx('up'); }
      if (e.type === 'flag') { say(e.x, T('flagGot', e.pts), '#ffd166', 44); big(T('flagGot', e.pts)); J.sfx('coin'); J.bump($('score')); const [fx0, fy0] = screenXY(sx(e.x), WY); J.burst(fx0, fy0, '#ffd166', 14); }
      if (e.type === 'flagEnd' && e.missed) note(T('flagMiss'));
      if (e.type === 'carpWarn') { note(T('carpWarn')); J.sfx('error'); }
      if (e.type === 'carp') { note(T('carpDone', e.erased)); J.sfx('lose'); J.flash('#ffffff22'); }
      if (e.type === 'end') finish();
    }
    events.length = 0;
  }
  let lastLine = '', recorded = false, refBest = 0, windSeen = 0, reedSeen = false;
  function frame(ts) {
    if (!running) return;
    const dt = Math.min(0.05, (ts - lastTs) / 1000); lastTs = ts;
    L.step(s, dt);
    const w = L.windNow(s); if (w !== windSeen) { windSeen = w; if (w) note(T('windNote', w)); }
    handle(s.events);
    if (noteT > 0) { noteT -= dt; if (noteT <= 0) $('msg').innerHTML = '&nbsp;'; }
    draw();
    if (running) requestAnimationFrame(frame);
  }

  const dayStr = (d) => d.toISOString().slice(0, 10);
  function streakNow() {
    const st = J.load('streak', null); if (!st || !st.last) return 0;
    const y = new Date(); y.setUTCDate(y.getUTCDate() - 1);
    return st.last === todayStr() || st.last === dayStr(y) ? st.n : 0;
  }
  function bumpStreak() {
    const st = J.load('streak', null), t = todayStr(); if (st && st.last === t) return;
    J.save('streak', { last: t, n: streakNow() + 1 });
  }
  function finish() {
    running = false;
    const key = daily ? 'today:' + todayStr() : 'best', prev = daily ? J.load(key, 0) : best, isNew = s.score > prev;
    if (daily) bumpStreak();
    if (isNew && s.score > 0) { J.save(key, s.score); if (!daily) best = s.score; }
    J.sfx(s.why === 'time' ? 'win' : 'lose');
    $('dnTitle').textContent = s.why === 'time' ? T('win') : T('loseSink');
    $('dnScore').textContent = T('result', s.score, s.hops);
    $('dnChain').textContent = T('bestChain', s.bestChain);
    $('dnLily').textContent = T('lilyCount', s.lilies) + ' · ' + T('flagCount', s.flags);
    $('dnNew').textContent = isNew && s.score > 0 ? T('newBest') : '';
    lastLine = T('shareLine', s.score, s.bestChain, s.hops); $('dnCopy').textContent = T('copy');
    $('dnGap').textContent = !isNew && prev > 0 ? T('gap', prev - s.score) : '';
    setTimeout(() => { $('doneOv').hidden = false; }, 600);
  }

  function begin(isDaily) {
    demoOn = false; daily = !!isDaily;
    const seed = daily ? seedOf(todayStr()) : (Math.random() * 4294967296) >>> 0;
    s = L.newRun(P, seed); fx = []; splashes = []; camX = 0; recorded = false; windSeen = 0; reedSeen = false; bigT = -9; noteT = 0; $('msg').innerHTML = '&nbsp;';
    refBest = daily ? J.load('today:' + todayStr(), 0) : best;
    $('startOv').hidden = true; $('doneOv').hidden = true;
    if (!J.load('played', false)) { J.save('played', true); const f = $('finger'); f.hidden = false; f.style.left = '60px'; f.style.top = '150px'; setTimeout(() => { f.hidden = true; }, 7000); note(T('fingerHint')); say(0, T('firstSay'), '#ffd166'); }
    running = true; lastTs = performance.now(); requestAnimationFrame(frame);
  }
  // 시작 화면 배경: 돌이 혼자 뛰는 데모 (글 없이 보여 주기)
  let demoOn = false, demoGoal = 0;
  function demoFrame(ts) {
    if (!demoOn) return;
    const dt = Math.min(0.05, (ts - lastTs) / 1000); lastTs = ts;
    if (s.phase === 'over' || s.t > 40) { s = L.newRun(P, 7); camX = 0; demoGoal = 0; }
    if (!s.holding && s.phase === 'ready') { L.press(s); demoGoal = 0.35 + Math.random() * 0.5; }
    else if (s.holding && s.charge >= demoGoal && L.previewInside(s)) L.release(s);
    else if (s.holding && s.charge >= P.chargeMax) L.release(s);
    s.power = P.powerMax; L.step(s, dt);
    for (const e of s.events) if (e.type === 'land') splashes.push({ x: e.x, t0: s.t });
    s.events.length = 0; draw();
    requestAnimationFrame(demoFrame);
  }
  function startDemo() { s = L.newRun(P, 7); camX = 0; fx = []; splashes = []; demoOn = true; lastTs = performance.now(); requestAnimationFrame(demoFrame); }
  function home() {
    startDemo();
    $('doneOv').hidden = true; $('startOv').hidden = false;
    $('stBest').textContent = T('bestLine', best);
    $('stToday').textContent = T('todayBest', J.load('today:' + todayStr(), 0)) + (streakNow() > 0 ? ' · ' + T('streak', streakNow()) : '');
  }

  async function init() {
    $('stTitle').textContent = T('title'); $('stSub').textContent = T('sub'); $('stHint').textContent = T('startHint'); $('stMoreT').textContent = T('startMoreT'); $('stMore').textContent = T('startMore');
    $('startBtn').textContent = T('start'); $('dailyBtn').textContent = T('daily'); $('dnDaily').textContent = T('daily');
    $('dnAgain').textContent = T('again'); $('rulesTitle').textContent = T('rulesTitle'); $('rules').textContent = T('rules'); $('hold').textContent = T('hold');
    const res = await fetch('balance.json', { cache: 'no-store' }); P = L.paramsFrom(await res.json());
    home();
    $('startBtn').addEventListener('click', () => begin(false));
    $('dailyBtn').addEventListener('click', () => begin(true));
    $('dnAgain').addEventListener('click', () => begin(daily));
    $('dnCopy').addEventListener('click', async () => {
      let ok = false;
      try { await navigator.clipboard.writeText(lastLine); ok = true; } catch (e) {
        const ta = document.createElement('textarea'); ta.value = lastLine; document.body.appendChild(ta); ta.select();
        try { ok = document.execCommand('copy'); } catch (e2) {} ta.remove();
      }
      $('dnCopy').textContent = ok ? T('copied') : T('copyFail'); if (ok) J.sfx('coin');
    });
    $('dnDaily').addEventListener('click', () => begin(true));
    for (const el of [$('boardwrap'), $('hold')]) { el.addEventListener('pointerdown', down); }
    window.addEventListener('pointerup', up); window.addEventListener('pointercancel', up);
    window.addEventListener('keydown', (e) => { if (e.code === 'Space' && !e.repeat) down(e); });
    window.addEventListener('keyup', (e) => { if (e.code === 'Space') up(e); });
  }
  init();
})();
