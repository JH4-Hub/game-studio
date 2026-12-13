// 해시계 말뚝 — 화면·입력·연출. 규칙은 logic.js
(function () {
  'use strict';
  const L = window.SundialLogic, J = window.Juice;
  const $ = (id) => document.getElementById(id);
  const W = 360, H = 244, GY = 190; // 화면 너비·높이(글자가 땅 아래 잘리지 않게 H), 땅 높이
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
      <circle cx="${x}" cy="${GY + 22}" r="9" fill="none" stroke="#4ade80" stroke-width="3" stroke-dasharray="${arc * p} ${arc}" transform="rotate(-90 ${x} ${GY + 22})"/>
      <text x="${x}" y="${GY + 40}" text-anchor="middle" font-size="14" font-weight="900" fill="#fff" stroke="#1b1530" stroke-width="3" paint-order="stroke" font-family="sans-serif">${P.shadeNeed - f.shade > P.time - s.t + 1e-6 ? T('giveUp') : T('shadeLeft', Math.max(0, P.shadeNeed - f.shade))}</text></g>`;
  }

  function draw() {
    const [top, bot] = sky(s.t);
    const a = L.sunAngle(P, s.t), clouded = L.clouded(s, s.t);
    const sx = W / 2 - Math.cos(a) * 160, sy = GY - 10 - Math.sin(a) * 150;
    let g = `<defs><linearGradient id="sk" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${rgb(top)}"/><stop offset="1" stop-color="${rgb(bot)}"/></linearGradient></defs>
      <rect width="${W}" height="${H}" fill="url(#sk)"/>
      <path d="M${W / 2 - 160 * Math.cos(P.sunStart * Math.PI)} ${GY - 10 - 150 * Math.sin(P.sunStart * Math.PI)}" fill="none"/>`;
    { // 해의 길(점선 호): 판 내내 보이고, 지나간 부분은 흐리게
      const pts = []; for (let i = 0; i <= 24; i++) { const aa = Math.PI * (P.sunStart + (P.sunEnd - P.sunStart) * i / 24); pts.push(`${(W / 2 - Math.cos(aa) * 160).toFixed(1)},${(GY - 10 - Math.sin(aa) * 150).toFixed(1)}`); }
      g += `<polyline points="${pts.join(' ')}" fill="none" stroke="#fff" stroke-width="3" stroke-dasharray="2 7" stroke-linecap="round" opacity=".8"/>`;
      if (s.round === 0 && s.stakes.length < 1) g += `<text x="${W / 2}" y="${GY - 10 - 150 - 8}" text-anchor="middle" font-size="15" font-weight="900" fill="#fff" stroke="#1b1530" stroke-width="3" paint-order="stroke">${T('sunPath')}</text>`;
    }
    g += `<image href="art/sun.svg" x="${sx - 32}" y="${sy - 32}" width="64" height="64" opacity="${clouded ? .45 : 1}"/>`;
    g += `<circle cx="${sx}" cy="${sy}" r="6" fill="#fff" stroke="#e8590c" stroke-width="2.5"/>`;
    g += `<text x="${Math.max(34, Math.min(W - 34, sx))}" y="${Math.max(16, sy - 38)}" text-anchor="middle" font-size="13" font-weight="900" fill="#fff" stroke="#1b1530" stroke-width="3" paint-order="stroke" font-family="sans-serif">${T('sunLeft', Math.max(0, P.time - s.t))}</text>`;
    if (s.cloud) {
      const k = (s.t - s.cloud.from) / (s.cloud.to - s.cloud.from);
      const cx = sx + (k - 0.5) * -30 - 0, op = clouded ? 1 : s.t < s.cloud.from ? Math.max(0, 1 - (s.cloud.from - s.t) / 3) * .5 : 0;
      g += `<g opacity="${op}" fill="#fff"><ellipse cx="${cx}" cy="${sy}" rx="34" ry="14"/><ellipse cx="${cx - 18}" cy="${sy + 4}" rx="20" ry="11"/><ellipse cx="${cx + 20}" cy="${sy + 4}" rx="22" ry="11"/></g>`;
    }
    g += `<rect y="${GY}" width="${W}" height="${H - GY}" fill="#7a5a33"/><rect y="${GY}" width="${W}" height="6" fill="#4f9a47"/>`;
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
      if (e.type === 'bloom') { const r = $('field').getBoundingClientRect(); J.sfx('coin'); J.burst(r.left + px(e.x) / W * r.width, r.top + GY / H * r.height - 10, '#ff7eb6', 14); note(T('bloom')); }
    }
    draw(); hud();
    if (s.phase !== 'play') { endRound(); return; }
    requestAnimationFrame(frame);
  }

  const BAND = ['#ffd166', '#5eead4', '#c4a1ff', '#ff9aa2', '#a5d8ff'];
  // 결과 그림: 땅 위에 말뚝별 그늘 띠(말뚝마다 한 줄) + 꽃 위치(산 꽃 분홍, 시든 꽃 회색) + 말뚝 위치.
  // 도형만 써서 화면에도, 저장 그림(PNG)에도 같이 쓴다.
  function bandsSvg(r, title, sub) {
    // 글자는 휴대폰 카드에서 0.8배로 줄어 보이므로 크게 잡는다 (띠 행 간격 20 → 3줄 + 땅은 항상 같은 자리)
    const w = 360, hd = title ? 44 : 0, gx = (x) => 10 + x * 3.4, gy = hd + 74, h = gy + 58;
    let g = `<rect width="${w}" height="${h}" fill="#2a1f3d"/>`;
    if (title) g += `<text x="12" y="20" font-size="16" font-weight="900" fill="#ffd166" font-family="sans-serif">${title}</text><text x="12" y="38" font-size="13" fill="#fff" font-family="sans-serif">${sub}</text>`;
    r.spans.forEach((sp, i) => {
      const y = hd + 8 + i * 20, c = BAND[i % BAND.length];
      g += `<rect x="${gx(sp.lo)}" y="${y}" width="${Math.max(3, gx(sp.hi) - gx(sp.lo))}" height="16" rx="8" fill="${c}" opacity=".85"/>`
        + `<text x="${gx(sp.lo) + 6}" y="${y + 12}" font-size="13" font-weight="900" fill="#1b1530" font-family="sans-serif">${T('bandLab', i + 1)}</text>`
        + `<line x1="${gx(sp.x)}" y1="${y - 2}" x2="${gx(sp.x)}" y2="${gy}" stroke="${c}" stroke-width="2" stroke-dasharray="2 3" opacity=".8"/>`;
    });
    g += `<rect y="${gy}" width="${w}" height="${h - gy}" fill="#7a5a33"/><rect y="${gy}" width="${w}" height="4" fill="#4f9a47"/>`;
    r.spans.forEach((sp, i) => { g += `<rect x="${gx(sp.x) - 3}" y="${gy - 14}" width="6" height="14" rx="2" fill="${BAND[i % BAND.length]}" stroke="#5b3a1e" stroke-width="1"/>`; });
    r.field.forEach((f, i) => {
      const x = gx(f.x);
      g += f.alive
        ? `<circle cx="${x}" cy="${gy + 18}" r="9" fill="#ff7eb6" stroke="#fff" stroke-width="2"/><circle cx="${x}" cy="${gy + 18}" r="3.5" fill="#ffd166"/>`
        : `<circle cx="${x}" cy="${gy + 18}" r="9" fill="#9a8f80" stroke="#fff6" stroke-width="2"/><path d="M${x - 4} ${gy + 14} L${x + 4} ${gy + 22} M${x + 4} ${gy + 14} L${x - 4} ${gy + 22}" stroke="#3b2f2a" stroke-width="2"/>`;
      g += `<text x="${x}" y="${gy + 46}" text-anchor="middle" font-size="15" font-weight="900" fill="#fff" font-family="sans-serif">${'①②③④⑤⑥⑦⑧'[i] || i + 1}</text>`;
    });
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}">${g}</svg>`;
  }

  function savePicture() {
    const r = s.last, svg = bandsSvg(r, T('imgTitle', s.score), T('imgSub', r.alive, r.n));
    const img = new Image();
    img.onload = () => {
      const c = document.createElement('canvas'); c.width = 720; c.height = Math.round(720 * img.height / img.width);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      c.toBlob((b) => {
        if (!b) return;
        const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = 'sundial-stake.png';
        document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
        $('dnSave').textContent = T('saved'); setTimeout(() => { $('dnSave').textContent = T('save'); }, 1500);
      }, 'image/png');
    };
    img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
  }

  const wiltText = (r) => (r.wilted || []).map((w) => T('wilt', w.no, w.shade, P.shadeNeed)).join('\n');

  function endRound() {
    running = false;
    const r = s.last;
    if (s.phase === 'done') {
      const prev = best; best = Math.max(best, s.score);
      const d0 = J.load('dailyBest', { date: '', best: 0 });
      const ref = daily ? (d0.date === todayStr() ? d0.best : 0) : prev;
      if (daily) {
        const d = d0; if (d.date !== todayStr() || s.score > d.best) J.save('dailyBest', { date: todayStr(), best: s.score });
        const sk = J.load('dailyStreak', { date: '', n: 0 });
        if (sk.date !== todayStr()) { const y = new Date(Date.now() - 864e5).toISOString().slice(0, 10); J.save('dailyStreak', { date: todayStr(), n: sk.date === y ? sk.n + 1 : 1 }); }
      }
      else J.save('best', best);
      $('doneOv').hidden = false;
      $('dnTitle').textContent = T('doneTitle');
      $('dnStars').textContent = `★ ${L.totalStars(s)} / ${P.rounds * 3}`;
      $('dnTotal').textContent = T('total', s.score);
      $('dnNew').textContent = (!daily && s.score > prev) ? T('newBest') : '';
      $('dnCredit').textContent = r.topCount > 0 ? T('credit', r.top, r.topCount) : T('creditNone');
      $('dnWilt').textContent = wiltText(r);
      $('dnOver').textContent = T('overlap', r.overlap);
      $('dnBands').innerHTML = bandsSvg(r);
      $('dnBest').textContent = T('bestLine', daily ? Math.max(ref, s.score) : best);
      $('dnGap').textContent = ref > 0 && s.score < ref ? T('gapLine', ref - s.score) : '';
      J.sfx(r.stars >= 2 ? 'win' : 'lose');
    } else {
      $('roundOv').hidden = false;
      $('roText').textContent = T('roundEnd', r.alive, r.n);
      $('roStars').textContent = T('stars', r.stars);
      $('roGain').textContent = T('gain', r.gain);
      $('roCredit').textContent = r.topCount > 0 ? T('credit', r.top, r.topCount) : T('creditNone');
      $('roWilt').textContent = wiltText(r);
      $('roOver').textContent = T('overlap', r.overlap);
      $('roBands').innerHTML = bandsSvg(r);
      $('roNote').textContent = r.stars === 3 ? T('perfect') : r.stars < 3 && r.n - r.alive === 1 ? T('nearMiss', r.stars + 1) : '';
      J.sfx(r.stars >= 2 ? 'win' : 'up');
    }
  }

  function begin(isDaily, sameSeed) {
    daily = isDaily;
    const seed = sameSeed != null ? sameSeed : isDaily ? L.dateSeed('sundial:' + todayStr()) : (Math.random() * 2 ** 31) | 0;
    s = L.newRun(P, seed);
    ['startOv', 'roundOv', 'doneOv'].forEach((i) => { $(i).hidden = true; });
    running = true; lastTs = performance.now(); draw(); hud(); requestAnimationFrame(frame);
  }

  function labels() {
    document.title = T('title');
    $('stTitle').textContent = '☀️ ' + T('title'); $('stSub').textContent = T('sub'); $('stHint').textContent = T('startHint');
    const d = J.load('dailyBest', { date: '', best: 0 });
    $('stToday').textContent = T('todayBest', d.date === todayStr() ? d.best : 0);
    { const sk = J.load('dailyStreak', { date: '', n: 0 }), y = new Date(Date.now() - 864e5).toISOString().slice(0, 10); $('stStreak').textContent = T('streak', sk.date === todayStr() || sk.date === y ? sk.n : 0); }
    $('startBtn').textContent = T('start'); $('dailyBtn').textContent = T('daily');
    $('roNext').textContent = T('next'); $('dnSave').textContent = T('save'); $('dnSave').onclick = savePicture; $('dnAgain').textContent = T('again'); $('dnDaily').textContent = T('daily');
    $('rulesTitle').textContent = T('rulesTitle'); $('rules').textContent = T('rules');
  }

  $('fieldwrap').addEventListener('pointerdown', (e) => { e.preventDefault(); plant(); });
  $('plant').addEventListener('pointerdown', (e) => { e.preventDefault(); plant(); });
  $('startBtn').onclick = () => begin(false);
  $('dailyBtn').onclick = () => begin(true);
  $('dnAgain').onclick = () => begin(daily, s.seed); // 같은 꽃밭·구름으로 다시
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
