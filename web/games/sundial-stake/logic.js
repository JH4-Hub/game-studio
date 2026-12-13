// 해시계 말뚝 — 게임 규칙 (DOM 없음: 브라우저와 Node 시뮬레이터가 같은 코드를 씀)
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.SundialLogic = factory();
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
  // '2026-12-13' 같은 글자 → 씨앗 (오늘의 꽃밭)
  function dateSeed(str) {
    let h = 2166136261;
    for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
    return h >>> 0;
  }
  function paramsFrom(balance) {
    const p = {};
    for (const [k, v] of Object.entries(balance.params)) p[k] = v.value;
    return Object.assign(p, balance.fixed || {});
  }

  // 땅은 가로 0~100. 라운드별 말뚝 높이·꽃 수·구름
  const ROUND_H = [20, 28, 16];
  const ROUND_FLOWERS = [5, 5, 6];

  function newRun(P, seed) {
    const s = { P, seed, rand: makeRng(seed), round: 0, score: 0, results: [], phase: 'play', events: [] };
    startRound(s);
    return s;
  }

  function startRound(s) {
    const P = s.P, r = s.round;
    const n = ROUND_FLOWERS[r % ROUND_FLOWERS.length] + (P.extraFlowers || 0);
    const flowers = [];
    let guard = 0;
    while (flowers.length < n && guard++ < 500) {
      const x = 8 + s.rand() * 84;
      if (flowers.every((f) => Math.abs(f.x - x) >= P.flowerGap)) flowers.push({ x, shade: 0, alive: false, by: [] });
    }
    flowers.sort((a, b) => a.x - b.x);
    let cloud = null;
    if (r >= 1 && P.cloudLen > 0) {
      const start = P.time * (0.25 + s.rand() * 0.35);
      cloud = { from: start, to: start + P.cloudLen };
    }
    s.overlap = 0; s.t = 0; s.flowers = flowers; s.stakes = []; s.spans = []; s.cloud = cloud;
    s.h = ROUND_H[r % ROUND_H.length]; s.phase = 'play'; s.last = null;
  }

  // 해 각도: 왼쪽 위(작은 각)에서 오른쪽 아래(큰 각)로
  function sunAngle(P, t) { return Math.PI * (P.sunStart + (P.sunEnd - P.sunStart) * Math.min(1, t / P.time)); }
  // 그림자가 말뚝에서 가로로 뻗는 길이(부호 있음: +오른쪽). 해가 머리 위면 0, 지평선에 가까울수록 길다
  function shadowReach(h, a, cap) {
    const r = h * Math.cos(a) / Math.sin(a);
    return cap > 0 ? Math.max(-cap, Math.min(cap, r)) : r; // 해가 낮아도 최대 길이 고정
  }
  function clouded(s, t) { return !!s.cloud && t >= s.cloud.from && t < s.cloud.to; }

  // 움직이는 말뚝 위치 (삼각파 왕복 4~96)
  function stakeX(s, t) {
    const ph = ((t == null ? s.t : t) / s.P.sweep) % 1;
    const tri = ph < 0.5 ? ph * 2 : 2 - ph * 2;
    return 4 + 92 * tri;
  }

  function segment(s, stake, t) {
    const reach = shadowReach(s.h, sunAngle(s.P, t), s.P.maxReach);
    const lo = Math.min(stake.x, stake.x + reach) - s.P.stakeWidth;
    const hi = Math.max(stake.x, stake.x + reach) + s.P.stakeWidth;
    return { lo, hi, reach };
  }

  function place(s) {
    if (s.phase !== 'play' || s.stakes.length >= s.P.stakes) return null;
    const st = { x: stakeX(s), t: s.t };
    s.stakes.push(st);
    return st;
  }

  const STEP = 0.025;
  function tick(s, dt) {
    if (s.phase !== 'play') return;
    let left = dt;
    while (left > 1e-9 && s.phase === 'play') {
      const d = Math.min(STEP, left); left -= d;
      s.t = Math.min(s.P.time, s.t + d);
      if (!clouded(s, s.t)) {
        s.stakes.forEach((st, i) => {
          const g = segment(s, st, s.t);
          const sp = s.spans[i] || (s.spans[i] = { lo: g.lo, hi: g.hi });
          if (g.lo < sp.lo) sp.lo = g.lo; if (g.hi > sp.hi) sp.hi = g.hi;
          for (const f of s.flowers) {
            if (f.x >= g.lo && f.x <= g.hi) { f._hit = true; f._n = (f._n || 0) + 1; f.by[i] = (f.by[i] || 0) + d; }
          }
        });
        for (const f of s.flowers) {
          if (f._hit) { if (!f.alive && f._n > 1) s.overlap += d * (f._n - 1); f.shade += d; f._hit = false; f._n = 0; if (!f.alive && f.shade >= s.P.shadeNeed) { f.alive = true; s.events.push({ type: 'bloom', x: f.x }); } }
        }
      }
      if (s.t >= s.P.time) finishRound(s);
    }
  }

  function starsFor(alive, n) { return alive >= n ? 3 : alive >= n - 1 ? 2 : alive >= Math.ceil(n * 0.6) ? 1 : 0; }

  function finishRound(s) {
    const n = s.flowers.length, alive = s.flowers.filter((f) => f.alive).length;
    const stars = starsFor(alive, n);
    const gain = alive * s.P.flowerPoints + (stars === 3 ? s.P.perfectBonus : 0);
    s.score += gain;
    // 말뚝 공로: 산 꽃마다 그늘을 가장 오래 드린 말뚝 한 개에게 1송이씩 (번호는 박은 순서 1부터)
    const credit = s.stakes.map(() => 0);
    for (const f of s.flowers) {
      if (!f.alive) continue;
      let bi = -1, bv = 0;
      f.by.forEach((v, i) => { if (v > bv) { bv = v; bi = i; } });
      if (bi >= 0) credit[bi]++;
    }
    let top = -1;
    credit.forEach((c, i) => { if (c > 0 && (top < 0 || c > credit[top])) top = i; });
    // 시든 꽃: 왼쪽부터 번호(1~), 모은 그늘 시간
    const wilted = [];
    s.flowers.forEach((f, i) => { if (!f.alive) wilted.push({ no: i + 1, shade: Math.round(f.shade * 10) / 10 }); });
    const spans = s.stakes.map((st, i) => { const sp = s.spans[i] || segment(s, st, s.t); return { x: Math.round(st.x * 10) / 10, lo: Math.max(0, Math.round(sp.lo * 10) / 10), hi: Math.min(100, Math.round(sp.hi * 10) / 10) }; });
    const field = s.flowers.map((f) => ({ x: Math.round(f.x * 10) / 10, alive: f.alive }));
    s.last = { overlap: Math.round(s.overlap * 10) / 10, spans, field, alive, n, stars, gain, credit, wilted, top: top < 0 ? 0 : top + 1, topCount: top < 0 ? 0 : credit[top] };
    s.results.push(s.last);
    s.phase = s.round >= s.P.rounds - 1 ? 'done' : 'roundEnd';
  }

  function nextRound(s) {
    if (s.phase !== 'roundEnd') return;
    s.round++; startRound(s);
  }

  function totalStars(s) { return s.results.reduce((a, r) => a + r.stars, 0); }

  return { makeRng, dateSeed, paramsFrom, newRun, startRound, sunAngle, shadowReach, clouded, stakeX, segment,
    place, tick, nextRound, starsFor, totalStars };
});
