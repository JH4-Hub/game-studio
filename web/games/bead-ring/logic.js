// 구슬 반지 — 게임 규칙 (DOM 없음. 브라우저와 Node 시뮬레이터가 같은 코드를 씀)
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.BeadRingLogic = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const STONE = -1; // 돌 구슬: 합쳐지지 않음 (옆에서 합쳐질 때 금이 가서 크기 1 구슬이 됨)

  function makeRng(seed) { // mulberry32
    let a = seed >>> 0;
    const f = function () {
      a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    f.state = () => a; f.setState = (v) => { a = v; };
    return f;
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

  // 이번 판 목표: 판 시작 때 하나 (씨앗에서 따로 뽑아 구슬 순서는 그대로)
  const GOALS = [{ id: 'size4', n: 4 }, { id: 'chain3', n: 3 }, { id: 'crack', n: 1 }, { id: 'chain4', n: 4 }, { id: 'size5', n: 5 }];
  function goalDone(s, ev) {
    const g = s.goal;
    if (g.id === 'size4' || g.id === 'size5') return s.maxSize >= g.n;
    if (g.id === 'chain3' || g.id === 'chain4') return ev.some((e) => e.type === 'merge' && e.chain >= g.n);
    return ev.some((e) => e.type === 'merge' && e.cracked.length > 0);
  }

  function newGame(P, seed) {
    const s = { P, seed, rand: makeRng(seed), ring: Array(P.slots).fill(0), drawn: 0, sinceStone: 0, turns: 0,
      score: 0, gems: 0, erasers: 0, lowLeft: 0, maxSize: 0, reward: false, over: false, cur: 0, next: 0, next2: 0, made: {},
      goal: null, offers: [], bigHit: null, goalHit: false, bestChain: 0, cracks: 0, undoLeft: P.undos == null ? 1 : P.undos, undo: null };
    s.cur = draw(s); s.next = draw(s); s.next2 = draw(s);
    // 목표 후보 2개 (씨앗에서 따로 뽑아 구슬 순서는 그대로). 고르지 않고 끼우면 첫 번째가 목표
    const gr = makeRng(seed ^ 0x5bd1e995), a = Math.floor(gr() * GOALS.length);
    const b = (a + 1 + Math.floor(gr() * (GOALS.length - 1))) % GOALS.length;
    s.offers = [GOALS[a], GOALS[b]]; s.goal = s.offers[0];
    return s;
  }

  // 첫 수를 두기 전에만 목표를 바꿀 수 있다
  function chooseGoal(s, k) {
    if (s.turns > 0 || !s.offers[k]) return false;
    s.goal = s.offers[k]; return true;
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
    if (s.rand.state) s.undo = { ring: snap(s), cur: s.cur, next: s.next, next2: s.next2, rng: s.rand.state(), drawn: s.drawn,
      sinceStone: s.sinceStone, turns: s.turns, score: s.score, gems: s.gems, erasers: s.erasers, lowLeft: s.lowLeft,
      maxSize: s.maxSize, made: Object.assign({}, s.made), goalHit: s.goalHit, bestChain: s.bestChain, cracks: s.cracks, bigHit: s.bigHit };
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
      if (chain > s.bestChain) s.bestChain = chain;
      s.cracks += cracked.length;
      if (!s.bigHit || pts > s.bigHit.pts) s.bigHit = { size: ns, pts, chain };
      ev.push({ type: 'merge', at: i, from: run, size: ns, chain, pts, count: run.length + 1, cracked, first, ring: snap(s) });
      if (ns >= s.P.gemSize) {
        s.ring[i] = 0; s.gems++; s.score += s.P.gemScore; s.reward = true;
        ev.push({ type: 'gem', at: i, pts: s.P.gemScore, ring: snap(s) });
        break;
      }
    }
    if (s.P.lateFrom > 0 && s.turns === s.P.lateFrom && s.P.stoneEveryLate > 0) ev.push({ type: 'late', ring: snap(s) });
    if (!s.goalHit && goalDone(s, ev)) {
      s.goalHit = true; const b = s.P.goalBonus == null ? 50 : s.P.goalBonus; s.score += b;
      ev.push({ type: 'goal', pts: b, ring: snap(s) });
    }
    if (s.reward) s.undo = null; // 보석 보상을 고른 뒤에는 되돌리지 않는다
    checkOver(s);
    return ev;
  }

  const canUndo = (s) => !!s.undo && s.undoLeft > 0 && !s.reward;

  // 방금 끼운 한 수 되돌리기 (판당 undos 번, 점수·연쇄·목표 달성도 함께 취소)
  function undo(s) {
    if (!canUndo(s)) return false;
    const u = s.undo;
    s.ring = u.ring.slice(); s.cur = u.cur; s.next = u.next; s.next2 = u.next2; s.rand.setState(u.rng);
    s.drawn = u.drawn; s.sinceStone = u.sinceStone; s.turns = u.turns; s.score = u.score; s.gems = u.gems;
    s.erasers = u.erasers; s.lowLeft = u.lowLeft; s.maxSize = u.maxSize; s.made = Object.assign({}, u.made); s.goalHit = u.goalHit; s.bestChain = u.bestChain; s.cracks = u.cracks; s.bigHit = u.bigHit;
    s.over = false; s.undo = null; s.undoLeft--;
    return true;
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
    s.ring[i] = 0; s.erasers--; s.undo = null;
    checkOver(s);
    return true;
  }

  return { STONE, makeRng, paramsFrom, newGame, chooseGoal, place, preview, erase, undo, canUndo, rewards, takeReward, emptyCount };
});
