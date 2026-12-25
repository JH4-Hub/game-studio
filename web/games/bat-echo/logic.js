// 박쥐 메아리 — 규칙 (DOM 없음). 브라우저·Node 공통
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.BatEchoLogic = factory();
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

  // 동굴 단계표: [가로세로, 바위 수, 보석 수]
  function caveSpec(P, n) {
    const T = [[5, 4, 1], [5, 5, 1], [6, 7, 2], [6, 8, 2], [7, 10, 2], [7, 11, 2], [8, 14, 2], [8, 16, 2]];
    if (n > T.length) return { size: 8, rocks: Math.min(16 + (n - T.length) * 2, 22) + (P.rockBonus | 0), gems: 2 };
    const t = T[n - 1];
    return { size: t[0], rocks: t[1] + (P.rockBonus | 0), gems: t[2] };
  }

  // 동굴 조건: 보석(모두)이 만족하는 한 줄 단서. 후보를 줄여 주는 데 쓴다
  const CONDS = {
    notEdge: (c, i) => { const x = i % c.size, y = (i - x) / c.size; return x > 0 && y > 0 && x < c.size - 1 && y < c.size - 1; },
    edge: (c, i) => !CONDS.notEdge(c, i),
    rowRocks: (c, i) => { const y = Math.floor(i / c.size); let k = 0; for (let x = 0; x < c.size; x++) if (c.rock[y * c.size + x]) k++; return k >= 2; },
    colRocks: (c, i) => { const x = i % c.size; let k = 0; for (let y = 0; y < c.size; y++) if (c.rock[y * c.size + x]) k++; return k >= 2; },
    nearRock: (c, i) => rockNeighbors(c, i) > 0,
    farRock: (c, i) => rockNeighbors(c, i) === 0,
  };
  const COND_IDS = Object.keys(CONDS);
  function rockNeighbors(c, i) {
    const x = i % c.size, y = (i - x) / c.size; let k = 0;
    for (const [dx, dy] of DIRS) { const nx = x + dx, ny = y + dy; if (nx >= 0 && ny >= 0 && nx < c.size && ny < c.size && c.rock[ny * c.size + nx]) k++; }
    return k;
  }
  function condOk(cave, cell) { return !cave.cond || CONDS[cave.cond](cave, cell); }

  const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];

  // 한 칸에서 모든 칸까지 걷는 길 거리 (바위 통과 불가). 못 가면 -1
  function bfs(size, rock, from) {
    const d = new Array(size * size).fill(-1);
    if (rock[from]) return d;
    d[from] = 0; const q = [from];
    for (let h = 0; h < q.length; h++) {
      const c = q[h], x = c % size, y = (c - x) / size;
      for (const [dx, dy] of DIRS) {
        const nx = x + dx, ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= size || ny >= size) continue;
        const n = ny * size + nx;
        if (rock[n] || d[n] >= 0) continue;
        d[n] = d[c] + 1; q.push(n);
      }
    }
    return d;
  }

  // 메아리 숫자: 보석 중 가까운 쪽까지의 길 거리
  function echo(cave, cell) {
    let best = Infinity;
    for (const g of cave.gems) best = Math.min(best, cave.dist[g][cell]);
    return best;
  }

  // 최선으로 물어볼 때 몇 번 탭이면 보석이 하나로 좁혀지나 (풀 수 있는 동굴인지 검증)
  function solveProbes(cave, firstCell) {
    const size = cave.size, open = [];
    for (let i = 0; i < size * size; i++) if (!cave.rock[i]) open.push(i);
    const ok = open.filter((c) => condOk(cave, c));
    let sets = [];
    if (cave.gems.length === 1) for (const a of ok) sets.push([a]);
    else for (let i = 0; i < ok.length; i++) for (let j = i + 1; j < ok.length; j++) sets.push([ok[i], ok[j]]);
    // 보석 집합이 여러 개일 때는 "그 중 하나를 찍으면 성공"이므로 후보 집합이 아니라 진짜 정답 하나를 기준으로 센다
    const truth = cave.gems;
    const dOf = (set, c) => Math.min(...set.map((g) => cave.dist[g][c]));
    let cands = sets, probes = 0;
    const key = (set) => set.join(',');
    const target = key(truth);
    let forced = firstCell == null ? -1 : firstCell, firstPick = -1;
    while (cands.length > 1 && probes < 8) {
      let bestC = -1, bestMax = Infinity;
      if (forced >= 0) { bestC = forced; forced = -1; }
      else for (const c of open) {
        const buckets = new Map();
        for (const s of cands) { const v = dOf(s, c); buckets.set(v, (buckets.get(v) || 0) + 1); }
        let mx = 0; for (const v of buckets.values()) mx = Math.max(mx, v);
        if (mx < bestMax) { bestMax = mx; bestC = c; }
      }
      if (firstPick < 0) firstPick = bestC;
      const ans = dOf(truth, bestC);
      cands = cands.filter((s) => dOf(s, bestC) === ans);
      probes++;
      if (cands.some((s) => key(s) === target) === false) break;
    }
    // 보석 2개: 둘 중 하나만 찾으면 되므로 후보에서 한 개라도 겹치면 충분 — 보수적으로 후보 수 기준 유지
    solveProbes.first = firstPick;
    return probes;
  }

  // 놓친 뒤 보여 줄 '최선 첫 칸': 이 동굴을 가장 적게 찍고 찾는 첫 탭 칸과 그때 총 탭 수(보석 탭 포함)
  function bestFirst(cave) {
    const probes = solveProbes(cave), cell = solveProbes.first;
    if (cell == null || cell < 0) return { cell: cave.gems[0], taps: 1 };
    return { cell, taps: probes + 1 };
  }

  // n번째 동굴 생성 (씨앗 같으면 같은 동굴). 풀 수 있는 것만 낸다
  function makeCave(P, n, seed) {
    const spec = caveSpec(P, n);
    const size = spec.size, N = size * size;
    for (let attempt = 0; attempt < 60; attempt++) {
      const rand = makeRng((seed * 7919 + n * 104729 + attempt * 15485863) >>> 0);
      const rock = new Array(N).fill(false);
      let placed = 0, guard = 0;
      while (placed < spec.rocks && guard++ < 500) {
        const c = Math.floor(rand() * N);
        if (!rock[c]) { rock[c] = true; placed++; }
      }
      let open = []; for (let i = 0; i < N; i++) if (!rock[i]) open.push(i);
      const reach = bfs(size, rock, open[0]);
      if (open.some((c) => reach[c] < 0)) {
        if (n <= 8 || open.filter((c) => reach[c] >= 0).length < open.length * 0.85) continue; // 막힌 방이 있으면 다시
        for (const c of open) if (reach[c] < 0) rock[c] = true; // 이어 하기: 막힌 방은 바위로 메움
        open = open.filter((c) => reach[c] >= 0);
      }
      const gems = [];
      while (gems.length < spec.gems) {
        const c = open[Math.floor(rand() * open.length)];
        if (!gems.includes(c)) gems.push(c);
      }
      gems.sort((a, b) => a - b);
      const dist = {};
      for (const c of open) dist[c] = bfs(size, rock, c);
      const cave = { n, size, rock, gems, dist, open };
      if (gems.length === 2 && dist[gems[0]][gems[1]] < 3) continue; // 너무 붙은 보석 제외
      const fits = COND_IDS.filter((id) => gems.every((g) => CONDS[id](cave, g)) && open.some((c) => !CONDS[id](cave, c)));
      if (fits.length) cave.cond = fits[Math.floor(rand() * fits.length)];
      const probes = solveProbes(cave);
      if (probes <= P.maxSolveProbes || attempt === 59) { cave.solveProbes = probes; return cave; }
    }
    return null;
  }

  function newRun(P, seed) {
    const s = { P, seed, cave: null, caveNo: 1, energy: P.energy, score: 0, phase: 'play',
      endless: false, streak: 0, taps: [], marks: {}, found: 0, best: 0, history: [], lastEcho: null };
    s.cave = makeCave(P, 1, seed);
    return s;
  }

  // 연속 보너스: 연속으로 찾은 동굴 수 × 20%, 최대 60%
  function streakBonus(n) { return Math.min(0.6, 0.2 * n); }

  // 칸 탭. 바위는 무시. 보석이면 클리어. 아니면 에너지 -1 하고 숫자 돌려줌
  function tap(s, cell) {
    if (s.phase !== 'play') return { type: 'ignore' };
    const c = s.cave;
    if (c.rock[cell]) return { type: 'rock' };
    if (c.gems.includes(cell)) {
      const bonus = streakBonus(s.streak);
      const pts = Math.round(s.energy * s.P.pointsPerEnergy * (1 + bonus));
      s.streak++;
      s.score += pts; s.found++;
      s.history.push({ n: s.caveNo, left: s.energy, found: true });
      s.phase = (s.caveNo >= s.P.caves && !s.endless) ? 'won' : 'cleared';
      return { type: 'gem', pts, left: s.energy, bonus };
    }
    if (s.taps.some((t) => t.cell === cell)) return { type: 'again', value: echo(c, cell) };
    const value = echo(c, cell);
    s.energy--;
    s.taps.push({ cell, value });
    if (s.energy <= 0) {
      s.history.push({ n: s.caveNo, left: 0, found: false });
      s.streak = 0;
      s.phase = (s.caveNo >= s.P.caves || s.endless) ? 'won' : 'missed';
      return { type: 'echo', value, out: true };
    }
    return { type: 'echo', value, out: false };
  }

  function nextCave(s) {
    if (s.phase !== 'cleared' && s.phase !== 'missed') return false;
    s.caveNo++;
    s.cave = makeCave(s.P, s.caveNo, s.seed);
    s.energy = s.P.energy; s.taps = []; s.marks = {}; s.hintUsed = false; s.phase = 'play';
    return true;
  }

  // 8동굴 뒤 이어 하기: 더 빽빽한 동굴을 계속. 한 번 놓치면 끝
  function continueRun(s) {
    if (s.phase !== 'won' || s.endless || s.caveNo < s.P.caves || !s.history.length || !s.history[s.history.length - 1].found) return false;
    s.endless = true; s.caveNo++;
    s.cave = makeCave(s.P, s.caveNo, s.seed);
    s.energy = s.P.energy; s.taps = []; s.marks = {}; s.hintUsed = false; s.phase = 'play';
    return true;
  }

  function toggleMark(s, cell) {
    if (s.phase !== 'play' || s.cave.rock[cell] || s.taps.some((t) => t.cell === cell)) return false;
    if (s.marks[cell]) delete s.marks[cell]; else s.marks[cell] = true;
    return true;
  }

  // 놓친 뒤 길: 보석에 가장 가까이 누른 칸에서 가까운 보석까지 걷는 최단 길 (칸 번호 목록)
  function missPath(s) {
    const c = s.cave;
    if (!s.taps.length) return [];
    let bt = s.taps[0];
    for (const t of s.taps) if (t.value < bt.value) bt = t;
    let g = c.gems[0];
    for (const x of c.gems) if (c.dist[x][bt.cell] < c.dist[g][bt.cell]) g = x;
    const path = [bt.cell]; let cur = bt.cell;
    while (cur !== g) {
      const x = cur % c.size, y = (cur - x) / c.size; let nxt = -1;
      for (const [dx, dy] of DIRS) {
        const nx = x + dx, ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= c.size || ny >= c.size) continue;
        const n = ny * c.size + nx;
        if (c.dist[g][n] >= 0 && c.dist[g][n] === c.dist[g][cur] - 1) { nxt = n; break; }
      }
      if (nxt < 0) break;
      path.push(nxt); cur = nxt;
    }
    return path;
  }

  // 조건 힌트: 동굴당 1번, 에너지 안 씀. 조건에 맞는 후보 칸(바위·이미 탭한 칸 제외)
  function condHint(s) {
    if (s.phase !== 'play' || s.hintUsed || !s.cave.cond) return null;
    s.hintUsed = true;
    return s.cave.open.filter((c) => condOk(s.cave, c) && !s.taps.some((t) => t.cell === c));
  }

  // 오늘의 동굴 씨앗 (날짜 → 숫자)
  function dailySeed(d) {
    const dt = d || new Date();
    return dt.getFullYear() * 10000 + (dt.getMonth() + 1) * 100 + dt.getDate();
  }

  return { makeRng, paramsFrom, caveSpec, bfs, echo, solveProbes, makeCave, newRun, tap, streakBonus, nextCave, continueRun, condOk, CONDS, toggleMark, dailySeed, missPath, condHint, bestFirst };
});
