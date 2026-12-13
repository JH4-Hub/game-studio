// 구슬 반지 — 화면·입력·연출. 규칙은 logic.js, 수치는 balance.json
(function () {
  'use strict';
  const L = window.BeadRingLogic;
  const $ = (id) => document.getElementById(id);
  const NS = 'http://www.w3.org/2000/svg';
  const COLORS = ['', '#8fe3a1', '#6ec6ff', '#ffd166', '#ff9f68', '#ff6b9d', '#c490ff', '#ffffff'];
  const STONE_C = '#8a8a9a';
  let P = null, s = null, daily = false, busy = false, eraseMode = false, shown = [], pops = {},
    best = Juice.load('best', 0), seenFirst = Juice.load('seen', false), dex = Juice.load('dex', {});

  // 글자 채우기
  $('tTitle').textContent = T('title'); $('tSub').textContent = T('sub');
  $('startBtn').textContent = T('start'); $('dailyBtn').textContent = T('daily'); $('dailyAgainBtn').textContent = T('dailyAgain');
  $('againBtn').textContent = T('again'); $('rulesTitle').textContent = T('more'); $('rTitle').textContent = T('rewardTitle');
  document.title = T('title');

  const dayKey = () => { const d = new Date(); return d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate(); };
  const dayBest = () => { const o = Juice.load('dayBest', null); return o && o.day === dayKey() ? o.score : 0; };
  // 오늘의 반지 연속 기록: 하루에 한 판 끝내면 +1, 하루 건너뛰면 1부터
  const dayNum = (k) => Math.round(Date.UTC(Math.floor(k / 10000), Math.floor(k / 100) % 100 - 1, k % 100) / 864e5);
  const streakNow = () => { const o = Juice.load('streak', null); return o && dayNum(dayKey()) - dayNum(o.last) <= 1 ? o.n : 0; };
  function bumpStreak() {
    const o = Juice.load('streak', null), k = dayKey();
    if (o && o.last === k) return;
    Juice.save('streak', { last: k, n: o && dayNum(k) - dayNum(o.last) === 1 ? o.n + 1 : 1 });
  }
  // 반지 테마: 모은 보석(누적)으로 하나씩 풀린다
  const THEMES = [
    { need: 0, name: 'themeNight', bg: 'radial-gradient(circle at 50% 45%, #2b2a5a, #14122e 75%)', c: '#7c78c8' },
    { need: 2, name: 'themeForest', bg: 'radial-gradient(circle at 50% 45%, #1f5a43, #0c2a20 75%)', c: '#6fd39a' },
    { need: 5, name: 'themeSunset', bg: 'radial-gradient(circle at 50% 45%, #6a2f4f, #2a1022 75%)', c: '#ff9f68' },
    { need: 9, name: 'themeSea', bg: 'radial-gradient(circle at 50% 45%, #1d4f7a, #08213a 75%)', c: '#6ec6ff' },
  ];
  let gemTotal = Juice.load('gemTotal', 0), themeIdx = Juice.load('theme', 0);
  if (!THEMES[themeIdx] || THEMES[themeIdx].need > gemTotal) themeIdx = 0;
  function applyTheme() { document.querySelector('.ringwrap').style.background = `url(art/bg-stars.svg) center/100% 100% no-repeat, ${THEMES[themeIdx].bg}`; }
  function showThemes() {
    const box = $('themes'); box.innerHTML = '';
    THEMES.forEach((th, i) => {
      const b = document.createElement('button'); const ok = th.need <= gemTotal;
      b.className = 'tbtn' + (i === themeIdx ? ' on' : '') + (ok ? '' : ' lock');
      b.style.background = ok ? th.c : '#ffffff22';
      b.textContent = ok ? '' : T('themeLock', th.need);
      b.title = T(th.name); b.disabled = !ok;
      b.onclick = () => { themeIdx = i; Juice.save('theme', i); Juice.sfx('tap'); applyTheme(); showThemes(); };
      box.appendChild(b);
    });
    $('gemTotal').textContent = T('gemTotal', gemTotal, T(THEMES[themeIdx].name));
  }
  function showStart() {
    showThemes(); applyTheme();
    $('tHint').textContent = T('startHint', P.gemSize);
    $('bestLine').textContent = T('bestLine', best);
    $('dexLine').textContent = T('dexCount', dexCount(null), P.gemSize);
    $('todayBest').textContent = T('todayBest', dayBest()) + (streakNow() > 0 ? ' · ' + T('streak', streakNow()) : '');
    $('rules').textContent = T('rules', P.gemSize, P.gemScore);
    $('startBox').hidden = false;
  }

  function el(tag, attrs, parent) {
    const e = document.createElementNS(NS, tag);
    for (const k in attrs) e.setAttribute(k, attrs[k]);
    if (parent) parent.appendChild(e);
    return e;
  }

  function pos(i, n, R) { const a = -Math.PI / 2 + (i / n) * Math.PI * 2; return [160 + R * Math.cos(a), 160 + R * Math.sin(a)]; }

  function bead(parent, v, x, y, r, popIt) {
    const g = el('g', { class: 'bead' + (popIt ? ' pop' : '') }, parent);
    if (v === L.STONE) { // 돌 구슬: 그림 파일 (art/stone.svg)
      el('image', { href: 'art/stone.svg', x: x - r, y: y - r, width: r * 2, height: r * 2 }, g);
      return g;
    }
    const c = COLORS[Math.min(v, 7)];
    el('circle', { cx: x, cy: y, r, fill: c, stroke: '#0006', 'stroke-width': 3 }, g);
    el('circle', { cx: x - r * 0.3, cy: y - r * 0.35, r: r * 0.25, fill: '#fff', opacity: 0.45 }, g);
    const t = el('text', { x, y: y + 1, 'font-size': Math.max(r * 1.1, 13) }, g);
    t.textContent = v;
    return g;
  }

  function draw(ring) {
    const svg = $('ring'); svg.innerHTML = ''; pvSlot = null;
    const n = ring.length, R = n > 12 ? 120 : 112;
    const r = Math.min(30, R * Math.sin(Math.PI / n) * 0.88);
    el('circle', { cx: 160, cy: 160, r: R, fill: 'none', stroke: '#ffffff1f', 'stroke-width': r * 2 + 8 }, svg);
    ring.forEach((v, i) => {
      const [x, y] = pos(i, n, R);
      if (v === 0) {
        const g = el('g', { class: 'slot' }, svg);
        el('circle', { class: 'hole', cx: x, cy: y, r }, g);
        el('circle', { cx: x, cy: y, r: r + 6, fill: 'transparent' }, g);
        // 마우스: 올리면 미리보기, 클릭하면 끼움 / 터치: 첫 탭 = 미리보기, 같은 칸 한 번 더 = 끼움
        g.addEventListener('pointerdown', (e) => {
          downType = e.pointerType; armed = e.pointerType !== 'mouse' && pvSlot === i;
          if (!armed) showPreview(i, e.pointerType !== 'mouse');
        });
        g.addEventListener('click', () => { if (downType === 'mouse' || armed) tapSlot(i); armed = false; });
        g.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') showPreview(i, false); });
        g.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse') clearPreview(); });
      } else {
        const g = bead(svg, v, x, y, r, pops[i]);
        g.style.cursor = eraseMode ? 'pointer' : 'default';
        g.addEventListener('click', () => tapBead(i));
      }
    });
    pops = {};
    // 가운데: 지금 구슬(큰 것) + 다음 구슬
    if (s && !s.over) {
      bead(svg, s.cur, 160, 150, 30, false);
      const t1 = el('text', { x: 160, y: 198, 'font-size': 14, fill: '#a9a6c9', 'text-anchor': 'middle' }, svg); t1.textContent = T('now');
      bead(svg, s.next2, 236, 128, 10, false);
      bead(svg, s.next, 206, 108, 14, false); const t2 = el('text', { x: 206, y: 138, 'font-size': 14, fill: '#a9a6c9', 'text-anchor': 'middle' }, svg); t2.textContent = T('next');
    }
    shown = ring.slice();
  }

  function dexCount(st) { let c = 0; for (let k = 1; k <= P.gemSize; k++) if ((st && st.made[k]) || dex[k]) c++; return c; }

  function gemProg() {
    const nx = THEMES.find((th) => th.need > gemTotal);
    $('gprog').textContent = nx ? T('nextTheme', gemTotal, nx.need) : T('allThemes');
  }

  function goalProg() {
    const g = s.goal;
    const cur = { size4: s.maxSize, size5: s.maxSize, chain3: s.bestChain, chain4: s.bestChain, crack: s.cracks }[g.id];
    return T('prog' + g.id[0].toUpperCase() + g.id.slice(1), Math.min(cur, g.n), g.n);
  }

  function hud() {
    gemProg();
    $('score').textContent = T('score', s.score);
    const gm = $('gems'); gm.textContent = '';
    const gi = document.createElement('img'); gi.src = 'art/icon-gem.svg'; gi.alt = ''; gi.className = 'gicon';
    gm.appendChild(gi); gm.appendChild(document.createTextNode(T('gems', s.gems)));
    $('best').textContent = best ? T('bestLine', best) : '';
    const gname = (g) => T('goal' + g.id[0].toUpperCase() + g.id.slice(1));
    const gn = gname(s.goal), gl = $('goalLine');
    if (s.turns === 0 && !s.goalHit) {
      gl.textContent = ''; gl.appendChild(document.createTextNode(T('pickGoal')));
      const row = document.createElement('div'); row.style.cssText = 'display:flex;gap:6px;justify-content:center;margin-top:4px';
      s.offers.forEach((g, k) => {
        const b = document.createElement('button'); b.className = 'btn erase' + (s.goal === g ? ' on' : '');
        b.textContent = '🎯 ' + gname(g);
        b.onclick = () => { if (L.chooseGoal(s, k)) { Juice.sfx('tap'); hud(); } };
        row.appendChild(b);
      });
      gl.appendChild(row);
    } else gl.textContent = s.goalHit ? T('goalOk', gn) : T('goalLine', gn, s.P.goalBonus == null ? 50 : s.P.goalBonus, goalProg());
    const tools = $('tools'); tools.innerHTML = '';
    if (L.canUndo(s) && !busy) {
      const u = document.createElement('button');
      u.className = 'btn erase'; u.textContent = T('undo');
      u.onclick = () => { if (busy || !L.undo(s)) return; eraseMode = false; Juice.sfx('whoosh'); render(); $('msg').textContent = T('undone'); };
      tools.appendChild(u);
    } else if (s.undoLeft <= 0) {
      const u = document.createElement('button');
      u.className = 'btn erase'; u.textContent = T('undoSpent'); u.disabled = true; u.style.opacity = '.5';
      tools.appendChild(u);
    }
    if (s.erasers > 0) {
      const b = document.createElement('button');
      b.className = 'btn erase' + (eraseMode ? ' on' : ''); b.textContent = T('erase', s.erasers);
      b.onclick = () => { eraseMode = !eraseMode; Juice.sfx('tap'); render(); };
      tools.appendChild(b);
    } else if (s.lowLeft > 0) tools.textContent = T('lowLeft', s.lowLeft);
    $('msg').textContent = eraseMode ? T('eraseOn') : '';
    const d = $('dex'); d.innerHTML = '';
    const lab = document.createElement('span'); lab.className = 'dexlab'; lab.textContent = T('dexCount', dexCount(s), P.gemSize); d.appendChild(lab);
    for (let k = 1; k <= P.gemSize; k++) {
      const i = document.createElement('i'); i.textContent = k;
      if (s.made[k] || dex[k]) i.style.background = COLORS[Math.min(k, 7)]; else i.className = 'no';
      d.appendChild(i);
    }
  }

  function render() {
    draw(s.ring); hud();
    const f = $('finger');
    if (!seenFirst && s.turns === 0 && !busy) {
      const i = s.ring.indexOf(0), n = s.ring.length;
      const [x, y] = pos(i, n, 112);
      f.style.left = (x / 320 * 100) + '%'; f.style.top = (y / 320 * 100 + 4) + '%'; f.style.marginLeft = '-20px'; f.hidden = false;
      $('msg').textContent = T('tapHint');
    } else f.hidden = true;
  }

  let pvSlot = null, downType = 'mouse', armed = false;
  function clearPreview() {
    pvSlot = null;
    const o = $('ring').querySelector('.pv'); if (o) o.remove();
    const pb = $('pvBtn'); if (pb) pb.remove();
    if (s && !busy && !eraseMode) $('msg').textContent = '';
  }
  function showPreview(i, touch) {
    if (busy || !s || s.over || s.reward || eraseMode || s.ring[i] !== 0) return;
    clearPreview();
    const pv = L.preview(s, i), svg = $('ring'), n = s.ring.length, R = n > 12 ? 120 : 112;
    const r = Math.min(30, R * Math.sin(Math.PI / n) * 0.88);
    const gp = el('g', { class: 'pv', 'pointer-events': 'none' }, svg);
    const [sx, sy] = pos(i, n, R);
    el('circle', { cx: sx, cy: sy, r: r + 3, fill: 'none', stroke: '#fff', 'stroke-width': 3, 'stroke-dasharray': '5 4' }, gp);
    if (pv && pv.from.length) {
      for (const j of pv.from) { const [x, y] = pos(j, n, R); el('circle', { cx: x, cy: y, r: r + 4, fill: 'none', stroke: '#ffd166', 'stroke-width': 4 }, gp); }
      $('msg').textContent = T('pvMerge', pv.size, pv.pts, pv.chain) + (pv.gem ? T('pvGem') : '');
    } else $('msg').textContent = T('pvNone');
    if (touch) {
      pvSlot = i; $('msg').textContent += T('pvAgain');
      const b = document.createElement('button'); b.id = 'pvBtn'; b.className = 'btn erase pvgo'; b.textContent = T('pvPlace');
      b.onclick = () => { const k = pvSlot; if (k != null) tapSlot(k); };
      $('tools').prepend(b);
    }
  }

  function bigNote(text) {
    const d = document.createElement('div'); d.className = 'big-note'; d.textContent = text;
    document.body.appendChild(d); setTimeout(() => d.remove(), 1300);
  }
  function screenXY(i, n) {
    const svg = $('ring').getBoundingClientRect(); const [x, y] = pos(i, n, 112);
    return [svg.left + x / 320 * svg.width, svg.top + y / 320 * svg.height];
  }

  async function tapSlot(i) {
    if (busy || !s || s.over || s.reward || eraseMode || s.ring[i] !== 0) return;
    busy = true; seenFirst = true; Juice.save('seen', true); $('finger').hidden = true;
    const ev = L.place(s, i);
    for (const e of ev) {
      const n = e.ring.length;
      if (e.type === 'place') { Juice.sfx('tap'); pops[e.at] = true; draw(e.ring); await wait(160); }
      else if (e.type === 'merge') {
        pops[e.at] = true; draw(e.ring); maxChain = Math.max(maxChain, e.chain);
        const [x, y] = screenXY(e.at, n);
        Juice.pop('+' + e.pts, x, y - 20, COLORS[Math.min(e.size, 7)]); Juice.burst(x, y, COLORS[Math.min(e.size, 7)], 8 + e.count * 3);
        Juice.sfx(e.chain > 1 ? 'up' : 'coin'); Juice.bump($('score'));
        $('score').textContent = T('score', s.score);
        if (e.chain > 1) { $('msg').textContent = T('chain', e.chain); Juice.shake($('ring')); }
        if (e.cracked.length) { $('msg').textContent = T('cracked'); Juice.shake($('ring')); Juice.sfx('hit'); }
        if (e.first && !dex[e.size] && e.size >= 4) { dex[e.size] = true; Juice.save('dex', dex); bigNote(T('newSize', e.size)); }
        else if (e.chain >= 2) bigNote(T('chain', e.chain));
        await wait(300);
      } else if (e.type === 'goal') {
        Juice.sfx('win'); Juice.flash('#ffd166'); bigNote(T('goalDone', e.pts)); $('score').textContent = T('score', s.score); await wait(500);
      } else if (e.type === 'late') {
        $('msg').textContent = T('late'); bigNote(T('late')); Juice.shake($('ring')); Juice.sfx('error');
      } else if (e.type === 'gem') {
        const before = THEMES.filter((th) => th.need <= gemTotal).length;
        gemTotal++; Juice.save('gemTotal', gemTotal); gemProg();
        const th = THEMES.filter((x) => x.need <= gemTotal);
        if (th.length > before) setTimeout(() => bigNote(T('themeNew', T(th[th.length - 1].name))), 900);
        draw(e.ring); Juice.sfx('win'); Juice.flash('#ffffff'); bigNote(T('gemMsg')); await wait(700);
      }
    }
    busy = false;
    afterTurn();
  }

  function tapBead(i) {
    if (busy || !eraseMode || !s || s.over || s.reward) return;
    if (L.erase(s, i)) { eraseMode = false; Juice.sfx('whoosh'); render(); afterTurn(); }
  }

  function afterTurn() {
    if (s.over) return finish();
    if (s.erasers === 0) eraseMode = false;
    render();
    if (s.reward) showReward();
  }

  function showReward() {
    const box = $('rcards'); box.innerHTML = '';
    L.rewards(s).forEach((r) => {
      const b = document.createElement('button'); b.className = 'btn wide';
      b.innerHTML = `${r.label}<small>${r.desc}</small>`;
      b.onclick = () => { L.takeReward(s, r.id); $('rewardBox').hidden = true; Juice.sfx('up'); afterTurn(); };
      box.appendChild(b);
    });
    $('rewardBox').hidden = false;
  }

  function finish() {
    render();
    Juice.sfx('lose');
    const isBest = s.score > best;
    const prev = best;
    if (isBest) { best = s.score; Juice.save('best', best); }
    if (daily) bumpStreak();
    if (daily && s.score > dayBest()) Juice.save('dayBest', { day: dayKey(), score: s.score });
    $('eTitle').textContent = T('endTitle');
    $('eText').textContent = T('endText', s.score, s.turns, s.gems);
    shareLine = T('share', s.score, maxChain, s.gems, s.bigHit);
    $('shareLine').textContent = shareLine; $('shareLine').style.whiteSpace = 'pre-line'; $('copyBtn').textContent = T('copy');
    $('eBest').textContent = isBest && prev > 0 ? T('newBest') : '';
    $('eGoal').textContent = T('goal', Math.max(best, s.score) + 10);
    setTimeout(() => { $('endBox').hidden = false; }, 600);
  }

  async function start(isDaily) {
    daily = !!isDaily;
    if (!P) { const res = await fetch('balance.json', { cache: 'no-store' }); P = L.paramsFrom(await res.json()); }
    s = L.newGame(P, daily ? dayKey() : (Math.random() * 2 ** 31) | 0);
    busy = false; eraseMode = false; pops = {}; maxChain = 0;
    for (const b of ['startBox', 'endBox', 'rewardBox']) $(b).hidden = true;
    render();
  }

  let maxChain = 0, shareLine = '';
  $('copyBtn').onclick = async () => {
    Juice.sfx('tap');
    let ok = false;
    try { await navigator.clipboard.writeText(shareLine); ok = true; } catch (e) {
      try { const r = document.createRange(); r.selectNodeContents($('shareLine')); const sel = getSelection(); sel.removeAllRanges(); sel.addRange(r); ok = document.execCommand('copy'); } catch (e2) {}
    }
    $('copyBtn').textContent = ok ? T('copied') : T('copyFail');
  };
  const tapBtn = (f) => () => { Juice.sfx('tap'); f(); };
  $('startBtn').onclick = tapBtn(() => start(false));
  $('dailyBtn').onclick = tapBtn(() => start(true));
  $('againBtn').onclick = tapBtn(() => start(false));
  $('dailyAgainBtn').onclick = tapBtn(() => start(true));
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));

  // 🤖 봇 플레이 다시보기 (?bot): 밸런스 봇(sim.js)과 같은 판단으로 진짜 화면을 누름
  let botNote = '';
  window.GameBot = {
    next() {
      const B = window.BeadRingSim;
      if (!s || !B || !P) return 'wait';
      if (!$('startBox').hidden) return $('startBtn');
      if (busy) return 'wait';
      if (s.over) { botNote = `💍 봇이 ${s.score}점, ${s.turns}번 만에 끝! (💎 ${s.gems}개)`; return null; }
      if (s.reward) {
        const id = B.pickReward(s), i = L.rewards(s).findIndex((r) => r.id === id);
        botNote = '💎 보상: ' + (id === 'slot' ? '칸을 늘려 숨통 트기' : '비움권으로 막힘 대비');
        return document.querySelectorAll('#rcards .btn')[Math.max(0, i)] || 'wait';
      }
      if (s.erasers > 0 && s.ring.every((v) => v !== 0)) {
        if (!eraseMode) { botNote = '칸이 꽉 차서 비움권 사용'; return document.querySelector('#tools .btn.erase:not(.on)') || 'wait'; }
        botNote = '작은 구슬을 비움'; return $('ring').querySelectorAll('.bead')[B.pickErase(s) - s.ring.slice(0, B.pickErase(s)).filter((v) => v === 0).length] || 'wait';
      }
      const c = B.choose(s);
      if (!c) return null;
      botNote = c.why;
      const slots = $('ring').querySelectorAll('.slot');
      const k = s.ring.slice(0, c.i).filter((v) => v === 0).length;
      return slots[k] || 'wait';
    },
    say: () => botNote,
    restart: () => start(false),
  };

  // 처음 화면: 규칙 3줄 카드 뒤로 빈 반지를 보여 준다
  (async function init() {
    const res = await fetch('balance.json', { cache: 'no-store' }); P = L.paramsFrom(await res.json());
    s = L.newGame(P, 1); draw(s.ring); hud(); showStart();
  })();
})();
