// 박쥐 메아리 — 화면·입력·연출. 규칙은 logic.js
(function () {
  'use strict';
  const L = window.BatEchoLogic, J = window.Juice, T = window.T;
  const $ = (id) => document.getElementById(id);
  let lit = null, s, P, mark = false, daily = false, firstRun = true, lastCell = -1, finger = null;

  // 메아리 음: 숫자가 클수록 낮고 길게 '삐-용'
  function ping(v) {
    if (v == null || !isFinite(v)) return;
    try {
      const AC = window.AudioContext || window.webkitAudioContext; if (!AC || localStorage.getItem('kit:muted') === '1') return;
      window.__ac = window.__ac || new AC();
      const ac = window.__ac, t = ac.currentTime, f = Math.max(300, 1100 - v * 90), d = 0.12 + v * 0.03;
      const o = ac.createOscillator(), g = ac.createGain();
      o.type = 'sine'; o.frequency.setValueAtTime(f * 1.5, t); o.frequency.exponentialRampToValueAtTime(f, t + d);
      g.gain.setValueAtTime(0.07, t); g.gain.exponentialRampToValueAtTime(0.0001, t + d + 0.1);
      o.connect(g).connect(ac.destination); o.start(t); o.stop(t + d + 0.12);
    } catch (e) { /* 소리 없이 진행 */ }
  }

  function bigText(t, ms) { const b = $('big'); b.textContent = t; b.classList.add('on'); clearTimeout(bigText.t); bigText.t = setTimeout(() => b.classList.remove('on'), ms || 1000); }
  // 최고 경신 글자는 '찾았다!' 와 겹치지 않게 따로 띄운다
  function bestText(t, ms) { const b = $('bestBig'); b.textContent = t; b.classList.add('on'); clearTimeout(bestText.t); bestText.t = setTimeout(() => b.classList.remove('on'), ms || 1400); }
  function tag(t) { $('tag').textContent = t || ''; }
  let beaten = false, baseBest = 0;
  function best() { return J.load(daily ? 'bestDaily' : 'best', 0); }

  function hue(v) { return `hsl(${Math.max(0, 50 - v * 9)}, 85%, ${58 - Math.min(v, 7) * 2}%)`; }

  function render() {
    const c = s.cave, N = c.size;
    const trail = s.phase === 'play' ? [] : L.missPath(s);
    const g = $('grid');
    g.style.gridTemplateColumns = `repeat(${N}, 1fr)`; g.style.gridTemplateRows = `repeat(${N}, 1fr)`;
    g.innerHTML = '';
    const done = s.phase !== 'play';
    const missed = s.phase === 'missed' || (s.phase === 'won' && !s.history[s.history.length - 1].found);
    const bf = missed ? L.bestFirst(c) : null;
    $('gemNote').hidden = !(s.phase === 'play' && c.gems.length > 1); $('gemNote').textContent = T('gemNote');
    for (let i = 0; i < N * N; i++) {
      const b = document.createElement('button');
      b.className = 'c'; b.dataset.i = i;
      if (c.rock[i]) b.classList.add('rock');
      const tp = s.taps.find((t) => t.cell === i);
      if (tp) { b.classList.add('hit'); b.textContent = tp.value; b.style.color = hue(tp.value); }
      else if (s.marks[i]) b.classList.add('mark');
      if (i === lastCell && tp) b.classList.add('last');
      if (done && c.gems.includes(i)) b.classList.add('gem');
      if (missed && bf && bf.cell === i) b.classList.add('bestFirst');
      if (s.phase === 'missed' || (s.phase === 'won' && !s.history[s.history.length - 1].found)) { if (trail.includes(i) && !c.gems.includes(i) && !tp) b.classList.add('trail'); else if (trail.includes(i) && tp) b.classList.add('trailEnd'); }
      if (lit && lit.includes(i)) b.classList.add('lit');
      b.onclick = () => onTap(i);
      g.appendChild(b);
    }
    lastPath = (s.phase === 'missed' || (s.phase === 'won' && !s.history[s.history.length - 1].found)) ? trail : [];
    drawPath(lastPath);
    $('score').textContent = T('score', s.score) + (s.streak > 0 ? ' · ' + T('streakHud', s.streak, Math.round(L.streakBonus(s.streak) * 100)) : '');
    $('cave').textContent = s.endless ? T('caveMore', s.caveNo) : T('cave', s.caveNo, P.caves);
    $('cond').className = (s.phase === 'play' && c.cond && !s.hintUsed) ? 'tappable' : '';
    $('cond').textContent = c.cond ? T('cond')[c.cond] + (s.phase === 'play' && !s.hintUsed ? T('condTap') : '') : T('condNone');
    $('energy').textContent = T('energy', s.energy, P.energy);
    $('hbest').textContent = T('hudBest', Math.max(best(), s.score));
    $('markBtn').textContent = mark ? T('markOn') : T('markOff');
    $('markBtn').hidden = done;
    $('nextBtn').hidden = !(s.phase === 'cleared' || s.phase === 'missed');
    $('nextBtn').textContent = T('next');
    if (s.phase === 'play' && !s.taps.length) tag(firstRun ? T('firstTip') : T('gemsLeft', c.gems.length));
    if (firstRun && s.phase === 'play' && !s.taps.length) showFinger(); else hideFinger();
    $('grid').classList.toggle('memo', mark && s.phase === 'play');
    if (mark && s.phase === 'play') tag(T('memoTip'));
  }

  // 놓친 뒤 걸은 길을 칸 가운데를 잇는 점선으로 그린다 (규칙은 logic.missPath, 여기는 그림만)
  let lastPath = [];
  function drawPath(path) {
    const zone = document.querySelector('.zone-play'), g = $('grid');
    let svg = $('pathSvg');
    if (!svg) {
      svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      svg.id = 'pathSvg'; svg.setAttribute('aria-hidden', 'true'); zone.appendChild(svg);
    }
    svg.innerHTML = '';
    if (!path || path.length < 2) { svg.style.display = 'none'; return; }
    const ox = g.offsetLeft, oy = g.offsetTop;
    svg.style.display = ''; svg.style.left = ox + 'px'; svg.style.top = oy + 'px';
    svg.style.width = g.offsetWidth + 'px'; svg.style.height = g.offsetHeight + 'px';
    svg.setAttribute('viewBox', `0 0 ${g.offsetWidth} ${g.offsetHeight}`);
    const pts = path.map((i) => { const c = g.children[i]; return (c.offsetLeft - ox + c.offsetWidth / 2) + ',' + (c.offsetTop - oy + c.offsetHeight / 2); });
    const line = document.createElementNS('http://www.w3.org/2000/svg', 'polyline');
    line.setAttribute('points', pts.join(' '));
    svg.appendChild(line);
  }
  window.addEventListener('resize', () => drawPath(lastPath));

  function showFinger() {
    hideFinger();
    const c = s.cave, mid = c.open.find((i) => i % c.size >= 1 && Math.floor(i / c.size) >= 1) || c.open[0];
    const cell = $('grid').children[mid]; if (!cell) return;
    const gr = $('grid').getBoundingClientRect(), r = cell.getBoundingClientRect(), z = document.querySelector('.zone-play').getBoundingClientRect();
    finger = document.createElement('div'); finger.className = 'finger'; finger.textContent = '👆';
    finger.style.left = (r.left - z.left + r.width / 3) + 'px'; finger.style.top = (r.top - z.top + r.height / 2) + 'px';
    document.querySelector('.zone-play').appendChild(finger);
  }
  function hideFinger() { if (finger) { finger.remove(); finger = null; } }

  function onTap(i) {
    if (s.phase !== 'play') return;
    hideFinger();
    if (mark) { if (L.toggleMark(s, i)) { J.sfx('tap'); render(); } return; }
    if (lit) { lit = null; document.querySelectorAll('#grid .lit').forEach((e) => e.classList.remove('lit')); }
    const r = L.tap(s, i);
    const el = $('grid').children[i], rc = el.getBoundingClientRect();
    if (r.type === 'rock') { J.sfx('error'); J.shake(el); tag(T('tipRock')); return; }
    if (r.type === 'again') { tag(T('tipEcho', r.value)); ping(r.value); return; }
    if (r.type === 'echo') {
      firstRun = false; lastCell = i; ping(r.value); J.pop(String(r.value), rc.left + rc.width / 2, rc.top, hue(r.value));
      tag(T('tipEcho', r.value));
      if (r.out) { J.sfx('lose'); J.flash('#ff6b6b33'); bigText(T('missBig'), 1400); tag(T('trailTip') + ' ' + T('bestFirstTip', L.bestFirst(s.cave).taps)); }
      else if (s.energy === 1) tag(T('lastEnergy'));
      render();
      if (s.phase === 'won') setTimeout(finish, 1600);
      return;
    }
    if (r.type === 'gem') {
      firstRun = false;
      J.sfx(s.phase === 'won' ? 'win' : 'coin'); J.burst(rc.left + rc.width / 2, rc.top + rc.height / 2, '#ffd166', 24); J.buzz(30);
      bigText(T('foundBig', r.pts) + (r.bonus > 0 ? T('bonusTag', Math.round(r.bonus * 100)) : ''), 1200);
      if (!beaten && baseBest > 0 && s.score > baseBest) { beaten = true; setTimeout(() => bestText(T('newBestBig'), 1400), 900); }
      render();
      if (s.phase === 'won') setTimeout(finish, 1100);
    }
  }

  function finish() {
    const key = daily ? 'bestDaily' : 'best', prev = J.load(key, 0), isNew = s.score > prev;
    if (isNew) J.save(key, s.score);
    if (daily) {
      const today = L.dailySeed(), st = J.load('streak', { day: 0, n: 0 });
      if (st.day !== today) {
        const y = new Date(); y.setDate(y.getDate() - 1);
        J.save('streak', { day: today, n: st.day === L.dailySeed(y) ? st.n + 1 : 1 });
      }
    }
    $('eTitle').textContent = s.endless ? T('endMore', s.caveNo - (s.history[s.history.length - 1].found ? 0 : 1)) : T('endWin');
    const canCont = !s.endless && s.history[s.history.length - 1].found;
    $('contBtn').hidden = !canCont; $('contBtn').textContent = T('cont');
    $('eScore').textContent = T('endScore', s.score);
    $('eLine').textContent = T('endLine', s.found, Math.max(P.caves, s.history.length));
    const near = s.history.some((h) => !h.found);
    $('eNew').textContent = (isNew ? T('newBest') : '') + (isNew && near ? ' · ' : '') + (near ? T('nearMiss') : '');
    $('eGap').textContent = (!isNew && prev > s.score) ? T('gapBest', prev - s.score) : T('topBest');
    $('dAgainBtn').textContent = T('dailyAgain'); $('againBtn').textContent = T('again'); $('copyBtn').textContent = T('copy');
    // 이어 하기가 있으면 그쪽이 주 버튼, '다시 탐험'은 보조로
    $('againBtn').className = 'btn wide ' + (canCont ? 'ghost' : 'a1');
    $('endOv').hidden = false;
  }

  $('nextBtn').onclick = () => {
    if (L.nextCave(s)) { lastCell = -1; lit = null; J.sfx('whoosh'); render(); }
  };
  $('contBtn').onclick = () => { if (L.continueRun(s)) { lastCell = -1; $('endOv').hidden = true; J.sfx('whoosh'); render(); } };
  $('cond').onclick = () => {
    const h = L.condHint(s); if (!h) return;
    lit = h; J.sfx('coin'); tag(T('hintTip', h.length)); render();
  };
  $('markBtn').onclick = () => { mark = !mark; J.sfx('tap'); if (!mark) tag(''); render(); };
  $('mute').onclick = () => { const m = J.mute(); $('mute').textContent = m ? T('unmute') : T('mute'); };
  $('copyBtn').onclick = () => {
    const txt = `🦇 ${T('title')} ${T('endScore', s.score)} · ${T('endLine', s.found, Math.max(P.caves, s.history.length))}`;
    try { navigator.clipboard.writeText(txt); $('copyBtn').textContent = T('copied'); } catch (e) { /* 복사 불가 */ }
  };

  function begin(isDaily) {
    daily = !!isDaily; mark = false; lit = null; lastCell = -1; beaten = false; baseBest = best();
    s = L.newRun(P, isDaily ? L.dailySeed() : (Math.random() * 2 ** 31) | 0);
    $('startOv').hidden = true; $('endOv').hidden = true;
    render();
  }

  async function init() {
    const res = await fetch('balance.json', { cache: 'no-store' });
    P = L.paramsFrom(await res.json());
    $('ribbon').textContent = T('ribbon');
    $('sTitle').textContent = T('title'); $('sSub').textContent = T('sub');
    $('sRules').innerHTML = [T('s1'), T('s2'), T('s3')].map((t) => `<div>${t}</div>`).join('');
    $('moreT').textContent = T('moreRules');
    $('sMore').innerHTML = [T('rule1'), T('rule2'), T('rule3'), T('rule4')].map((t) => `<div>${t}</div>`).join('');
    const cell = (c, r, f, tx) => `<rect x="${4 + c * 66}" y="${4 + r * 66}" width="62" height="62" rx="10" fill="${f}"/>` + (tx ? `<text x="${35 + c * 66}" y="${48 + r * 66}" text-anchor="middle" font-size="30" font-weight="900" fill="${tx[1]}">${tx[0]}</text>` : '');
    // 그림 칸은 판 위의 바위·보석과 같은 SVG 를 써서 '세모'가 바위인지 헷갈리지 않게 한다
    $('sDiag').innerHTML = `<svg viewBox="0 0 204 136">${cell(0, 0, '#2e2a5c')}${cell(1, 0, '#1d1b34')}${cell(2, 0, '#1d1b34')}${cell(0, 1, '#2e2a5c', ['4', '#ff9d3a'])}${cell(1, 1, '#4a4660')}<image href="art/rock.svg" x="70" y="70" width="62" height="62"/>${cell(2, 1, '#103a3a')}<image href="art/gem.svg" x="145" y="79" width="45" height="45"/><path d="M35 90 L35 36 L167 36 L167 90" fill="none" stroke="#ffd166" stroke-width="4" stroke-dasharray="7 6" stroke-linecap="round"/></svg><p>${T('diagCap')}</p>`;
    $('goBtn').textContent = T('start'); $('dailyBtn').textContent = T('daily');
    const st = J.load('streak', { day: 0, n: 0 });
    $('sBest').textContent = [T('bestLine', J.load('best', 0)), T('dailyBest', J.load('bestDaily', 0)), T('streak', st.n)].filter(Boolean).join(' · ');
    $('rulesT').textContent = T('rulesT'); $('rulesB').textContent = T('rulesB');
    $('mute').textContent = T('mute');
    $('goBtn').onclick = () => begin(false);
    $('dailyBtn').onclick = () => begin(true);
    $('againBtn').onclick = () => begin(false);
    $('dAgainBtn').onclick = () => begin(true);
    s = L.newRun(P, 1); render(); // 배경에 맛보기 판
  }
  init();
})();
