// 참새 밀치기 — 화면·입력·연출. 규칙은 logic.js, 수치는 balance.json, 글자는 text.js
(function () {
  'use strict';
  const L = window.SparrowPushLogic;
  const $ = (id) => document.getElementById(id);
  const COLORS = ['#ff6b6b', '#5aa9ff', '#ffd166', '#4ade80', '#c39bff'];
  let s, P, els = new Map(), wireEls = [], tags = [], best = Juice.load('best', 0), locked = false;

  // 참새 그림: art/bird-0..4.svg (색마다 배에 다른 무늬 — 색을 못 가려도 같은 무늬끼리 구별되게)
  const birdImg = (c) => `<img src="art/bird-${c % 5}.svg" alt="" draggable="false">`;

  const colX = (i) => ((i % P.lineLen) + 0.5) / P.lineLen * 100;
  const wireTop = (w) => (w + 0.85) / P.wires * 100;
  function place(el, i) {
    el.style.left = colX(i) + '%';
    el.style.top = `calc(${wireTop(L.wireOf(s, i))}% - 55px)`;
  }

  function buildBoard() {
    const board = $('board'); board.innerHTML = ''; els.clear(); wireEls = []; tags = [];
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
    el.onclick = (e) => onTap(el, e);
    place(el, i); $('board').appendChild(el); els.set(b.id, el);
    return el;
  }

  function hud() {
    $('moves').textContent = s.moves; $('score').textContent = s.score;
    $('windIn').textContent = T('windIn', s.windIn);
    $('best').textContent = `${T('best')} ${best}`;
    const ww = L.windWarning(s);
    wireEls.forEach((w, k) => { w.classList.toggle('warn', k === ww); tags[k].hidden = k !== ww; });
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

  function indexOfId(id) { return s.slots.findIndex((b) => b && b.id === id); }

  function onTap(el, ev) {
    if (locked || L.over(s)) return;
    const id = +el.dataset.id, i = indexOfId(id);
    const rect = el.getBoundingClientRect();
    const pref = ev && ev.clientX < rect.left + rect.width / 2 ? -1 : 1;
    const r = L.push(s, i, pref);
    if (!r.ok) { Juice.sfx('error'); Juice.shake(el); return; }
    Juice.sfx(r.moved.length > 1 ? 'whoosh' : 'tap');
    if (r.cleared.length) {
      r.cleared.forEach((c) => c.ids.forEach((bid, k) => {
        const e = els.get(bid); if (!e) return;
        els.delete(bid);
        e.style.setProperty('--dx', (k - 1.5) * 40 + 'px'); e.style.setProperty('--rot', (k % 2 ? 1 : -1) * (15 + k * 12) + 'deg');
        e.classList.add('fly'); setTimeout(() => e.remove(), 900);
        const rc = e.getBoundingClientRect(); Juice.burst(rc.left + rc.width / 2, rc.top + 20, COLORS[c.color % 5], 8);
      }));
      const rb = $('board').getBoundingClientRect();
      Juice.pop(T('clear', r.cleared.length), rb.left + rb.width / 2, rb.top + 40, '#ffd166');
      setTimeout(() => Juice.pop(T('bonus', r.cleared.length * P.clearBonus), rb.left + rb.width / 2, rb.top + 90, '#4ade80'), 250);
      Juice.sfx('coin'); setTimeout(() => Juice.sfx('up'), 150); Juice.buzz(40);
    }
    if (r.wind) { Juice.sfx('whoosh'); setTimeout(() => Juice.sfx('whoosh'), 120); Juice.flash('#9be0ff44'); }
    render();
    if (L.over(s)) finish();
  }

  function finish() {
    locked = true;
    const isBest = s.score > best;
    if (isBest) { best = s.score; Juice.save('best', best); }
    hud();
    setTimeout(() => {
      Juice.sfx(s.cleared ? 'win' : 'lose');
      $('endTitle').textContent = T('endTitle');
      $('endText').textContent = T('endText', s.cleared, s.score, best, isBest && s.score > 0);
      $('end').classList.remove('hide');
    }, 700);
  }

  function start() {
    s = L.newRun(P, (Math.random() * 2 ** 31) | 0);
    locked = false; $('end').classList.add('hide');
    buildBoard(); render();
  }

  function texts() {
    $('title').textContent = '🐦 ' + T('title'); $('lMoves').textContent = T('moves'); $('lScore').textContent = T('score');
    $('hint').textContent = T('hint'); $('rulesTitle').textContent = T('rulesTitle');
    $('rules').innerHTML = T('rules').map((t, k) => `<p>${k + 1}. ${t}</p>`).join('');
    $('legendTitle').textContent = T('legend');
    $('legendBirds').innerHTML = [0, 1, 2, 3, 4].map((c) => `<span class="lg">${birdImg(c)}</span>`).join('');
    $('again').textContent = T('again'); $('again').onclick = start;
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
