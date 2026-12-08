// 색띠 접기 — 규칙 (DOM 없음, 브라우저·Node 공용)
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.StripFoldLogic = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const P = { time: 60, penalty: 3, bonusTime: 4, base: 100, speedPerSec: 10, parPerFold: 3, stars: [400, 800, 1300] };

  function makeRng(seed) { // mulberry32
    let a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // 선 i (1..n-1) 에서 접기. 겹치는 칸 색이 다르면 null. 긴 쪽 방향은 그대로 남는다.
  function fold(strip, i) {
    const n = strip.length;
    if (i < 1 || i > n - 1) return null;
    const m = Math.min(i, n - i);
    for (let k = 0; k < m; k++) if (strip[i - 1 - k] !== strip[i + k]) return null;
    return i <= n - i ? strip.slice(i) : strip.slice(0, i);
  }
  // 접을 수 있는 선 목록
  function validFolds(strip) {
    const r = [];
    for (let i = 1; i < strip.length; i++) if (fold(strip, i)) r.push(i);
    return r;
  }
  function isSolved(strip, target) { return strip.length <= target; }

  // 풀 수 있는 띠 만들기: 목표 길이의 띠에서 거꾸로 펼친다
  function makeLevel(level, rand) {
    const colors = Math.min(2 + (level >= 3 ? 1 : 0) + (level >= 7 ? 1 : 0), 4);
    const target = level < 2 ? 2 : (level < 6 ? 2 + Math.floor(rand() * 2) : 3);
    const len = Math.min(5 + Math.floor(level / 2), 9);
    let strip = [];
    for (let i = 0; i < target; i++) {
      let c; do { c = Math.floor(rand() * colors); } while (i && c === strip[i - 1] && colors > 1);
      strip.push(c);
    }
    let steps = 0, guard = 0;
    while (strip.length < len && guard++ < 50) {
      const k = 1 + Math.floor(rand() * Math.min(strip.length, len - strip.length));
      if (rand() < 0.5) strip = strip.slice(0, k).reverse().concat(strip);
      else strip = strip.concat(strip.slice(strip.length - k).reverse());
      steps++;
    }
    return { strip, target, par: Math.max(1, steps) * P.parPerFold, colors };
  }

  function newRun(seed) {
    const s = { seed, rand: makeRng(seed), time: P.time, score: 0, solved: 0, wrong: 0, level: 1, over: false, folds: 0 };
    nextLevel(s);
    return s;
  }
  function nextLevel(s) { s.cur = makeLevel(s.level, s.rand); s.strip = s.cur.strip; s.levelTime = 0; }

  // 접기 시도 → {ok, solved, gain, bonus}
  function tryFold(s, i) {
    if (s.over) return { ok: false };
    const r = fold(s.strip, i);
    if (!r) { s.wrong++; s.time = Math.max(0, s.time - P.penalty); if (s.time <= 0) s.over = true; return { ok: false }; }
    s.strip = r; s.folds++;
    if (!isSolved(r, s.cur.target)) return { ok: true, solved: false };
    const bonus = Math.max(0, Math.round((s.cur.par - s.levelTime) * P.speedPerSec));
    const gain = P.base + bonus;
    s.score += gain; s.solved++; s.level++; s.time += P.bonusTime;
    nextLevel(s);
    return { ok: true, solved: true, gain, bonus };
  }
  function tick(s, dt) {
    if (s.over) return;
    s.time = Math.max(0, s.time - dt); s.levelTime += dt;
    if (s.time <= 0) s.over = true;
  }
  function stars(score) { return P.stars.filter((x) => score >= x).length; }

  return { P, makeRng, fold, validFolds, isSolved, makeLevel, newRun, tryFold, tick, stars };
});
