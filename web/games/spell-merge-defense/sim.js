// 도깨비 주문 디펜스 — 자동 플레이 시뮬레이터
// 봇: 가장 가까운 도깨비가 멀면 합성(좋은 합성만), 가까우면 가장 효율 좋은 주문을 쏜다.
// 브라우저에서도 불러짐 (봇 플레이 다시보기: 주소 끝에 ?bot)
const L = typeof require === 'function' ? require('./logic.js') : window.SpellDefenseLogic;

function shotScore(s, idx) {
  const hits = L.previewShot(s, idx);
  let sc = 0;
  for (const h of hits) {
    const g = s.goblins.find((x) => x.id === h.id);
    sc += Math.min(h.dmg, g.hp) + (h.kills ? 4 : 0) + (g.pos <= 2 ? 3 : 0);
  }
  return sc;
}

function choose(s, safeDist) {
  const near = L.nearest(s);
  const closest = near.length ? near[0].pos : 99;
  let bestShot = { idx: -1, sc: 0 };
  for (let i = 0; i < s.hand.length; i++) {
    const sc = shotScore(s, i);
    if (sc > bestShot.sc) bestShot = { idx: i, sc };
  }
  let bestMerge = null;
  for (let i = 0; i < s.hand.length; i++) for (let j = i + 1; j < s.hand.length; j++) {
    const m = L.previewMerge(s, i, j);
    if (m.kind === 'cancel') continue;
    const v = m.spell.power * (1 + 0.5 * (m.spell.range - 1));
    if (!bestMerge || v > bestMerge.v) bestMerge = { i, j, v };
  }
  const threatened = closest <= safeDist;
  if (bestMerge && (!threatened || bestShot.idx < 0)) return { merge: bestMerge };
  if (bestShot.idx >= 0) return { shoot: bestShot.idx };
  return bestMerge ? { merge: bestMerge } : { shoot: 0 };
}

function simulate(P, opts = {}) {
  const runs = opts.runs || 1500, seed = opts.seed || 1;
  const safeDist = opts.safeDist === undefined ? 3 : opts.safeDist;
  let clears = 0, turns = 0, merges = 0, perfect = 0, heartsLeft = 0, kills = 0;
  for (let i = 0; i < runs; i++) {
    const s = L.newRun(P, seed * 100003 + i, { pool: L.START_POOL, map: 'field' });
    let guard = 0;
    while (s.phase === 'play' && guard++ < 500) {
      const a = choose(s, safeDist);
      if (a.merge) L.merge(s, a.merge.i, a.merge.j); else L.shoot(s, a.shoot);
    }
    if (s.phase === 'won') { clears++; heartsLeft += s.hearts; if (s.hearts === P.hearts) perfect++; }
    turns += s.turn; merges += s.merges; kills += s.kills;
  }
  return {
    clearRate: clears / runs,
    avgTurns: turns / runs,
    mergeRate: merges / turns,
    perfectRate: perfect / runs,
    avgHeartsLeftOnWin: clears ? heartsLeft / clears : 0,
    avgKills: kills / runs,
  };
}

if (typeof module === 'object' && module.exports) module.exports = { simulate, choose };
else window.SpellDefenseSim = { simulate, choose };
