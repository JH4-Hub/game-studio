// 저울 도깨비 — 화면·입력·연출. 규칙은 logic.js
(function () {
  'use strict';
  const L = window.ScaleGoblinLogic, J = window.Juice;
  const $ = (id) => document.getElementById(id);
  const COL = ['', '#9be15d', '#5ce1c6', '#5aa9ff', '#a78bfa', '#f472b6', '#ff8a5c', '#ffd166', '#ff6b6b', '#e11d48'];
  let s, running = false, last = 0, best = J.load('best', 0), P = null;

  $('best').textContent = best;

  // 무게 7 이상은 줄무늬·볼트(art/weight-heavy.svg)를 겹쳐 '무거운 추'로 보이게
  function block(w, x, y) {
    return `<g transform="translate(${x},${y})"><rect x="-17" y="-26" width="34" height="26" rx="7" fill="${COL[w]}" stroke="#0005" stroke-width="2"/>` +
      (w >= 7 ? `<image href="art/weight-heavy.svg" x="-17" y="-26" width="34" height="26"/>` : '') +
      `<text class="num" y="-8">${w}</text></g>`;
  }

  function draw() {
    const { l, r } = L.totals(s);
    const d = r - l, lim = s.P.limit;
    const ang = Math.max(-1, Math.min(1, d / lim)) * 16; // 오른쪽이 무거우면 오른쪽이 내려감
    const rad = ang * Math.PI / 180, cx = 150, cy = 110, arm = 105;
    const lx = cx - arm * Math.cos(rad), ly = cy - arm * Math.sin(rad);
    const rx = cx + arm * Math.cos(rad), ry = cy + arm * Math.sin(rad);
    const plate = (px, py, arr) => {
      let g = `<line x1="${px}" y1="${py}" x2="${px - 38}" y2="${py + 52}" stroke="#d8cfff" stroke-width="2"/>` +
              `<line x1="${px}" y1="${py}" x2="${px + 38}" y2="${py + 52}" stroke="#d8cfff" stroke-width="2"/>` +
              `<path d="M${px - 46} ${py + 52} h92 q0 12 -14 12 h-64 q-14 0 -14 -12z" fill="#c9a227" stroke="#0005" stroke-width="2"/>`;
      arr.slice(-7).forEach((w, i) => { g += block(w, px, py + 52 - i * 26); });
      return g;
    };
    const alarm = Math.abs(d) >= lim - 2;
    // 도깨비: 한계에 가까우면 놀란 그림으로 바꾼다 (art/goblin*.svg)
    const goblin = `<image href="${alarm ? 'art/goblin-alarm.svg' : 'art/goblin.svg'}" x="90" y="166" width="120" height="110"/>`;
    // 떨어지는 추: 가운데 위에서 아래로 (추 윗변이 그림 밖으로 잘리지 않게 시작 위치를 아래로)
    const fy = 36 + Math.min(1, s.t) * 52;
    const falling = s.phase === 'play' ? block(s.queue[0], 150, fy) : '';
    $('svg').innerHTML =
      `<polygon points="${cx - 22},250 ${cx + 22},250 ${cx},${cy}" fill="#8a7fb8"/>` +
      `<line x1="${lx}" y1="${ly}" x2="${rx}" y2="${ry}" stroke="#e9e2ff" stroke-width="9" stroke-linecap="round"/>` +
      plate(lx, ly, s.left) + plate(rx, ry, s.right) +
      `<circle cx="${cx}" cy="${cy}" r="9" fill="#ffd166" stroke="#0005" stroke-width="2"/>` + falling +
      (s.phase === 'play' ? '' : '') + goblin;
    $('tl').textContent = l; $('tr').textContent = r;
    const df = $('diff'); df.textContent = `차이 ${Math.abs(d)} / ${lim}`; df.classList.toggle('hot', alarm);
    $('score').textContent = s.score;
    $('combo').textContent = s.combo > 1 ? `평형 ×${s.combo}` : '';
    $('q1').textContent = s.queue[1]; $('q2').textContent = s.queue[2];
    $('q1').style.background = COL[s.queue[1]]; $('q2').style.background = COL[s.queue[2]];
  }

  function banner(t) { $('banner').textContent = t; setTimeout(() => { if ($('banner').textContent === t) $('banner').textContent = ''; }, 900); }

  function after(res) {
    if (!res) return;
    if (res.missed) { J.sfx('error'); J.shake($('box')); banner('놓쳤어요!'); }
    else {
      // 놓을 때마다: 소리 + 저울이 살짝 튕김 + 놓은 쪽에 +1
      J.sfx('tap'); J.bump($('svg'));
      const b = $('box').getBoundingClientRect();
      J.pop('+1', b.left + b.width * (res.side === 'l' ? 0.25 : 0.75), b.top + b.height * 0.45, '#fff');
    }
    if (res.balanced) {
      J.sfx('win'); J.burst(null, null, '#ffd166', 28); J.flash('#ffd16655');
      J.pop(`평형! +${res.gained}`, null, null, '#ffd166'); banner(res.combo > 1 ? `평형! ×${res.combo} 연속` : '평형!');
    }
    if (res.over) return gameOver();
    draw();
  }

  function put(side) {
    if (!running) return;
    after(L.place(s, side));
  }

  function gameOver() {
    running = false; draw();
    J.sfx('lose'); J.shake($('box')); J.buzz && J.buzz(80);
    const rec = s.score > best; if (rec) { best = s.score; J.save('best', best); $('best').textContent = best; }
    $('endT').textContent = rec ? '🏆 새 기록!' : '저울이 뒤집혔어요';
    $('endP').textContent = `점수 ${s.score} · 추 ${s.placed}개 · 평형 ${s.balances}번 (최고 ${best})`;
    setTimeout(() => { $('endOv').hidden = false; }, 500);
  }

  function frame(t) {
    if (!running) return;
    const dt = Math.min(0.05, (t - last) / 1000); last = t;
    after(L.tick(s, dt));
    if (running) { draw(); requestAnimationFrame(frame); }
  }

  async function start() {
    if (!P) { const r = await fetch('balance.json', { cache: 'no-store' }); P = L.paramsFrom(await r.json()); }
    s = L.newRun(P, (Math.random() * 2 ** 31) | 0);
    $('startOv').hidden = true; $('endOv').hidden = true;
    running = true; last = performance.now(); draw(); requestAnimationFrame(frame);
  }

  $('tapL').addEventListener('pointerdown', (e) => { e.preventDefault(); put('l'); });
  $('tapR').addEventListener('pointerdown', (e) => { e.preventDefault(); put('r'); });
  $('bl').onclick = () => put('l'); $('br').onclick = () => put('r');
  addEventListener('keydown', (e) => { if (e.key === 'ArrowLeft') put('l'); if (e.key === 'ArrowRight') put('r'); });
  $('startBtn').onclick = start; $('again').onclick = start;

  // 시작 전 정지 화면
  fetch('balance.json').then((r) => r.json()).then((b) => { P = L.paramsFrom(b); s = L.newRun(P, 1); draw(); });
})();
