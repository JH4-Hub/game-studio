// 저울 도깨비 — 게임 규칙 (DOM 없음: 브라우저와 Node 시뮬레이터가 같은 코드를 씀)
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.ScaleGoblinLogic = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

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

  // 지금까지 놓은 추 개수(placed)에 따라 점점 무거운 추, 점점 빠른 낙하
  function maxWeight(P, placed) { return Math.min(9, P.startMaxWeight + Math.floor(placed / P.weightEvery)); }
  function fallTime(P, placed) { return Math.max(P.minFall, P.startFall - placed * P.speedUp); }

  function drawWeight(s) { return 1 + Math.floor(s.rand() * maxWeight(s.P, s.placed + s.queue.length)); }

  function newRun(P, seed) {
    const s = { P, seed, rand: makeRng(seed), left: [], right: [], queue: [], t: 0, // t: 현재 추의 낙하 진행 0~1
      placed: 0, score: 0, combo: 0, balances: 0, phase: 'play', elapsed: 0 };
    while (s.queue.length < 3) s.queue.push(drawWeight(s)); // [지금 떨어지는 추, 다음, 다다음]
    return s;
  }

  const sum = (a) => a.reduce((x, y) => x + y, 0);
  const totals = (s) => ({ l: sum(s.left), r: sum(s.right) });

  // side: 'l' | 'r'. 결과: {balanced, over, gained}
  function place(s, side) {
    if (s.phase !== 'play') return null;
    const w = s.queue.shift();
    (side === 'l' ? s.left : s.right).push(w);
    s.queue.push(drawWeight(s));
    s.t = 0; s.placed++; s.score += 1;
    const { l, r } = totals(s);
    const res = { weight: w, side, balanced: false, over: false, gained: 1 };
    if (Math.abs(l - r) > s.P.limit) { s.phase = 'over'; res.over = true; return res; }
    if (l === r) { // 평형! 접시 비우고 보너스
      s.combo++; s.balances++;
      const bonus = s.P.balanceBonus * s.combo;
      s.score += bonus; res.gained += bonus; res.balanced = true; res.combo = s.combo;
      s.left = []; s.right = [];
    }
    return res;
  }

  // 시간 진행. 추가 바닥에 닿으면 무거운 쪽 접시로 떨어진다 (놓칠 때 벌).
  function tick(s, dt) {
    if (s.phase !== 'play') return null;
    s.elapsed += dt;
    s.t += dt / fallTime(s.P, s.placed);
    if (s.t >= 1) {
      const { l, r } = totals(s);
      const res = place(s, l >= r ? 'l' : 'r');
      if (res) res.missed = true;
      s.combo = 0; // 놓치면 연속 평형 끊김
      return res;
    }
    return null;
  }

  // 지금 추를 놓았을 때 차이 미리보기 (화면 표시·봇 공용)
  function preview(s, side) {
    const { l, r } = totals(s), w = s.queue[0];
    const nl = l + (side === 'l' ? w : 0), nr = r + (side === 'r' ? w : 0);
    return { l: nl, r: nr, diff: Math.abs(nl - nr), balanced: nl === nr, over: Math.abs(nl - nr) > s.P.limit };
  }

  return { makeRng, paramsFrom, newRun, place, tick, preview, totals, maxWeight, fallTime };
});
