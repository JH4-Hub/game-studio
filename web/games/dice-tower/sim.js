// 주사위 탑 — 자동 플레이 시뮬레이터 (밸런스 도구와 테스트가 사용)
// 봇은 "꽤 잘하는 사람" 수준: 가능한 배치를 모두 따져 보고 위험할 때만 방어한다.
// 브라우저에서도 불러짐 (봇 플레이 다시보기: 주소 끝에 ?bot)
const L = typeof require === 'function' ? require('./logic.js') : window.DiceTowerLogic;

function choose(s) {
  const n = s.dice.length;
  let best = null, bestScore = -Infinity;
  for (let mask = 0; mask < (1 << n); mask++) {
    const assign = [];
    for (let i = 0; i < n; i++) assign.push(mask & (1 << i) ? 'a' : 'd');
    const r = L.preview(s, assign);
    let score;
    if (r.kills) score = 1000 + r.block;
    else if (r.taken >= s.hp) score = -1000 + r.dmg;
    else score = r.dmg - r.taken * (s.hp <= s.monster.intent * 2 ? 2.2 : 1.0);
    if (score > bestScore) { bestScore = score; best = assign; }
  }
  return best;
}

function pickReward(s) {
  if (s.hp < s.maxHp * 0.5) return 'heal';
  return s.power < 2 ? 'power' : 'vit';
}

function simulate(P, opts = {}) {
  const runs = opts.runs || 1500, seed = opts.seed || 1;
  let clears = 0, floorSum = 0, turns = 0, floorsPlayed = 0;
  const deaths = new Array(P.floors).fill(0);
  for (let i = 0; i < runs; i++) {
    const s = L.newRun(P, seed * 100003 + i);
    let guard = 0;
    while (s.phase !== 'won' && s.phase !== 'lost' && guard++ < 1000) {
      if (s.phase === 'assign') L.act(s, choose(s));
      else L.takeReward(s, pickReward(s));
    }
    if (s.phase === 'won') clears++; else deaths[s.floor - 1]++;
    floorSum += s.floor; turns += s.turns; floorsPlayed += s.floor;
  }
  return {
    clearRate: clears / runs,
    avgFloor: floorSum / runs,
    earlyDeathRate: deaths.slice(0, 3).reduce((a, b) => a + b, 0) / runs,
    bossDeathRate: deaths[P.floors - 1] / runs,
    avgTurnsPerFloor: turns / floorsPlayed,
    deathsByFloor: deaths.map((d) => +(d / runs).toFixed(3)),
  };
}

if (typeof module === 'object' && module.exports) module.exports = { simulate, choose, pickReward };
else window.DiceTowerSim = { simulate, choose, pickReward };
