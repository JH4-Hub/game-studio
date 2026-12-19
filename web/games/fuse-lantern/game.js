// 도화선 등불 — 화면·입력·연출. 규칙은 logic.js, 수치는 balance.json
(function () {
  'use strict';
  const L = window.FuseLanternLogic, J = window.Juice;
  const $ = (id) => document.getElementById(id);
  const NS = 'http://www.w3.org/2000/svg';
  const board = $('board'), etas = $('etas');
  const todayStr = () => new Date().toISOString().slice(0, 10);
  const seedOf = (str) => { let h = 7; for (const c of str) h = (h * 31 + c.charCodeAt(0)) | 0; return h >>> 0; };
  let P, s, daily = false, running = false, last = 0, token = 0, ev = {}, finger = null, tagTimer = 0, pending = 0, orig = null, replay = false, afterAct = null;

  const best = () => J.load(daily ? 'dbest:' + todayStr() : 'best', 0);
  const mk = (tag, attrs, parent) => {
    const el = document.createElementNS(NS, tag);
    for (const k in attrs) el.setAttribute(k, attrs[k]);
    (parent || board).appendChild(el); return el;
  };
  function screenOf(x, y) {
    const p = board.createSVGPoint(); p.x = x; p.y = y;
    const m = p.matrixTransform(board.getScreenCTM());
    return [m.x, m.y];
  }

  function fillTexts() {
    $('sTitle').textContent = T('title'); $('sSub').textContent = T('sub');
    $('sRules').innerHTML = [T('rule1'), T('rule2'), T('rule3')].map((x) => `<div>${x}</div>`).join('');
    $('goBtn').textContent = T('start'); $('dailyBtn').textContent = T('daily');
    $('againBtn').textContent = T('again'); $('moreBtn').textContent = T('moreBtn'); $('dAgainBtn').textContent = T('dailyAgain');
    $('rulesT').textContent = T('rulesTitle'); $('rulesB').textContent = T('rulesBody');
    $('sBest').textContent = [T('bestLine', J.load('best', 0)), T('bestLv', J.load('bestLv', 0)), T('dailyBest', J.load('dbest:' + todayStr(), 0)), T('streak', streakInfo().n)].filter(Boolean).join(' · ');
    syncMute();
  }
  function streakInfo() {
    const r = J.load('streak', { last: '', n: 0 });
    const day = (d) => Math.round(Date.parse(d) / 864e5);
    const gap = r.last ? day(todayStr()) - day(r.last) : 99;
    return { n: gap <= 1 ? r.n : 0, today: gap === 0 };
  }
  function markDaily() {
    const i = streakInfo(); if (i.today) return;
    J.save('streak', { last: todayStr(), n: i.n + 1 });
  }
  let shareText = '';
  $('copyBtn').onclick = async () => {
    let ok = false;
    try { await navigator.clipboard.writeText(shareText); ok = true; } catch (e) {
      try { const ta = document.createElement('textarea'); ta.value = shareText; document.body.appendChild(ta); ta.select(); ok = document.execCommand('copy'); ta.remove(); } catch (e2) {}
    }
    $('copyBtn').textContent = T(ok ? 'copied' : 'copyFail');
  };
  function syncMute() { const m = localStorage.getItem('kit:muted') === '1'; $('mute').textContent = T('mute', m); }
  $('mute').onclick = () => { J.mute(); syncMute(); };

  function tag(text, ms) {
    $('tag').textContent = text; clearTimeout(tagTimer);
    if (ms) tagTimer = setTimeout(() => { if ($('tag').textContent === text) $('tag').textContent = ''; }, ms);
  }

  // ── 판 그리기 ──
  // 글자(남은 초·가위 표시)는 HTML 층에 둔다: 휴대폰에서도 읽히는 크기
  const label = (cls, x, y, text) => {
    const el = document.createElement('span'); el.className = cls; el.hidden = true;
    el.style.left = x + '%'; el.style.top = (y / 134 * 100) + '%'; if (text) el.textContent = text;
    etas.appendChild(el); return el;
  };
  function build() {
    board.innerHTML = ''; etas.innerHTML = ''; ev = { edges: [], nodes: [] };
    clearFinger();
    ev.wind = L.windOn(s) ? label('wind', 50, 6) : null;
    const N = s.nodes, E = s.edges;
    // 남은 초 숫자는 심지의 바깥쪽에 둔다 (가지끼리 숫자가 겹치지 않게)
    const cx0 = N.reduce((a, n) => a + n.x, 0) / N.length, cy0 = N.reduce((a, n) => a + n.y, 0) / N.length;
    E.forEach((e) => {
      const A = N[e.a], B = N[e.b];
      const g = {};
      g.rope = mk('line', { class: 'rope' + (e.slow ? ' slow' : '') + (e.loop ? ' loop' : ''), x1: A.x, y1: A.y, x2: B.x, y2: B.y });
      g.cutline = mk('line', { class: 'cutline', x1: A.x, y1: A.y, x2: B.x, y2: B.y, visibility: 'hidden' });
      g.burnt = mk('line', { class: 'burnt', x1: A.x, y1: A.y, x2: A.x, y2: A.y });
      if (e.slow) g.knot = mk('circle', { class: 'knot', cx: (A.x + B.x) / 2, cy: (A.y + B.y) / 2, r: 2.2 });
      g.cdot = mk('circle', { class: 'cdot', cx: (A.x + B.x) / 2, cy: (A.y + B.y) / 2, r: 2, visibility: 'hidden' });
      g.scissor = label('sc', (A.x + B.x) / 2, (A.y + B.y) / 2, '✂');
      const mx = (A.x + B.x) / 2, my = (A.y + B.y) / 2, len = Math.hypot(B.x - A.x, B.y - A.y) || 1;
      let nx = -(B.y - A.y) / len, ny = (B.x - A.x) / len;
      if (nx * (mx - cx0) + ny * (my - cy0) < 0) { nx = -nx; ny = -ny; }
      g.eta = label('eta', mx + nx * 9, my + ny * 9);
      g.spark = mk('circle', { class: 'spark', cx: A.x, cy: A.y, r: 2.4, visibility: 'hidden' });
      g.tgt = mk('line', { class: 'tgt', x1: A.x, y1: A.y, x2: B.x, y2: B.y });
      if (!e.trunk) {
        g.hit = mk('line', { class: 'hit', x1: A.x, y1: A.y, x2: B.x, y2: B.y });
        g.hit.addEventListener('pointerdown', (evt) => { evt.preventDefault(); tapEdge(e.id); });
      }
      ev.edges[e.id] = g;
    });
    N.forEach((n) => {
      const g = mk('g', { transform: `translate(${n.x} ${n.y})` });
      if (n.kind === 'root') { g.setAttribute('class', 'rootg'); mk('circle', { class: 'root', r: 3.2 }, g); }
      else if (n.kind === 'fork') mk('circle', { class: 'fk', r: 1.9 }, g);
      else if (n.kind === 'lantern') {
        g.setAttribute('class', 'lan');
        mk('circle', { class: 'halo', r: 9 }, g);
        mk('image', { href: 'art/lantern.svg', x: -8.5, y: -10.5, width: 17, height: 21.25, class: 'art' }, g);
      } else {
        g.setAttribute('class', 'cr');
        mk('circle', { class: 'boomfx', r: 6 }, g);
        mk('image', { href: 'art/cracker.svg', x: -7, y: -10.5, width: 14, height: 21, class: 'art' }, g);
      }
      ev.nodes[n.id] = g;
    });
    // 첫 판 손가락 안내: 끊어야 할 심지 위
    if (s.level === 1 && s.cleared === 0) {
      const id = L.targets(s)[0];
      if (id != null) {
        ev.hintEdge = id;
        const A = s.nodes[s.edges[id].a], B = s.nodes[s.edges[id].b];
        finger = document.createElement('div'); finger.className = 'finger'; finger.innerHTML = '<span>👆</span>';
        const [x, y] = screenOf((A.x + B.x) / 2, (A.y + B.y) / 2);
        // 손가락은 두 가지 사이 빈칸(가지 모인 쪽 안쪽)에 두고 심지를 가리킨다 — 바깥 남은 초 숫자를 가리지 않게
        const [cx, cy] = screenOf(cx0, cy0);
        const dx = cx - x, dy = cy - y, d = Math.hypot(dx, dy) || 1, ux = dx / d, uy = dy / d;
        const fx = x + ux * 26, fy = y + uy * 26;
        finger.style.left = (fx - 15) + 'px'; finger.style.top = (fy - 15) + 'px';
        // 위쪽(손가락 끝)이 심지 쪽을 향하도록 회전
        finger.style.transform = `rotate(${Math.atan2(-ux, uy) * 180 / Math.PI}deg)`;
        document.body.appendChild(finger);
        ev.edges[id].tgt.style.opacity = '';
        tag(T('firstHint'));
      }
    }
    hud();
  }
  function clearFinger() { if (finger) { finger.remove(); finger = null; } }

  function hud() {
    if (replay) return;
    $('lvl').textContent = s.level > P.maxLevels ? T('levelEnd', s.level) : T('level', s.level, P.maxLevels);
    $('lamps').textContent = T('lamps', s.litCount, s.lanterns);
    $('hearts').textContent = T('hearts', s.hearts, P.hearts);
    $('cuts').textContent = T('cuts', s.cuts, P.maxCuts); $('cutsMax').textContent = T('cutsMax', P.maxCuts);
  }

  function paint() {
    s.edges.forEach((e) => {
      const g = ev.edges[e.id], A = s.nodes[e.a], B = s.nodes[e.b];
      const f = e.len ? e.prog / e.len : 0;
      const x = A.x + (B.x - A.x) * f, y = A.y + (B.y - A.y) * f;
      g.burnt.setAttribute('x2', x); g.burnt.setAttribute('y2', y);
      const burning = !e.cut && !e.done && e.prog > 0;
      g.spark.setAttribute('visibility', burning ? 'visible' : 'hidden');
      if (burning) { g.spark.setAttribute('cx', x); g.spark.setAttribute('cy', y); g.spark.setAttribute('r', 2.2 + Math.random() * 1); }
      const et = (!e.cut && !e.done && e.prog === 0 && !e.trunk && s.phase === 'play') ? L.eta(s, e.id) : Infinity;
      if (isFinite(et)) { g.eta.hidden = false; g.eta.textContent = T('eta', et); } else g.eta.hidden = true;
      const can = s.phase === 'play' && L.canCut(s, e);
      g.cdot.setAttribute('visibility', can && s.t >= 0 ? 'visible' : 'hidden');
      g.rope.classList.toggle('gone', !e.cut && !e.trunk && !can && s.phase === 'play' && (e.prog > 0 || e.done || s.nodes[e.a].lit));
      if (e.cut) { g.rope.setAttribute('visibility', 'hidden'); g.burnt.setAttribute('visibility', 'hidden'); g.cutline.setAttribute('visibility', 'visible'); g.scissor.hidden = false; }
    });
    if (ev.wind) { const d = L.windDir(s); ev.wind.hidden = s.phase !== 'play'; ev.wind.textContent = s.t < s.delay ? T('windSoon') : T(d < 0 ? 'windL' : 'windR', Math.ceil(L.windLeft(s))); ev.wind.classList.toggle('soon', s.t >= s.delay && L.windLeft(s) < 1); }
    const ub = $('undoBtn'); ub.textContent = T('undo', s.undoLeft); ub.disabled = !L.canUndo(s);
    // 불씨는 불이 붙기 전까지 깜빡
    const root = ev.nodes[0]; if (root) root.setAttribute('opacity', s.t < s.delay ? (0.6 + 0.4 * Math.sin(s.t * 12)).toFixed(2) : '1');
  }

  function tapEdge(id) {
    if (!running || s.phase !== 'play') return;
    const r = L.cut(s, id);
    const g = ev.edges[id];
    const mid = screenOf((s.nodes[s.edges[id].a].x + s.nodes[s.edges[id].b].x) / 2, (s.nodes[s.edges[id].a].y + s.nodes[s.edges[id].b].y) / 2);
    if (r.ok) {
      J.sfx('hit'); J.buzz && J.buzz(20); J.burst(mid[0], mid[1], '#ffd166', 10); J.pop(T('cutNice'), mid[0], mid[1] - 10, '#fff');
      clearFinger(); if (ev.hintEdge != null) { ev.edges[ev.hintEdge].tgt.style.opacity = '0'; ev.hintEdge = null; }
      tag('');
    } else {
      J.sfx('error'); g.rope.classList.remove('nope'); void g.rope.getBoundingClientRect(); g.rope.classList.add('nope');
      tag(r.reason === 'nocuts' ? T('noCuts') : T('late'), 1200);
    }
    hud();
  }

  $('undoBtn').onclick = () => {
    if (!running) return;
    const r = L.undo(s);
    if (r.ok) {
      const g = ev.edges[r.edge];
      g.rope.setAttribute('visibility', 'visible'); g.burnt.setAttribute('visibility', 'visible'); g.cutline.setAttribute('visibility', 'hidden'); g.scissor.hidden = true;
      J.sfx('tap'); tag(T('undoDone'), 1200); hud();
    }
  };

  function handleEvents() {
    const evs = s.events; s.events = [];
    for (const e of evs) {
      if (e.type === 'lantern') {
        const n = s.nodes[e.node]; ev.nodes[e.node].classList.add('lit');
        const [x, y] = screenOf(n.x, n.y);
        J.sfx('coin'); J.burst(x, y, '#ffd166', 16); J.pop(s.cuts >= P.maxCuts ? T('lanternMax') : T('lantern'), x, y - 14, '#ffd166');
      } else if (e.type === 'cracker') {
        const n = s.nodes[e.node]; ev.nodes[e.node].classList.add('boom');
        const [x, y] = screenOf(n.x, n.y);
        J.sfx('lose'); J.shake($('board')); J.flash('#ff4d4d55'); J.burst(x, y, '#ff6b3d', 20); J.pop(T('boom'), x, y - 14, '#ff6b6b'); J.buzz && J.buzz(80);
      } else if (e.type === 'bonus') { if (e.bonus > 0) J.pop(T('scissorBonus', e.bonus), innerWidth / 2, innerHeight / 3, '#ffd166'); }
      else if (e.type === 'fork') J.sfx('tap');
      else if (replay) { if (e.type === 'failed' || e.type === 'over' || e.type === 'cleared') endReplay(); }
      else if (e.type === 'failed' || e.type === 'over') {
        J.sfx('error'); startReplay(e.type);
      }
      else if (e.type === 'cleared') {
        const my = ++token;
        if (e.type === 'cleared') {
          // 큰 성공 연출: 켜진 등불 순서대로 빛이 번짐 (좌→우)
          const lamps = s.nodes.filter((n) => n.kind === 'lantern').sort((a, b) => a.x - b.x).map((n) => screenOf(n.x, n.y));
          lamps.forEach(([x, y], i) => setTimeout(() => { J.burst(x, y, '#ffd166', 14); J.sfx('coin'); }, 120 * i));
          J.flash('#ffd16633');
          J.sfx('win'); tag((s.hearts === P.hearts ? T('perfect') : T('clear')) + (s.phase === 'cleared' ? ' · ' + T('nextPeek', L.peek(s)) : '')); }
        setTimeout(() => { if (my === token && running) { L.next(s); build(); } }, 1100);
      } else if (e.type === 'won') {
        running = false; setTimeout(showEnd, 900);
      }
    }
    hud();
  }

  function loop(t) {
    if (!running) return;
    const dt = Math.min(0.05, (t - last) / 1000 || 0); last = t;
    const before = s.t < s.delay;
    if (replay) { if (s.phase === 'play') { L.replayStep(s, dt); L.replayStep(s, dt); } }
    else if (s.phase === 'play') {
      L.update(s, dt);
      if (s.t < s.delay) tag(T('wait', Math.ceil(s.delay - s.t)));
      else if (before) { tag(ev.hintEdge != null ? T('firstHint2') : T('go'), 1000); J.sfx('whoosh'); }
    }
    paint(); handleEvents();
    requestAnimationFrame(loop);
  }

  // ── 실패 다시 보기: 2배속 재생 → 붉게 표시 → 같은 심지로 다시 ──
  function setAfter(text, fn) {
    afterAct = fn; $('afterBtn').textContent = text; $('afterBtn').hidden = false; $('undoCard').hidden = true;
  }
  function startReplay(kind) {
    orig = s; replay = true; ++token;
    s = L.replayStart(orig); build(); orig.kind = kind;
    tag(T('replaying'));
    setAfter(T('skip'), () => { let n = 0; while (s.phase === 'play' && n++ < 20000) L.replayStep(s, 0.025); paint(); endReplay(); });
  }
  function endReplay() {
    if (!replay) return;
    replay = false;
    const bad = L.badEdges(s);
    bad.forEach((id) => { ev.edges[id].burnt.classList.add('bad'); ev.edges[id].burnt.setAttribute('visibility', 'visible'); });
    const lost = orig.kind === 'over';
    const lamps = s.nodes.filter((n) => n.kind === 'lantern' && !n.lit).length;
    tag(bad.length ? T('replayBad') : T('replayLamp', lamps));
    s = orig; hudSafe();
    const my = ++token;
    setAfter(T(lost ? 'seeResult' : 'retryBtn'), () => {
      if (my !== token) return;
      $('afterBtn').hidden = true; $('undoCard').hidden = false; afterAct = null;
      if (lost) { running = false; showEnd(); } else { L.next(s); build(); tag(''); }
    });
  }
  function hudSafe() { $('hearts').textContent = T('hearts', s.hearts, P.hearts); $('lamps').textContent = T('lamps', s.litCount, s.lanterns); $('lvl').textContent = s.level > P.maxLevels ? T('levelEnd', s.level) : T('level', s.level, P.maxLevels); $('cuts').textContent = T('cuts', s.cuts, P.maxCuts); }
  $('afterBtn').onclick = () => { if (afterAct) afterAct(); };

  function showEnd() {
    const sc = L.score(s), key = daily ? 'dbest:' + todayStr() : 'best', prev = J.load(key, 0);
    const win = s.phase === 'won';
    $('eTitle').textContent = T(win ? 'endWin' : 'endLose'); $('eScore').textContent = T('endScore', sc);
    $('eLine').textContent = s.endless ? T('endLineMore', s.cleared) : T('endLine', s.cleared, P.maxLevels);
    $('moreBtn').hidden = !win;
    if (sc > prev) { J.save(key, sc); $('eBest').textContent = prev > 0 ? T('newBest') : ''; }
    else $('eBest').textContent = T('nearBest', prev - sc);
    const lk = daily ? 'dbestLv:' + todayStr() : 'bestLv', pl = J.load(lk, 0);
    if (s.cleared > pl) { J.save(lk, s.cleared); if (pl > 0) $('eBest').textContent += ' ' + T('newBestLv'); }
    $('eLine').textContent += ' · ' + T('bestLvLine', Math.max(pl, s.cleared));
    if (daily) markDaily();
    shareText = T('shareLine', s.cleared, sc, s.hearts, daily);
    $('copyBtn').textContent = T('copy');
    $('endOv').hidden = false; clearFinger();
  }

  async function begin(isDaily) {
    daily = isDaily;
    if (!P) { const res = await fetch('balance.json', { cache: 'no-store' }); P = L.paramsFrom(await res.json()); }
    $('startOv').hidden = true; $('endOv').hidden = true;
    s = L.newRun(P, isDaily ? seedOf(todayStr()) : (Math.random() * 2 ** 31) | 0);
    token++; replay = false; afterAct = null; $('afterBtn').hidden = true; $('undoCard').hidden = false;
    running = true; last = performance.now(); tag('');
    build(); requestAnimationFrame(loop);
  }
  $('moreBtn').onclick = () => {
    if (!L.continueRun(s)) return;
    $('endOv').hidden = true; token++; running = true; last = performance.now(); tag(T('moreGo', s.level), 2500);
    build(); requestAnimationFrame(loop);
  };
  $('goBtn').onclick = () => begin(false);
  $('dailyBtn').onclick = () => begin(true);
  $('againBtn').onclick = () => begin(false);
  $('dAgainBtn').onclick = () => begin(true);
  fillTexts();
})();
