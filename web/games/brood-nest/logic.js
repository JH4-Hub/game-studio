// 품는 둥지 — 게임 규칙 (DOM 없음: 브라우저와 Node 시뮬레이터가 같은 코드를 씀)
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.BroodNestLogic = factory();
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

  const baseTimer = (P, lv) => P.baseT + P.perLevel * lv; // 1단계 4턴, 2단계 6턴, 3단계 8턴…
  const hatchScore = (lv) => lv * lv * 10;

  function drawEgg(s) { return s.rand() < s.P.p2 ? 2 : 1; }

  function newRun(P, seed) {
    const s = { P, seed, rand: makeRng(seed), size: P.size, cells: Array(P.size * P.size).fill(null),
      turn: 0, score: 0, phase: 'play', birds: [], bestHatch: 0, merges: 0, regret: null, maxLv: 1 };
    s.next = drawEgg(s);
    s.queue = drawEgg(s);
    return s;
  }

  function neighbors(s, i) {
    const n = s.size, r = Math.floor(i / n), c = i % n, out = [];
    if (r > 0) out.push(i - n);
    if (r < n - 1) out.push(i + n);
    if (c > 0) out.push(i - 1);
    if (c < n - 1) out.push(i + 1);
    return out;
  }

  const emptyCells = (s) => s.cells.map((c, i) => (c ? -1 : i)).filter((i) => i >= 0);
  const canMerge = (s, a, b) => {
    const x = s.cells[a], y = s.cells[b];
    return !!(x && y && a !== b && x.lv === y.lv && x.lv < s.P.maxLv && neighbors(s, a).includes(b));
  };
  // 합칠 수 있는 이웃 목록
  const mergePartners = (s, i) => neighbors(s, i).filter((j) => canMerge(s, i, j));
  function allMerges(s) {
    const out = [];
    s.cells.forEach((c, i) => { if (c) for (const j of mergePartners(s, i)) if (j > i) out.push([i, j]); });
    return out;
  }

  // 합치기: 턴을 쓰지 않음. from 알이 to 칸으로 합쳐져 한 단계 큰 알(시계 처음부터)
  function merge(s, from, to) {
    if (s.phase !== 'play' || !canMerge(s, from, to)) return null;
    const a = s.cells[from], b = s.cells[to];
    const lv = a.lv + 1;
    const lost = Math.min(a.t, b.t) <= 1 ? a.lv : 0; // 곧 부화였던 알을 합쳤으면 '아까운 합치기'
    if (lost && (!s.regret || lost > s.regret.lv)) s.regret = { lv: a.lv, pts: hatchScore(a.lv), turn: s.turn };
    s.cells[from] = null;
    s.cells[to] = { lv, t: baseTimer(s.P, lv) };
    s.merges++;
    if (lv > s.maxLv) s.maxLv = lv;
    return { lv, from, to, reset: true };
  }

  function stuck(s) { return emptyCells(s).length === 0 && allMerges(s).length === 0; }

  // 빈칸에 알 놓기 → 1턴 지남(다른 알의 시계 -1, 0이면 부화)
  function place(s, i) {
    if (s.phase !== 'play' || s.cells[i]) return null;
    const lv = s.next;
    s.next = s.queue; s.queue = drawEgg(s);
    for (const c of s.cells) if (c) c.t -= 1;
    s.cells[i] = { lv, t: baseTimer(s.P, lv) };
    s.turn++;
    const hatched = [];
    s.cells.forEach((c, j) => {
      if (c && c.t <= 0) {
        const pts = hatchScore(c.lv);
        s.score += pts; s.birds.push(c.lv); if (pts > s.bestHatch) s.bestHatch = pts;
        hatched.push({ cell: j, lv: c.lv, pts });
        s.cells[j] = null;
      }
    });
    // 판이 길어질수록 둥지에 저절로 알이 하나 더 생김(후반 압박)
    const extra = [];
    const pr = Math.min(s.P.extraMax, Math.max(0, (s.turn - s.P.extraStart) / s.P.extraRamp * s.P.extraMax));
    let n = Math.floor(pr) + (s.rand() < pr - Math.floor(pr) ? 1 : 0);
    const hiLv = Math.min(s.P.maxLv - 1, 1 + Math.floor(Math.max(0, s.turn - s.P.extraStart) / s.P.extraRamp));
    for (; n > 0; n--) {
      const free = emptyCells(s);
      if (!free.length) break;
      const j = free[Math.floor(s.rand() * free.length)];
      const lv = 1 + Math.floor(s.rand() * hiLv);
      s.cells[j] = { lv, t: baseTimer(s.P, lv) };
      extra.push(j);
    }
    if (stuck(s)) s.phase = 'over';
    return { placed: i, hatched, extra };
  }

  // 지금 놓으면 부화 직전(시계 1) 알들 — 화면 경고용
  const urgent = (s) => s.cells.map((c, i) => (c && c.t <= 1 ? i : -1)).filter((i) => i >= 0);

  return { makeRng, paramsFrom, baseTimer, hatchScore, newRun, neighbors, emptyCells, canMerge,
    mergePartners, allMerges, merge, place, stuck, urgent };
});
