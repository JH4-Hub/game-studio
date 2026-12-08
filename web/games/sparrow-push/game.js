// 참새 밀치기 — 화면·입력·연출. 규칙은 logic.js, 수치는 balance.json, 글자는 text.js
(function () {
  'use strict';
  const L = window.SparrowPushLogic;
  const $ = (id) => document.getElementById(id);
  const COLORS = ['#ff6b6b', '#5aa9ff', '#ffd166', '#4ade80', '#c39bff', '#ff9f43'];
  let s, P, els = new Map(), wireEls = [], tags = [], best = Juice.load('best', 0), locked = false, daily = false, firstRun = !Juice.load('seen', false), goalDone = false, chal = null, undoLeft = 0, undoSnap = null, shareLine = '', runMax = 0, runMaxSnap = 0, bestPush = Juice.load('bestPush', 0), streakNow = false, recShown = false;
  const GOAL = 2;
  const today = () => { const d = new Date(); return d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate(); };

  // 참새 그림: art/bird-0..4.svg (색마다 배에 다른 무늬 — 색을 못 가려도 같은 무늬끼리 구별되게)
  const birdImg = (c) => `<img src="art/bird-${c % 6}.svg" alt="" draggable="false">`;

  const colX = (i) => ((i % P.lineLen) + 0.5) / P.lineLen * 100;
  const wireTop = (w) => (w + 0.85) / P.wires * 100;
  function place(el, i) {
    el.style.left = colX(i) + '%';
    el.style.top = `calc(${wireTop(L.wireOf(s, i))}% - 55px)`;
  }

  function buildBoard() {
    const board = $('board'); board.innerHTML = ''; els.clear(); wireEls = []; tags = [];
    // 배경 장식 (줄·참새보다 먼저 그려서 뒤에 깔린다): 전봇대 두 개 + 하늘의 달
    [2, 98].forEach((x) => { const p = document.createElement('div'); p.className = 'pole'; p.style.left = x + '%'; board.appendChild(p); });
    const moon = document.createElement('div'); moon.className = 'moon'; moon.setAttribute('aria-hidden', 'true');
    moon.innerHTML = '<img src="art/moon.svg" alt="" draggable="false">'; board.appendChild(moon);
    for (let w = 0; w < P.wires; w++) {
      const wire = document.createElement('div');
      wire.className = 'wire'; wire.style.top = wireTop(w) + '%'; wire.setAttribute('aria-label', T('wireLabel', w + 1));
      const tag = document.createElement('div'); tag.className = 'wtag'; tag.textContent = T('windWarn'); tag.hidden = true;
      wire.appendChild(tag); board.appendChild(wire); wireEls.push(wire); tags.push(tag);
    }
  }

  function addBird(b, i, isNew) {
    const el = document.createElement('button');
    el.className = 'bird' + (isNew ? ' new' : ''); el.innerHTML = birdImg(b.c); el.dataset.id = b.id;
    el.onpointerdown = (e) => showPreview(el, e);
    el.onpointerup = el.onpointerleave = el.onpointercancel = clearPreview;
    el.onclick = (e) => { clearPreview(); onTap(el, e); };
    place(el, i); $('board').appendChild(el); els.set(b.id, el);
    return el;
  }

  // 첫 판 안내: 한 번 눌렀을 때 줄 안 같은 색 무리가 가장 커지는 참새에 손가락 표시
  function hintBird() {
    let bestI = -1, bestV = -1;
    s.slots.forEach((b, i) => {
      if (!b || !L.target(s, i, 1)) return;
      const c = Object.assign({}, s, { slots: s.slots.map((x) => x && { id: x.id, c: x.c }) });
      L.push(c, i, 1, { noRefill: true });
      let v = 0;
      for (let w = 0; w < P.wires; w++) { const cnt = {}; L.wireSlots(c, w).forEach((x) => { if (x) cnt[x.c] = (cnt[x.c] || 0) + 1; }); v += Math.max(0, ...Object.values(cnt)); }
      if (v > bestV) { bestV = v; bestI = i; }
    });
    return bestI;
  }
  function showFinger() {
    document.querySelectorAll('.finger').forEach((f) => f.remove());
    if (!firstRun) return;
    const i = hintBird(); if (i < 0) return;
    const el = els.get(s.slots[i].id); if (!el) return;
    const f = document.createElement('span'); f.className = 'finger'; f.textContent = '👆'; el.appendChild(f);
  }

  function hud() {
    $('moves').textContent = s.moves; $('score').textContent = s.score;
    $('windIn').textContent = T('windIn', s.windIn);
    $('best').textContent = daily ? T('dailyBest', Juice.load('daily:' + today(), 0)) : `${T('best')} ${best} · ${T('bestPushShort', bestPush)}`;
    $('goal').textContent = chal ? T('challengeGoal', GOAL, chal.pushes) : daily ? T('dailyGoal', GOAL) : '';
    $('offer').hidden = !s.offer; $('mission').hidden = !!s.offer;
    if (s.offer) { $('offerTitle').textContent = T('offerTitle'); s.offer.forEach((k, n) => { $('offer' + n).textContent = T('offerKind', k, s.P.missionBonus); }); }
    $('mission').textContent = s.mission ? T('mission' + s.mission.kind, Math.max(0, s.mission.until - s.pushes), s.P.missionBonus) : ''; $('mission').classList.toggle('urgent', !!s.mission && s.mission.until - s.pushes <= 1);
    $('undo').textContent = T('undo', undoLeft); $('undo').disabled = !(undoLeft > 0 && undoSnap) || locked;
    $('myCode').value = L.encodeChallenge(s.seed, chal ? chal.pushes : daily ? Juice.load('daily:' + today(), 0) : 0);
    const sv = L.liveStreak(Juice.load('streak', 0), Juice.load('streakDay', 0), today());
    $('streak').textContent = sv > 0 ? T('streak', sv) : T('streakNone');
    const lc = !L.over(s) && s.moves <= 3 ? L.clearableWires(s) : [];
    $('last3').textContent = lc.length ? T('lastThree') : '';
    wireEls.forEach((w, k) => w.classList.toggle('last3', lc.includes(k)));
    const ww = L.windWarning(s);
    wireEls.forEach((w, k) => { w.classList.toggle('warn', ww.includes(k)); tags[k].hidden = !ww.includes(k); });
  }

  function render() {
    const seen = new Set();
    s.slots.forEach((b, i) => {
      if (!b) return;
      seen.add(b.id);
      const el = els.get(b.id) || addBird(b, i, true);
      place(el, i);
    });
    for (const [id, el] of els) if (!seen.has(id)) { el.remove(); els.delete(id); }
    hud();
  }

  // 탭 전 미리보기: 누르고 있는 동안 밀릴 칸(점선 자리)과 넘어갈 줄을 보여 준다. 떼면 그대로 민다
  function clearPreview() { document.querySelectorAll('.pv').forEach((x) => x.remove()); document.querySelectorAll('.bird.pv-on').forEach((x) => x.classList.remove('pv-on')); }
  function showPreview(el, ev) {
    clearPreview();
    if (locked || L.over(s)) return;
    const i = indexOfId(+el.dataset.id), rect = el.getBoundingClientRect();
    const t = L.target(s, i, ev && ev.clientX < rect.left + rect.width / 2 ? -1 : 1);
    if (!t) return;
    for (let k = i; k !== t.to; k += t.dir) {
      const b = s.slots[k]; if (b && els.get(b.id)) els.get(b.id).classList.add('pv-on');
      const dest = k + t.dir, g = document.createElement('div');
      g.className = 'pv' + (L.wireOf(s, dest) !== L.wireOf(s, k) ? ' cross' : '');
      place(g, dest); $('board').appendChild(g);
    }
  }

  function indexOfId(id) { return s.slots.findIndex((b) => b && b.id === id); }

  function onTap(el, ev) {
    if (locked || L.over(s)) return;
    const id = +el.dataset.id, i = indexOfId(id);
    const rect = el.getBoundingClientRect();
    const pref = ev && ev.clientX < rect.left + rect.width / 2 ? -1 : 1;
    const snap = L.snapshot(s);
    const r = L.push(s, i, pref);
    if (!r.ok) { Juice.sfx('error'); Juice.shake(el); return; }
    undoSnap = snap; runMaxSnap = runMax; runMax = Math.max(runMax, r.moved.length);
    if (r.cleared.length && undoLeft < P.undoMax) { undoLeft++; setTimeout(() => { const rb4 = $('board').getBoundingClientRect(); Juice.pop(T('undoGain'), rb4.left + rb4.width / 2, rb4.top + 210, '#9be0ff'); }, 450); }
    if (!recShown && best > 0 && s.score > best) { recShown = true; const rbr = $('board').getBoundingClientRect(); Juice.pop(T('newRecord'), rbr.left + rbr.width / 2, rbr.top + 130, '#ffd166'); Juice.sfx('win'); Juice.flash('#ffd16655'); Juice.buzz(60); }
    Juice.sfx(r.moved.length > 1 ? 'whoosh' : 'tap');
    if (r.cleared.length) {
      r.cleared.forEach((c) => c.ids.forEach((bid, k) => {
        const e = els.get(bid); if (!e) return;
        els.delete(bid);
        e.style.setProperty('--dx', (k - 1.5) * 40 + 'px'); e.style.setProperty('--rot', (k % 2 ? 1 : -1) * (15 + k * 12) + 'deg');
        e.classList.add('fly'); setTimeout(() => e.remove(), 900);
        const rc = e.getBoundingClientRect(); Juice.burst(rc.left + rc.width / 2, rc.top + 20, COLORS[c.color % 6], 8);
      }));
      const rb = $('board').getBoundingClientRect();
      Juice.pop(T('clear', r.cleared.length), rb.left + rb.width / 2, rb.top + 40, '#ffd166');
      setTimeout(() => Juice.pop(T('bonus', r.cleared.length * P.clearBonus), rb.left + rb.width / 2, rb.top + 90, '#4ade80'), 250);
      Juice.sfx('coin'); setTimeout(() => Juice.sfx('up'), 150); Juice.buzz(40);
    }
    if (r.mission) {
      const rb2 = $('board').getBoundingClientRect();
      if (r.mission.ok) { Juice.pop(T('missionOk', r.mission.bonus), rb2.left + rb2.width / 2, rb2.top + 170, '#4ade80'); Juice.sfx('up'); }
      else Juice.pop(T('missionFail'), rb2.left + rb2.width / 2, rb2.top + 170, '#ff9aa2');
    }
    if (r.phase2) setTimeout(() => { const rb3 = $('board').getBoundingClientRect(); Juice.pop(T('phase2'), rb3.left + rb3.width / 2, rb3.top + 120, '#ff9f43'); Juice.sfx('win'); }, 500);
    if (r.wind) { Juice.sfx('whoosh'); setTimeout(() => Juice.sfx('whoosh'), 120); Juice.flash('#9be0ff44'); }
    if (firstRun) { firstRun = false; Juice.save('seen', true); document.querySelectorAll('.finger').forEach((f) => f.remove()); $('firstHint').hidden = true; }
    if ((daily || chal) && !goalDone && s.cleared >= GOAL) {
      goalDone = true;
      const key = 'daily:' + today(), prev = Juice.load(key, 0), n = s.pushes;
      const rb = $('board').getBoundingClientRect();
      if (chal) Juice.pop(T('challengeWin', n, chal.pushes), rb.left + rb.width / 2, rb.top + 140, '#ffd166');
      else if (!prev || n < prev) { Juice.save(key, n); Juice.pop(T('dailyNew', n), rb.left + rb.width / 2, rb.top + 140, '#ffd166'); }
      else Juice.pop(T('dailyReached', n), rb.left + rb.width / 2, rb.top + 140, '#4ade80');
    }
    render();
    if (L.over(s)) finish();
  }

  function onUndo() {
    if (locked || undoLeft <= 0 || !undoSnap || L.over(s)) return;
    L.restore(s, undoSnap); undoSnap = null; runMax = runMaxSnap; undoLeft--; clearPreview();
    document.querySelectorAll('.finger').forEach((f) => f.remove());
    Juice.sfx('up'); const rb = $('board').getBoundingClientRect();
    Juice.pop(T('undone'), rb.left + rb.width / 2, rb.top + 40, '#9be0ff');
    render();
  }

  function finish() {
    locked = true;
    const isBest = s.score > best;
    if (isBest) { best = s.score; Juice.save('best', best); }
    const isBestPush = runMax > bestPush;
    if (isBestPush) { bestPush = runMax; Juice.save('bestPush', bestPush); }
    shareLine = T('shareLine', s.cleared, s.score, s.pushes, runMax) + ' ' + $('myCode').value;
    hud();
    setTimeout(() => {
      $('endPush').textContent = T('endPush', runMax, bestPush, isBestPush && runMax > 0);
      $('shareMsg').textContent = '';
      const sv = L.liveStreak(Juice.load('streak', 0), Juice.load('streakDay', 0), today());
      $('endStreak').textContent = sv > 0 ? (daily && streakNow ? T('streakNew', sv) : T('streak', sv)) : T('streakNone');
      Juice.sfx(s.cleared ? 'win' : 'lose');
      $('endTitle').textContent = T('endTitle');
      $('endText').textContent = T('endText', s.cleared, s.score, best, isBest && s.score > 0);
      $('end').classList.remove('hide');
    }, 700);
  }

  // mode: true = 오늘의 배치, {seed,pushes} = 친구 도전, 그 외 = 새 판
  function start(mode) {
    daily = mode === true; chal = mode && typeof mode === 'object' ? mode : null; goalDone = false; recShown = false; runMax = 0; runMaxSnap = 0;
    undoLeft = 1; undoSnap = null;
    if (daily) { // 오늘의 배치를 시작하면 연속 기록 갱신 (하루 빠지면 1부터, 벌은 없음)
      const last = Juice.load('streakDay', 0), n = L.nextStreak(Juice.load('streak', 0), last, today());
      streakNow = last !== today();
      Juice.save('streak', n); Juice.save('streakDay', today());
    } else streakNow = false;
    s = L.newRun(P, chal ? chal.seed : daily ? today() : (Math.random() * 2 ** 31) | 0);
    locked = false; $('end').classList.add('hide');
    buildBoard(); render(); showFinger();
    if (firstRun) $('howto').open = true;
  }

  function texts() {
    $('title').textContent = '🐦 ' + T('title'); $('lMoves').textContent = T('moves'); $('lScore').textContent = T('score');
    $('hint').textContent = T('hint'); $('firstHint').hidden = !firstRun; $('rulesTitle').textContent = T('rulesTitle');
    $('rules').innerHTML = T('rules').map((t, k) => `<p>${k + 1}. ${t}</p>`).join('');
    $('legendTitle').textContent = T('legend');
    $('legendBirds').innerHTML = [0, 1, 2, 3, 4, 5].map((c) => `<span class="lg">${birdImg(c)}</span>`).join('');
    const tapStart = (isDaily) => () => { Juice.sfx('tap'); start(isDaily); };
    $('again').textContent = T('again'); $('again').onclick = tapStart(false); $('dailyBtn').onclick = tapStart(true); $('dailyAgain').onclick = tapStart(true);
    $('dailyBtn').textContent = T('dailyOn'); $('dailyAgain').textContent = T('againDaily'); $('firstHint').textContent = T('firstHint');
    $('undo').onclick = onUndo;
    [0, 1].forEach((n) => { $('offer' + n).onclick = () => { if (locked || !s.offer) return; Juice.sfx('up'); L.chooseMission(s, n); render(); }; });
    $('share').textContent = T('share');
    $('share').onclick = async () => {
      try { await navigator.clipboard.writeText(shareLine); } catch (e) { const ta = document.createElement('textarea'); ta.value = shareLine; document.body.appendChild(ta); ta.select(); try { document.execCommand('copy'); } catch (e2) { /* 직접 복사 */ } ta.remove(); }
      $('shareMsg').textContent = T('shared'); Juice.sfx('coin');
    };
    $('chalTitle').textContent = T('challengeTitle'); $('copy').textContent = T('copy'); $('goBtn').textContent = T('go');
    $('friendCode').placeholder = T('codePlaceholder');
    $('copy').onclick = async () => {
      const v = $('myCode').value;
      try { await navigator.clipboard.writeText(v); } catch (e) { $('myCode').select(); try { document.execCommand('copy'); } catch (e2) { /* 직접 복사 */ } }
      $('chalMsg').textContent = T('copied'); Juice.sfx('coin');
    };
    $('goBtn').onclick = () => {
      const c = L.decodeChallenge($('friendCode').value);
      if (!c) { $('chalMsg').textContent = T('badCode'); Juice.sfx('error'); return; }
      $('chalMsg').textContent = ''; $('friendCode').value = ''; Juice.sfx('tap'); start(c);
    };
    $('mute').onclick = () => { Juice.mute(); $('mute').textContent = localStorage.getItem('kit:muted') === '1' ? T('muteOn') : T('muteOff'); };
    $('mute').textContent = localStorage.getItem('kit:muted') === '1' ? T('muteOn') : T('muteOff');
  }

  (async function init() {
    texts();
    const res = await fetch('balance.json', { cache: 'no-store' });
    P = L.paramsFrom(await res.json());
    start();
  })();
})();
