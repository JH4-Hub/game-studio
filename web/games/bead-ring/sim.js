// 구슬 반지 — 자동 플레이 시뮬레이터 (밸런스 도구·테스트·봇 플레이 다시보기가 사용)
// 봇은 "꽤 잘하는 사람": 빈 칸마다 미리보기로 점수를 따져 보고, 합칠 수 없으면 같은 크기 옆에 둔다.
const L = typeof require === 'function' ? require('./logic.js') : window.BeadRingLogic;

// 끼울 칸 고르기 → { i, why }
function choose(s) {
  const n = s.ring.length;
  let best = null, bestScore = -Infinity;
  for (let i = 0; i < n; i++) {
    if (s.ring[i] !== 0) continue;
    const pv = L.preview(s, i);
    let sc = pv.pts + (pv.gem ? 60 : 0);
    const a = s.ring[(i + n - 1) % n], b = s.ring[(i + 1) % n];
    // 합치지 못해도: 같은 크기 옆(다음에 합칠 준비)은 좋고, 다른 큰 구슬 사이에 끼는 건 나쁨
    if (!pv.chain) {
      if (a === s.cur || b === s.cur) sc += 2;
      if (a > 0 && b > 0 && a !== s.cur && b !== s.cur) sc -= 1;
      if (a === L.STONE || b === L.STONE) sc -= 0.5;
    }
    // 빈 칸이 붙어 있으면 약간 선호 (갇히지 않게 한쪽으로 모음)
    if (a === 0) sc += 0.1; if (b === 0) sc += 0.1;
    if (sc > bestScore) { bestScore = sc; best = { i, pv }; }
  }
  if (!best) return null;
  const pv = best.pv;
  best.why = pv.gem ? '💎 보석이 되는 자리!' : pv.chain > 1 ? `연쇄 ×${pv.chain} 노리고 끼움` : pv.chain ? `합쳐서 +${pv.pts}점` : '합칠 곳이 없어 같은 크기 옆에 둠';
  return best;
}

function pickReward(s) {
  const ids = L.rewards(s).map((r) => r.id);
  if (ids.includes('slot')) return 'slot';
  return ids.includes('eraser2') ? 'eraser2' : 'eraser';
}

// 비울 구슬: 돌 구슬 먼저, 없으면 가장 작은 구슬
function pickErase(s) {
  let bi = -1, bv = Infinity;
  s.ring.forEach((v, i) => { if (v === 0) return; const k = v === L.STONE ? 0 : v; if (k < bv) { bv = k; bi = i; } });
  return bi;
}

function simulate(P, opts = {}) {
  const runs = opts.runs || 500, seed = opts.seed || 1;
  let turns = 0, gems = 0, score = 0, early = 0, maxChain = 0;
  for (let r = 0; r < runs; r++) {
    const s = L.newGame(P, seed * 100003 + r);
    let guard = 0;
    while (!s.over && guard++ < 3000) {
      if (s.reward) { L.takeReward(s, pickReward(s)); continue; }
      const c = choose(s);
      if (!c) { const e = pickErase(s); if (e < 0 || !L.erase(s, e)) break; continue; }
      L.place(s, c.i);
    }
    turns += s.turns; gems += s.gems; score += s.score; maxChain += s.bestChain;
    if (s.turns < 20) early++;
  }
  return { avgTurns: turns / runs, avgGems: gems / runs, avgScore: score / runs, avgBestChain: maxChain / runs, earlyEndRate: early / runs };
}

if (typeof module === 'object' && module.exports) module.exports = { simulate, choose, pickReward, pickErase };
else window.BeadRingSim = { simulate, choose, pickReward, pickErase };
