// 도깨비 주문 디펜스 — 화면·입력·연출. 규칙은 logic.js, 수치는 balance.json
(function () {
  'use strict';
  const L = window.SpellDefenseLogic;
  const $ = (id) => document.getElementById(id);
  const NS = 'http://www.w3.org/2000/svg';
  const KEY = 'spell-merge-defense-save';
  let P, s, save, sel = [], mapId = 'field', busy = false;

  function loadSave() {
    const d = L.defaultSave();
    try { const o = JSON.parse(localStorage.getItem(KEY)); if (o && Array.isArray(o.spells)) return Object.assign(d, o); } catch (e) { /* 저장 없음 */ }
    return d;
  }
  function persist() { try { localStorage.setItem(KEY, JSON.stringify(save)); } catch (e) { /* 저장 못 해도 진행 */ } }

  // 효과음: WebAudio 합성
  let ac;
  function beep(freq, dur = 0.08, type = 'square', vol = 0.05, slide = 0) {
    try {
      ac = ac || new (window.AudioContext || window.webkitAudioContext)();
      const o = ac.createOscillator(), g = ac.createGain();
      o.type = type; o.frequency.value = freq;
      if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), ac.currentTime + dur);
      g.gain.value = vol; g.gain.exponentialRampToValueAtTime(0.0001, ac.currentTime + dur);
      o.connect(g).connect(ac.destination); o.start(); o.stop(ac.currentTime + dur);
    } catch (e) { /* 소리 없이 진행 */ }
  }

  function el(tag, attrs, parent) {
    const e = document.createElementNS(NS, tag);
    for (const k in attrs) e.setAttribute(k, attrs[k]);
    if (parent) parent.appendChild(e);
    return e;
  }

  // ---------- 길 그리기 ----------
  const X0 = 52, CELL = 38, LANE_Y = 92;
  const cellX = (pos) => X0 + (pos - 0.5) * CELL;

  function drawLane(hl) { // hl: {id: {dmg, mult}} 하이라이트
    const svg = $('lane'); svg.innerHTML = '';
    el('rect', { x: 0, y: 0, width: 360, height: 150, rx: 12, fill: s.mapId === 'volcano' ? '#3a1d24' : '#1c3a35' }, svg);
    el('rect', { x: X0, y: LANE_Y - 22, width: s.len * CELL, height: 44, rx: 8, fill: s.mapId === 'volcano' ? '#5b2d2d' : '#2d5a4f' }, svg);
    for (let i = 1; i <= s.len; i++) el('line', { x1: X0 + i * CELL, y1: LANE_Y - 22, x2: X0 + i * CELL, y2: LANE_Y + 22, stroke: '#ffffff18' }, svg);
    // 문 (하트)
    el('rect', { x: 8, y: LANE_Y - 34, width: 36, height: 68, rx: 8, fill: '#8a6a3f' }, svg);
    el('path', { d: `M14 ${LANE_Y + 34} V${LANE_Y - 6} Q26 ${LANE_Y - 26} 38 ${LANE_Y - 6} V${LANE_Y + 34}Z`, fill: '#3b2a17' }, svg);
    for (let h = 0; h < s.P.hearts; h++) {
      const t = el('text', { x: 12 + h * 7, y: 24, 'font-size': 9, fill: h < s.hearts ? '#ff5d73' : '#ffffff30' }, svg);
      t.textContent = '♥';
    }
    nearestIds().forEach((id, rank) => {
      const g = s.goblins.find((x) => x.id === id);
      drawGoblin(svg, g, hl && hl[id]);
    });
  }
  function nearestIds() { return L.nearest(s).map((g) => g.id).reverse(); }

  function drawGoblin(svg, g, h) {
    const E = L.ELEMENTS[g.el], x = cellX(g.pos), r = g.big ? 17 : 12, y = LANE_Y + 6 - (g.big ? 4 : 0);
    const grp = el('g', { transform: `translate(${x} ${y})` }, svg);
    if (h) el('circle', { r: r + 6, fill: 'none', stroke: h.mult > 1 ? '#fff' : '#ffd166', 'stroke-width': 2.5, 'stroke-dasharray': '4 3' }, grp);
    el('ellipse', { cx: 0, cy: r, rx: r, ry: 3, fill: '#0005' }, grp);
    el('path', { d: `M${-r} ${r} Q${-r - 1} ${-r} 0 ${-r} Q${r + 1} ${-r} ${r} ${r}Z`, fill: E.color }, grp);
    el('polygon', { points: `${-r * 0.6},${-r * 0.7} ${-r * 0.4},${-r * 1.5} ${-r * 0.1},${-r * 0.8}`, fill: '#fff' }, grp);
    el('polygon', { points: `${r * 0.6},${-r * 0.7} ${r * 0.4},${-r * 1.5} ${r * 0.1},${-r * 0.8}`, fill: '#fff' }, grp);
    el('circle', { cx: -r * 0.35, cy: -r * 0.1, r: 2.6, fill: '#10152a' }, grp);
    el('circle', { cx: r * 0.35, cy: -r * 0.1, r: 2.6, fill: '#10152a' }, grp);
    el('path', { d: `M${-r * 0.3} ${r * 0.4} Q0 ${r * 0.65} ${r * 0.3} ${r * 0.4}`, stroke: '#10152a', 'stroke-width': 1.6, fill: 'none' }, grp);
    // 체력 막대 + 숫자
    el('rect', { x: -14, y: -r - 14, width: 28, height: 4, rx: 2, fill: '#0008' }, grp);
    el('rect', { x: -14, y: -r - 14, width: 28 * g.hp / g.maxHp, height: 4, rx: 2, fill: '#ff8a8a' }, grp);
    const t = el('text', { x: 0, y: r + 14, 'text-anchor': 'middle', 'font-size': 11, 'font-weight': 800, fill: '#fff' }, grp);
    t.textContent = E.ch + ' ' + g.hp;
    if (h) {
      const d = el('text', { x: 0, y: -r - 20, 'text-anchor': 'middle', 'font-size': 14, 'font-weight': 900, fill: h.mult > 1 ? '#fff' : '#ffd166' }, grp);
      d.textContent = '-' + h.dmg + (h.mult > 1 ? '!' : '');
    }
  }

  // ---------- 손패 ----------
  function render(bornIdx) {
    $('hearts').textContent = '♥'.repeat(s.hearts) + '♡'.repeat(s.P.hearts - s.hearts);
    $('left').textContent = (s.P.goblins - s.kills - s.leaks);
    $('turn').textContent = s.turn;
    const box = $('hand'); box.innerHTML = '';
    s.hand.forEach((sp, i) => {
      const E = L.ELEMENTS[sp.el], b = document.createElement('button');
      b.className = 'sp' + (sel.includes(i) ? ' sel' : '') + (bornIdx && bornIdx.includes(i) ? ' born' : '');
      b.style.background = E.color;
      b.innerHTML = `<span class="ch">${E.ch}</span><span class="pw">${sp.power}</span><small>범위 ${sp.range}</small>`;
      b.onclick = () => toggle(i);
      box.appendChild(b);
    });
    const hl = {};
    let msg = '주문을 눌러 고르세요 (1장=쏘기, 2장=합성)';
    if (sel.length === 1) {
      const hits = L.previewShot(s, sel[0]);
      hits.forEach((h) => { hl[h.id] = h; });
      const sum = hits.reduce((a, h) => a + h.dmg, 0);
      msg = hits.length ? `<b>${hits.length}마리</b>에게 총 <b>${sum}</b> 피해` + (hits.some((h) => h.mult > 1) ? ' <span class="up">(상성 2배!)</span>' : '') + (hits.some((h) => h.kills) ? ' · 처치 ' + hits.filter((h) => h.kills).length : '')
        : '쏠 도깨비가 없어요 (합성으로 준비하세요)';
    } else if (sel.length === 2) {
      const m = L.previewMerge(s, sel[0], sel[1]), sp = m.spell, E = L.ELEMENTS[sp.el];
      msg = `<b>${m.label}</b> → ${E.name} 위력 <b>${sp.power}</b> · 범위 <b>${sp.range}</b>` + (m.kind === 'cancel' ? ' <span class="down">약해져요! 반대 원소끼리예요</span>' : '');
    }
    $('info').innerHTML = msg;
    $('shootBtn').disabled = busy || sel.length !== 1 || s.phase !== 'play';
    $('mergeBtn').disabled = busy || sel.length !== 2 || s.phase !== 'play';
    drawLane(hl);
  }

  function toggle(i) {
    if (busy || s.phase !== 'play') return;
    const k = sel.indexOf(i);
    if (k >= 0) sel.splice(k, 1); else { sel.push(i); if (sel.length > 2) sel.shift(); }
    beep(520 + sel.length * 90, 0.04);
    render();
  }

  function shake() { const l = $('lane'); l.classList.remove('shake'); void l.getBoundingClientRect(); l.classList.add('shake'); }

  function afterTurn(ev, born) {
    sel = [];
    if (ev.leaked) { shake(); beep(110, 0.25, 'sawtooth', 0.07, -50); }
    render(born);
    if (s.phase !== 'play') finish();
  }

  $('shootBtn').onclick = () => {
    if (sel.length !== 1) return;
    const idx = sel[0], hits = L.previewShot(s, idx), E = L.ELEMENTS[s.hand[idx].el];
    busy = true;
    const hl = {}; hits.forEach((h) => { hl[h.id] = h; });
    drawLane(hl);
    beep(300 + hits.length * 40, 0.12, 'sawtooth', 0.05, 380);
    setTimeout(() => {
      const ev = L.shoot(s, idx);
      if (ev.kills) beep(700, 0.15, 'triangle', 0.06, 300);
      busy = false; afterTurn(ev, [idx]);
    }, 260);
    $('info').innerHTML = `<b>${E.name}</b> 발사!`;
  };

  $('mergeBtn').onclick = () => {
    if (sel.length !== 2) return;
    const [i, j] = sel, m = L.previewMerge(s, i, j);
    const ev = L.merge(s, i, j);
    if (m.kind === 'cancel') beep(200, 0.2, 'sine', 0.06, -90); else { beep(520, 0.1, 'triangle', 0.06, 200); setTimeout(() => beep(780, 0.14, 'triangle', 0.06), 90); }
    afterTurn(ev, [i, j]);
  };

  // ---------- 시작 화면·해금 ----------
  function renderHome() {
    $('coins').textContent = save.coins;
    const maps = $('maps'); maps.innerHTML = '';
    Object.entries(L.MAPS).forEach(([id, m]) => {
      const b = document.createElement('button'), have = save.maps.includes(id);
      b.className = id === mapId ? 'on' : '';
      b.disabled = !have; b.textContent = have ? m.name : '🔒 ' + m.name;
      b.onclick = () => { mapId = id; renderHome(); };
      maps.appendChild(b);
    });
    const shop = $('shop'); shop.innerHTML = '';
    const row = (label, cost, kind, id, have) => {
      const d = document.createElement('div'); d.className = 'item';
      d.innerHTML = `<span>${label}</span>`;
      const b = document.createElement('button');
      b.textContent = have ? '보유' : cost + ' 코인';
      b.disabled = have || save.coins < cost;
      b.onclick = () => { if (L.buy(save, kind, id)) { persist(); beep(880, 0.15, 'triangle'); renderHome(); } };
      d.appendChild(b); shop.appendChild(d);
    };
    Object.entries(L.SPELL_COST).forEach(([id, c]) => row(`새 주문: ${L.ELEMENTS[id].name} (반대: ${L.ELEMENTS[L.COUNTER[id]].name})`, c, 'spell', id, save.spells.includes(id)));
    Object.entries(L.MAPS).forEach(([id, m]) => { if (m.cost) row(`새 지도: ${m.name} (짧은 길·단단한 도깨비·코인 ×${m.coinMult})`, m.cost, 'map', id, save.maps.includes(id)); });
  }

  function show(which) { ['home', 'game', 'end'].forEach((k) => $(k).classList.toggle('hidden', k !== which)); }

  function finish() {
    const c = L.coinsFor(s); save.coins += c; save.best = Math.max(save.best, s.kills); persist();
    const won = s.phase === 'won';
    $('endTitle').textContent = won ? '🏆 문을 지켰어요!' : '💥 문이 뚫렸어요';
    $('endText').textContent = `${s.turn}턴 · 처치 ${s.kills}마리 · 합성 ${s.merges}번 · 코인 +${c}`;
    beep(won ? 660 : 160, 0.4, won ? 'triangle' : 'sawtooth', 0.07, won ? 400 : -60);
    setTimeout(() => show('end'), 700);
  }

  $('start').onclick = () => {
    s = L.newRun(P, (Math.random() * 2 ** 31) | 0, { pool: save.spells, map: mapId });
    sel = []; busy = false; show('game'); render([0, 1, 2, 3, 4]);
  };
  $('again').onclick = () => { renderHome(); show('home'); };

  (async function init() {
    save = loadSave();
    const res = await fetch('balance.json', { cache: 'no-store' });
    P = L.paramsFrom(await res.json());
    renderHome(); show('home');
  })();
})();
