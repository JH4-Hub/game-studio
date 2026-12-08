// 도깨비 주문 디펜스 — 화면·입력·연출. 규칙은 logic.js, 수치는 balance.json
(function () {
  'use strict';
  const L = window.SpellDefenseLogic, J = window.Juice;
  const $ = (id) => document.getElementById(id);
  const NS = 'http://www.w3.org/2000/svg';
  const KEY = 'spell-merge-defense-save';
  const SKY = {
    field:   { top: '#1d2f66', bot: '#4a6fb0', hill1: '#1f4a45', hill2: '#2a6a58', road: '#7a5c3a', roadEdge: '#5a4128', glow: '#ffd98a' },
    volcano: { top: '#3a0f1c', bot: '#a8402c', hill1: '#2e1418', hill2: '#4a1f1f', road: '#6a3a30', roadEdge: '#3f2019', glow: '#ff9a4a' },
  };
  let P, s, save, sel = [], tgt = 0, mapId = 'field', busy = false;

  function loadSave() {
    const d = L.defaultSave();
    try { const o = JSON.parse(localStorage.getItem(KEY)); if (o && Array.isArray(o.spells)) return Object.assign(d, o); } catch (e) { /* 저장 없음 */ }
    return d;
  }
  const BOT = /[?&]bot\b/.test(location.search); // 봇 보기 중엔 코인·해금을 저장하지 않음
  function persist() { if (BOT) return; try { localStorage.setItem(KEY, JSON.stringify(save)); } catch (e) { /* 저장 못 해도 진행 */ } }

  function el(tag, attrs, parent) {
    const e = document.createElementNS(NS, tag);
    for (const k in attrs) e.setAttribute(k, attrs[k]);
    if (parent) parent.appendChild(e);
    return e;
  }
  const icon = (id, cls) => `<svg class="${cls || 'ic'}" viewBox="0 0 32 32"><use href="#i-${id}"/></svg>`;
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  // ---------- 배경 (하늘·언덕·길) ----------
  const X0 = 52, CELL = 38, LANE_Y = 108;
  const cellX = (pos) => X0 + (pos - 0.5) * CELL;

  function drawScenery(svg, mid, len) {
    const T = SKY[mid] || SKY.field;
    const defs = el('defs', {}, svg);
    const gr = el('linearGradient', { id: 'sky', x1: 0, y1: 0, x2: 0, y2: 1 }, defs);
    el('stop', { offset: 0, 'stop-color': T.top }, gr); el('stop', { offset: 1, 'stop-color': T.bot }, gr);
    el('rect', { x: 0, y: 0, width: 360, height: 170, fill: 'url(#sky)' }, svg);
    // 별 / 불씨
    for (let i = 0; i < 18; i++) {
      const x = (i * 71 + 23) % 360, y = (i * 37 + 11) % 60;
      el('circle', { cx: x, cy: y, r: i % 3 === 0 ? 1.6 : 1, fill: mid === 'volcano' ? '#ffb27a' : '#fff', opacity: 0.35 + (i % 4) * 0.12 }, svg);
    }
    // 달 / 붉은 해
    el('circle', { cx: 300, cy: 30, r: 17, fill: T.glow, opacity: 0.25 }, svg);
    el('circle', { cx: 300, cy: 30, r: 11, fill: T.glow }, svg);
    if (mid === 'volcano') {
      el('path', { d: 'M150 78 L190 22 L230 78Z', fill: T.hill1 }, svg);
      el('path', { d: 'M178 34 L190 22 L202 34 L196 40 L190 34 L184 40Z', fill: '#ff7a3c' }, svg);
    }
    // 언덕 두 겹
    el('path', { d: 'M0 84 Q60 54 130 78 T260 70 T360 80 V170 H0Z', fill: T.hill1 }, svg);
    el('path', { d: 'M0 98 Q80 76 170 94 T360 90 V170 H0Z', fill: T.hill2 }, svg);
    // 길
    el('rect', { x: X0 - 6, y: LANE_Y - 26, width: len * CELL + 12, height: 56, rx: 12, fill: T.roadEdge }, svg);
    el('rect', { x: X0 - 4, y: LANE_Y - 28, width: len * CELL + 8, height: 52, rx: 12, fill: T.road }, svg);
    for (let i = 1; i < len; i++) el('rect', { x: X0 + i * CELL - 1, y: LANE_Y - 18, width: 2, height: 34, rx: 1, fill: '#ffffff22' }, svg);
    for (let i = 0; i < len; i++) el('ellipse', { cx: X0 + i * CELL + 10 + (i * 13) % 14, cy: LANE_Y + 18 - (i * 7) % 9, rx: 3, ry: 1.6, fill: '#00000022' }, svg);
    // 길가 풀 / 바위
    for (let i = 0; i < len; i += 2) {
      const gx = X0 + i * CELL + 14;
      if (mid === 'volcano') el('path', { d: `M${gx} ${LANE_Y + 40} l4 -9 l4 9z`, fill: '#2a1214' }, svg);
      else el('path', { d: `M${gx} ${LANE_Y + 40} q2 -10 4 0 q2 -8 4 0 q2 -9 4 0z`, fill: '#3f8a58' }, svg);
    }
  }

  function drawGate(svg) {
    const g = el('g', {}, svg);
    el('rect', { x: 6, y: LANE_Y - 52, width: 42, height: 88, rx: 6, fill: '#6f5638' }, g);
    el('rect', { x: 6, y: LANE_Y - 52, width: 42, height: 10, rx: 4, fill: '#8a6c47' }, g);
    for (let i = 0; i < 3; i++) el('rect', { x: 8 + i * 14, y: LANE_Y - 60, width: 10, height: 12, fill: '#8a6c47' }, g);
    el('path', { d: `M14 ${LANE_Y + 36} V${LANE_Y - 4} Q27 ${LANE_Y - 30} 40 ${LANE_Y - 4} V${LANE_Y + 36}Z`, fill: '#2d1e10' }, g);
    el('path', { d: `M14 ${LANE_Y + 36} V${LANE_Y - 4} Q27 ${LANE_Y - 30} 40 ${LANE_Y - 4}`, fill: 'none', stroke: '#c9a46a', 'stroke-width': 2 }, g);
    el('circle', { cx: 27, cy: LANE_Y - 30, r: 5, fill: '#ffd166' }, g);
    // 하트 줄
    for (let h = 0; h < s.P.hearts; h++) {
      const on = h < s.hearts;
      el('path', { d: 'M0 -2.5 C-5 -8 -10 -1 0 6 C10 -1 5 -8 0 -2.5Z', transform: `translate(${12 + h * 8} ${LANE_Y - 70}) scale(.7)`, fill: on ? '#ff5d73' : '#ffffff30' }, g);
    }
  }

  function drawGoblin(svg, g, h) {
    const E = L.ELEMENTS[g.el], x = cellX(g.pos), r = g.boss ? 22 : g.big ? 20 : 14, y = LANE_Y + 6 - (g.boss ? 6 : g.big ? 4 : 0);
    const grp = el('g', { transform: `translate(${x} ${y})`, 'data-id': g.id }, svg);
    if (g.boss) el('circle', { r: r + 9, fill: '#ff2e4a33', stroke: '#ff5d73', 'stroke-width': 2 }, grp);
    const body = el('g', { class: 'gob', style: `animation-delay:${-(g.id % 7) * 0.15}s` }, grp);
    if (tgt === g.id && h) el('circle', { r: r + 10, fill: 'none', stroke: '#ff5d73', 'stroke-width': 3 }, body);
    if (h) el('circle', { r: r + 7, fill: h.mult > 1 ? '#ffffff22' : '#ffd16622', stroke: h.mult > 1 ? '#fff' : '#ffd166', 'stroke-width': 2.5, 'stroke-dasharray': '4 3' }, body);
    el('ellipse', { cx: 0, cy: r + 1, rx: r, ry: 3.2, fill: '#0006' }, grp);
    // 몸: 둥근 몸통 + 배 무늬
    el('path', { d: `M${-r} ${r} Q${-r - 2} ${-r} 0 ${-r} Q${r + 2} ${-r} ${r} ${r}Z`, fill: E.color, stroke: '#00000040', 'stroke-width': 1.5 }, body);
    el('ellipse', { cx: 0, cy: r * 0.5, rx: r * 0.55, ry: r * 0.4, fill: '#ffffff30' }, body);
    // 뿔, 눈, 입
    el('path', { d: `M${-r * 0.65} ${-r * 0.75} L${-r * 0.5} ${-r * 1.6} L${-r * 0.1} ${-r * 0.9}Z`, fill: '#fff6d8', stroke: '#0003' }, body);
    el('path', { d: `M${r * 0.65} ${-r * 0.75} L${r * 0.5} ${-r * 1.6} L${r * 0.1} ${-r * 0.9}Z`, fill: '#fff6d8', stroke: '#0003' }, body);
    el('ellipse', { cx: -r * 0.38, cy: -r * 0.12, rx: 3.6, ry: 4, fill: '#fff' }, body);
    el('ellipse', { cx: r * 0.38, cy: -r * 0.12, rx: 3.6, ry: 4, fill: '#fff' }, body);
    el('circle', { cx: -r * 0.32, cy: -r * 0.05, r: 2, fill: '#10152a' }, body);
    el('circle', { cx: r * 0.32, cy: -r * 0.05, r: 2, fill: '#10152a' }, body);
    el('path', { d: `M${-r * 0.35} ${r * 0.38} Q0 ${r * 0.7} ${r * 0.35} ${r * 0.38}`, stroke: '#10152a', 'stroke-width': 1.8, fill: 'none', 'stroke-linecap': 'round' }, body);
    el('path', { d: `M${-r * 0.15} ${r * 0.52} l2 3 l2 -3z`, fill: '#fff' }, body);
    // 원소 뱃지
    const bd = el('g', { transform: `translate(${r * 0.85} ${-r * 0.9})` }, body);
    el('circle', { r: 7, fill: E.color, stroke: '#fff', 'stroke-width': 1.5 }, bd);
    const us = el('use', { href: '#i-' + g.el, x: -5.5, y: -5.5, width: 11, height: 11 }, bd);
    if (g.boss) { // 왕관(체력 막대 위) + 'BOSS' 이름표 + 다음 공격까지 남은 턴
      const cb = -r - 20; // 왕관 밑선: 체력 막대(-r-17) 바로 위
      el('path', { d: `M${-11} ${cb} l3 -9 l5 6 l3 -9 l3 9 l5 -6 l3 9z`, fill: '#ffd166', stroke: '#7a4a00', 'stroke-width': 1 }, grp);
      // 이름표는 화면 밖으로 잘리지 않게 가로 위치를 360 폭 안으로 끌어온다 (폭 약 150px 기준)
      const tx = Math.max(75 - x, Math.min(0, 285 - x));
      const cd = L.bossCountdown(s, g), tag = el('text', { x: tx, y: -r - 60, 'text-anchor': 'middle', 'font-size': 12, 'font-weight': 900, fill: '#ffb3bd', stroke: '#000c', 'stroke-width': 3, 'paint-order': 'stroke' }, grp);
      tag.textContent = cd ? `👑 BOSS ⚔${cd}턴 뒤 공격` : '👑 BOSS';
    }
    // 체력 막대 + 숫자
    el('rect', { x: -15, y: -r - 17, width: 30, height: 6, rx: 3, fill: '#000a' }, grp);
    el('rect', { x: -14, y: -r - 16, width: Math.max(2, 28 * g.hp / g.maxHp), height: 4, rx: 2, fill: g.hp / g.maxHp > 0.5 ? '#8af0a0' : '#ff8a8a' }, grp);
    const t = el('text', { x: 0, y: r + 15, 'text-anchor': 'middle', 'font-size': 12, 'font-weight': 900, fill: '#fff', stroke: '#000a', 'stroke-width': 3, 'paint-order': 'stroke' }, grp);
    t.textContent = g.hp;
    if (sel.length === 1 && !busy && s.phase === 'play') {
      const hit = el('circle', { r: r + 10, fill: 'transparent', style: 'cursor:pointer' }, grp);
      hit.addEventListener('click', () => { tgt = tgt === g.id ? 0 : g.id; J.sfx('tap'); render(); });
    }
    if (h) {
      const d = el('text', { x: 0, y: -r - 24, 'text-anchor': 'middle', 'font-size': 14, 'font-weight': 900, fill: h.mult > 1 ? '#fff' : '#ffd166', stroke: '#000b', 'stroke-width': 3, 'paint-order': 'stroke' }, grp);
      d.textContent = '-' + h.dmg + (h.mult > 1 ? '!' : '');
    }
  }

  function drawLane(hl) {
    const svg = $('lane'); svg.innerHTML = '';
    drawScenery(svg, s.mapId, s.len);
    drawGate(svg);
    L.nearest(s).reverse().forEach((g) => drawGoblin(svg, g, hl && hl[g.id]));
  }

  function screenPos(svgX, svgY) {
    const r = $('lane').getBoundingClientRect(), k = r.width / 360;
    return [r.left + svgX * k, r.top + svgY * k];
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
      b.style.setProperty('--c', E.color);
      b.style.setProperty('--g', L.GRADES[sp.grade || 0].color);
      b.classList.add('g' + (sp.grade || 0));
      b.setAttribute('aria-label', `${L.GRADES[sp.grade || 0].name} ${E.name} 주문 위력 ${sp.power} 범위 ${sp.range}`);
      b.innerHTML = icon(sp.el) + `<span class="pw">${sp.power}</span><small>범위 ${sp.range}</small>` + (sp.grade ? `<span class="tag">${L.GRADES[sp.grade].name}</span>` : '');
      b.onclick = () => toggle(i);
      box.appendChild(b);
    });
    const hl = {};
    let msg = '주문을 눌러 고르세요 (1장=쏘기, 2장=합성)';
    if (sel.length === 1) {
      const hits = L.previewShot(s, sel[0], tgt);
      hits.forEach((h) => { hl[h.id] = h; });
      const sum = hits.reduce((a, h) => a + h.dmg, 0);
      msg = hits.length ? (tgt ? '🎯 ' : '') + `<b>${hits.length}마리</b>에게 총 <b>${sum}</b> 피해` + (hits.some((h) => h.mult > 1) ? ' <span class="up">상성 2배!</span>' : '') + (hits.some((h) => h.kills) ? ' · 처치 ' + hits.filter((h) => h.kills).length : '')
        : '쏠 도깨비가 없어요 (합성으로 준비하세요)';
      if (hits.length && !tgt) msg += '<br><small>길 위 도깨비를 탭하면 그놈을 먼저 노려요</small>';
    } else if (sel.length === 2) {
      const m = L.previewMerge(s, sel[0], sel[1]), sp = m.spell, E = L.ELEMENTS[sp.el];
      const mini = (c) => `<span class="sp mini g${c.grade || 0}" style="--c:${L.ELEMENTS[c.el].color};--g:${L.GRADES[c.grade || 0].color}">${icon(c.el)}<span class="pw">${c.power}</span><small>범위 ${c.range}</small></span>`;
      msg = `<div class="mrow">${mini(s.hand[sel[0]])}<b>＋</b>${mini(s.hand[sel[1]])}<b>＝</b>${mini(sp)}<span class="mtxt">${m.recipe ? '✨ 조합식!<br>' : ''}<b>${m.label}</b><br><small class="gr" style="color:${L.GRADES[sp.grade || 0].color}">${L.GRADES[sp.grade || 0].name}</small>` + (m.kind === 'cancel' ? '<br><span class="down">약해져요! 반대 원소</span>' : '') + '</span></div>';
    }
    const boss = s.goblins.find((g) => g.boss);
    if (boss && sel.length === 0) msg += `<br><span class="boss-note">👑 우두머리 ${boss.pos <= 1 ? '문 앞! ' + L.bossCountdown(s, boss) + '턴 뒤 하트 -1 (잡기 전엔 계속)' : '등장! 문 앞에서 2턴마다 하트를 때려요'}</span>`;
    $('info').innerHTML = msg;
    $('shootBtn').disabled = busy || sel.length !== 1 || s.phase !== 'play';
    $('mergeBtn').disabled = busy || sel.length !== 2 || s.phase !== 'play';
    drawLane(hl);
  }

  function toggle(i) {
    if (busy || s.phase !== 'play') return;
    const k = sel.indexOf(i);
    tgt = 0;
    if (k >= 0) sel.splice(k, 1); else { sel.push(i); if (sel.length > 2) sel.shift(); }
    J.sfx('tap');
    render();
  }

  // ---------- 연출 ----------
  async function fly(color, toX, toY) { // 문에서 목표까지 날아가는 마법 구슬
    const svg = $('lane'), o = el('g', {}, svg);
    el('circle', { r: 9, fill: color, opacity: 0.35 }, o);
    el('circle', { r: 5, fill: color, stroke: '#fff', 'stroke-width': 1.5 }, o);
    const x0 = 50, y0 = LANE_Y - 4;
    await J.tween(0, 1, 230, (k) => o.setAttribute('transform', `translate(${x0 + (toX - x0) * k} ${y0 + (toY - y0) * k - Math.sin(k * Math.PI) * 14})`), 'inOutQuad');
    o.remove();
  }

  function legendFx(name) {
    const d = document.createElement('div'); d.className = 'legend-fx';
    d.innerHTML = `<div class="lbox"><small>⭐ 전설 주문 발동</small><b>${name}!</b></div>`;
    document.body.appendChild(d);
    J.sfx('win'); J.buzz(90); J.flash('#ffd16688'); J.shake($('lane'));
    for (let k = 0; k < 3; k++) setTimeout(() => J.burst(innerWidth * (0.25 + 0.25 * k), innerHeight * 0.45, '#ffd166', 40), k * 160);
    setTimeout(() => d.remove(), 1500);
  }

  async function doShoot() {
    const idx = sel[0], sp = s.hand[idx], E = L.ELEMENTS[sp.el], hits = L.previewShot(s, idx, tgt);
    if (sp.grade >= L.MAX_GRADE) legendFx(E.name + ' 전설');
    busy = true; $('shootBtn').disabled = $('mergeBtn').disabled = true;
    $('info').innerHTML = `<b>${E.name}</b> 발사!`;
    J.sfx('whoosh');
    const gobs = hits.map((h) => s.goblins.find((g) => g.id === h.id)).filter(Boolean);
    const spots = gobs.map((g) => ({ x: cellX(g.pos), y: LANE_Y + 4, h: hits.find((h) => h.id === g.id) }));
    await Promise.all(spots.map((p, i) => sleep(i * 60).then(() => fly(E.color, p.x, p.y))));
    spots.forEach((p) => {
      const [sx, sy] = screenPos(p.x, p.y - 10);
      J.burst(sx, sy, E.color, p.h.kills ? 22 : 10);
      J.pop('-' + p.h.dmg + (p.h.mult > 1 ? '!' : ''), sx, sy - 10, p.h.mult > 1 ? '#fff' : '#ffd166');
      document.body.lastElementChild.classList.add('hitnum'); // 피해 숫자는 작게 (여러 개가 겹치지 않게)
    });
    if (hits.some((h) => h.mult > 1)) J.flash('#ffffff55');
    J.sfx(hits.some((h) => h.kills) ? 'coin' : 'hit'); J.buzz(20);
    const ev = L.shoot(s, idx, tgt);
    busy = false; afterTurn(ev, [idx]);
  }

  function doMerge() {
    const [i, j] = sel, m = L.previewMerge(s, i, j);
    const firstFind = !!m.recipe && !save.found.includes(m.recipe.id) && !s.recipes.includes(m.recipe.id);
    const ev = L.merge(s, i, j);
    const r = $('hand').getBoundingClientRect();
    if (m.kind === 'cancel') { J.sfx('error'); J.flash('#ff5d7355'); J.pop('상쇄…', r.left + r.width / 2, r.top, '#ff7a8a'); }
    else {
      J.sfx(m.kind === 'recipe' || m.spell.grade >= 3 ? 'win' : 'up'); J.flash(m.kind === 'wide' ? '#9be7ff55' : m.kind === 'recipe' ? '#ff9cf055' : '#ffe06655');
      J.burst(r.left + r.width / 2, r.top + 40, L.ELEMENTS[m.spell.el].color, 24);
      J.pop(m.label + '!', r.left + r.width / 2, r.top, m.kind === 'wide' ? '#9be7ff' : m.kind === 'recipe' ? '#ff9cf0' : '#ffe066');
      if (m.spell.grade >= L.MAX_GRADE) J.pop('⭐ 전설 완성! 쏘면 큰 연출', r.left + r.width / 2, r.top - 52, '#ffd166');
      if (m.spell.grade >= 1) J.pop(L.GRADES[m.spell.grade].name + ' 등급', r.left + r.width / 2, r.top - 26, L.GRADES[m.spell.grade].color);
    }
    if (firstFind) discover(m.recipe);
    afterTurn(ev, [i, j]);
  }

  // ✨ 조합식 처음 발견 연출: 화면 가운데 큰 글자 + 도감 칸 열리는 효과음
  let actx = null;
  function discoverSound() {
    if (localStorage.getItem('kit:muted') === '1') return;
    try {
      actx = actx || new (window.AudioContext || window.webkitAudioContext)();
      const t0 = actx.currentTime + 0.02;
      [523, 659, 784, 1047, 1319].forEach((f, k) => { // 위로 올라가는 반짝 음 + 열리는 '찰칵'
        const o = actx.createOscillator(), g = actx.createGain();
        o.type = 'triangle'; o.frequency.value = f;
        g.gain.setValueAtTime(0.0001, t0 + k * 0.08); g.gain.exponentialRampToValueAtTime(0.18, t0 + k * 0.08 + 0.02);
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + k * 0.08 + 0.32);
        o.connect(g); g.connect(actx.destination); o.start(t0 + k * 0.08); o.stop(t0 + k * 0.08 + 0.35);
      });
    } catch (e) { /* 소리 못 내도 진행 */ }
  }
  function discover(r) {
    const A = L.ELEMENTS[r.a], B = L.ELEMENTS[r.b], d = document.createElement('div');
    d.className = 'discover';
    d.innerHTML = `<div class="dbox"><small>📖 도감 칸이 열렸어요</small><b>✨ ${r.name} 발견!</b><span class="fm"><i style="background:${A.color}">${icon(r.a, '')}</i>＋<i style="background:${B.color}">${icon(r.b, '')}</i></span></div>`;
    document.body.appendChild(d);
    discoverSound(); J.buzz(60); J.burst(innerWidth / 2, innerHeight / 2, '#ff9cf0', 36);
    setTimeout(() => d.remove(), 1700);
  }

  function afterTurn(ev, born) {
    sel = []; tgt = 0;
    if (ev.bossHits) { J.shake($('lane')); J.sfx('lose'); J.buzz(80); J.flash('#ff2e4a66'); J.pop('👑 우두머리 공격! -' + ev.bossHits, innerWidth / 2, innerHeight * 0.3, '#ff8a8a'); }
    if (ev.leaked) { J.shake($('lane')); J.sfx('lose'); J.buzz(80); J.flash('#ff2e4a66'); }
    render(born);
    if (s.phase !== 'play') finish();
  }
  $('shootBtn').onclick = () => { if (sel.length === 1 && !busy) doShoot(); };
  $('mergeBtn').onclick = () => { if (sel.length === 2 && !busy) doMerge(); };

  // ---------- 시작 화면·해금 ----------
  function drawHomeArt() {
    const svg = $('homeArt'); svg.innerHTML = '';
    const defs = el('defs', {}, svg), gr = el('linearGradient', { id: 'hsky', x1: 0, y1: 0, x2: 0, y2: 1 }, defs);
    el('stop', { offset: 0, 'stop-color': '#1d2f66' }, gr); el('stop', { offset: 1, 'stop-color': '#5a7fc0' }, gr);
    el('rect', { width: 360, height: 110, fill: 'url(#hsky)' }, svg);
    el('circle', { cx: 300, cy: 24, r: 11, fill: '#ffd98a' }, svg);
    el('path', { d: 'M0 70 Q70 46 150 66 T360 62 V110 H0Z', fill: '#1f4a45' }, svg);
    el('path', { d: 'M0 86 Q90 66 190 84 T360 80 V110 H0Z', fill: '#2a6a58' }, svg);
    el('rect', { x: 14, y: 36, width: 38, height: 62, rx: 5, fill: '#6f5638' }, svg);
    el('path', { d: 'M20 98 V72 Q33 50 46 72 V98Z', fill: '#2d1e10' }, svg);
    ['fire', 'grass', 'water', 'thunder'].forEach((id, i) => {
      const x = 112 + i * 58, c = L.ELEMENTS[id].color, g = el('g', { transform: `translate(${x} 70)` }, svg);
      el('ellipse', { cx: 0, cy: 14, rx: 13, ry: 3, fill: '#0005' }, g);
      el('path', { d: 'M-13 14 Q-15 -12 0 -12 Q15 -12 13 14Z', fill: c, stroke: '#0003', 'stroke-width': 1.5 }, g);
      el('path', { d: 'M-8 -9 L-6 -20 L-2 -10Z M8 -9 L6 -20 L2 -10Z', fill: '#fff6d8' }, g);
      el('circle', { cx: -4.5, cy: -1, r: 3, fill: '#fff' }, g); el('circle', { cx: 4.5, cy: -1, r: 3, fill: '#fff' }, g);
      el('circle', { cx: -4, cy: 0, r: 1.6, fill: '#10152a' }, g); el('circle', { cx: 4, cy: 0, r: 1.6, fill: '#10152a' }, g);
    });
  }

  function renderHome() {
    $('coins').textContent = save.coins;
    drawHomeArt();
    $('record').innerHTML = `<span>🏅 최고 처치<b>${save.best}</b></span><span>🛡 무피해 클리어<b>${save.perfect}회</b></span><span>💎 최고 등급<b style="color:${L.GRADES[save.topGrade].color}">${L.GRADES[save.topGrade].name}</b></span>`;
    $('goals').innerHTML = [
      [save.perfect > 0, '문 하트를 하나도 안 잃고 클리어'],
      [save.topGrade >= L.MAX_GRADE, '전설 등급 주문 만들기'],
      [save.found.length >= L.RECIPES.length, `조합식 ${L.RECIPES.length}개 모두 찾기 (${save.found.length}/${L.RECIPES.length})`],
    ].map(([ok, tx]) => `<li class="${ok ? 'done' : ''}">${ok ? '✅' : '⬜'} ${tx}</li>`).join('');
    $('book').innerHTML = L.RECIPES.map((r) => {
      const ok = save.found.includes(r.id), A = L.ELEMENTS[r.a], B = L.ELEMENTS[r.b];
      return `<div class="rc ${ok ? 'on' : ''}"><span class="fm"><i style="background:${A.color}">${icon(r.a, '')}</i>＋<i style="background:${B.color}">${icon(r.b, '')}</i></span><b>${ok ? r.name : '???'}</b><small>${ok ? '위력↑ 범위↑ 승급' : (save.spells.includes(r.a) && save.spells.includes(r.b) ? '아직 못 찾음' : '주문 해금 필요')}</small></div>`;
    }).join('');
    const maps = $('maps'); maps.innerHTML = '';
    Object.entries(L.MAPS).forEach(([id, m]) => {
      const b = document.createElement('button'), have = save.maps.includes(id);
      b.className = id === mapId ? 'on' : '';
      b.disabled = !have; b.innerHTML = (have ? m.name : '🔒 ' + m.name) + `<small>${have ? '코인 ×' + m.coinMult : m.cost + ' 코인으로 해금'}</small>`;
      b.onclick = () => { mapId = id; J.sfx('tap'); renderHome(); };
      maps.appendChild(b);
    });
    $('legend').innerHTML = save.spells.map((id) => `<span style="color:${L.ELEMENTS[id].color}">${icon(id, '')}${L.ELEMENTS[id].name}</span>`).join('');
    const shop = $('shop'); shop.innerHTML = '';
    const row = (iconId, label, sub, cost, kind, id, have) => {
      const d = document.createElement('div'); d.className = 'item';
      d.style.setProperty('--c', iconId ? L.ELEMENTS[iconId].color : '#ffffff30');
      d.innerHTML = `<span class="nm">${iconId ? icon(iconId, '') : '🗺'}<span>${label}<small>${sub}</small></span></span>`;
      const b = document.createElement('button');
      b.textContent = have ? '보유' : cost + ' 코인';
      b.disabled = have || save.coins < cost;
      b.onclick = () => { if (L.buy(save, kind, id)) { persist(); J.sfx('coin'); J.pop('구매!', null, null, '#ffd166'); renderHome(); } };
      d.appendChild(b); shop.appendChild(d);
    };
    Object.entries(L.SPELL_COST).forEach(([id, c]) => row(id, '새 주문: ' + L.ELEMENTS[id].name, '반대: ' + L.ELEMENTS[L.COUNTER[id]].name, c, 'spell', id, save.spells.includes(id)));
    Object.entries(L.MAPS).forEach(([id, m]) => { if (m.cost) row(null, '새 지도: ' + m.name, `짧은 길 · 단단한 도깨비 · 코인 ×${m.coinMult}`, m.cost, 'map', id, save.maps.includes(id)); });
  }

  function show(which) { ['home', 'game', 'end'].forEach((k) => { $(k).hidden = k !== which; }); }

  function finish() {
    const res = L.applyResult(save, s), c = res.coins; persist();
    const won = s.phase === 'won', stars = won ? (s.hearts >= s.P.hearts ? 3 : s.hearts >= 3 ? 2 : 1) : 0;
    $('endStars').textContent = won ? '★'.repeat(stars) + '☆'.repeat(3 - stars) : '';
    $('endStars').style.color = '#ffd166';
    $('endTitle').textContent = won ? '🏆 문을 지켰어요!' : '💥 문이 뚫렸어요';
    $('endText').textContent = `${s.turn}턴 · 처치 ${s.kills}마리 · 합성 ${s.merges}번 · 코인 +${c}`;
    const bits = [];
    if (res.newBest) bits.push('🏅 최고 처치 기록!');
    if (res.perfect) bits.push('🛡 무피해 클리어!');
    if (res.newFound.length) bits.push('✨ 새 조합식: ' + res.newFound.map((id) => L.RECIPES.find((r) => r.id === id).name).join(', '));
    if (res.newTop) bits.push('💎 최고 등급 ' + L.GRADES[s.topGrade].name);
    $('endNew').innerHTML = bits.map((b) => `<div>${b}</div>`).join('');
    J.sfx(won ? 'win' : 'lose');
    setTimeout(() => { show('end'); if (won) J.burst(innerWidth / 2, innerHeight / 3, '#ffd166', 40); }, 700);
  }

  $('start').onclick = () => {
    J.sfx('up');
    s = L.newRun(P, (Math.random() * 2 ** 31) | 0, { pool: save.spells, map: mapId });
    sel = []; tgt = 0; busy = false; show('game'); render([0, 1, 2, 3, 4]);
  };
  $('watchBot').onclick = () => { location.search = '?bot'; };
  $('again').onclick = () => { renderHome(); show('home'); };
  $('snd').onclick = () => { $('snd').textContent = J.mute() ? '🔇' : '🔊'; };

  // 🤖 봇 플레이 다시보기 (?bot): 밸런스 봇과 같은 판단으로 진짜 버튼을 누름
  let plan = null, botNote = '';
  window.GameBot = {
    next() {
      const B = window.SpellDefenseSim;
      if (!B || !P) return 'wait';
      if (!$('home').hidden) { botNote = '새 판 시작'; return $('start'); }
      if (!s || busy) return 'wait';
      if (s.phase !== 'play') {
        botNote = s.phase === 'won' ? `🏆 봇이 ${s.turn}턴 만에 문을 지켰어요 (하트 ${s.hearts})` : `💥 봇이 ${s.turn}턴에 뚫렸어요 (처치 ${s.kills})`;
        return null;
      }
      if (!plan || !sel.length) plan = B.choose(s, 3);
      const want = plan.merge ? [plan.merge.i, plan.merge.j] : [plan.shoot];
      const hand = document.querySelectorAll('#hand .sp');
      const extra = sel.find((i) => !want.includes(i));
      if (extra !== undefined) { botNote = '고른 걸 바꿔요'; return hand[extra]; }
      const miss = want.find((i) => !sel.includes(i));
      if (miss !== undefined) {
        const sp = s.hand[miss];
        botNote = plan.merge ? `멀리 있으니 합성해서 강하게 (${L.ELEMENTS[sp.el].name} ${sp.power})` : `가까운 도깨비에게 ${L.ELEMENTS[sp.el].name} ${sp.power} 쏘기`;
        return hand[miss];
      }
      const btn = plan.merge ? $('mergeBtn') : $('shootBtn');
      plan = null;
      return btn;
    },
    say: () => botNote,
    restart() { renderHome(); show('home'); },
  };

  (async function init() {
    save = loadSave();
    $('snd').textContent = (localStorage.getItem('kit:muted') === '1') ? '🔇' : '🔊';
    const res = await fetch('balance.json', { cache: 'no-store' });
    P = L.paramsFrom(await res.json());
    renderHome(); show('home');
  })();
})();
