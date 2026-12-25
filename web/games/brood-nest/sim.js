// 품는 둥지 — 봇 자동 플레이 (밸런스용). 브라우저에서도 불러짐
(function (root, factory) {
  const L = typeof require === 'function' ? require('./logic.js') : root.BroodNestLogic;
  const api = factory(L);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.BroodNestSim = api;
})(typeof self !== 'undefined' ? self : this, function (L) {
  'use strict';
  // 봇: 시계 1짜리가 아닌 같은 알 둘은 합치고, 알은 이웃 합칠 수 있는 칸·구석에 놓음
  function step(s) {
    for (const [a, b] of L.allMerges(s)) {
      const x = s.cells[a], y = s.cells[b];
      if (Math.min(x.t, y.t) > 1 || s.emptyLow) { L.merge(s, a, b); return true; }
    }
    const e = L.emptyCells(s);
    if (!e.length) { // 꽉 찼으면 어쩔 수 없이 합침
      const m = L.allMerges(s)[0]; if (m) { L.merge(s, m[0], m[1]); return true; }
      return false;
    }
    let best = e[0], bs = -1e9;
    for (const i of e) {
      let sc = 0;
      for (const j of L.neighbors(s, i)) { const c = s.cells[j]; if (c && c.lv === s.next) sc += 3; else if (!c) sc += 1; }
      if (sc > bs) { bs = sc; best = i; }
    }
    L.place(s, best);
    return true;
  }
  function play(P, seed) {
    const s = L.newRun(P, seed);
    let guard = 0;
    while (s.phase === 'play' && guard++ < 2000) {
      s.emptyLow = L.emptyCells(s).length <= 2;
      if (!step(s)) break;
    }
    return s;
  }
  function simulate(P, opt) {
    const runs = (opt && opt.runs) || 300, seed = (opt && opt.seed) || 1;
    let turns = 0, early = 0, big = 0, score = 0;
    for (let r = 0; r < runs; r++) {
      const s = play(P, seed * 100003 + r);
      turns += s.turn; score += s.score;
      if (s.turn <= 15) early++;
      if (s.birds.some((lv) => lv >= 4)) big++;
    }
    return { avgTurns: turns / runs, earlyOverRate: early / runs, bigBirdRate: big / runs, avgScore: score / runs };
  }
  return { simulate, play, step };
});
