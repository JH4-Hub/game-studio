// 층층 시럽병 — 규칙 (DOM 없음. 브라우저와 Node 시뮬레이터가 같이 씀)
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.SyrupLogic = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  // 액체 번호 = 밀도 순서 (0 이 가장 무겁다: 꿀 > 딸기 > 우유 > 기름 > 거품)
  const HONEY = 0, BERRY = 1, MILK = 2, OIL = 3, FOAM = 4;
  const CUP = 4; // pour 의 목적지 번호: 병은 0~3, 주문 컵은 4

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
  // 밀도 정렬: 무거운 것이 아래(앞), 가벼운 것이 위(뒤)
  const settle = (arr) => arr.sort((a, b) => a - b);

  function newRun(P, seed) {
    const s = { P, seed, rand: makeRng(seed), rand2: makeRng(seed ^ 0x9e3779b9), t: 0, phase: 'play',
      bottles: [[], [], [], []], cup: [], order: null, hearts: P.hearts, score: 0, sold: 0, fails: 0, wasted: 0,
      nextDrop: P.dropEvery, discovered: [], events: [], why: '', moves: 0, bestOrder: 0, undosLeft: P.undos || 0, snap: null, pre: null, foamWarned: false, skimsLeft: P.skims || 0 };
    // 처음: 병 0~2 에 무작위로 나눠 채우고 한 병은 비워 둔다
    for (let i = 0; i < P.startCells; i++) {
      const b = Math.floor(s.rand() * 3);
      if (s.bottles[b].length < P.cap) s.bottles[b].push(Math.floor(s.rand() * P.colors));
    }
    s.bottles.forEach(settle);
    newOrder(s);
    return s;
  }

  function supply(s) { // 병 안의 색별 칸 수 (거품 제외)
    const c = [0, 0, 0, 0];
    for (const b of s.bottles) for (const v of b) if (v < 4) c[v]++;
    return c;
  }
  const countsOf = (arr) => { const c = [0, 0, 0, 0]; for (const v of arr) if (v < 4) c[v]++; return c; };

  // 손님 주문: 지금 병에 있는 액체 안에서만 만든다 (만들 수 없는 주문은 안 나옴)
  function newOrder(s) {
    const P = s.P, sup = supply(s), r = s.rand2;
    const maxTotal = Math.min(P.maxTotalCap, P.maxTotalStart + Math.floor(s.sold / P.growEvery));
    const avail = [0, 1, 2, 3].filter((c) => sup[c] > 0);
    const want = Math.min(avail.length, s.sold < 2 ? 2 : s.sold < 6 ? 2 + (r() < 0.5 ? 1 : 0) : 2 + Math.floor(r() * 3));
    const need = [0, 0, 0, 0];
    // 처음 두 주문: 한 색 두 칸짜리 쉬운 주문 (세 번째부터 색 섞기)
    const easy = avail.filter((c) => sup[c] >= 2);
    if (s.sold < 2 && easy.length) {
      const c = easy[Math.floor(r() * easy.length)]; need[c] = 2;
      s.order = { need, total: 2, big: false, left: P.orderTime, key: String(c) };
      s.cup = []; s.events.push({ type: 'order', order: s.order }); return;
    }
    const pool = avail.slice().sort(() => r() - 0.5).slice(0, Math.max(1, want));
    let total = 0;
    for (const c of pool) { need[c] = 1; total++; }
    let guard = 40;
    while (total < Math.min(maxTotal, Math.max(pool.length, 3)) && guard-- > 0) {
      const c = pool[Math.floor(r() * pool.length)];
      if (need[c] < sup[c] && need[c] < 3) { need[c]++; total++; }
    }
    // 큰 주문: 판 중반부터 가끔 한 칸 더 많은 주문 (점수 2배, 인내 시간 그대로)
    let big = false;
    if (P.bigAt && s.t >= P.bigAt && r() < P.bigChance && total < P.cap) {
      const cand = pool.filter((c) => need[c] < sup[c]);
      if (cand.length) { need[cand[Math.floor(r() * cand.length)]]++; total++; big = true; }
    }
    s.order = { need, total, big, left: P.orderTime, key: need.map((n, i) => n > 0 ? i : '').join('') };
    s.cup = [];
    s.events.push({ type: 'order', order: s.order });
  }

  // 병 from 의 맨 위 한 덩어리(같은 색 연속 칸)를 to 로 따른다. 컵은 주문 칸 수만큼만 받는다.
  function pourInfo(s, from, to) {
    if (s.phase !== 'play') return { ok: false, why: 'over' };
    if (from === to || from < 0 || from > 3 || to < 0 || to > CUP) return { ok: false, why: 'same' };
    const src = s.bottles[from]; if (!src.length) return { ok: false, why: 'empty' };
    const c = src[src.length - 1]; let k = 0;
    for (let i = src.length - 1; i >= 0 && src[i] === c; i--) k++;
    const dest = to === CUP ? s.cup : s.bottles[to], capacity = to === CUP ? s.order.total : s.P.cap;
    if (to === CUP && c === FOAM) return { ok: false, why: 'foam' };
    const n = Math.min(k, capacity - dest.length);
    if (n <= 0) return { ok: false, why: 'full' };
    return { ok: true, color: c, n, run: k };
  }
  function pour(s, from, to) {
    const info = pourInfo(s, from, to); if (!info.ok) return info;
    const src = s.bottles[from], dest = to === CUP ? s.cup : s.bottles[to];
    s.snap = { bottles: s.bottles.map((b) => b.slice()), cup: s.cup.slice(), from, to, color: info.color, n: info.n };
    src.length -= info.n;
    // 얼마나 아래로 파고들었나 (새 칸보다 가벼운 칸 수 = 밀려 올라간 칸)
    const lighter = dest.filter((v) => v > info.color).length;
    for (let i = 0; i < info.n; i++) dest.push(info.color);
    settle(dest);
    s.moves++;
    const res = { ok: true, color: info.color, n: info.n, sunk: lighter > 0 ? info.n : 0, lifted: lighter, to, from };
    s.events.push(Object.assign({ type: 'pour' }, res));
    if (to === CUP) checkCup(s);
    return res;
  }

  // 직전 따르기 취소. 그 뒤 판매·실패·새 액체 낙하가 있었으면 못 한다 (snap 이 지워짐)
  function undoInfo(s) { return canUndo(s) ? { from: s.snap.from, to: s.snap.to, color: s.snap.color, n: s.snap.n } : null; }
  function canUndo(s) { return s.phase === 'play' && s.undosLeft > 0 && !!s.snap; }
  function undo(s) {
    if (!canUndo(s)) return { ok: false };
    s.bottles = s.snap.bottles; s.cup = s.snap.cup; s.snap = null; s.undosLeft--; s.moves--;
    s.events.push({ type: 'undo' });
    return { ok: true };
  }

  // 거품 걷어내기: 병 맨 위가 거품이면 그 한 칸을 버린다 (하트·점수 손해 없음, 되돌리기와 별개)
  function skimTargets(s) { return [0, 1, 2, 3].filter((i) => { const b = s.bottles[i]; return b.length && b[b.length - 1] === FOAM; }); }
  function canSkim(s) { return s.phase === 'play' && s.skimsLeft > 0 && skimTargets(s).length > 0; }
  function skim(s, bottle) {
    if (!canSkim(s)) return { ok: false };
    const ts = skimTargets(s), b = bottle != null && ts.includes(bottle) ? bottle : ts[0];
    s.bottles[b].pop(); s.skimsLeft--; s.snap = null;
    s.events.push({ type: 'skim', bottle: b });
    return { ok: true, bottle: b };
  }

  function checkCup(s) {
    const have = countsOf(s.cup), need = s.order.need;
    for (let c = 0; c < 4; c++) if (have[c] > need[c]) return failOrder(s, 'over', c);
    if (s.cup.length === s.order.total) sell(s);
  }
  function speedNow(s) { return Math.round(Math.max(0, s.order.left) / s.P.orderTime * s.P.speedPts) * (s.order.big ? 2 : 1); }
  function sell(s) {
    const P = s.P, o = s.order, colors = o.need.filter((n) => n > 0).length;
    const speed = Math.round(Math.max(0, o.left) / P.orderTime * P.speedPts);
    let gain = o.total * P.cellPts + (colors - 1) * P.varietyPts + speed;
    if (o.big) gain *= 2;
    const isNew = o.key.length >= 2 && !s.discovered.includes(o.key);
    if (isNew) { s.discovered.push(o.key); gain += P.firstDiscoverPts; }
    s.snap = null; s.score += gain; s.sold++;
    if (s.undosLeft < (P.undoMax || 2)) { s.undosLeft++; s.events.push({ type: 'recharge', left: s.undosLeft }); } s.bestOrder = Math.max(s.bestOrder, gain);
    s.events.push({ type: 'sold', gain, key: o.key, isNew, speed, total: o.total, big: !!o.big });
    newOrder(s);
  }
  function failOrder(s, why, color) {
    s.snap = null; s.hearts--; s.fails++; s.wasted += s.cup.length;
    s.events.push({ type: 'fail', why, color, hearts: s.hearts });
    if (s.hearts <= 0) return endRun(s, 'hearts');
    newOrder(s);
  }
  function endRun(s, why) { if (s.phase === 'over') return; s.phase = 'over'; s.why = why; s.events.push({ type: 'end', why }); }

  // 새 액체 한 칸이 아무 병(안 찬 병)에 떨어진다
  function dropOne(s) {
    const P = s.P, r = s.rand;
    const color = s.t >= P.foamAt && r() < P.foamChance ? FOAM : Math.floor(r() * P.colors);
    const open = [0, 1, 2, 3].filter((i) => s.bottles[i].length < P.cap);
    if (!open.length) { s.snap = null; s.events.push({ type: 'overflow' }); s.hearts--; if (s.hearts <= 0) endRun(s, 'hearts'); return; }
    const b = s.pre != null && open.includes(s.pre) ? s.pre : open[Math.floor(r() * open.length)];
    s.pre = null; s.snap = null; s.bottles[b].push(color); settle(s.bottles[b]);
    s.events.push({ type: 'drop', bottle: b, color });
  }

  function tick(s, dt) {
    if (s.phase !== 'play') return;
    s.t += dt; s.order.left -= dt;
    // 예고: 다음 낙하 병을 미리 정해 두고(다 차면 다시 고름), 거품이 시작되기 10초 전에 한 번 알린다
    if (s.pre == null && s.nextDrop - s.t <= (s.P.preview || 8)) {
      const open = [0, 1, 2, 3].filter((i) => s.bottles[i].length < s.P.cap);
      if (open.length) s.pre = open[Math.floor(s.rand() * open.length)];
    }
    if (!s.foamWarned && s.P.foamAt && s.t >= s.P.foamAt - 10) { s.foamWarned = true; s.events.push({ type: 'foamWarn' }); }
    while (s.t >= s.nextDrop && s.phase === 'play') { dropOne(s); s.nextDrop += (s.P.lateAt && s.t >= s.P.lateAt) ? s.P.dropLate : s.P.dropEvery; }
    if (s.phase === 'play' && s.order.left <= 0) failOrder(s, 'time');
    if (s.phase === 'play' && s.t >= s.P.duration) endRun(s, 'time');
  }

  // 칸 수 부족 표시용: 컵에 아직 더 필요한 색
  function remaining(s) { const h = countsOf(s.cup); return s.order.need.map((n, i) => Math.max(0, n - h[i])); }

  return { HONEY, BERRY, MILK, OIL, FOAM, CUP, makeRng, paramsFrom, newRun, pour, pourInfo, canUndo, undoInfo, canSkim, skim, skimTargets, speedNow, undo, tick, remaining, supply, countsOf, settle };
});
