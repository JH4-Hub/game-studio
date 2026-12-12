// 구슬 반지 — 게임 규칙 (DOM 없음. 브라우저와 Node 시뮬레이터가 같은 코드를 씀)
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.BeadRingLogic = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const STONE = -1; // 돌 구슬: 합쳐지지 않음 (옆에서 합쳐질 때 금이 가서 크기 1 구슬이 됨)

  function makeRng(seed) { // mulberry32
    let a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function paramsFrom(balance) {
    const p = {};
    for (const [k, v] of Object.entries(balance.params)) p[k] = v.value;
    return Object.assign(p, balance.fixed || {});
  }

  function draw(s) {
    s.drawn++; s.sinceStone++;
    const every = s.P.lateFrom > 0 && s.turns >= s.P.lateFrom && s.P.stoneEveryLate > 0 ? s.P.stoneEveryLate : s.P.stoneEvery;
    if (every > 0 && s.sinceStone >= every) { s.sinceStone = 0; return STONE; }
    const P = s.P, low = s.lowLeft > 0;
    if (low) s.lowLeft--;
    const w = [P.w1, P.w2, low ? 0 : P.w3];
    let r = s.rand() * (w[0] + w[1] + w[2]);
    for (let i = 0; i < 3; i++) { if (r < w[i]) return i + 1; r -= w[i]; }
    return 1;
  }

  function newGame(P, seed) {
    const s = { P, seed, rand: makeRng(seed), ring: Array(P.slots).fill(0), drawn: 0, sinceStone: 0, turns: 0,
      score: 0, gems: 0, erasers: 0, lowLeft: 0, maxSize: 0, reward: false, over: false, cur: 0, next: 0, next2: 0, made: {} };
    s.cur = draw(s); s.next = draw(s); s.next2 = draw(s);
    return s;
  }

  const emptyCount = (s) => s.ring.filter((v) => v === 0).length;
  const snap = (s) => s.ring.slice();

  function checkOver(s) {
    if (s.reward) return;
    s.over = emptyCount(s) === 0 && s.erasers === 0;
  }

  // i 칸에 현재 구슬을 끼운다 → 연쇄 이벤트 목록(각각 그 순간의 반지 모습 포함)
  function place(s, i) {
    if (s.over || s.reward || s.ring[i] !== 0) return null;
    const n = s.ring.length, ev = [];
    s.ring[i] = s.cur; s.cur = s.next; s.next = s.next2; s.next2 = draw(s); s.turns++;
    ev.push({ type: 'place', at: i, ring: snap(s) });
    let chain = 0;
    for (;;) {
      const size = s.ring[i];
      if (size <= 0) break;
      const run = [];
      for (let j = (i + n - 1) % n; j !== i && s.ring[j] === size && !run.includes(j); j = (j + n - 1) % n) run.push(j);
      for (let j = (i + 1) % n; j !== i && s.ring[j] === size && !run.includes(j); j = (j + 1) % n) run.push(j);
      if (!run.length) break;
      chain++;
      const ns = size + 1, pts = ns * ns * chain;
      for (const j of run) s.ring[j] = 0;
      s.ring[i] = ns; s.score += pts;
      // 합쳐진 자리 옆의 돌 구슬은 금이 가서 작은 구슬이 된다
      const cracked = [];
      for (const c of [i, ...run]) for (const j of [(c + n - 1) % n, (c + 1) % n]) {
        if (s.ring[j] === STONE) { s.ring[j] = 1; cracked.push(j); }
      }
      const first = !s.made[ns]; s.made[ns] = true;
      if (ns > s.maxSize) s.maxSize = ns;
      ev.push({ type: 'merge', at: i, from: run, size: ns, chain, pts, count: run.length + 1, cracked, first, ring: snap(s) });
      if (ns >= s.P.gemSize) {
        s.ring[i] = 0; s.gems++; s.score += s.P.gemScore; s.reward = true;
        ev.push({ type: 'gem', at: i, pts: s.P.gemScore, ring: snap(s) });
        break;
      }
    }
    if (s.P.lateFrom > 0 && s.turns === s.P.lateFrom && s.P.stoneEveryLate > 0) ev.push({ type: 'late', ring: snap(s) });
    checkOver(s);
    return ev;
  }

  // 끼우기 전 미리보기: 상태를 바꾸지 않고 i 칸에 끼웠을 때 합쳐질 칸·점수를 계산
  function preview(s, i) {
    if (s.over || s.reward || s.ring[i] !== 0) return null;
    const fake = Object.assign({}, s, { ring: s.ring.slice(), made: Object.assign({}, s.made), rand: () => 0 });
    const ev = place(fake, i);
    const merges = ev.filter((e) => e.type === 'merge');
    const from = []; let pts = 0;
    for (const m of merges) { for (const j of m.from) if (!from.includes(j)) from.push(j); pts += m.pts; }
    const last = merges[merges.length - 1];
    return { from, pts, chain: merges.length, size: last ? last.size : 0, gem: ev.some((e) => e.type === 'gem') };
  }

  function rewards(s) {
    const P = s.P;
    return [
      s.ring.length < P.maxSlots
        ? { id: 'slot', label: '빈 칸 +1', desc: '반지가 한 칸 커져요 (처음과 끝 사이에 끼어요)' }
        : { id: 'eraser2', label: '비움권 +2', desc: '구슬 하나를 골라 뺄 수 있어요' },
      { id: 'eraser', label: '비움권 +1', desc: '구슬 하나를 골라 뺄 수 있어요' },
      { id: 'low', label: `작은 구슬 ${P.lowTurns}번`, desc: `다음 ${P.lowTurns}번은 크기 1~2 구슬만 나와요` },
    ];
  }

  function takeReward(s, id) {
    if (!s.reward) return;
    if (id === 'slot') s.ring.push(0);
    else if (id === 'eraser') s.erasers += 1;
    else if (id === 'eraser2') s.erasers += 2;
    else if (id === 'low') s.lowLeft = s.P.lowTurns;
    s.reward = false;
    checkOver(s);
  }

  function erase(s, i) {
    if (s.over || s.reward || s.erasers <= 0 || s.ring[i] === 0) return false;
    s.ring[i] = 0; s.erasers--;
    checkOver(s);
    return true;
  }

  return { STONE, makeRng, paramsFrom, newGame, place, preview, erase, rewards, takeReward, emptyCount };
});
