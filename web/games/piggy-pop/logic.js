// 배불뚝 저금통 — 게임 규칙 (DOM 없음. 브라우저와 Node 가 같은 코드를 씀)
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.PiggyPopLogic = factory();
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

  // 새 저금통 (gold: 황금 통은 빠르고 한도가 낮고 동전 값이 2배)
  function newPig(P, rng, gold) {
    const rate = P.rateMin + rng() * (P.rateMax - P.rateMin);
    const limit = Math.round(P.limitMin + rng() * (P.limitMax - P.limitMin));
    return {
      coins: P.startCoins, gold: !!gold,
      rate: gold ? rate * P.goldRate : rate,
      limit: gold ? Math.round(limit * P.goldLimit) : limit,
      boost: 0,      // 흥분(두 배) 남은 초
      respawn: 0,    // >0 이면 빈 자리 (새 통이 나올 때까지 남은 초)
      cracked: 0,    // 이웃이 터져 한도가 줄어든 횟수
    };
  }

  function newGame(P, seed) {
    const rng = makeRng(seed);
    const pigs = [];
    for (let i = 0; i < P.pigCount; i++) pigs.push(newPig(P, rng, false));
    return { P, rng, pigs, t: 0, score: 0, over: false, goldDone: false, gold2Done: false, fairStarted: false, fairEnded: false, left: 0, streak: 0, bestStreak: 0,
             smashes: 0, bursts: 0, lost: 0, missedTotal: 0, biggest: 0, tripleCount: 0, events: [] };
  }

  const nbrs = (s, i) => [i - 1, i + 1].filter((j) => j >= 0 && j < s.pigs.length);
  // 지금 통이 얼마나 빨리 불어나나 (찰수록 빨라지고, 흥분 중이면 두 배)
  const fairOn = (s, t) => t >= s.P.fairAt && t < s.P.fairAt + s.P.fairSec;
  const fairMul = (s, t) => (fairOn(s, t) ? s.P.fairMult : 1);
  const speedOf = (s, pig) => fairMul(s, s.t) * pig.rate * (s.P.curveBase + s.P.curveGain * pig.coins / pig.limit) * (pig.boost > 0 ? s.P.boostMult : 1);
  // 터지기까지 남은 초 (예측용)
  const timeToBurst = (s, pig) => (pig.respawn > 0 ? Infinity : (pig.limit - pig.coins) / speedOf(s, pig));

  // 가속까지 반영한 터지기까지 남은 초 (0.1초씩 앞서 계산, maxT 넘으면 Infinity)
  function burstIn(s, pig, maxT) {
    if (pig.respawn > 0) return Infinity;
    let c = pig.coins, b = pig.boost;
    for (let t = 0; t < maxT; t += 0.1) {
      c += fairMul(s, s.t + t) * pig.rate * (s.P.curveBase + s.P.curveGain * c / pig.limit) * (b > 0 ? s.P.boostMult : 1) * 0.1;
      b = Math.max(0, b - 0.1);
      if (c >= pig.limit) return t + 0.1;
    }
    return Infinity;
  }

  function respawnPig(s, i, delay) {
    const old = s.pigs[i];
    const np = newPig(s.P, s.rng, false);
    np.respawn = delay; np.coins = 0; np.fresh = true;
    np.boost = 0; np.cracked = 0;
    s.pigs[i] = np; return old;
  }

  // dt 초 흘려보냄. events 에 {type,i,...} 를 쌓는다 (화면 연출용)
  function tick(s, dt) {
    if (s.over) return;
    const P = s.P, ev = s.events;
    s.t += dt;
    s.pigs.forEach((pig, i) => {
      if (pig.respawn > 0) {
        pig.respawn -= dt;
        if (pig.respawn <= 0) { pig.respawn = 0; pig.coins = P.startCoins; pig.fresh = false; ev.push({ type: 'new', i }); }
        return;
      }
      if (pig.boost > 0) pig.boost = Math.max(0, pig.boost - dt);
      pig.coins += speedOf(s, pig) * dt;
      if (pig.coins >= pig.limit) burst(s, i);
    });
    if (!s.fairStarted && s.t >= P.fairAt) { s.fairStarted = true; ev.push({ type: 'fair', on: true }); }
    if (!s.fairEnded && s.t >= P.fairAt + P.fairSec) { s.fairEnded = true; ev.push({ type: 'fair', on: false }); }
    // 황금 통 등장 (goldAt 에 한 번, goldAt2 에 한 번 더)
    const dropGold = () => {
      const cand = s.pigs.map((p, i) => i).filter((i) => s.pigs[i].respawn <= 0 && !s.pigs[i].gold);
      if (cand.length) {
        const i = cand[Math.floor(s.rng() * cand.length)];
        s.pigs[i] = newPig(P, s.rng, true); ev.push({ type: 'gold', i });
      }
    };
    if (!s.goldDone && s.t >= P.goldAt) { s.goldDone = true; dropGold(); }
    if (P.goldAt2 && !s.gold2Done && s.t >= P.goldAt2) { s.gold2Done = true; dropGold(); }
    if (s.t >= P.duration) { s.t = P.duration; s.over = true; s.left = s.pigs.reduce((a, p) => a + (p.respawn > 0 ? 0 : Math.floor(p.coins)), 0); ev.push({ type: 'end' }); }
  }

  // 한도 넘김: 동전 전부 잃고, 양옆 한도 -20%
  function burst(s, i) {
    const P = s.P, pig = s.pigs[i];
    s.lost += Math.floor(pig.coins); s.bursts++; s.streak = 0;
    s.events.push({ type: 'burst', i, lost: Math.floor(pig.coins), missed: Math.floor(pig.coins) * (pig.gold ? P.goldValue : 1) + (pig.boost > 0 ? Math.floor(Math.floor(pig.coins) * (pig.gold ? P.goldValue : 1) * P.excitedBonus) : 0) });
    s.missedTotal += s.events[s.events.length - 1].missed;
    for (const j of nbrs(s, i)) {
      const n = s.pigs[j]; if (n.respawn > 0) continue;
      n.limit = Math.max(P.limitFloor, Math.round(n.limit * P.crackMult)); n.cracked++;
      s.events.push({ type: 'crack', i: j });
    }
    respawnPig(s, i, P.respawnBurst);
  }

  // 통 탭: 깨서 금고로. 양옆 5초 두 배. 성공하면 true
  function smash(s, i) {
    if (s.over) return false;
    const P = s.P, pig = s.pigs[i];
    if (!pig || pig.respawn > 0) return false;
    const base = Math.floor(pig.coins) * (pig.gold ? P.goldValue : 1);
    // 흥분(두 배) 중인 통을 깨면 값의 +20% 보너스
    const excited = pig.boost > 0, extra = excited ? Math.floor(base * P.excitedBonus) : 0;
    const gain = base + extra;
    s.score += gain; s.excitedSmashes = (s.excitedSmashes || 0) + (excited ? 1 : 0); s.smashes++; s.biggest = Math.max(s.biggest, gain);
    s.streak++; s.bestStreak = Math.max(s.bestStreak, s.streak);
    const ev = { type: 'smash', i, gain, gold: pig.gold, triple: false, bonus: 0, excited, extra };
    // 삼연깨기: 터짐 없이 연달아 3번 깨면 보너스
    if (s.streak > 0 && s.streak % 3 === 0) { ev.triple = true; ev.bonus = P.tripleBonus; s.score += P.tripleBonus; s.tripleCount++; }
    for (const j of nbrs(s, i)) {
      const n = s.pigs[j]; if (n.respawn > 0) continue;
      n.boost = P.boostSec; s.events.push({ type: 'excite', i: j });
    }
    s.events.push(ev);
    respawnPig(s, i, P.respawnSmash);
    return true;
  }

  // 위험도 0~1 (한도에 가까울수록 1) — 떨림 연출용
  const danger = (s, pig) => (pig.respawn > 0 ? 0 : Math.max(0, Math.min(1, pig.coins / pig.limit)));

  // 결과에 보여 줄 '다음 판 한 가지' (기록에 맞춘 팁 키)
  function nextTip(s) {
    if (s.bursts >= 3 || (s.score > 0 && s.missedTotal > s.score * 0.3)) return 'tipBurst';
    if (s.tripleCount === 0) return 'tipTriple';
    if (s.left >= 10) return 'tipLeft';
    return 'tipGold';
  }

  return { nextTip, makeRng, paramsFrom, newGame, newPig, tick, smash, burst, danger, speedOf, fairOn, timeToBurst, burstIn, nbrs };
});
