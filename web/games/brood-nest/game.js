// 품는 둥지 — 화면·입력·연출. 규칙은 logic.js, 수치는 balance.json
(function () {
  'use strict';
  const L = window.BroodNestLogic, $ = (id) => document.getElementById(id);
  const NS = 'http://www.w3.org/2000/svg';
  // 단계색 = 새 이름의 색 (art.md): 파랑새 4단계 파랑, 불새 6단계 붉음
  const COL = ['', '#ffe9a8', '#ffd166', '#ff9f68', '#5aa9ff', '#b07cff', '#ff4f5e'];
  let P, s, sel = null, busy = false, best = Juice.load('best', 0), dex = Juice.load('dex', {}), seen = Juice.load('seen', false);

  const el = (n, a, p) => { const e = document.createElementNS(NS, n); for (const k in a) e.setAttribute(k, a[k]); if (p) p.appendChild(e); return e; };
  const dexCount = () => Object.keys(dex).length;

  $('tTitle').textContent = T('title'); $('tSub').textContent = T('sub'); $('startBtn').textContent = T('start');
  $('againBtn').textContent = T('again'); $('rulesTitle').textContent = T('more'); document.title = T('title');
  $('nowLab').textContent = T('now'); $('nextLab').textContent = T('next');

  // 알 그림: 단계마다 색·크기·무늬가 다른 코드 그림
  function drawEgg(g, lv, t, cx, cy, r, cls) {
    const grp = el('g', { class: 'egg ' + (cls || '') }, g);
    el('ellipse', { cx, cy: cy + r * 0.95, rx: r * 0.8, ry: r * 0.18, fill: '#0004' }, grp);
    el('ellipse', { class: 'shell', cx, cy, rx: r * 0.82, ry: r, fill: COL[lv], stroke: '#0003', 'stroke-width': 2 }, grp);
    for (let i = 0; i < lv; i++) { // 단계 = 점무늬 개수
      el('circle', { cx: cx + (i - (lv - 1) / 2) * r * 0.22, cy: cy - r * 0.55 + (i % 2) * r * 0.1, r: r * 0.07, fill: '#0004' }, grp);
    }
    el('ellipse', { cx: cx - r * 0.3, cy: cy - r * 0.5, rx: r * 0.2, ry: r * 0.12, fill: '#fff', opacity: '.5', transform: `rotate(-25 ${cx - r * 0.3} ${cy - r * 0.5})` }, grp); // 광택 반점
    if (t != null) { const tx = el('text', { x: cx, y: cy + r * 0.1, 'font-size': r * 0.9, fill: t <= 1 ? '#c1121f' : '#2a1a10' }, grp); tx.textContent = t; }
    return grp;
  }

  function drawPreview(svg, lv) { svg.innerHTML = ''; drawEgg(svg, lv, null, 32, 32, 22); }

  const CELL = 76, OFF = 8;
  const pos = (i) => ({ x: OFF + (i % s.size) * CELL + CELL / 2, y: OFF + Math.floor(i / s.size) * CELL + CELL / 2 });

  function render(popCells) {
    const svg = $('nest'); svg.innerHTML = '';
    const urg = new Set(L.urgent(s));
    const cands = sel != null ? new Set(L.mergePartners(s, sel)) : new Set();
    s.cells.forEach((c, i) => {
      const { x, y } = pos(i);
      const g = el('g', { class: 'cell' }, svg);
      el('rect', { class: 'hole', x: x - 34, y: y - 34, width: 68, height: 68, rx: 18 }, g);
      if (c) {
        const eg = drawEgg(g, c.lv, c.t, x, y - 2, 25 + c.lv * 1.5, (popCells && popCells.includes(i) ? 'pop ' : '') + (urg.has(i) ? 'urgent' : ''));
        if (sel === i) el('rect', { class: 'ring-sel', x: x - 35, y: y - 35, width: 70, height: 70, rx: 18 }, g);
        else if (cands.has(i) || (sel == null && L.mergePartners(s, i).length)) el('rect', { class: 'ring-cand', x: x - 35, y: y - 35, width: 70, height: 70, rx: 18 }, g);
        void eg;
      }
      g.onclick = () => tap(i);
    });
    $('score').textContent = T('score', s.score); $('turn').textContent = T('turn', s.turn);
    $('best').textContent = best ? T('bestLine', best) : '';
    drawPreview($('nowEgg'), s.next); drawPreview($('nextEgg'), s.queue);
    renderDex();
    const u = urg.size;
    $('msg').textContent = sel != null ? T('mergeHint') : u ? T('urgentHint', u) : (L.emptyCells(s).length <= 3 ? T('fullWarn', L.emptyCells(s).length) : T('tapHint'));
    $('finger').hidden = true;
    if (!seen && s.turn === 0) { const p = pos(5); const w = svg.getBoundingClientRect(), wr = svg.parentNode.getBoundingClientRect(); const k = w.width / 320; const f = $('finger'); f.style.left = (w.left - wr.left + p.x * k - 14) + 'px'; f.style.top = (w.top - wr.top + p.y * k) + 'px'; f.hidden = false; }
  }

  function renderDex() {
    const d = $('dex'); d.innerHTML = '';
    for (let lv = 1; lv <= P.maxLv; lv++) {
      const i = document.createElement('i'); i.className = dex[lv] ? '' : 'no';
      if (dex[lv]) { const im = document.createElement('img'); im.src = `art/bird-${lv}.svg`; im.alt = ''; i.appendChild(im); }
      else i.textContent = '?';
      const sm = document.createElement('small'); sm.textContent = dex[lv] ? T('birds')[lv] : lv + '단계'; i.appendChild(sm);
      d.appendChild(i);
    }
  }

  function note(text) {
    const n = document.createElement('div'); n.className = 'big-note'; n.textContent = text;
    document.body.appendChild(n); setTimeout(() => n.remove(), 1300);
  }
  function screenPos(i) {
    const svg = $('nest').getBoundingClientRect(), k = svg.width / 320, p = pos(i);
    return [svg.left + p.x * k, svg.top + p.y * k];
  }

  function tap(i) {
    if (busy || s.phase !== 'play') return;
    const c = s.cells[i];
    if (!c) { // 빈칸: 알 놓기
      sel = null; seen = true; Juice.save('seen', true);
      const r = L.place(s, i); Juice.sfx('tap');
      for (const h of r.hatched) {
        const [x, y] = screenPos(h.cell);
        Juice.pop(T('hatched', h.pts), x, y, '#ffd166'); Juice.burst(x, y, COL[h.lv], 10 + h.lv * 4); Juice.sfx(h.lv >= 4 ? 'win' : 'coin');
        if (h.lv >= 4) Juice.flash('#ffd16655');
        if (!dex[h.lv]) { dex[h.lv] = 1; Juice.save('dex', dex); note(T('newBird', T('birds')[h.lv])); }
      }
      render([i].concat(r.extra));
      if (s.phase === 'over') finish();
      return;
    }
    if (sel === i) { sel = null; Juice.sfx('tap'); render(); return; }
    if (sel != null && L.canMerge(s, sel, i)) {
      const m = L.merge(s, sel, i); sel = null; Juice.sfx('up');
      const [x, y] = screenPos(i); Juice.pop(T('merged', m.lv), x, y, '#fff'); Juice.burst(x, y, COL[m.lv], 12);
      render([i]);
      if (s.phase === 'over') finish();
      return;
    }
    if (L.mergePartners(s, i).length) { sel = i; Juice.sfx('tap'); render(); }
    else { sel = null; Juice.sfx('error'); Juice.shake($('nest')); render(); }
  }

  function finish() {
    busy = true;
    const nb = s.score > best; if (nb) { best = s.score; Juice.save('best', best); }
    Juice.sfx('lose');
    setTimeout(() => {
      $('eTitle').textContent = T('endTitle'); $('eText').textContent = T('endText', s.score, s.turn);
      $('eBest').textContent = nb ? T('newBest') : '';
      $('eBig').textContent = s.bestHatch ? T('bigHatch', s.bestHatch) : '';
      $('eRegret').textContent = s.regret ? T('regret', s.regret) : T('noRegret');
      const cnt = {}; s.birds.forEach((lv) => { cnt[lv] = (cnt[lv] || 0) + 1; });
      $('eBirds').textContent = T('birdsLine', Object.keys(cnt).map((lv) => T('birdIcon')[lv] + '×' + cnt[lv]).join('  '));
      $('endBox').hidden = false; busy = false;
    }, 700);
  }

  async function init() {
    const res = await fetch('balance.json', { cache: 'no-store' });
    P = L.paramsFrom(await res.json());
    $('rules').textContent = T('rules', P.maxLv);
    $('tHint').textContent = T('startHint');
    $('bestLine').textContent = T('bestLine', best); $('dexLine').textContent = T('dexCount', dexCount(), P.maxLv);
    s = L.newRun(P, 1); render();
  }
  function start() {
    $('startBox').hidden = true; $('endBox').hidden = true; sel = null; busy = false;
    s = L.newRun(P, (Math.random() * 2 ** 31) | 0); render();
  }
  $('startBtn').onclick = start; $('againBtn').onclick = start;
  init();
})();
