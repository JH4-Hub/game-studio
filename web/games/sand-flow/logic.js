// 모래 물길 — 게임 규칙 (DOM 없음. 브라우저와 Node 가 같은 코드를 씀)
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.SandFlowLogic = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const AIR = 0, SAND = 1, ROCK = 2, WATER = 3, POT = 4;

  function makeRng(seed) { // mulberry32
    let a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // 새 판: 모래밭을 만든다. 물길(복도·가지)은 미리 뚫려 있고, 군데군데 '막힌 모래'(gap)만 파면 이어진다.
  function newGame(P, seed) {
    const rng = makeRng(seed), W = P.cols, H = P.rows;
    const cell = new Uint8Array(W * H), wet = new Float32Array(W * H), dir = new Int8Array(W * H), moved = new Uint8Array(W * H);
    const I = (r, c) => r * W + c;
    for (let r = 1; r < H - 1; r++) for (let c = 0; c < W; c++) cell[I(r, c)] = SAND;
    for (let c = 0; c < W; c++) cell[I(H - 1, c)] = ROCK;
    const hr = 2 + (rng() < 0.5 ? 0 : 1);                  // 복도 줄
    for (let c = 0; c < W; c++) cell[I(hr, c)] = AIR;
    const mid = (W - 1) >> 1, potCols = [];
    if ((P.pots || 5) >= 6) potCols.push(0, 2, 3, 5, 6, 8);  // 화분 6개 (판 성공 뒤)
    else for (let c = 0; c < W; c += 2) potCols.push(c);     // 0,2,4,6,8
    // 첫 물통 줄기: 맨 위 모래 한 칸만 파면 열림
    for (let r = 2; r < hr; r++) cell[I(r, mid)] = AIR;
    // 둘째 물통 줄기: 처음부터 뚫려 있음
    const col2 = rng() < 0.5 ? 1 : W - 2;
    for (let r = 1; r < hr; r++) cell[I(r, col2)] = AIR;
    // 화분 가지: 복도 아래로 화분까지. 막힌 모래 1~2칸
    const gaps = [];
    const twoIdx = Math.floor(rng() * potCols.length);
    potCols.forEach((c, k) => {
      for (let r = hr + 1; r <= H - 2; r++) cell[I(r, c)] = AIR;
      const n = k === twoIdx ? 2 : 1, rows = [];
      for (let r = hr + 1; r <= H - 2; r++) rows.push(r);
      for (let g = 0; g < n; g++) {
        const j = Math.floor(rng() * rows.length), r = rows.splice(j, 1)[0];
        cell[I(r, c)] = SAND; gaps.push([r, c]);
      }
    });
    gaps.push([1, mid]);
    // 막다른 구덩이(함정) 2개, 바위
    const decoy = [1, 3, 5, 7].filter((c) => c !== col2 && !potCols.includes(c));
    for (let k = 0; k < 2 && decoy.length; k++) {
      const c = decoy.splice(Math.floor(rng() * decoy.length), 1)[0], len = 1 + Math.floor(rng() * 2);
      for (let r = hr + 1; r <= hr + len && r <= H - 2; r++) cell[I(r, c)] = AIR;
    }
    for (let r = 1; r <= H - 2; r++) for (let c = 0; c < W; c++) {
      if (cell[I(r, c)] !== SAND || (r === 1 && c === mid) || gaps.some((g) => g[0] === r && g[1] === c)) continue;
      if (rng() < P.rockP) cell[I(r, c)] = ROCK;
    }
    // 화분과 물 양
    const pool = [2, 2, 3, 3, 4], needs = [];
    for (let k = 0; k < potCols.length; k++) needs.push(pool[Math.floor(rng() * pool.length)]);
    const pots = potCols.map((c, k) => ({ c, need: needs[k], count: 0, state: 'open', ripe: 0 }));
    pots.forEach((p) => { cell[I(H - 1, p.c)] = POT; });
    const total = needs.reduce((a, b) => a + b, 0) + P.slack, first = Math.ceil(total * 0.55);
    const tanks = [{ col: mid, left: first, open: true }, { col: col2, left: total - first, open: false }];
    return { P, rng, W, H, cell, wet, dir, moved, pots, tanks, gaps, hr, t: 0, stepAcc: 0, emitAcc: 0, stepN: 0, stableT: 0,
             shovels: P.shovelStart, undos: P.undoMax == null ? 1 : P.undoMax, lastDig: null, digs: 0, over: false, success: false, blooms: 0, overflows: 0, dries: 0, score: 0, events: [], endWhy: '' };
  }

  const at = (s, r, c) => s.cell[r * s.W + c];
  const potOf = (s, c) => s.pots.find((p) => p.c === c);
  const potOpen = (s, c) => { const p = potOf(s, c); return !!p && (p.state === 'open' || p.state === 'ripe'); };
  const waterCount = (s) => { let n = 0; for (let i = 0; i < s.cell.length; i++) if (s.cell[i] === WATER) n++; return n; };
  const tankLeft = (s) => s.tanks.reduce((a, t) => a + t.left, 0);

  // 모래 한 칸 파기
  function dig(s, r, c) {
    if (s.over || r < 1 || r > s.H - 2 || c < 0 || c >= s.W) return false;
    const i = r * s.W + c;
    if (s.cell[i] !== SAND) return false;
    if (s.shovels <= 0) { s.events.push({ type: 'noShovel', r, c }); return false; }
    s.cell[i] = AIR; s.wet[i] = 0; s.shovels--; s.digs++; s.lastDig = { r, c };
    s.events.push({ type: 'dig', r, c });
    return true;
  }

  // 되돌리기 1번: 방금 판 칸을 모래로 되돌리고 삽을 돌려받는다. 이미 무너져 모래가 다시 찼으면 삽만 돌려받는다.
  function canUndo(s) {
    if (s.over || s.undos <= 0 || !s.lastDig) return false;
    const v = s.cell[s.lastDig.r * s.W + s.lastDig.c];
    return v === AIR || v === SAND;
  }
  function undoDig(s) {
    if (!canUndo(s)) return false;
    const { r, c } = s.lastDig, i = r * s.W + c;
    s.cell[i] = SAND; s.wet[i] = 0;
    s.shovels = Math.min(s.P.shovelMax, s.shovels + 1); s.digs = Math.max(0, s.digs - 1);
    s.undos--; s.lastDig = null; s.events.push({ type: 'undo', r, c });
    return true;
  }

  function absorb(s, p) {
    if (p.state === 'open') {
      p.count++; s.events.push({ type: 'drop', c: p.c });
      if (p.count >= p.need) { p.state = 'ripe'; p.ripe = s.P.ripeSec; s.events.push({ type: 'ripe', c: p.c }); }
    } else if (p.state === 'ripe') { // 넘침!
      p.state = 'wither'; s.overflows++; s.events.push({ type: 'wither', c: p.c, why: 'over' });
    }
  }

  // 같은 줄에서 가장 가까운 '떨어질 곳'(아래가 비었거나 열린 화분)을 향해 한 칸
  function sideStep(s, r, c) {
    const W = s.W, pref = s.dir[r * W + c] || 1;
    let best = 0, bestD = 99;
    for (const d of [pref, -pref]) {
      for (let k = 1; k < W; k++) {
        const cc = c + d * k;
        if (cc < 0 || cc >= W) break;
        const v = at(s, r, cc);
        if (v !== AIR && v !== WATER) break;
        if (v === AIR) {
          const b = at(s, r + 1, cc);
          if (b === AIR || (b === POT && potOpen(s, cc))) { if (k < bestD) { bestD = k; best = d; } break; }
        }
      }
    }
    return best;
  }

  // 길게 누르기 미리 보기: (r,c) 모래를 파면 그 칸에서 물이 어디로 갈까? (상태는 바꾸지 않음)
  // 반환 { path:[[r,c],...], pot: 화분 열 번호 또는 -1, cap: 화분이 닫혔으면 true }
  function preview(s, r, c) {
    const W = s.W, H = s.H, path = [[r, c]];
    if (r < 1 || r > H - 2 || c < 0 || c >= W || s.cell[r * W + c] !== SAND) return null;
    const keep = s.cell[r * W + c]; s.cell[r * W + c] = AIR;
    let pot = -1, cap = false;
    try {
      let cr = r, cc = c;
      for (let n = 0; n < 60; n++) {
        const b = at(s, cr + 1, cc);
        if (b === POT) { const p = potOf(s, cc); if (p && potOpen(s, cc)) pot = cc; else cap = true; path.push([cr + 1, cc]); break; }
        if (b === AIR || b === WATER) { cr++; cc = cc; path.push([cr, cc]); continue; }
        const d = sideStep(s, cr, cc);
        if (!d) break;
        cc += d; path.push([cr, cc]);
      }
    } finally { s.cell[r * W + c] = keep; }
    return { path, pot, cap };
  }

  function step(s) {
    const { W, H, cell, wet, dir, moved, P } = s;
    moved.fill(0); let any = false;
    const mv = (i, j) => { cell[j] = WATER; cell[i] = AIR; dir[j] = dir[i]; moved[j] = 1; any = true; };
    // 물 움직임 (아래줄부터)
    for (let r = H - 2; r >= 0; r--) {
      for (let k = 0; k < W; k++) {
        const c = (s.stepN & 1) ? W - 1 - k : k, i = r * W + c;
        if (cell[i] !== WATER || moved[i]) continue;
        const b = cell[i + W];
        if (b === AIR) { mv(i, i + W); continue; }
        if (b === POT && potOpen(s, c)) { cell[i] = AIR; absorb(s, potOf(s, c)); any = true; continue; }
        const d = sideStep(s, r, c);
        if (d && cell[i + d] === AIR) { mv(i, i + d); dir[i + d] = d; }
      }
    }
    // 젖은 모래: 물 옆에 3초 있으면 무너져 내림
    for (let r = H - 2; r >= 1; r--) {
      for (let c = 0; c < W; c++) {
        const i = r * W + c;
        if (cell[i] !== SAND || moved[i]) continue;
        const near = (c > 0 && cell[i - 1] === WATER) || (c < W - 1 && cell[i + 1] === WATER) || cell[i - W] === WATER || cell[i + W] === WATER;
        if (near) wet[i] += P.stepSec; else wet[i] = Math.max(0, wet[i] - P.stepSec * 0.5);
        if (wet[i] >= P.wetSec) {
          if (cell[i + W] === AIR) {
            cell[i + W] = SAND; wet[i + W] = wet[i]; moved[i + W] = 1; cell[i] = AIR; wet[i] = 0; any = true;
            s.events.push({ type: 'collapse', r: r + 1, c });
          } else wet[i] = 0;
        }
      }
    }
    s.stepN++;
    s.stableT = any ? 0 : s.stableT + P.stepSec;
  }

  function finish(s, why) {
    if (s.over) return;
    for (const p of s.pots) {
      if (p.state === 'ripe') { p.state = 'bloom'; s.blooms++; s.events.push({ type: 'bloom', c: p.c }); }
      else if (p.state === 'open') { p.state = 'wither'; s.dries++; s.events.push({ type: 'wither', c: p.c, why: 'dry' }); }
    }
    s.over = true; s.endWhy = why; s.success = s.blooms === s.pots.length;
    s.score = s.blooms * 100 + s.shovels * 10 + (s.success ? 100 : 0);
    s.events.push({ type: 'end' });
  }
  const giveUp = (s) => finish(s, 'giveup');

  function tick(s, dt) {
    if (s.over) return;
    const P = s.P;
    s.t += dt; s.emitAcc += dt; s.stepAcc += dt;
    // 둘째 물통: 시간이 되거나 첫 물이 다 떨어지면 열림
    const t2 = s.tanks[1];
    if (!t2.open && (s.t >= P.src2At || (s.tanks[0].left === 0 && waterCount(s) === 0))) { t2.open = true; s.events.push({ type: 'src2', col: t2.col }); }
    // 익는 중인 화분: 시간이 지나면 핌 (닫힘)
    for (const p of s.pots) {
      if (p.state === 'ripe') {
        p.ripe -= dt;
        if (p.ripe <= 0) { p.state = 'bloom'; s.blooms++; s.shovels = Math.min(P.shovelMax, s.shovels + 1); s.events.push({ type: 'bloom', c: p.c }); }
      }
    }
    while (s.emitAcc >= P.emitSec) {
      s.emitAcc -= P.emitSec;
      for (const tk of s.tanks) {
        if (tk.open && tk.left > 0 && s.cell[tk.col] === AIR) { s.cell[tk.col] = WATER; s.dir[tk.col] = s.rng() < 0.5 ? 1 : -1; tk.left--; }
      }
    }
    while (s.stepAcc >= P.stepSec) { s.stepAcc -= P.stepSec; step(s); }
    if (s.over) return;
    if (s.pots.every((p) => p.state === 'bloom' || p.state === 'wither')) return finish(s, 'done');
    const idle = tankLeft(s) === 0 && waterCount(s) === 0 && s.tanks[1].open;
    if (idle && !s.pots.some((p) => p.state === 'ripe')) return finish(s, 'dry');
    if (s.stableT >= 5 && tankLeft(s) === 0 && s.shovels === 0 && !s.pots.some((p) => p.state === 'ripe')) return finish(s, 'stuck');
    if (s.t >= P.maxSec) finish(s, 'time');
  }

  // 다음 판 한 가지 (결과 화면용)
  function nextTip(s) {
    if (s.overflows > 0) return 'tipOver';
    if (s.dries > 0) return 'tipDry';
    if (s.success) return 'tipFast';
    return 'tipDry';
  }

  function paramsFrom(balance) {
    const p = {};
    for (const [k, v] of Object.entries(balance.params)) p[k] = v.value;
    return Object.assign(p, balance.fixed || {});
  }

  return { AIR, SAND, ROCK, WATER, POT, makeRng, newGame, dig, canUndo, undoDig, tick, step, finish, giveUp, nextTip, preview, paramsFrom, potOf, waterCount, tankLeft, at };
});
