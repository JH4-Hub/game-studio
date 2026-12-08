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
    const s = { seed, rand: makeRng(seed), time: P.time, score: 0, solved: 0, wrong: 0, level: 1, over: false, folds: 0, clean: 0, cleanStreak: 0 };
    nextLevel(s);
    return s;
  }
  function nextLevel(s) { s.cur = makeLevel(s.level, s.rand); s.strip = s.cur.strip; s.levelTime = 0; }

  // 접기 시도 → {ok, solved, gain, bonus}
  function tryFold(s, i) {
    if (s.over) return { ok: false };
    const r = fold(s.strip, i);
    if (!r) { s.wrong++; s.clean = 0; s.time = Math.max(0, s.time - P.penalty); if (s.time <= 0) s.over = true; return { ok: false }; }
    s.strip = r; s.folds++;
    if (!isSolved(r, s.cur.target)) return { ok: true, solved: false };
    const bonus = Math.max(0, Math.round((s.cur.par - s.levelTime) * P.speedPerSec));
    const gain = P.base + bonus;
    s.score += gain; s.solved++; s.clean++; s.cleanStreak = Math.max(s.cleanStreak, s.clean); s.level++; s.time += P.bonusTime;
    nextLevel(s);
    return { ok: true, solved: true, gain, bonus };
  }
  function tick(s, dt) {
    if (s.over) return;
    s.time = Math.max(0, s.time - dt); s.levelTime += dt;
    if (s.time <= 0) s.over = true;
  }
  function stars(score) { return P.stars.filter((x) => score >= x).length; }

  // ---- 로비 · 일일 퀘스트 · 랭킹 · 스킨 (저장은 game.js, 계산은 여기) ----
  // 스킨 = 띠 색 4개. 재화(💎)로 산다.
  const SKINS = [
    { id: 'basic', name: '기본 물감', price: 0, colors: ['#ef476f', '#118ab2', '#06d6a0', '#ffd166'] },
    { id: 'candy', name: '사탕 가게', price: 60, colors: ['#ff6fb5', '#9b7bff', '#5ee0c8', '#ffe27a'] },
    { id: 'dusk', name: '노을 유리', price: 120, colors: ['#ff7a45', '#7a4dff', '#2ec4b6', '#f9c74f'] },
    { id: 'mono', name: '먹과 종이', price: 200, colors: ['#2d2a26', '#c8553d', '#6b8f71', '#e8d8a8'] },
  ];
  // 퀘스트 후보: kind = 한 판 안에서 세는 값(solved/wrong0/score/folds)
  const QUEST_POOL = [
    { id: 'solve5', text: '한 판에 띠 5개 풀기', kind: 'solved', goal: 5, reward: 20 },
    { id: 'solve8', text: '한 판에 띠 8개 풀기', kind: 'solved', goal: 8, reward: 35 },
    { id: 'score600', text: '한 판 600점 넘기기', kind: 'score', goal: 600, reward: 25 },
    { id: 'score1000', text: '한 판 1000점 넘기기', kind: 'score', goal: 1000, reward: 40 },
    { id: 'clean3', text: '실수 없이 띠 3개 풀기', kind: 'clean', goal: 3, reward: 25 },
    { id: 'play3', text: '오늘 3판 하기', kind: 'plays', goal: 3, reward: 15 },
    { id: 'folds30', text: '오늘 접기 30번 하기', kind: 'folds', goal: 30, reward: 20 },
  ];
  const dayKey = (d) => { d = d || new Date(); return d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate(); };
  // 오늘의 퀘스트 3개 (날짜 씨앗 → 누구나 같은 날 같은 퀘스트)
  function dailyQuests(day) {
    const r = makeRng(day), pool = QUEST_POOL.slice(), out = [];
    while (out.length < 3) out.push(pool.splice(Math.floor(r() * pool.length), 1)[0]);
    return out;
  }
  // 판 결과(run)와 오늘 누적(acc: {plays, folds})으로 퀘스트 진행도 계산
  function questValue(q, run, acc) {
    switch (q.kind) {
      case 'solved': return Math.max(acc.solved || 0, run.solved);
      case 'score': return Math.max(acc.score || 0, run.score);
      case 'clean': return Math.max(acc.clean || 0, run.cleanStreak || 0);
      case 'plays': return acc.plays;
      case 'folds': return acc.folds;
      default: return 0;
    }
  }
  // 한 판 💎 = 점수/25 + 별×5 (최소 1)
  function coinsFor(score) { return Math.max(1, Math.floor(score / 25) + stars(score) * 5); }
  // 오늘의 가상 경쟁자 (씨앗 고정) — 내 기록과 섞어 순위표를 만든다
  const RIVALS = ['띠돌이', '접이왕', '종이신', '모서리', '반반', '겹겹이', '새벽접기', '주름'];
  function rivals(day) {
    const r = makeRng(day * 31 + 7);
    return RIVALS.map((name) => ({ name, score: 300 + Math.floor(r() * 1100 / 10) * 10, me: false }));
  }
  function ranking(day, myBest) {
    const list = rivals(day);
    if (myBest > 0) list.push({ name: '나', score: myBest, me: true });
    list.sort((a, b) => b.score - a.score || (a.me ? -1 : 1));
    return list.map((e, i) => Object.assign({ rank: i + 1 }, e));
  }

  return { SKINS, QUEST_POOL, dayKey, dailyQuests, questValue, coinsFor, rivals, ranking, P, makeRng, fold, validFolds, isSolved, makeLevel, newRun, tryFold, tick, stars };
});
