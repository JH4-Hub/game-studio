// 해시계 말뚝 — 화면·입력·연출. 규칙은 logic.js
(function () {
  'use strict';
  const L = window.SundialLogic, J = window.Juice;
  const $ = (id) => document.getElementById(id);
  const W = 360, GY = 190; // 화면 너비, 땅 높이
  const px = (x) => 10 + x * 3.4; // 가로 0~100 → 화면 좌표
  let s, P, daily = false, running = false, lastTs = 0, best = J.load('best', 0), fingerShown = false;
  const todayStr = () => new Date().toISOString().slice(0, 10);

  function sky(t) { // 낮 → 노을
    const k = Math.min(1, t / P.time);
    const mix = (a, b) => a.map((v, i) => Math.round(v + (b[i] - v) * k));
    return [mix([135, 206, 250], [255, 140, 90]), mix([255, 238, 190], [120, 60, 120])];
  }
  const rgb = (c) => `rgb(${c.join(',')})`;

  function flowerSvg(f) {
    const x = px(f.x), p = Math.min(1, f.shade / P.shadeNeed);
    // 그림은 art/ 의 SVG (살아남: flower-alive, 시듦: flower-wilt). 줄기 밑동이 땅(GY)에 닿도록 놓는다.
    const pic = `<image href="art/${f.alive ? 'flower-alive' : 'flower-wilt'}.svg" x="${x - 24}" y="${GY - 40}" width="48" height="48"/>`;
    if (f.alive) return `<g>${pic}</g>`;
    // 진행 고리는 땅 속 아래쪽(그림자 끝 점과 겹치지 않게)에 그린다
    const arc = 2 * Math.PI * 9;
    return `<g>${pic}
      <circle cx="${x}" cy="${GY + 22}" r="9" fill="none" stroke="#fff6" stroke-width="3"/>
      <circle cx="${x}" cy="${GY + 22}" r="9" fill="none" stroke="#4ade80" stroke-width="3" stroke-dasharray="${arc * p} ${arc}" transform="rotate(-90 ${x} ${GY + 22})"/></g>`;
  }

  function draw() {
    const [top, bot] = sky(s.t);
    const a = L.sunAngle(P, s.t), clouded = L.clouded(s, s.t);
    const sx = W / 2 - Math.cos(a) * 160, sy = GY - 10 - Math.sin(a) * 150;
    let g = `<defs><linearGradient id="sk" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${rgb(top)}"/><stop offset="1" stop-color="${rgb(bot)}"/></linearGradient></defs>
      <rect width="${W}" height="230" fill="url(#sk)"/>
      <path d="M${W / 2 - 160 * Math.cos(P.sunStart * Math.PI)} ${GY - 10 - 150 * Math.sin(P.sunStart * Math.PI)}" fill="none"/>`;
    { // 해의 길(점선 호): 판 내내 보이고, 지나간 부분은 흐리게
      const pts = []; for (let i = 0; i <= 24; i++) { const aa = Math.PI * (P.sunStart + (P.sunEnd - P.sunStart) * i / 24); pts.push(`${(W / 2 - Math.cos(aa) * 160).toFixed(1)},${(GY - 10 - Math.sin(aa) * 150).toFixed(1)}`); }
      g += `<polyline points="${pts.join(' ')}" fill="none" stroke="#fff" stroke-width="3" stroke-dasharray="2 7" stroke-linecap="round" opacity=".8"/>`;
      if (s.round === 0 && s.stakes.length < 1) g += `<text x="${W / 2}" y="${GY - 10 - 150 - 8}" text-anchor="middle" font-size="15" font-weight="900" fill="#fff" stroke="#1b1530" stroke-width="3" paint-order="stroke">${T('sunPath')}</text>`;
    }
    g += `<image href="art/sun.svg" x="${sx - 32}" y="${sy - 32}" width="64" height="64" opacity="${clouded ? .45 : 1}"/>`;
    g += `<circle cx="${sx}" cy="${sy}" r="6" fill="#fff" stroke="#e8590c" stroke-width="2.5"/>`;
    if (s.cloud) {
      const k = (s.t - s.cloud.from) / (s.cloud.to - s.cloud.from);
      const cx = sx + (k - 0.5) * -30 - 0, op = clouded ? 1 : s.t < s.cloud.from ? Math.max(0, 1 - (s.cloud.from - s.t) / 3) * .5 : 0;
      g += `<g opacity="${op}" fill="#fff"><ellipse cx="${cx}" cy="${sy}" rx="34" ry="14"/><ellipse cx="${cx - 18}" cy="${sy + 4}" rx="20" ry="11"/><ellipse cx="${cx + 20}" cy="${sy + 4}" rx="22" ry="11"/></g>`;
    }
    g += `<rect y="${GY}" width="${W}" height="${230 - GY}" fill="#7a5a33"/><rect y="${GY}" width="${W}" height="6" fill="#4f9a47"/>`;
    // 그림자: 땅 위에 누운 띠 (해가 가려지면 흐려짐)
    s.stakes.forEach((st) => {
      const seg = L.segment(s, st, s.t);
      const lo = px(Math.max(0, seg.lo)), hi = px(Math.min(100, seg.hi));
      g += `<rect x="${lo}" y="${GY - 1}" width="${Math.max(2, hi - lo)}" height="12" rx="5" fill="#1b1530" opacity="${clouded ? .18 : .62}"/>`;
      // 그림자 끝: 말뚝 → 끝점 선 + 점 + 방향 화살표
      const x0 = px(st.x), x1 = px(Math.max(0, Math.min(100, st.x + seg.reach))), dir = seg.reach >= 0 ? 1 : -1, yy = GY + 5;
      if (Math.abs(x1 - x0) > 4) g += `<line x1="${x0}" y1="${yy}" x2="${x1}" y2="${yy}" stroke="#ffd166" stroke-width="2" stroke-dasharray="3 3" opacity="${clouded ? .4 : .9}"/><circle cx="${x1}" cy="${yy}" r="4.5" fill="#ffd166" stroke="#1b1530" stroke-width="1.5"/><polygon points="${x1 + dir * 9},${yy} ${x1 + dir * 4},${yy - 4.5} ${x1 + dir * 4},${yy + 4.5}" fill="#ffd166" opacity="${clouded ? .4 : .95}"/>`;
    });
    s.flowers.forEach((f, i) => { g += flowerSvg(f); g += `<text x="${px(f.x)}" y="${GY - 44}" text-anchor="middle" font-size="15" font-weight="900" fill="#fff" stroke="#1b1530" stroke-width="3.5" paint-order="stroke">${'①②③④⑤⑥⑦⑧'[i] || i + 1}</text>`; });
    s.stakes.forEach((st) => {
      g += `<rect x="${px(st.x) - 3}" y="${GY - s.h * 1.1}" width="6" height="${s.h * 1.1}" rx="2" fill="#5b3a1e"/><polygon points="${px(st.x) - 3},${GY - s.h * 1.1} ${px(st.x) + 3},${GY - s.h * 1.1} ${px(st.x)},${GY - s.h * 1.1 - 7}" fill="#8a5a2b"/>`;
    });
    if (s.phase === 'play' && s.stakes.length < P.stakes) { // 움직이는 말뚝
      const x = px(L.stakeX(s));
      g += `<rect x="${x - 3}" y="${GY - s.h * 1.1}" width="6" height="${s.h * 1.1}" rx="2" fill="#ffd166" stroke="#5b3a1e" stroke-width="1.5"/><polygon points="${x - 3},${GY - s.h * 1.1} ${x + 3},${GY - s.h * 1.1} ${x},${GY - s.h * 1.1 - 7}" fill="#ffd166"/>
        <path d="M${x - 14} ${GY + 22} L${x - 20} ${GY + 22} M${x + 14} ${GY + 22} L${x + 20} ${GY + 22}" stroke="#fff8" stroke-width="2"/>`;
    }
    $('field').innerHTML = g;
  }

  function note(text) {
    const el = document.createElement('div'); el.className = 'big-note'; el.textContent = text;
    $('fieldwrap').appendChild(el); setTimeout(() => el.remove(), 1100);
  }

  function hud() {
    $('score').textContent = s.score;
    $('roundLab').textContent = T('round', s.round + 1, P.rounds);
    $('best').textContent = T('bestLine', best);
    const left = P.stakes - s.stakes.length;
    $('plant').textContent = left > 0 ? `${T('plant')} (${left})` : T('stakesDone');
    $('plant').disabled = left <= 0 || s.phase !== 'play';
    $('msg').textContent = L.clouded(s, s.t) ? T('cloud') : left > 0 ? T('stakesLeft', left) : T('stakesDone');
    $('finger').hidden = !(s.round === 0 && s.stakes.length === 0 && !fingerShown && s.phase === 'play');
  }

  function plant() {
    if (!running || s.phase !== 'play') return;
    const st = L.place(s);
    if (!st) return;
    fingerShown = true;
    J.sfx('tap'); J.bump($('fieldwrap'));
    hud();
  }

  function frame(ts) {
    if (!running) return;
    const dt = Math.min(0.1, (ts - lastTs) / 1000 || 0); lastTs = ts;
    const speed = s.stakes.length >= P.stakes ? 2 : 1; // 다 박았으면 두 배 빠르게 지켜봄
    L.tick(s, dt * speed);
    while (s.events.length) {
      const e = s.events.shift();
      if (e.type === 'bloom') { const r = $('field').getBoundingClientRect(); J.sfx('coin'); J.burst(r.left + px(e.x) / W * r.width, r.top + GY / 230 * r.height - 10, '#ff7eb6', 14); note(T('bloom')); }
    }
    draw(); hud();
    if (s.phase !== 'play') { endRound(); return; }
    requestAnimationFrame(frame);
  }

  const wiltText = (r) => (r.wilted || []).map((w) => T('wilt', w.no, w.shade, P.shadeNeed)).join('\n');

  function endRound() {
    running = false;
    const r = s.last;
    if (s.phase === 'done') {
      const prev = best; best = Math.max(best, s.score);
      const key = daily ? 'dailyBest' : 'best';
      if (daily) { const d = J.load('dailyBest', { date: '', best: 0 }); if (d.date !== todayStr() || s.score > d.best) J.save('dailyBest', { date: todayStr(), best: s.score }); }
      else J.save('best', best);
      $('doneOv').hidden = false;
      $('dnTitle').textContent = T('doneTitle');
      $('dnStars').textContent = `★ ${L.totalStars(s)} / ${P.rounds * 3}`;
      $('dnTotal').textContent = T('total', s.score);
      $('dnNew').textContent = (!daily && s.score > prev) ? T('newBest') : '';
      $('dnCredit').textContent = r.topCount > 0 ? T('credit', r.top, r.topCount) : T('creditNone');
      $('dnWilt').textContent = wiltText(r);
      $('dnBest').textContent = T('bestLine', best);
      J.sfx(r.stars >= 2 ? 'win' : 'lose');
    } else {
      $('roundOv').hidden = false;
      $('roText').textContent = T('roundEnd', r.alive, r.n);
      $('roStars').textContent = T('stars', r.stars);
      $('roGain').textContent = T('gain', r.gain);
      $('roCredit').textContent = r.topCount > 0 ? T('credit', r.top, r.topCount) : T('creditNone');
      $('roWilt').textContent = wiltText(r);
      $('roNote').textContent = r.stars === 3 ? T('perfect') : r.stars < 3 && r.n - r.alive === 1 ? T('nearMiss', r.stars + 1) : '';
      J.sfx(r.stars >= 2 ? 'win' : 'up');
    }
  }

  function begin(isDaily) {
    daily = isDaily;
    const seed = isDaily ? L.dateSeed('sundial:' + todayStr()) : (Math.random() * 2 ** 31) | 0;
    s = L.newRun(P, seed);
    ['startOv', 'roundOv', 'doneOv'].forEach((i) => { $(i).hidden = true; });
    running = true; lastTs = performance.now(); draw(); hud(); requestAnimationFrame(frame);
  }

  function labels() {
    document.title = T('title');
    $('stTitle').textContent = '☀️ ' + T('title'); $('stSub').textContent = T('sub'); $('stHint').textContent = T('startHint');
    const d = J.load('dailyBest', { date: '', best: 0 });
    $('stToday').textContent = T('todayBest', d.date === todayStr() ? d.best : 0);
    $('startBtn').textContent = T('start'); $('dailyBtn').textContent = T('daily');
    $('roNext').textContent = T('next'); $('dnAgain').textContent = T('again'); $('dnDaily').textContent = T('daily');
    $('rulesTitle').textContent = T('rulesTitle'); $('rules').textContent = T('rules');
  }

  $('fieldwrap').addEventListener('pointerdown', (e) => { e.preventDefault(); plant(); });
  $('plant').addEventListener('pointerdown', (e) => { e.preventDefault(); plant(); });
  $('startBtn').onclick = () => begin(false);
  $('dailyBtn').onclick = () => begin(true);
  $('dnAgain').onclick = () => begin(false);
  $('dnDaily').onclick = () => begin(true);
  $('roNext').onclick = () => { $('roundOv').hidden = true; L.nextRound(s); running = true; lastTs = performance.now(); draw(); hud(); requestAnimationFrame(frame); };

  (async function init() {
    labels();
    const res = await fetch('balance.json', { cache: 'no-store' });
    P = L.paramsFrom(await res.json());
    s = L.newRun(P, 1); draw(); hud();
    // 손가락 안내 위치: 땅 위쪽 가운데
    const f = $('finger'); f.style.left = '58%'; f.style.top = '48%';
    $('plant').disabled = true;
  })();
})();
