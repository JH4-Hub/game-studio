// 국수 썰기 — 자동 플레이 시뮬레이터 (밸런스 도구와 테스트가 사용)
// 봇은 "꽤 잘하는 사람": 목표 길이에 맞춰 탭하지만 눈금이 없으면 어림짐작이 흐려지고,
// 속도가 빠를수록·출렁일수록 손가락 타이밍이 흔들린다.
const L = typeof require === 'function' ? require('./logic.js') : window.NoodleLogic;

function gauss(rand) {
  let u = 0, v = 0;
  while (u === 0) u = rand();
  v = rand();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}

// 봇이 이번 조각을 썰 길이
function botLength(P, order, piece, p1, rand) {
  const target = L.targetOf(order, piece, p1);
  const eye = order.guide === 'full' ? 0.14 : order.guide === 'faint' ? 0.3 : 0.5; // 길이 어림 오차(칸)
  const finger = order.speed * 0.09 * (order.wobbleAmp ? 1 + order.wobbleAmp * 1.5 : 1); // 타이밍 흔들림(칸)
  const len = target + gauss(rand) * Math.sqrt(eye * eye + finger * finger);
  return Math.min(Math.max(0.1, len), L.autoCutAt(P, order, piece, p1));
}

function simulate(P, opts = {}) {
  const runs = opts.runs || 3000, seed = opts.seed || 1;
  let clears = 0, stars = 0, orders = 0, early = 0, earlyN = 0, late = 0, lateN = 0;
  for (let r = 0; r < runs; r++) {
    const s = L.newRun(P, seed * 100003 + r);
    const rand = L.makeRng(seed * 7919 + r);
    let guard = 0;
    while (s.phase === 'order' && guard++ < 100) {
      const o = s.orders[s.idx];
      L.cut(s, botLength(P, o, 0, 0, rand));
      const res = L.cut(s, botLength(P, o, 1, s.p1, rand)).result;
      orders++; stars += res.stars;
      if (res.order < P.guideFull) { earlyN++; if (!res.stars) early++; }
      if (res.order >= P.orders - 3) { lateN++; if (!res.stars) late++; }
    }
    if (s.phase === 'won') clears++;
  }
  return {
    clearRate: clears / runs,
    avgStars: stars / orders,
    earlyAngryRate: earlyN ? early / earlyN : 0,
    lateAngryRate: lateN ? late / lateN : 0,
  };
}

if (typeof module === 'object' && module.exports) module.exports = { simulate, botLength };
else window.NoodleSim = { simulate, botLength };
