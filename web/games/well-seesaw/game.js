// 우물 두레박 시소 — 화면·입력·연출. 규칙은 logic.js, 수치는 balance.json
(function () {
  'use strict';
  const L = window.WellSeesawLogic, J = window.Juice;
  const $ = (id) => document.getElementById(id);
  const BX = [90, 270], yOf = (h) => 270 - h * 230;
  let s, P, running = false, lastTs = 0, daily = false, best = J.load('best', 0), noteT = 0, fx = [], bumpT = [-9, -9], pours = [];
  const todayStr = () => new Date().toISOString().slice(0, 10);
  const seedOf = (str) => { let h = 7; for (const c of str) h = (h * 31 + c.charCodeAt(0)) | 0; return h >>> 0; };

  function note(msg) { $('msg').textContent = msg; noteT = 2.2; }
  function say(x, y, text, color) { fx.push({ x, y, text, color, until: s.t + 0.9, t0: s.t }); }
  function screenXY(x, y) { const r = $('board').getBoundingClientRect(); return [r.left + x / 360 * r.width, r.top + y / 320 * r.height]; }

  function bucket(lane) {
    const h = L.heightOf(s, lane), y = yOf(h), x = BX[lane], load = s.load[lane];
    const full = load / P.cap, wob = Math.sin(s.t * 9 + lane) * Math.min(3, Math.abs(s.v) * 4);
    const bk = s.t - bumpT[lane], bw = bk >= 0 && bk < 0.2 ? Math.sin(bk / 0.2 * Math.PI) * 4 : 0;
    const wy = y + 30 - 34 * full;
    const stones = Math.floor(load / P.stoneW); // 표시용: 무게의 3분의 1 정도를 돌로
    let g = `<line x1="${x - 24}" y1="${y - 8}" x2="180" y2="22" stroke="#c9b27a" stroke-width="3"/><line x1="${x + 24}" y1="${y - 8}" x2="180" y2="22" stroke="#c9b27a" stroke-width="3" opacity="0"/>`;
    const ok = h >= L.goldAt(s);
    if (ok) g += `<ellipse cx="${x}" cy="${y - 4}" rx="38" ry="10" fill="#ffd166" opacity=".35"/>`;
    g += `<rect x="${x - 50}" y="${y - 32}" width="100" height="19" rx="8" fill="#1b1530" opacity=".8"/>`; // 라벨 뒤 어두운 바탕: 금색 선과 겹쳐도 읽힘 (선은 비쳐 보이게)
    g += `<text x="${x}" y="${y - 18}" text-anchor="middle" font-size="14" font-weight="900" fill="${ok ? '#ffd166' : '#9fb0d0'}" stroke="#1b1530" stroke-width="3" paint-order="stroke" font-family="sans-serif">${T(ok ? 'goldOk' : 'goldLow')}</text>`;
    if (ok && s.combo >= 3) g += `<rect x="${x - 50}" y="${y - 52}" width="100" height="19" rx="8" fill="#1b1530" opacity=".8"/><text x="${x}" y="${y - 38}" text-anchor="middle" font-size="15" font-weight="900" fill="#fff" stroke="#b8741a" stroke-width="4" paint-order="stroke" font-family="sans-serif">${T('comboTag', s.combo)}</text>`;
    g += `<g transform="translate(${wob} ${-bw})">`;
    g += `<image href="art/bucket.svg" x="${x - 32}" y="${y - 12}" width="64" height="58"/>`;
    g += `<clipPath id="wc${lane}"><path d="M${x - 25} ${y - 4} L${x - 20} ${y + 33} Q${x} ${y + 39} ${x + 20} ${y + 33} L${x + 25} ${y - 4} Z"/></clipPath>`;
    g += `<rect x="${x - 30}" y="${wy}" width="60" height="${Math.max(0, y + 40 - wy)}" fill="${load > P.cap - 2 ? '#ff8a6b' : '#5aa9ff'}" opacity=".85" clip-path="url(#wc${lane})"/>`;
    for (let k = 0; k < stones && k < 2; k++) g += `<image href="art/stone.svg" x="${x - 19 + k * 20}" y="${y + 18}" width="18" height="16"/>`;
    const sn = s.stoneN[lane], wn = (load - sn * P.stoneW) / P.waterW;
    g += `<text x="${x}" y="${y + 21}" text-anchor="middle" font-size="12" font-weight="900" fill="#fff" stroke="#1b1530" stroke-width="3" paint-order="stroke" font-family="sans-serif">${T('loadTag', wn, sn)}</text></g>`;
    if (full >= 0.8) { const on = Math.floor(s.t * 5) % 2; g += `<rect x="${x - 34}" y="${y - 14}" width="68" height="62" rx="12" fill="none" stroke="${on ? '#ff3b3b' : '#ff9a6b'}" stroke-width="4" opacity="${on ? 1 : .6}"/>`; }
    return g;
  }

  function draw() {
    const gy = yOf(L.goldAt(s)), warn = L.rainWarnLeft(s), rain = L.rainActive(s);
    let g = `<image href="art/bg-well.svg" x="0" y="0" width="360" height="320" preserveAspectRatio="none"/>`;
    if (rain) g += `<rect width="360" height="320" fill="#2a2036" opacity=".6"/>`;
    g += `<rect x="40" y="${yOf(0.04)}" width="280" height="12" fill="#3b78c4" opacity=".7"/>`;
    g += `<rect x="40" y="${gy - 1}" width="280" height="3" fill="#ffd166"/><text x="180" y="${gy - 5}" text-anchor="middle" font-size="13" font-weight="900" fill="#ffd166" stroke="#1b1530" stroke-width="3" paint-order="stroke" font-family="sans-serif">${T('goldLine', Math.round(L.goldAt(s) * 100) + '%')}</text>`;
    // 도르래
    g += `<circle cx="180" cy="22" r="14" fill="#c9b27a" stroke="#1b1530" stroke-width="3"/><circle cx="180" cy="22" r="4" fill="#1b1530"/>`;
    g += `<line x1="${BX[0] - 24}" y1="${yOf(L.heightOf(s, 0)) - 8}" x2="166" y2="22" stroke="#c9b27a" stroke-width="3"/><line x1="${BX[1] + 24}" y1="${yOf(L.heightOf(s, 1)) - 8}" x2="194" y2="22" stroke="#c9b27a" stroke-width="3"/>`;
    // 떨어지는 물건
    for (const it of s.items) {
      const x = BX[it.lane] + (it.id % 3 - 1) * 5, y = yOf(P.topH * (1 - it.p));
      if (it.kind === 'coin') g += `<image href="art/coin.svg" x="${x - 10}" y="${y - 10}" width="20" height="20"/>`;
      else if (it.kind === 'stone') g += `<image href="art/stone.svg" x="${x - 15}" y="${y - 13}" width="30" height="27"/>`;
      else g += `<image href="art/drop.svg" x="${x - 9}" y="${y - 12}" width="18" height="21"/>`;
    }
    g += bucket(0) + bucket(1);
    // 비우기 물줄기
    pours = pours.filter((o) => o.until > s.t);
    pours.forEach((o) => { const k = 1 - (o.until - s.t) / 0.4, x = BX[o.lane], y = yOf(o.h); g += `<rect x="${x - 6 + (o.lane ? 24 : -24)}" y="${y}" width="10" height="${40 + 60 * k}" fill="#7cc4ff" opacity="${0.8 - 0.6 * k}"/>`; });
    fx = fx.filter((f) => f.until > s.t);
    fx.forEach((f) => { const k = (s.t - f.t0) / 0.9; g += `<text x="${f.x}" y="${f.y - 30 * k}" text-anchor="middle" font-size="18" font-weight="900" fill="${f.color}" stroke="#1b1530" stroke-width="4" paint-order="stroke" opacity="${1 - k * k}" font-family="sans-serif">${f.text}</text>`; });
    const pw = L.pairWarnLeft(s);
    if (pw > 0 && warn <= 0) g += `<text x="180" y="62" text-anchor="middle" font-size="20" font-weight="900" fill="${Math.floor(s.t * 4) % 2 ? '#ff6b6b' : '#ffd166'}" stroke="#1b1530" stroke-width="4" paint-order="stroke" font-family="sans-serif">${T('pairWarn', Math.ceil(pw))}</text>`;
    if (s.t - bigT < 1.6) { const k = (s.t - bigT) / 1.6; g += `<text x="180" y="150" text-anchor="middle" font-size="${34 + 8 * Math.sin(Math.min(1, k * 3) * Math.PI)}" font-weight="900" fill="#ffd166" stroke="#1b1530" stroke-width="5" paint-order="stroke" opacity="${1 - k * k}" font-family="sans-serif">${T('recordNow')}</text>`; }
    if (warn > 0) g += `<text x="180" y="62" text-anchor="middle" font-size="20" font-weight="900" fill="${Math.floor(s.t * 4) % 2 ? '#ff6b6b' : '#ffd166'}" stroke="#1b1530" stroke-width="4" paint-order="stroke" font-family="sans-serif">${T('rainWarn', Math.ceil(warn))}</text>`;
    if (s.bottomT > 0.2) g += `<rect x="0" y="0" width="360" height="320" fill="none" stroke="#ff4d4d" stroke-width="6" opacity="${0.4 + 0.4 * Math.sin(s.t * 14)}"/>`;
    $('score').textContent = T('score', s.score);
    const hl = Math.max(0, P.maxSpills - s.spills);
    $('hearts').innerHTML = (hl === 1 ? '<span class="lastdrop">💧</span>' : '💧'.repeat(hl)) + '▫️'.repeat(Math.min(s.spills, P.maxSpills));
    const left = Math.max(0, Math.ceil(P.duration - s.t));
    const tl = $('timeLab'); tl.textContent = T('timeLeft', left); tl.style.color = left <= 30 ? (Math.floor(s.t * 2) % 2 ? '#ff6b6b' : '#ffd166') : ''; tl.style.fontWeight = left <= 30 ? '900' : '';
    if (demo && s.t < 7) { const dk = s.t < 5.5 ? 1 : Math.max(0, (7 - s.t) / 1.5); g += `<g opacity="${dk}"><rect x="10" y="146" width="340" height="30" rx="15" fill="#1b1530" opacity=".88"/><text x="180" y="167" text-anchor="middle" font-size="13" font-weight="900" fill="#ffd166" font-family="sans-serif">${T('demoSay')}</text></g>`; }
    if (s.t < 4) g2 = `<g opacity="${Math.min(1, (4 - s.t) * 2)}"><rect x="12" y="76" width="336" height="30" rx="15" fill="#1b1530" opacity=".85"/><text x="180" y="97" text-anchor="middle" font-size="15" font-weight="900" fill="#ffd166" font-family="sans-serif">${T('practice')}</text></g>`; else g2 = '';
    $('board').innerHTML = g + g2;
    [0, 1].forEach((i) => { const b = $(i ? 'br' : 'bl'); b.disabled = s.cool[i] > 0; b.style.setProperty('--cp', (Math.max(0, s.cool[i]) / P.cooldown * 100).toFixed(0) + '%'); b.textContent = s.cool[i] > 0 ? T('cool', s.cool[i]) : T(i ? 'right' : 'left'); });
  }

  function press(lane) {
    if (!running) return;
    $('finger').hidden = true;
    const r = L.tap(s, lane);
    if (!r.ok) { if (r.why === 'cool') { J.sfx('error'); note(T('cooling')); } return; }
    J.sfx('whoosh'); J.buzz && J.buzz(15);
    pours.push({ lane, h: L.heightOf(s, lane), until: s.t + 0.4 }); bumpT[lane] = s.t;
  }

  function handle(events) {
    for (const e of events) {
      const x = BX[e.lane || 0], y = yOf(L.heightOf(s, e.lane || 0)) - 14;
      if (e.type === 'coin') {
        J.sfx(e.combo > 1 ? 'up' : 'coin'); J.bump($('score')); say(x, y, T('coin', e.pts), '#ffd166');
        const [px, py] = screenXY(x, y); J.burst(px, py, '#ffd166', 10);
        if (e.combo >= 3) { say(180, 120, T('combo', e.combo), '#fff'); J.flash('#ffd16633'); }
      }
      if (e.type === 'coinMiss') { J.sfx('error'); say(x, yOf(L.goldAt(s)) - 6, T('miss'), '#ff8a8a'); note(T('missLow')); }
      if (e.type === 'catch') J.sfx('tap');
      if (e.type === 'spill') { J.sfx('hit'); J.shake($('boardwrap')); J.buzz && J.buzz(60); say(x, y, T('spill'), '#ff6b6b'); note(T('spill')); }
      if (e.type === 'rain') { note(T('rainNote')); J.sfx('lose'); J.flash('#ffffff33'); }
      if (e.type === 'pair') { note(T('pairNote')); J.sfx('lose'); J.flash('#ffffff33'); }
      if (e.type === 'pairEnd') { note(T('pairEnd')); J.sfx('coin'); }
      if (e.type === 'rainEnd') { note(T('rainEnd')); J.sfx('coin'); }
      if (e.type === 'end') finish();
    }
  }
  let g2 = '', demo = false;
  let pairWarned = false, recorded = false, bigT = -9, refBest = 0, warned = false, goldWarned = false, lastWarned = false;
  function frame(ts) {
    if (!running) return;
    const dt = Math.min(0.05, (ts - lastTs) / 1000); lastTs = ts;
    const before = L.rainWarnLeft(s);
    L.step(s, dt);
    if (!warned && L.rainWarnLeft(s) > 0 && before === 0) { warned = true; note(T('rainWarnNote')); J.sfx('error'); }
    if (!goldWarned && s.t >= (P.goldRiseAt || 60) && P.goldRise > 0) { goldWarned = true; note(T('goldRising')); J.sfx('up'); }
    if (!lastWarned && s.t >= P.duration - 30) { lastWarned = true; note(T('lastWarn')); J.sfx('error'); J.flash('#ff6b6b33'); }
    if (!pairWarned && L.pairWarnLeft(s) > 0) { pairWarned = true; note(T('pairWarnNote')); J.sfx('error'); }
    if (!recorded && refBest > 0 && s.score > refBest) { recorded = true; bigT = s.t; J.sfx('win'); J.flash('#ffd16644'); J.buzz && J.buzz(40); }
    if (s.bottomT > 0.2 && noteT <= 0) note(T('bottomWarn'));
    handle(s.events);
    if (noteT > 0) { noteT -= dt; if (noteT <= 0) $('msg').innerHTML = '&nbsp;'; }
    draw();
    if (running) requestAnimationFrame(frame);
  }

  function finish() {
    running = false;
    const key = daily ? 'today:' + todayStr() : 'best', prev = daily ? J.load(key, 0) : best, isNew = s.score > prev;
    if (isNew && s.score > 0) { J.save(key, s.score); if (!daily) best = s.score; }
    J.sfx(s.phase === 'won' ? 'win' : 'lose');
    $('dnTitle').textContent = s.phase === 'won' ? T('win') : T(s.why === 'bottom' ? 'loseBottom' : 'loseSpill');
    $('dnScore').textContent = T('result', s.score, s.coins);
    $('dnCombo').textContent = T('bestCombo', s.bestCombo);
    $('dnNew').textContent = isNew && s.score > 0 ? T('newBest') : '';
    $('dnGap').textContent = !isNew && prev > 0 ? T('gap', prev - s.score) : '';
    $('dnMiss').textContent = T('missedCoins', s.missedCoins);
    setTimeout(() => { $('doneOv').hidden = false; }, 500);
  }

  function begin(isDaily) {
    daily = !!isDaily;
    const seed = daily ? seedOf(todayStr()) : (Math.random() * 4294967296) >>> 0;
    s = L.newRun(P, seed); fx = []; pours = []; warned = false; pairWarned = false; recorded = false; bigT = -9; refBest = daily ? J.load('today:' + todayStr(), 0) : best; goldWarned = false; lastWarned = false; noteT = 0; $('msg').innerHTML = '&nbsp;';
    $('startOv').hidden = true; $('doneOv').hidden = true;
    demo = false;
    if (!J.load('played', false)) { demo = !daily; if (demo) L.demoStone(s); J.save('played', true); const f = $('finger'); f.hidden = false; f.style.left = '60px'; f.style.top = '150px'; setTimeout(() => { f.hidden = true; }, 6000); }
    running = true; lastTs = performance.now(); requestAnimationFrame(frame);
  }
  function home() {
    $('doneOv').hidden = true; $('startOv').hidden = false;
    $('stBest').textContent = T('bestLine', best);
    $('stToday').textContent = T('todayBest', J.load('today:' + todayStr(), 0));
  }

  async function init() {
    $('stTitle').textContent = T('title'); $('stSub').textContent = T('sub'); $('stHint').textContent = T('startHint'); $('stMoreT').textContent = T('startMoreT'); $('stMore').textContent = T('startMore');
    $('startBtn').textContent = T('start'); $('dailyBtn').textContent = T('daily'); $('dnDaily').textContent = T('daily');
    $('dnAgain').textContent = T('again'); $('rulesTitle').textContent = T('rulesTitle'); $('rules').textContent = T('rules');
    const res = await fetch('balance.json', { cache: 'no-store' }); P = L.paramsFrom(await res.json());
    s = L.newRun(P, 1); draw(); home();
    $('startBtn').addEventListener('click', () => begin(false));
    $('dailyBtn').addEventListener('click', () => begin(true));
    $('dnAgain').addEventListener('click', () => begin(daily));
    $('dnDaily').addEventListener('click', () => begin(true));
    $('bl').addEventListener('pointerdown', (e) => { e.preventDefault(); press(0); });
    $('br').addEventListener('pointerdown', (e) => { e.preventDefault(); press(1); });
    $('boardwrap').addEventListener('pointerdown', (e) => { const r = $('boardwrap').getBoundingClientRect(); press(e.clientX < r.left + r.width / 2 ? 0 : 1); });
    window.addEventListener('keydown', (e) => { if (e.key === 'ArrowLeft' || e.key === 'a') press(0); if (e.key === 'ArrowRight' || e.key === 'd') press(1); });
  }
  init();
})();
