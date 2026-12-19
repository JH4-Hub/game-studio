// 도화선 등불 — 게임 규칙 (DOM 없음. 브라우저와 Node 시뮬레이터가 같은 코드를 씀)
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.FuseLanternLogic = factory();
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

  // 심지 그물 만들기: 불씨(0) → 굵은 줄기 → 갈림길(fork) … → 잎(등불/폭죽통)
  function genTree(rand, P, level) {
    const forkDepth = Math.min(P.maxForkDepth, 1 + Math.floor(level / 2));
    const nodes = [{ id: 0, kind: 'root', depth: 0, parent: -1, kids: [] }];
    const edges = [];
    function addChild(parent, kind) {
      const id = nodes.length;
      nodes.push({ id, kind, depth: nodes[parent].depth + 1, parent, kids: [] });
      edges.push({ id: edges.length, a: parent, b: id });
      nodes[parent].kids.push(edges.length - 1);
      return id;
    }
    function grow(id) {
      const k = nodes[id].depth;
      const fork = k <= forkDepth && (k === 1 || rand() >= P.earlyLeafP);
      if (!fork) { nodes[id].kind = 'leaf'; return; }
      nodes[id].kind = 'fork';
      const n = level >= 5 && k === 2 && rand() < P.tripleP ? 3 : 2;
      for (let i = 0; i < n; i++) grow(addChild(id, 'leaf'));
    }
    grow(addChild(0, 'leaf'));
    return { nodes, edges };
  }

  function layout(t) {
    const leaves = t.nodes.filter((n) => n.kind === 'leaf');
    const maxD = Math.max(...t.nodes.map((n) => n.depth));
    const stepY = 100 / maxD;
    let li = 0;
    (function place(id) {
      const n = t.nodes[id];
      n.y = 122 - n.depth * stepY;
      if (n.kind === 'leaf') { n.x = 12 + 76 * (li + 0.5) / leaves.length; li++; return; }
      n.kids.forEach((e) => place(t.edges[e].b));
      const xs = n.kids.map((e) => t.nodes[t.edges[e].b].x);
      n.x = n.kind === 'root' ? xs[0] : xs.reduce((a, b) => a + b, 0) / xs.length;
    })(0);
    t.nodes[0].x = t.nodes[1].x; // 불씨는 줄기 바로 아래
    for (const e of t.edges) {
      const A = t.nodes[e.a], B = t.nodes[e.b];
      e.len = Math.hypot(A.x - B.x, A.y - B.y);
    }
  }

  function markPure(t) {
    (function post(id) {
      const n = t.nodes[id];
      if (n.kind === 'cracker') n.pure = true;
      else if (n.kind === 'lantern') n.pure = false;
      else { let all = true; n.kids.forEach((e) => { post(t.edges[e].b); if (!t.nodes[t.edges[e].b].pure) all = false; }); n.pure = n.kids.length > 0 && all; }
    })(0);
  }

  // 5판부터: 되돌아오는 고리. 다른 가지의 갈림길에서 폭죽통으로 가는 별도 심지가 하나 더 있다
  function addLoop(t, rand) {
    const anc = (w) => { const set = new Set(); for (let n = w; n >= 0; n = t.nodes[n].parent) set.add(n); return set; };
    const crackers = t.nodes.filter((n) => n.kind === 'cracker');
    const cand = [];
    for (const w of crackers) {
      const A = anc(w.id);
      for (const u of t.nodes) if (u.kind === 'fork' && u.id !== 0 && !A.has(u.id) && u.depth >= 1) cand.push([u, w]);
    }
    if (!cand.length) return;
    const [u, w] = cand[Math.floor(rand() * cand.length)];
    t.edges.push({ id: t.edges.length, a: u.id, b: w.id, loop: true, len: Math.hypot(u.x - w.x, u.y - w.y), prog: 0, cut: false, done: false, trunk: false, slow: false });
  }

  function buildLevel(P, seed, level, attempt) {
    const rand = makeRng((seed * 1000003 + level * 7919 + attempt * 104729) >>> 0);
    const t = genTree(rand, P, level);
    layout(t);
    const leaves = t.nodes.filter((n) => n.kind === 'leaf');
    if (level === 1) { const f = rand() < 0.5; leaves[0].kind = f ? 'lantern' : 'cracker'; leaves[1].kind = f ? 'cracker' : 'lantern'; }
    else leaves.forEach((n) => { n.kind = rand() < P.lanternP ? 'lantern' : 'cracker'; });
    if (!leaves.some((n) => n.kind === 'lantern')) leaves[Math.floor(rand() * leaves.length)].kind = 'lantern';
    if (!leaves.some((n) => n.kind === 'cracker')) leaves[Math.floor(rand() * leaves.length)].kind = 'cracker';
    markPure(t);
    t.edges.forEach((e) => {
      e.prog = 0; e.cut = false; e.done = false; e.trunk = e.a === 0;
      e.slow = level >= 3 && !e.trunk && rand() < P.knotP;
    });
    t.nodes.forEach((n) => { n.lit = n.id === 0; });
    if (level === 2) { // 2판: 느린 매듭 딱 1개
      const c = t.edges.filter((e) => !e.trunk);
      if (c.length) c[Math.floor(rand() * c.length)].slow = true;
    }
    if (level >= P.loopFrom) addLoop(t, rand);
    return t;
  }

  function setup(s, attempt) {
    const t = buildLevel(s.P, s.seed, s.level, attempt);
    s.attempt = attempt; s.nodes = t.nodes; s.edges = t.edges;
    s.t = 0; s.cuts = s.P.startCuts; s.phase = 'play'; s.events = []; s.lanterns = t.nodes.filter((n) => n.kind === 'lantern').length; s.litCount = 0; s.undoLeft = 1; s.lastCut = null; s.cutLog = [];
    s.speed = Math.min(P2(s).fireSpeed * 3.2, P2(s).fireSpeed * (1 + P2(s).speedGrowth * (s.level - 1)));
    s.delay = Math.max(1, s.P.startDelay - 0.25 * (s.level - 1));
  }
  const P2 = (s) => s.P;

  // 다음 판 미리 보기: 갈림길·매듭·고리 개수 (현재 상태는 건드리지 않음)
  function peek(s) {
    const q = { P: s.P, seed: s.seed, level: s.level + 1, hearts: s.hearts };
    newLevel(q);
    return { forks: q.nodes.filter((n) => n.kind === 'fork').length, knots: q.edges.filter((e) => e.slow).length, loops: q.edges.filter((e) => e.loop).length };
  }

  // 완벽하게 즉시 끊는 봇으로 풀리는 판인지 확인 (풀리지 않는 판은 버림)
  function solvable(s) {
    if (s.nodes.filter((n) => n.kind === 'lantern' || n.kind === 'cracker').length < Math.min(6, 2 + Math.floor(s.level / 2))) return false;
    const q = Object.assign({}, s);
    for (let i = 0; i < 4000 && q.phase === 'play'; i++) {
      while (q.cuts > 0) { const tg = targets(q); if (!tg.length) break; cut(q, tg[0]); }
      update(q, 0.05);
    }
    return (q.phase === 'cleared' || q.phase === 'won') && q.hearts === s.P.hearts;
  }

  function newLevel(s, retry) {
    if (retry) { setup(s, s.attempt); return; }
    let a = 0;
    for (; a < 120; a++) { const probe = Object.assign({}, s); setup(probe, a); if (solvable(probe)) break; }
    setup(s, Math.min(a, 119));
  }

  function newRun(P, seed) {
    const s = { P, seed, rand: makeRng(seed), level: 1, hearts: P.hearts, cleared: 0, bonus: 0, phase: 'play' };
    newLevel(s);
    return s;
  }

  const canCut = (s, e) => !e.cut && !e.trunk && e.prog === 0 && !s.nodes[e.a].lit && s.phase === 'play';
  // 13판~ 바람: windPeriod 초마다 방향(왼/오)이 바뀌고, 바람 쪽 가지는 빨리·반대쪽은 느리게 탄다
  const windOn = (s) => s.level >= s.P.windFrom;
  const windDir = (s) => (windOn(s) ? (Math.floor(Math.max(0, s.t - s.delay) / s.P.windPeriod) % 2 === (s.level % 2) ? -1 : 1) : 0);
  function edgeSide(s, e) {
    if (e.loop || e.trunk) return 0;
    const kids = s.nodes[e.a].kids;
    if (kids.length < 2) return 0;
    const i = kids.indexOf(e.id);
    return i === 0 ? -1 : i === kids.length - 1 ? 1 : 0;
  }
  const windMul = (s, e) => { if (!windOn(s)) return 1; const w = edgeSide(s, e) * windDir(s); return w > 0 ? s.P.windFast : w < 0 ? s.P.windSlow : 1; };
  const edgeSpeed = (s, e) => s.speed * (e.slow ? s.P.knotSlow : 1) * windMul(s, e);

  function cut(s, id) {
    const e = s.edges[id];
    if (!e || !canCut(s, e)) return { ok: false, reason: 'burning' };
    if (s.cuts <= 0) return { ok: false, reason: 'nocuts' };
    s.cuts--; e.cut = true; s.lastCut = id; s.cutLog.push({ t: s.t, edge: id }); s.events.push({ type: 'cut', edge: id });
    return { ok: true };
  }

  // 방금 끊은 조각 되돌리기 (판당 1번). 불이 아직 그 조각 시작점에 안 왔을 때만
  function canUndo(s) {
    if (s.phase !== 'play' || s.undoLeft <= 0 || s.lastCut == null) return false;
    const e = s.edges[s.lastCut];
    return !!e && e.cut && e.prog === 0 && !s.nodes[e.a].lit;
  }
  function undo(s) {
    if (!canUndo(s)) return { ok: false };
    const id = s.lastCut, e = s.edges[id];
    e.cut = false; s.lastCut = null; s.undoLeft--;
    for (let i = s.cutLog.length - 1; i >= 0; i--) if (s.cutLog[i].edge === id) { s.cutLog.splice(i, 1); break; }
    s.cuts = Math.min(s.P.maxCuts, s.cuts + 1);
    s.events.push({ type: 'undo', edge: id });
    return { ok: true, edge: id };
  }

  // 불이 이 조각의 시작점에 닿기까지 남은 시간(초). 끊긴 길이 막고 있으면 Infinity
  function eta(s, id) {
    let e = s.edges[id], total = Math.max(0, s.delay - s.t);
    if (s.nodes[e.a].lit) return total;
    let n = e.a;
    while (!s.nodes[n].lit) {
      const pe = s.edges[findParentEdge(s, n)];
      if (pe.cut) return Infinity;
      total += (pe.len - pe.prog) / edgeSpeed(s, pe);
      n = pe.a;
    }
    return total;
  }
  function findParentEdge(s, n) { return s.edges.findIndex((x) => x.b === n); }

  // 끊어야 할 곳: 폭죽통만 달린 가지의 뿌리 조각 (가까운 순)
  function targets(s) {
    return s.edges.filter((e) => canCut(s, e) && (e.loop ? s.nodes[e.b].kind === 'cracker' && !s.nodes[e.b].lit : s.nodes[e.b].pure) && !s.nodes[e.a].pure)
      .sort((x, y) => eta(s, x.id) - eta(s, y.id)).map((e) => e.id);
  }

  function ignite(s, id) {
    const n = s.nodes[id]; if (n.lit) return; n.lit = true;
    if (n.kind === 'lantern') { s.litCount++; s.cuts = Math.min(s.P.maxCuts, s.cuts + 1); s.events.push({ type: 'lantern', node: id }); }
    else if (n.kind === 'cracker') { n.boom = true; s.hearts = Math.max(0, s.hearts - 1); s.events.push({ type: 'cracker', node: id }); if (s.hearts === 0) s.phase = 'over'; }
    else if (n.kind === 'fork') s.events.push({ type: 'fork', node: id });
  }

  function update(s, dt) {
    if (s.phase !== 'play') return;
    s.t += dt;
    if (s.t < s.delay) return;
    for (const e of s.edges) {
      if (e.cut || e.done || !s.nodes[e.a].lit) continue;
      if (e.loop && s.nodes[e.b].lit) { e.done = true; continue; }
      e.prog = Math.min(e.len, e.prog + edgeSpeed(s, e) * dt);
      if (e.prog >= e.len) { e.done = true; ignite(s, e.b); if (s.phase === 'over') return; }
    }
    if (s.edges.some((e) => !e.cut && !e.done && s.nodes[e.a].lit)) return; // 아직 타는 중
    if (s.litCount >= s.lanterns) {
      s.cleared++;
      const b = s.cuts * s.P.cutBonus; s.bonus += b; s.events.push({ type: 'bonus', bonus: b });
      s.phase = s.level >= s.P.maxLevels && !s.endless ? 'won' : 'cleared';
    } else {
      s.hearts--; s.phase = s.hearts <= 0 ? 'over' : 'failed';
    }
    s.events.push({ type: s.phase });
  }

  // cleared → 다음 판, failed → 같은 판 다시
  function next(s) {
    if (s.phase === 'cleared') { s.level++; newLevel(s); }
    else if (s.phase === 'failed') newLevel(s, true);
  }

  // 12판을 깬 뒤 이어 하기: 같은 규칙, 불 속도만 판마다 조금씩 빨라짐 (판수 계속 기록)
  function continueRun(s) {
    if (s.phase !== 'won') return false;
    s.endless = true; s.level++; newLevel(s); return true;
  }

  // 실패 다시 보기: 같은 판을 처음부터, 내가 끊은 시각 그대로 재생 (불 속도는 화면에서 2배로 돌림)
  function replayStart(s) {
    const q = { P: s.P, seed: s.seed, level: s.level, hearts: 99, cleared: 0, bonus: 0, endless: s.endless, replay: true };
    setup(q, s.attempt);
    q.log = s.cutLog.map((c) => ({ t: c.t, edge: c.edge }));
    while (q.log.length && q.log[0].t < q.delay) q.edges[q.log.shift().edge].cut = true;
    q.t = q.delay;
    return q;
  }
  function replayStep(q, dt) {
    while (q.log.length && q.log[0].t <= q.t) q.edges[q.log.shift().edge].cut = true;
    update(q, dt);
  }
  // 폭죽통에 불을 데려간 조각들 (불이 실제로 지난 것만)
  function badEdges(q) {
    const out = new Set();
    for (const n of q.nodes) {
      if (n.kind !== 'cracker' || !n.boom) continue;
      for (let c = n.id; c > 0;) {
        const pe = q.edges.find((e) => e.b === c && !e.loop);
        if (!pe) break;
        if (pe.done) out.add(pe.id);
        c = pe.a;
      }
      q.edges.forEach((e) => { if (e.loop && e.b === n.id && e.prog > 0) out.add(e.id); });
    }
    return [...out];
  }

  const score = (s) => s.cleared * 100 + s.hearts * 10 + s.bonus;

  return { windOn, windDir, windLeft: (s) => s.P.windPeriod - (Math.max(0, s.t - s.delay) % s.P.windPeriod), continueRun, replayStart, replayStep, badEdges, peek, canUndo, undo, makeRng, paramsFrom, newRun, newLevel, cut, canCut, eta, targets, update, next, score, edgeSpeed };
});
