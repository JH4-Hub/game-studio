// 층층 시럽병 — 화면·입력·연출. 규칙은 logic.js, 수치는 balance.json
(function () {
  'use strict';
  const L = window.SyrupLogic, J = window.Juice;
  const $ = (id) => document.getElementById(id);
  let tipShown = false, tipT = 0, lastPre = -2, s, P, running = false, lastTs = 0, daily = false, best = J.load('best', 0), sel = -1, noteT = 0, anim = {}, refBest = 0, recorded = false;
  const todayStr = () => new Date().toISOString().slice(0, 10);
  const seedOf = (str) => { let h = 7; for (const c of str) h = (h * 31 + c.charCodeAt(0)) | 0; return h >>> 0; };
  const COLORS = ['#f2a900', '#e8486a', '#fff3e0', '#a8d34a', '#cfeaff'];
  const COMBOS = 11;

  function note(msg) { $('msg').textContent = msg; noteT = 2.6; }
  const nameOf = (c) => T('names')[c];
  const comboName = (key) => T('combo')[key] || key;
  const codexN = () => (J.load('codex', []) || []).length;
  function markCodex(key) { const c = J.load('codex', []) || []; if (!c.includes(key)) { c.push(key); J.save('codex', c); } }

  // 병 4개 + 컵 하나를 한 번 만들고 칸만 다시 그린다
  const shelf = $('shelf'), btEls = [];
  function buildShelf() {
    shelf.innerHTML = '';
    for (let i = 0; i < 5; i++) {
      const d = document.createElement('div'); d.className = 'bt' + (i === 4 ? ' cup' : '');
      d.innerHTML = '<div class="glass"></div><div class="lab"></div>';
      d.addEventListener('pointerdown', (e) => { e.preventDefault(); tapBottle(i); });
      shelf.appendChild(d); btEls.push(d);
    }
  }
  function cellsHTML(arr, topIdx, cls) {
    return arr.map((v, i) => {
      const a = cls && cls[i], c = a && typeof a === 'object' ? a.c : a, st = a && a.d ? ` style="--d:${a.d}"` : '';
      return `<div class="cell c${v}${i === arr.length - 1 ? ' top' : ''}${c ? ' ' + c : ''}"${st}></div>`;
    }).join('');
  }
  function topRun(i) { const b = s.bottles[i]; let k = 0; for (let j = b.length - 1; j >= 0 && b[j] === b[b.length - 1]; j--) k++; return k; }
  function render() {
    for (let i = 0; i < 4; i++) {
      const g = btEls[i].querySelector('.glass'), a = anim[i];
      g.innerHTML = cellsHTML(s.bottles[i], 0, a);
      btEls[i].classList.toggle('sel', sel === i);
      const pv = sel >= 0 && sel !== i ? (L.pourInfo(s, sel, i).ok ? 'can' : 'cant') : '';
      btEls[i].classList.toggle('can', pv === 'can'); btEls[i].classList.toggle('cant', pv === 'cant');
      btEls[i].classList.toggle('pre', s.pre === i && running);
      btEls[i].querySelector('.lab').textContent = sel === i && s.bottles[i].length ? T('pourPeek', nameOf(s.bottles[i][s.bottles[i].length - 1]), topRun(i)) : i + 1;
    }
    const ui = L.undoInfo(s);
    for (let i = 0; i < 5; i++) { btEls[i].classList.toggle('uFrom', !!ui && ui.from === i); btEls[i].classList.toggle('uTo', !!ui && ui.to === i); }
    $('undoHint').textContent = ui ? T('undoHint', nameOf(ui.color), ui.n, ui.from + 1, ui.to === 4 ? T('cupName') : ui.to + 1) : '';
    const sb = $('skimBtn'); sb.textContent = T('skim', s.skimsLeft); sb.disabled = !L.canSkim(s);
    const ub = $('undoBtn'); ub.textContent = T('undo', s.undosLeft); ub.disabled = !L.canUndo(s);
    const cg = btEls[4].querySelector('.glass'), tot = s.order.total;
    cg.style.height = `calc(var(--cell) * ${tot} + 8px)`;
    let html = cellsHTML(s.cup, 0, anim[4]);
    for (let k = s.cup.length; k < tot; k++) html += '<div class="slot"></div>';
    cg.innerHTML = html; btEls[4].querySelector('.lab').textContent = sel >= 0 ? '🥤 ' + T('cupFree', s.order.total - s.cup.length) : '🥤';
    const pc = sel >= 0 ? (L.pourInfo(s, sel, 4).ok ? 'can' : 'cant') : '';
    btEls[4].classList.toggle('can', pc === 'can'); btEls[4].classList.toggle('cant', pc === 'cant');
    anim = {};
    // 주문판
    const rem = L.remaining(s), need = s.order.need;
    $('need').innerHTML = need.map((n, c) => n > 0 ? `<span class="chip${rem[c] === 0 ? ' ok' : ''}"><i style="background:${COLORS[c]}"></i>${nameOf(c)} ${n - rem[c]}/${n}</span>` : '').join('');
    $('orderT').textContent = T('orderTitle') + ' · ' + (s.order.key.length >= 2 ? comboName(s.order.key) : '') + (s.order.big ? ' · ' + T('bigTag') : '');
    $('codex').textContent = T('codex', codexN(), COMBOS);
    $('score').textContent = T('score', s.score);
    $('hp').textContent = T('hearts', s.hearts);
  }
  function hud() {
    $('timeLab').textContent = T('time', Math.max(0, Math.ceil(P.duration - s.t)));
    const f = Math.max(0, s.order.left / P.orderTime); const bar = $('pat');
    $('speedLab').textContent = T('speedLab', L.speedNow(s));
    bar.style.width = (f * 100) + '%'; bar.style.background = f < 0.25 ? '#ff6b6b' : f < 0.5 ? '#ffd166' : '#4ade80';
    // 손님 얼굴: 인내가 25% 아래로 떨어지면 화난 얼굴로 바뀌고 흔들린다 (바뀔 때만 그림을 바꾼다)
    const g = $('guest'), mood = f < 0.25 ? 'angry' : 'happy';
    if (g.dataset.mood !== mood) { g.dataset.mood = mood; g.src = mood === 'angry' ? 'art/guest-angry.svg' : 'art/guest.svg'; g.classList.toggle('hurry', mood === 'angry'); }
  }
  const pt = (i) => { const r = btEls[i].getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 3]; };

  function tapBottle(i) {
    if (!running) return;
    $('finger').hidden = true;
    if (sel < 0) {
      if (i === 4) return;
      if (!s.bottles[i].length) { note(T('emptyB')); J.sfx('error'); return; }
      sel = i; J.sfx('tap'); note(T('pick')); render(); return;
    }
    if (sel === i) { sel = -1; note(T('cancel')); render(); return; }
    const from = sel; sel = -1;
    const info = L.pourInfo(s, from, i);
    if (!info.ok) { note(info.why === 'foam' ? T('noFoam') : T('full')); J.sfx('error'); J.shake(btEls[from]); render(); return; }
    const before = (i === 4 ? s.cup : s.bottles[i]).slice(), destLen = before.length;
    const res = L.pour(s, from, i);
    if (res.ok) {
      if (!tipShown) { tipShown = true; $('tipTxt').textContent = T('tip'); $('tip').hidden = false; tipT = 6; }
      const after = i === 4 ? s.cup : s.bottles[i], cls = [];
      if (res.lifted > 0) {
        // 새 칸은 맨 위에서 lifted 칸만큼 가라앉고, 가벼운 칸은 n 칸만큼 밀려 올라간다
        const e = after.lastIndexOf(res.color);
        for (let k = e - res.n + 1; k <= e; k++) cls[k] = { c: 'sink', d: res.lifted };
        for (let k = 0; k < destLen; k++) if (before[k] > res.color) cls[k + res.n] = { c: 'rise', d: res.n };
      } else for (let k = destLen; k < destLen + res.n; k++) cls[k] = 'new';
      anim[i] = cls;
      if (res.lifted) sinkSound(res.color, res.lifted, res.n); else J.sfx('tap');
    }
    drain(); if (running) render();
  }

  // 가라앉는 소리: 무거운 색이 내려가면 낮은 '쏙', 가벼운 층이 밀려 오르면 높은 '쏘옥'
  let sac = null;
  function blip(f0, f1, d, vol, delay) {
    try {
      sac = sac || new (window.AudioContext || window.webkitAudioContext)();
      const t = sac.currentTime + (delay || 0), o = sac.createOscillator(), g = sac.createGain();
      o.type = 'sine'; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + d);
      g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
      o.connect(g).connect(sac.destination); o.start(t); o.stop(t + d + 0.02);
    } catch (e) { /* 소리 없이 진행 */ }
  }
  function sinkSound(color, lifted, n) {
    if (localStorage.getItem('kit:muted') === '1') return;
    const base = 300 - color * 40; // 무거울수록(숫자 작을수록) 낮게
    blip(base, base * 0.5, 0.1 + 0.05 * lifted, 0.09);
    blip(520 + 40 * n, 900 + 60 * n, 0.14, 0.06, 0.08 + 0.04 * lifted);
  }

  function doUndo() {
    if (!running || !L.canUndo(s)) { J.sfx('error'); return; }
    L.undo(s); sel = -1; J.sfx('up'); note(T('undone')); drain(); render();
  }
  function doSkim() {
    if (!running || !L.canSkim(s)) { note(T('skimNone')); J.sfx('error'); return; }
    L.skim(s, sel >= 0 ? sel : null); sel = -1; drain(); render();
  }
  function drain() {
    for (const e of s.events.splice(0)) {
      if (e.type === 'pour' && e.lifted) { const [x, y] = pt(e.to); note(T('lifted')); J.pop && J.pop(T('sunk'), x, y, '#fff'); }
      if (e.type === 'order' && e.order.big) { J.sfx('win'); J.flash('#ffd16633'); note(T('bigNote')); }
      if (e.type === 'sold') {
        const [x, y] = pt(4); J.sfx('coin'); J.bump($('score')); J.burst(x, y, '#ffd166', 16);
        J.pop && J.pop(T('sold', e.gain), x, y - 30, '#ffd166');
        if (e.isNew) { markCodex(e.key); J.sfx('win'); J.flash('#ffd16644'); note(T('newCombo', comboName(e.key))); J.pop && J.pop(T('newCombo', comboName(e.key)), innerWidth / 2, innerHeight / 3, '#fff'); }
        else if (e.speed > 0) note(T('speedLine', e.speed));
      }
      if (e.type === 'fail') { J.sfx('lose'); J.shake($('orderBox')); J.flash('#ff6b6b44'); J.buzz && J.buzz(50); note(e.why === 'time' ? T('failTime') : T('failOver', nameOf(e.color))); sel = -1; }
      if (e.type === 'drop') { const cls = []; cls[s.bottles[e.bottle].lastIndexOf(e.color)] = 'new'; anim[e.bottle] = cls; J.sfx('tap'); note(e.color === 4 ? T('foamDrop') : T('drop')); }
      if (e.type === 'foamWarn') { J.sfx('up'); J.flash('#cfeaff33'); note(T('foamWarn')); }
      if (e.type === 'overflow') { J.sfx('error'); J.shake(shelf); note(T('overflow')); }
      if (e.type === 'skim') { J.sfx('up'); const [x, y] = pt(e.bottle); J.burst(x, y, '#cfeaff', 10); note(T('skimmed')); }
      if (e.type === 'recharge') { note(T('recharged', e.left)); }
      if (e.type === 'undo') { /* 화면은 doUndo 가 다시 그림 */ }
      if (e.type === 'end') { finish(); }
    }
  }

  function streakNow() { const st = J.load('streak', null); if (!st || !st.last) return 0; const y = new Date(Date.now() - 864e5).toISOString().slice(0, 10); return st.last === todayStr() || st.last === y ? st.n : 0; }
  function markStreak() { const st = J.load('streak', null), t = todayStr(); if (st && st.last === t) return; J.save('streak', { last: t, n: streakNow() + 1 }); }

  function finish() {
    running = false; sel = -1;
    const key = daily ? 'today:' + todayStr() : 'best', prev = daily ? J.load(key, 0) : best, isNew = s.score > prev;
    if (daily) markStreak();
    if (isNew && s.score > 0) { J.save(key, s.score); if (!daily) best = s.score; }
    J.sfx(s.why === 'time' ? 'win' : 'lose');
    $('dnTitle').textContent = s.why === 'time' ? T('doneWin') : T('doneLose');
    $('dnScore').textContent = T('doneScore', s.score);
    $('dnSold').textContent = T('doneSold', s.sold, s.fails);
    $('dnBig').textContent = T('doneBig', s.bestOrder);
    $('dnNew').textContent = isNew && s.score > 0 ? T('newBest') : '';
    $('dnGap').textContent = isNew ? '' : T('gap', prev - s.score + 1);
    $('dnCopy').textContent = T('copy');
    setTimeout(() => { $('doneOv').hidden = false; }, 700);
  }

  function loop(ts) {
    requestAnimationFrame(loop);
    const dt = Math.min(0.1, (ts - lastTs) / 1000 || 0); lastTs = ts;
    if (!running) return;
    L.tick(s, dt); drain();
    if (tipT > 0) { tipT -= dt; if (tipT <= 0) $('tip').hidden = true; }
    if (noteT > 0) { noteT -= dt; if (noteT <= 0) $('msg').innerHTML = '&nbsp;'; }
    if (running) { hud(); if (s.events.length === 0 && (Math.floor(s.t * 10) % 5 === 0)) { /* 느린 갱신 */ } }
    if (s.score > refBest && refBest > 0 && !recorded) { recorded = true; J.sfx('win'); note(T('newBest')); }
    if (running && s.pre !== lastPre) { lastPre = s.pre; render(); }
    if (running && anim && Object.keys(anim).length) render();
  }

  function begin(isDaily) {
    daily = !!isDaily;
    const seed = daily ? seedOf(todayStr()) : (Math.random() * 4294967296) >>> 0;
    s = L.newRun(P, seed); sel = -1; tipShown = false; tipT = 0; $('tip').hidden = true; anim = {}; recorded = false; noteT = 0;
    refBest = daily ? J.load('today:' + todayStr(), 0) : best;
    $('startOv').hidden = true; $('doneOv').hidden = true; $('msg').innerHTML = '&nbsp;';
    s.events.length = 0; running = true; render(); hud();
    if (!J.load('played', false)) { J.save('played', true); const f = $('finger'); f.hidden = false; const [x, y] = pt(0); f.style.left = x - 12 + 'px'; f.style.top = y + 'px'; f.style.position = 'fixed'; setTimeout(() => { f.hidden = true; }, 7000); note(T('fingerHint')); }
  }

  async function init() {
    document.title = T('title');
    $('stTitle').textContent = T('title'); $('stSub').textContent = T('sub'); $('stHint').textContent = T('startHint');
    $('stMoreT').textContent = T('startMoreT'); $('stMore').textContent = T('startMore');
    $('startBtn').textContent = T('start'); $('dailyBtn').textContent = T('daily'); $('dnDaily').textContent = T('daily'); $('dnAgain').textContent = T('again');
    $('legend').innerHTML = '<span>' + T('legendHead') + '</span>' + [0,1,2,3,4].map((c) => `<span><i style="background:${COLORS[c]}"></i>${nameOf(c)}</span>`).join('<span>›</span>') + '<span>' + T('legendTail') + '</span>';
    $('speedLab').textContent = T('speedLab', 0); $('rulesTitle').textContent = T('rulesTitle'); $('rules').textContent = T('rules');
    $('stBest').textContent = T('bestLine', best);
    $('stToday').textContent = T('todayBest', J.load('today:' + todayStr(), 0)) + (streakNow() > 0 ? ' · ' + T('streak', streakNow()) : '');
    const f = document.createElement('div'); f.className = 'finger'; f.id = 'finger'; f.hidden = true; f.textContent = '👆'; document.body.appendChild(f);
    const res = await fetch('balance.json', { cache: 'no-store' }); P = L.paramsFrom(await res.json());
    buildShelf();
    s = L.newRun(P, 12345); s.events.length = 0; render(); hud();
    $('startBtn').addEventListener('click', () => begin(false));
    $('dailyBtn').addEventListener('click', () => begin(true));
    $('undoBtn').addEventListener('click', doUndo); $('skimBtn').addEventListener('click', doSkim);
    $('tipX').textContent = T('tipSkip'); $('tipX').addEventListener('click', () => { $('tip').hidden = true; tipT = 0; });
    $('dnAgain').addEventListener('click', () => begin(daily));
    $('dnDaily').addEventListener('click', () => begin(true));
    $('dnCopy').addEventListener('click', async () => {
      let ok = false; const txt = T('copyText', s.score, s.sold, codexN() + '/' + COMBOS);
      try { await navigator.clipboard.writeText(txt); ok = true; } catch (e) { ok = false; }
      $('dnCopy').textContent = ok ? T('copied') : T('copyFail'); if (ok) J.sfx('coin');
    });
    requestAnimationFrame(loop);
  }
  init();
})();
