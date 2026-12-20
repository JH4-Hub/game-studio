// 소문 골목 — 게임 규칙 (DOM 없음. 브라우저와 Node 가 같은 코드를 씀)
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.RumorAlleyLogic = factory();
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

  const COLORS = 6; // 지붕 색 번호 0~5 (이름·색깔은 화면 쪽에서)

  // 레벨별 골목 모양: 집 수 n, 거짓말쟁이 수 k (첫 골목만 집 3채로 가볍게)
  function levelSpec(level) {
    return { n: level <= 1 ? 3 : level <= 2 ? 4 : level <= 7 ? 5 : 6, k: level >= 5 ? 2 : 1 };
  }

  // 말 하나가 (거짓말쟁이 집합 L 아래서) 참인가. 지붕 색 같은 '눈에 보이는 것'은 L 과 무관.
  function evalStmt(puz, st, i, L) {
    const col = puz.colors, n = col.length, lies = (j) => L.indexOf(j) >= 0;
    switch (st.t) {
      case 'right': return i < n - 1 && col[i + 1] === st.c;
      case 'left': return i > 0 && col[i - 1] === st.c;
      case 'next': return (i > 0 && col[i - 1] === st.c) || (i < n - 1 && col[i + 1] === st.c);
      case 'self': return col[i] === st.c;
      case 'pos': return i === st.n;
      case 'true': return !lies(st.j);
      case 'liar': return lies(st.j);
      case 'xor': return lies(st.j) !== lies(st.m);
      default: return false;
    }
  }

  function subsets(n, k) {
    const out = [];
    (function rec(start, cur) {
      if (cur.length === k) { out.push(cur.slice()); return; }
      for (let j = start; j < n; j++) { cur.push(j); rec(j + 1, cur); cur.pop(); }
    })(0, []);
    return out;
  }
  // 말들이 모두 맞아떨어지는 거짓말쟁이 후보 전부
  function solutions(puz) {
    const n = puz.colors.length;
    return subsets(n, puz.k).filter((L) =>
      puz.stmts.every((st, i) => evalStmt(puz, st, i, L) === (L.indexOf(i) < 0)));
  }

  function randStmt(rand, puz, i, level) {
    const n = puz.colors.length, col = puz.colors;
    const pick = (a) => a[Math.floor(rand() * a.length)];
    const other = () => { let j; do { j = Math.floor(rand() * n); } while (j === i); return j; };
    const color = () => (rand() < 0.7 ? col[Math.floor(rand() * n)] : Math.floor(rand() * COLORS));
    const r = rand();
    const xorP = level >= 3 ? 0.25 : 0, truthP = 0.4;
    if (r < xorP) { const j = other(); let m = other(); while (m === j) m = other(); return { t: 'xor', j, m }; }
    if (r < xorP + truthP) return { t: rand() < 0.5 ? 'true' : 'liar', j: other() };
    const t = pick(['right', 'left', 'next', 'self', 'pos']);
    if (t === 'pos') return { t, n: Math.floor(rand() * n) };
    return { t, c: color() };
  }

  // 정답이 딱 하나인 골목 만들기. 같은 씨앗·레벨이면 같은 골목.
  function genPuzzle(seed, level) {
    const rand = makeRng((seed * 1000003 + level * 7919) >>> 0);
    const { n, k } = levelSpec(level);
    let last = null;
    for (let tries = 0; tries < 3000; tries++) {
      const pool = [0, 1, 2, 3, 4, 5];
      const colors = [];
      for (let i = 0; i < n; i++) colors.push(pool.splice(Math.floor(rand() * pool.length), 1)[0]);
      const liars = [];
      while (liars.length < k) { const j = Math.floor(rand() * n); if (liars.indexOf(j) < 0) liars.push(j); }
      liars.sort((a, b) => a - b);
      const puz = { colors, k, liars, stmts: [] };
      let ok = true;
      for (let i = 0; i < n && ok; i++) {
        const want = liars.indexOf(i) < 0;
        let st = null;
        for (let t = 0; t < 40 && !st; t++) {
          const c = randStmt(rand, puz, i, level);
          if (evalStmt(puz, c, i, liars) === want) st = c;
        }
        if (!st) ok = false; else puz.stmts.push(st);
      }
      if (!ok) continue;
      last = puz;
      if (solutions(puz).length === 1) return puz;
    }
    return last; // 거의 일어나지 않음
  }

  // ── 한 판 진행 ──
  function newGame(P, seed) {
    const s = { P, seed, level: 1, hearts: P.hearts, time: P.startTime, score: 0, over: false, won: false,
      levelsDone: 0, mult: 1, lastGain: 0, wrongTaps: 0, spent: 0, caught: [], innocent: [], lastBonus: 0, bestStreak: 0, streak: 0, phase: 'play' };
    s.puz = genPuzzle(seed, 1);
    return s;
  }
  function tick(s, dt) {
    if (s.over || s.phase !== 'play') return;
    s.time -= dt; s.spent += dt;
    if (s.time <= 0) { s.time = 0; s.over = true; s.reason = 'time'; }
  }
  // 집 i 를 탭. 반환: 'caught' | 'wrong' | 'ignored'
  function tap(s, i) {
    if (s.over || s.phase !== 'play') return 'ignored';
    if (s.caught.indexOf(i) >= 0 || s.innocent.indexOf(i) >= 0) return 'ignored';
    if (s.puz.liars.indexOf(i) >= 0) {
      s.caught.push(i);
      if (s.caught.length === s.puz.k) { s.phase = 'proof'; clearLevel(s); }
      return 'caught';
    }
    s.innocent.push(i); s.hearts--; s.wrongTaps++; s.streak = 0;
    if (s.hearts <= 0) { s.hearts = 0; s.over = true; s.reason = 'hearts'; }
    return 'wrong';
  }
  function clearLevel(s) {
    const quick = Math.max(0, Math.min(s.P.quickMax, Math.round((s.P.quickSec - s.spent) * s.P.quickRate)));
    s.lastBonus = quick;
    // 3골목 연속(틀린 탭 없이)으로 풀었으면 이번 골목 점수 2배
    s.mult = s.streak >= 3 ? 2 : 1;
    s.lastGain = (s.P.levelScore + quick) * s.mult;
    s.score += s.lastGain;
    s.levelsDone++; s.streak++; s.bestStreak = Math.max(s.bestStreak, s.streak);
    // 이어 하기(11번째~): 골목마다 시간 보너스가 1초씩 줄어 최소 4초
    const add = s.levelsDone > s.P.maxLevels ? Math.max(4, s.P.addTime - (s.levelsDone - s.P.maxLevels)) : s.P.addTime;
    s.time = Math.min(s.P.timeCap, s.time + add);
    if (s.levelsDone === s.P.maxLevels) {
      s.won = true; s.over = true; s.reason = 'win';
      s.score += s.hearts * s.P.heartScore;
    }
  }
  function nextLevel(s) {
    s.level++; s.puz = genPuzzle(s.seed, s.level);
    // 거짓말쟁이가 처음 늘어나는 골목: 시작 시간 +보너스
    if (levelSpec(s.level).k > levelSpec(s.level - 1).k) s.time += s.P.twoLiarBonus || 0;
    s.caught = []; s.innocent = []; s.spent = 0; s.phase = 'play';
  }
  // 10골목 완주 뒤 이어 하기: 집 6채·거짓말쟁이 2명 유지, 다음 골목부터
  function continueRun(s) {
    if (!s.won) return false;
    s.over = false; s.won = false; s.reason = null; s.continued = true;
    nextLevel(s); return true;
  }
  // 정답 뒤 '왜 그런지': 각 집 말이 참이었나
  function proof(s) { return s.puz.stmts.map((st, i) => evalStmt(s.puz, st, i, s.puz.liars)); }

  // 다음 골목에서 거짓말쟁이가 늘어나나 (예고용)
  function liarsRise(level) { return levelSpec(level + 1).k > levelSpec(level).k; }

  return { liarsRise, makeRng, paramsFrom, levelSpec, evalStmt, solutions, genPuzzle, newGame, tick, tap, nextLevel, continueRun, proof, COLORS };
});
