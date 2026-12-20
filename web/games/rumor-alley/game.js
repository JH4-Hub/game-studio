// 소문 골목 — 화면·입력·연출. 규칙은 logic.js, 수치는 balance.json
(function () {
  'use strict';
  const L = window.RumorAlleyLogic, J = window.Juice;
  const $ = (id) => document.getElementById(id);
  const NS = 'http://www.w3.org/2000/svg';
  const HEX = ['#ef4444', '#3b82f6', '#22c55e', '#facc15', '#a855f7', '#fb923c'];
  const todayStr = () => new Date().toISOString().slice(0, 10);
  const seedOf = (str) => { let h = 7; for (const c of str) h = (h * 31 + c.charCodeAt(0)) | 0; return h >>> 0; };
  const cname = (c) => window.TEXT.ko.colors[c];
  let sus = new Set(), comboOn = false, P, s, daily = false, last = 0, running = false, locked = false, tagTimer = 0, finger = null;

  const dayNum = (str) => Math.floor(Date.parse(str + 'T00:00:00Z') / 86400000);
  // 오늘의 골목 연속 일수: 어제까지 이어졌으면 그대로 표시, 하루 건너뛰면 0
  function streakNow() {
    const d = J.load('dstreak', null);
    if (!d || !d.last) return 0;
    return dayNum(todayStr()) - dayNum(d.last) <= 1 ? d.n : 0;
  }
  function markDaily() {
    const d = J.load('dstreak', null), t = todayStr();
    if (d && d.last === t) return;
    const n = d && d.last && dayNum(t) - dayNum(d.last) === 1 ? d.n + 1 : 1;
    J.save('dstreak', { last: t, n });
  }
  const best = () => J.load(daily ? 'dbest:' + todayStr() : 'best', 0);
  const mk = (tag, attrs, parent) => {
    const el = document.createElementNS(NS, tag);
    for (const k in attrs) el.setAttribute(k, attrs[k]);
    if (parent) parent.appendChild(el); return el;
  };
  function tag(text, ms) {
    $('tag').textContent = text; $('tag').classList.remove('why'); clearTimeout(tagTimer);
    if (ms) tagTimer = setTimeout(() => { if ($('tag').textContent === text) $('tag').textContent = ''; }, ms);
  }
  function syncMute() { const m = localStorage.getItem('kit:muted') === '1'; $('mute').textContent = T('mute', m); }
  $('mute').onclick = () => { J.mute(); syncMute(); };

  function fillTexts() {
    $('sTitle').textContent = T('title'); $('sSub').textContent = T('sub');
    $('sRules').innerHTML = [T('rule1'), T('rule2'), T('rule3'), T('rule4')].map((x) => `<div>${x}</div>`).join('');
    $('goBtn').textContent = T('start'); $('dailyBtn').textContent = T('daily');
    $('againBtn').textContent = T('again'); $('dAgainBtn').textContent = T('dailyAgain');
    $('nextBtn').textContent = T('nextBtn');
    $('rulesT').textContent = T('rulesTitle'); $('rulesB').textContent = T('rulesBody');
    $('sBest').textContent = [T('bestLine', J.load('best', 0)), T('bestLv', J.load('bestLv', 0)), T('dailyBest', J.load('dbest:' + todayStr(), 0))].filter(Boolean).join(' · ');
    const sk = streakNow();
    $('sStreak').textContent = sk > 0 ? T('streak', sk) : T('streak0');
    syncMute();
  }

  // 말풍선 글 (지붕 색 점 + 이름)
  const dot = (c) => `<span class="cd" style="background:${HEX[c]}"></span>${cname(c)}`;
  function sayHtml(st, puz) {
    const S = window.TEXT.ko.say, col = puz.colors;
    switch (st.t) {
      case 'pos': return S.pos(st.n + 1);
      case 'true': case 'liar': return S[st.t](dot(col[st.j]));
      case 'xor': return S.xor(dot(col[st.j]), dot(col[st.m]));
      default: return S[st.t](dot(st.c));
    }
  }

  // ── 골목 그리기 ──
  const alley = $('alley');
  let cell = 60, houseX = (i) => i * cell + cell / 2;
  function drawAlley() {
    const n = s.puz.colors.length;
    cell = n === 6 ? 60 : 72;
    alley.setAttribute('viewBox', `0 0 ${n * cell} 150`);
    alley.innerHTML = '';
    mk('rect', { class: 'ground', x: 0, y: 128, width: n * cell, height: 22 }, alley);
    mk('g', { id: 'pre' }, alley);
    const arcs = mk('g', { id: 'arcs' }, alley);
    s.puz.colors.forEach((c, i) => {
      const x = houseX(i);
      const g = mk('g', { class: 'house', 'data-i': i }, alley);
      const body = mk('g', { class: 'body' }, g);
      mk('rect', { x: x - 22, y: 80, width: 44, height: 48, rx: 3, fill: '#efe3cf' }, body);
      mk('polygon', { points: `${x - 28},82 ${x},52 ${x + 28},82`, fill: HEX[c], stroke: '#0003', 'stroke-width': 1.2 }, body);
      mk('rect', { x: x - 6, y: 104, width: 12, height: 24, rx: 2, fill: '#7a5a35' }, body);
      mk('circle', { cx: x, cy: 94, r: 6, fill: '#fff', stroke: '#8a7aa8', 'stroke-width': 1 }, body); // 창문 속 얼굴
      mk('circle', { cx: x - 2, cy: 93, r: 1, fill: '#333' }, body); mk('circle', { cx: x + 2, cy: 93, r: 1, fill: '#333' }, body);
      mk('text', { class: 'num', x, y: 143 }, g).textContent = i + 1;
      mk('image', { class: 'mark', x: x - 12, y: 26, width: 24, height: 24 }, g); // 판정 배지 (tap 뒤 href 를 넣음)
      mk('rect', { x: x - 30, y: 40, width: 60, height: 106, fill: 'transparent' }, g);
      press(g, i);
      if (sus.has(i)) g.classList.add('sus');
    });
    drawPreview();
  }
  // 짧게 누르면 탭(판정), 길게(0.45초) 누르면 '의심' 표시 토글 (판정 없음)
  function press(el, i) {
    let t = 0, long = false;
    el.addEventListener('pointerdown', (e) => {
      e.preventDefault(); long = false; clearTimeout(t);
      t = setTimeout(() => { long = true; toggleSus(i); }, 450);
    });
    const end = (fire) => { clearTimeout(t); if (fire && !long) onTap(i); };
    el.addEventListener('pointerup', () => end(true));
    el.addEventListener('pointerleave', () => end(false));
    el.addEventListener('pointercancel', () => end(false));
    el.addEventListener('contextmenu', (e) => e.preventDefault());
  }
  function toggleSus(i) {
    if (!running || locked || s.caught.indexOf(i) >= 0 || s.innocent.indexOf(i) >= 0) return;
    clearFinger();
    const on = !sus.has(i); on ? sus.add(i) : sus.delete(i);
    houseEl(i).classList.toggle('sus', on); sayEl(i).classList.toggle('sus', on);
    J.buzz(20); J.sfx('tap');
    if (on) { const [x, y] = pos(houseEl(i)); J.pop(T('suspect'), x, y, '#facc15'); }
  }
  // 탭 전 미리보기: 말풍선이 가리키는 집을 얇은 선으로 (참·거짓은 숨김)
  function drawPreview() {
    const pre = alley.querySelector('#pre'); if (!pre) return;
    const n = s.puz.colors.length;
    s.puz.stmts.forEach((st, i) => {
      let t = [];
      if (st.t === 'xor') t = [st.j, st.m];
      else if (st.t === 'true' || st.t === 'liar') t = [st.j];
      else if (st.t === 'right' && i < n - 1) t = [i + 1];
      else if (st.t === 'left' && i > 0) t = [i - 1];
      else if (st.t === 'next') t = [i - 1, i + 1].filter((j) => j >= 0 && j < n);
      t.forEach((j) => {
        const x1 = houseX(i), x2 = houseX(j), mid = (x1 + x2) / 2, h = 26 + Math.abs(i - j) * 6;
        mk('path', { class: 'pre', d: `M${x1},50 Q${mid},${50 - h} ${x2},50`, stroke: HEX[s.puz.colors[i]] }, pre);
        mk('circle', { class: 'pre-end', cx: x2, cy: 50, r: 2.2, fill: HEX[s.puz.colors[i]] }, pre);
      });
    });
  }
  const houseEl = (i) => alley.querySelector(`.house[data-i="${i}"]`);
  const sayEl = (i) => $('says').children[i];

  function drawSays() {
    const box = $('says'); box.innerHTML = '';
    s.puz.stmts.forEach((st, i) => {
      const b = document.createElement('button'); b.className = 'say'; b.type = 'button';
      b.innerHTML = `<span class="who" style="background:${HEX[s.puz.colors[i]]}">${i + 1}</span><span>${sayHtml(st, s.puz)}</span><span class="vd"></span>`;
      press(b, i);
      if (sus.has(i)) b.classList.add('sus');
      box.appendChild(b);
    });
  }

  function hud() {
    $('lvl').textContent = T('level', s.level);
    $('score').textContent = s.score + (s.streak >= 3 ? ' ' + T('comboChip') : '');
    $('hearts').textContent = '❤'.repeat(s.hearts) + '♡'.repeat(Math.max(0, P.hearts - s.hearts));
    const k = s.puz.k - s.caught.length;
    $('info').textContent = s.puz.k === 1 ? T('liarsOne') : (s.caught.length ? T('left', k) : T('liarsMany', s.puz.k));
    tbar();
  }
  function tbar() {
    const f = Math.min(1, Math.max(0, s.time / P.timeCap));
    $('tfill').style.width = (f * 100) + '%';
    $('tbar').classList.toggle('low', s.time < 10);
  }

  function pos(el) { const r = el.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; }

  // 판정 배지: 집 지붕 위 그림 + 말풍선 오른쪽 그림 (art/*.svg)
  function setMark(h, sy, name) {
    const m = h.querySelector('.mark');
    m.setAttribute('href', 'art/' + name); m.classList.add('on');
    sy.querySelector('.vd').innerHTML = `<img src="art/${name}" alt="">`;
  }

  function onTap(i) {
    if (!running || locked) return;
    clearFinger();
    // 이미 틀린 집: 다시 탭하면 '진실' 도장을 지움/다시 찍음 (판정 없음)
    if (s.innocent.indexOf(i) >= 0) { const st = sayEl(i).querySelector('.stamp'); if (st) { st.hidden = !st.hidden; J.sfx('tap'); } return; }
    const r = L.tap(s, i);
    if (r === 'ignored') return;
    const h = houseEl(i), sy = sayEl(i), [x, y] = pos(h);
    if (r === 'caught') {
      h.classList.add('caught'); sy.classList.add('caught');
      setMark(h, sy, 'liar-badge.svg');
      J.sfx('coin'); J.pop(T('caught'), x, y, '#ffd166'); J.burst(x, y, '#ffd166', 14); J.bump(sy);
      hud();
      if (s.phase === 'proof') showProof();
    } else {
      if (comboOn) { comboOn = false; J.pop(T('comboLost'), x, y - 30, '#9ca3af'); }
      h.classList.add('innocent'); sy.classList.add('innocent');
      setMark(h, sy, 'innocent-badge.svg');
      J.sfx('error'); J.shake(sy); J.buzz(60); J.flash('#ff6b6b'); J.pop(T('wrong'), x, y, '#ff6b6b');
      // 틀린 집의 말은 항상 진실: 초록 테두리로 표시 + 빨간 상자 안내 (3초)
      sy.classList.add('pt');
      const stamp = document.createElement('small'); stamp.className = 'stamp'; stamp.textContent = T('stamp');
      sy.children[1].appendChild(stamp);
      clearTimeout(tagTimer);
      $('tag').innerHTML = T('wrongWhy', i + 1, sayHtml(s.puz.stmts[i], s.puz));
      $('tag').classList.add('why');
      tagTimer = setTimeout(() => { $('tag').textContent = ''; $('tag').classList.remove('why'); }, 3200);
      hud();
      if (s.over) finish();
    }
  }

  // 정답 뒤 '왜 그런지': 말하는 집에서 가리킨 집으로 초록(참)/빨강(거짓) 선
  function showProof() {
    const pre = alley.querySelector('#pre'); if (pre) pre.innerHTML = '';
    locked = true; // 시간은 멈춤 (phase==='proof')
    const ok = L.proof(s), arcs = alley.querySelector('#arcs'), n = s.puz.colors.length;
    const aims = (st, i) => {
      if (st.t === 'xor') return [st.j, st.m];
      if (st.t === 'true' || st.t === 'liar') return [st.j];
      if (st.t === 'right' && i < n - 1) return [i + 1];
      if (st.t === 'left' && i > 0) return [i - 1];
      if (st.t === 'next') return [i - 1, i + 1].filter((j) => j >= 0 && j < n);
      return [];
    };
    // 말풍선 순서대로 한 줄씩 (0.3초 간격): 해당 말풍선 강조 + 증명 선
    let d = 0;
    const timers = [], steps = [];
    const later = (fn, ms) => { timers.push(setTimeout(fn, ms)); };
    ok.forEach((v, i) => {
      const st = s.puz.stmts[i], js = aims(st, i), sy = sayEl(i);
      let ran = false;
      const step = () => {
        if (ran) return; ran = true;
        for (const c of $('says').children) c.classList.remove('hl');
        sy.classList.add('hl', v ? 'pt' : 'pf');
        const mark = sy.querySelector('.vd'); if (!mark.firstChild) mark.textContent = v ? '✔' : '✘';
        if (js.length) {
          const a = document.createElement('small'); a.className = 'aim';
          a.textContent = T('aim', i + 1, js.map((j) => j + 1), v);
          sy.children[1].appendChild(a);
        }
        js.forEach((j) => {
          const x1 = houseX(i), x2 = houseX(j), mid = (x1 + x2) / 2;
          // 서로 반대 방향(i→j, j→i)의 선이 겹치지 않게 아래·위 높이를 다르게
          const h = 30 + Math.abs(i - j) * 6 + (i > j ? 4 : 0);
          const arc = mk('path', { class: 'arc', d: `M${x1},50 Q${mid},${50 - h} ${x2},50`, stroke: v ? '#4ade80' : '#ff6b6b' }, arcs);
          // 선 길이를 실제로 재서 그린다 (긴 선이 끝에서 잘리지 않게)
          arc.style.setProperty('--len', Math.ceil(arc.getTotalLength()) + 2);
          setTimeout(() => arc.classList.add('on'), 20);
        });
        J.sfx('tap');
      };
      steps.push(step); later(step, 150 + d * 300);
      d++;
    });
    later(() => { for (const c of $('says').children) c.classList.remove('hl'); }, 150 + d * 300 + 300);
    tag(T('cleared', s.lastBonus, s.mult));
    if (!s.over && L.liarsRise(s.level)) {
      const y = innerHeight * 0.3;
      J.pop(T('twoLiars'), innerWidth / 2, y, '#ff6b6b'); J.burst(innerWidth / 2, y, '#ff6b6b', 20);
      tag(T('twoLiarsSub'));
    } else
    if (s.streak === 3 && !s.over) { comboOn = true; J.pop(T('comboBig'), innerWidth / 2, innerHeight * 0.35, '#ffd166'); J.burst(innerWidth / 2, innerHeight * 0.35, '#ffd166', 24); }
    if (s.streak > 3) comboOn = true;
    J.sfx('win'); J.flash('#4ade80');
    const finalOver = s.over;
    let done = false;
    const ready = () => {
      if (done) return; done = true; skipProof = null;
      if (finalOver) { finish(); return; }
      $('nextBtn').hidden = false; locked = false;
    };
    later(ready, 600 + d * 300);
    // 연출 중 화면을 탭하면 건너뛰기: 남은 선을 한꺼번에 그리고 바로 '다음 골목'
    if (!finalOver) skipProof = () => {
      if (done) return;
      timers.forEach(clearTimeout);
      steps.forEach((f) => f());
      for (const c of $('says').children) c.classList.remove('hl');
      ready();
    };
  }
  let skipProof = null;
  document.addEventListener('pointerdown', () => { if (skipProof) skipProof(); });
  $('nextBtn').onclick = () => {
    $('nextBtn').hidden = true; $('tag').textContent = '';
    const before = s.time; sus.clear(); L.nextLevel(s);
    if (s.time > before) J.pop(T('twoLiarsBonus'), innerWidth / 2, innerHeight * 0.2, '#4ade80');
    drawAlley(); drawSays(); hud(); J.sfx('tap');
  };

  function finish() {
    running = false; locked = true;
    const key = daily ? 'dbest:' + todayStr() : 'best';
    const prev = J.load(key, 0), isBest = s.score > prev;
    if (isBest) J.save(key, s.score);
    $('eTitle').textContent = T(s.won ? 'endWin' : s.reason === 'time' ? 'endTime' : 'endHearts');
    $('eScore').textContent = s.score;
    $('eLine').textContent = T('endLine', s.levelsDone, s.bestStreak);
    const pl = J.load('bestLv', 0), lvBest = s.levelsDone > pl;
    if (lvBest) J.save('bestLv', s.levelsDone);
    $('contBtn').hidden = !s.won; $('contBtn').textContent = T('continueBtn');
    $('eLv').textContent = T('bestLv', Math.max(pl, s.levelsDone)) + (lvBest && s.levelsDone > 0 ? ' 🎉' : '');
    $('eBest').textContent = isBest && s.score > 0 ? T('newBest') : T('bestLine', Math.max(prev, s.score));
    $('dAgainBtn').hidden = !daily;
    shareText = T('shareLine', s.score, s.levelsDone, daily ? streakNow() : 0) + (daily ? '\n' + T('shareChallenge') : '');
    $('copyBtn').textContent = T('copyBtn');
    setTimeout(() => { J.sfx(s.won ? 'win' : 'lose'); $('endOv').hidden = false; }, s.won ? 300 : 700);
  }

  // 첫 판 첫 3초: 손가락 안내 (첫 골목의 첫 말을 가리킴)
  function showFinger() {
    if (J.load('seenFinger', false)) return;
    J.save('seenFinger', true);
    const el = document.createElement('div'); el.className = 'finger'; el.innerHTML = '<span>👆</span>';
    el.style.cssText = 'position:fixed;font-size:30px;pointer-events:none;z-index:5;animation:fing 1.1s ease infinite';
    document.body.appendChild(el); finger = el;
    const [x, y] = pos(houseEl(0)); el.style.left = (x - 12) + 'px'; el.style.top = (y - 6) + 'px';
    tag(T('fingerTip'), 3000);
    setTimeout(clearFinger, 3000);
  }
  function clearFinger() { if (finger) { finger.remove(); finger = null; } }

  function loop(now) {
    if (!running) return;
    const dt = Math.min(0.1, (now - last) / 1000); last = now;
    if (s.phase === 'play' && !s.over) {
      L.tick(s, dt); tbar();
      if (s.over) { J.sfx('lose'); finish(); }
    }
    requestAnimationFrame(loop);
  }

  async function begin(isDaily) {
    if (!P) { const res = await fetch('balance.json', { cache: 'no-store' }); P = L.paramsFrom(await res.json()); }
    daily = isDaily;
    if (isDaily) markDaily();
    const seed = isDaily ? seedOf(todayStr()) : (Math.random() * 1e9) >>> 0;
    s = L.newGame(P, seed); comboOn = false; sus.clear();
    $('startOv').hidden = true; $('endOv').hidden = true; $('nextBtn').hidden = true;
    drawAlley(); drawSays(); hud(); tag(T('tapHint') + ' · ' + T('suspectHint'), 5000);
    running = true; locked = false; last = performance.now(); requestAnimationFrame(loop);
    setTimeout(showFinger, 400);
    J.sfx('tap');
  }
  let shareText = '';
  $('copyBtn').onclick = async () => {
    let ok = false;
    try { await navigator.clipboard.writeText(shareText); ok = true; } catch (e) {
      try {
        const ta = document.createElement('textarea'); ta.value = shareText; ta.style.cssText = 'position:fixed;opacity:0';
        document.body.appendChild(ta); ta.select(); ok = document.execCommand('copy'); ta.remove();
      } catch (e2) { ok = false; }
    }
    $('copyBtn').textContent = T(ok ? 'copied' : 'copyFail'); J.sfx('tap');
    setTimeout(() => { $('copyBtn').textContent = T('copyBtn'); }, 1800);
  };
  $('contBtn').onclick = () => {
    if (!L.continueRun(s)) return; sus.clear();
    $('endOv').hidden = true; $('tag').textContent = '';
    drawAlley(); drawSays(); hud(); running = true; locked = false; last = performance.now(); requestAnimationFrame(loop); J.sfx('tap');
  };
  $('goBtn').onclick = () => begin(false);
  $('dailyBtn').onclick = () => begin(true);
  $('againBtn').onclick = () => begin(false);
  $('dAgainBtn').onclick = () => begin(true);
  fillTexts();
})();
