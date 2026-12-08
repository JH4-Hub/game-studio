// 색띠 접기 — 화면·입력·연출. 규칙은 logic.js
(function () {
  'use strict';
  const L = window.StripFoldLogic;
  const J = window.Juice;
  const $ = (id) => document.getElementById(id);
  const COLORS = ['#ef476f', '#118ab2', '#06d6a0', '#ffd166'];
  const stage = $('stage');
  const BEST = 'best';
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
        b.className = 'line'; b.style.left = (x0 + i * cw) + 'px'; b.setAttribute('aria-label', i + '번째 선 접기');
        b.addEventListener('click', () => onFold(i, b));
        stage.appendChild(b);
      }
    }
    $('target').textContent = s.cur.target;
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
    if (!res.ok) {
      J.sfx('error'); J.shake(stage); J.buzz(60);
      const { cw, x0 } = layout(n);
      foe(x0 + i * cw);
      popAt('-' + L.P.penalty + '초', '#ff6b6b', btn);
      hud(); if (s.over) return end();
      return;
    }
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
        popAt('+' + res.gain + (res.bonus ? ' ⚡' + res.bonus : ''), '#ffe066');
      } else {
        J.sfx('tap');
      }
      busy = false; render(true); hud();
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
    $('ctitle').textContent = '시간 끝!';
    $('cbig').hidden = false; $('cbig').textContent = s.score + '점';
    $('ctext').innerHTML = `${'★'.repeat(st)}${'☆'.repeat(3 - st)}<br>푼 띠 ${s.solved}개 · 잘못 접기 ${s.wrong}번<br>최고 ${best}점`;
    $('start').textContent = '다시 도전';
    $('cover').hidden = false;
    J.sfx('lose');
  }

  $('start').addEventListener('click', () => {
    J.sfx('tap');
    s = L.newRun((Date.now() & 0xffffff) + 1); busy = false;
    $('cover').hidden = true;
    render(true); hud(); last = performance.now(); requestAnimationFrame(frame);
    J.sfx('up');
  });
  // 시작 전 구경용 띠
  s = L.newRun(7); render(false); hud(); s = null;
})();
