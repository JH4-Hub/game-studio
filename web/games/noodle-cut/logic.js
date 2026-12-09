// 국수 썰기 — 게임 규칙 (화면과 분리: 브라우저와 Node 시뮬레이터가 같은 코드를 씀)
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.NoodleLogic = factory();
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

  // 주문 목록: 총 길이(칸), 왼쪽 그릇 목표, 반죽 속도, 속도 출렁임, 눈금 보임 여부
  function makeOrders(P, seed) {
    const rand = makeRng(seed);
    const orders = [];
    for (let i = 0; i < P.orders; i++) {
      const maxTotal = Math.min(P.maxTotal, P.minTotal + 1 + Math.floor(i * P.totalGrowth));
      const total = P.minTotal + Math.floor(rand() * (maxTotal - P.minTotal + 1));
      const a = 1 + Math.floor(rand() * (total - 1)); // 왼쪽 1 ~ total-1
      const wobble = i >= P.wobbleFrom;
      orders.push({
        i, total, a, b: total - a,
        speed: +(P.speedBase + P.speedGrowth * i).toFixed(3),
        wobbleAmp: wobble ? P.wobbleAmp : 0,
        wobbleW: 2.2 + rand() * 1.6,
        wobblePh: [rand() * 6.28, rand() * 6.28],
        guide: i < P.guideFull ? 'full' : i < P.guideOrders ? 'faint' : 'none',
      });
    }
    return orders;
  }

  // 조각 길이: 칼 앞으로 나온 반죽 길이 (시간 t초 뒤). 출렁이면 속도가 오르내림 (길이는 항상 늘어남)
  function lengthAt(order, piece, t) {
    const v = order.speed, A = order.wobbleAmp;
    if (!A) return v * t;
    const w = order.wobbleW, ph = order.wobblePh[piece];
    return v * (t + (A / w) * (Math.cos(ph) - Math.cos(w * t + ph)));
  }

  // 지금 조각의 목표 길이: 첫 조각은 왼쪽 목표, 둘째는 "총 길이 − 앞 조각" (남은 합)
  function targetOf(order, piece, p1) { return piece === 0 ? order.a : order.total - p1; }

  // 이 조각이 자동으로 잘리는 길이 (너무 오래 두면 저절로 썰림)
  function autoCutAt(P, order, piece, p1) { return Math.max(targetOf(order, piece, p1), 0) + P.overCap; }

  // 한 주문 채점: 합계 오차 + 첫 조각 오차의 절반
  function grade(P, order, p1, p2) {
    const e1 = Math.abs(p1 - order.a);
    const e2 = Math.abs(p1 + p2 - order.total);
    const err = e2 + e1 * 0.5;
    const stars = err <= P.tol3 ? 3 : err <= P.tol2 ? 2 : err <= P.tol1 ? 1 : 0;
    return { e1, e2, err, stars, perfect: err <= P.tolPerfect };
  }

  function newRun(P, seed) {
    return { P, seed, orders: makeOrders(P, seed), idx: 0, piece: 0, p1: 0, hearts: P.hearts,
      stars: 0, points: 0, streak: 0, bestStreak: 0, results: [], phase: 'order' };
  }

  // 조각 하나를 썬다 (len: 잘린 길이). 두 번째 조각이면 주문 하나가 끝나 결과를 돌려준다.
  function cut(s, len) {
    const o = s.orders[s.idx];
    if (s.piece === 0) { s.p1 = len; s.piece = 1; return { done: false, e1: Math.abs(len - o.a) }; }
    const g = grade(s.P, o, s.p1, len);
    const res = Object.assign({ order: o.i, total: o.total, a: o.a, p1: s.p1, p2: len }, g);
    s.results.push(res);
    s.stars += g.stars;
    s.points += g.stars + (g.perfect ? s.P.perfectBonus : 0);
    if (g.stars === 3) { s.streak++; s.bestStreak = Math.max(s.bestStreak, s.streak); } else s.streak = 0;
    let healed = false;
    if (g.stars === 0) { s.hearts--; s.streak = 0; }
    else if (s.streak > 0 && s.streak % s.P.healStreak === 0 && s.hearts < s.P.hearts) { s.hearts++; healed = true; }
    res.healed = healed;
    s.piece = 0; s.p1 = 0; s.idx++;
    s.phase = s.hearts <= 0 ? 'lost' : s.idx >= s.orders.length ? 'won' : 'order';
    return { done: true, result: res };
  }

  // 가장 아까웠던 한 판: 다음 별 기준까지 가장 조금 모자랐던 (별 3개 미만) 주문
  function nearMiss(P, results) {
    let best = null;
    for (const r of results) {
      if (r.stars >= 3) continue;
      const next = r.stars === 2 ? P.tol3 : r.stars === 1 ? P.tol2 : P.tol1;
      const gap = r.err - next;
      if (!best || gap < best.gap) best = { gap, order: r.order, total: r.total, got: r.p1 + r.p2, stars: r.stars };
    }
    return best;
  }

  // 다음 판 목표: 이번 판 결과에서 가장 가까운 도전 하나 {k, n}
  function nextGoal(P, s) {
    const perfects = s.results.filter((r) => r.perfect).length;
    if (s.phase === 'lost') return { k: 'finish', n: P.orders };
    if (perfects < 2) return { k: 'perfect', n: 2 };
    if (s.bestStreak < 3) return { k: 'streak', n: 3 };
    return { k: 'score', n: s.points + 1 };
  }

  // 날짜 → 오늘의 주문표 씨앗
  function dailySeed(d) { d = d || new Date(); return d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate(); }

  return { makeRng, paramsFrom, makeOrders, lengthAt, targetOf, autoCutAt, grade, newRun, cut, nearMiss, nextGoal, dailySeed };
});
