// 색종이 걷기 — 화면·입력·연출. 규칙은 logic.js, 수치는 balance.json
(function () {
  'use strict';
  const L = window.PaperPeelLogic, J = window.Juice;
  const $ = (id) => document.getElementById(id);
  const SVGNS = 'http://www.w3.org/2000/svg';
  const SHEET = ['#ee5a5a', '#4a9be8', '#f2c230', '#43b97a', '#a974e6'];
  const INK = { r: '#e4572e', y: '#f3a712', o: '#a0522d', k: '#5a3a1e', g: '#29a35a', b: '#2e86ab', w: '#fff8e7', p: '#ff8fb1' };
  const todayStr = () => new Date().toISOString().slice(0, 10);
  const seedOf = (str) => { let h = 7; for (const c of str) h = (h * 31 + c.charCodeAt(0)) | 0; return h >>> 0; };
  let P, s, runToken = 0, running = false, daily = false, last = 0, els = [], lastCombo = 0;
  const board = $('board');

  const best = () => J.load(daily ? 'dbest:' + todayStr() : 'best', 0);
  const codex = () => J.load('codex', []) || [];

  function fillTexts() {
    $('sTitle').textContent = T('title'); $('sSub').textContent = T('sub');
    $('sRules').innerHTML = [T('rule1'), T('rule2'), T('rule3')].map((x) => `<div>${x}</div>`).join('');
    $('goBtn').textContent = T('start'); $('dailyBtn').textContent = T('daily');
    $('againBtn').textContent = T('again'); $('dAgainBtn').textContent = T('dailyAgain');
    $('orderLab').textContent = T('orderLab'); $('nextLab').textContent = T('nextLab'); $('rulesT').textContent = T('rulesTitle'); $('rulesB').textContent = T('rulesBody');
    const b = J.load('best', 0), db = J.load('dbest:' + todayStr(), 0);
    $('sBest').textContent = [T('bestLine', b), T('dailyBest', db)].filter(Boolean).join(' · ');
    $('codexLab').textContent = T('codex', codex().length, L.PICS.length);
    $('mute').textContent = T('mute');
  }

  // ---- 판 그리기 ----
  function build() {
    board.innerHTML = '';
    const fr = document.createElementNS(SVGNS, 'rect');
    fr.setAttribute('class', 'frame'); fr.setAttribute('width', 100); fr.setAttribute('height', 100); fr.setAttribute('rx', 2);
    // 종이 섬유 무늬 (art.md 의 sheet-fiber): 종이 위에 옅은 결을 깐다
    const defs = document.createElementNS(SVGNS, 'defs');
    defs.innerHTML = '<pattern id="sheet-fiber" width="7" height="7" patternUnits="userSpaceOnUse"><path d="M0 2.5h3M4 5.5h3" stroke="#0000001c" stroke-width=".45" stroke-linecap="round"/></pattern>';
    board.appendChild(defs);
    board.appendChild(fr);
    const pg = document.createElementNS(SVGNS, 'g'); pg.setAttribute('class', 'pic');
    const cs = 100 / L.N;
    s.pic.rows.forEach((row, y) => [...row].forEach((ch, x) => {
      if (ch === '.') return;
      const r = document.createElementNS(SVGNS, 'rect');
      r.setAttribute('x', x * cs + 0.2); r.setAttribute('y', y * cs + 0.2); r.setAttribute('width', cs - 0.4); r.setAttribute('height', cs - 0.4);
      r.setAttribute('rx', 1.2); r.setAttribute('fill', INK[ch] || '#999'); pg.appendChild(r);
    }));
    board.appendChild(pg);
    els = s.sheets.map((a) => {
      const g = document.createElementNS(SVGNS, 'g'); g.setAttribute('class', 'sheet');
      const pts = L.corners(a).map(([x, y]) => `${(x * 100).toFixed(2)},${(y * 100).toFixed(2)}`).join(' ');
      g.innerHTML = `<polygon class="main" points="${pts}" fill="${SHEET[a.c]}"/><polygon class="fiber" points="${pts}" fill="url(#sheet-fiber)"/><polygon class="veil" points="${pts}"/><text x="${a.x * 100}" y="${a.y * 100}">${T('marks')[a.c]}</text>`;
      g.addEventListener('pointerdown', (e) => { e.preventDefault(); onTap(a.id); });
      return g;
    });
    refresh();
  }
  function refresh() {
    [...s.sheets].filter((a) => !a.gone).sort((a, b) => a.z - b.z).forEach((a) => {
      board.appendChild(els[a.id]); // 위아래 순서대로 쌓기
      els[a.id].classList.toggle('free', !L.isCovered(s, a.id));
    });
  }

  let tagTimer = 0, lastOrder = -2;
  function showTag(text, color, ms) {
    // 디자인부(v0.8 보정): 색 글자는 연한 종이 배경에서 안 보여서, 색은 뒤 알약에 두고 글자는 진하게
    const t = $('tag'); t.textContent = ''; const p = document.createElement('span');
    p.className = 'pill'; p.textContent = text; p.style.background = color; t.appendChild(p);
    clearTimeout(tagTimer); tagTimer = setTimeout(() => { t.textContent = ''; }, ms);
  }

  function hud() {
    const left = L.timeLeft(s);
    $('score').textContent = T('score', s.score);
    $('time').textContent = T('time', Math.ceil(left));
    $('leftLine').textContent = T('leftLine', L.alive(s).length, Math.ceil(left) * P.timeScore);
    const f = $('tfill'); f.style.width = (100 * left / P.duration) + '%'; f.style.background = left < 10 ? '#ff4d4d' : 'var(--ok)';
    if (s.order >= 0) {
      $('mark').style.background = SHEET[s.order]; $('mark').textContent = T('marks')[s.order]; $('cname').textContent = T('colors')[s.order];
    } else { $('cname').textContent = ''; }
    if (s.order !== lastOrder) {
      if (lastOrder !== -2 && s.order >= 0 && running) { showTag(T('newOrder', T('marks')[s.order], T('colors')[s.order]), SHEET[s.order], 800); J.bump($('chip')); }
      lastOrder = s.order;
    }
    $('nextMark').style.background = s.next >= 0 && s.next !== s.order ? SHEET[s.next] : 'transparent';
    $('nextMark').textContent = s.next >= 0 && s.next !== s.order ? T('marks')[s.next] : '';
    $('nextWrap').style.visibility = s.next >= 0 && s.next !== s.order ? 'visible' : 'hidden';
    $('combo').textContent = s.combo > 0 ? T('combo', s.combo) : '';
    const w = Math.ceil(s.windIn);
    $('windLab').textContent = s.windIn <= 3 ? T('windWarn') : T('windIn', w);
    $('windLab').style.color = s.windIn <= 3 ? 'var(--a1)' : '';
  }

  // 판 좌표(0~100, 바깥 여백 VB 포함 viewBox) → 화면 좌표
  const VB = 24, VBW = 100 + VB * 2;
  function centerOf(id) {
    const r = board.getBoundingClientRect(), a = s.sheets[id];
    return [r.left + ((a.x * 100 + VB) / VBW) * r.width, r.top + ((a.y * 100 + VB) / VBW) * r.height];
  }

  function onTap(id) {
    if (!running) return;
    const a = s.sheets[id], [px, py] = centerOf(id);
    const before = L.revealInfo(s).shown, rowsBefore = doneRows();
    const r = L.tap(s, id);
    if (r.type === 'covered') {
      showTag(T('breakCovered'), '#e4572e', 1000);
      J.sfx('error'); J.buzz(40); J.pop(T('covered', r.lost), px, py, '#e4572e'); J.shake(board);
      (r.by || []).forEach((j) => { const c = els[j]; if (!c) return; c.classList.remove('cov'); void c.getBoundingClientRect(); c.classList.add('cov'); setTimeout(() => c.classList.remove('cov'), 1000); });
      if (r.by && r.by.length) J.pop(T('coveredBy'), px, py - 30, '#ffffff');
      const g = els[id]; g.classList.remove('nope'); void g.getBoundingClientRect(); g.classList.add('nope');
    } else if (r.type !== 'none') {
      const g = els[id], dx = (a.x - 0.5) * 90 + (a.x < 0.5 ? -25 : 25), dy = (a.y - 0.5) * 90 - 20;
      g.style.setProperty('--dx', dx + 'px'); g.style.setProperty('--dy', dy + 'px'); g.classList.add('fly');
      setTimeout(() => g.remove(), 480);
      J.sfx(r.type === 'order' ? 'coin' : 'tap');
      J.burst(px, py, SHEET[a.c], r.type === 'order' ? 16 : 8);
      J.pop('+' + r.gain, px, py, SHEET[a.c]);
      if (r.type === 'order' && r.combo >= 2) { J.pop(T('comboPop', r.combo), px, py - 34, '#e4572e'); J.bump($('combo')); }
      if (r.type === 'plain' && lastCombo >= 2) { J.sfx('error'); showTag(T('breakPlain'), '#e4572e', 1000); }
      if (L.revealInfo(s).shown > before) J.sfx('whoosh');
      const rowsNow = doneRows(), newRows = rowsNow.filter((y) => !rowsBefore.includes(y));
      if (newRows.length) { J.sfx('up'); newRows.forEach(flashRow); }
    }
    lastCombo = s.combo;
    refresh(); hud();
    if (s.phase !== 'play') finish();
  }

  // 그림 가로줄 중 non-빈칸이 전부 드러난 줄 번호들
  function doneRows() {
    const out = [];
    s.pic.rows.forEach((row, y) => {
      let any = false, all = true;
      [...row].forEach((ch, x) => { if (ch === '.') return; any = true; if (!L.cellRevealed(s, x, y)) all = false; });
      if (any && all) out.push(y);
    });
    return out;
  }
  // 줄이 다 드러난 순간: 그 줄 칸이 왼쪽→오른쪽으로 한 번 반짝 (점수 변화 없음)
  function flashRow(y) {
    board.querySelectorAll('.pic rect').forEach((r) => {
      const rx = parseFloat(r.getAttribute('x')), ry = parseFloat(r.getAttribute('y'));
      if (Math.floor(ry / (100 / L.N) + 0.01) !== y || !r.animate) return;
      r.style.transformBox = 'fill-box'; r.style.transformOrigin = 'center';
      r.animate([{ transform: 'scale(1)', filter: 'brightness(1)' }, { transform: 'scale(1.25)', filter: 'brightness(1.8)', offset: 0.4 }, { transform: 'scale(1)', filter: 'brightness(1)' }], { duration: 380, delay: rx * 4, easing: 'ease-out' });
    });
  }

  function onWind(ids) {
    J.sfx('whoosh'); J.flash('#ffffff'); J.pop(T('windNow'), null, null, '#2e86ab');
    ids.forEach((id) => { const g = els[id]; if (!g || s.sheets[id].gone) return; g.classList.remove('wob'); void g.getBoundingClientRect(); g.classList.add('wob'); });
    refresh();
    // 바람 뒤 원인 표시: 바뀐 쌍마다 올라간 쪽 ▲, 내려간 쪽 ▼ 를 1.5초
    for (let k = 0; k + 1 < ids.length; k += 2) {
      [ids[k], ids[k + 1]].forEach((id, n) => {
        const a = s.sheets[id], o = s.sheets[ids[k + 1 - n]];
        if (a.gone || o.gone) return;
        const up = a.z > o.z;
        const tx = document.createElementNS(SVGNS, 'text');
        tx.setAttribute('class', 'warrow ' + (up ? 'up' : 'dn'));
        tx.setAttribute('x', a.x * 100); tx.setAttribute('y', a.y * 100 - 7);
        tx.textContent = up ? T('arrowUp') : T('arrowDn');
        board.appendChild(tx); setTimeout(() => tx.remove(), 1500);
      });
    }
  }

  function onCalm() {
    J.sfx('tap'); J.pop(T('calm'), null, null, '#6b5a3d');
  }

  function frame(ts) {
    if (!running) return;
    const dt = Math.min(0.1, (ts - last) / 1000); last = ts;
    const r = L.tick(s, dt);
    if (r.wind && r.wind.length) onWind(r.wind);
    else if (r.wind) onCalm();
    hud();
    if (s.phase !== 'play') { finish(); return; }
    requestAnimationFrame(frame);
  }

  function finish() {
    running = false; refresh(); hud();
    const won = s.phase === 'won', info = L.revealInfo(s), left = L.alive(s).length;
    const key = daily ? 'dbest:' + todayStr() : 'best', old = J.load(key, 0), isBest = s.score > old;
    if (isBest) J.save(key, s.score);
    let fresh = false;
    if (won) { const c = codex(); if (!c.includes(s.pic.key)) { c.push(s.pic.key); J.save('codex', c); fresh = true; } }
    const picName = T('picNames')[s.pic.key];
    $('eTitle').textContent = won ? T('winTitle') : T('loseTitle');
    $('eScore').textContent = T('resultScore', s.score, isBest && s.score > 0);
    $('eLine').textContent = won ? T('winLine', picName, Math.ceil(L.timeLeft(s)), Math.ceil(L.timeLeft(s)) * P.timeScore) : T('loseLine', picName, info.pct, left);
    $('eStat').textContent = T('resultStat', s.mistakes, s.bestCombo);
    $('eCodex').textContent = (fresh ? T('newPic') + ' ' : '') + T('codex', codex().length, L.PICS.length);
    $('codexLab').textContent = T('codex', codex().length, L.PICS.length);
    drawCard(won, picName);
    J.sfx(won ? 'win' : 'lose'); if (won) { J.burst(null, null, '#f3a712', 30); waveBounce(); J.pop(T('done'), null, null, '#f3a712'); }
    setTimeout(() => { $('endOv').hidden = false; }, won ? 800 : 700);
  }

  // 완주: 그림 전체가 대각선 순서로 한 번 튕김
  function waveBounce() {
    board.querySelectorAll('.pic rect').forEach((r) => {
      const x = parseFloat(r.getAttribute('x')), y = parseFloat(r.getAttribute('y'));
      const cx = x + 5, cy = y + 5;
      r.style.transformBox = 'fill-box'; r.style.transformOrigin = 'center';
      if (r.animate) r.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.35)', offset: 0.4 }, { transform: 'scale(1)' }], { duration: 420, delay: (x + y) * 5, easing: 'ease-out' });
    });
  }

  // 결과 카드: 완성된(또는 드러낸 만큼의) 그림 + 이름·점수·남은 초. 못 드러낸 칸은 회색
  function drawCard(won, picName) {
    const cs = 10, rects = [];
    s.pic.rows.forEach((row, y) => [...row].forEach((ch, x) => {
      if (ch === '.') return;
      const fill = L.cellRevealed(s, x, y) ? (INK[ch] || '#999') : '#c9c3d0';
      rects.push(`<rect x="${x * cs + 0.3}" y="${y * cs + 0.3}" width="${cs - 0.6}" height="${cs - 0.6}" rx="1.4" fill="${fill}"/>`);
    }));
    const left = Math.ceil(L.timeLeft(s));
    $('eCard').innerHTML = `<svg viewBox="0 0 80 112" width="150" role="img" aria-label="${picName}"><rect width="80" height="112" rx="6" fill="#fff8e7" stroke="#d8cdb4"/><g transform="translate(0,6)">${rects.join('')}</g><text x="40" y="96" text-anchor="middle" font-size="9" font-weight="800" fill="#3b2f1e">${picName}</text><text x="40" y="107" text-anchor="middle" font-size="7" fill="#6b5a3d">${T('cardLine', s.score, won ? left : -1)}</text></svg>`;
  }

  // 첫 판 첫 3초: 걸을 수 있는 종이 위에 손가락을 두 번 깜빡
  function firstHint() {
    document.querySelectorAll('.finger').forEach((f) => f.remove());
    if (J.load('hinted', 0)) return;
    J.save('hinted', 1);
    const ids = L.freeIds(s); if (!ids.length) return;
    const id = ids[0], a = s.sheets[id];
    const f = document.createElement('div'); f.className = 'finger';
    f.innerHTML = '<svg viewBox="0 0 24 24" width="34" height="34"><path d="M9 2.5a1.6 1.6 0 0 1 3.2 0V10l1.6-.5 1.8.6 1.4-.4c1 0 2 .8 2 2V16c0 3.5-2.4 6-5.5 6h-1.4c-2 0-3.3-1-4.4-2.6L4.500 14.800c-.6-1 .6-2.100 1.600-1.400L9 15.500z" fill="#fff" stroke="#1b1530" stroke-width="1.3" stroke-linejoin="round"/></svg>';
    const r = board.getBoundingClientRect(), pr = board.parentElement.getBoundingClientRect();
    f.style.left = (r.left - pr.left + ((a.x * 100 + VB) / VBW) * r.width) + 'px';
    f.style.top = (r.top - pr.top + ((a.y * 100 + VB) / VBW) * r.height) + 'px';
    board.parentElement.style.position = board.parentElement.style.position || 'relative';
    board.parentElement.appendChild(f);
    els[id].classList.add('cov'); setTimeout(() => { els[id] && els[id].classList.remove('cov'); f.remove(); }, 2300);
  }

  async function start(isDaily) {
    if (!P) { const res = await fetch('balance.json', { cache: 'no-store' }); P = L.paramsFrom(await res.json()); }
    daily = !!isDaily;
    const seed = daily ? seedOf(todayStr()) : (Math.random() * 2 ** 31) | 0;
    const firstRun = !J.load('played', 0); J.save('played', 1);
    s = L.newRun(firstRun && !daily ? Object.assign({}, P, { sheets: Math.min(P.sheets, 10) }) : P, seed, daily ? seed % L.PICS.length : undefined);
    lastCombo = 0; lastOrder = -2; clearTimeout(tagTimer); $('tag').textContent = ''; build(); hud();
    $('startOv').hidden = true; $('endOv').hidden = true;
    // 시작 3초: 완성 그림을 보여 주고(시계 멈춤) 종이로 덮는다
    const token = ++runToken;
    els.forEach((g) => { g.style.transition = 'none'; g.style.opacity = '0'; });
    // 안내 띠는 보드 바로 아래(주문 줄을 가리지 않게), 보드 위치 기준으로 놓는다
    const lab = document.createElement('div'); lab.className = 'peekLab'; lab.textContent = T('peek');
    const br = (board.querySelector('.frame') || board).getBoundingClientRect(); // 보이는 판(frame) 기준
    lab.style.left = (br.left + br.width / 2) + 'px';
    lab.style.top = (br.bottom + 6) + 'px';
    document.body.appendChild(lab);
    await new Promise((res) => setTimeout(res, 3000));
    lab.remove();
    if (token !== runToken) return;
    els.forEach((g, i) => { g.style.transition = 'opacity .35s ' + (i % 5) * 0.05 + 's'; g.style.opacity = '1'; });
    J.sfx('whoosh');
    firstHint();
    running = true; last = performance.now(); requestAnimationFrame(frame);
  }

  $('goBtn').onclick = () => start(false);
  $('dailyBtn').onclick = () => start(true);
  $('againBtn').onclick = () => start(false);
  $('dAgainBtn').onclick = () => start(true);
  $('mute').onclick = () => { $('mute').textContent = J.mute() ? T('muted') : T('mute'); };
  fillTexts();
  if (localStorage.getItem('kit:muted') === '1') $('mute').textContent = T('muted');
})();
