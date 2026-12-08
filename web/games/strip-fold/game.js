// 색띠 접기 — 화면·입력·연출. 규칙은 logic.js
(function () {
  'use strict';
  const L = window.StripFoldLogic;
  const J = window.Juice;
  const $ = (id) => document.getElementById(id);
  let COLORS = L.SKINS[0].colors;
  const stage = $('stage');
  const BEST = 'best';
  // 저장 데이터: 재화, 산 스킨, 쓰는 스킨, 오늘 기록(퀘스트 진행·완료), 날짜별 최고점
  const today = L.dayKey();
  const M = Object.assign({ coins: 0, owned: ['basic'], skin: 'basic', day: 0, acc: {}, done: [], dayBest: 0 }, J.load('meta', {}));
  if (M.day !== today) { M.day = today; M.acc = { plays: 0, folds: 0, solved: 0, score: 0, clean: 0 }; M.done = []; M.dayBest = 0; }
  const saveM = () => J.save('meta', M);
  const applySkin = () => { COLORS = (L.SKINS.find((k) => k.id === M.skin) || L.SKINS[0]).colors; if (typeof paintChips === 'function') paintChips(); };
  const paintChips = () => document.querySelectorAll('.chip').forEach((e) => { e.style.background = COLORS[+e.dataset.c]; });
  applySkin(); paintChips();
  let tab = 'quest', lastGain = null;
  let s = null, busy = false, last = 0;

  function layout(n) {
    const W = stage.clientWidth || 320;
    const cw = Math.min(46, Math.floor((W - 16) / n));
    return { cw, x0: (W - cw * n) / 2 };
  }
  function cellEl(c, left, cw) {
    const e = document.createElement('div');
    e.className = 'cell'; e.style.left = left + 'px'; e.style.width = cw + 'px'; e.style.background = COLORS[c];
    return e;
  }
  // playable=false 는 시작 전 구경용 띠 (접기 선 버튼을 만들지 않는다)
  function render(playable) {
    stage.innerHTML = '';
    const n = s.strip.length;
    const { cw, x0 } = layout(n);
    s.strip.forEach((c, i) => stage.appendChild(cellEl(c, x0 + i * cw, cw)));
    if (playable) {
      for (let i = 1; i < n; i++) {
        const b = document.createElement('button');
        b.className = 'line'; b.style.width = Math.min(40, cw) + 'px'; b.style.marginLeft = -Math.min(40, cw) / 2 + 'px'; b.style.left = (x0 + i * cw) + 'px'; b.setAttribute('aria-label', i + '번째 선 접기');
        b.addEventListener('click', () => onFold(i, b));
        stage.appendChild(b);
      }
    }
    const gs = $('goal'); gs.style.background = COLORS[s.cur.goal];
    $('tag').textContent = s.cur.boss ? '👑 보스 띠! 점수 2배·+8초' : '';
    $('combo').textContent = s.combo ? '🔥 콤보 ×' + (1 + L.P.comboStep * Math.min(s.combo, L.P.comboMax)).toFixed(2).replace(/0+$/, '').replace(/\.$/, '') : '';
  }

  // 화면 가운데 위쪽(또는 주어진 요소 위)에 글자 띄우기
  function popAt(text, color, el) {
    const r = (el || stage).getBoundingClientRect();
    J.pop(text, r.left + r.width / 2, r.top + (el ? 0 : 24), color);
  }
  // 잘못 접었을 때 방해꾼이 선 위에 잠깐 나온다
  function foe(x) {
    const img = document.createElement('img');
    img.className = 'foe'; img.alt = ''; img.src = 'art/enemy-' + (Math.random() < 0.5 ? 'blot' : 'crease') + '.svg';
    img.style.left = x + 'px';
    stage.appendChild(img); setTimeout(() => img.remove(), 900);
  }

  function onFold(i, btn) {
    if (!s || s.over || busy) return;
    const n = s.strip.length;
    const res = L.tryFold(s, i);
    if (!res.ok) return;
    // 접는 모션: 짧은 쪽을 선을 축으로 3D 회전
    busy = true;
    J.sfx('whoosh');
    const { cw, x0 } = layout(n), axis = x0 + i * cw, leftShort = i <= n - i;
    stage.querySelectorAll('.line').forEach((e) => e.remove());
    const grp = document.createElement('div'); grp.className = 'grp';
    grp.style.left = axis + 'px'; grp.style.transformOrigin = '0 50%';
    const cells = Array.from(stage.querySelectorAll('.cell'));
    cells.forEach((el, idx) => {
      const inShort = leftShort ? idx < i : idx >= i;
      if (inShort) { el.style.left = (x0 + idx * cw - axis) + 'px'; el.style.transition = 'none'; grp.appendChild(el); }
    });
    stage.appendChild(grp);
    void grp.offsetWidth;
    grp.style.transform = `rotateY(${leftShort ? -180 : 180}deg)`;
    setTimeout(() => {
      if (res.solved) {
        J.sfx('up');
        const r = stage.getBoundingClientRect();
        J.burst(r.left + r.width / 2, r.top + 94, COLORS[(s.solved - 1) % 4], 26);
        popAt((res.boss ? '👑 ' : '') + '+' + res.gain + (res.bonus ? ' ⚡' + res.bonus : '') + (res.mult > 1 ? ' 🔥×' + res.mult : ''), '#ffe066');
      } else {
        J.sfx('tap');
      }
      if (res.failed) { J.sfx('error'); J.shake(stage); J.buzz(60); popAt('목표 색이 아니에요 -' + L.P.penalty + '초', '#ff6b6b'); foe(stage.clientWidth / 2); }
      busy = false; render(true); hud(); if (s.over) end();
    }, res.solved ? 520 : 540);
  }

  function hud() {
    $('score').textContent = s.score;
    $('time').textContent = Math.ceil(s.time);
    $('solved').textContent = s.solved;
    $('stars').textContent = L.stars(s.score);
    const f = Math.min(1, s.time / L.P.time);
    $('tfill').style.transform = `scaleX(${f})`;
    $('tbar').classList.toggle('low', s.time <= 10);
    $('bonus').textContent = Math.max(0, Math.round((s.cur.par - s.levelTime) * L.P.speedPerSec));
  }

  function frame(t) {
    if (!s || s.over) return;
    const dt = Math.min(0.1, (t - last) / 1000); last = t;
    L.tick(s, dt);
    hud();
    if (s.over) return end();
    requestAnimationFrame(frame);
  }

  function end() {
    const best = Math.max(J.load(BEST, 0), s.score);
    J.save(BEST, best);
    const st = L.stars(s.score);
    // 오늘 누적 → 퀘스트 보상 → 재화
    const a = M.acc;
    a.plays++; a.folds += s.folds; a.solved = Math.max(a.solved, s.solved); a.score = Math.max(a.score, s.score);
    a.clean = Math.max(a.clean, s.cleanStreak); M.dayBest = Math.max(M.dayBest, s.score);
    let gain = L.coinsFor(s.score), qtxt = '';
    L.dailyQuests(M.day).forEach((q) => {
      if (!M.done.includes(q.id) && L.questValue(q, s, a) >= q.goal) { M.done.push(q.id); gain += q.reward; qtxt += `<br>✅ ${q.text} +${q.reward}💎`; }
    });
    M.coins += gain; saveM();
    $('ctitle').textContent = '시간 끝!';
    $('cbig').textContent = s.score + '점';
    $('ctext').innerHTML = `${'★'.repeat(st)}${'☆'.repeat(3 - st)}<br>푼 띠 ${s.solved}개 · 잘못 접기 ${s.wrong}번<br>최고 콤보 ${s.bestCombo || 0}<br>최고 ${best}점 · 오늘 최고 ${M.dayBest}점<br>💎 +${gain}${qtxt}`;
    $('cover').hidden = false;
    J.sfx('lose');
  }

  // ---- 로비 ----
  const li = (cls, html) => `<div class="li ${cls || ''}">${html}</div>`;
  function renderPanel() {
    const p = $('panel'); $('coins').textContent = M.coins;
    [...$('tabs').children].forEach((b) => b.classList.toggle('on', b.dataset.t === tab));
    if (tab === 'quest') {
      p.innerHTML = L.dailyQuests(M.day).map((q) => {
        const v = Math.min(q.goal, L.questValue(q, { solved: 0, score: 0, cleanStreak: 0 }, M.acc)), ok = M.done.includes(q.id);
        return li(ok ? 'done' : '', `<span>${ok ? '✅' : '🎯'}</span><span class="grow">${q.text}<div class="pbar"><i style="width:${ok ? 100 : v / q.goal * 100}%"></i></div><span class="sub">${ok ? '완료' : v + ' / ' + q.goal}</span></span><b>+${q.reward}💎</b>`);
      }).join('') + `<div class="sub" style="text-align:center">퀘스트는 매일 새로 바뀌어요</div>`;
    } else if (tab === 'rank') {
      const rows = L.ranking(M.day, M.dayBest);
      p.innerHTML = (M.dayBest ? '' : '<div class="sub" style="text-align:center">한 판 하면 내 이름이 올라가요</div>') +
        rows.map((r) => li(r.me ? 'me' : '', `<span class="rk">${r.rank}</span><span class="grow">${r.name}</span><b>${r.score}</b>`)).join('') +
        '<div class="sub" style="text-align:center">오늘의 순위 · 이 기기 안의 가상 경쟁자와 비교해요</div>';
    } else {
      p.innerHTML = L.SKINS.map((k) => {
        const own = M.owned.includes(k.id), use = M.skin === k.id;
        const sw = '<span class="sw">' + k.colors.map((c) => `<i style="background:${c}"></i>`).join('') + '</span>';
        const btn = use ? '<b>사용 중</b>' : own ? `<button class="btn a2" data-use="${k.id}">쓰기</button>` : `<button class="btn a1" data-buy="${k.id}" ${M.coins < k.price ? 'disabled style="opacity:.5"' : ''}>${k.price}💎</button>`;
        return li(use ? 'me' : '', `${sw}<span class="grow">${k.name}</span>${btn}`);
      }).join('');
    }
  }
  $('tabs').addEventListener('click', (e) => { const t = e.target.dataset && e.target.dataset.t; if (t) { tab = t; J.sfx('tap'); renderPanel(); } });
  $('panel').addEventListener('click', (e) => {
    const d = e.target.dataset || {};
    if (d.buy) { const k = L.SKINS.find((x) => x.id === d.buy); if (k && !M.owned.includes(k.id) && M.coins >= k.price) { M.coins -= k.price; M.owned.push(k.id); M.skin = k.id; applySkin(); saveM(); J.sfx('coin'); renderPanel(); preview(); } }
    else if (d.use && M.owned.includes(d.use)) { M.skin = d.use; applySkin(); saveM(); J.sfx('tap'); renderPanel(); preview(); }
  });
  function preview() { s = L.newRun(7); render(false); hud(); s = null; }
  function openLobby() { $('cover').hidden = true; $('lobby').hidden = false; renderPanel(); preview(); }
  $('tolobby').addEventListener('click', () => { J.sfx('tap'); openLobby(); });
  $('undo').addEventListener('click', () => { if (!s || s.over || busy) return; if (L.reset(s)) { J.sfx('tap'); popAt('처음 띠로 -' + L.P.penalty + '초', '#ff9f43'); render(true); hud(); if (s.over) end(); } });
  $('again').addEventListener('click', () => begin());

  function begin() {
    J.sfx('tap');
    s = L.newRun((Date.now() & 0xffffff) + 1); busy = false;
    $('cover').hidden = true; $('lobby').hidden = true;
    render(true); hud(); last = performance.now(); requestAnimationFrame(frame);
    J.sfx('up');
  }
  $('start').addEventListener('click', begin);

  // 🤖 봇 플레이 다시보기 (?bot): 봇이 답을 찾아 진짜 접기 선을 눌러 준다
  let botNote = '';
  const isBot = /[?&]bot\b/.test(location.search);
  window.GameBot = {
    next() {
      const B = window.StripFoldSim;
      if (!B) return 'wait';
      if (busy) return 'wait';
      if (!$('lobby').hidden) { botNote = '로비에서 시작!'; return $('start'); }
      if (!$('cover').hidden) return null;
      if (!s || s.over) return 'wait';
      const m = B.nextMove(s);
      if (m.reset) { botNote = '답이 막혀서 처음 띠로 되돌려요'; return $('undo'); }
      const lines = stage.querySelectorAll('.line');
      botNote = (s.cur.boss ? '👑 보스 띠: ' : '') + `목표 색을 만드는 순서를 찾았어요 — ${m.line}번 선을 접기 (앞으로 ${m.left}번)`;
      return lines[m.line - 1] || 'wait';
    },
    say: () => botNote || (s ? `🤖 봇 결과: ${s.score}점, 띠 ${s.solved}개 풀었어요` : ''),
    restart() { if (!$('cover').hidden) begin(); },
  };
  if (isBot) $('watchbot').hidden = true;
  openLobby();
})();
