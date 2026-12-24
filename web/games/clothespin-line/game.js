// 빨래줄 집게 — 화면·입력·연출. 규칙은 logic.js
(function () {
  'use strict';
  const L = window.ClothespinLogic, J = window.Juice;
  const $ = (id) => document.getElementById(id);
  const cv = $('yard'); let cx = cv.getContext('2d');
  const W = 360, H = 440;
  cx.setTransform(cv.width / W, 0, 0, cv.height / H, 0, 0); // 캔버스는 720×880 (선명하게), 그리기 좌표는 360×440 기준
  const todayStr = () => new Date().toISOString().slice(0, 10);
  const seedOf = (str) => { let h = 7; for (const c of str) h = (h * 31 + c.charCodeAt(0)) | 0; return h >>> 0; };
  let P = null, s = null, daily = false, running = false, last = 0, first = J.load('seen', 0) === 0;
  let finN = -1, gap = 0, bestRef = 0, beaten = false, tagT = 0, bigT = 0, flyers = [], rainDrops = [], shakeT = 0;
  const COLORS = { sock: '#ff8fab', towel: '#ffd166', shirt: '#7bd389', blanket: '#b197fc' };
  const SIZE = { sock: [34, 46], towel: [48, 62], shirt: [56, 66], blanket: [74, 76] };
  // 그림 (art/*.svg): 아직 안 불러왔으면 빈 칸으로 두고 도형으로 대신 그린다
  const IMG = {};
  for (const k of ['sock', 'towel', 'shirt', 'blanket', 'cloud', 'cloud-rain']) { const im = new Image(); im.src = 'art/' + k + '.svg'; IMG[k] = im; }
  const ready = (im) => im && im.complete && im.naturalWidth > 0;
  // 칸 위치: 두 줄 × 세 칸
  const slotPos = (i) => ({ x: 62 + (i % 3) * 118, y: i < 3 ? 108 : 262 });

  function fillTexts() {
    $('sTitle').textContent = T('title'); $('sSub').textContent = T('sub');
    $('demoMore').textContent = T('demoMore');
    $('sRules').innerHTML = [T('rule1'), T('rule2'), T('rule3')].map((t) => `<div>${t}</div>`).join('');
    $('goBtn').textContent = T('start'); $('dailyBtn').textContent = T('daily');
    $('copyBtn').textContent = T('copyBtn'); $('againBtn').textContent = T('again');
    $('rulesT').textContent = T('rulesT'); $('rulesB').textContent = T('rulesB'); $('kinds').textContent = T('kinds');
    $('sBest').textContent = [T('bestLine', J.load('best', 0)), T('dailyBest', J.load('dbest:' + todayStr(), 0))].filter(Boolean).join(' · ');
    muteLabel();
  }
  let muted = localStorage.getItem('kit:muted') === '1';
  function muteLabel() { $('mute').textContent = muted ? T('muteOff') : T('mute'); }
  $('mute').onclick = () => { muted = J.mute(); muteLabel(); };

  function tag(txt, ms) { $('tag').textContent = txt; tagT = ms || 2200; }
  function big(txt) { $('big').textContent = txt; $('big').classList.add('on'); bigT = 1100; }

  function hud() {
    $('score').textContent = T('score', s.score); $('lives').textContent = T('lives', s.lives);
    $('time').textContent = T('time', Math.max(0, Math.ceil(P.duration - s.t))); $('pins').textContent = T('pins', s.pins, s.pinMax) + (s.bonus > 0 ? ' ' + T('bonusHud', s.bonus) : '') + (s.finale && !s.over ? ' ' + T('finaleSum', s.pins * 10) : '');
    $('best').textContent = T('hudBest', Math.max(bestRef, s.score));
    if (!beaten && bestRef > 0 && s.score > bestRef) { beaten = true; big(T('newBestBig')); J.sfx('up'); }
  }

  // ---------- 그림 ----------
  // 칸 아래 글자: 옆 칸과 안 겹치게 폭을 줄이고(최소 12px), 화면 밖으로 안 나가게 가운데를 밀어 넣는다
  function label(txt, x, y, weight, size, fill, maxW = 112) {
    cx.textAlign = 'center'; cx.lineWidth = 4; cx.strokeStyle = 'rgba(0,0,0,.7)';
    let px = size; cx.font = `${weight} ${px}px system-ui`;
    const w0 = cx.measureText(txt).width;
    if (w0 > maxW) { px = Math.max(12, Math.floor(size * maxW / w0)); cx.font = `${weight} ${px}px system-ui`; }
    const w = cx.measureText(txt).width, lx = Math.min(Math.max(x, w / 2 + 4), W - w / 2 - 4);
    cx.strokeText(txt, lx, y); cx.fillStyle = fill; cx.fillText(txt, lx, y);
  }
  // quiet: 시작 화면 데모용 (글자·비 빗금 없이 빨래 모양과 젖음 막대만)
  function cloth(c, x, y, tilt, lean, t, quiet) {
    const [w, h] = SIZE[c.type], col = COLORS[c.type];
    cx.save(); cx.translate(x, y);
    const flap = Math.sin(t * 6 + x) * (c.pinned ? 0.02 : 0.04 + tilt * 0.08);
    cx.rotate(lean * tilt * 0.75 + flap);
    const dry = c.dry, danger = !c.pinned && tilt >= 0.5;
    cx.fillStyle = col; cx.strokeStyle = danger ? '#ff3b3b' : (c.pinned && dry >= 1 ? '#ffd84a' : 'rgba(0,0,0,.25)');
    cx.lineWidth = danger || (c.pinned && dry >= 1) ? 4 : 2;
    cx.beginPath();
    if (c.type === 'sock') { cx.moveTo(-w / 2, 0); cx.lineTo(w / 2, 0); cx.lineTo(w / 2, h * 0.6); cx.quadraticCurveTo(w / 2, h, w * 0.1 - 6, h); cx.lineTo(w * 0.1 - 22, h); cx.lineTo(-w / 2, h * 0.7); cx.closePath(); }
    else if (c.type === 'shirt') { cx.moveTo(-w / 2, 0); cx.lineTo(-w * 0.3, 0); cx.lineTo(0, 8); cx.lineTo(w * 0.3, 0); cx.lineTo(w / 2, 0); cx.lineTo(w / 2, 20); cx.lineTo(w * 0.34, 20); cx.lineTo(w * 0.34, h); cx.lineTo(-w * 0.34, h); cx.lineTo(-w * 0.34, 20); cx.lineTo(-w / 2, 20); cx.closePath(); }
    else { const r = c.type === 'blanket' ? 4 : 6; cx.roundRect ? cx.roundRect(-w / 2, 0, w, h, r) : cx.rect(-w / 2, 0, w, h); }
    // 몸체: SVG 그림이 있으면 그것을, 없으면 도형 채우기. 외곽선(stroke)은 아래에서 같은 경로로 그린다.
    if (ready(IMG[c.type])) cx.drawImage(IMG[c.type], -w / 2, 0, w, h); else cx.fill();
    cx.stroke();
    // 젖음(어두운 물기): 안 말랐을수록 짙게
    cx.fillStyle = `rgba(40,90,160,${0.32 * (1 - Math.min(1, c.pinned ? dry : 0))})`; cx.fill();
    if (c.pinned && dry >= 1) { cx.fillStyle = 'rgba(255,230,120,.35)'; cx.fill(); }
    // 집게
    cx.fillStyle = c.pinned ? '#c98a4b' : '#b9a58a'; cx.strokeStyle = '#6b4a24'; cx.lineWidth = 1.5;
    cx.beginPath(); cx.rect(-5, -12, 10, 26); cx.fill(); cx.stroke();
    if (c.pinned) { cx.fillStyle = '#6b4a24'; cx.fillRect(-5, 3, 10, 3); }
    cx.restore();
    if (!quiet && !c.pinned && s && tilt >= 0.25) { // 날아가기까지 남은 초
      const fl = L.flyLeft(s, c);
      if (fl !== null) label(T('flyIn', Math.max(1, Math.ceil(fl))), x, y + h + 24, '900', 15, fl < 3 ? '#ff8a8a' : '#fff');
    }
    if (!quiet && c.pinned && s && !s.rain.active && s.rain.eta <= P.rainWarn && L.willWet(s, c)) { // 비 예고: 젖을 빨래 빗금
      cx.save(); cx.translate(x, y); cx.rotate(lean * tilt * 0.75);
      cx.beginPath(); cx.rect(-w / 2, 0, w, h); cx.clip();
      cx.strokeStyle = 'rgba(30,70,150,.75)'; cx.lineWidth = 3;
      for (let k = -h; k < w + h; k += 9) { cx.beginPath(); cx.moveTo(-w / 2 + k, 0); cx.lineTo(-w / 2 + k - h, h); cx.stroke(); }
      cx.restore();
    }
    if (c.pinned) { // 보송 막대
      cx.fillStyle = 'rgba(0,0,0,.35)'; cx.fillRect(x - 24, y + h + 8, 48, 7);
      cx.fillStyle = dry >= 1 ? '#ffd84a' : (dry >= 0.5 ? '#9be28f' : '#6ab7ff'); cx.fillRect(x - 24, y + h + 8, 48 * dry, 7);
      // 걷기 미리 보기 (짧은 줄 여러 개: 칸 간격이 좁아 한 줄로 쓰면 옆 칸과 겹침)
      const pts = L.TYPES[c.type].pts;
      const lines = dry >= 1 ? [{ t: T('prevFull', pts), gold: true }]
        : dry >= 0.5 ? [{ t: T('prevNow', Math.round(pts / 2)) }, { t: T('prevLater', pts) }]
        : [{ t: T('prevLater', pts) }];
      if (dry < 1 && s) { // 마르기까지 남은 초
        const sec = Math.max(1, Math.ceil(L.dryLeft(s, c)));
        lines.push({ t: T('dryIn', sec), dim: true });
      }
      if (s && s.rain.active && dry < 1) lines.push({ t: T('rainHold'), dim: true });
      else if (s && !s.rain.active && s.rain.eta <= P.rainWarn && dry > 0 && dry < 1) lines.unshift({ t: T('wetSoon'), wet: true });
      if (!quiet) lines.forEach((ln, i) => label(ln.t, x, y + h + 28 + i * 18, ln.dim ? '800' : '900', ln.dim ? 15 : 16, ln.wet ? '#9fd0ff' : ln.gold ? '#ffd84a' : (ln.dim ? '#d8f0ff' : '#fff')));
    }
  }

  function draw(t) {
    const rainy = s && s.rain.active, warn = s && !s.rain.active && s.rain.eta <= P.rainWarn;
    const g = cx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, rainy ? '#6c7a8c' : (warn ? '#9bb4cc' : '#7cc4f2')); g.addColorStop(1, rainy ? '#9aa6b4' : '#d6f0ff');
    cx.fillStyle = g; cx.fillRect(0, 0, W, H);
    // 풀밭
    cx.fillStyle = '#7bbf6a'; cx.fillRect(0, H - 52, W, 52); cx.fillStyle = '#5fa653'; cx.fillRect(0, H - 52, W, 6);
    // 구름 + 예보
    const eta = s ? (s.rain.active ? 0 : s.rain.eta) : 99;
    const cloudX = rainy ? 180 : (eta > P.rainWarn ? W + 80 : 180 + (eta / P.rainWarn) * (W - 120));
    if (s && (rainy || eta <= P.rainWarn + 3)) {
      const ck = rainy ? 'cloud-rain' : 'cloud';
      if (ready(IMG[ck])) cx.drawImage(IMG[ck], cloudX - 60, 0, 120, 72);
      else {
        cx.fillStyle = rainy ? '#4d5967' : '#8793a3';
        for (const [dx, dy, r] of [[-34, 6, 20], [0, -4, 28], [34, 6, 20], [10, 14, 20]]) { cx.beginPath(); cx.arc(cloudX + dx, 34 + dy, r, 0, 7); cx.fill(); }
      }
    }
    if (s && !rainy && eta <= P.rainWarn && eta > 0) label(T('rainCount', Math.max(1, Math.ceil(eta))), Math.min(cloudX, W - 60), 94, '900', 18, '#fff', 120);
    // 바람 화살표
    if (s) {
      const v = s.wind.v, a = Math.abs(v);
      // 바람 표시: 어두운 알약 바탕 위에 굵은 화살표 (세기에 따라 길어짐). 글자·화살표가 배경에 묻히지 않게
      cx.save(); cx.translate(68, 34);
      cx.fillStyle = 'rgba(10,40,70,.42)'; cx.beginPath(); if (cx.roundRect) cx.roundRect(-50, -24, 100, 52, 14); else cx.rect(-50, -24, 100, 52); cx.fill();
      cx.fillStyle = `rgba(255,255,255,${0.8 + 0.2 * a})`; cx.font = '900 16px system-ui'; cx.textAlign = 'center';
      cx.fillText(T('wind'), 0, -6); const L2 = 26 + a * 40, d = Math.sign(v) || 1;
      cx.strokeStyle = cx.fillStyle; cx.lineWidth = 6; cx.lineCap = 'round'; cx.lineJoin = 'round'; cx.beginPath(); cx.moveTo(-d * L2 / 2, 14); cx.lineTo(d * L2 / 2, 14); cx.moveTo(d * L2 / 2 - d * 10, 7); cx.lineTo(d * L2 / 2, 14); cx.lineTo(d * L2 / 2 - d * 10, 21); cx.stroke(); cx.restore();
    }
    // 바람 예고: 다음 바람 방향을 흐린 화살표로 (바뀌기 1.5초 전부터)
    if (s && s.wind.pending && !s.over) {
      const pv = s.wind.pending, pd = Math.sign(pv), pa = Math.min(1, Math.abs(pv)), pl = 20 + pa * 30;
      cx.save(); cx.translate(68, 78); cx.globalAlpha = 0.45 + 0.2 * Math.sin(t * 8);
      cx.fillStyle = 'rgba(10,40,70,.42)'; cx.beginPath(); cx.rect(-50, -14, 100, 28); cx.fill();
      cx.fillStyle = '#fff'; cx.font = '900 12px system-ui'; cx.textAlign = 'center'; cx.fillText(T('windNext'), -22 * pd, 4);
      cx.strokeStyle = '#fff'; cx.lineWidth = 4; cx.lineCap = 'round'; cx.lineJoin = 'round'; cx.beginPath();
      const ax = 24 * pd; cx.moveTo(ax - pd * pl / 2, 0); cx.lineTo(ax + pd * pl / 2, 0); cx.moveTo(ax + pd * pl / 2 - pd * 7, -6); cx.lineTo(ax + pd * pl / 2, 0); cx.lineTo(ax + pd * pl / 2 - pd * 7, 6); cx.stroke(); cx.restore();
    }
    // 바람 줄무늬: 바람이 센 만큼 진하게, 부는 방향으로 흘러간다 (돌풍 구간엔 방향이 뒤집혀 줄무늬도 뒤집힘)
    if (s && Math.abs(s.wind.v) > 0.1) {
      const v = s.wind.v, d = Math.sign(v), a = Math.min(1, Math.abs(v));
      cx.save(); cx.strokeStyle = `rgba(255,255,255,${0.12 + 0.3 * a})`; cx.lineWidth = 2; cx.lineCap = 'round';
      for (let i = 0; i < 9; i++) {
        const y = 30 + ((i * 53) % 230), x = ((i * 97 + d * t * 140 * a) % (W + 60) + W + 60) % (W + 60) - 30;
        cx.beginPath(); cx.moveTo(x, y); cx.lineTo(x + d * (18 + 26 * a), y + 3); cx.stroke();
      }
      cx.restore();
    }
    // 빨랫줄
    for (const y of [102, 256]) { cx.strokeStyle = '#4a4a55'; cx.lineWidth = 3; cx.beginPath(); cx.moveTo(0, y); cx.quadraticCurveTo(W / 2, y + 8, W, y); cx.stroke(); }
    cx.fillStyle = '#6b4a24'; cx.fillRect(0, 96, 6, H - 140); cx.fillRect(W - 6, 96, 6, H - 140);
    if (s) {
      s.slots.forEach((sl, i) => {
        const p = slotPos(i);
        if (sl.cloth) cloth(sl.cloth, p.x, p.y, sl.cloth.tilt, sl.cloth.lean, t);
      });
    }
    if (s) { // 금빛 연속 창: 다음 금빛 후보에 🔥 테두리 깜빡
      const k = L.nextGold(s);
      if (k >= 0) { const p = slotPos(k); cx.save(); cx.strokeStyle = `rgba(255,120,30,${0.45 + 0.55 * Math.abs(Math.sin(t * 9))})`; cx.lineWidth = 4; cx.setLineDash([6, 4]); cx.strokeRect(p.x - 34, p.y - 14, 68, 84); cx.restore(); label(T('nextGoldT'), p.x, p.y - 20, '900', 15, '#ffb15a'); }
      if (s.gust) label(T('gustHud'), W / 2, 30, '900', 16, '#fff');
    }
    // 날아가는 빨래
    for (const f of flyers) { cx.globalAlpha = Math.max(0, f.life); cx.save(); cx.translate(f.x, f.y); cx.rotate(f.rot); cloth(f.c, 0, 0, 0, 1, t); cx.restore(); cx.globalAlpha = 1; }
    // 비
    if (rainy) { cx.strokeStyle = 'rgba(200,225,255,.8)'; cx.lineWidth = 2; for (const d of rainDrops) { cx.beginPath(); cx.moveTo(d.x, d.y); cx.lineTo(d.x - 3, d.y + 12); cx.stroke(); } }
    // 첫 판 손가락
    if (s && first && s.t < 12) {
      const k = s.slots.findIndex((x) => x.cloth && !x.cloth.pinned && x.cloth.tilt > 0.3);
      if (k >= 0) { const p = slotPos(k); cx.font = '30px system-ui'; cx.textAlign = 'center'; cx.fillText('👆', p.x, p.y + 80 + Math.sin(t * 8) * 5); }
    }
  }

  function loop(now) {
    if (!running) return;
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    step(dt); draw(now / 1000);
    requestAnimationFrame(loop);
  }
  function step(dt) {
    L.step(s, dt);
    if (s.rain.active) { while (rainDrops.length < 60) rainDrops.push({ x: Math.random() * W, y: Math.random() * H, v: 400 + Math.random() * 200 }); for (const d of rainDrops) { d.y += d.v * dt; d.x -= 30 * dt; if (d.y > H) { d.y = -10; d.x = Math.random() * W; } } }
    for (const f of flyers) { f.x += f.vx * dt; f.y += f.vy * dt; f.rot += f.vr * dt; f.life -= dt * 0.8; } flyers = flyers.filter((f) => f.life > 0);
    for (const e of L.drain(s)) onEvent(e);
    if (tagT > 0 && (tagT -= dt * 1000) <= 0) $('tag').textContent = '';
    if (bigT > 0 && (bigT -= dt * 1000) <= 0) $('big').classList.remove('on');
    hud();
    if (s.finale && !s.over) { const n = Math.ceil(P.duration - s.t); if (n !== finN) { finN = n; $('big').textContent = String(n); $('big').classList.add('on'); bigT = 1100; } }
    if (s.over) finish();
  }
  const xyOf = (i) => { const r = cv.getBoundingClientRect(), p = slotPos(i); return [r.left + p.x / W * r.width, r.top + p.y / H * r.height]; };
  function onEvent(e) {
    if (e.type === 'pin') { J.sfx('tap'); J.buzz(15); }
    else if (e.type === 'dry') { J.sfx('coin'); const [x, y] = xyOf(e.i); J.pop(T('dry'), x, y, '#ffd84a'); }
    else if (e.type === 'collect') { J.sfx(e.full ? 'up' : 'coin'); const [x, y] = xyOf(e.i); J.pop((e.full ? T('full', e.pts) : T('half', e.pts)) + (e.boosted ? ' ' + T('boost') : ''), x, y, e.full ? '#ffd84a' : '#bfe6ff'); setTimeout(() => { J.pop(T('pinBack'), x, y - 34, '#9be28f'); J.bump($('pins')); J.sfx('tap'); }, 220); if (e.gained) { tag(T(e.pinUp ? 'chainPin' : 'chain'), 1800); J.sfx('win'); } if (e.pinUp) setTimeout(() => J.pop(T('pinExtra'), x, y - 60, '#ffd84a'), 450); J.burst(x, y, '#ffd84a', 12); if (first) { first = false; J.save('seen', 1); } }
    else if (e.type === 'fly') { J.sfx('lose'); J.buzz(60); J.shake(); const p = slotPos(e.i); const prev = s.slots[e.i]; flyers.push({ c: { type: e.kind, tilt: 0, pinned: false, dry: 0, lean: 1 }, x: p.x, y: p.y, vx: e.lean * 260, vy: -120, rot: 0, vr: e.lean * 6, life: 1 }); tag(T('fly'), 1400); big(T('fly')); }
    else if (e.type === 'finale') { J.sfx('up'); tag(T('finaleTag'), 3500); big(T('finaleBig')); }
    else if (e.type === 'gustStart') { J.sfx('whoosh'); tag(T('gustPhase'), 3000); big('🌪'); }
    else if (e.type === 'gust') { J.sfx('whoosh'); tag(T('gust'), 1200); }
    else if (e.type === 'rainWarn') { J.sfx('whoosh'); tag(T('rainWarn'), 3500); big('☁'); }
    else if (e.type === 'rain') { J.sfx('hit'); tag(T('rainNow'), 3000); }
    else if (e.type === 'wet') { const [x, y] = xyOf(e.i); J.pop('💧', x, y, '#6ab7ff'); }
    else if (e.type === 'nopin') { J.sfx('error'); tag(T('nopin'), 1800); }
    else if (e.type === 'wetTap') { J.sfx('error'); tag(T('wetTap'), 1200); }
  }

  function hit(ev) {
    if (!running) return;
    const r = cv.getBoundingClientRect(), x = (ev.clientX - r.left) / r.width * W, y = (ev.clientY - r.top) / r.height * H;
    let best = -1, bd = 1e9;
    for (let i = 0; i < L.SLOTS; i++) { const p = slotPos(i), dx = Math.abs(x - p.x), dy = y - (p.y + 30); if (dx < 52 && Math.abs(dy) < 62 && dx + Math.abs(dy) < bd) { bd = dx + Math.abs(dy); best = i; } }
    if (best >= 0) { L.tap(s, best); for (const e of L.drain(s)) onEvent(e); hud(); }
  }
  cv.addEventListener('pointerdown', (e) => { e.preventDefault(); hit(e); });

  function startGame(isDaily) {
    daily = isDaily; bestRef = J.load(isDaily ? 'dbest:' + todayStr() : 'best', 0); beaten = false; finN = -1;
    s = L.newRun(P, isDaily ? seedOf(todayStr()) : (Math.random() * 4294967296) >>> 0);
    flyers = []; rainDrops = []; $('tag').textContent = ''; $('big').classList.remove('on');
    $('startOv').hidden = true; $('endOv').hidden = true;
    if (first) tag(T('firstTip'), 6000);
    running = true; last = performance.now(); hud(); requestAnimationFrame(loop);
  }
  function finish() {
    running = false; draw(0);
    const key = daily ? 'dbest:' + todayStr() : 'best', prev = J.load(key, 0), isNew = s.score > prev;
    if (isNew) J.save(key, s.score);
    const win = s.reason === 'time'; J.sfx(win ? 'win' : 'lose');
    $('eTitle').textContent = win ? T('winT') : T('loseT'); $('eScore').textContent = T('endScore', s.score);
    gap = isNew || prev <= 0 ? 0 : prev - s.score + 1;
    $('eWhy').textContent = T('endWhy', s.collected, s.flown) + (s.finaleBonus > 0 ? ' · ' + T('finaleBonus', s.finaleBonus, s.pins) : '') + (gap > 0 ? ' · ' + T('toBest', gap) : '');
    $('eNew').textContent = isNew && s.score > 0 ? T('newBest') : '';
    $('copyBtn').textContent = T('copyBtn'); $('endOv').hidden = false; fillTexts();
  }
  // 모든 버튼: 누르면 소리 (디자인부 규칙: 주요 행동마다 소리 + 눈에 보이는 반응)
  document.querySelectorAll('.btn').forEach((b) => b.addEventListener('click', () => J.sfx('tap')));
  $('goBtn').onclick = () => startGame(false);
  $('dailyBtn').onclick = () => startGame(true);
  $('againBtn').onclick = () => startGame(daily);
  $('copyBtn').onclick = () => {
    const txt = T('copyText', s.score, s.collected, gap);
    try { navigator.clipboard.writeText(txt); } catch (e) { /* 복사 실패 무시 */ }
    $('copyBtn').textContent = T('copied'); setTimeout(() => { $('copyBtn').textContent = T('copyBtn'); }, 1500);
  };

  P = DEFAULT_P();
  fetch('balance.json').then((r) => r.json()).then((b) => { P = L.paramsFrom(b); init(); }).catch(() => { P = DEFAULT_P(); init(); });
  function DEFAULT_P() { return { windBase: 0.85, windGrowth: 0.9, tiltTime: 7.5, dryScale: 1, rainGap: 30, respawn: 1.5, duration: 120, pins: 3, lives: 3, rainFirst: 32, rainWarn: 6, rainLen: 4 }; }
  function init() { s = L.newRun(P, 3); fillTexts(); draw(0); demoLoop(0); }

  // 시작 화면 3초 그림 설명 (고정 장면 반복 재생, 봇 플레이 아님)
  const dcv = $('demo'), dx = dcv.getContext('2d');
  function demoLoop(now) {
    if ($('startOv').hidden) return;
    const t = (now / 1000) % 3.6, W2 = 360, H2 = 150;
    dx.setTransform(dcv.width / W2, 0, 0, dcv.height / H2, 0, 0);
    dx.fillStyle = '#9fd6f5'; dx.fillRect(0, 0, W2, H2);
    dx.strokeStyle = '#4a4a55'; dx.lineWidth = 3; dx.beginPath(); dx.moveTo(0, 38); dx.lineTo(W2, 38); dx.stroke();
    const phase = t < 1.2 ? 0 : (t < 2.4 ? 1 : 2), cxp = 180;
    const c = { type: 'towel', pinned: phase > 0, dry: phase === 0 ? 0 : (phase === 1 ? (t - 1.2) / 1.2 * 0.95 : 1), lean: 1 };
    const tilt = phase === 0 ? Math.min(0.7, t / 1.2 * 0.7) : 0;
    cx_swap(dx, () => cloth(c, cxp, 40, tilt, 1, now / 1000, true));
    dx.font = '900 16px system-ui'; dx.textAlign = 'center'; dx.fillStyle = '#12384f';
    dx.fillText(T(['demo1', 'demo2', 'demo3'][phase]), W2 / 2, 22 + 0);
    if (phase === 0) { dx.fillStyle = '#fff'; dx.fillText('💨', 60 + (t * 40) % 40, 80); }
    if (phase > 0 && t - (phase === 1 ? 1.2 : 2.4) < 0.5) { dx.font = '30px system-ui'; dx.fillText('👆', cxp + 40, 95); }
    if (phase === 2) { dx.font = '900 20px system-ui'; dx.fillStyle = '#b8860b'; dx.fillText('+20', cxp + 70, 70 - (t - 2.4) * 10); }
    requestAnimationFrame(demoLoop);
  }
  // cloth() 는 전역 cx 로 그리므로 잠시 바꿔 끼운다
  function cx_swap(ctx2, fn) { const keep = cx; cx = ctx2; try { fn(); } finally { cx = keep; } }
})();
