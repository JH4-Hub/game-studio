// 색띠 접기 — 규칙 (DOM 없음, 브라우저·Node 공용)
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.StripFoldLogic = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const P = { time: 60, penalty: 3, bonusTime: 4, base: 100, speedPerSec: 10, parPerFold: 3, stars: [400, 800, 1300], bossEvery: 5, bossLen: 10, bossBase: 200, bossTime: 8, comboStep: 0.25, comboMax: 4 };
  const isBoss = (level) => level % P.bossEvery === 0;

  function makeRng(seed) { // mulberry32
    let a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // 물감 섞기: 같은 색은 그대로, 다른 두 색이 겹치면 남은 세 번째 색 (0,1,2)
  const mix = (a, b) => (a === b ? a : 3 - a - b);

  // 선 i (1..n-1) 에서 접기. 항상 접힌다. 겹친 칸은 물감이 섞이고, 긴 쪽이 남는다.
  function fold(strip, i) {
    const n = strip.length;
    if (i < 1 || i > n - 1) return null;
    const m = Math.min(i, n - i);
    const out = i <= n - i ? strip.slice(i) : strip.slice(0, i);
    for (let k = 0; k < m; k++) out[i <= n - i ? k : i - 1 - k] = mix(strip[i - 1 - k], strip[i + k]);
    return out;
  }
  function validFolds(strip) {
    const r = [];
    for (let i = 1; i < strip.length; i++) r.push(i);
    return r;
  }
  // 한 칸이 되어 목표 색이면 성공
  function isSolved(strip, goal) { return strip.length === 1 && strip[0] === goal; }

  // 풀 수 있는 띠 만들기: 목표 색 한 칸에서 거꾸로 펼친다 (섞이기 전 두 색을 거꾸로 고른다)
  function makeLevel(level, rand) {
    const boss = isBoss(level);
    const goal = Math.floor(rand() * 3);
    const len = boss ? P.bossLen : Math.min(3 + Math.floor(level / 2), 9);
    let strip = [goal], steps = 0, guard = 0;
    while (strip.length < len && guard++ < 80) {
      const L0 = strip.length, room = len - L0;
      const prepend = rand() < 0.5 || room >= L0 && L0 === 1;
      const k = 1 + Math.floor(rand() * Math.min(prepend ? L0 : Math.max(1, L0 - 1), room));
      if (!prepend && k >= L0) continue;
      const b = [], next = strip.slice();
      for (let j = 0; j < k; j++) {
        const pos = prepend ? j : L0 - 1 - j, c = strip[pos];
        const bj = Math.floor(rand() * 3);
        b.push(bj); next[pos] = bj === c ? c : 3 - bj - c; // 원래 칸 a: mix(a, b) = c
      }
      strip = prepend ? b.slice().reverse().concat(next) : next.concat(b);
      steps++;
    }
    return { strip, orig: strip.slice(), goal, par: Math.max(1, steps) * P.parPerFold, boss };
  }

  function newRun(seed) {
    const s = { seed, rand: makeRng(seed), time: P.time, score: 0, solved: 0, wrong: 0, level: 1, over: false, folds: 0, clean: 0, cleanStreak: 0, combo: 0 };
    nextLevel(s);
    return s;
  }
  function nextLevel(s) { s.cur = makeLevel(s.level, s.rand); s.strip = s.cur.strip; s.levelTime = 0; }

  // 접기 시도 → {ok, solved, failed, gain, bonus}
  // 한 칸이 됐는데 목표 색이 아니면 실패: 시간 -3초, 띠는 처음 모양으로 되돌아간다
  function tryFold(s, i) {
    if (s.over) return { ok: false };
    const r = fold(s.strip, i);
    if (!r) return { ok: false };
    s.strip = r; s.folds++;
    if (r.length > 1) return { ok: true, solved: false };
    if (!isSolved(r, s.cur.goal)) {
      s.wrong++; s.clean = 0; s.combo = 0; s.time = Math.max(0, s.time - P.penalty); s.strip = s.cur.orig.slice();
      if (s.time <= 0) s.over = true;
      return { ok: true, solved: false, failed: true };
    }
    const bonus = Math.max(0, Math.round((s.cur.par - s.levelTime) * P.speedPerSec));
    const boss = s.cur.boss, mult = 1 + P.comboStep * Math.min(s.combo, P.comboMax);
    const gain = Math.round(((boss ? P.bossBase : P.base) + bonus) * mult);
    s.score += gain; s.solved++; s.clean++; s.cleanStreak = Math.max(s.cleanStreak, s.clean); s.level++; s.time += boss ? P.bossTime : P.bonusTime;
    s.combo++; s.bestCombo = Math.max(s.bestCombo || 0, s.combo);
    nextLevel(s);
    return { ok: true, solved: true, gain, bonus, mult, boss };
  }
  // 처음 띠로 되돌리기 (시간 -3초) — 막다른 길에서 탈출
  function reset(s) {
    if (s.over) return false;
    s.strip = s.cur.orig.slice(); s.clean = 0; s.combo = 0; s.time = Math.max(0, s.time - P.penalty);
    if (s.time <= 0) s.over = true;
    return true;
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

  return { mix, reset, isBoss, SKINS, QUEST_POOL, dayKey, dailyQuests, questValue, coinsFor, rivals, ranking, P, makeRng, fold, validFolds, isSolved, makeLevel, newRun, tryFold, tick, stars };
});
